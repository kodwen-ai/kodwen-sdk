/**
 * `/v1/index*` - index-now: submit one URL (or one domain) to Codwen's own
 * search index so the next crawl run fetches it before the rest of the queue,
 * and read back what became of a submission. A host that is new is registered
 * and the URL (or a domain's homepage) enters the crawl frontier at top
 * priority; a refused submission (delisted host, invalid URL) is recorded with
 * the reason in `note` instead of being enqueued. Reads and writes need a key
 * carrying `index:write`; nothing is billed.
 */
import { type CodaiRequestExtensions, type HttpClient } from '../http';
import { type Body, type Reply } from './_shared';

type CallOpts = { ext?: CodaiRequestExtensions; signal?: AbortSignal };

export class Index {
  constructor(private readonly http: HttpClient) {}

  /**
   * `POST /v1/index` - submit exactly one `url` or one `domain`.
   * The recorded submission comes back either way; a refusal (delisted host or
   * an invalid URL) has `status: 'refused'` with the reason in `note`.
   */
  submit(body: Body<'submitIndex'>, opts: CallOpts = {}): Promise<Reply<'submitIndex'>> {
    return this.http.json<Reply<'submitIndex'>>('/v1/index', {
      method: 'POST',
      body,
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** `GET /v1/index/{id}` - one submission with the status derived from the crawl; 404 when unknown. */
  get(id: number, opts: CallOpts = {}): Promise<Reply<'getIndexSubmission'>> {
    return this.http.json<Reply<'getIndexSubmission'>>(`/v1/index/${id}`, {
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** `GET /v1/index` - the most recent submissions, newest first, at most `limit` (default 20, max 100). */
  list(
    params: { limit?: number } = {},
    opts: CallOpts = {},
  ): Promise<Reply<'listIndexSubmissions'>> {
    return this.http.json<Reply<'listIndexSubmissions'>>('/v1/index', {
      query: { limit: params.limit },
      ext: opts.ext,
      signal: opts.signal,
    });
  }
}
