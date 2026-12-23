/**
 * The `Hasher` port: streaming SHA-256, one interface over three implementations (M0 plan 2.6, 7.1).
 *
 * @remarks
 * Owns: the `Hasher` and `HasherFactory` interfaces and `CompressFn`, the shape of a SHA-256 block
 * compression function that `createSha256` takes as a parameter.
 * Does not own: the implementations. The TypeScript reference is `sha256.ts` here; the Rust/Wasm
 * adapter (`sha256-wasm`) is in `sim/src/digest/`; the Node `crypto` adapter (`sha256-node`) is in
 * `tools` and the main process, which may import Node.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Ports and adapters (STD-PAT-06); the three implementations and the compression function
 * are a Strategy (STD-PAT-03). SHA-256 is reached differently in each runtime (SIM-LOG-04), so
 * engines see this one interface and the host chooses the adapter.
 *
 * @see docs/plans/M00-foundations.md sections 2.6, 4.1 and 7.1
 * @see ADR-0031 for SHA-256 behind the `Hasher` port
 */

/**
 * Streaming SHA-256. `digest()` returns 32 bytes and leaves the hasher finished until `reset()`.
 *
 * A finished hasher throws `InvariantError` `hash.finished` on `update` and `digest`; it never hashes
 * on from a padded state.
 */
export interface Hasher {
  /** Adds `bytes` to the message. The hasher keeps no reference to `bytes` after the call. */
  update(bytes: Uint8Array): this;
  /** Pads the message and returns its 32-byte digest. */
  digest(): Uint8Array;
  /** Starts a new, empty message. */
  reset(): void;
}

/** Makes hashers of one implementation; `id` names it in benchmarks, tests and logs. */
export interface HasherFactory {
  /** The implementation: the TypeScript reference, the Rust/Wasm kernel or Node `crypto`. */
  readonly id: 'sha256-ts' | 'sha256-wasm' | 'sha256-node';
  /** A new hasher with an empty message. */
  create(): Hasher;
}

/**
 * A SHA-256 block compression (FIPS 180-4, section 6.2.2): compresses the `nBlocks` whole 64-byte
 * blocks that start at `data[offset]`, in order, into `state` (the eight working-hash words H0 to
 * H7), in place. Padding and the length field are the caller's.
 */
export type CompressFn = (
  state: Uint32Array,
  data: Uint8Array,
  offset: number,
  nBlocks: number,
) => void;
