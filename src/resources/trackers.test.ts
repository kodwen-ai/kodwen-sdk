import { afterEach, describe, expect, it, vi } from 'vitest';
import { Codai } from '../index';
import { OPERATION_METHODS } from '../operations';

type Seen = { url: string; method: string; body: unknown };

function capture(payload: unknown, status = 200) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      seen.push({
        url,
        method: init.method ?? 'GET',
        body:
          typeof init.body === 'string' && headers.get('content-type')?.includes('json')
            ? JSON.parse(init.body)
            : init.body,
      });
      return new Response(JSON.stringify(payload), { status });
    }),
  );
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

const mk = () => new Codai({ apiKey: 'sk-test', baseUrl: 'https://gateway.test', maxRetries: 0 });
const route = (s: Seen) => `${s.method} ${s.url.replace(/^https:\/\/gateway\.test/, '')}`;

describe('client.trackers', () => {
  it('list reads the summary collection and never asks for an index', async () => {
    const seen = capture({ trackers: [{ repo: 'codai', trackers: 3 }] });
    const r = await mk().trackers.list();
    expect(route(seen[0]!)).toBe('GET /v1/trackers');
    expect(r.trackers).toHaveLength(1);
  });

  it('get percent-encodes the repository name', async () => {
    const seen = capture({ repo: 'my repo', index: {} });
    await mk().trackers.get('my repo');
    expect(route(seen[0]!)).toBe('GET /v1/trackers/my%20repo');
  });

  it('ingest posts the repos envelope as JSON', async () => {
    const seen = capture({ repos: ['codai'], count: 1 });
    await mk().trackers.ingest({
      version: 1,
      repos: [{ repo: 'codai', root: 'E:\\gh\\codai', git: { head: 'abc', branch: 'main' } }],
    });
    expect(route(seen[0]!)).toBe('POST /v1/trackers/ingest');
    expect(seen[0]!.body).toMatchObject({
      version: 1,
      repos: [{ repo: 'codai', git: { head: 'abc', branch: 'main' } }],
    });
  });

  it('every tracker operation is mapped for OpenAPI parity', () => {
    expect(OPERATION_METHODS['listTrackers']).toBe('trackers.list');
    expect(OPERATION_METHODS['getTracker']).toBe('trackers.get');
    expect(OPERATION_METHODS['ingestTrackerIndex']).toBe('trackers.ingest');
    const c = mk();
    expect(typeof c.trackers.list).toBe('function');
    expect(typeof c.trackers.get).toBe('function');
    expect(typeof c.trackers.ingest).toBe('function');
  });
});
