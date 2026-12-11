/**
 * The TypeScript reference SHA-256 (FIPS 180-4): the block compression `compressTs`, the streaming
 * hasher `createSha256` and the one-shot `sha256` (M0 plan 4.1, 7.1).
 *
 * @remarks
 * Owns: padding, the 64-byte tail buffer and the 64-bit length field, written once here for every
 * compression function; the reference compression `compressTs`, byte for byte the twin of the Rust
 * kernel `sk_core::sha256::compress` (`crates/sk-core/src/sha256.rs`, exported as
 * `sk_sha256_compress`).
 * Does not own: the `Hasher` port (`hasher.ts`); the Wasm adapter, which passes its own compression
 * function to `createSha256` (`sim/src/digest/sha256-wasm.ts`); the Node `crypto` adapter
 * (`tools/src/hash/sha256-node.ts`, and the app's main process).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: integer-only. Additions wrap by `(a + b) | 0` (every sum of up to five 32-bit words is
 * exact in a double before the wrap); rotations stay inside 32 bits (WASM-23); message words are read
 * big-endian with explicit shifts, never through a typed-array view of another width (SIM-DET-08).
 * Test: `sha256.test.ts` runs the `Hasher` port suite (`checkHasherContract` of
 * `@miltiadis/domain/testing`): every row of the shared vector file
 * `crates/kernels-check/vectors/sha256.json`, which `cargo test` reads for the Rust kernel too, and the
 * split law of the streaming hasher. Parity with the Wasm export: `sim/src/digest/sha256.parity.test.ts`.
 *
 * @see docs/plans/M00-foundations.md sections 4.1, 7.1 and 10.3
 * @see ADR-0031 for SHA-256 behind the `Hasher` port
 */
import { InvariantError } from '../core/errors.ts';
import { min, trunc } from '../det-math/exact.ts';
import type { CompressFn, Hasher, HasherFactory } from './hasher.ts';

/** Bytes in one block. */
const BLOCK_BYTES = 64;

/** Bytes in a digest. */
const DIGEST_BYTES = 32;

/** The initial hash value H(0): the first 32 bits of the fractional parts of the square roots of the first 8 primes. */
const IV: readonly number[] = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

/** Round constants: the first 32 bits of the fractional parts of the cube roots of the first 64 primes. */
const K: Int32Array = Int32Array.of(
  0x428a2f98,
  0x71374491,
  0xb5c0fbcf,
  0xe9b5dba5,
  0x3956c25b,
  0x59f111f1,
  0x923f82a4,
  0xab1c5ed5,
  0xd807aa98,
  0x12835b01,
  0x243185be,
  0x550c7dc3,
  0x72be5d74,
  0x80deb1fe,
  0x9bdc06a7,
  0xc19bf174,
  0xe49b69c1,
  0xefbe4786,
  0x0fc19dc6,
  0x240ca1cc,
  0x2de92c6f,
  0x4a7484aa,
  0x5cb0a9dc,
  0x76f988da,
  0x983e5152,
  0xa831c66d,
  0xb00327c8,
  0xbf597fc7,
  0xc6e00bf3,
  0xd5a79147,
  0x06ca6351,
  0x14292967,
  0x27b70a85,
  0x2e1b2138,
  0x4d2c6dfc,
  0x53380d13,
  0x650a7354,
  0x766a0abb,
  0x81c2c92e,
  0x92722c85,
  0xa2bfe8a1,
  0xa81a664b,
  0xc24b8b70,
  0xc76c51a3,
  0xd192e819,
  0xd6990624,
  0xf40e3585,
  0x106aa070,
  0x19a4c116,
  0x1e376c08,
  0x2748774c,
  0x34b0bcb5,
  0x391c0cb3,
  0x4ed8aa4a,
  0x5b9cca4f,
  0x682e6ff3,
  0x748f82ee,
  0x78a5636f,
  0x84c87814,
  0x8cc70208,
  0x90befffa,
  0xa4506ceb,
  0xbef9a3f7,
  0xc67178f2,
);

/**
 * Compresses the `nBlocks` whole 64-byte blocks that start at `data[offset]` into `state`, in place
 * (FIPS 180-4, section 6.2.2). The TypeScript reference of the kernel `sk_sha256_compress`.
 *
 * Cost: O(n), 64 rounds per block; one 64-word schedule per call, no allocation per block.
 *
 * @throws InvariantError `hash.compress.range` unless `state` holds 8 words and the blocks lie
 *   inside `data`.
 */
export function compressTs(
  state: Uint32Array,
  data: Uint8Array,
  offset: number,
  nBlocks: number,
): void {
  if (
    state.length !== 8 ||
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(nBlocks) ||
    offset < 0 ||
    nBlocks < 0 ||
    offset + nBlocks * BLOCK_BYTES > data.length
  ) {
    throw new InvariantError('hash.compress.range', {
      data: { stateWords: state.length, offset, nBlocks, dataBytes: data.length },
    });
  }
  // Every index below is inside `state`, `data`, `w` or `K` (checked above), so `?? 0` never
  // applies; it only tells the type checker that the read is a number. The working variables stay
  // int32 (`| 0` on the state words, which a Uint32Array reads as 0 to 2^32 - 1), which keeps V8 on
  // small integers: about 15 to 20 % faster than mixed int32 and double values (measured 11 Dec 2026).
  const w = new Int32Array(64);
  let h0 = (state[0] ?? 0) | 0;
  let h1 = (state[1] ?? 0) | 0;
  let h2 = (state[2] ?? 0) | 0;
  let h3 = (state[3] ?? 0) | 0;
  let h4 = (state[4] ?? 0) | 0;
  let h5 = (state[5] ?? 0) | 0;
  let h6 = (state[6] ?? 0) | 0;
  let h7 = (state[7] ?? 0) | 0;
  for (let block = 0; block < nBlocks; block += 1) {
    const base = offset + block * BLOCK_BYTES;
    for (let t = 0; t < 16; t += 1) {
      const i = base + 4 * t;
      // DETERMINISM: big-endian by explicit shifts, the same on every host (SIM-DET-08).
      w[t] =
        ((data[i] ?? 0) << 24) |
        ((data[i + 1] ?? 0) << 16) |
        ((data[i + 2] ?? 0) << 8) |
        (data[i + 3] ?? 0);
    }
    for (let t = 16; t < 64; t += 1) {
      const x = w[t - 15] ?? 0;
      const y = w[t - 2] ?? 0;
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[t] = ((w[t - 16] ?? 0) + s0 + (w[t - 7] ?? 0) + s1) | 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let t = 0; t < 64; t += 1) {
      const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + s1 + ch + (K[t] ?? 0) + (w[t] ?? 0)) | 0;
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }
  // A Uint32Array stores each int32 modulo 2^32, so the words keep their bits.
  state[0] = h0;
  state[1] = h1;
  state[2] = h2;
  state[3] = h3;
  state[4] = h4;
  state[5] = h5;
  state[6] = h6;
  state[7] = h7;
}

/** 2^29: a byte count splits here into the high and low words of its 64-bit bit count. */
const TWO_TO_29 = 0x2000_0000;

/**
 * The streaming hasher over one compression function.
 *
 * Pattern: Strategy (STD-PAT-03): the compression function is the only part that differs between the
 * TypeScript and the Wasm hasher.
 */
class Sha256Hasher implements Hasher {
  readonly #compress: CompressFn;
  readonly #state = new Uint32Array(8);
  /** The bytes of the message that do not yet fill a block. */
  readonly #tail = new Uint8Array(BLOCK_BYTES);
  #tailBytes = 0;
  /** Bytes of the message so far. Exact up to 2^53 - 1, far beyond any message hashed here. */
  #messageBytes = 0;
  #finished = false;

  constructor(compress: CompressFn) {
    this.#compress = compress;
    this.reset();
  }

  update(bytes: Uint8Array): this {
    if (this.#finished) throw new InvariantError('hash.finished');
    let read = 0;
    if (this.#tailBytes > 0) {
      read = min(BLOCK_BYTES - this.#tailBytes, bytes.length);
      this.#tail.set(bytes.subarray(0, read), this.#tailBytes);
      this.#tailBytes += read;
      if (this.#tailBytes < BLOCK_BYTES) {
        this.#messageBytes += read;
        return this;
      }
      this.#compress(this.#state, this.#tail, 0, 1);
      this.#tailBytes = 0;
    }
    // Whole blocks go to the compression function straight from the input, in one call.
    const whole = trunc((bytes.length - read) / BLOCK_BYTES);
    if (whole > 0) {
      this.#compress(this.#state, bytes, read, whole);
      read += whole * BLOCK_BYTES;
    }
    this.#tail.set(bytes.subarray(read), 0);
    this.#tailBytes = bytes.length - read;
    this.#messageBytes += bytes.length;
    return this;
  }

  digest(): Uint8Array {
    if (this.#finished) throw new InvariantError('hash.finished');
    this.#finished = true;
    const tail = this.#tail;
    // Padding (FIPS 180-4, section 5.1.1): one 0x80 byte, zeros, and the message length in bits as a
    // 64-bit big-endian number in the last 8 bytes of the last block.
    tail[this.#tailBytes] = 0x80;
    tail.fill(0, this.#tailBytes + 1);
    if (this.#tailBytes + 1 > BLOCK_BYTES - 8) {
      this.#compress(this.#state, tail, 0, 1);
      tail.fill(0);
    }
    // Both words are exact: the remainder is below 2^29, so its product by 8 is below 2^32.
    const low = this.#messageBytes % TWO_TO_29;
    writeU32BigEndian(tail, 56, (this.#messageBytes - low) / TWO_TO_29);
    writeU32BigEndian(tail, 60, low * 8);
    this.#compress(this.#state, tail, 0, 1);
    const out = new Uint8Array(DIGEST_BYTES);
    this.#state.forEach((word, i) => {
      writeU32BigEndian(out, 4 * i, word);
    });
    return out;
  }

  reset(): void {
    this.#state.set(IV);
    this.#tail.fill(0);
    this.#tailBytes = 0;
    this.#messageBytes = 0;
    this.#finished = false;
  }
}

/** Writes the 32-bit `word` big-endian at `out[at]`, by explicit shifts (SIM-DET-08). */
function writeU32BigEndian(out: Uint8Array, at: number, word: number): void {
  out[at] = word >>> 24;
  out[at + 1] = (word >>> 16) & 0xff;
  out[at + 2] = (word >>> 8) & 0xff;
  out[at + 3] = word & 0xff;
}

/**
 * A streaming SHA-256 hasher over `compress`, the TypeScript reference `compressTs` by default. The
 * Wasm adapter passes its own compression function; padding and buffering stay here.
 */
export function createSha256(compress: CompressFn = compressTs): Hasher {
  return new Sha256Hasher(compress);
}

/** The SHA-256 digest of `bytes`, 32 bytes, by the TypeScript reference. */
export function sha256(bytes: Uint8Array): Uint8Array {
  return createSha256().update(bytes).digest();
}

/** The factory of the TypeScript reference hasher, `sha256-ts`, for code that takes a `HasherFactory`. */
export const sha256TsFactory: HasherFactory = {
  id: 'sha256-ts',
  /** A new TypeScript reference hasher. */
  create: () => createSha256(),
};
