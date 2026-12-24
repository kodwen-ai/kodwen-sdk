import { afterEach, describe, expect, it, vi } from 'vitest';
import { Codai, CodaiError } from '../index';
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

describe('client.tools.indexNow', () => {
  it('indexNow posts the url and returns the recorded submission', async () => {
    const seen = capture({ ok: true, submission: SUBMISSION });
    const r = await mk().tools.indexNow({ url: 'https://example.com/page' });
    expect(route(seen[0]!)).toBe('POST /v1/tools/index-now');
    expect(seen[0]!.body).toEqual({ url: 'https://example.com/page' });
    expect(r.ok).toBe(true);
    expect(r.submission.id).toBe(42);
    expect(r.submission.host).toBe('example.com');
  });

  it('indexNow accepts a domain, and a delisted host is a refused submission on a 200', async () => {
    const seen = capture({
      ok: true,
      submission: { ...SUBMISSION, kind: 'domain', status: 'refused', note: 'delisted' },
    });
    const r = await mk().tools.indexNow({ domain: 'example.com' });
    expect(route(seen[0]!)).toBe('POST /v1/tools/index-now');
    expect(seen[0]!.body).toEqual({ domain: 'example.com' });
    expect(r.submission.status).toBe('refused');
    expect(r.submission.note).toBe('delisted');
  });

  it('indexNow surfaces a 400 refusal as a CodaiError with the gateway error code', async () => {
    capture(
      {
        error: {
          message: 'url must be http(s)',
          type: 'invalid_request_error',
          code: 'invalid_url',
        },
      },
      400,
    );
    const err = await mk()
      .tools.indexNow({ url: 'ftp://example.com' })
      .catch((e) => e);
    expect(err).toBeInstanceOf(CodaiError);
    expect(err.status).toBe(400);
    expect(err.code).toBe('invalid_url');
  });

  it('the operation is mapped for OpenAPI parity', () => {
    expect(OPERATION_METHODS['toolsIndexNow']).toBe('tools.indexNow');
    const c = mk();
    expect(typeof c.tools.indexNow).toBe('function');
  });
});
