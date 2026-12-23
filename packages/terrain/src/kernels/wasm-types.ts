/**
 * Minimal WebAssembly types for the engines, which compile without the `dom` library and without
 * Node's types (M0 plan 2.5, 7.2).
 *
 * @remarks
 * Owns: the structural types of the few WebAssembly members the kernel loader calls, and
 * `webAssembly()`, the one read of the global `WebAssembly` object in the engines.
 * Does not own: the kernel ABI (`abi.generated.ts`) or the loader (`load.ts`).
 * Runs in: every runtime (Web Worker, Node, utility process). No DOM, no Node imports.
 *
 * The plan names this file `wasm-types.d.ts`, an ambient declaration. It is a module instead: an
 * ambient `WebAssembly` namespace would be declared a second time in every program that also loads
 * the `dom` library (the app) or its own Node declarations (`tools`), and the two would clash. Types
 * that live in a module merge with nothing; a real `WebAssembly.Memory` or `WebAssembly.Module` is
 * assignable to them.
 */

/** A compiled module, opaque to the engines; it can be posted to another thread. */
export type WasmModule = object;

/** A WebAssembly memory. The kernel memory is shared and never grows (M0 plan 3.8). */
export interface WasmMemory {
  /** The memory's bytes; a `SharedArrayBuffer` for a shared memory. */
  readonly buffer: ArrayBufferLike;
}

/** A source the loader can compile: a `Response` from `fetch` (streaming), or its bytes. */
export interface ResponseLike {
  /** The body as bytes. */
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The members of the global `WebAssembly` object that the loader uses. */
export interface WebAssemblyApi {
  /** Compiles module bytes. */
  compile(bytes: Uint8Array): Promise<WasmModule>;
  /** Compiles a streamed response; absent in some runtimes. */
  compileStreaming?: (source: ResponseLike | Promise<ResponseLike>) => Promise<WasmModule>;
  /** Creates a memory. */
  readonly Memory: new (descriptor: {
    initial: number;
    maximum: number;
    shared: boolean;
  }) => WasmMemory;
  /** Instantiates a compiled module synchronously. */
  readonly Instance: new (
    module: WasmModule,
    imports: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  ) => { readonly exports: Readonly<Record<string, unknown>> };
}

/** The global `WebAssembly` object of this runtime. */
export function webAssembly(): WebAssemblyApi {
  return (globalThis as unknown as { readonly WebAssembly: WebAssemblyApi }).WebAssembly;
}
