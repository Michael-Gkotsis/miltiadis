//! The one module that turns a host offset into a reference (M0 plan 2.3, 7.3; R4 WASM-11).
//!
//! Owns: the range, floor and alignment checks on every offset that comes from the host, and the
//! writes into a worker's context block (`lastError` and the counters).
//! Does not own: what an export does with the memory (`exports.rs`); the layout itself, which
//! `tk_core::layout_gen` holds (docs/formats/memory-layout-v2.md).
//! Runs in: the kernel module, one instance per worker on the shared memory.
//!
//! SAFETY: offsets are untrusted. A range is handed out only when it starts at or above
//! `HOST_FLOOR` (so it never touches the linker's data or any instance's default stack, and never
//! address 0), ends inside the memory, and is aligned for its element type. The memory never grows
//! (initial equals maximum, M2 plan 3.5), so a range checked here stays inside it.
//! THREAD: the shared memory is written by other workers. A worker passes only its own context
//! block, its scratch arena and the ranges that its job gave it as writable; the references made here
//! rely on that rule, which the loader keeps by giving each worker its own block.
#![allow(unsafe_code)] // SAFETY: the one module allowed to make references from offsets (see above).

use core::mem::offset_of;
use tk_core::layout_gen::{
    ClassifyParams, ClassifyResult, ExposureParams, ExposureView, LosOut, LosPair, LosParams, PAGE_BASE,
    PAGE_SHIFT, PAGE_SOURCE_RANK, PAGE_TABLE, POOL_BLOCK_BYTES, PyramidParams, PyramidResult, REGION_CONTROL,
    REGION_SIM, REGION_SIM_BYTES, STORED_PLANES, SampleOut, SampleParams, SlopeParams, SlopeResult,
    TILES_PER_PLANE, TileCodecParams, UpsampleParams, ViewshedParams, WASM_PAGE_BYTES, WorkerContext,
};
use tk_core::los::RANK_NOT_STATED;
use tk_core::tile_cursor::{Cells, GroundTile, ObjectLayer, ObjectTile, TILE_AREA, Tiles};

/// The lowest offset a host range may start at: the control header. Everything below is the linker's
/// static data and default stack; the loader checks `__heap_base` against it.
pub const HOST_FLOOR: u32 = REGION_CONTROL;

/// Bytes of a worker's context block.
pub const CTX_BYTES: u32 = size_of::<WorkerContext>() as u32;

/// Number of counter slots.
const COUNTER_SLOTS: u32 = 48;

/// Status codes of the exports (M0 plan 7.3; `abi.json` `status`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Status {
    /// The call did its work.
    Ok = 0,
    /// A range starts below `HOST_FLOOR`, leaves the memory, or two ranges of one call overlap.
    Range = 1,
    /// An offset is not aligned for its element type.
    Misaligned = 2,
    /// A count is above the export's limit (`abi.json`).
    CountAboveLimit = 3,
    /// The parameters contradict each other or ask for something that does not exist.
    BadParams = 4,
    /// The input is damaged: a stream that does not decode, or a CRC that differs.
    Corrupt = 5,
}

/// A checked worker context block: its offset is inside the memory and 4-byte aligned.
#[derive(Clone, Copy)]
pub struct Ctx(u32);

/// Current memory size in bytes. Native builds (Clippy only) have no linear memory: every range fails.
fn memory_bytes() -> u64 {
    #[cfg(target_arch = "wasm32")]
    let pages = core::arch::wasm32::memory_size::<0>() as u64;
    #[cfg(not(target_arch = "wasm32"))]
    let pages = 0u64;
    pages * u64::from(WASM_PAGE_BYTES)
}

/// Checks `offset .. offset + len` against the floor, the memory size and `align`.
fn check(offset: u32, len: u64, align: u32) -> Result<(), Status> {
    if offset < HOST_FLOOR || u64::from(offset) + len > memory_bytes() {
        return Err(Status::Range);
    }
    if !offset.is_multiple_of(align) {
        return Err(Status::Misaligned);
    }
    Ok(())
}

/// Checks that `len` bytes at `offset` can be read as words of 32 bits; no bytes lie anywhere.
pub fn words_range(offset: u32, len: u32) -> Result<(), Status> {
    range(offset, len, 4)
}

/// The same for elements of `align` bytes.
pub fn range(offset: u32, len: u32, align: u32) -> Result<(), Status> {
    if len == 0 {
        return Ok(());
    }
    check(offset, len.into(), align)
}

/// Whether two byte ranges share a byte.
pub fn overlap(a: u32, a_len: u64, b: u32, b_len: u64) -> bool {
    u64::from(a) < u64::from(b) + b_len && u64::from(b) < u64::from(a) + a_len
}

/// Checks a context block offset.
pub fn ctx(offset: u32) -> Result<Ctx, Status> {
    check(offset, u64::from(CTX_BYTES), 4).map(|()| Ctx(offset))
}

impl Ctx {
    /// Byte offset of the block.
    pub fn offset(self) -> u32 {
        self.0
    }

    /// Reads the `u32` at `field` inside the block.
    fn read(self, field: u32) -> u32 {
        let ptr = core::ptr::with_exposed_provenance::<u32>((self.0 + field) as usize);
        // SAFETY: `ctx()` checked that the whole block lies inside the memory and is 4-byte aligned,
        // and `field` is a constant below CTX_BYTES and a multiple of 4. Volatile, because other
        // threads own the memory around this block and the compiler must not cache the value.
        unsafe { ptr.read_volatile() }
    }

    /// Writes the `u32` at `field` inside the block.
    fn write(self, field: u32, value: u32) {
        let ptr = core::ptr::with_exposed_provenance_mut::<u32>((self.0 + field) as usize);
        // SAFETY: as in `read`; the block belongs to the calling worker (THREAD rule in the header),
        // and no reference into it is alive while this write happens.
        unsafe { ptr.write_volatile(value) }
    }

    /// The worker's index, written by the loader at attach.
    pub fn worker_index(self) -> u32 {
        self.read(offset_of!(WorkerContext, worker_index) as u32)
    }

    /// Records `status` in `lastError` and returns it as the export's result.
    pub fn finish(self, status: Status) -> u32 {
        self.write(offset_of!(WorkerContext, last_error) as u32, status as u32);
        status as u32
    }

    /// Adds `n` to counter `slot`.
    pub fn add_counter(self, slot: u32, n: u32) {
        debug_assert!(slot < COUNTER_SLOTS, "counter slot");
        let field = offset_of!(WorkerContext, counters) as u32 + 4 * (slot % COUNTER_SLOTS);
        // DETERMINISM: counters wrap modulo 2^32, as the `Uint32Array` of the TypeScript reference does.
        self.write(field, self.read(field).wrapping_add(n));
    }
}

/// Borrows `len` bytes at `offset`, read-only.
///
/// # Safety
/// No other thread may write the range while the reference lives (THREAD rule in the module header).
pub unsafe fn bytes<'a>(offset: u32, len: u32) -> Result<&'a [u8], Status> {
    check(offset, u64::from(len), 1)?;
    let ptr = core::ptr::with_exposed_provenance::<u8>(offset as usize);
    // SAFETY: the range is inside the memory and above the floor (checked), so it is valid, non-null
    // memory that no Rust object of this instance occupies; the caller keeps other writers away.
    Ok(unsafe { core::slice::from_raw_parts(ptr, len as usize) })
}

/// Borrows `n_words` little-endian `u16` words at `offset`, read-only.
///
/// # Safety
/// As for [`bytes`].
pub unsafe fn words_u16<'a>(offset: u32, n_words: u32) -> Result<&'a [u16], Status> {
    check(offset, 2 * u64::from(n_words), 2)?;
    let ptr = core::ptr::with_exposed_provenance::<u16>(offset as usize);
    // SAFETY: as in `bytes`, and the offset is 2-byte aligned (checked). WebAssembly is little-endian,
    // as the host is (asserted at start, SIM-DET-08), so the words read as the `Uint16Array` wrote them.
    Ok(unsafe { core::slice::from_raw_parts(ptr, n_words as usize) })
}

/// Borrows `len` bytes at `offset`, writable.
///
/// # Safety
/// The range belongs to the calling worker, and no other reference to it is alive (THREAD rule).
pub unsafe fn bytes_mut<'a>(offset: u32, len: u32) -> Result<&'a mut [u8], Status> {
    check(offset, u64::from(len), 1)?;
    let ptr = core::ptr::with_exposed_provenance_mut::<u8>(offset as usize);
    // SAFETY: as in `bytes`, and the caller guarantees the reference is unique.
    Ok(unsafe { core::slice::from_raw_parts_mut(ptr, len as usize) })
}

/// Borrows `n_words` little-endian `u16` words at `offset`, writable.
///
/// # Safety
/// As for [`bytes_mut`].
pub unsafe fn words_u16_mut<'a>(offset: u32, n_words: u32) -> Result<&'a mut [u16], Status> {
    check(offset, 2 * u64::from(n_words), 2)?;
    let ptr = core::ptr::with_exposed_provenance_mut::<u16>(offset as usize);
    // SAFETY: as in `words_u16`, and the caller guarantees the reference is unique.
    Ok(unsafe { core::slice::from_raw_parts_mut(ptr, n_words as usize) })
}

/// Borrows `n_words` words of 32 bits at `offset`, read-only.
///
/// # Safety
/// As for [`bytes`].
pub unsafe fn words_i32<'a>(offset: u32, n_words: u32) -> Result<&'a [i32], Status> {
    check(offset, 4 * u64::from(n_words), 4)?;
    let ptr = core::ptr::with_exposed_provenance::<i32>(offset as usize);
    // SAFETY: as in `words_u16`, with 4-byte alignment.
    Ok(unsafe { core::slice::from_raw_parts(ptr, n_words as usize) })
}

/// Borrows `n_words` words of 32 bits at `offset`, read-only.
///
/// # Safety
/// As for [`bytes`].
pub unsafe fn words_u32<'a>(offset: u32, n_words: u32) -> Result<&'a [u32], Status> {
    check(offset, 4 * u64::from(n_words), 4)?;
    let ptr = core::ptr::with_exposed_provenance::<u32>(offset as usize);
    // SAFETY: as in `words_u16`, with 4-byte alignment.
    Ok(unsafe { core::slice::from_raw_parts(ptr, n_words as usize) })
}

/// Borrows `n_words` words of 32 bits at `offset`, writable.
///
/// # Safety
/// As for [`bytes_mut`].
pub unsafe fn words_u32_mut<'a>(offset: u32, n_words: u32) -> Result<&'a mut [u32], Status> {
    check(offset, 4 * u64::from(n_words), 4)?;
    let ptr = core::ptr::with_exposed_provenance_mut::<u32>(offset as usize);
    // SAFETY: as in `words_u16_mut`, with 4-byte alignment.
    Ok(unsafe { core::slice::from_raw_parts_mut(ptr, n_words as usize) })
}

/// Borrows `n_words` words of 32 bits at `offset`, writable.
///
/// # Safety
/// As for [`bytes_mut`].
pub unsafe fn words_i32_mut<'a>(offset: u32, n_words: u32) -> Result<&'a mut [i32], Status> {
    check(offset, 4 * u64::from(n_words), 4)?;
    let ptr = core::ptr::with_exposed_provenance_mut::<i32>(offset as usize);
    // SAFETY: as in `words_u16_mut`, with 4-byte alignment.
    Ok(unsafe { core::slice::from_raw_parts_mut(ptr, n_words as usize) })
}

/// Words that several workers write at once, each word by one of them; so no reference to them exists.
#[derive(Clone, Copy)]
pub struct SharedWords {
    offset: u32,
    count: u32,
}

impl SharedWords {
    /// `count` words at `offset`.
    ///
    /// # Safety
    /// No reference to the range is alive while the value is in use.
    pub unsafe fn new(offset: u32, count: u32) -> Result<Self, Status> {
        check(offset, 4 * u64::from(count), 4)?;
        Ok(Self { offset, count })
    }

    /// Writes word `index`; one beyond the range is left out.
    #[inline(always)]
    pub fn put(self, index: usize, word: u32) {
        if index < self.count as usize {
            let ptr = core::ptr::with_exposed_provenance_mut::<u32>(self.offset as usize + 4 * index);
            // SAFETY: the whole range is inside the memory and aligned (`new`), and `index` is in it.
            unsafe { ptr.write(word) };
        }
    }
}

/// Parameter records that a kernel call takes by offset.
///
/// # Safety
/// Only for `repr(C)` records whose fields are all integers: every bit pattern is a value, and nothing
/// between the fields is padding.
pub unsafe trait Params: Sized {}
// SAFETY: the generated record has ten `u32` fields and `repr(C)`.
unsafe impl Params for TileCodecParams {}
// SAFETY: seventeen `u32` and `i32` fields and `repr(C)`.
unsafe impl Params for PyramidParams {}
// SAFETY: five `u32` and `i32` fields and `repr(C)`.
unsafe impl Params for PyramidResult {}
// SAFETY: twenty-two `u32` and `i32` fields and `repr(C)`.
unsafe impl Params for UpsampleParams {}
// SAFETY: twelve `u32` fields and `repr(C)`.
unsafe impl Params for LosParams {}
// SAFETY: thirty-two `u32` and `i32` words and `repr(C)`.
unsafe impl Params for ViewshedParams {}
// SAFETY: six `u32` words and `repr(C)`.
unsafe impl Params for ClassifyParams {}
// SAFETY: five `u32` words and `repr(C)`.
unsafe impl Params for ClassifyResult {}
// SAFETY: five `u32` and `i32` fields and `repr(C)`.
unsafe impl Params for ExposureView {}
// SAFETY: nine `u32` fields and `repr(C)`.
unsafe impl Params for ExposureParams {}
// SAFETY: eight `u32` fields and `repr(C)`.
unsafe impl Params for SlopeParams {}
// SAFETY: three `u32` fields and `repr(C)`.
unsafe impl Params for SlopeResult {}
// SAFETY: nine `u32` fields and `repr(C)`.
unsafe impl Params for SampleParams {}
// SAFETY: two `i32`, two `u8` and a `u16`, 12 bytes in this order, and `repr(C)`.
unsafe impl Params for SampleOut {}
// SAFETY: eight `i32` fields and `repr(C)`.
unsafe impl Params for LosPair {}
// SAFETY: two `i32`, two `u16`, two `u8` and a `u16`, 16 bytes in this order, and `repr(C)`.
unsafe impl Params for LosOut {}
// SAFETY: an array of integers.
unsafe impl Params for [u32; 16] {}
// SAFETY: an array of integers.
unsafe impl Params for [i32; 2] {}

/// Copies the parameters at `offset`, so a later change of the memory cannot change a checked value.
pub fn params<T: Params>(offset: u32) -> Result<T, Status> {
    check(offset, size_of::<T>() as u64, 4)?;
    let ptr = core::ptr::with_exposed_provenance::<T>(offset as usize);
    // SAFETY: the range is inside the memory and aligned (checked), and `T` accepts every bit pattern.
    Ok(unsafe { ptr.read_volatile() })
}

/// Writes a result record to `offset`.
///
/// # Safety
/// The range belongs to the calling worker, and no reference to it is alive (THREAD rule).
pub unsafe fn write_record<T: Params>(offset: u32, value: T) -> Result<(), Status> {
    check(offset, size_of::<T>() as u64, 4)?;
    let ptr = core::ptr::with_exposed_provenance_mut::<T>(offset as usize);
    // SAFETY: the range is inside the memory and aligned (checked), and the caller owns it.
    unsafe { ptr.write_volatile(value) };
    Ok(())
}

/// Borrows the eight-word SHA-256 state at `offset`, writable.
///
/// # Safety
/// The range belongs to the calling worker, and no other reference to it is alive (THREAD rule).
pub unsafe fn state_mut<'a>(offset: u32) -> Result<&'a mut [u32; 8], Status> {
    check(offset, 32, 4)?;
    let ptr = core::ptr::with_exposed_provenance_mut::<[u32; 8]>(offset as usize);
    // SAFETY: as in `bytes`, the offset is 4-byte aligned (checked), and the caller guarantees the
    // reference is unique.
    Ok(unsafe { &mut *ptr })
}

/// The first byte of the tile pool, which follows the regions of fixed size.
const POOL: u32 = REGION_SIM + REGION_SIM_BYTES;
/// Pages that have the columns of a stored tile.
pub const STORED_PAGES: u32 = STORED_PLANES * TILES_PER_PLANE;
/// The page of a layer that a call does not have.
pub const NO_PAGE: u32 = u32::MAX;

/// The tiles that a call reads, through the page table (M2 plan 3.5).
///
/// THREAD: the caller holds a pin on each of them, so neither its word nor its columns nor its cells
/// change during the call. A page that is not pinned gives no tile.
#[derive(Clone, Copy)]
pub struct PinnedTiles {
    ground_page: u32,
    /// By `ObjectLayer`.
    object_pages: [u32; 2],
    /// Where the call writes: a tile there is refused, so that no reference to it exists.
    out: [(u32, u32); 4],
}

impl PinnedTiles {
    /// The tiles from these pages on, `count` of each layer; `out` holds offsets and lengths, 0 for none.
    pub fn new(
        ground_page: u32,
        object_pages: [u32; 2],
        count: u32,
        out: [(u32, u32); 4],
    ) -> Result<Self, Status> {
        let is_stored = |page: u32| u64::from(page) + u64::from(count) <= STORED_PAGES.into();
        let fits = |&page: &u32| page == NO_PAGE || is_stored(page);
        if !is_stored(ground_page) || !object_pages.iter().all(fits) {
            return Err(Status::BadParams);
        }
        Ok(Self {
            ground_page,
            object_pages,
            out,
        })
    }

    /// The offset of the cells of `page` in the pool, or the value of a tile of one value.
    fn find(&self, page: u32, bytes: u32) -> Option<Result<u32, u32>> {
        let word = read_u32(PAGE_TABLE + 4 * page);
        let payload = word & 0x1FFF_FFFF;
        match word >> 29 {
            0b010 => Some(Err(payload)),
            0b100 => {
                let offset = u64::from(POOL) + u64::from(payload) * u64::from(POOL_BLOCK_BYTES / 2);
                let offset = u32::try_from(offset).ok()?;
                let is_written =
                    |&(at, len): &(u32, u32)| len > 0 && overlap(offset, bytes.into(), at, len.into());
                (!self.out.iter().any(is_written)).then_some(Ok(offset))
            }
            _ => None,
        }
    }
}

/// The byte at `offset`, which lies in the tables.
fn read_u8(offset: u32) -> u8 {
    let ptr = core::ptr::with_exposed_provenance::<u8>(offset as usize);
    // SAFETY: callers pass a column of the tables and a page below its end, inside every memory.
    unsafe { ptr.read_volatile() }
}

/// The word at `offset`, which lies in the tables and is a multiple of 4.
fn read_u32(offset: u32) -> u32 {
    let ptr = core::ptr::with_exposed_provenance::<u32>(offset as usize);
    // SAFETY: as in `read_u8`. THREAD: other workers change other words of the table; a pinned one stays.
    unsafe { ptr.read_volatile() }
}

fn rank_of(page: u32) -> u8 {
    read_u8(PAGE_SOURCE_RANK + page).min(RANK_NOT_STATED)
}

impl<'a> Tiles<'a> for PinnedTiles {
    fn ground(&self, index: u32) -> Option<GroundTile<'a>> {
        let page = self.ground_page + index;
        let cells = match self.find(page, 2 * TILE_AREA as u32)? {
            // SAFETY: the pin keeps writers away, and the call's own output lies elsewhere (`find`).
            Ok(offset) => Cells::Each(
                unsafe { words_u16(offset, TILE_AREA as u32) }
                    .ok()?
                    .try_into()
                    .ok()?,
            ),
            Err(value) => Cells::All(value as u16),
        };
        Some(GroundTile {
            cells,
            base: read_u32(PAGE_BASE + 4 * page) as i32,
            shift: read_u8(PAGE_SHIFT + page).into(),
            rank: rank_of(page),
        })
    }

    fn objects(&self, layer: ObjectLayer, index: u32) -> Option<ObjectTile<'a>> {
        let page = self.object_pages[layer as usize] + index;
        let cells = match self.find(page, TILE_AREA as u32)? {
            // SAFETY: as in `ground`.
            Ok(offset) => Cells::Each(unsafe { bytes(offset, TILE_AREA as u32) }.ok()?.try_into().ok()?),
            Err(value) => Cells::All(value as u8),
        };
        Some(ObjectTile {
            cells,
            rank: rank_of(page),
        })
    }

    fn has(&self, layer: ObjectLayer) -> bool {
        self.object_pages[layer as usize] != NO_PAGE
    }
}
