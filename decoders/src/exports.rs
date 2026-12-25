//! The functions that the host calls, and the one that it gives.
//!
//! The host asks for memory with `reserve`, writes there, calls, reads, and gives the memory back with
//! `release`. Every function that can fail returns 0 for success and 1 for a damaged input.

use crate::points::Points;
use std::io::{Error, ErrorKind, Read, Result, Seek, SeekFrom};
use std::slice;

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    /// Copies up to `length` bytes of the open file from `offset` to `to`; returns how many, 0 at the end.
    fn read_file(offset: f64, to: *mut u8, length: usize) -> usize;
}

/// The file that the host has open.
struct HostFile {
    at: u64,
    length: u64,
}

impl Read for HostFile {
    fn read(&mut self, out: &mut [u8]) -> Result<usize> {
        // SAFETY: the pointer and the length are those of `out`, which this call may write.
        let count = unsafe { read_file(self.at as f64, out.as_mut_ptr(), out.len()) };
        if count > out.len() {
            return Err(Error::from(ErrorKind::InvalidData));
        }
        self.at += count as u64;
        Ok(count)
    }
}

impl Seek for HostFile {
    fn seek(&mut self, to: SeekFrom) -> Result<u64> {
        let at = match to {
            SeekFrom::Start(at) => Some(at),
            SeekFrom::Current(by) => self.at.checked_add_signed(by),
            SeekFrom::End(by) => self.length.checked_add_signed(by),
        };
        self.at = at.ok_or(ErrorKind::InvalidInput)?;
        Ok(self.at)
    }
}

/// Gives `length` bytes of memory to the host, all zero.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(length: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; length].into_boxed_slice()).cast()
}

/// Takes back memory of `reserve`.
///
/// # Safety
/// `at` and `length` are those of one call of `reserve`, and are given back once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn release(at: *mut u8, length: usize) {
    // SAFETY: as the function asks; the box has the length with which it was made.
    drop(unsafe { Box::from_raw(core::ptr::slice_from_raw_parts_mut(at, length)) });
}

/// Decodes one tile (`tile::decode`).
///
/// # Safety
/// Both ranges are memory of `reserve` that is not given back, and they are not the same.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn decode_tile(
    codestream: *const u8,
    codestream_length: usize,
    components: usize,
    bytes_per_sample: usize,
    out: *mut u8,
    out_length: usize,
) -> u32 {
    // SAFETY: as the function asks.
    let codestream = unsafe { slice::from_raw_parts(codestream, codestream_length) };
    // SAFETY: as the function asks.
    let out = unsafe { slice::from_raw_parts_mut(out, out_length) };
    crate::tile::decode(codestream, components, bytes_per_sample, out).map_or(1, |()| 0)
}

/// Starts to read the points of the file that the host has open; null for a damaged one.
///
/// # Safety
/// The range is memory of `reserve` that is not given back.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn open_points(
    file_length: f64,
    start: f64,
    description: *const u8,
    description_length: usize,
    record_bytes: usize,
) -> *mut core::ffi::c_void {
    // SAFETY: as the function asks.
    let description = unsafe { slice::from_raw_parts(description, description_length) };
    let file = HostFile {
        at: 0,
        length: file_length as u64,
    };
    Points::open(file, start as u64, description, record_bytes).map_or(core::ptr::null_mut(), |points| {
        Box::into_raw(Box::new(points)).cast()
    })
}

/// Reads the next points into `out`.
///
/// # Safety
/// `points` comes from `open_points`; the range is memory of `reserve` that is not given back.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_points(points: *mut core::ffi::c_void, out: *mut u8, out_length: usize) -> u32 {
    // SAFETY: as the function asks; the module has one thread, so nothing else uses the points.
    let points = unsafe { &mut *points.cast::<Points<HostFile>>() };
    // SAFETY: as the function asks.
    let out = unsafe { slice::from_raw_parts_mut(out, out_length) };
    points.read(out).map_or(1, |()| 0)
}

/// Goes to the point with the number `point`, counted from 0.
///
/// # Safety
/// `points` comes from `open_points`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn seek_points(points: *mut core::ffi::c_void, point: f64) -> u32 {
    // SAFETY: as the function asks; the module has one thread, so nothing else uses the points.
    let points = unsafe { &mut *points.cast::<Points<HostFile>>() };
    points.seek(point as u64).map_or(1, |()| 0)
}
