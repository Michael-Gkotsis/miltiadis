/**
 * The fixed table of file extensions the `app://` handler serves (M0 plan 4.5, step 5).
 *
 * @remarks
 * Owns: the extension to content type table; an extension outside it is not served (deny by default).
 * Does not own: the path rules (`request-path.ts`) or the headers (`headers.ts`).
 * Runs in: Electron main.
 */

const TABLE: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm', // WASM-16: streaming compilation needs exactly this type
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.pmtiles': 'application/octet-stream',
  '.tgs': 'application/octet-stream',
};

/** The content type for a file name, or `undefined` when its extension is not in the table. */
export function contentTypeOf(fileName: string): string | undefined {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return undefined;
  const extension = fileName.slice(dot).toLowerCase();
  return Object.hasOwn(TABLE, extension) ? TABLE[extension] : undefined;
}
