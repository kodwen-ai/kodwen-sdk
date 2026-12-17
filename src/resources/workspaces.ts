/**
 * Workspaces — the durable record of a folder a device works in (`/v1/workspaces`).
 *
 *   `GET    /v1/workspaces`        — the caller's workspaces, newest first (`list`, HTTP 200)
 *   `POST   /v1/workspaces`        — create, or converge on one row per `client_key` (`upsert`, 200/201)
 *   `PATCH  /v1/workspaces/{id}`   — rename / re-root / toggle sync (`update`, HTTP 200)
 *   `DELETE /v1/workspaces/{id}`   — delete (`remove`, HTTP 200 `{ deleted: true, id }`)
 *
 * A workspace is owned by the caller (`owner_kind='user'`): an id the caller does not own answers
 * `404`, never `403`. `upsert` is keyed on `client_key`, so the same folder created twice — or from a
 * second device — converges on ONE row instead of forking a duplicate.
 */
import { type CodaiRequestExtensions, type HttpClient } from '../http';
import { type Body, type Mutable, type Reply, type Schema, stripUndefined } from './_shared';

/** Per-call overrides accepted by every method in this file. */
type CallOpts = { ext?: CodaiRequestExtensions; signal?: AbortSignal };

/** The wire shape of a workspace (snake_case, `client_key` included). */
export type Workspace = Schema<'Workspace'>;
/** `{ workspaces: Workspace[] }` (HTTP 200). */
export type WorkspaceList = Schema<'WorkspaceList'>;
/**
 * `{ client_key, name, kind?, location?, roots?, default_branch?, color?, sync_enabled? }` —
 * `client_key` and `name` are required; `kind` defaults to `folder`, `location` to `local`, `roots` to `[]`.
 */
export type WorkspaceUpsertBody = Mutable<Body<'upsertWorkspace'>>;
/** `{ name?, roots?, sync_enabled? }` — at least one of the three must be present. */
export type WorkspacePatchBody = Mutable<Body<'updateWorkspace'>>;
/** `{ deleted: true, id }` (HTTP 200). */
export type WorkspaceDeleted = Reply<'deleteWorkspace', 200>;

export class Workspaces {
  constructor(private readonly http: HttpClient) {}

  /**
   * `GET /v1/workspaces` (`200`) — the caller's workspaces, most recently updated first (up to 200).
   */
  list(opts: CallOpts = {}): Promise<WorkspaceList> {
    return this.http.json<WorkspaceList>('/v1/workspaces', {
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * `POST /v1/workspaces` (`200` updated / `201` created) — upsert keyed on `client_key`: a device that
   * creates the same workspace twice, or from a second device, converges on one row. The response is the
   * stored workspace either way.
   */
  upsert(body: WorkspaceUpsertBody, opts: CallOpts = {}): Promise<Workspace> {
    return this.http.json<Workspace>('/v1/workspaces', {
      method: 'POST',
      body: stripUndefined(body),
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * `PATCH /v1/workspaces/{id}` (`200`) — rename, replace `roots` and/or toggle `sync_enabled`. An id the
   * caller does not own is `404`.
   */
  update(id: string, body: WorkspacePatchBody, opts: CallOpts = {}): Promise<Workspace> {
    return this.http.json<Workspace>(`/v1/workspaces/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: stripUndefined(body),
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * `DELETE /v1/workspaces/{id}` (`200`) — delete the workspace and answer `{ deleted: true, id }`. An id
   * the caller does not own is `404`.
   */
  remove(id: string, opts: CallOpts = {}): Promise<WorkspaceDeleted> {
    return this.http.json<WorkspaceDeleted>(`/v1/workspaces/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      ext: opts.ext,
      signal: opts.signal,
    });
  }
}
