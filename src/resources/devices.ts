/** `/v1/devices/*` — devices bound to your account + the aggregated dispatch inbox. */
import { type CodaiRequestExtensions, type HttpClient } from '../http';
import { type Body, type Mutable, type Reply, type Schema } from './_shared';

export type Device = Schema<'DeviceListItem'>;
export type DevicePatch = Mutable<Body<'updateDevice'>>;
export type DevicePatched = Reply<'updateDevice'>;
export type DispatchInbox = Reply<'getMyDispatchInbox'>;
export type DevicePluginItem = Schema<'DevicePluginItem'>;
export type DevicePluginInventories = Reply<'listDevicePlugins'>;
export type DevicePluginsPut = Mutable<Body<'putDevicePlugins'>>;
// DSC-0100: the authorised-device registry.
export type DeviceAuthorization = Schema<'DeviceAuthorization'>;
export type DeviceBackupStatus = Mutable<Schema<'DeviceBackupStatus'>>;

type CallOpts = { ext?: CodaiRequestExtensions; signal?: AbortSignal };

/** `/v1/devices/authorizations/*` (DSC-0100) — the authorised-device registry; a revocation is sticky and cascades. */
export class DeviceAuthorizations {
  constructor(private readonly http: HttpClient) {}

  /** `GET /v1/devices/authorizations` — newest first, revoked and pending ones included. */
  async list(opts: CallOpts = {}): Promise<DeviceAuthorization[]> {
    const raw = await this.http.json<Reply<'listDeviceAuthorizations'>>(
      '/v1/devices/authorizations',
      { ext: opts.ext, signal: opts.signal },
    );
    return [...raw.authorizations];
  }

  /**
   * `POST /v1/devices/authorizations/{id}/revoke` — revokes the device for good, with its keys, agent grants, vault
   * approval keys, push token, open link requests and sign-in. A second call answers `revoked: null`.
   */
  revoke(
    id: string,
    reason?: string,
    opts: CallOpts = {},
  ): Promise<Reply<'revokeDeviceAuthorization'>> {
    return this.http.json<Reply<'revokeDeviceAuthorization'>>(
      `/v1/devices/authorizations/${encodeURIComponent(id)}/revoke`,
      {
        method: 'POST',
        body: reason === undefined ? {} : { reason },
        ext: opts.ext,
        signal: opts.signal,
        noRetry: true,
      },
    );
  }
}

/** `/v1/devices/enrollments/*` (DSC-0100) — one-time enrolment tokens for backup devices (pi, nas). */
export class DeviceEnrollments {
  constructor(private readonly http: HttpClient) {}

  /** `POST /v1/devices/enrollments` — from an authorised full-access device; the token is answered once (201). */
  create(
    body: Mutable<Body<'createDeviceEnrollment'>>,
    opts: CallOpts = {},
  ): Promise<Reply<'createDeviceEnrollment', 201>> {
    return this.http.json<Reply<'createDeviceEnrollment', 201>>('/v1/devices/enrollments', {
      method: 'POST',
      body: { ...body },
      ext: opts.ext,
      signal: opts.signal,
      noRetry: true,
    });
  }

  /**
   * `POST /v1/devices/enrollments/redeem` — called by the backup device itself (the token is the credential); answers
   * its `backup.device` key once (201).
   */
  redeem(
    body: Mutable<Body<'redeemDeviceEnrollment'>>,
    opts: CallOpts = {},
  ): Promise<Reply<'redeemDeviceEnrollment', 201>> {
    return this.http.json<Reply<'redeemDeviceEnrollment', 201>>('/v1/devices/enrollments/redeem', {
      method: 'POST',
      body: { ...body },
      ext: opts.ext,
      signal: opts.signal,
      noRetry: true,
    });
  }
}

export class Devices {
  readonly authorizations: DeviceAuthorizations;
  readonly enrollments: DeviceEnrollments;

  constructor(private readonly http: HttpClient) {
    this.authorizations = new DeviceAuthorizations(http);
    this.enrollments = new DeviceEnrollments(http);
  }

  /**
   * `POST /v1/devices/authorize` (DSC-0100) — this device (pc, phone, cloud-executor) authorises itself with the full
   * key minted for its device id; 201 when new, 200 when it was already authorised.
   */
  authorize(
    body: Mutable<Body<'authorizeDevice'>>,
    opts: CallOpts = {},
  ): Promise<Reply<'authorizeDevice'>> {
    return this.http.json<Reply<'authorizeDevice'>>('/v1/devices/authorize', {
      method: 'POST',
      body: { ...body },
      ext: opts.ext,
      signal: opts.signal,
      noRetry: true,
    });
  }

  /** `GET /v1/devices/self` (DSC-0100) — the authorisation the calling key belongs to. */
  async selfAuthorization(opts: CallOpts = {}): Promise<DeviceAuthorization> {
    const raw = await this.http.json<Reply<'getOwnDeviceAuthorization'>>('/v1/devices/self', {
      ext: opts.ext,
      signal: opts.signal,
    });
    return raw.authorization;
  }

  /** `POST /v1/devices/self/heartbeat` (DSC-0100) — `last_seen_at`, plus an optional backup summary (counts only). */
  async heartbeat(backup?: DeviceBackupStatus, opts: CallOpts = {}): Promise<DeviceAuthorization> {
    const raw = await this.http.json<Reply<'sendDeviceHeartbeat'>>('/v1/devices/self/heartbeat', {
      method: 'POST',
      body: backup === undefined ? {} : { backup },
      ext: opts.ext,
      signal: opts.signal,
      noRetry: true,
    });
    return raw.authorization;
  }

  /** `GET /v1/devices` — most recently seen first. */
  async list(opts: CallOpts = {}): Promise<Device[]> {
    const raw = await this.http.json<Reply<'listDevices'>>('/v1/devices', {
      ext: opts.ext,
      signal: opts.signal,
    });
    return [...(raw.devices ?? [])];
  }

  /** `PATCH /v1/devices/{id}` — push token and/or capabilities. */
  update(id: string, body: DevicePatch, opts: CallOpts = {}): Promise<DevicePatched> {
    return this.http.json<DevicePatched>(`/v1/devices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** `DELETE /v1/devices/{id}` */
  delete(id: string, opts: CallOpts = {}): Promise<Reply<'deleteDevice'>> {
    return this.http.json<Reply<'deleteDevice'>>(`/v1/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** `GET /v1/devices/plugins` — MR-40: installed CLAP/VST3 plugins per device (validator-failed ones left out). */
  plugins(opts: CallOpts = {}): Promise<DevicePluginInventories> {
    return this.http.json<DevicePluginInventories>('/v1/devices/plugins', { ext: opts.ext, signal: opts.signal });
  }

  /** `PUT /v1/devices/{id}/plugins` — MR-40: replace a device's plugin inventory after a scan (no local paths). */
  setPlugins(id: string, body: DevicePluginsPut, opts: CallOpts = {}): Promise<Reply<'putDevicePlugins'>> {
    return this.http.json<Reply<'putDevicePlugins'>>(`/v1/devices/${encodeURIComponent(id)}/plugins`, {
      method: 'PUT',
      body,
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * `POST /v1/keys/self/revoke` — the API key this client uses revokes ITSELF (sign out).
   * Every later call with it fails with 401.
   */
  revokeSelfKey(opts: CallOpts = {}): Promise<Reply<'revokeSelfKey'>> {
    return this.http.json<Reply<'revokeSelfKey'>>('/v1/keys/self/revoke', {
      method: 'POST',
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * `GET /v1/devices/me/dispatch?limit=` — pending controls dispatched at the
   * calling device (`x-codai-device` required) across all owned sessions.
   */
  dispatchInbox(query: { limit?: number } = {}, opts: CallOpts = {}): Promise<DispatchInbox> {
    return this.http.json<DispatchInbox>('/v1/devices/me/dispatch', {
      query: { limit: query.limit },
      ext: opts.ext,
      signal: opts.signal,
    });
  }
}
