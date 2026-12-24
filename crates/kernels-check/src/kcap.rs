//! Reader of kernel captures (`.kcap`; docs/formats/kernel-capture-v1.md) for the native replay.
//!
//! Owns: parsing a file into the ranges that the call read and wrote.
//! Does not own: writing captures and checking their hashes (`packages/terrain/src/kernels/capture.ts`,
//! which reads every file that this crate gets); the replay (`tests/replay.rs`).

use tk_core::inflate::inflate;

/// One range of the shared memory with its bytes.
pub struct Region {
    /// Offset in the shared memory.
    pub offset: u32,
    /// Its bytes.
    pub data: Vec<u8>,
}

/// One captured call.
pub struct Capture {
    /// Number of the export in `abi.json`.
    pub export_id: u16,
    /// Offset of the parameters.
    pub params: u32,
    /// What the call read, the parameters first.
    pub inputs: Vec<Region>,
    /// What it wrote; empty when it was refused.
    pub outputs: Vec<Region>,
}

fn word(bytes: &[u8], at: usize) -> Option<u32> {
    let four = bytes.get(at..at + 4)?;
    Some(u32::from_le_bytes([four[0], four[1], four[2], four[3]]))
}

/// Parses a capture; `None` for a file that is none.
pub fn parse(bytes: &[u8]) -> Option<Capture> {
    if bytes.get(..4)? != b"KCP1" || word(bytes, 4)? != 1 + (64 << 16) {
        return None;
    }
    let (export_id, count) = (word(bytes, 48)? as u16, word(bytes, 48)? >> 16);
    let mut capture = Capture {
        export_id,
        params: word(bytes, 52)?,
        inputs: Vec::new(),
        outputs: Vec::new(),
    };
    let mut payload = 64 + 16 * count as usize;
    for i in 0..count as usize {
        let at = 64 + 16 * i;
        let (offset, length) = (word(bytes, at)?, word(bytes, at + 4)? as usize);
        let (stored, kind) = (word(bytes, at + 8)? as usize, word(bytes, at + 12)?);
        let from = bytes.get(payload..payload.checked_add(stored)?)?;
        payload += stored;
        let data = match kind & 0xffff {
            0 if stored == length => from.to_vec(),
            1 if length <= 1 << 20 => {
                let mut data = vec![0; length];
                inflate(from, &mut data).ok()?;
                data
            }
            _ => return None,
        };
        let region = Region { offset, data };
        if kind >> 16 == 0 {
            capture.inputs.push(region);
        } else {
            capture.outputs.push(region);
        }
    }
    Some(capture)
}

impl Capture {
    /// The `len` bytes at `offset` that the call read; `None` when the capture does not have them.
    pub fn input(&self, offset: u32, len: usize) -> Option<&[u8]> {
        self.inputs.iter().find_map(|region| {
            let from = offset.checked_sub(region.offset)? as usize;
            region.data.get(from..from.checked_add(len)?)
        })
    }

    /// The record of parameters as words.
    pub fn words(&self) -> Vec<u32> {
        let record = self.inputs.first().map_or(&[][..], |region| &region.data);
        (0..record.len() / 4)
            .filter_map(|i| word(record, 4 * i))
            .collect()
    }
}
