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

const SUBMISSION = {
  id: 42,
  url: 'https://example.com/page',
  host: 'example.com',
  kind: 'url',
  status: 'queued',
  note: null,
  created_at: '2026-12-17T09:00:00Z',
};

describe('client.index', () => {
  it('submit posts the url and returns the recorded submission', async () => {
    const seen = capture({ ok: true, submission: SUBMISSION });
    const r = await mk().index.submit({ url: 'https://example.com/page' });
    expect(route(seen[0]!)).toBe('POST /v1/index');
    expect(seen[0]!.body).toEqual({ url: 'https://example.com/page' });
    expect(r.submission.id).toBe(42);
    expect(r.submission.status).toBe('queued');
  });

  it('submit accepts a domain instead of a url, and a refusal is still a 200', async () => {
    const seen = capture({
      ok: true,
      submission: { ...SUBMISSION, kind: 'domain', status: 'refused', note: 'host is delisted' },
    });
    const r = await mk().index.submit({ domain: 'example.com' });
    expect(route(seen[0]!)).toBe('POST /v1/index');
    expect(seen[0]!.body).toEqual({ domain: 'example.com' });
    expect(r.submission.status).toBe('refused');
    expect(r.submission.note).toBe('host is delisted');
  });

  it('get reads one submission by id', async () => {
    const seen = capture({ ok: true, submission: SUBMISSION });
    const r = await mk().index.get(42);
    expect(route(seen[0]!)).toBe('GET /v1/index/42');
    expect(r.submission.host).toBe('example.com');
  });

  it('list passes the limit as a query parameter', async () => {
    const seen = capture({ ok: true, submissions: [SUBMISSION] });
    const r = await mk().index.list({ limit: 5 });
    expect(route(seen[0]!)).toBe('GET /v1/index?limit=5');
    expect(r.submissions).toHaveLength(1);
  });

  it('list omits the query string when no limit is asked for', async () => {
    const seen = capture({ ok: true, submissions: [] });
    await mk().index.list();
    expect(route(seen[0]!)).toBe('GET /v1/index');
  });

  it('every index operation is mapped for OpenAPI parity', () => {
    expect(OPERATION_METHODS['submitIndex']).toBe('index.submit');
    expect(OPERATION_METHODS['getIndexSubmission']).toBe('index.get');
    expect(OPERATION_METHODS['listIndexSubmissions']).toBe('index.list');
    const c = mk();
    expect(typeof c.index.submit).toBe('function');
    expect(typeof c.index.get).toBe('function');
    expect(typeof c.index.list).toBe('function');
  });
});
