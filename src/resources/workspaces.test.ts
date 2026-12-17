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

const WS = {
  id: '3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b',
  owner_kind: 'user',
  owner_id: 'u-1',
  name: 'codwen',
  client_key: 'dev-1:codwen',
  kind: 'folder',
  location: 'local',
  host_device_id: null,
  visibility: 'private',
  roots: ['E:\\gh\\codai'],
  default_branch: 'main',
  color: null,
  sync_enabled: false,
  created_at: '2026-11-30T09:00:00Z',
  updated_at: '2026-11-30T09:00:00Z',
};

describe('client.workspaces', () => {
  it('GETs /v1/workspaces and returns the list as-is', async () => {
    const seen = capture({ workspaces: [WS] }, 200);
    const res = await mk().workspaces.list();
    expect(res.workspaces[0]?.client_key).toBe('dev-1:codwen');
    expect(seen[0]).toMatchObject({ url: '/v1/workspaces', method: 'GET' });
  });

  it('POSTs the upsert body to /v1/workspaces (201 = created)', async () => {
    const seen = capture(WS, 201);
    const res = await mk().workspaces.upsert({
      client_key: 'dev-1:codwen',
      name: 'codwen',
      roots: ['E:\\gh\\codai'],
    });
    expect(res.id).toBe(WS.id);
    expect(seen[0]).toMatchObject({ url: '/v1/workspaces', method: 'POST' });
    expect(seen[0]?.body).toMatchObject({ client_key: 'dev-1:codwen', name: 'codwen' });
  });

  it('PATCHes /v1/workspaces/{id} with only the provided fields', async () => {
    const seen = capture(WS, 200);
    await mk().workspaces.update(WS.id, { name: 'codwen' });
    expect(seen[0]).toMatchObject({ url: `/v1/workspaces/${WS.id}`, method: 'PATCH' });
    expect(seen[0]?.body).toEqual({ name: 'codwen' });
  });

  it('DELETEs /v1/workspaces/{id} and returns { deleted, id }', async () => {
    const seen = capture({ deleted: true, id: WS.id }, 200);
    const res = await mk().workspaces.remove(WS.id);
    expect(res).toMatchObject({ deleted: true });
    expect(seen[0]).toMatchObject({ url: `/v1/workspaces/${WS.id}`, method: 'DELETE' });
  });
});
