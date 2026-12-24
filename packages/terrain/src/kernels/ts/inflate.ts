/**
 * Raw DEFLATE decoder (RFC 1951) for the tiles of a grid file: the TypeScript twin of
 * `crates/tk-core/src/inflate.rs` (M2 plan 4.12).
 *
 * @remarks
 * Owns: `inflateTs`, one whole stream into an array of the exact decoded size.
 * Does not own: the predictor behind it (`predictor.ts`); compression (each host's zlib).
 * Runs in: every runtime that runs kernels, when the module is not used. No DOM, no Node imports.
 *
 * INVARIANT: a grid file comes from another person's machine. Writes past the end of `dst` are checked
 * for before they happen, and a stream that is short, long, damaged or of another size than `dst` is
 * refused. What `dst` then holds is not defined.
 *
 * DETERMINISM: integers of at most 32 bits. It accepts and refuses the same streams as the Rust kernel.
 * Test: `tile-codec.parity.test.ts`.
 */

/** Codes up to this length are found in one step. */
const FAST_BITS = 10;
const FAST_MASK = (1 << FAST_BITS) - 1;
const MAX_BITS = 15;
const LITERAL_SYMBOLS = 288;
const DISTANCE_SYMBOLS = 30;
/** Order in which a dynamic block sends the lengths of the code length code. */
const LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/** Extra bits of the length symbols 257 to 285, and of the distance symbols. */
const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DISTANCE_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];

/** The smallest value of each symbol: each follows the range of the one before. */
function basesOf(extra: readonly number[], first: number): number[] {
  let next = first;
  return extra.map((bits) => {
    const base = next;
    next += 1 << bits;
    return base;
  });
}

// The last length symbol is 258 alone, which breaks the rule of the others.
const LENGTH_BASE = basesOf(LENGTH_EXTRA, 3).with(28, 258);
const DISTANCE_BASE = basesOf(DISTANCE_EXTRA, 1);

/** Signals a damaged stream out of the nested reads; it never leaves this module. */
class CorruptStream extends Error {}

/**
 * Ends the reading of a damaged stream.
 *
 * @throws CorruptStream always; `inflateTs` catches it.
 */
function refuse(): never {
  throw new CorruptStream();
}

/** A canonical Huffman code, ready to decode. */
class Huffman {
  /** By the next `FAST_BITS` bits: symbol times 16 plus length, or 0 for a longer or unused code. */
  readonly fast: Uint16Array = new Uint16Array(1 << FAST_BITS);
  readonly count: Uint16Array = new Uint16Array(MAX_BITS + 1);
  /** The symbols in order of their codes. */
  readonly symbols: Uint16Array = new Uint16Array(LITERAL_SYMBOLS);

  /**
   * Builds the code from the length of each symbol, 0 for an unused one. Refuses a code with more codes
   * than bit patterns, and one with fewer, except no code at all and a single one of one bit.
   */
  build(lengths: Uint8Array): void {
    const { fast, count, symbols } = this;
    count.fill(0);
    for (const length of lengths) count[length] = (count[length] ?? 0) + 1;
    const used = lengths.length - (count[0] ?? 0);
    count[0] = 0;
    let left = 1;
    for (let bits = 1; bits <= MAX_BITS; bits += 1) {
      left = left * 2 - (count[bits] ?? 0);
      if (left < 0) refuse();
    }
    if (left > 0 && used > (count[1] === 1 ? 1 : 0)) refuse();

    const nextIndex = new Uint16Array(MAX_BITS + 2);
    const nextCode = new Uint32Array(MAX_BITS + 2);
    for (let bits = 1; bits <= MAX_BITS; bits += 1) {
      nextIndex[bits + 1] = (nextIndex[bits] ?? 0) + (count[bits] ?? 0);
      nextCode[bits + 1] = ((nextCode[bits] ?? 0) + (count[bits] ?? 0)) << 1;
    }
    fast.fill(0);
    for (const [symbol, length] of lengths.entries()) {
      if (length === 0) continue;
      const index = nextIndex[length] ?? 0;
      symbols[index] = symbol;
      nextIndex[length] = index + 1;
      const code = nextCode[length] ?? 0;
      nextCode[length] = code + 1;
      if (length > FAST_BITS) continue;
      // The stream holds a code from its first bit on, so the look-up is by the code reversed.
      let first = 0;
      for (let bit = 0; bit < length; bit += 1) first |= ((code >> bit) & 1) << (length - 1 - bit);
      for (let slot = first; slot <= FAST_MASK; slot += 1 << length) {
        fast[slot] = (symbol << 4) | length;
      }
    }
  }
}

/** The bits of the stream, the first in the lowest bit of the buffer, which holds at most 32. */
class Bits {
  readonly src: Uint8Array;
  /** The next byte that is not in the buffer. */
  at = 0;
  #buffer = 0;
  #held = 0;

  constructor(src: Uint8Array) {
    this.src = src;
  }

  /** Fills the buffer to at least 25 bits, or to the end of the stream. */
  #fill(): void {
    while (this.#held <= 24 && this.at < this.src.length) {
      this.#buffer |= (this.src[this.at] ?? 0) << this.#held;
      this.at += 1;
      this.#held += 8;
    }
  }

  /** Removes `n` bits, at most 15, of a filled buffer. */
  #drop(n: number): void {
    if (n > this.#held) refuse();
    this.#buffer >>>= n;
    this.#held -= n;
  }

  /** Takes `n` bits, at most 15, as a number. */
  take(n: number): number {
    if (this.#held < n) this.#fill();
    const value = this.#buffer & ((1 << n) - 1);
    this.#drop(n);
    return value;
  }

  /** Takes the next symbol of `code`. */
  symbol(code: Huffman): number {
    if (this.#held < MAX_BITS) this.#fill();
    const entry = code.fast[this.#buffer & FAST_MASK] ?? 0;
    if (entry !== 0) {
      this.#drop(entry & 15);
      return entry >> 4;
    }
    // Codes of the same length are consecutive numbers.
    let value = 0;
    let first = 0;
    let index = 0;
    for (let length = 1; length <= MAX_BITS; length += 1) {
      value |= (this.#buffer >>> (length - 1)) & 1;
      const count = code.count[length] ?? 0;
      if (value - count < first) {
        this.#drop(length);
        return code.symbols[index + value - first] ?? 0;
      }
      index += count;
      first = (first + count) << 1;
      value <<= 1;
    }
    refuse();
  }

  /** Gives back the whole bytes of the buffer and skips to the next byte of the stream. */
  align(): void {
    this.at -= this.#held >> 3;
    this.#buffer = 0;
    this.#held = 0;
  }
}

/** Copies a stored block to `dst` from `out` on; returns the new end. */
function stored(bits: Bits, dst: Uint8Array, out: number): number {
  bits.align();
  const { src, at } = bits;
  const from = at + 4;
  if (from > src.length) refuse();
  const length = (src[at] ?? 0) | ((src[at + 1] ?? 0) << 8);
  const inverse = (src[at + 2] ?? 0) | ((src[at + 3] ?? 0) << 8);
  if ((length ^ inverse) !== 0xffff) refuse();
  if (from + length > src.length || out + length > dst.length) refuse();
  dst.set(src.subarray(from, from + length), out);
  bits.at = from + length;
  return out + length;
}

/** The codes of a block with fixed codes. */
function fixed(literals: Huffman, distances: Huffman): void {
  const lengths = new Uint8Array(LITERAL_SYMBOLS).fill(8);
  literals.build(lengths.fill(9, 144, 256).fill(7, 256, 280));
  // 30 and 31 complete the code; `block` refuses them.
  distances.build(new Uint8Array(32).fill(5));
}

/** Reads the codes of a block that sends its own. */
function dynamic(bits: Bits, literals: Huffman, distances: Huffman): void {
  const literalCount = bits.take(5) + 257;
  const distanceCount = bits.take(5) + 1;
  const lengthCount = bits.take(4) + 4;
  if (literalCount > 286 || distanceCount > DISTANCE_SYMBOLS) refuse();
  const codeLengths = new Uint8Array(19);
  for (const symbol of LENGTH_ORDER.slice(0, lengthCount)) codeLengths[symbol] = bits.take(3);
  literals.build(codeLengths);

  const total = literalCount + distanceCount;
  const lengths = new Uint8Array(total);
  let at = 0;
  while (at < total) {
    const symbol = bits.symbol(literals);
    let value = 0;
    let count = 1;
    if (symbol < 16) {
      value = symbol;
    } else if (symbol === 16) {
      if (at === 0) refuse();
      value = lengths[at - 1] ?? 0;
      count = 3 + bits.take(2);
    } else {
      count = symbol === 17 ? 3 + bits.take(3) : 11 + bits.take(7);
    }
    if (at + count > total) refuse();
    lengths.fill(value, at, at + count);
    at += count;
  }
  // A block without an end cannot be right, whatever else it holds.
  if (lengths[256] === 0) refuse();
  literals.build(lengths.subarray(0, literalCount));
  distances.build(lengths.subarray(literalCount));
}

/** Decodes the symbols of one block to `dst` from `start` on; returns the new end. */
function block(
  bits: Bits,
  literals: Huffman,
  distances: Huffman,
  dst: Uint8Array,
  start: number,
): number {
  let out = start;
  for (;;) {
    const symbol = bits.symbol(literals);
    if (symbol < 256) {
      if (out >= dst.length) refuse();
      dst[out] = symbol;
      out += 1;
      continue;
    }
    if (symbol === 256) return out;
    const lengthBase = LENGTH_BASE[symbol - 257];
    if (lengthBase === undefined) refuse();
    const length = lengthBase + bits.take(LENGTH_EXTRA[symbol - 257] ?? 0);
    const far = bits.symbol(distances);
    const distanceBase = DISTANCE_BASE[far];
    if (distanceBase === undefined) refuse();
    const distance = distanceBase + bits.take(DISTANCE_EXTRA[far] ?? 0);
    if (distance > out || length > dst.length - out) refuse();
    if (distance >= length) dst.copyWithin(out, out - distance, out - distance + length);
    // The ranges overlap, which repeats what was just written.
    else for (let i = out; i < out + length; i += 1) dst[i] = dst[i - distance] ?? 0;
    out += length;
  }
}

/**
 * Decodes the raw DEFLATE stream `src` into `dst`, which it must fill to the last byte, and it must end
 * in the last byte of `src`; false for every other stream.
 *
 * Cost: O(bytes in + bytes out).
 *
 * @throws Error that is a fault of this module; never for a damaged stream.
 */
export function inflateTs(src: Uint8Array, dst: Uint8Array): boolean {
  const bits = new Bits(src);
  const literals = new Huffman();
  const distances = new Huffman();
  let out = 0;
  try {
    for (let isLast = false; !isLast;) {
      isLast = bits.take(1) === 1;
      const kind = bits.take(2);
      if (kind === 0) {
        out = stored(bits, dst, out);
        continue;
      }
      if (kind === 3) return false;
      if (kind === 1) fixed(literals, distances);
      else dynamic(bits, literals, distances);
      out = block(bits, literals, distances, dst, out);
    }
  } catch (error) {
    if (error instanceof CorruptStream) return false;
    throw error;
  }
  bits.align();
  return out === dst.length && bits.at === src.length;
}
