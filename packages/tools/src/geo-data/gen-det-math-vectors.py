#!/usr/bin/env python3
"""Writes the vector files of `@miltiadis/domain/det-math`: inputs and correctly rounded outputs.

Usage: python3 packages/tools/src/geo-data/gen-det-math-vectors.py packages/domain/fixtures/det-math

The procedure, the format and the choice of rows are in gen-det-math-vectors.md beside this file. The
same versions of Python and mpmath give the same bytes. No check runs this script.
"""
import math
import random
import struct
import sys
from fractions import Fraction
from pathlib import Path

import mpmath
from mpmath import mp

ROWS = 2048
SEED = 20261223

# Arguments with a large error, found by the search that the procedure describes: the bits of each input
# (for atan2 of y, then x), so that a later change of an algorithm meets them again.
# The first line of log holds arguments near 1 where its two formulas round differently.
HARD = {
    'sin': '''
        bfeb3941053eb8c0 bfea23ef9a5ed9e8 400fae1468675a50 3fe9e8e035eb30ce c015de9546593372 4015dd51a9c60c52
        400fea694a8a9a70 bfeae896504e17b0 c00fb3bfdc96d3a0 400f94cf927482a8 bfeaab834899da10 c12376246f53b262
        3fe9f6da7e352b90 c00fdf7dfa6e4ffd 3feaa7225eeff838 411fa0635fcf7e74 3fe92b7514580240 3fe99074789d19ac
        bfe9e80e3a749e60 3fe92a0d714366c0 3fe9b9f5e9d01dc0 4002d69ebbb0a754 bfeb506b96f7b988 3fe99af0694d5c30
    ''',
    'cos': '''
        c0612e50b34354bf 412d9e49ea4718f4 c05a1d3f43c37e99 40fdc19f965964b0 c03b81bbed67f5aa c0f36b6bc8b2cd08
        c0c474ad9f9afba1 4121d0c087e4262e c125f0b1f976f85b c121a719f9c09488 c12dbee834642c08 c110774ae1bc58f2
        411bf1e8cd98c548 c11dd5c354fa9c67 41153d1a8591815c c12a79d844e3dc6b bfe83965b4383c80 400333f2869a382e
        c0034b369cd67e0c 3fe8970ba2339e80 bfe90e26f3933f28 bfe8abe96d0552ac 3fe8728c8ac59260 3fe9061dfcbf03e8
    ''',
    'tan': '''
        c0fce668ba8938c0 40c76e896499490a 40f60267889bceb0 4016816a0afa56b4 4112f8dd176847c0 4107f3177a9b7e30
        3fedf9d1dde03ea8 c0d4ac2dd433c4bf c12b8c6a17baf8b4 c09e26579eb63fc4 4124bad7aac55ad2 41264b36988eb95a
        c126a37f355c4009 410691369434cb18 40a276383682956a 4122d4952ebb13f2 3fe440ff39aa954c 3fedd4147a282c50
        bfedd2878d28d19d bfe5821637e250c7 3fed8775670e109c bfed89a87a8d6604 bfe49b04c5a8d12d bfe444d72614079a
    ''',
    'atan': '''
        3fe6727f350553c1 3fe80ded3dd08071 bfe7a246cef259f1 3fe5e0fad6829396 bfe5c35b26e4473a 3fe57e79861e9e7a
        bfe79b271e063337 3fe6684d41d171b7 3fe6f85c11f9f5dd 3fe6bc40d0b139db 3fe6248078b57fd1 3fe6615875cb924d
        3fe636ac3e8e5701 3fe68d407dfde685 3fe6006a191e42a3 3fe60764ab227b8f 3fe6b40684bfc205 3fe624fbb71904b9
    ''',
    'atan2': '''
        bfdb81af9e1d3838 bfc6301321389918 bfef1566332243d2 bfd8fa849a3d35d0 bfd848290ef11d60 bfc395f69db85a90
        3fe691de8fd29c0a bfd23a443afa5ce4 bfe5f52e87e1dd4e bfd1b0cdb162bae8 3c8a39e7c4e29ea3 bc71f6a88d2f6fdc
        bfef04ae01a3de7e bfcfe11a6c403788 3fe456146257ca04 bfc58b4c6e45ec30 3fe38789b262fa6e bfcf86341d49ead0
        bfef7030c689bb00 bfd1016e80ebeeb4 bfe8c56fa311a3a4 bfcb6608b7576730 3fde178df3e8802c bfc87d53a759c120
        bfe69ec2ca05a558 bfd067b2a99ef5f4 3fe4b05c9df16f8c bfc53bcb5576af38 3fe3971ca6255faa bfcf681f8dc2c430
        bfb5ebe5e009dbb0 bf9f87f49dbbe080 3ffdf03125a4fadb bfe88510093935d2 3ff6404789775419 bfe1f48e89a34a12
        4003883a1cfb6a98 bfef703f583305cd 3ff9007f1ea17faa bfe4009f515c3c78 3fff82721a3e41fb bfe99628ac4f83fd
        40020be27778c569 bfed36befd2d98d2 3ff414510847fbcd bfe02df7dab52467 3fff9d2ed868437e bfe99c5216d5587e
        3fd00f95ebd0fafe 3fef7c4cafaf1210 3fd0081212a86cd9 3fef8187ae1d4896 3fd03afe8b3898ec 3fefff412f5e31df
        3fd00fac37d0bd44 3fef7bef913f1d8d 3fd002352b0c3f0d 3fef6f42da92dc0a 3fd041d531f11fe4 3feff96ba0c6d406
    ''',
    'exp': '''
        4072e8fea11ea704 40036b24d35ad110 4054060007536e10 c039f79538ad1be0 c060eff0f03203e4 400368dd65f9deea
        4082f17650c16612 4073f31e1c013392 40036cc17e52a17a 40036b28403bd1a4 c072bc7b74aa016f c035223efb56d9a4
        c07c7b90613e05a6 c0550dc2f635f740 c0542d4cc057ddf0 c08140a81b8b1e2e 3fd62e6df617d354 3fd6378184d02b60
        3fd68f96cdf10198 bff0a1f92468fb16 3fd64729259ea694 3fd6e71f3d05e934 3fd630c491306e48 3fd64683572d37d4
    ''',
    'expm1': '''
        3fd73cc4d1147628 3fd70c72036d8b68 3fd630f69b314860 3fd640172f4be88f 3fd753bf50187700 3fd6cbe5bbdcfe80
        3fd79e2ed6749dd0 3fd6a346749ef880 3fd6b95d006d57f0 3fd73915612f349c 3fd7875aa1674e84 3fd643574000303c
        3fd6f1a60cbe95d8 3fd6ee3ae2063884 3fd6c9ccbf67930c 3fd71963b500beb0 3fd68d2082d3b584
    ''',
    'log': '''
        3feffffe45855ef5 3feffffe13ee3e2a 3ff00000d41493e4 3ff00000abaed0d8 3ff00000ffe854ce
        3ff474b07dc7ce17 3ff45d1917d78d75 3ff45a258df96ad9 3ff4884d97ff2e43 3ff4833982cd990b 3ff46993a4b6dcdd
        3ff461cc55199983 3ff47f78894b01d3 3ff475b23cd2eddd 3ff46637b28b7db5 3ff47824391c5265 3ff457d859027ef9
        3ff46b4a5f1e4055 3ff48a7028eba759 3ff45d04aca5cdc5 3ff4794ec4e48ca9 3ff47e6df2d8ae25 3ff481353874af85
        3ff4572ef7add7c1 3ff461d13bbcb855 3ff47b1f89a94dd9 3ff48a7595187f37 3ff480f37cd4c215 3ff47fa092359d01
    ''',
    'log1p': '''
        bfd30c5a158a29ca bfd3085143315d0a bfd2d29554fc336a bfd2e3243add7eb2 3fd994c03c535592 3fda0bdf255ea65a
        3fda03a8ecff59a2 bfd3407f49e9e00a 3fd97e70326f476a 3fd9ff7ffdab9eca 3fd9c7da102eac9a bfd2cb3e3be99732
        bfd3033dc0255594 bfd2f50f236cd05e bfd31f3f23cd3272 bfd345a50d70c042 bfd30c8171e39b72 3fd9ef3e8030fd4a
        bfd3493ccf44d3c2 3fd97b19e57f147a bfd30f058571eb81 3fd9ad25fa454086
    ''',
    'sinh': '''
        3ff1a5f1b06f1a00 3ff1b5649ac6f6a4 bff1bc16ab26618b 3ff201c0fcff6000 bff1d9479a9eb242 3ff1afd8717e1ae8
        bff1a25c0ff1e1d3 bff1ec6e5d0189a8 bff1d3c39a8f603c bff1faedec6156bb 3ff21dcfeefa9480 3ff1b3d661763ef7
        3ff199ff5a808306 3ff1b56d45432acd 3ff1add4d4ecf66c 3ff1d1c31d00a27a 3ff1fb9b460316a2 3ff1b357693620e5
        3ff19e8c34426790 bfe6338b2a7c4010 3fe72674acbc97a0 bfdc95f2caa400a0 3fe6d9513a605518 3fde5ef72bee3930
        3fe66c926a5b1078
    ''',
    'cosh': '''
        c003b508e6705558 40036c709049dee2 c00378711ca7bdb2 40036a8ca41c6186 c00369757393685e c0036cf77aa11096
        40037ad75bc01c84 c0038d11cce59b3a c003d3cdccc5c00e 40259431188c56c8
    ''',
    'asinh': '''
        3ff27f527eb4d614 bff2646f4ea6bb75 bff2a1504d725bdd 3ff29cb8596a3950 bff1eba39ad6e42a bff22fe4f539c5d2
        bff29aa08d471f28 bff2321a1a3033ea 3ff2a27792322d98 3ff231cc90270864 3ff252d0d8ae126a 3ff2585b141a80cc
        3ff1f9020a912a24 3ff22dc010a405ab 3fdd8b95f51125e0 3fdeb031a04a9650 bfe092c72f6f60f8 3fe09c000e5f487c
        3fe09fefd77750ba bfe085b347a45584
    ''',
    'atanh': '''
        bfc5c127403de268 3fc5cbb01b1057e0 bfc5ac3af286bf90 bfc53ec87e1ea4e0 3fc5c0c59450a290 bfc5430e6701eba8
        bfc5aa480ce0e380 3fc59404245fe3c8 bfc5cfffaff8f598 bfc594ed367f5f38 3fc5a3ff48d04828 bfc5a2c98887a920
        bfbf72edaa736c10 3fbfa4fc3c578750 3fc5bd26a55580e8 3fc538b22c89a848 3fc5907125ce846d 3fc565e32578f1dd
        3fc5700acbd06fb3 3fc5b96e50b7d8d7 3fc5ea9961d9e1f5 3fc5f37d56ba40ab 3fc58e05dfa9f81d 3fc5eccc7e2214e3
        bfcca683c31eb2e6 bfdc264e41ab03bb bfcde0e758e569d0 3fcd0938845a71b8 bfcc55824cae17f8 3fd8fdad6f90f73d
    ''',
}


def of_bits(text):
    return struct.unpack('>d', bytes.fromhex(text))[0]


def of_words(high, low):
    return struct.unpack('>d', struct.pack('>II', high, low))[0]


def rounded(value):
    """The double nearest to an mpf, ties to even, subnormal numbers included."""
    sign, mantissa, exponent, _ = value._mpf_
    exact = Fraction(int(mantissa)) * Fraction(2) ** exponent
    return math.copysign(float(exact), -1.0 if sign else 1.0)


def correct(function, arguments):
    """The correctly rounded result; 400 and 800 bits must agree, which rules out an unlucky tie."""
    if function == 'atan2':
        y, x = arguments
        if y == 0:
            # Python's own atan2 answers a zero exactly as ECMA-262 does.
            return math.atan2(y, x)
    elif arguments[0] == 0 and function not in ('cos', 'cosh', 'exp', 'log'):
        return arguments[0]
    results = []
    for bits in (400, 800):
        mp.prec = bits
        results.append(rounded(getattr(mpmath, function)(*(mp.mpf(a) for a in arguments))))
    assert results[0] == results[1], (function, arguments)
    return results[0]


def around(x):
    """x with its neighbours on both sides."""
    return [math.nextafter(x, -math.inf), x, math.nextafter(x, math.inf)]


def around_words(rng, highs):
    """Both sides of each threshold on the high word, and the last value that shares the word."""
    rows = []
    for high in highs:
        rows += [of_words(high - 1, 0xFFFFFFFF), of_words(high, 0), of_words(high, rng.getrandbits(32)),
                 of_words(high, 0xFFFFFFFF), of_words(high + 1, 0)]
    return rows


SUBNORMAL = [0.0, 5e-324, of_words(0x00012345, 0x6789ABCD), of_words(0x000FFFFF, 0xFFFFFFFF)]
SMALL = SUBNORMAL + [of_words(0x00100000, 0), 2.0**-500, 2.0**-60, 2.0**-54, 2.0**-29 + 2.0**-53]
HALVES = [n / 2 for n in range(1, 41)]


def near_multiples(step, count):
    """The doubles nearest to n * step, n from 1 to count, with n and the relative distance."""
    mp.prec = 200
    found = []
    for n in range(1, count + 1):
        x = float(n * step)
        found.append((abs(mp.mpf(x) / (n * step) - 1), n, x))
    return found


def angles(rng):
    mp.prec = 200
    quarter = near_multiples(mp.pi / 2, 636619)  # every multiple of pi/2 up to 10^6
    nearest = [x for _, _, x in sorted(quarter)[:60]]
    first = [x for _, _, x in quarter[:12]] + [quarter[-1][2]]
    eighths = [float((2 * n + 1) * mp.pi / 4) for n in [*range(12), 1000, 636618]]
    words = [0x3E400000, 0x3E46A09E, 0x3E500000, 0x3FE59428, 0x3FE921FB, 0x400921FB, 0x4012D97C]
    edges = [v for x in first + eighths for v in around(x)] + nearest + around_words(rng, words)
    # Between two and three steps of the reduction: 2^-14 to 2^-52 away from a multiple.
    steps = [rng.choice(quarter)[2] * (1 + rng.choice([-1, 1]) * 2.0 ** rng.uniform(-52, -14)) for _ in range(200)]
    return edges + [x for x in steps if x <= 1e6] + HALVES + [999999.5, math.nextafter(1e6, 0), 1e6]


def exponents(rng, words):
    mp.prec = 200
    halves = [n for n in range(1, 2020, 2) if n < 20 or n % 97 == 0 or 107 < n < 119 or n > 2015]
    edges = [v for n in halves for v in around(float(n * mp.ln(2) / 2))]
    return [x for x in edges + around_words(rng, words) + HALVES if x <= 700] + around(700.0)[:2]


def ratio_rows(rng):
    """Rows of atan2: every pair of special values, both sides of each range, and quotients of 2^k."""
    special = SUBNORMAL + [of_words(0x00100000, 0), 2.0**-900, 1.0, 1.5, 2.0**900, sys.float_info.max]
    signed = [s * v for v in special for s in (1.0, -1.0)]
    rows = [(y, x) for y in signed for x in signed]
    starts = around_words(rng, [0x3E400000, 0x3FD00000, 0x3FDC0000, 0x3FE00000, 0x3FE60000, 0x3FF30000, 0x40038000])
    pairs = []
    for ratio in starts:
        pairs.append((ratio, 1.0))
        x = rng.uniform(1, 4)
        pairs.append((ratio * x, x))
    for k in [-1000, -61, -60, -59, -28, -27, -26, -1, 0, 1, 26, 27, 28, 52, 53, 54, 59, 60, 61, 62, 1000]:
        x = rng.uniform(1, 2)
        pairs += [(2.0**k, 1.0), (rng.uniform(1, 2) * 2.0**k, x)]
    for scale in [-1074, -1060, -1022, -1000, -850, -801, -800, -799, 700, 1000]:
        for ratio in [0.26, 0.9, 1.3, 30.0]:
            x = math.ldexp(rng.uniform(1, 2), scale)
            pairs.append((x * ratio, x))
    for y, x in pairs:
        rows += [(y, x), (-y, x), (y, -x), (-y, -x)]
    return rows


def spread(rng, low, high):
    """A random magnitude between two powers of two, each binary exponent as likely."""
    return 2.0 ** rng.uniform(low, high)


def rows_of(function, rng):
    """The edges of one function and a source of random arguments that fills the file."""
    if function in ('sin', 'cos', 'tan'):
        edges = SMALL + angles(rng)
        return edges, lambda i: [rng.uniform(0, 1e6), rng.uniform(0, 7), spread(rng, -30, 19.9)][i % 3], True
    if function == 'atan':
        words = [0x3E400000, 0x3FDC0000, 0x3FE60000, 0x3FF30000, 0x40038000, 0x44100000]
        edges = SMALL + around_words(rng, words) + HALVES + [1e300, sys.float_info.max]
        return edges, lambda i: [rng.uniform(0, 3), spread(rng, -30, 70), rng.uniform(0, 20)][i % 3], True
    if function in ('exp', 'expm1'):
        words = [0x3C900000, 0x3E300000, 0x3FD62E42, 0x3FD62E43, 0x3FF0A2B2, 0x4043687A]
        edges = SMALL + exponents(rng, words)
        return edges, lambda i: [rng.uniform(0, 700), rng.uniform(0, 3), spread(rng, -30, 9.4), rng.uniform(0, 45)][i % 4], True
    if function == 'log':
        # Fractions at each threshold: near 1, near sqrt(2), and the two bounds of the split square.
        words = [e << 20 | f for e in (0x001, 0x3FE, 0x3FF, 0x400, 0x7FE)
                 for f in (0x00001, 0x00002, 0x6147A, 0x6147B, 0x6A09C, 0x6A09E, 0x6B851, 0x6B852, 0xFFFFD, 0xFFFFE)]
        edges = SMALL[1:] + around_words(rng, words) + HALVES + around(1.0) + [2.0**k for k in range(-1074, 1024, 23)]
        edges += [1 + s * 2.0**-k for k in range(2, 53) for s in (1, -1)] + [sys.float_info.max]
        return edges, lambda i: [spread(rng, -1074, 1023.9), rng.uniform(0.5, 2.5), rng.uniform(0, 100)][i % 3], False
    if function == 'log1p':
        words = [0x3C900000, 0x3E200000, 0x3FD2BEC4, 0x3FDA827A, 0x3FF00000, 0x43300000, 0x43400000]
        edges = SMALL + around_words(rng, words) + HALVES + around(1.0) + [2.0**k for k in range(-60, 70)]
        edges += [v - 1 for v in around_words(rng, [e << 20 | 0x6A09E for e in (0x400, 0x401, 0x410)])]
        edges += [2.0**k - 1 for k in range(2, 53)] + [1.5 * 2.0**k - 1 for k in range(1, 53)] + [sys.float_info.max]
        # A negative argument is taken only above -1.
        return edges, lambda i: [spread(rng, -60, 60), rng.uniform(0, 1), rng.uniform(0, 3), 1 - spread(rng, -53, -1)][i % 4], True
    if function in ('sinh', 'cosh', 'asinh'):
        words = [0x3C800000, 0x3E300000, 0x3FD62E43, 0x3FDA827A, 0x3FF00000, 0x3FF0A2B2, 0x40000000, 0x40360000]
        edges = SMALL + exponents(rng, words)
        return edges, lambda i: [rng.uniform(0, 700), rng.uniform(0, 3), spread(rng, -30, 9.4), rng.uniform(0, 25)][i % 4], True
    words = [0x3E300000, 0x3FC5F619, 0x3FE00000]
    edges = SMALL + around_words(rng, words) + [0.5, 0.25, 0.75] + [1 - 2.0**-k for k in range(2, 54)]
    return edges, lambda i: [rng.uniform(0, 1), spread(rng, -30, -0.001), 1 - spread(rng, -53, -1)][i % 3], True


def inputs(function):
    rng = random.Random(f'{SEED} {function}')
    hard = [of_bits(text) for text in HARD[function].split()]
    if function == 'atan2':
        rows = ratio_rows(rng) + list(zip(hard[::2], hard[1::2]))
        while len(rows) < ROWS:
            if len(rows) % 2 == 0:
                rows.append((rng.uniform(-1, 1), rng.uniform(-1, 1)))
            else:
                rows.append((rng.choice([-1, 1]) * spread(rng, -60, 60), rng.choice([-1, 1]) * spread(rng, -60, 60)))
    else:
        edges, draw, is_signed = rows_of(function, rng)
        lowest = -1.0 if function == 'log1p' else -math.inf
        values = edges + [-x for x in edges if is_signed and -x > lowest] + hard
        while len(values) < ROWS:
            x = draw(len(values))
            values.append(-x if is_signed and rng.random() < 0.5 and -x > lowest else x)
        rows = [(x,) for x in values]
    assert len(rows) == ROWS, (function, len(rows))
    return rows


def main():
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    for function in HARD:
        rows = inputs(function)
        with open(folder / f'{function}.vec', 'wb') as file:
            for row in rows:
                file.write(struct.pack(f'<{len(row) + 1}d', *row, correct(function, row)))
        print(f'{function}: {len(rows)} rows')


if __name__ == '__main__':
    main()
