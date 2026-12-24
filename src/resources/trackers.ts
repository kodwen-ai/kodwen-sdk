/**
 * `/v1/trackers/*` — the cloud mirror of the per-repo tracker index: what each
 * repository's trackers and drift findings looked like the last time its owner
 * pushed. Read with `projects:read`, push with `projects:write`. The mirror never
 * replaces git (which owns *what* the trackers are) or agentq (which owns *where*
 * the work sits) — it only makes the index readable from anywhere.
 */
import { type CodaiRequestExtensions, type HttpClient } from '../http';
import { type Body, type Reply } from './_shared';

type CallOpts = { ext?: CodaiRequestExtensions; signal?: AbortSignal };

/** One repository inside an ingest push: the raw `trackerIndex` entry, redacted server-side. */
export type TrackerIngestRepo = {
  /** Repository name as the index spells it. Required, 1–120 characters. */
  repo: string;
  /** Working-tree root; stored as its last path segment, never as an absolute path. */
  root?: string | null;
  /** Pip commit info; only a non-empty `head` / `branch` survive. */
  git?: { head?: string | null; branch?: string | null } | null;
  /** The tracker index document itself, stored as-is. */
  trackers?: unknown;
  /** Drift findings the index carries. */
  drift?: unknown;
  /** Omit to inherit the linked project's visibility; `private` unless the project is public. */
  visibility?: 'public' | 'private';
};

/** What the gateway answers after storing a push: one entry per repository written. */
export type TrackerIngestResult = Reply<'ingestTrackerIndex'>;

export class Trackers {
  constructor(private readonly http: HttpClient) {}

  /** `GET /v1/trackers` — the repositories you may see, one summary each, the index left out. */
  list(opts: CallOpts = {}): Promise<Reply<'listTrackers'>> {
    return this.http.json<Reply<'listTrackers'>>('/v1/trackers', {
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** `GET /v1/trackers/{repo}` — the last index pushed for one repository, verbatim; 404 when it is not yours to see. */
  get(repo: string, opts: CallOpts = {}): Promise<Reply<'getTracker'>> {
    return this.http.json<Reply<'getTracker'>>(`/v1/trackers/${encodeURIComponent(repo)}`, {
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * `POST /v1/trackers/ingest` — push the index an agent already builds locally.
   * Idempotent per `(owner, repo)`: a second push replaces the first, it never appends.
   */
  ingest(
    body: Body<'ingestTrackerIndex'> & { repos: TrackerIngestRepo[] },
    opts: CallOpts = {},
  ): Promise<TrackerIngestResult> {
    return this.http.json<TrackerIngestResult>('/v1/trackers/ingest', {
      method: 'POST',
      body,
      ext: opts.ext,
      signal: opts.signal,
    });
  }
}
