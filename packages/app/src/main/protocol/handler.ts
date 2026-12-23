/**
 * The `app://` request handler: the only door between the sandboxed renderer and the disk
 * (M0 plan 4.5 and 4.6; STD-SEC-02).
 *
 * @remarks
 * Owns: the order of the checks (method, URL, path, mount, root, file), the answer codes
 * (200, 206, 400, 403, 404, 405, 416) and the headers on every response, errors included.
 * Does not own: the URL and segment rules (`request-path.ts`), the range arithmetic (`range.ts`),
 * the mount table (`roots.ts`), the file access (`files.ts`), what a `~pack` request may take
 * (`pack-range.ts`) or the policy text (`headers.ts`).
 * Runs in: Electron main. It takes a plain request and a file port, so a test needs no Electron.
 *
 * SECURITY: a refused request touches no file. A mounted root is checked by real path, which catches
 * a symbolic link that leaves it (403); the bundle root is the ASAR archive, which is packed without
 * links, and is checked lexically. A `~pack` request reaches no path: `pack-range.ts` reads it from
 * a handle that was checked when the pack was opened. Every refusal is reported with a reason code
 * and no path.
 */
import { join } from 'node:path';
import { responseHeaders } from './headers.ts';
import type { FilePort } from './files.ts';
import { isInside } from './is-inside.ts';
import { PACK_ROOT, type PackRange } from './pack-range.ts';
import { parseRange } from './range.ts';
import { parseRequestPath, type RejectReason } from './request-path.ts';
import type { RootRegistry } from './roots.ts';

/** The part of a `Request` that the handler reads. */
export interface AppRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: { get(name: string): string | null };
}

/** A refused request, as reported to the log (`protocol.rejected`). */
export interface Rejection {
  readonly status: 400 | 403 | 404 | 405 | 416;
  readonly reason: RejectReason;
}

/** What the handler needs. */
export interface AppHandlerDeps {
  /** The folder of the bundle root (the renderer build; inside the ASAR archive when packaged). */
  readonly bundleDir: string;
  /** The mounted roots. */
  readonly roots: RootRegistry;
  /** The disk. */
  readonly files: FilePort;
  /** The range service of `~pack`; without one, `~pack` is an unknown mount. */
  readonly packs?: PackRange;
  /** Called for every refusal. */
  readonly report: (rejection: Rejection) => void;
}

/** Builds the function that `protocol.handle('app', …)` calls. */
export function createAppHandler(deps: AppHandlerDeps): (request: AppRequest) => Promise<Response> {
  const refuse = (status: Rejection['status'], reason: RejectReason, allow?: string): Response => {
    deps.report({ status, reason });
    return new Response(null, {
      status,
      headers: responseHeaders({ contentLength: 0, ...(allow === undefined ? {} : { allow }) }),
    });
  };

  const unsatisfiable = (size: number): Response => {
    deps.report({ status: 416, reason: 'range' });
    return new Response(null, {
      status: 416,
      headers: responseHeaders({
        contentLength: 0,
        contentRange: `bytes */${String(size)}`,
        acceptRanges: true,
      }),
    });
  };

  const servePack = async (
    packs: PackRange,
    { segments, contentType }: { segments: readonly string[]; contentType: string },
    range: string | null,
    head: boolean,
  ): Promise<Response> => {
    const answer = await packs.answer(segments, range, head);
    if (answer.kind === 'refused') return refuse(404, answer.reason);
    if (answer.kind === 'unsatisfiable') return unsatisfiable(answer.size);
    const { start, end, size, body } = answer;
    return new Response(body, {
      status: 206,
      headers: responseHeaders({
        contentType,
        contentLength: end - start + 1,
        contentRange: `bytes ${String(start)}-${String(end)}/${String(size)}`,
        acceptRanges: true,
        noStore: true,
      }),
    });
  };

  return async (request) => {
    const head = request.method === 'HEAD';
    if (request.method !== 'GET' && !head) return refuse(405, 'method', 'GET, HEAD');

    const parsed = parseRequestPath(request.url);
    if (!parsed.ok) return refuse(parsed.status, parsed.reason);
    if (parsed.mount === PACK_ROOT && deps.packs !== undefined) {
      return servePack(deps.packs, parsed, request.headers.get('range'), head);
    }

    const mounted = parsed.mount === null ? undefined : deps.roots.get(parsed.mount);
    if (parsed.mount !== null && mounted === undefined) return refuse(404, 'unknown-mount');
    const rootDir = mounted === undefined ? deps.bundleDir : mounted.realDir;

    const joined = join(rootDir, ...parsed.segments);
    if (!isInside(rootDir, joined)) return refuse(403, 'outside-root'); // cannot happen after the segment rules

    let path = joined;
    if (mounted !== undefined) {
      const real = await deps.files.realPath(joined);
      if (real === null) return refuse(404, 'not-found');
      if (!isInside(mounted.realDir, real)) return refuse(403, 'outside-root');
      path = real;
    }

    const size = await deps.files.size(path);
    if (size === null) return refuse(404, 'not-found');

    const answer =
      mounted === undefined
        ? ({ kind: 'full' } as const)
        : parseRange(request.headers.get('range'), size);

    if (answer.kind === 'unsatisfiable') return unsatisfiable(size);

    const acceptRanges = mounted !== undefined;
    if (answer.kind === 'partial') {
      const length = answer.end - answer.start + 1;
      return new Response(head ? null : deps.files.open(path, answer.start, answer.end), {
        status: 206,
        headers: responseHeaders({
          contentType: parsed.contentType,
          contentLength: length,
          contentRange: `bytes ${String(answer.start)}-${String(answer.end)}/${String(size)}`,
          acceptRanges,
        }),
      });
    }
    return new Response(head ? null : deps.files.open(path), {
      status: 200,
      headers: responseHeaders({
        contentType: parsed.contentType,
        contentLength: size,
        acceptRanges,
      }),
    });
  };
}
