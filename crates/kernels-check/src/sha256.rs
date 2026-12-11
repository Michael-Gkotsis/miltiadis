//! A SHA-256 driver for native tests: initial state, tail buffer, padding and length around
//! `sk_core::sha256::compress` (FIPS 180-4, sections 5.1.1 and 5.3.3).
//!
//! In the product the same driver is `createSha256` in `domain`, written once in TypeScript
//! (M0 plan 4.1); this copy exists so `cargo test` can turn the kernel's block function into the
//! digests of the shared vector file.

use sk_core::sha256::{BLOCK_BYTES, compress};

/// FIPS 180-4 section 5.3.3: the initial hash value.
const INITIAL_STATE: [u32; 8] = [
    0x6a09_e667,
    0xbb67_ae85,
    0x3c6e_f372,
    0xa54f_f53a,
    0x510e_527f,
    0x9b05_688c,
    0x1f83_d9ab,
    0x5be0_cd19,
];

/// An incremental SHA-256: feed bytes in any number of pieces, then take the digest.
#[derive(Debug, Clone)]
pub struct Sha256 {
    state: [u32; 8],
    tail: [u8; BLOCK_BYTES],
    tail_len: usize,
    total_bytes: u64,
}

impl Default for Sha256 {
    fn default() -> Self {
        Self {
            state: INITIAL_STATE,
            tail: [0; BLOCK_BYTES],
            tail_len: 0,
            total_bytes: 0,
        }
    }
}

impl Sha256 {
    /// Adds `bytes` to the message. Whole blocks go to the kernel in one call, as the Wasm adapter does.
    pub fn update(&mut self, mut bytes: &[u8]) {
        self.total_bytes += bytes.len() as u64;
        if self.tail_len > 0 {
            let take = (BLOCK_BYTES - self.tail_len).min(bytes.len());
            self.tail[self.tail_len..self.tail_len + take].copy_from_slice(&bytes[..take]);
            self.tail_len += take;
            bytes = &bytes[take..];
            if self.tail_len < BLOCK_BYTES {
                return;
            }
            compress(&mut self.state, &self.tail);
            self.tail_len = 0;
        }
        let whole = bytes.len() - bytes.len() % BLOCK_BYTES;
        compress(&mut self.state, &bytes[..whole]);
        let rest = &bytes[whole..];
        self.tail[..rest.len()].copy_from_slice(rest);
        self.tail_len = rest.len();
    }

    /// Pads the message (0x80, zeros, the bit length big-endian) and returns the 32-byte digest.
    #[must_use]
    pub fn finish(mut self) -> [u8; 32] {
        let bit_length = self.total_bytes * 8;
        let mut pad = [0u8; 2 * BLOCK_BYTES];
        pad[0] = 0x80;
        // One block if the length field still fits after the 0x80 byte, otherwise two.
        let pad_len = if self.tail_len < 56 {
            64 - self.tail_len
        } else {
            128 - self.tail_len
        };
        pad[pad_len - 8..pad_len].copy_from_slice(&bit_length.to_be_bytes());
        self.update(&pad[..pad_len]);
        debug_assert_eq!(self.tail_len, 0);
        let mut digest = [0u8; 32];
        for (out, word) in digest.as_chunks_mut::<4>().0.iter_mut().zip(self.state) {
            out.copy_from_slice(&word.to_be_bytes());
        }
        digest
    }

    /// The digest of `bytes` in one piece.
    #[must_use]
    pub fn digest(bytes: &[u8]) -> [u8; 32] {
        let mut h = Self::default();
        h.update(bytes);
        h.finish()
    }
}
