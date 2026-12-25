/**
 * Writing XML: text that is safe in it, and the lines as a file.
 *
 * @remarks
 * Owns: escaping, the declaration and the encoding.
 * Does not own: the elements (`kml.ts`, `gpx.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 */

declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

/** `text` for an element or an attribute; characters that XML cannot hold are left out. */
export const escaped = (text: string): string =>
  text
    .toWellFormed()
    // XML 1.0 has no form for these characters.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"']/g, (character) => ESCAPES[character] ?? '');

/** The bytes of an XML file with `lines`. */
export const xmlFile = (lines: readonly string[]): Uint8Array =>
  new TextEncoder().encode(['<?xml version="1.0" encoding="UTF-8"?>', ...lines, ''].join('\n'));
