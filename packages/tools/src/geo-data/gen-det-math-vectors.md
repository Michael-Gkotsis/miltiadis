# How the det-math vector files are made

The files `packages/domain/fixtures/det-math/<function>.vec` hold inputs and correctly rounded outputs of the float functions of `@miltiadis/domain/det-math` (M1 plan 3.9, 4.1, 10.3; task M01-T01). They are written once, committed, and listed in `tests/fixtures.lock.json`. No check writes them again.

## Command

```
python3 packages/tools/src/geo-data/gen-det-math-vectors.py packages/domain/fixtures/det-math
```

Written on 23 December 2026 with Python 3.13.18 and mpmath 1.4.1 (with gmpy2 2.3.2, which changes the speed and not the results). It takes about two minutes. The random rows come from Python's Mersenne Twister with the seed in the script, so the same versions write the same bytes. After a change, put the new sizes and hashes into `tests/fixtures.lock.json`.

mpmath and gmpy2 are not dependencies of the repository: they are installed by hand where the script runs.

## Format

Raw little-endian IEEE 754 doubles, with no header. A row is two numbers, the input and the output. A row of `atan2.vec` is three: y, x and the output. Angles are in radians. Every file has 2,048 rows, so 32 KiB, and 48 KiB for `atan2`.

## Outputs

mpmath computes each value with 400 bits and again with 800, and each is rounded once to the nearest double (ties to even, subnormal numbers included) from its exact fraction. The two must agree, or the script stops. Zero arguments are answered by rule, so that the sign of a zero is right.

As a second opinion, all outputs were compared with MPFR 4.2.2 through gmpy2 (`ieee(64)` context, correctly rounded by definition): no difference.

## Rows

The plan says 10,000 rows a function. These are 2,048, of which 160 to 1,010 are chosen edges; the edges are what finds a wrong port. A random row tells little: every operation of the functions is exact or correctly rounded by IEEE 754, so two runtimes that agree on each branch agree everywhere. The broad search for inaccurate results was made once, outside the repository, over far more arguments than a file can hold (below).

- Zeros, subnormal numbers, the smallest normal number, and the ends of each domain.
- Both sides of every threshold on the high word, in the port and in fdlibm.
- Exact halves up to 20, and arguments whose results lie halfway or close to halfway between two doubles, such as 2^-29 + 2^-53 for `exp`.
- `sin`, `cos`, `tan`: the doubles nearest to the first multiples of pi/2 and pi/4 with their neighbours, the 60 doubles nearest to any of the 636,619 multiples of pi/2 in the domain (they need the third step of the reduction), and 200 arguments 2^-14 to 2^-52 away from one.
- `exp`, `expm1` and the hyperbolic functions: the doubles around odd multiples of ln(2)/2, where the power of two changes.
- `log`, `log1p`, `atanh`: powers of two, 1 ± 2^-k, 2^k - 1.
- `atan2`: every pair of twenty special values in all four quadrants, quotients around each threshold of `atan`, around 2^±60 and 2^±27, and small points at both sides of the scaling at 2^-800.
- The arguments with the largest error that the search found.
- Random arguments for the rest, uniform and by binary exponent.

## The search for large errors

Before the files were written, each function was run over 52 million random arguments (uniform, by binary exponent, and near the ranges with the largest error) and compared with 113-bit results of libquadmath. The errors below are against the exact value, in units in the last place; a function passes when its result is at most one double away from the correctly rounded one, which holds for every argument tried. "fdlibm" is FreeBSD's C source compiled with GCC, run over the same kinds of arguments.

| Function | Largest error here | Largest error of fdlibm |
|---|---:|---|
| `sin` | 0.79 | 0.78, same |
| `cos` | 0.79 | 0.78, same |
| `tan` | 0.87 | 0.85, same |
| `atan` | 0.86 | 0.78, same |
| `atan2` | 1.22 | 1.52 |
| `exp` | 0.89 | 0.88, same |
| `expm1` | 0.86 | 0.84, same |
| `log` | 0.91 | 0.87, same |
| `log1p` | 0.85 | 0.82, same |
| `sinh` | 1.39 | 1.84 |
| `cosh` | 1.37 | 1.32, same |
| `asinh` | 1.26 | 1.76 |
| `atanh` | 0.86 | 1.67 |

The functions marked "same" give the bits of the C source for every one of 4 million random arguments and every row of the files, except `sin` and `cos` at a few arguments within rounding of an odd multiple of pi/4 (1 of the 4 million, 6 rows): there either neighbouring multiple of pi/2 may be taken off, and the port always takes the general reduction where fdlibm has a short cut for small arguments. The smaller error of fdlibm in those rows of the table comes from fewer arguments, not from a difference. fdlibm's `atan2`, `sinh`, `asinh` and `atanh` are two doubles away at some arguments, so these four use a better formula; the module headers say which.
