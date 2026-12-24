/**
 * Steps 1 to 3 and 5 of the `app://` path resolution (M0 plan 4.5): the request URL to a mount and
 * a list of safe path segments, or the reason it is refused.
 *
 * @remarks
 * Owns: the URL checks, the one percent-decoding, the segment rules and the extension table lookup.
 * Does not own: joining to a root and the real-path check (`handler.ts`, step 4) or the root registry
 * (`roots.ts`).
 * Runs in: Electron main. Pure: it touches no file.
 *
 * SECURITY: the handler is the only door between the sandboxed renderer and the disk. The URL string
 * is read as it came (never through `new URL`, which would fold `..` away before it could be refused).
 * Every refusal has a reason code and carries no path (plan 4.5), so a log line cannot leak one.
 */
import { APP_HOST, APP_SCHEME } from './scheme.ts';
import { contentTypeOf } from './mime.ts';

/** Why a request was refused; written to the log as `protocol.rejected`, never with a path. */
export type RejectReason =
  | 'method'
  | 'scheme'
  | 'host'
  | 'userinfo'
  | 'port'
  | 'query'
  | 'decode'
  | 'nul'
  | 'control'
  | 'backslash'
  | 'colon'
  | 'reserved-char'
  | 'empty-segment'
  | 'dot-segment'
  | 'trailing-dot-space'
  | 'device-name'
  | 'unknown-mount'
  | 'outside-root'
  | 'extension'
  | 'range'
  | 'not-found'
  | 'read-failed';

/** The outcome of reading a URL. */
export type ParsedRequestPath =
  | {
      readonly ok: true;
      /** The reserved first segment (`~probe`), or `null` for the bundle root. */
      readonly mount: string | null;
      /** The segments below the root; at least one, none empty, none `.` or `..`. */
      readonly segments: readonly string[];
      /** The content type from the fixed table. */
      readonly contentType: string;
    }
  | { readonly ok: false; readonly status: 400 | 404; readonly reason: RejectReason };

const URL_SHAPE = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)?(\?[^#]*)?(#.*)?$/i;
const DEVICE_NAME = /^(?:CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³]|CONIN\$|CONOUT\$)$/i;

/** True when `text` holds a C0 control character (other than NUL, tested first) or DEL. */
function hasControl(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if ((code > 0 && code < 0x20) || code === 0x7f) return true;
  }
  return false;
}

function bad(reason: RejectReason, status: 400 | 404 = 400): ParsedRequestPath {
  return { ok: false, status, reason };
}

/** Reads `rawUrl` as the handler received it. */
export function parseRequestPath(rawUrl: string): ParsedRequestPath {
  const shape = URL_SHAPE.exec(rawUrl);
  if (shape === null || shape[1]?.toLowerCase() !== APP_SCHEME) return bad('scheme');
  const authority = shape[2] ?? '';
  if (authority.includes('@')) return bad('userinfo');
  if (authority.includes(':')) return bad('port');
  if (authority.toLowerCase() !== APP_HOST) return bad('host');
  if (shape[4] !== undefined) return bad('query');

  let decoded: string;
  try {
    decoded = decodeURIComponent(shape[3] ?? '/');
  } catch {
    return bad('decode');
  }
  if (decoded.includes('\u0000')) return bad('nul');
  if (hasControl(decoded)) return bad('control');
  if (decoded.includes('\\')) return bad('backslash');
  if (decoded.includes(':')) return bad('colon');
  if (/[<>"|?*]/.test(decoded)) return bad('reserved-char');

  const segments = decoded.slice(1).split('/');
  for (const segment of segments) {
    if (segment === '') return bad('empty-segment');
    if (segment === '.' || segment === '..') return bad('dot-segment');
    if (segment.endsWith('.') || segment.endsWith(' ')) return bad('trailing-dot-space');
    if (DEVICE_NAME.test((segment.split('.')[0] ?? '').trim())) return bad('device-name');
  }

  const first = segments[0] ?? '';
  const mount = first.startsWith('~') ? first : null;
  const below = mount === null ? segments : segments.slice(1);
  if (below.length === 0) return bad('not-found', 404);
  const contentType = contentTypeOf(below.at(-1) ?? '');
  if (contentType === undefined) return bad('extension', 404);
  return { ok: true, mount, segments: below, contentType };
}
