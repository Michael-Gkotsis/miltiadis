//! Raw DEFLATE decoder (RFC 1951) for the tiles of a grid file (M2 plan 3.2, 4.12).
//!
//! Owns: `inflate`, one whole stream into a buffer of the exact decoded size.
//! Does not own: the predictor behind it (`predictor.rs`), compression (each host's zlib), zlib or
//! gzip wrappers, which grid files do not use.
//! Runs in: every terrain worker, on its own scratch and one pool slot; native tests.
//!
//! INVARIANT: a grid file comes from another person's machine. Every read is inside `src` and every
//! write inside `dst`, because both are slices; a stream that is short, long, damaged or of another
//! size than `dst` is `Corrupt`. What `dst` then holds is not defined.
//! DETERMINISM: integers only. The TypeScript twin is `terrain/src/kernels/ts/inflate.ts`; it accepts
//! and refuses the same streams (`tile-codec.parity.test.ts`).
//! PERF: Codes of up to `FAST_BITS` bits take one table look-up; longer ones are rare and are found
//! by counting. The tables take 5.3 KiB of the caller's stack.
//! Bench: terrain.tile.decode-u16

/// The stream cannot be decoded to the expected size.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Corrupt;

/// Codes up to this length are found in one step.
const FAST_BITS: u32 = 10;
/// The longest code of the format.
const MAX_BITS: usize = 15;
/// Symbols of the literal and length alphabet, with the two that no stream may use.
const LITERAL_SYMBOLS: usize = 288;
/// Symbols of the distance alphabet that a dynamic block may define.
const DISTANCE_SYMBOLS: usize = 30;
/// Order in which a dynamic block sends the lengths of the code length code.
const LENGTH_ORDER: [u8; 19] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/// Shortest match and extra bits of the length symbols 257 to 285.
const LENGTHS: [(u16, u8); 29] = [
    (3, 0),
    (4, 0),
    (5, 0),
    (6, 0),
    (7, 0),
    (8, 0),
    (9, 0),
    (10, 0),
    (11, 1),
    (13, 1),
    (15, 1),
    (17, 1),
    (19, 2),
    (23, 2),
    (27, 2),
    (31, 2),
    (35, 3),
    (43, 3),
    (51, 3),
    (59, 3),
    (67, 4),
    (83, 4),
    (99, 4),
    (115, 4),
    (131, 5),
    (163, 5),
    (195, 5),
    (227, 5),
    (258, 0),
];
/// Shortest distance and extra bits of the distance symbols.
const DISTANCES: [(u16, u8); DISTANCE_SYMBOLS] = [
    (1, 0),
    (2, 0),
    (3, 0),
    (4, 0),
    (5, 1),
    (7, 1),
    (9, 2),
    (13, 2),
    (17, 3),
    (25, 3),
    (33, 4),
    (49, 4),
    (65, 5),
    (97, 5),
    (129, 6),
    (193, 6),
    (257, 7),
    (385, 7),
    (513, 8),
    (769, 8),
    (1025, 9),
    (1537, 9),
    (2049, 10),
    (3073, 10),
    (4097, 11),
    (6145, 11),
    (8193, 12),
    (12289, 12),
    (16385, 13),
    (24577, 13),
];

/// A canonical Huffman code, ready to decode.
struct Huffman {
    /// By the next `FAST_BITS` bits: symbol * 16 + length, or 0 when the code is longer or unused.
    fast: [u16; 1 << FAST_BITS],
    /// Number of codes of each length.
    count: [u16; MAX_BITS + 1],
    /// The symbols in order of their codes.
    symbols: [u16; LITERAL_SYMBOLS],
}

impl Huffman {
    const fn new() -> Self {
        Self {
            fast: [0; 1 << FAST_BITS],
            count: [0; MAX_BITS + 1],
            symbols: [0; LITERAL_SYMBOLS],
        }
    }

    /// Builds the code from the length of each symbol, 0 for an unused one. Refuses a code with more
    /// codes than bit patterns, and one with fewer, except no code at all and a single one of one bit:
    /// RFC 1951 allows both for the distances of a block that has none or one. Using a code that is not
    /// there is `Corrupt`.
    fn build(&mut self, lengths: &[u8]) -> Result<(), Corrupt> {
        self.count = [0; MAX_BITS + 1];
        for &length in lengths {
            self.count[usize::from(length)] += 1;
        }
        let used = lengths.len() - usize::from(self.count[0]);
        self.count[0] = 0;
        let mut left: i32 = 1;
        for &count in &self.count[1..] {
            left = left * 2 - i32::from(count);
            if left < 0 {
                return Err(Corrupt);
            }
        }
        if left > 0 && used > usize::from(self.count[1] == 1) {
            return Err(Corrupt);
        }

        let mut next_index = [0u16; MAX_BITS + 2];
        let mut next_code = [0u32; MAX_BITS + 2];
        for bits in 1..=MAX_BITS {
            next_index[bits + 1] = next_index[bits] + self.count[bits];
            next_code[bits + 1] = (next_code[bits] + u32::from(self.count[bits])) << 1;
        }
        self.fast.fill(0);
        for (symbol, &length) in lengths.iter().enumerate() {
            let bits = usize::from(length);
            if bits == 0 {
                continue;
            }
            self.symbols[usize::from(next_index[bits])] = symbol as u16;
            next_index[bits] += 1;
            let code = next_code[bits];
            next_code[bits] += 1;
            if u32::from(length) <= FAST_BITS {
                // The stream holds a code from its first bit on, so the look-up is by the code reversed.
                let first = (code.reverse_bits() >> (32 - u32::from(length))) as usize;
                let entry = (symbol as u16) << 4 | u16::from(length);
                for slot in self.fast[first..].iter_mut().step_by(1 << length) {
                    *slot = entry;
                }
            }
        }
        Ok(())
    }

    /// Takes the next symbol from `bits`, which holds at least 15 bits unless the stream ends.
    #[inline(always)]
    fn decode(&self, bits: &mut Bits<'_>) -> Result<usize, Corrupt> {
        let entry = self.fast[(bits.buffer & ((1 << FAST_BITS) - 1)) as usize];
        if entry != 0 {
            bits.drop(u32::from(entry & 15))?;
            return Ok(usize::from(entry >> 4));
        }
        self.decode_long(bits)
    }

    /// As `decode`, one bit at a time: codes of the same length are consecutive numbers.
    #[cold]
    fn decode_long(&self, bits: &mut Bits<'_>) -> Result<usize, Corrupt> {
        let mut code = 0i32;
        let mut first = 0i32;
        let mut index = 0i32;
        for length in 1..=MAX_BITS {
            code |= (bits.buffer >> (length - 1) & 1) as i32;
            let count = i32::from(self.count[length]);
            if code - count < first {
                bits.drop(length as u32)?;
                return Ok(usize::from(self.symbols[(index + code - first) as usize]));
            }
            index += count;
            first = (first + count) << 1;
            code <<= 1;
        }
        Err(Corrupt)
    }
}

/// The bits of the stream, the first in the lowest bit of the buffer.
struct Bits<'a> {
    src: &'a [u8],
    /// The next byte that is not in the buffer.
    at: usize,
    buffer: u64,
    /// Valid bits of the buffer. Those above are zero or a copy of what comes next.
    held: u32,
}

impl Bits<'_> {
    /// Fills the buffer to at least 56 bits, or to the end of the stream.
    #[inline(always)]
    fn fill(&mut self) {
        if let Some(word) = self.src.get(self.at..self.at + 8) {
            let mut eight = [0u8; 8];
            eight.copy_from_slice(word);
            self.buffer |= u64::from_le_bytes(eight) << self.held;
            let bytes = (63 - self.held) >> 3;
            self.at += bytes as usize;
            self.held += bytes * 8;
        } else {
            while self.held <= 56 && self.at < self.src.len() {
                self.buffer |= u64::from(self.src[self.at]) << self.held;
                self.at += 1;
                self.held += 8;
            }
        }
    }

    /// Removes `n` bits; `Corrupt` when the stream does not have them.
    #[inline(always)]
    fn drop(&mut self, n: u32) -> Result<(), Corrupt> {
        if n > self.held {
            return Err(Corrupt);
        }
        self.buffer >>= n;
        self.held -= n;
        Ok(())
    }

    /// Takes `n` bits, at most 16, as a number.
    #[inline(always)]
    fn take(&mut self, n: u32) -> Result<usize, Corrupt> {
        let value = self.buffer & ((1 << n) - 1);
        self.drop(n)?;
        Ok(value as usize)
    }

    /// Gives back the whole bytes of the buffer and skips to the next byte of the stream.
    fn align(&mut self) {
        self.at -= (self.held >> 3) as usize;
        self.buffer = 0;
        self.held = 0;
    }
}

/// Decodes the raw DEFLATE stream `src` into `dst`.
///
/// The stream must give exactly `dst.len()` bytes and end in the last byte of `src`.
///
/// # Errors
/// `Corrupt` for every other stream; `dst` may then be partly written.
///
/// Cost: O(bytes in + bytes out), no allocation.
pub fn inflate(src: &[u8], dst: &mut [u8]) -> Result<(), Corrupt> {
    let mut bits = Bits {
        src,
        at: 0,
        buffer: 0,
        held: 0,
    };
    let mut literals = Huffman::new();
    let mut distances = Huffman::new();
    let mut out = 0;
    loop {
        bits.fill();
        let is_last = bits.take(1)? == 1;
        match bits.take(2)? {
            0 => out = stored(&mut bits, dst, out)?,
            1 => {
                fixed(&mut literals, &mut distances)?;
                out = block(&mut bits, &literals, &distances, dst, out)?;
            }
            2 => {
                dynamic(&mut bits, &mut literals, &mut distances)?;
                out = block(&mut bits, &literals, &distances, dst, out)?;
            }
            _ => return Err(Corrupt),
        }
        if is_last {
            break;
        }
    }
    bits.align();
    if out == dst.len() && bits.at == src.len() {
        Ok(())
    } else {
        Err(Corrupt)
    }
}

/// Copies a stored block to `dst[out..]`; returns the new end.
fn stored(bits: &mut Bits<'_>, dst: &mut [u8], out: usize) -> Result<usize, Corrupt> {
    bits.align();
    let head = bits.src.get(bits.at..bits.at + 4).ok_or(Corrupt)?;
    let length = u16::from_le_bytes([head[0], head[1]]);
    if length != !u16::from_le_bytes([head[2], head[3]]) {
        return Err(Corrupt);
    }
    let from = bits.at + 4;
    let count = usize::from(length);
    let bytes = bits.src.get(from..from + count).ok_or(Corrupt)?;
    dst.get_mut(out..out + count)
        .ok_or(Corrupt)?
        .copy_from_slice(bytes);
    bits.at = from + count;
    Ok(out + count)
}

/// The codes of a block with fixed codes.
fn fixed(literals: &mut Huffman, distances: &mut Huffman) -> Result<(), Corrupt> {
    let mut lengths = [8u8; LITERAL_SYMBOLS];
    lengths[144..256].fill(9);
    lengths[256..280].fill(7);
    literals.build(&lengths)?;
    // 30 and 31 complete the code; `block` refuses them.
    distances.build(&[5u8; 32])
}

/// Reads the codes of a block that sends its own.
fn dynamic(bits: &mut Bits<'_>, literals: &mut Huffman, distances: &mut Huffman) -> Result<(), Corrupt> {
    let literal_count = bits.take(5)? + 257;
    let distance_count = bits.take(5)? + 1;
    let length_count = bits.take(4)? + 4;
    if literal_count > 286 || distance_count > DISTANCE_SYMBOLS {
        return Err(Corrupt);
    }
    let mut lengths = [0u8; 286 + DISTANCE_SYMBOLS];
    for &symbol in &LENGTH_ORDER[..length_count] {
        bits.fill();
        lengths[usize::from(symbol)] = bits.take(3)? as u8;
    }
    literals.build(&lengths[..19])?;

    lengths[..19].fill(0);
    let total = literal_count + distance_count;
    let mut at = 0;
    while at < total {
        bits.fill();
        let symbol = literals.decode(bits)?;
        let (value, count) = match symbol {
            0..=15 => (symbol as u8, 1),
            16 if at == 0 => return Err(Corrupt),
            16 => (lengths[at - 1], 3 + bits.take(2)?),
            17 => (0, 3 + bits.take(3)?),
            _ => (0, 11 + bits.take(7)?),
        };
        if at + count > total {
            return Err(Corrupt);
        }
        lengths[at..at + count].fill(value);
        at += count;
    }
    // A block without an end cannot be right, whatever else it holds.
    if lengths[256] == 0 {
        return Err(Corrupt);
    }
    let (literal_lengths, rest) = lengths.split_at(literal_count);
    literals.build(literal_lengths)?;
    distances.build(&rest[..distance_count])
}

/// Decodes the symbols of one block to `dst[out..]`; returns the new end.
fn block(
    bits: &mut Bits<'_>,
    literals: &Huffman,
    distances: &Huffman,
    dst: &mut [u8],
    mut out: usize,
) -> Result<usize, Corrupt> {
    loop {
        // 48 bits are the most that one round takes: 15 + 5 for a length, 15 + 13 for a distance.
        if bits.held < 48 {
            bits.fill();
        }
        let symbol = literals.decode(bits)?;
        if symbol < 256 {
            *dst.get_mut(out).ok_or(Corrupt)? = symbol as u8;
            out += 1;
            continue;
        }
        if symbol == 256 {
            return Ok(out);
        }
        let &(base, extra) = LENGTHS.get(symbol - 257).ok_or(Corrupt)?;
        let length = usize::from(base) + bits.take(u32::from(extra))?;
        let &(base, extra) = DISTANCES.get(distances.decode(bits)?).ok_or(Corrupt)?;
        let distance = usize::from(base) + bits.take(u32::from(extra))?;
        if distance > out || length > dst.len() - out {
            return Err(Corrupt);
        }
        copy_match(dst, out, distance, length);
        out += length;
    }
}

/// Copies `length` bytes from `distance` back to `dst[out..]`; the ranges may overlap, which repeats.
#[inline(always)]
fn copy_match(dst: &mut [u8], out: usize, distance: usize, length: usize) {
    if distance >= length {
        dst.copy_within(out - distance..out - distance + length, out);
    } else if distance == 1 {
        let byte = dst[out - 1];
        dst[out..out + length].fill(byte);
    } else {
        for at in out..out + length {
            dst[at] = dst[at - distance];
        }
    }
}
