//! The points of a LAZ file, a run of records at a time.

use laz::{LasZipDecompressor, LazVlr};
use std::io::{BufReader, Read, Seek, SeekFrom};

/// Bytes that are asked for at once.
const CHUNK: usize = 256 * 1024;

/// The points of a file, from the first to the last.
pub struct Points<R: Read + Seek + Send + Sync + 'static> {
    source: LasZipDecompressor<'static, BufReader<R>>,
}

impl<R: Read + Seek + Send + Sync + 'static> Points<R> {
    /// Starts at the byte `start` of `file`, where the points begin.
    ///
    /// `description` is the record of LASzip in the header of the file. Returns `None` when it is damaged or
    /// describes records that are not `record_bytes` long.
    pub fn open(mut file: R, start: u64, description: &[u8], record_bytes: usize) -> Option<Self> {
        let description = LazVlr::from_buffer(description).ok()?;
        if description.items_size() != record_bytes as u64 {
            return None;
        }
        file.seek(SeekFrom::Start(start)).ok()?;
        let source = BufReader::with_capacity(CHUNK, file);
        let source = LasZipDecompressor::new(source, description).ok()?;
        Some(Self { source })
    }

    /// Fills `out` with the next whole records.
    pub fn read(&mut self, out: &mut [u8]) -> Option<()> {
        self.source.decompress_many(out).ok()
    }

    /// Goes to the point with this number, counted from 0; the next `read` starts there.
    pub fn seek(&mut self, point: u64) -> Option<()> {
        self.source.seek(point).ok()
    }
}
