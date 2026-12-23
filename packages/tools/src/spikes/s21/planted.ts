/**
 * Two functions for spike S-21: `planted.case.ts` tests the first at its limit and the second away
 * from it, so a mutant of the second survives. Nothing else uses this file.
 */
export function isHeavy(load: number): boolean {
  return load >= 18;
}

export function isFull(load: number): boolean {
  return load >= 40;
}
