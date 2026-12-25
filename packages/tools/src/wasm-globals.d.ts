/**
 * The `WebAssembly` members that the kernel build and its tests use (M00-T11).
 *
 * @remarks
 * Owns: this one global. `@types/node` leaves it to the `dom` and `webworker` libraries, which this
 * package does not load, because they would also declare every browser global.
 * Does not own: any API of Node (`@types/node`).
 * Runs in: type checking only.
 */
declare namespace WebAssembly {
  function validate(bytes: Uint8Array): boolean;
  interface Module {
    readonly [Symbol.toStringTag]: string;
  }
  const Module: {
    new (bytes: Uint8Array): Module;
    imports(module: Module): { module: string; name: string; kind: string }[];
    exports(module: Module): { name: string; kind: string }[];
  };
  class Memory {
    constructor(descriptor: { initial: number; maximum?: number; shared?: boolean });
    readonly buffer: ArrayBuffer | SharedArrayBuffer;
  }
  class Instance {
    constructor(module: Module, imports?: Record<string, Record<string, unknown>>);
    readonly exports: Record<string, unknown>;
  }
}
