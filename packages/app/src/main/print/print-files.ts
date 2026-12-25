/**
 * The files of the document that the hidden window shows, served from memory (ADR-0083).
 *
 * @remarks
 * Owns: the address of a document, giving each of its files once, and the refusal of every other request.
 * Does not own: the content of the files (`print-document.ts`) or the session that asks (`print-window.ts`).
 * Runs in: Electron main. It takes a plain request, so a test needs no Electron.
 *
 * SECURITY: this is the only answer that the session of the hidden window gets, so a page can read neither the
 * application nor a pack. An address holds a random token of 128 bits, and a new document ends the last one.
 */
import { randomBytes } from 'node:crypto';
import { responseHeaders } from '../protocol/headers.ts';
import { APP_ORIGIN } from '../protocol/scheme.ts';
import { PRINT_POLICY } from './print-document.ts';

/** A file of a document. */
export interface PrintFile {
  readonly type:
    | 'text/html; charset=utf-8'
    | 'text/css; charset=utf-8'
    | 'image/jpeg'
    | 'image/png'
    | 'font/woff2';
  readonly body: string | Uint8Array<ArrayBuffer>;
}

export interface PrintFiles {
  /** Takes the files of a document by name, and answers the address of the one called `first`. */
  readonly offer: (files: ReadonlyMap<string, PrintFile>, first: string) => string;
  /** Forgets the document. */
  readonly clear: () => void;
  readonly answer: (request: { readonly method: string; readonly url: string }) => Response;
}

/** Makes the server of one document at a time; `refused` hears of a request that got none of its files. */
export function createPrintFiles(refused: () => void): PrintFiles {
  let byUrl = new Map<string, PrintFile>();
  return {
    offer(files, first) {
      const folder = `${APP_ORIGIN}/~print/${randomBytes(16).toString('hex')}/`;
      byUrl = new Map([...files].map(([name, file]) => [folder + name, file]));
      return folder + first;
    },
    clear() {
      byUrl = new Map();
    },
    answer({ method, url }) {
      const file = method === 'GET' ? byUrl.get(url) : undefined;
      const headers = responseHeaders({
        noStore: true,
        ...(file === undefined ? { contentLength: 0 } : { contentType: file.type }),
      });
      headers.set('Content-Security-Policy', PRINT_POLICY);
      if (file === undefined) {
        refused();
        return new Response(null, { status: 404, headers });
      }
      byUrl.delete(url);
      return new Response(file.body, { headers });
    },
  };
}
