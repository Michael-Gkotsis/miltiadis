#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/tile-codec.json: known answers for the tiles of a grid file.

The payloads come from Python's zlib and the predictors are written again here, so nothing in this file
shares code with the Rust kernels or their TypeScript twins. Run it only to add a case; the bytes of a
payload depend on the zlib of the machine, the decoded tile does not.

Usage: python3 crates/kernels-check/gen/tile_codec.py > crates/kernels-check/vectors/tile-codec.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import struct
import zlib

COLS = 64


def deflate(data, level=9, strategy=zlib.Z_DEFAULT_STRATEGY):
    packer = zlib.compressobj(level, zlib.DEFLATED, -15, 9, strategy)
    return packer.compress(data) + packer.flush()


def filtered(cells, width, predictor):
    mask, sign = (1 << width) - 1, width - 1
    out = []
    for at, q in enumerate(cells):
        x, y = at % COLS, at // COLS
        left = cells[at - 1] if x else 0
        up = cells[at - COLS] if y else 0
        corner = cells[at - COLS - 1] if x and y else 0
        d = (q - left - up + corner) & mask
        out.append(((d << 1) & mask) ^ (mask if d >> sign else 0))
    raw = packed(out if predictor else cells, width)
    return raw[0::2] + raw[1::2] if predictor == 2 else raw


def packed(cells, width):
    return struct.pack("<%d%s" % (len(cells), "H" if width == 16 else "B"), *cells)


# A slope with small steps, a hole of no-data and one jump over the whole range.
heights = [(3000 + 7 * (i % COLS) - 5 * (i // COLS) + (i * i) % 11) & 0xFFFF for i in range(COLS * 40)]
for i in range(700, 740):
    heights[i] = 0xFFFF
heights[1500], heights[1501] = 0, 0xFFFE
classes = [(i % COLS // 9 * 3 + i // COLS // 7) & 0xFF for i in range(COLS * 40)]
# Byte values with Fibonacci counts make zlib use codes of 15 bits, above every look-up table.
steps, skewed = [1, 1], []
while len(steps) < 21:
    steps.append(steps[-1] + steps[-2])
for value, count in enumerate(steps):
    skewed += [value * 11 & 0xFF] * count
skewed = [skewed[i * 7919 % len(skewed)] for i in range(len(skewed) // COLS * COLS)]

cases = []


def case(name, cells, width, predictor, compressor, payload):
    tile = packed(cells, width)
    cases.append(
        {
            "name": name,
            "codec": predictor + 16 * compressor,
            "cellBytes": width // 8,
            "cols": COLS,
            "tileBytes": len(tile),
            "tileCrc": zlib.crc32(tile),
            "payloadHex": payload.hex(),
        }
    )


for p in (0, 1, 2):
    case("heights, predictor %d, level 9" % p, heights, 16, p, 1, deflate(filtered(heights, 16, p)))
for p in (0, 1):
    case("classes, predictor %d, level 9" % p, classes, 8, p, 1, deflate(filtered(classes, 8, p)))
for level in range(1, 9):
    case("heights, level %d" % level, heights, 16, 2, 1, deflate(filtered(heights, 16, 2), level))
case("stored blocks (level 0)", heights, 16, 1, 1, deflate(filtered(heights, 16, 1), 0))
case("fixed codes", classes, 8, 0, 1, deflate(packed(classes, 8), 9, zlib.Z_FIXED))
case("codes of 15 bits", skewed, 8, 0, 1, deflate(packed(skewed, 8), 9, zlib.Z_HUFFMAN_ONLY))
case("runs at distance 1", [7] * COLS * 40, 8, 0, 1, deflate(bytes([7]) * COLS * 40))
case("not compressed", heights[: COLS * 4], 16, 0, 0, packed(heights[: COLS * 4], 16))


def stream(*fields):
    """Bytes of a hand-made stream: (value, bits) from the lowest bit, or a code as a text of 0 and 1."""
    line = ""
    for field in fields:
        line += field if isinstance(field, str) else format(field[0], "0%db" % field[1])[::-1]
    line += "0" * (-len(line) % 8)
    return bytes(int(line[i : i + 8][::-1], 2) for i in range(0, len(line), 8)).hex()


def lengths(sent):
    """The start of a dynamic block with 257 + 1 codes, whose code length code has `sent` as lengths."""
    order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
    return [(1, 1), (2, 2), (0, 5), (0, 5), (15, 4)] + [(sent.get(symbol, 0), 3) for symbol in order]


# Streams that zlib refuses; each is checked here.
refused = {
    "empty": "",
    "block type 3": stream((1, 1), (3, 2)),
    "stored length that contradicts itself": "010500fbff48656c6c6f",
    "distance before the start": stream((1, 1), (1, 2), "0000001", "00000", "0000000"),
    "distance symbol 30": stream((1, 1), (1, 2), "00110000", "0000001", "11110", "0000000"),
    "length symbol 286": stream((1, 1), (1, 2), "00110000", "11000110", "00000", "0000000"),
    "287 literal codes": stream((1, 1), (2, 2), (30, 5), (0, 5), (0, 4), (0, 12)),
    "more code lengths than patterns": stream(*lengths({0: 1, 1: 1, 2: 1})),
    "a repeat with nothing before it": stream(*lengths({16: 1, 0: 1}), "1", (0, 2)),
    # 255 and then 2 times zero, one literal code of one bit: 256 has no code.
    "a block without an end code": stream(*lengths({18: 1, 1: 2, 0: 2}), "11", "0", (127, 7), "0", (108, 7), "10"),
}
bad = []
for name, text in refused.items():
    reader = zlib.decompressobj(-15)
    try:
        reader.decompress(bytes.fromhex(text))
        assert not reader.eof, name
    except zlib.error:
        pass
    bad.append({"name": name, "payloadHex": text})

print(json.dumps({"kind": "kat-tile-codec", "schemaVersion": 1, "cases": cases, "refused": bad}, indent=1))
