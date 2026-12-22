/**
 * The handlers of `probe:begin`, `probe:sample` and `probe:finish` (M0 plan 2.7, 7.4).
 *
 * @remarks
 * Owns: passing each request to main's probe and wrapping its answer.
 * Does not own: the probe (`../../probe/hardware-probe.ts`), the schemas (`../../../ipc-contract/`)
 * or the sender check (`../register.ts`), which also turns a throw into `ipc.handler-failed`.
 * Runs in: Electron main.
 */
import { ok } from '@miltiadis/domain';
import { probeBegin, probeFinish, probeSample } from '../../../ipc-contract/probe.ts';
import type { HardwareProbe } from '../../probe/hardware-probe.ts';
import type { RegisterChannel } from '../register.ts';

/** Registers the probe channels. */
export function registerProbeHandlers(register: RegisterChannel, probe: HardwareProbe): void {
  register(probeBegin, async () => ok(await probe.begin()));
  register(probeSample, ({ label }) => ok(probe.sample(label)));
  register(probeFinish, async ({ rendererPart }) => ok(await probe.finish(rendererPart)));
}
