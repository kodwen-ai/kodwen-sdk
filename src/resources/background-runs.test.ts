import { afterEach, describe, expect, it, vi } from 'vitest';
import { Codai } from '../index';

type Seen = { url: string; method: string; body: unknown };

function capture(payload: unknown, status: number) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      seen.push({
        url: url.replace(/^https:\/\/gateway\.test/, ''),
        method: init.method ?? 'GET',
        body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
      });
      return new Response(JSON.stringify(payload), { status });
    }),
  );
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

const mk = () => new Codai({ apiKey: 'sk-test', baseUrl: 'https://gateway.test', maxRetries: 0 });

const SESSION = '3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b';

describe('client.backgroundRuns', () => {
  it('POSTs the dispatch body to /v1/sessions/{id}/background (202)', async () => {
    const seen = capture({ run_id: 'task-1' }, 202);
    const res = await mk().backgroundRuns.dispatch(SESSION, { prompt: 'summarise the log' });
    expect(res.run_id).toBe('task-1');
    expect(seen[0]).toMatchObject({
      url: `/v1/sessions/${SESSION}/background`,
      method: 'POST',
    });
    expect(seen[0]?.body).toEqual({ prompt: 'summarise the log' });
  });

  it('GETs /v1/background-runs?session= and returns the runs', async () => {
    const seen = capture({ data: [{ id: 'task-1' }] }, 200);
    const res = await mk().backgroundRuns.list(SESSION);
    expect(res.data).toHaveLength(1);
    expect(seen[0]?.url).toBe(`/v1/background-runs?session=${encodeURIComponent(SESSION)}`);
    expect(seen[0]?.method).toBe('GET');
  });
});
