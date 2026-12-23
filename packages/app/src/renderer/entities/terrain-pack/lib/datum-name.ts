/** The vertical datums that have a name people use, by the code a manifest writes them with. */
const NAMES: ReadonlyMap<string, string> = new Map([['EPSG:3855', 'EGM2008']]);

/** A manifest's vertical datum as the screen shows it; a code without a name stays as it is. */
export function datumName(code: string): string {
  return NAMES.get(code) ?? code;
}
