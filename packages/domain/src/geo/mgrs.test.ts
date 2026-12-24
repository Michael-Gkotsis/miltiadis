import { expect, test } from 'vitest';
import { mgrsFromGeodetic, mgrsToText, parseMgrs, type MgrsRef } from './mgrs.ts';
import { geodeticFromUtm, utmFromGeodetic, utmZone, utmZoneOf } from './utm.ts';

const DIGITS = [0, 1, 2, 3, 4, 5] as const;

/** The reference of a position without spaces, or the code of the refusal. */
function textAt(latDeg: number, lonDeg: number, digits: MgrsRef['digits'] = 5): string {
  const ref = mgrsFromGeodetic({ latDeg, lonDeg }, digits);
  return ref.ok ? mgrsToText(ref.value, false) : ref.error.code;
}

test(
  'a position has its known reference in its true zone, truncated and never rounded, on both sides of every edge',
  { tags: ['hot:geo'] },
  () => {
    // The references are those of `GeoConvert` 2.7 (GeographicLib), -m -p 0. The northing of Athens is
    // 4,206,160.9153 m, so a rounding reference would end in 06161.
    const known: readonly (readonly [number, number, string])[] = [
      [37.9715, 23.7267, '34SGH3951106160'],
      [38, 23.9999999, '34SGH6342110063'],
      [38, 24, '35SKC3657810063'],
      [39.9999999, 22, '34SEK8536028236'],
      [40, 22, '34TEK8536028236'],
      [40, 24, '35TKE4390032069'],
      [39.5, 20.5, '34SDJ5701072383'],
      [36.2, 28, '35SNA8990006595'],
      [38.4, 24.05, '35SKC4238454318'],
      [0, 180, '01NAA6602100000'],
      [-80, 179.9999999, '60CWS5813216915'],
      // Rows of the zones of Norway and Svalbard, and the ends of UTM.
      [60, 2.9999999, '31VDG9999951411'],
      [60, 3, '32VJM6564066593'],
      [64, 3, '31WEL0000097014'],
      [72, 8.9999999, '31XGV0663699233'],
      [72, 9, '33XTV9336399233'],
      [83.9999999, 41.9999999, '37XEP3499429005'],
      [83.9999999, 42, '38XMU6500529005'],
      [84.0000001, 21, 'mgrs.polar'],
      [-80.0000001, 21, 'mgrs.polar'],
      [90.1, 21, 'geo.range'],
      [38, NaN, 'geo.range'],
    ];
    for (const [lat, lon, text] of known) {
      expect.soft(textAt(lat, lon), `${String(lat)}, ${String(lon)}`).toBe(text);
    }
    expect
      .soft(DIGITS.map((digits) => textAt(37.9715, 23.7267, digits)))
      .toEqual([
        '34SGH',
        '34SGH30',
        '34SGH3906',
        '34SGH395061',
        '34SGH39510616',
        '34SGH3951106160',
      ]);

    // A double next to an edge keeps its side.
    const step = Number(1n << 52n);
    for (let edge = 1; edge < 30; edge += 1) {
      const lon = edge * 6;
      const zones = [lon * (1 - 1 / step), lon, -lon, -lon * (1 - 1 / step)].map((lonDeg) => {
        const zone = utmZoneOf({ latDeg: 38, lonDeg });
        return zone.ok ? zone.value : 0;
      });
      expect
        .soft(zones, `zones at ${String(lon)}`)
        .toEqual([30 + edge, 31 + edge, 31 - edge, 31 - edge]);
    }
    expect.soft(textAt(-1e-20, 21), 'just south of the equator').toBe('34MEE0000099999');
    expect.soft(textAt(40 * (1 - 1 / step), 21).slice(0, 3)).toBe('34S');
  },
);

test(
  'a reference reads back as the cell it names, and a wrong one says what is wrong',
  { tags: ['hot:geo'] },
  () => {
    const read = parseMgrs('38SMB4488');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.value).toMatchObject({ sizeM: 1000, ref: { band: 'S', square: 'MB', digits: 2 } });
    const corner = utmFromGeodetic(read.value.southWest);
    expect(corner.ok && [corner.value.zone, corner.value.south]).toEqual([38, false]);
    expect(corner.ok && corner.value.eastingM).toBeCloseTo(444_000, 6);
    expect(corner.ok && corner.value.northingM).toBeCloseTo(3_688_000, 6);
    const centre = geodeticFromUtm({
      zone: utmZone(38),
      south: false,
      eastingM: 444_500,
      northingM: 3_688_500,
    });
    expect(centre.ok && centre.value.latDeg).toBeCloseTo(33.33424, 5);
    expect(centre.ok && centre.value.lonDeg).toBeCloseTo(44.40363, 5);

    // South of the equator northings count down from 10,000 km (`GeoConvert`).
    const point = utmFromGeodetic({ latDeg: -35, lonDeg: 21.5 });
    if (!point.ok) throw new Error(point.error.code);
    const south = point.value;
    expect(south).toMatchObject({ zone: 34, south: true });
    expect(south.eastingM).toBeCloseTo(545_626.027007, 5);
    expect(south.northingM).toBeCloseTo(6_126_842.745526, 5);
    const back = geodeticFromUtm(south);
    expect(back.ok && back.value.latDeg).toBeCloseTo(-35, 10);
    const refusals = [
      utmFromGeodetic({ latDeg: 38, lonDeg: 27.1 }, utmZone(34)),
      geodeticFromUtm({ ...south, eastingM: 1_100_000 }),
      geodeticFromUtm({ ...south, eastingM: NaN }),
    ].map((result) => (result.ok ? 'ok' : result.error.code));
    expect(refusals).toEqual(['geo.out-of-zone', 'geo.out-of-zone', 'geo.range']);
    for (const zone of [0, 61, 1.5]) expect(() => utmZone(zone)).toThrow('geo.bad-zone');

    const texts: readonly (readonly [string, string])[] = [
      [' 34s gh 39511 06160 ', '34S GH 39511 06160'],
      ['34SGH 3951106160', '34S GH 39511 06160'],
      ['4QFJ', '04Q FJ'],
      // The same metre in both bands: the parallel of 40 degrees runs through it.
      ['34SEK8536028236', '34S EK 85360 28236'],
      ['34TEK8536028236', '34T EK 85360 28236'],
      ['34TEK8536028235', 'mgrs.band'],
      ['34SEK8536028237', 'mgrs.band'],
      // A square of zone 34 as a map with one forced zone names it, east of 24 degrees.
      ['34SHH0000000000', '34S HH 00000 00000'],
      ['34SGI3951106160', 'mgrs.letters'],
      ['34SAH3951106160', '34S AH 39511 06160'],
      ['34SJH3951106160', 'mgrs.letters'],
      ['34SGW3951106160', 'mgrs.letters'],
      ['34SGH395110616', 'mgrs.digits'],
      ['34SGH395 1106160', 'mgrs.digits'],
      ['34SGH395110616012', 'mgrs.digits'],
      ['61SGH3951106160', 'mgrs.zone'],
      ['0SGH3951106160', 'mgrs.zone'],
      // South of the equator, and cells that reach into the band with one edge or the bow of one only.
      ['34HEG4562626842', '34H EG 45626 26842'],
      ['34GEG4562626842', 'mgrs.band'],
      ['34CBF', '34C BF'],
      ['34DBE', '34D BE'],
      ['34EFP', '34E FP'],
      ['34DCQ', '34D CQ'],
      ['34WCR', '34W CR'],
      ['34VCS', '34V CS'],
      ['34WFR', '34W FR'],
      ['34XGE', '34X GE'],
      ['34BGH3951106160', 'mgrs.polar'],
      ['ZAH1234512345', 'mgrs.polar'],
      ['34IGH3951106160', 'mgrs.band'],
      ['34PGH3951106160', 'mgrs.band'],
      ['', 'mgrs.syntax'],
      ['34SGH39511x6160', 'mgrs.syntax'],
      [`34SGH39511${' '.repeat(30)}06160`, 'mgrs.syntax'],
      ['38.4, 24.05', 'mgrs.syntax'],
    ];
    for (const [text, expected] of texts) {
      const cell = parseMgrs(text);
      expect
        .soft(cell.ok ? mgrsToText(cell.value.ref, true) : cell.error.code, text)
        .toBe(expected);
    }
  },
);
