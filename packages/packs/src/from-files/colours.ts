/**
 * Which bands of a picture make its colours, and how deep numbers become the 8 bits of a screen.
 *
 * @remarks
 * Owns: `pictureBands` and `brightnessRange`.
 * Does not own: reading a file (`inspect.ts`) or changing one (`gather-rasters.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */

/** What GDAL says of a band. */
export interface BandNames {
  readonly colorInterpretation?: string | undefined;
  readonly description?: string | undefined;
}

/** The bands of a picture that a pack shows, counted from 1. */
export interface PictureBands {
  /** Red, green and blue; one band three times for a picture in grey. */
  readonly colours: readonly [number, number, number];
  readonly transparency: number | null;
}

/** The bands of a picture, by the names they carry; without names the first three are its colours. */
export function pictureBands(bands: readonly BandNames[]): PictureBands {
  const isTransparency = (band: BandNames): boolean => band.colorInterpretation === 'Alpha';
  const at = bands.findIndex(isTransparency);
  const transparency = at === -1 ? null : at + 1;
  const plain = bands.flatMap((band, i) => (isTransparency(band) ? [] : [i + 1]));
  const [first = 1, second, third] = plain;
  if (second === undefined || third === undefined) {
    return { colours: [first, first, first], transparency };
  }
  // The text of a band is the camera's own word. GDAL also calls the first three bands of any file red, green
  // and blue, so the two are never mixed.
  for (const key of ['description', 'colorInterpretation'] as const) {
    const named = (colour: string): number =>
      bands.findIndex((band) => band[key]?.trim().toLowerCase() === colour) + 1;
    const colours = [named('red'), named('green'), named('blue')] as const;
    if (!colours.includes(0)) return { colours, transparency };
  }
  return { colours: [first, second, third], transparency };
}

/** The values that are drawn darkest and brightest. */
export type Brightness = readonly [darkest: number, brightest: number];

/** The part of the values that may be darker than black and brighter than white: clouds, deep shade. */
const CUT_OFF = 0.02;

/**
 * The range that holds nearly all the ground of some pictures, or null when none shows any.
 *
 * @param samples - One for each picture: all values of the red band, then green, blue and the transparency.
 *   Values where the transparency is 0 do not count.
 */
export function brightnessRange(samples: readonly Float32Array[]): Brightness | null {
  const seen = samples.map((sample) => {
    const pixels = sample.length / 4;
    return sample.filter(
      (value, i) =>
        i < 3 * pixels && Number.isFinite(value) && (sample[3 * pixels + (i % pixels)] ?? 0) > 0,
    );
  });
  const all = new Float32Array(seen.reduce((sum, { length }) => sum + length, 0));
  let from = 0;
  for (const values of seen) {
    all.set(values, from);
    from += values.length;
  }
  if (all.length === 0) return null;
  all.sort();
  const at = (share: number): number => all[Math.floor(share * (all.length - 1))] ?? 0;
  const darkest = at(CUT_OFF);
  const brightest = at(1 - CUT_OFF);
  // Ground of one brightness has no range.
  return [darkest, brightest > darkest ? brightest : darkest + 1];
}
