/**
 * The headers of every `app://` response and the content security policy (M0 plan 4.6; STD-SEC-02, -03).
 * The pages of the hidden window for printing have a stricter policy (`print/print-document.ts`).
 *
 * @remarks
 * Owns: the isolation headers, `X-Content-Type-Options` and the policy text, in one place.
 * Does not own: which responses get them (all of them, errors included: `handler.ts`) or the
 * `Content-Type`, `Content-Length` and range headers (`handler.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the policy starts from deny-all and adds only what the spikes prove necessary. It has
 * no `'unsafe-inline'` and no `'unsafe-eval'`; `'wasm-unsafe-eval'` allows WebAssembly compilation and
 * not JavaScript `eval` (WASM-16). A change to this text is the owner's decision.
 */

/** The content security policy of every `app://` response (M0 plan 4.6). */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Headers on every response: the three that make `crossOriginIsolated` true (PA-2), `nosniff` and
 * the policy.
 */
export const BASE_HEADERS: Readonly<Record<string, string>> = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
};

/** What a response adds to {@link BASE_HEADERS}. */
export interface ResponseHeaderInput {
  /** `Content-Type`, when the response has a body type. */
  readonly contentType?: string;
  /** `Content-Length` of the body that is sent (zero for an error). */
  readonly contentLength?: number;
  /** `Content-Range`, for 206 and 416. */
  readonly contentRange?: string;
  /** True for a mounted root: adds `Accept-Ranges: bytes`. */
  readonly acceptRanges?: boolean;
  /** True for a pack: adds `Cache-Control: no-store`, so no pack is copied to the disk cache. */
  readonly noStore?: boolean;
  /** `Allow`, for a 405. */
  readonly allow?: string;
}

/** The complete header set of a response. */
export function responseHeaders(input: ResponseHeaderInput = {}): Headers {
  const headers = new Headers(BASE_HEADERS);
  if (input.contentType !== undefined) headers.set('Content-Type', input.contentType);
  if (input.contentLength !== undefined) headers.set('Content-Length', String(input.contentLength));
  if (input.contentRange !== undefined) headers.set('Content-Range', input.contentRange);
  if (input.acceptRanges === true) headers.set('Accept-Ranges', 'bytes');
  if (input.noStore === true) headers.set('Cache-Control', 'no-store');
  if (input.allow !== undefined) headers.set('Allow', input.allow);
  return headers;
}
