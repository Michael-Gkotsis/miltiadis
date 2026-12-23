/**
 * A valid renderer part of a hardware profile, for main's tests.
 *
 * @remarks
 * Owns: `aRendererProbePart`: what the window hands to `probe:finish`, from the invented machine of
 * `aHardwareProfile`, without the fields that only main fills.
 * Does not own: the contract (`../../ipc-contract/probe.ts`). Never used in production code.
 * Runs in: Node, in Vitest.
 *
 * Pattern: Builder (STD-PAT-14).
 */
import { aHardwareProfile } from '@miltiadis/domain/testing';
import type { RendererProbePart } from '../../ipc-contract/probe.ts';

/** A renderer part with the given sustained run. */
export function aRendererProbePart(
  sustained: RendererProbePart['sustained'] = { status: 'not-run', reason: 'quick-mode' },
): RendererProbePart {
  const profile = aHardwareProfile();
  const { buffers, rangedRead, workers } = profile;
  return {
    isolation: profile.isolation,
    buffers: {
      maxSingleSharedBytes: buffers.maxSingleSharedBytes,
      maxTotalSharedBytes: buffers.maxTotalSharedBytes,
      maxWasmSharedPages: buffers.maxWasmSharedPages,
      atLimit: 'not-reached',
    },
    rangedRead: {
      fileBytes: rangedRead.fileBytes,
      sequentialMbPerS: rangedRead.sequentialMbPerS,
      range64kP50Ms: rangedRead.range64kP50Ms,
      range64kP95Ms: rangedRead.range64kP95Ms,
    },
    workers: { scaling: workers.scaling, knee: workers.knee },
    graphics: profile.graphics,
    webgpu: profile.webgpu,
    frame: profile.frame,
    calibration: profile.calibration,
    kernelLoops: profile.kernelLoops,
    sustained,
  };
}
