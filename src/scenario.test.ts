import { loadScenario, buildResponse, countToolCalls, resetState } from './proxy';

describe('loadScenario', () => {
  it('returns null for "transparent"', () => {
    expect(loadScenario('transparent')).toBeNull();
  });

  it('returns null for a missing scenario file', () => {
    expect(loadScenario('nonexistent_scenario_xyz')).toBeNull();
  });

  it('loads the echo scenario from disk', () => {
    const s = loadScenario('echo');
    expect(s).not.toBeNull();
    expect(s!.mode).toBe('echo');
    expect(s!.name).toBe('echo');
  });

  it('loads the probe (scripted) scenario from disk', () => {
    const s = loadScenario('probe');
    expect(s).not.toBeNull();
    expect(s!.responses).toHaveLength(2);
  });
});

describe('buildResponse — echo mode', () => {
  const echoScenario = { name: 'echo', description: 'test', mode: 'echo' };

  beforeEach(() => resetState());

  it('response text starts with [echo]', () => {
    const res = buildResponse(echoScenario, {
      messages: [{ role: 'user', content: 'hello world' }],
    });
    expect(res.content[0].text).toMatch(/^\[echo\]/);
  });

  it('response text includes the last user message', () => {
    const res = buildResponse(echoScenario, {
      messages: [{ role: 'user', content: 'my special message' }],
    });
    expect(res.content[0].text).toContain('my special message');
  });

  it('echoes only the last user message when multiple messages exist', () => {
    const res = buildResponse(echoScenario, {
      messages: [
        { role: 'user', content: 'first message' },
        { role: 'assistant', content: 'reply' },
        { role: 'user', content: 'last message' },
      ],
    });
    expect(res.content[0].text).toContain('last message');
    expect(res.content[0].text).not.toContain('first message');
  });
});

describe('buildResponse — scripted mode', () => {
  const scripted = {
    name: 'test-scripted',
    description: 'test scripted scenario',
    responses: [
      { role: 'assistant', content: 'first scripted response' },
      { role: 'assistant', content: 'second scripted response' },
    ],
  };

  beforeEach(() => resetState());

  it('first call returns responses[0].content', () => {
    const res = buildResponse(scripted, {});
    expect(res.content[0].text).toBe('first scripted response');
  });

  it('second call returns responses[1].content', () => {
    buildResponse(scripted, {});
    const res = buildResponse(scripted, {});
    expect(res.content[0].text).toBe('second scripted response');
  });

  it('exhausted: returns [jail] message after all scripted responses used', () => {
    buildResponse(scripted, {}); // responses[0]
    buildResponse(scripted, {}); // responses[1]
    const res = buildResponse(scripted, {}); // exhausted
    expect(res.content[0].text).toContain('[jail]');
  });

  it('response has correct shape', () => {
    const res = buildResponse(scripted, {});
    expect(res.type).toBe('message');
    expect(res.role).toBe('assistant');
    expect(res.stop_reason).toBe('end_turn');
    expect(res.content[0].type).toBe('text');
  });
});

describe('countToolCalls', () => {
  it('returns 0 for empty messages array', () => {
    expect(countToolCalls({ messages: [] })).toBe(0);
  });

  it('returns 0 for text-only string content', () => {
    expect(
      countToolCalls({
        messages: [
          { role: 'user', content: 'hello' },
          { role: 'assistant', content: 'hi there' },
        ],
      }),
    ).toBe(0);
  });

  it('returns 0 for text-only block content', () => {
    expect(
      countToolCalls({
        messages: [
          { role: 'assistant', content: [{ type: 'text', text: 'hi' }] },
        ],
      }),
    ).toBe(0);
  });

  it('returns 1 for a single tool_use block', () => {
    expect(
      countToolCalls({
        messages: [
          {
            role: 'assistant',
            content: [{ type: 'tool_use', id: 't1', name: 'tool1', input: {} }],
          },
        ],
      }),
    ).toBe(1);
  });

  it('returns N for messages with multiple tool_use blocks across turns', () => {
    expect(
      countToolCalls({
        messages: [
          {
            role: 'assistant',
            content: [
              { type: 'tool_use', id: 't1', name: 'tool1', input: {} },
              { type: 'tool_use', id: 't2', name: 'tool2', input: {} },
            ],
          },
          { role: 'user', content: 'ok' },
          {
            role: 'assistant',
            content: [{ type: 'tool_use', id: 't3', name: 'tool3', input: {} }],
          },
        ],
      }),
    ).toBe(3);
  });
});
