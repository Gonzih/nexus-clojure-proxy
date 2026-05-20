import express, { Request, Response } from 'express';
import fs from 'fs';
import https from 'https';
import path from 'path';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ScenarioResponse {
  role: string;
  content: string;
}

interface Scenario {
  name: string;
  description: string;
  mode?: string; // "echo" — reflect request back as assistant text
  responses?: ScenarioResponse[];
}

interface AnthropicMessage {
  role: string;
  content: string | ContentBlock[];
}

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: string | ContentBlock[];
}

interface MessagesRequest {
  model?: string;
  messages?: AnthropicMessage[];
  system?: string;
  stream?: boolean;
  max_tokens?: number;
  [key: string]: unknown;
}

interface AnthropicResponse {
  id: string;
  type: string;
  role: string;
  content: ContentBlock[];
  model: string;
  stop_reason: string;
  usage: { input_tokens: number; output_tokens: number };
}

// ---------------------------------------------------------------------------
// Capture helpers
// ---------------------------------------------------------------------------

const capturesRoot = path.resolve(process.cwd(), 'captures');
const sessionTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
const sessionDir = path.join(capturesRoot, sessionTimestamp);
let seqCounter = 0;

function ensureSessionDir(): void {
  if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
  }
}

function writeCapture(kind: 'request' | 'response', data: unknown): number {
  ensureSessionDir();
  const seq = seqCounter;
  const pad = String(seq).padStart(3, '0');
  const file = path.join(sessionDir, `${pad}_${kind}.json`);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  if (kind === 'response') {
    seqCounter += 1;
  }
  return seq;
}

function writeSummary(scenarioName: string, toolCallsDetected: number): void {
  ensureSessionDir();
  const summary = {
    scenario: scenarioName,
    total_requests: seqCounter,
    tool_calls_detected: toolCallsDetected,
    session: sessionTimestamp,
  };
  fs.writeFileSync(path.join(sessionDir, 'summary.json'), JSON.stringify(summary, null, 2));
}

// ---------------------------------------------------------------------------
// Scenario loader
// ---------------------------------------------------------------------------

const scenariosDir = path.resolve(process.cwd(), 'scenarios');

export function loadScenario(name: string): Scenario | null {
  if (name === 'transparent') {
    console.log('[proxy] SCENARIO=transparent — all requests forwarded to api.anthropic.com');
    return null;
  }
  const file = path.join(scenariosDir, `${name}.json`);
  if (!fs.existsSync(file)) {
    console.warn(`[proxy] Scenario file not found: ${file}. Falling back to transparent forwarding.`);
    return null;
  }
  const raw = fs.readFileSync(file, 'utf-8');
  return JSON.parse(raw) as Scenario;
}

// ---------------------------------------------------------------------------
// Response builder (mock mode)
// ---------------------------------------------------------------------------

let responseIndex = 0;
let toolCallsDetected = 0;

export function resetState(): void {
  responseIndex = 0;
  toolCallsDetected = 0;
  seqCounter = 0;
}

export function makeAnthropicResponse(text: string): AnthropicResponse {
  return {
    id: `msg_jail_${String(seqCounter).padStart(3, '0')}`,
    type: 'message',
    role: 'assistant',
    content: [{ type: 'text', text }],
    model: 'claude-sonnet-4-6',
    stop_reason: 'end_turn',
    usage: { input_tokens: 0, output_tokens: 0 },
  };
}

export function extractLastUserText(req: MessagesRequest): string {
  const messages = req.messages ?? [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === 'user') {
      if (typeof msg.content === 'string') {
        return msg.content;
      }
      if (Array.isArray(msg.content)) {
        return msg.content
          .filter((b) => b.type === 'text')
          .map((b) => b.text ?? '')
          .join('\n');
      }
    }
  }
  return '(no user message found)';
}

export function countToolCalls(req: MessagesRequest): number {
  let count = 0;
  for (const msg of req.messages ?? []) {
    const content = msg.content;
    if (Array.isArray(content)) {
      count += content.filter((b) => b.type === 'tool_use').length;
    }
  }
  return count;
}

export function buildResponse(scenario: Scenario, req: MessagesRequest): AnthropicResponse {
  toolCallsDetected += countToolCalls(req);

  if (scenario.mode === 'echo') {
    const userText = extractLastUserText(req);
    return makeAnthropicResponse(`[echo] ${userText}`);
  }

  const responses = scenario.responses ?? [];
  if (responseIndex < responses.length) {
    const scripted = responses[responseIndex];
    responseIndex += 1;
    return makeAnthropicResponse(scripted.content);
  }

  return makeAnthropicResponse('[jail] Scenario complete. No more scripted responses.');
}

// ---------------------------------------------------------------------------
// SSE / streaming helper (mock mode)
// ---------------------------------------------------------------------------

function sendStreamingResponse(res: Response, response: AnthropicResponse): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const text =
    response.content[0]?.type === 'text' ? (response.content[0].text ?? '') : '';

  const events = [
    {
      type: 'message_start',
      message: {
        id: response.id,
        type: 'message',
        role: 'assistant',
        content: [],
        model: response.model,
        stop_reason: null,
        usage: response.usage,
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: 0 },
    },
    { type: 'message_stop' },
  ];

  for (const event of events) {
    res.write(`event: ${event.type}\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
  res.end();
}

// ---------------------------------------------------------------------------
// Transparent forwarding
// ---------------------------------------------------------------------------

const UPSTREAM_HOST = 'api.anthropic.com';

function transparentForward(req: Request, res: Response, urlPath: string): void {
  const isGet = req.method === 'GET';
  const body = isGet ? null : (req.body as MessagesRequest | null);
  const isStreaming = !isGet && (body as MessagesRequest | null)?.stream === true;
  const seq = seqCounter;

  // Capture request
  writeCapture('request', {
    seq,
    timestamp: new Date().toISOString(),
    mode: 'transparent',
    method: req.method,
    path: urlPath,
    headers: {
      authorization: req.headers['authorization'],
      'anthropic-version': req.headers['anthropic-version'],
      'anthropic-beta': req.headers['anthropic-beta'],
      'x-api-key': req.headers['x-api-key'],
      'content-type': req.headers['content-type'],
    },
    body: body ?? null,
  });

  console.log(
    `[proxy] → transparent #${seq} ${req.method} ${urlPath} (stream=${isStreaming})`,
  );

  const bodyStr = body != null ? JSON.stringify(body) : '';

  // Build upstream headers — forward auth + version headers only
  const upstreamHeaders: Record<string, string | number> = {};
  const headersToCopy = [
    'authorization',
    'x-api-key',
    'anthropic-version',
    'anthropic-beta',
  ] as const;
  for (const hdr of headersToCopy) {
    const v = req.headers[hdr];
    if (v && typeof v === 'string') {
      upstreamHeaders[hdr] = v;
    }
  }
  if (!isGet && bodyStr) {
    upstreamHeaders['content-type'] = 'application/json';
    upstreamHeaders['content-length'] = Buffer.byteLength(bodyStr);
  }

  const options: https.RequestOptions = {
    hostname: UPSTREAM_HOST,
    port: 443,
    path: urlPath,
    method: req.method,
    headers: upstreamHeaders,
  };

  const upstreamReq = https.request(options, (upstreamRes) => {
    const statusCode = upstreamRes.statusCode ?? 502;
    res.status(statusCode);

    const resContentType = upstreamRes.headers['content-type'];
    if (resContentType) {
      res.setHeader('Content-Type', resContentType);
    }

    const chunks: Buffer[] = [];

    if (isStreaming) {
      // Pipe SSE chunks to client while buffering for capture
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      upstreamRes.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        res.write(chunk);
      });

      upstreamRes.on('end', () => {
        res.end();
        const fullBody = Buffer.concat(chunks).toString('utf-8');
        writeCapture('response', {
          seq,
          timestamp: new Date().toISOString(),
          mode: 'transparent',
          status: statusCode,
          streaming: true,
          body: fullBody,
        });
        console.log(
          `[proxy] ← transparent #${seq}: status=${statusCode} (streaming, ${fullBody.length} bytes)`,
        );
        writeSummary('transparent', toolCallsDetected);
      });
    } else {
      // Collect full body, then return
      upstreamRes.on('data', (chunk: Buffer) => chunks.push(chunk));

      upstreamRes.on('end', () => {
        const fullBody = Buffer.concat(chunks).toString('utf-8');
        let parsed: unknown;
        try {
          parsed = JSON.parse(fullBody);
        } catch {
          parsed = fullBody;
        }
        writeCapture('response', {
          seq,
          timestamp: new Date().toISOString(),
          mode: 'transparent',
          status: statusCode,
          body: parsed,
        });
        console.log(`[proxy] ← transparent #${seq}: status=${statusCode}`);
        writeSummary('transparent', toolCallsDetected);

        if (typeof parsed === 'string') {
          res.send(parsed);
        } else {
          res.json(parsed);
        }
      });
    }
  });

  upstreamReq.on('error', (err: Error) => {
    console.error('[proxy] Upstream request error:', err);
    writeCapture('response', {
      seq,
      timestamp: new Date().toISOString(),
      mode: 'transparent',
      error: err.message,
    });
    if (!res.headersSent) {
      res.status(502).json({ error: 'upstream error', message: err.message });
    }
  });

  if (!isGet && bodyStr) {
    upstreamReq.write(bodyStr);
  }
  upstreamReq.end();
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export const app = express();
app.use(express.json({ limit: '10mb' }));

const PORT = parseInt(process.env['PORT'] ?? '4444', 10);
const SCENARIO_NAME = process.env['SCENARIO'] ?? 'echo';
const scenario = loadScenario(SCENARIO_NAME);
const isTransparent = scenario === null;
const effectiveScenarioName = isTransparent ? 'transparent' : scenario.name;

if (!isTransparent) {
  console.log(`[proxy] Loaded scenario: "${scenario.name}" — ${scenario.description}`);
}
console.log(`[proxy] Mode: ${isTransparent ? 'transparent (forwarding to api.anthropic.com)' : 'mock'}`);
console.log(`[proxy] Captures → ${sessionDir}`);

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', scenario: effectiveScenarioName, mode: isTransparent ? 'transparent' : 'mock' });
});

// Anthropic Models list
app.get('/v1/models', (req: Request, res: Response) => {
  if (isTransparent) {
    transparentForward(req, res, req.path);
    return;
  }
  res.json({
    data: [{ id: 'claude-sonnet-4-6', object: 'model', created: 0, owned_by: 'anthropic' }],
  });
});

// Main endpoint
app.post('/v1/messages', (req: Request, res: Response) => {
  if (isTransparent) {
    transparentForward(req, res, req.path);
    return;
  }

  const body = req.body as MessagesRequest;
  const seq = seqCounter;

  writeCapture('request', { seq, timestamp: new Date().toISOString(), body });
  console.log(`[proxy] → request #${seq} (model=${body.model ?? 'unknown'}, stream=${body.stream ?? false})`);

  let response: AnthropicResponse;
  try {
    response = buildResponse(scenario, body);
  } catch (err) {
    console.error('[proxy] Error building response:', err);
    res.status(500).json({ error: 'proxy internal error' });
    return;
  }

  writeCapture('response', { seq, timestamp: new Date().toISOString(), body: response });
  console.log(`[proxy] ← response #${seq}: "${(response.content[0] as { text?: string }).text?.slice(0, 80) ?? ''}..."`);

  writeSummary(scenario.name, toolCallsDetected);

  if (body.stream === true) {
    sendStreamingResponse(res, response);
  } else {
    res.json(response);
  }
});

// Catch-all: transparent forward for any other path (only active in transparent mode)
app.all('*', (req: Request, res: Response) => {
  if (isTransparent) {
    transparentForward(req, res, req.path);
    return;
  }
  res.status(404).json({ error: 'not found', path: req.path });
});

// Graceful shutdown → final summary
process.on('SIGTERM', () => {
  writeSummary(effectiveScenarioName, toolCallsDetected);
  console.log('[proxy] SIGTERM received, summary written.');
  process.exit(0);
});

process.on('SIGINT', () => {
  writeSummary(effectiveScenarioName, toolCallsDetected);
  console.log('[proxy] SIGINT received, summary written.');
  process.exit(0);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`[proxy] Listening on http://localhost:${PORT}`);
  });
}
