/**
 * A canvas as an address that holds its picture, for SVG.
 *
 * @remarks
 * Owns: `dataAddressOf`.
 * Does not own: what is on the canvas, or the picture round it (the callers).
 * Runs in: Electron renderer.
 */

/** So many bytes are turned at once: a call takes only so many arguments. A multiple of 3, as base64 is. */
const PIECE = 3 * 8192;

/** @throws When the canvas cannot be written, such as for want of memory. */
export async function dataAddressOf(
  canvas: OffscreenCanvas,
  options: { readonly type: string; readonly quality?: number },
): Promise<string> {
  const bytes = new Uint8Array(await (await canvas.convertToBlob(options)).arrayBuffer());
  const pieces: string[] = [];
  for (let at = 0; at < bytes.length; at += PIECE) {
    pieces.push(btoa(String.fromCharCode(...bytes.subarray(at, at + PIECE))));
  }
  return `data:${options.type};base64,${pieces.join('')}`;
}
