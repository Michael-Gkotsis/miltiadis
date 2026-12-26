/**
 * Everything that the closed-off window for PDF files can reach (M15-T05).
 *
 * @remarks
 * Owns: the answers of its session: the page, its scripts, the data of the reader, the one document, and the
 * blocks that the page sends back.
 * Does not own: the window (`pdf-window.ts`) or what is asked of it (`pdf-window-reader.ts`).
 * Runs in: Electron main. It takes a plain request, so a test needs no Electron.
 *
 * SECURITY: a hostile document may take over the page. It then reads its own files and nothing else, and it
 * writes numbered pictures into the one folder that main gave it, only while main waits for them, no more than
 * `mostBlocks` and none larger than `MOST_BLOCK_BYTES`. Names never come from the page.
 */
import { createReadStream } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { PDF_BLOCK_PX, PDF_PAGE_FILES } from '../../common/pdf-page.ts';
import { BASE_HEADERS } from '../protocol/headers.ts';
import { contentTypeOf } from '../protocol/mime.ts';
import { APP_ORIGIN } from '../protocol/scheme.ts';

/** The policy of the page: what the application's own allows that a reader of PDF files needs. */
export const PDF_PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "img-src 'self' blob: data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** A block has 16 MB of pixels at most; as a PNG it is hardly ever larger. */
const MOST_BLOCK_BYTES = 24 * 1024 * 1024;

/** A PNG begins with these bytes, and its first part says how large it is. */
const PNG_START = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

/** Whether `bytes` begin as a PNG of at most one block. */
function isBlock(bytes: Buffer): boolean {
  if (bytes.length < PNG_START.length + 8 || !bytes.subarray(0, 16).equals(PNG_START)) return false;
  const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  return width > 0 && height > 0 && Math.max(width, height) <= PDF_BLOCK_PX;
}

/** All of `body`; null as soon as it is more than a block can be. */
async function readBlock(body: PdfRequest['body']): Promise<Buffer | null> {
  const pieces: Uint8Array[] = [];
  let size = 0;
  for await (const piece of body ?? []) {
    size += piece.byteLength;
    if (size > MOST_BLOCK_BYTES) return null;
    pieces.push(piece);
  }
  return Buffer.concat(pieces);
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>PDF</title><script type="module" src="${PDF_PAGE_FILES.script}"></script></head><body></body></html>`;

/** The part of a `Request` that is read. */
export interface PdfRequest {
  readonly method: string;
  readonly url: string;
  readonly body: AsyncIterable<Uint8Array> | null;
}

/** Where the blocks go that main waits for. */
export interface BlockTarget {
  readonly folder: string;
  readonly mostBlocks: number;
}

export interface PdfFiles {
  /** The document that is served from now on, or none. */
  readonly setDocument: (path: string | null) => void;
  /** Where blocks are taken to from now on; with null none is taken. */
  readonly takeBlocks: (target: BlockTarget | null) => void;
  readonly answer: (request: PdfRequest) => Promise<Response>;
}

/** The file of a block in the folder that takes it. */
export const blockFile = (folder: string, index: number): string =>
  join(folder, `${String(index)}.png`);

/**
 * Makes the server.
 *
 * @param bundleDir - The folder of the renderer's build, whose scripts the page is one of.
 * @param dataDir - The folder with the data of the reader (`pdf-data` beside main).
 * @param refused - Hears of a request that got nothing.
 */
export function createPdfFiles(bundleDir: string, dataDir: string, refused: () => void): PdfFiles {
  let documentPath: string | null = null;
  let target: BlockTarget | null = null;

  const respond = (
    status: number,
    type?: string,
    body: string | Uint8Array<ArrayBuffer> | ReadableStream | null = null,
  ): Response => {
    const headers = new Headers(BASE_HEADERS);
    headers.set('Content-Security-Policy', PDF_PAGE_POLICY);
    headers.set('Cache-Control', 'no-store');
    if (type !== undefined) headers.set('Content-Type', type);
    return new Response(body, { status, headers });
  };
  const refuse = (): Response => {
    refused();
    return respond(404);
  };

  const file = async (path: string): Promise<Response> => {
    const type = path.endsWith('.bcmap') || path.endsWith('.pfb') ? OCTETS : contentTypeOf(path);
    try {
      return respond(200, type ?? OCTETS, new Uint8Array(await readFile(path)));
    } catch {
      return refuse();
    }
  };

  const document = async (path: string): Promise<Response> => {
    try {
      const { size } = await stat(path);
      const stream = Readable.toWeb(createReadStream(path)) as ReadableStream;
      const response = respond(200, 'application/pdf', stream);
      response.headers.set('Content-Length', String(size));
      return response;
    } catch {
      return refuse();
    }
  };

  const take = async (number: string, request: PdfRequest): Promise<Response> => {
    const goal = target;
    if (goal === null || !/^\d{1,4}$/.test(number)) return refuse();
    const index = Number(number);
    if (index >= goal.mostBlocks) return refuse();
    const bytes = await readBlock(request.body);
    if (bytes === null || !isBlock(bytes) || goal !== target) return refuse();
    await writeFile(blockFile(goal.folder, index), bytes);
    return respond(204);
  };

  return {
    setDocument(path) {
      documentPath = path;
    },
    takeBlocks(next) {
      target = next;
    },
    async answer(request) {
      const { method, url } = request;
      if (!url.startsWith(`${APP_ORIGIN}/`)) return refuse();
      const path = url.slice(APP_ORIGIN.length);
      if (method === 'POST' && path.startsWith(PDF_PAGE_FILES.block)) {
        return take(path.slice(PDF_PAGE_FILES.block.length), request);
      }
      if (method !== 'GET') return refuse();
      if (path === PDF_PAGE_FILES.page) return respond(200, 'text/html; charset=utf-8', PAGE);
      if (path === PDF_PAGE_FILES.document && documentPath !== null) return document(documentPath);
      // Flat names below two fixed folders: no other path can be spelled.
      if (/^\/assets\/[\w.-]+\.m?js$/.test(path)) return file(join(bundleDir, path));
      const data = /^\/pdf-data\/(\w+)\/([\w.-]+)$/.exec(path);
      return data === null ? refuse() : file(join(dataDir, data[1] ?? '', data[2] ?? ''));
    },
  };
}

const OCTETS = 'application/octet-stream';
