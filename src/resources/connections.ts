/**
 * Connectors — display-only OAuth grants from the calling user to a first-party provider
 * (Google, GitHub, Microsoft, Brivio). Tokens are never returned and revoked grants are filtered out.
 * Distinct from studio publishing (`/v1/studio/connections`, channel-bound YouTube uploads).
 *
 *   GET    /v1/connections                      — the caller's provider connections (`list`)
 *   POST   /v1/connections/{provider}/start     — OAuth URL + signed state + PKCE verifier (`start`)
 *   POST   /v1/connections/{provider}/exchange  — finish with the redirect code (`exchange`)
 *   POST   /v1/connections/{provider}/send-mail — send one plain-text email from the grant (`sendMail`)
 *   DELETE /v1/connections/{id}                 — revoke at the provider + wipe the sealed tokens (`delete`)
 */
import { type CodaiRequestExtensions, type HttpClient } from '../http';

export type ConnectorProvider = 'google' | 'github' | 'microsoft' | 'brivio';

export interface Connection {
  id: string;
  provider: ConnectorProvider;
  displayName: string;
  avatarUrl: string | null;
  scopes: string[];
  status: 'active' | 'needs_reauth' | 'revoked';
  createdAt?: string;
}

type CallOpts = { ext?: CodaiRequestExtensions; signal?: AbortSignal };
const enc = encodeURIComponent;

export class Connections {
  constructor(private readonly http: HttpClient) {}

  /** The caller's connections; revoked ones are filtered out and tokens are never returned. */
  list(opts: CallOpts = {}): Promise<{ connections: Connection[] }> {
    return this.http.json('/v1/connections', { ext: opts.ext, signal: opts.signal });
  }

  /** Provider authorization URL + signed `state` + PKCE `codeVerifier` to keep server-side. */
  start(
    provider: ConnectorProvider,
    opts: CallOpts = {},
  ): Promise<{ authorizeUrl: string; state: string; codeVerifier: string; expiresInS: number }> {
    return this.http.json(`/v1/connections/${enc(provider)}/start`, {
      method: 'POST',
      body: {},
      noRetry: true,
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** Finish connecting: exchange the code (state + verifier checked) and store the token envelope-encrypted. */
  exchange(
    provider: ConnectorProvider,
    body: { code: string; state: string; codeVerifier: string },
    opts: CallOpts = {},
  ): Promise<{ connection: Connection }> {
    return this.http.json(`/v1/connections/${enc(provider)}/exchange`, {
      method: 'POST',
      body,
      noRetry: true,
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /**
   * Send ONE plain-text email FROM the user's own connected mailbox, using the send scope that provider
   * already granted (the send half of a connector). `connectionId` picks the grant when the user connected
   * several; it defaults to the oldest active one for that provider. `to` and `subject` must be one line.
   */
  sendMail(
    provider: ConnectorProvider,
    body: { to: string; subject: string; body: string; connectionId?: string },
    opts: CallOpts = {},
  ): Promise<{ sent: boolean; provider: ConnectorProvider; connectionId: string; messageId: string }> {
    return this.http.json(`/v1/connections/${enc(provider)}/send-mail`, {
      method: 'POST',
      body,
      noRetry: true,
      ext: opts.ext,
      signal: opts.signal,
    });
  }

  /** Disconnect: best-effort revoke at the provider, mark the connection `revoked` and wipe the tokens. */
  delete(id: string, opts: CallOpts = {}): Promise<void> {
    return this.http.json(`/v1/connections/${enc(id)}`, {
      method: 'DELETE',
      ext: opts.ext,
      signal: opts.signal,
    });
  }
}
