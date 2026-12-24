//! Tile codec, native build: the shared vectors of `vectors/tile-codec.json`, written by Python's zlib
//! (`gen/tile_codec.py`; M2 plan 4.12, 10.1). Vitest reads the same file for the module and the twins.

use kernels_check::json::{self, Value};
use tk_core::{crc32::crc32, inflate::inflate, predictor};

const VECTORS: &str = include_str!("../vectors/tile-codec.json");

fn from_hex(hex: &str) -> Vec<u8> {
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex"))
        .collect()
}

fn number(case: &Value, key: &str) -> usize {
    let value = case.get(key).and_then(Value::as_int).expect("a number");
    usize::try_from(value).expect("a size")
}

fn text<'a>(case: &'a Value, key: &str) -> &'a str {
    case.get(key).and_then(Value::as_str).expect("a text")
}

/// The tile of a case, or `None` when its payload is refused.
fn decode(codec: usize, cell_bytes: usize, cols: usize, size: usize, src: &[u8]) -> Option<Vec<u8>> {
    let mut bytes = vec![0u8; size];
    if codec >> 4 == 1 {
        inflate(src, &mut bytes).ok()?;
    } else {
        bytes.copy_from_slice(src);
    }
    let mut cells = vec![0u16; size / 2];
    match (codec & 15, cell_bytes) {
        (0, _) => return Some(bytes),
        (_, 1) => {
            predictor::ungradient_u8(&mut bytes, cols);
            return Some(bytes);
        }
        (1, _) => {
            for (cell, pair) in cells.iter_mut().zip(bytes.as_chunks::<2>().0) {
                *cell = u16::from_le_bytes(*pair);
            }
        }
        _ => predictor::join_planes(&bytes, &mut cells),
    }
    predictor::ungradient_u16(&mut cells, cols);
    Some(cells.iter().flat_map(|cell| cell.to_le_bytes()).collect())
}

/// Guard: `hot:formats`. Every payload gives the tile that Python packed, one byte less is refused, and
/// so is every stream that zlib refuses.
#[test]
fn tiles_packed_by_zlib_decode_to_their_bytes_and_damaged_ones_are_refused() {
    assert_eq!(crc32(b"123456789"), 0xCBF4_3926, "the check value of CRC-32");
    let doc = json::parse(VECTORS).expect("vectors/tile-codec.json parses");
    let cases = doc.get("cases").and_then(Value::as_array).expect("cases");
    assert!(cases.len() >= 15, "the vector file has its cases");
    for case in cases {
        let name = text(case, "name");
        let src = from_hex(text(case, "payloadHex"));
        let codec = number(case, "codec");
        let (cell_bytes, cols) = (number(case, "cellBytes"), number(case, "cols"));
        let size = number(case, "tileBytes");
        let tile = decode(codec, cell_bytes, cols, size, &src).expect(name);
        assert_eq!(crc32(&tile) as usize, number(case, "tileCrc"), "{name}");
        if codec >> 4 == 1 {
            let short = &src[..src.len() - 1];
            assert!(
                decode(codec, cell_bytes, cols, size, short).is_none(),
                "{name}: cut"
            );
        }
    }
    let refused = doc.get("refused").and_then(Value::as_array).expect("refused");
    for case in refused {
        let mut out = [0u8; 5];
        let src = from_hex(text(case, "payloadHex"));
        assert!(inflate(&src, &mut out).is_err(), "{}", text(case, "name"));
    }
}
