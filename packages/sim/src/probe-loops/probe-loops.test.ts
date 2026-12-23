import { expect, test } from 'vitest';
import { CALIBRATION_LOOPS, keySchedule, PROBE_LOOPS, threefry4x32 } from './index.ts';

test(
  'the probe loops compute the same on every machine: the published Threefry answers, and one checksum per loop, run after run',
  { tags: ['determinism', 'slow'] },
  () => {
    // Expected: the known answers of Random123 for Threefry-4x32-20 (R3, SIM-RNG-01).
    type Four = readonly [number, number, number, number];
    const block = (counter: Four, key: Four): string => {
      const out = new Uint32Array(4);
      threefry4x32(...counter, keySchedule(key), out, 0);
      return Array.from(out, (word) => word.toString(16).padStart(8, '0')).join(' ');
    };
    const zeros: Four = [0, 0, 0, 0];
    const ones: Four = [0xffff_ffff, 0xffff_ffff, 0xffff_ffff, 0xffff_ffff];
    const pi: Four = [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344];
    const morePi: Four = [0xa4093822, 0x299f31d0, 0x082efa98, 0xec4e6c89];
    expect(block(zeros, zeros)).toBe('9c6ca96a e17eae66 fc10ecd4 5256a7d8');
    expect(block(ones, ones)).toBe('2a881696 57012287 f6c7446e a16a6732');
    expect(block(pi, morePi)).toBe('59cd1dbb b8879579 86b5d00c ac8b6d84');
    // The checksums were taken once; a change of a loop changes its measurement and shows here.
    for (const [id, create] of Object.entries({ ...PROBE_LOOPS, ...CALIBRATION_LOOPS })) {
      const loop = create();
      expect([id, loop.run(), loop.run()]).toEqual([id, loop.expected, loop.expected]);
    }
  },
);
