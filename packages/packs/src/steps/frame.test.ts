import { expect, test } from 'vitest';
import { parsePackBuildConfig } from '../config.ts';
import { aBuildConfig } from '../testing.ts';
import { extentOf, frame } from './frame.ts';

function framing(extent: Record<string, number>, utmZone: number | 'auto' = 34) {
  const text = JSON.stringify({ ...aBuildConfig(), utmZone, extent });
  const config = parsePackBuildConfig(text, '.');
  if (!config.ok) throw config.error;
  return frame(config.value);
}

test(
  'the frame holds the whole extent on the 512 m lattice, also where an edge bends outside its corners',
  { tags: ['hot:geo'] },
  () => {
    const extent = { minLon: 23.99, minLat: 38, maxLon: 24.01, maxLat: 38.012 };
    const made = framing(extent);
    if (!made.ok) throw made.error;
    const { frame: rectangle, extentE7, grid } = made.value;
    // East 762,500.3 to 764,299.6 and north 4,210,034.7 to 4,211,423.3, rounded out to multiples of 512 m.
    expect(rectangle).toEqual({
      utmZone: 34,
      hemisphere: 'N',
      originEastingM: 762_368,
      originNorthingM: 4_209_664,
      widthM: 2048,
      heightM: 2048,
    });
    expect(grid.maxScaleErrorPpm).toBeGreaterThan(400);
    expect(extentE7.minLonE7).toBeLessThanOrEqual(extent.minLon * 1e7);
    expect(extentE7.maxLonE7).toBeGreaterThanOrEqual(extent.maxLon * 1e7);
    expect(extentE7.minLatE7).toBeLessThanOrEqual(extent.minLat * 1e7);
    expect(extentE7.maxLatE7).toBeGreaterThanOrEqual(extent.maxLat * 1e7);

    // Every other point taken on this south edge projects to over 4,205,568 m, a multiple of 512; only
    // the one on the central meridian, 1 cm below it, shows that the frame starts one lattice step lower.
    const bent = framing({ minLon: 20.55, minLat: 37.997_773_54, maxLon: 21.46, maxLat: 38.01 });
    expect(bent.ok && bent.value.frame.originNorthingM).toBe(4_205_056);

    // The box of a frame reaches past it, so a pack of that box would grow; `extentOf` gives the same frame.
    const large = framing({ minLon: 23, minLat: 38, maxLon: 24, maxLat: 38.8 });
    if (!large.ok) throw large.error;
    const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = large.value.extentE7;
    const box = {
      minLon: minLonE7 / 1e7,
      minLat: minLatE7 / 1e7,
      maxLon: maxLonE7 / 1e7,
      maxLat: maxLatE7 / 1e7,
    };
    const again = framing(extentOf(large.value.frame, box));
    expect(again.ok && again.value.frame).toEqual(large.value.frame);
    const grown = framing(box);
    expect(grown.ok && grown.value.frame).not.toEqual(large.value.frame);

    // The zone of the centre, which lies on 24 degrees east; the south; and what is refused.
    const auto = framing(extent, 'auto');
    expect(auto.ok && auto.value.frame.utmZone).toBe(35);
    const south = framing({ ...extent, minLat: -38.012, maxLat: -38 });
    expect(south.ok && south.value.frame.hemisphere).toBe('S');
    const wide = framing({ ...extent, maxLon: 25.2 });
    expect(!wide.ok && wide.error.code).toBe('pack.extent-too-large');
    const far = framing(extent, 30);
    expect(!far.ok && far.error.code).toBe('pack.extent-out-of-zone');
  },
);
