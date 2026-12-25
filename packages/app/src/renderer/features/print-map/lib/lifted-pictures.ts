/**
 * Taking the pictures out of shapes, to be sent beside the page (ADR-0083).
 *
 * @remarks
 * Owns: finding pictures that are written into an address, and giving them another address.
 * Does not own: the shapes (`shared/map-adapter`) or the addresses (the caller).
 * Runs in: Electron renderer.
 *
 * The content policy of the printed page lets no address hold a picture itself. One that several shapes
 * show, such as a pattern, is sent once.
 */
import type { SvgNode } from '@/shared/lib/index.ts';

/** Between quotation marks: those that a person writes are escaped. */
const WRITTEN_IN = /(?<=")data:image\/png;base64,([\w+/=]+)(?=")/g;

/** The pictures in `nodes`, each once, by the address that holds it. */
export function picturesIn(nodes: readonly SvgNode[]): ReadonlyMap<string, Blob> {
  const found = new Map<string, Blob>();
  for (const node of nodes) {
    for (const [address, base64 = ''] of node.matchAll(WRITTEN_IN)) {
      if (found.has(address)) continue;
      const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
      found.set(address, new Blob([bytes], { type: 'image/png' }));
    }
  }
  return found;
}

/** `nodes` with each picture at its address in `hrefs`. */
export const withAddresses = (
  nodes: readonly SvgNode[],
  hrefs: ReadonlyMap<string, string>,
): SvgNode[] =>
  // SAFETY: the new addresses are names of our own or `blob:` ones, in which nothing needs escaping.
  nodes.map((node) => node.replaceAll(WRITTEN_IN, (old) => hrefs.get(old) ?? '') as SvgNode);
