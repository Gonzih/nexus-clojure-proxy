// Must be set before proxy.ts is imported so module-level loadScenario('echo') works
process.env['SCENARIO'] = 'echo';

import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app } from './proxy';

const capturesDir = path.resolve(process.cwd(), 'captures');

afterAll(() => {
  if (fs.existsSync(capturesDir)) {
    fs.rmSync(capturesDir, { recursive: true, force: true });
  }
});

describe('GET /health', () => {
  it('returns { status: "ok" }', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('includes scenario and mode fields', async () => {
    const res = await request(app).get('/health');
    expect(res.body).toHaveProperty('scenario');
    expect(res.body).toHaveProperty('mode');
  });
});

describe('GET /v1/models', () => {
  it('returns 200 with a data array', async () => {
    const res = await request(app).get('/v1/models');
    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
  });

  it('data array contains at least one model', async () => {
    const res = await request(app).get('/v1/models');
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('first model has an id field', async () => {
    const res = await request(app).get('/v1/models');
    expect(res.body.data[0]).toHaveProperty('id');
  });
});

describe('POST /v1/messages — echo scenario', () => {
  const echoBody = {
    model: 'claude-sonnet-4-6',
    messages: [{ role: 'user', content: 'test message' }],
  };

  it('returns 200', async () => {
    const res = await request(app).post('/v1/messages').send(echoBody);
    expect(res.status).toBe(200);
  });

  it('response has required Anthropic fields: id, type, role, content, model, stop_reason', async () => {
    const res = await request(app).post('/v1/messages').send(echoBody);
    expect(res.body).toHaveProperty('id');
    expect(res.body).toHaveProperty('type');
    expect(res.body).toHaveProperty('role');
    expect(res.body).toHaveProperty('content');
    expect(res.body).toHaveProperty('model');
    expect(res.body).toHaveProperty('stop_reason');
  });

  it('role is "assistant"', async () => {
    const res = await request(app).post('/v1/messages').send(echoBody);
    expect(res.body.role).toBe('assistant');
  });

  it('content[0].type is "text"', async () => {
    const res = await request(app).post('/v1/messages').send(echoBody);
    expect(res.body.content[0].type).toBe('text');
  });

  it('echo response text contains the user message', async () => {
    const res = await request(app)
      .post('/v1/messages')
      .send({ ...echoBody, messages: [{ role: 'user', content: 'unique content xyz' }] });
    expect(res.body.content[0].text).toContain('unique content xyz');
  });
});

describe('POST /v1/messages — streaming', () => {
  const streamBody = {
    model: 'claude-sonnet-4-6',
    messages: [{ role: 'user', content: 'stream test' }],
    stream: true,
  };

  it('returns content-type text/event-stream', async () => {
    const res = await request(app).post('/v1/messages').send(streamBody);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
  });

  it('response body contains SSE events', async () => {
    const res = await request(app).post('/v1/messages').send(streamBody);
    expect(res.text).toContain('event: message_start');
    expect(res.text).toContain('event: message_stop');
  });
});

describe('Captures', () => {
  it('captures/ directory exists after a POST /v1/messages request', async () => {
    await request(app)
      .post('/v1/messages')
      .send({ model: 'claude-sonnet-4-6', messages: [{ role: 'user', content: 'capture test' }] });
    expect(fs.existsSync(capturesDir)).toBe(true);
  });

  it('session subdirectory contains request and response capture files', async () => {
    await request(app)
      .post('/v1/messages')
      .send({ model: 'claude-sonnet-4-6', messages: [{ role: 'user', content: 'capture files test' }] });

    const sessions = fs.readdirSync(capturesDir);
    expect(sessions.length).toBeGreaterThan(0);

    const sessionPath = path.join(capturesDir, sessions[0]);
    const files = fs.readdirSync(sessionPath);
    const hasRequest = files.some((f) => f.includes('_request.json'));
    const hasResponse = files.some((f) => f.includes('_response.json'));
    expect(hasRequest).toBe(true);
    expect(hasResponse).toBe(true);
  });
});

describe('404 for unknown routes', () => {
  it('returns 404 for unknown paths in mock mode', async () => {
    const res = await request(app).get('/unknown/path');
    expect(res.status).toBe(404);
  });
});
