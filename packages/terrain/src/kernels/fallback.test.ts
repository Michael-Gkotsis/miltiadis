import { COUNTERS, HEADER, PARTS } from '@miltiadis/domain/layout';
import { expect, test } from 'vitest';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { headerWord, u32At } from '../memory/views.ts';
import { builtKernels } from '../testing/index.ts';
import { readCapture, replayCapture, writeCapture, type KernelCapture } from './capture.ts';
import { attachKernels, type KernelFault, type WorkerKernels } from './fallback.ts';
import { tileCases } from './self-test-tiles.ts';
import { webAssembly, type WasmMemory, type WasmModule } from './wasm-types.ts';

type Export = (...args: number[]) => number;

/** The module with some exports replaced, as the attach sees it. */
async function withModule<T>(
  change: Readonly<Record<string, (real: Export) => unknown>>,
  use: (module: WasmModule) => T,
): Promise<T> {
  const module = await builtKernels();
  const wasm = webAssembly() as { Instance: new (m: WasmModule, imports: object) => object };
  const { Instance } = wasm;
  wasm.Instance = class {
    readonly exports: Readonly<Record<string, unknown>>;
    constructor(source: WasmModule, imports: object) {
      const { exports } = new Instance(source, imports) as {
        exports: Readonly<Record<string, unknown>>;
      };
      const changed = Object.entries(change).map(([name, of]) => [
        name,
        of(exports[name] as Export),
      ]);
      this.exports = Object.fromEntries([...Object.entries(exports), ...changed]) as Readonly<
        Record<string, unknown>
      >;
    }
  };
  try {
    return use(module);
  } finally {
    wasm.Instance = Instance;
  }
}

const attach = (
  memory: WasmMemory,
  module: WasmModule | undefined,
  faults: KernelFault[],
): WorkerKernels => {
  const attached = attachKernels(memory, {
    ...(module === undefined ? {} : { module }),
    captures: true,
    onFault: (fault) => faults.push(fault),
  });
  if (!attached.ok) throw new Error(attached.error.code);
  return attached.value;
};

test(
  'a module that gives a wrong tile or cannot attach is not used by any worker, and the reason is told',
  { tags: ['determinism'] },
  async () => {
    const good = await builtKernels();
    const sound = attach(createSmallestMemory(), good, []);
    const expected = tileCases(sound.set, sound);
    const wrong = {
      tk_pyramid_reduce:
        (real: Export) =>
        (ctx: number, params: number): number => {
          const status = real(ctx, params);
          return status + 1;
        },
    };
    const memory = createSmallestMemory();
    const faults: KernelFault[] = [];
    const first = await withModule(wrong, (module) => attach(memory, module, faults));
    expect(faults).toEqual([{ code: 'kernel.selftest', step: 'tiles' }]);
    expect(first.set.id).toBe('ts');
    expect(tileCases(first.set, first)).toEqual(expected);
    // A worker that comes later does not try the module again.
    const second = attach(memory, good, faults);
    expect([second.set.id, second.workerIndex, faults.length]).toEqual(['ts', 1, 1]);
    expect(headerWord(memory, HEADER.kernelSet)).toBe(1);

    const other = { layout_hash: () => () => 7 };
    const third = await withModule(other, (module) =>
      attach(createSmallestMemory(), module, faults),
    );
    expect(faults[1]).toMatchObject({ code: 'kernel.attach', error: { field: 'layoutHash' } });
    expect(tileCases(third.set, third)).toEqual(expected);
  },
);

test(
  'a call that traps gives its right result from the other set, the third trap changes the session, and its capture replays to the same bytes',
  { tags: ['determinism'] },
  async () => {
    const module = await builtKernels();
    let isBroken = false;
    const trapping = {
      tk_tile_upsample:
        (real: Export) =>
        (ctx: number, params: number): number => {
          if (isBroken) throw new Error('unreachable');
          return real(ctx, params);
        },
    };
    const memory = createSmallestMemory();
    const faults: KernelFault[] = [];
    const [one, two] = await withModule(trapping, (broken) => [
      attach(memory, broken, faults),
      attach(memory, broken, faults),
    ]);
    const expected = tileCases(one.set, one);
    isBroken = true;
    for (const worker of [one, two, one, two]) {
      expect(tileCases(worker.set, worker)).toEqual(expected);
    }
    // Two workers, three traps in all: after the third nobody calls the module any more.
    expect(faults.map((fault) => fault.code === 'kernel.trap' && fault.isSwitched)).toEqual([
      false,
      false,
      true,
    ]);
    expect([one.set.id, two.set.id]).toEqual(['ts', 'ts']);
    expect(one.counters[COUNTERS.kernelCalls]).toBe(42);

    const captures = faults.flatMap((fault): KernelCapture[] =>
      fault.code === 'kernel.trap' && fault.capture !== undefined ? [fault.capture] : [],
    );
    expect(captures).toHaveLength(3);
    const [capture] = captures;
    if (capture === undefined) throw new Error('no capture');
    const file = writeCapture(capture);
    const read = readCapture(file);
    expect(read).toEqual({ ok: true, value: capture });
    for (const use of [module, undefined]) {
      const fresh = createSmallestMemory();
      const worker = attach(fresh, use, []);
      expect(replayCapture(capture, fresh, worker.set, worker.ctx)).toEqual({
        status: 0,
        isEqual: true,
      });
      const [record] = capture.inputs;
      const changed = { ...capture, inputs: capture.inputs.filter((input) => input !== record) };
      u32At(fresh, capture.params, 4).fill(0);
      expect(replayCapture(changed, fresh, worker.set, worker.ctx).isEqual).toBe(false);
    }
    // A file with any byte changed or cut is refused.
    for (let at = 0; at < file.length; at += 7) {
      const damaged = file.slice();
      damaged[at] = (damaged[at] ?? 0) ^ 0x10;
      expect(readCapture(damaged).ok).toBe(false);
      expect(readCapture(file.subarray(0, at)).ok).toBe(false);
    }
    expect(PARTS.poolControl.count).toBe(4);
  },
);
