/**
 * Background runs — a fire-and-forget agent run dispatched from a session.
 *
 *   `POST /v1/sessions/{id}/background` — queue a run from the origin session (`dispatch`, HTTP 202)
 *   `GET  /v1/background-runs?session=` — the runs dispatched from a session (`list`, HTTP 200)
 *
 * A background run IS an environment task that also remembers the session/turn it came from
 * (`origin_session_id`), so there is no separate spend path: the dispatch is admitted through the same
 * environment-task budget (`402` when the wallet cannot cover it) and the finish path appends the result
 * back into the origin session. `dispatch` needs developer+ on the session's environment; `list` needs the
 * caller to own the session.
 */
import { type CodaiRequestExtensions, type HttpClient } from '../http';
import { type Body, type Mutable, type Reply, type Schema, stripUndefined } from './_shared';

/** Per-call overrides accepted by every method in this file. */
type CallOpts = { ext?: CodaiRequestExtensions; signal?: AbortSignal };

/** `{ prompt, target?, notify? }` — `prompt` is required; `target` defaults to `cloud`, `notify` to `done`. */
export type BackgroundRunDispatchBody = Mutable<Body<'dispatchBackgroundRun'>>;
/** `{ run_id }` — the `environment_tasks` id of the queued run (HTTP 202). */
export type BackgroundRunDispatched = Reply<'dispatchBackgroundRun', 202>;
/** `{ data: EnvironmentTask[] }` — the runs dispatched from the session, newest first (HTTP 200). */
export type BackgroundRunList = Schema<'BackgroundRunList'>;

export class BackgroundRuns {
  constructor(private readonly http: HttpClient) {}

  /**
   * `POST /v1/sessions/{id}/background` (`202`) — queue a run from the ORIGIN session (`id` is a server UUID
   * or a `session_key`). The run needs the session to be bound to an environment and the caller to be
   * developer+ on it; a wallet that cannot cover the run is `402`. The origin session is told a `system`
   * message naming the run id.
   */
  dispatch(
    sessionId: string,
    body: BackgroundRunDispatchBody,
    opts: CallOpts = {},
  ): Promise<BackgroundRunDispatched> {
    return this.http.json<BackgroundRunDispatched>(
      `/v1/sessions/${encodeURIComponent(sessionId)}/background`,
      {
        method: 'POST',
        body: stripUndefined(body),
        ext: opts.ext,
        signal: opts.signal,
      },
    );
  }

  /**
   * `GET /v1/background-runs?session=` (`200`) — the runs dispatched from the session, most recent first
   * (up to 100). The caller must own the session.
   */
  list(session: string, opts: CallOpts = {}): Promise<BackgroundRunList> {
    return this.http.json<BackgroundRunList>('/v1/background-runs', {
      query: { session },
      ext: opts.ext,
      signal: opts.signal,
    });
  }
}
