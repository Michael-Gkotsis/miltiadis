/** The vertical datums that have a name people use, by the code a manifest writes them with. */
const NAMES: ReadonlyMap<string, string> = new Map([
  ['EPSG:3855', 'EGM2008'],
  ['EPSG:5773', 'EGM96'],
  ['EPSG:5714', 'MSL'],
  ['EPSG:5716', 'Piraeus'],
  ['EPSG:5621', 'EVRF2007'],
  ['EPSG:5703', 'NAVD88'],
  ['EPSG:6360', 'NAVD88'],
  ['EPSG:8228', 'NAVD88'],
  ['WGS84-ellipsoid', 'WGS 84 (ellipsoid)'],
]);

/** A manifest's vertical datum as the screen shows it; a code without a name stays as it is. */
export function datumName(code: string): string {
  return NAMES.get(code) ?? code;
}
