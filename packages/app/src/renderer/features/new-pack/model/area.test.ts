import { expect, test } from 'vitest';
import { fitting, keptView, pulled, sizeOf, type Box } from './area.ts';

const REGION: Box = [26, 41, 27, 42];
const TOWN: Box = [26.3, 41.2, 26.32, 41.21];

test(
  'the picture shows the ground round a small area, and all files round a large one',
  { tags: ['exit:M02-X11'] },
  () => {
    const near = keptView(null, TOWN, REGION);
    expect(sizeOf(near).widthM / sizeOf(TOWN).widthM).toBeGreaterThan(2);
    expect(sizeOf(near).widthM / sizeOf(TOWN).widthM).toBeLessThan(5);
    const far = keptView(near, REGION, REGION);
    expect(far[0]).toBeLessThan(26);
    expect(far[3]).toBeGreaterThan(42);
    // A view that serves is kept, so that the picture does not jump under the hand.
    expect(keptView(far, [26.2, 41.2, 26.7, 41.7], REGION)).toBe(far);
    expect(keptView(near, [near[0], ...TOWN.slice(1)] as unknown as Box, REGION)).not.toBe(near);
  },
);

test(
  'a corner stays in the picture and never passes the opposite one; a long area is cut to a pack',
  { tags: ['exit:M02-X11'] },
  () => {
    const view: Box = [25, 40, 28, 43];
    expect(pulled(REGION, 'north-east', 90, 90, view)).toEqual([26, 41, 28, 43]);
    const least = pulled(REGION, 'south-west', 27.5, 42.5, view);
    expect(sizeOf(least).widthM).toBeCloseTo(500, -1);
    expect(sizeOf(least).heightM).toBeCloseTo(500, 0);
    const cut = sizeOf(fitting([20, 35, 29, 42]));
    expect(Math.max(cut.widthM, cut.heightM)).toBeLessThan(95_000);
    expect(fitting(TOWN)).toBe(TOWN);
  },
);
