//! CRC-32 as zlib and PNG compute it (polynomial 0xEDB88320, reflected), for the headers and tiles of
//! grid files (M2 plan 3.2).
//!
//! Owns: `crc32`.
//! Does not own: a content hash, which is SHA-256 (`sk-core`): a CRC finds damage, not intent.
//! Runs in: every terrain worker; native tests.
//!
//! DETERMINISM: integers only; the TypeScript twin is `terrain/src/kernels/ts/crc32.ts`.
//! PERF: Eight bytes a step through eight tables of 1 KiB.
//! Bench: terrain.tile.decode-u16

const fn tables() -> [[u32; 256]; 8] {
    let mut all = [[0u32; 256]; 8];
    let mut i = 0;
    while i < 256 {
        let mut c = i as u32;
        let mut bit = 0;
        while bit < 8 {
            c = if c & 1 == 1 {
                0xEDB8_8320 ^ (c >> 1)
            } else {
                c >> 1
            };
            bit += 1;
        }
        all[0][i] = c;
        i += 1;
    }
    let mut t = 1;
    while t < 8 {
        let mut i = 0;
        while i < 256 {
            let before = all[t - 1][i];
            all[t][i] = (before >> 8) ^ all[0][(before & 0xFF) as usize];
            i += 1;
        }
        t += 1;
    }
    all
}

/// Table `t` advances a byte by `t` further zero bytes.
const TABLES: [[u32; 256]; 8] = tables();

/// The CRC-32 of `bytes`; `0xCBF43926` for the ASCII digits 1 to 9.
///
/// Cost: O(bytes), no allocation.
#[must_use]
pub fn crc32(bytes: &[u8]) -> u32 {
    let tables = &TABLES;
    let mut crc = !0u32;
    let (words, rest) = bytes.as_chunks::<8>();
    for w in words {
        let a = crc ^ u32::from_le_bytes([w[0], w[1], w[2], w[3]]);
        crc = tables[7][(a & 0xFF) as usize]
            ^ tables[6][(a >> 8 & 0xFF) as usize]
            ^ tables[5][(a >> 16 & 0xFF) as usize]
            ^ tables[4][(a >> 24) as usize]
            ^ tables[3][usize::from(w[4])]
            ^ tables[2][usize::from(w[5])]
            ^ tables[1][usize::from(w[6])]
            ^ tables[0][usize::from(w[7])];
    }
    for &b in rest {
        crc = (crc >> 8) ^ tables[0][((crc ^ u32::from(b)) & 0xFF) as usize];
    }
    !crc
}
