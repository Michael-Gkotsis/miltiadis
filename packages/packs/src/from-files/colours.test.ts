import { expect, test } from 'vitest';
import { brightnessRange, pictureBands } from './colours.ts';

test(
  'a picture shows its own red, green and blue, and gaps and infrared do not change its brightness',
  { tags: ['format'] },
  () => {
    const bands = (...names: [string, string?][]) =>
      names.map(([colorInterpretation, description]) => ({ colorInterpretation, description }));
    // A satellite file: GDAL calls its first three bands red, green and blue, its own texts say otherwise.
    const satellite = bands(['Red', 'Blue'], ['Green', 'Green'], ['Blue', 'Red'], ['Undefined']);
    expect(pictureBands(satellite)).toEqual({ colours: [3, 2, 1], transparency: null });
    // One text alone does not mix with the names of GDAL, which would take a band twice.
    const oneText = bands(['Red'], ['Green', 'Red'], ['Blue']);
    expect(pictureBands(oneText).colours).toEqual([1, 2, 3]);
    // A drone's camera with infrared before the transparency, and grey with transparency.
    const drone = bands(['Red'], ['Green'], ['Blue'], ['Undefined', 'NIR'], ['Alpha']);
    expect(pictureBands(drone)).toEqual({ colours: [1, 2, 3], transparency: 5 });
    const grey = pictureBands(bands(['Gray'], ['Alpha']));
    expect(grey).toEqual({ colours: [1, 1, 1], transparency: 2 });

    // 100 pixels of 1000 to 1099 in each colour; the first 50 of another picture are a gap marked 65535.
    const ground = Array.from({ length: 100 }, (_, i) => 1000 + i);
    const full = Float32Array.of(...ground, ...ground, ...ground, ...ground.map(() => 255));
    const half = full.map((value, i) => (i % 100 < 50 ? (i < 300 ? 65_535 : 0) : value));
    expect(brightnessRange([full])).toEqual([1001, 1097]);
    expect(brightnessRange([full, half])).toEqual([1002, 1098]);
    expect(brightnessRange([full.fill(0, 300)])).toBeNull();
  },
);
