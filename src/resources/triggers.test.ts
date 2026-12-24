import { afterEach, describe, expect, it, vi } from 'vitest';
import { Codai } from '../index';
import type { NotificationList, NotificationsArchived, NotificationsUnarchived } from './triggers';

type Seen = { url: string; method: string; body: unknown };

/** Stubs `fetch`; `payload` is the reply body, or a function of the request URL for per-route replies. */
function capture(payload: unknown) {
  const seen: Seen[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      seen.push({
        url,
        method: init.method ?? 'GET',
        body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
      });
      const reply =
        typeof payload === 'function' ? (payload as (u: string) => unknown)(url) : payload;
      return new Response(JSON.stringify(reply), { status: 200 });
    }),
  );
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

const mk = () => new Codai({ apiKey: 'sk-test', baseUrl: 'https://gateway.test', maxRetries: 0 });

describe('client.triggers / client.notifications', () => {
  it('maps every method to the gateway route', async () => {
    const seen = capture({ data: [] });
    const c = mk();
    await c.triggers.list();
    await c.triggers.create({ name: 'n', source: 'github', policy: { mode: 'smart' } } as never);
    await c.triggers.update('a b', { enabled: false } as never);
    await c.triggers.rotateSecret('t1');
    await c.triggers.test('t1', { severity: 'high' } as never);
    await c.triggers.events('t1', 10);
    await c.triggers.delete('t1');
    await c.notifications.list({ unread: true, limit: 5 });
    await c.notifications.markRead([1, 2]);
    await c.notifications.markRead();
    await c.notifications.delete(7);
    await c.notifications.deleteMany([3, 4]);
    expect(seen.map((s) => `${s.method} ${s.url.replace(/^https:\/\/gateway\.test/, '')}`)).toEqual(
      [
        'GET /v1/triggers',
        'POST /v1/triggers',
        'PATCH /v1/triggers/a%20b',
        'POST /v1/triggers/t1/rotate-secret',
        'POST /v1/triggers/t1/test',
        'GET /v1/triggers/t1/events?limit=10',
        'DELETE /v1/triggers/t1',
        'GET /v1/notifications?unread=1&limit=5',
        'POST /v1/notifications/read',
        'POST /v1/notifications/read',
        'DELETE /v1/notifications/7',
        'POST /v1/notifications/delete',
      ],
    );
    expect(seen[1]!.body).toEqual({ name: 'n', source: 'github', policy: { mode: 'smart' } });
    expect(seen[8]!.body).toEqual({ ids: [1, 2] });
    expect(seen[9]!.body).toEqual({});
    expect(seen[11]!.body).toEqual({ ids: [3, 4] });
  });

  it('pages the inbox or the Archive and archives / restores rows', async () => {
    const seen = capture((url: string) =>
      url.endsWith('/unarchive')
        ? { unarchived: 1 }
        : url.endsWith('/archive')
          ? { archived: 2 }
          : { data: [], nextBefore: 41 },
    );
    const c = mk();
    const page: NotificationList = await c.notifications.list({
      archived: true,
      before: 42,
      limit: 10,
    });
    await c.notifications.list({ unread: true });
    const archived: NotificationsArchived = await c.notifications.archive([3, 4]);
    await c.notifications.archive();
    const restored: NotificationsUnarchived = await c.notifications.unarchive([3]);
    expect(seen.map((s) => `${s.method} ${s.url.replace(/^https:\/\/gateway\.test/, '')}`)).toEqual(
      [
        'GET /v1/notifications?archived=1&limit=10&before=42',
        'GET /v1/notifications?unread=1',
        'POST /v1/notifications/archive',
        'POST /v1/notifications/archive',
        'POST /v1/notifications/unarchive',
      ],
    );
    // No ids = the whole inbox (`{}`), never an empty list (which the gateway rejects).
    expect(seen.slice(2).map((s) => s.body)).toEqual([{ ids: [3, 4] }, {}, { ids: [3] }]);
    expect([page.nextBefore, archived.archived, restored.unarchived]).toEqual([41, 2, 1]);
  });

  it('fireHook signs the raw body with the Codwen scheme (verifiable with the same HMAC)', async () => {
    const heads: Record<string, string>[] = [];
    const bodies: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, init: RequestInit) => {
        heads.push(init.headers as Record<string, string>);
        bodies.push(init.body as string);
        return new Response('{"accepted":true,"duplicate":false,"event_id":1}', { status: 202 });
      }),
    );
    const r = await mk().triggers.fireHook(
      't1',
      'whsec_x',
      { title: 'Down', severity: 'high' },
      { deliveryId: 'd1' },
    );
    expect(r).toMatchObject({ accepted: true });
    const sig = heads[0]!['x-codai-signature']!;
    const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(sig)!;
    const { createHmac } = await import('node:crypto');
    expect(m[2]).toBe(createHmac('sha256', 'whsec_x').update(`${m[1]}.${bodies[0]}`).digest('hex'));
    expect(heads[0]!['x-codai-delivery']).toBe('d1');
    expect(JSON.parse(bodies[0]!)).toEqual({ title: 'Down', severity: 'high' });
  });
});
