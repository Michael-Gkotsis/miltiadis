/**
 * The `WebAssembly` members that the decoders use.
 *
 * @remarks
 * Owns: this one global. `@types/node` leaves it to the libraries of a browser, which this package does not load.
 * Does not own: any API of Node (`@types/node`).
 * Runs in: type checking only.
 */
declare namespace WebAssembly {
  type Module = object;
  interface Memory {
    readonly buffer: ArrayBuffer;
  }
  /** A trap: the module broke off. */
  class RuntimeError extends Error {}
  function compile(bytes: Uint8Array): Promise<Module>;
  function instantiate(
    module: Module,
    imports: Record<string, Record<string, unknown>>,
  ): Promise<{ readonly exports: Record<string, unknown> }>;
}
