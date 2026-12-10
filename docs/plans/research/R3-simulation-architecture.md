# R3 Software architecture for a deterministic simulation and its data

Research reference for the per-milestone technical plans. Written on 9 December 2026 against the approved build plan (`build-plan/00` to `04`). It goes one level below the build plan and does not repeat what that plan settles. It covers software only: scheduling, state, data formats, reproducibility, verification and statistics. The content of outcome models is the owner's and is not discussed; only the slots, contracts and logging are.

## How to read this file

- Patterns have ids (`SIM-DET-02`, `SIM-LOG-04`). Each gives the pattern, where it applies (package, milestone), pitfalls and a test.
- Evidence labels: **[V]** a page opened on 9 December 2026 (some were stored copies a few days to weeks old); **[M]** standard knowledge from the literature that I did not re-open today, so check before relying on a detail; **[P]** a throwaway probe I ran today on Node 22.23.5 on a cloud VM (it shows that a sketch is correct, not how fast the product will be); **[A]** my arithmetic.
- Code sketches are TypeScript-shaped illustrations for the plans. No repository exists and none was created.

## Versions and facts verified on 9 December 2026

| Item | Finding | Label |
|---|---|---|
| `Math` exactness | ES2026 has 14 exact members (`abs sign max min floor ceil round trunc fround f16round clz32 imul sqrt sumPrecise`) and 22 implementation-approximated ones; `pow` and the `**` operator share one approximated operation | [V] stdlib survey |
| V8 math sources | Most functions come from `src/base/ieee754.cc` (adapted from fdlibm). `sin` and `cos` came from a glibc-derived copy from V8 11.0 until 15.0, included in Clang builds but left out of Node's gyp builds. From V8 15.0 (May 2026) most functions move to LLVM's maths library. `pow` calls `std::pow` by default | [V] same |
| Engines in the digest matrix | Node 24 has V8 13.6, Node 26 has V8 14.6 (build plan). Chromium 156 implies V8 15.6 by Chromium's numbering (my inference). The matrix therefore spans the V8 15.0 library change | [V]/[A] |
| Random123 | Threefry and Philox pass SmallCrush, Crush and BigCrush; keys may be set directly from application variables and may be highly correlated | [V] README, docs 1.09 |
| Squares RNG | v6 of the paper, 30 January 2022; 4 rounds for 32-bit output; keys must come from a key utility | [V] arXiv |
| XState | `latest` 5.33.5; `beta` 6.0.0-beta.12; graph utilities live in `xstate/graph` | [V] npm, Stately docs |
| Immer | `latest` 11.1.21 (stored copy of 7 October 2026) | [V] npm |
| Stryker | `@stryker-mutator/core` `latest` 10.1.1 (stored copy of 6 December 2026) | [V] npm |
| json-logic-js | `latest` 2.0.5; CVE-2021-4329 (prototype pollution in the operations lookup) fixed in 2.0.1 | [V] npm, secondary CVE page |
| `mgrs` (proj4js) | `latest` 2.2.0 | [V] npm |
| GDAL | 3.13.0 "Iowa City", 8 May 2026, is the newest release announcement I found. Its PMTiles driver is vector only (since 3.8) | [V] gdal-dev, driver page |
| World Magnetic Model | WMM2025 released 17 December 2024, valid to 31 December 2029; 336 coefficients; public domain. WMMHR2025 goes to degree 133 | [V] CIRES/NCEI |
| WebAssembly 3.0 | Released 17 September 2025; defines a deterministic profile; includes relaxed SIMD | [V] webassembly.org |
| NASA-STD-7009B | Approved 5 March 2024; a handbook NASA-HDBK-7009B is dated 3 February 2026 | [V] title and glossary page only |
| Electron codecs | Electron builds with `proprietary_codecs = true` and `ffmpeg_branding = "Chrome"`, with ffmpeg as a replaceable shared library (stored copy of 1 October 2026) | [V] `build/args/all.gn`, `release.gn` |
| `node:sqlite` | Stability 1.2, release candidate (since 24.15.0), in the Node 24.24.0 documentation; synchronous; no flag needed | [V] Node docs |
| Rust float semantics | RFC 3514: `+ - * / %`, `sqrt`, casts and comparisons are IEEE-exact; only NaN bits are non-deterministic | [V] |
| Random-number sketches | My Threefry-2x32-20, Threefry-4x32-20 and Philox-4x32-10 sketches reproduce three known-answer vectors each | [P] |

## Findings that change or sharpen the build plan

These are listed first because they affect M0, M1, M8, M9 and M13 work packages. Each is expanded under the pattern named.

| # | Finding | Build plan text affected | Pattern |
|---|---|---|---|
| C1 | The `**` operator is not a `Math` member but uses the same implementation-approximated operation as `Math.pow`, which V8 routes to the platform `std::pow`. A ban list scoped to "`Math`, `Date` and `Intl`" misses it | M0 work package 2; accuracy file section 2 | SIM-DET-01, -02 |
| C2 | A Threefry 2x32 key is 64 bits. Run seed, model id and stable entity id do not fit in it with a full-width seed. Use Threefry-4x32-20 (128-bit key, 128-bit counter) or a two-step key derivation | Accuracy file section 2, "Random streams" | SIM-RNG-01, -02 |
| C3 | The evidence I could open for BigCrush names 4x32 and 64-bit variants explicitly; for Threefry 2x32 it rests on the Random123 README's blanket statement | Same | SIM-RNG-05 |
| C4 | "Draw index" must name the decision (for example the other entity's id), not count calls. A call counter makes results depend on evaluation order and breaks common random numbers | Same; section 7 | SIM-RNG-03 |
| C5 | Two buffers and an index flip are not enough for the shared position buffer. At 60 times speed the writer can lap a reader and tear a frame. Use three buffers or a sequence check | Performance file section 3, "Positions to the map" | SIM-KRN-04 |
| C6 | The shared position buffer is itself a ground-truth channel into the window. In a side view the worker must publish a filtered display buffer, never the simulation's own arrays | Accuracy file section 6; performance file section 3 | SIM-PER-03 |
| C7 | "Entity renumbering" cannot be byte-invariant if stable ids key the random streams and break ties. Define the test as slot and insertion-order permutation with ids fixed | M8 tests; accuracy file section 9 | SIM-KRN-10 |
| C8 | A stop rule on interval width makes the run count depend on completion order unless it is evaluated on an index-ordered prefix at fixed checkpoints | M13 tests ("identical for 1, 2 and N workers"); accuracy file section 7 | SIM-MC-03, -05 |
| C9 | GDAL cannot write raster PMTiles. Basemap and elevation tiles need a second tool after GDAL | M1 work package 2 | SIM-GEO-05 |
| C10 | MGRS readouts must use the point's true zone, not the pack's forced zone. Greece spans four grid zone designators (34S, 34T, 35S, 35T) | M1; overview section 3 | SIM-GEO-01 |
| C11 | `int16` millimetre deltas in the track file overflow above 32.767 m per tick. An escape code is needed | Performance file section 3, "Replay scrub" | SIM-LOG-09 |
| C12 | If a track carries the real entity id, gaps in the ids a side can see reveal how many units it has not seen. Tracks need side-local ids | M9 property test | SIM-PER-02 |

None of these overturns a design rule. C1, C2, C5 and C6 would cause wrong behaviour if left as written; the rest are refinements.

---

## 1. Deterministic execution in JavaScript engines

### SIM-DET-01 The exact subset

**Pattern.** Engine code (`domain`, `terrain`, `sim`) uses only operations whose result is fixed by IEEE 754 and ECMA-262.

| Safe everywhere | Not safe |
|---|---|
| `+ - * /` and `%` on doubles (each is one correctly rounded IEEE operation; `%` is exact) | `**`, `**=`, `Math.pow` (see C1) |
| `Math.abs sign min max floor ceil round trunc fround imul clz32 sqrt` | The 22 approximated members: all trigonometric, hyperbolic, exponential and logarithmic functions, `cbrt`, `hypot` |
| Bit operators, `>>> 0`, `\| 0` (conversion to 32-bit integers is exact modular arithmetic) | `Math.random` |
| Integer typed arrays; `DataView` with explicit endianness | Float typed arrays as hash input (NaN payloads; see SIM-DET-08) |
| `BigInt`, `BigInt.asIntN`, `BigInt.asUintN` (exact, slow, allocates) | `Math.sumPrecise`: exact by specification, but no stable Node release enabled it by default in November 2026 [V] |
| `Number.isSafeInteger`, integer `String(n)` | Parsing or printing long decimals (SIM-DET-09) |

Evidence [V]: the stdlib survey reports `Math.sin(1.1986535513718587e+138)` 1,063 units in the last place low in d8 13.6 and 14.6 on macOS arm64 while Node 24.19 (the same V8 13.6) returned the correctly rounded value, because Node's build leaves out the glibc-derived copy. So two builds of one V8 version already disagree. It also reports that `atan` differs between Linux and macOS from d8 15.4 because of fused multiply-add on arm64. A physics library issue filed on 3 August 2026 shows a 900-step state hash differing between Node 20 (V8 11.3) and Chrome 149 (V8 14.9), traced to `Math.sin` and `Math.cos` only; `Math.sqrt` matched [V].

**Applies.** `domain`, `terrain`, `sim`; rule from M0, first digest at M7.

**Pitfalls.** `Math.sqrt` has been exact in the specification only since ES2025 [V]; engines have long compiled it to the hardware instruction, but put it in the cross-runtime vectors anyway. `Math.round` rounds halves toward plus infinity, which is exact but surprises people; declare one rounding helper per quantity. `Math.max()` of nothing is minus infinity. `Math.fround` is exact, but float32 arithmetic needs `fround` after every operation to match a float32 kernel elsewhere.

**Test.** A vector file of at least 10,000 inputs per allowed function, hashed on every matrix runtime (the M0 golden byte-string test extended). Add two matrix rows that cost little: `node --jitless` and default tiers, so interpreter and optimised code are compared [M: V8 has historically had tier-dependent `pow` results].

### SIM-DET-02 The ban list as lint

**Pattern.** An allow-list, not a deny-list: any `Math` member not named is an error, so new members are banned by default.

```js
// eslint.config.js fragment for packages/{domain,terrain,sim}/src/**
const exact = 'abs|sign|min|max|floor|ceil|round|trunc|fround|imul|clz32|sqrt';
export const determinism = {
  rules: {
    'no-restricted-globals': ['error', 'Date', 'Intl', 'performance', 'crypto', 'navigator',
      'setTimeout', 'setInterval', 'queueMicrotask', 'WeakRef', 'FinalizationRegistry'],
    'no-restricted-syntax': ['error',
      { selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
        message: 'Exponentiation is implementation-approximated. Use detmath.' },
      { selector: `MemberExpression[object.name='Math']:not([property.name=/^(${exact})$/])`,
        message: 'Only exact Math members are allowed in engines.' },
      { selector: "MemberExpression[object.name='Math'][computed=true]", message: 'No computed Math access.' },
      { selector: 'ForInStatement', message: 'Iterate a sorted key array instead.' },
      { selector: "CallExpression[callee.property.name=/^(sort|toSorted)$/][arguments.length=0]",
        message: 'Sorting needs an explicit total-order comparator.' },
      { selector: "CallExpression[callee.property.name=/^(localeCompare|toLocale.*|normalize)$/]",
        message: 'Locale or Unicode-version dependent.' },
    ],
  },
};
```

Add `@typescript-eslint/require-array-sort-compare` (it exists as a type-aware rule [V]) on the TypeScript 6 lint path, and `no-restricted-imports` so engines cannot import `node:*`, `proj4` or anything from `app`.

**Applies.** M0 work package 2.

**Pitfalls.** Lint sees syntax, not aliases: `const m = Math; m.sin(x)` passes. Ban assigning `Math` to anything with one more selector, and back the lint with a runtime guard in the test build that replaces every banned `Math` member with a function that throws. Dependencies are not linted: engines get zero runtime dependencies, or each one is vendored and linted with the same rules. I did not run this configuration; treat the selectors as a starting point for the M0 fixtures.

**Test.** One failing fixture per rule (already planned). Add the throwing-`Math` guard to the Vitest setup file for the three engine packages.

### SIM-DET-03 Ordering hazards

**Pattern.** Every iteration that can reach the log or the state has an order that is stated in code.

- `Array.prototype.sort` is stable since ES2019 [M]. It is deterministic only if the comparator is a consistent total order. A comparator that returns a boolean, or that compares floats including NaN, gives engine-defined order. Always end the comparator with the stable id.
- The default sort compares UTF-16 strings, so `[10, 9].sort()` gives `[10, 9]`.
- `Map` and `Set` iterate in insertion order, which is specified. Insertion order is itself a hidden input: if entities were inserted in load order, the load order now affects results. Iterate dense arrays ordered by stable id; use `Map` for lookup only.
- Plain objects list integer-like keys first in ascending numeric order, then other keys in insertion order. Probe [P]: `Object.keys({b:1, 10:1, 9:2, a:3})` is `['9','10','b','a']`. Keys at or above 2^32 − 1 are not treated as indices. Never rely on this for canonical output; sort explicitly (SIM-LOG-03).
- Worker message arrival order, promise resolution order and timer order are not inputs. The kernel's `step()` is synchronous with no `await` inside a tick. Parallel work writes into fixed slots and is reduced in index order (build plan, performance section 5).

**Applies.** `sim` kernel M8; `terrain` worker pool M2; batch runner M13.

**Test.** The slot-permutation test (SIM-KRN-10) catches most of these. Add a mutation-testing pass over comparators (SIM-VV-08): a surviving `<` to `<=` mutant marks a tie-break that no test exercises.

### SIM-DET-04 Integers inside doubles

**Pattern.** State is integer. Use plain double arithmetic where the result is provably below 2^53, and 32-bit operators elsewhere.

- Sums and products of integers are exact while every intermediate stays below 2^53. Positions are millimetres in `int32`. A squared distance `dx*dx + dy*dy` is exact while each term is below 2^52, which holds up to about 67 km of separation [A: sqrt(2^52) = 6.7 × 10^7 mm]. So range comparisons over a 20 km pack need no BigInt and no square root: compare squared values.
- `Math.floor(a / b)` is exact for integers with |a| below 2^53 and b non-zero [A: the true quotient differs from the next integer by at least 1/b, which is more than the rounding error while the quotient times b is below 2^53]. A probe against BigInt on 300,000 cases found no mismatch [P].
- `Math.imul` gives the low 32 bits of a product. For a full 64-bit intermediate without BigInt, split into 16-bit halves:

```ts
/** Q16.16 multiply with an exact 64-bit intermediate, floor rounding, wraps like int32. */
export function mulQ16(a: number, b: number): number {
  const al = a & 0xffff, ah = a >> 16, bl = b & 0xffff, bh = b >> 16;
  return ((Math.imul(ah, bh) << 16) + Math.imul(ah, bl) + Math.imul(al, bh) + ((al * bl) >>> 16)) | 0;
}
/** High 32 bits of an unsigned 32 x 32 product. */
export function mulhi(a: number, b: number): number {
  const a0 = a & 0xffff, a1 = a >>> 16, b0 = b & 0xffff, b1 = b >>> 16;
  const p01 = a0 * b1, p10 = a1 * b0;
  const mid = ((a0 * b0) >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
  return (a1 * b1 + (p01 >>> 16) + (p10 >>> 16) + (mid >>> 16)) >>> 0;
}
```

`mulQ16` matched BigInt on 1,000,000 cases [P]. `mulhi` is exercised by the Philox known answers (SIM-RNG-01).

**Applies.** `domain/detmath` M2; `sim` M8.

**Pitfalls.** `a * b | 0` is wrong when the product exceeds 2^53 (low bits are already lost); use `Math.imul`. Overflow is silent. Each quantity gets a declared range in its type's documentation and an assertion in the checked build (SIM-VV-03). Decide and document one rounding rule per conversion (floor, truncate, or half-even); mixed rules are a classic source of a one-unit drift between two code paths.

**Test.** Property tests against a BigInt oracle; boundary vectors at ±2^15, ±2^16, ±2^31 − 1.

### SIM-DET-05 Binary angles and tables

**Pattern.** Headings are `uint16` binary angles (65,536 per turn), as the build plan says. Addition wraps for free. The signed shortest difference is `((a - b) << 16) >> 16` [P]. Sine and cosine are a committed table of integers (for example 4,096 entries per quarter wave in Q15) with integer linear interpolation.

**Applies.** `domain/detmath` M2; formations M7; movement M8.

**Pitfalls.** Never build the table at start-up with `Math.sin`: that moves the engine difference into the table. Generate it once with a high-precision tool in `tools`, commit the literal integers, and test the table's hash. A 16-bit angle resolves 0.0055 degrees, which is 1.9 m of cross-range at 20 km [A]; use a `uint32` angle where a bearing is projected over long range. Keep grid, true and magnetic bearings as three branded types (SIM-GEO-02).

**Test.** Table hash; symmetry (`sin(a) = -sin(a + 32768)`); monotone within a quadrant; maximum error against a committed high-precision vector.

### SIM-DET-06 Integer square root and CORDIC

**Pattern.** `Math.sqrt` then `floor`, with a one-step correction, gives the exact integer root for inputs below 2^53. A shift-and-subtract root covers 32-bit inputs with no floating point. `atan2` to a binary angle uses CORDIC with a committed table:

```ts
// round(atan(2^-i) / (2*pi) * 2^32), i = 0..15. Committed literals; checked against the formula [P].
const ATAN = [536870912, 316933406, 167458907, 85004756, 42667331, 21354465, 10679838, 5340245,
              2670163, 1335087, 667544, 333772, 166886, 83443, 41722, 20861];
/** y, x: int32 with magnitude below 2^29. Returns a uint32 binary angle (2^32 per turn). */
export function atan2Bam32(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  let ang = 0;
  if (x < 0) { x = -x; y = -y; ang = 0x80000000 | 0; }
  for (let i = 0; i < 16; i++) {
    const dx = x >> i, dy = y >> i;
    if (y > 0) { x += dy; y -= dx; ang = (ang + ATAN[i]) | 0; }
    else if (y < 0) { x -= dy; y += dx; ang = (ang - ATAN[i]) | 0; }
  }
  return ang >>> 0;
}
```

Probe [P]: over about 200,000 pseudo-random vectors with magnitude above 4,096, the largest error against `Math.atan2` was 0.34 of one 16-bit angle unit (0.0018 degrees). The integer root matched `Math.floor(Math.sqrt(n))` on 2,000,000 values and the edge cases.

**Applies.** `domain/detmath` M2. Used for headings from displacement vectors (M7, M8) and observer arcs (M8).

**Pitfalls.** Short vectors lose precision; scale the inputs up by a shift first and document the minimum magnitude. The magnitude grows by the CORDIC gain (about 1.647), hence the 2^29 input limit. Hot loops should still avoid angles entirely (compare slopes and cross products), as the build plan says.

**Test.** Committed vectors; octant symmetry. The function is its own cross-runtime vector because it uses integers only.

### SIM-DET-07 Float functions when they are truly needed

**Pattern.** Where a float function is unavoidable (geodesy at the boundary, conversion of a declared rate to a per-tick chance, statistics), use `detmath` ports of the fdlibm kernels built only from the exact subset, as the build plan says. One level deeper:

- JavaScript source cannot be contracted into fused multiply-add: each `*` and `+` is a separate IEEE operation by specification. The fused multiply-add differences reported for V8 arise in its C++ builtins, not in user arithmetic [V]. So a pure-JavaScript port is bit-stable by construction, which the cited physics-library patch confirms: after replacing 32 call sites, hashes matched across engines, with about 1 unit in the last place of error and `sin` at 1.10 times native cost [V].
- Two pass marks, kept separate: accuracy (within 1 unit in the last place of a high-precision reference) and identity (identical bits on every runtime). Only identity is a determinism requirement.
- Existing libraries: stdlib-js publishes pure-JavaScript ports of these functions [M; I did not verify today that each one avoids native `Math` internally]. The Rapier physics engine ships separate deterministic builds that use software maths [M]. Box2D 3 replaced `sin`, `cos` and `atan2` with its own approximations and disables contraction with `-ffp-contract=off`; its author found `atan2f` was the function that differed across platforms [V].

**Applies.** `domain/detmath` M2; statistics M13.

**Pitfalls.** Argument reduction for huge arguments is where ports go wrong; restrict the domain and assert it. Keep `detmath` out of hot loops (risk 9 in the performance file).

**Test.** The 10,000 vectors per function in the build plan, with domain edges, subnormals and exact halves.

### SIM-DET-08 NaN, negative zero and byte order

**Pattern.** No floating-point value enters hashed state or a canonical file. Integers only.

**Why.** NaN payload and sign bits are engine and platform matters once they are viewed through a typed array; WebAssembly leaves NaN bits non-deterministic outside its deterministic profile [V]. On this x64 host every NaN I produced had the same bytes [P], but that is one platform. Negative zero equals zero yet has different bytes.

**Pitfalls.** If a float layer must be stored (the float32 elevation fallback in PA-3), canonicalise on write: `x !== x ? CANON_NAN : x + 0` (adding zero turns −0 into +0). Typed arrays use the platform byte order. All targets are little-endian, so assert it once at start-up (`new Uint8Array(new Uint16Array([1]).buffer)[0] === 1`) and write multi-byte file fields with `DataView` and an explicit flag.

**Test.** A lint rule that bans `Float32Array` and `Float64Array` in `sim` state modules; a property test that hashing a store before and after a no-op canonicalisation is equal.

### SIM-DET-09 Numbers in and out of text

**Pattern.** Table values arrive as decimal text with a unit and are converted once to scaled integers by our own parser ("12.5 m" becomes 12,500 mm), not by `parseFloat` followed by multiplication. Canonical files hold integers only, below 2^53.

**Why.** `0.1 * 3` is not `0.3`. The specification lets implementations approximate numeric strings beyond 20 significant digits [M]. Integer printing is exact.

**Applies.** Capability tables M3; parameter binding M8 (SIM-MOD-05).

**Test.** Round trip text to integer to text for every unit; reject more digits than the unit's scale can hold rather than rounding silently.

### SIM-DET-10 WebAssembly kernels

Project memory records a later decision to write hot kernels in Rust and WebAssembly from their first milestone; see SIM-OWN-01 for what that changes. The build plan's rules stand (no fused multiply-add, no imported `Math`, no NaN in hashed state, no relaxed SIMD). Additions: WebAssembly 3.0 defines a deterministic profile that fixes every otherwise non-deterministic result, including NaN bits [V], but browsers and Node do not run in that profile by default [M], so keep floats out of results rather than relying on it. Core WebAssembly has no fused multiply-add outside relaxed SIMD [M]. Compile with contraction off in the source language, as Box2D does [V].

---

## 2. Counter-based random number generators

### SIM-RNG-01 Which generator

**Pattern.** Threefry-4x32-20. It uses only 32-bit add, rotate and xor, has a 128-bit key and a 128-bit counter, and returns four words per call.

| Candidate | 32-bit JavaScript cost | Key and counter | Verdict |
|---|---|---|---|
| Threefry-2x32-20 | Add, rotate, xor. Unrolled: 13.5 ns per call [P] | 64 + 64 bits | Good, but the key is too small for direct addressing (C2) |
| Threefry-4x32-20 | Same operations, about twice the work per call, four outputs | 128 + 128 bits | Recommended |
| Philox-4x32-10 | Needs the high word of 32 x 32 products: four 16-bit partial products each (`mulhi` above). 73 ns unoptimised [P] | 64 + 128 bits | Workable; no advantage here |
| Squares | 64-bit multiply and square each round; in 32-bit code each is several `imul` and `mulhi` calls | 64-bit key that must come from a key utility: "an irregular bit pattern" with distinct digits [V] | Rejected: keys cannot be set from entity ids |
| PCG, xoshiro | Fast, but sequential state | A stream is a state to store and advance | Rejected for the kernel: results depend on draw order; state must be snapshotted |
| SplitMix64 | 64-bit multiplies | A good seed expander [M] | Not needed; derive seeds with Threefry itself, so one primitive is tested |

Two-word version (reproduces the Random123 known answers [P]):

```ts
let r0 = 0, r1 = 0;                       // results, read by the caller; no allocation
export function threefry2x32(c0: number, c1: number, k0: number, k1: number): void {
  k0 |= 0; k1 |= 0;
  const k2 = 0x1bd11bda ^ k0 ^ k1;
  let x0 = (c0 + k0) | 0, x1 = (c1 + k1) | 0;
  // Rotations 13,15,26,6 then 17,29,16,24, alternating; a key injection after every 4 rounds.
  for (let s = 1; s <= 5; s++) {
    const a = (s & 1) ? 13 : 17, b = (s & 1) ? 15 : 29, c = (s & 1) ? 26 : 16, d = (s & 1) ? 6 : 24;
    x0 = (x0 + x1) | 0; x1 = ((x1 << a) | (x1 >>> (32 - a))) ^ x0;
    x0 = (x0 + x1) | 0; x1 = ((x1 << b) | (x1 >>> (32 - b))) ^ x0;
    x0 = (x0 + x1) | 0; x1 = ((x1 << c) | (x1 >>> (32 - c))) ^ x0;
    x0 = (x0 + x1) | 0; x1 = ((x1 << d) | (x1 >>> (32 - d))) ^ x0;
    const ka = s % 3 === 0 ? k0 : s % 3 === 1 ? k1 : k2;      // ks[s % 3]
    const kb = s % 3 === 0 ? k1 : s % 3 === 1 ? k2 : k0;      // ks[(s + 1) % 3]
    x0 = (x0 + ka) | 0; x1 = (x1 + kb + s) | 0;
  }
  r0 = x0 >>> 0; r1 = x1 >>> 0;
}
```

In production, unroll the loop by hand (that is the 13.5 ns version). The four-word variant alternates the mixing pairs (x0,x1 and x2,x3 on even rounds; x0,x3 and x2,x1 on odd rounds) with rotations 10/26, 11/21, 13/27, 23/5, 6/20, 17/11, 25/10, 18/20, a five-word key schedule with the same parity constant, and the round-group number added to the last word.

Known answers that my sketches reproduced [P]. Re-read them from the known-answer file in the Random123 `tests/` directory at M8; I quoted them from memory, and the match of an independent implementation is the evidence.

| Generator | Counter | Key | Output |
|---|---|---|---|
| Threefry-2x32-20 | 0 0 | 0 0 | `6b200159 99ba4efe` |
| | `ffffffff` x2 | `ffffffff` x2 | `1cb996fc bb002be7` |
| | `243f6a88 85a308d3` | `13198a2e 03707344` | `c4923a9c 483df7a0` |
| Threefry-4x32-20 | 0 x4 | 0 x4 | `9c6ca96a e17eae66 fc10ecd4 5256a7d8` |
| | `ffffffff` x4 | `ffffffff` x4 | `2a881696 57012287 f6c7446e a16a6732` |
| | `243f6a88 85a308d3 13198a2e 03707344` | `a4093822 299f31d0 082efa98 ec4e6c89` | `59cd1dbb b8879579 86b5d00c ac8b6d84` |
| Philox-4x32-10 | 0 x4 | 0 x2 | `6627e8d5 e169c58d bc57ac4c 9b00dbd8` |
| | `ffffffff` x4 | `ffffffff` x2 | `408f276d 41c83b0e a20bc7c6 6d5451fd` |
| | `243f6a88 85a308d3 13198a2e 03707344` | `a4093822 299f31d0` | `d16cfe09 94fdcceb 5001e420 24126ea1` |

**Applies.** `sim` M8 work package 3.

**Test.** Known answers on every matrix runtime; the unrolled version against the loop version on 10^6 random inputs.

### SIM-RNG-02 The address of a draw

**Pattern.** A draw is a pure function of a fixed-layout address. Nothing is stored.

| Word | Content |
|---|---|
| key 0, key 1 | Run seed, 64 bits |
| key 2 | Purpose id (a registered constant; includes the model id) |
| key 3 | Stable entity id of the entity that owns the decision |
| counter 0 | Tick, or integer milliseconds for scheduled effects |
| counter 1 | Subject id: the other entity, cell or item the decision concerns; 0 if none |
| counter 2 | Attempt index within (tick, subject), normally 0 |
| counter 3 | Address layout version |

Random123's documentation supports setting keys directly from application variables and states that highly correlated keys do not compromise quality [V]. The 2011 paper suggests exactly this use: object identifier in the key, time in the counter [V].

If the two-word generator is kept, derive a stream key first: `streamKey = threefry2x32(counter = (purpose, entity), key = runSeed)` and then draw with `(tick, subject)` under `streamKey`. Two derived keys collide with probability about n^2 / 2^65; for 50,000 streams that is 7 × 10^-11 [A]. The derived key is a pure cache, safe to recompute after a restore.

**Pitfalls.** The paper warns that a (key, counter) pair must never be reused for a different decision [V]. Reuse gives two perfectly correlated outcomes and no test of uniformity will notice.

**Test.** In the checked build, record every address used in a tick in a set and assert no duplicates. This is the single most useful random-stream test.

### SIM-RNG-03 Purposes and draw indices

**Pattern.** Purposes are integers in a registry table (name, id, owning module, meaning of the subject word). Ids are never renumbered or reused. A module declares the purposes it draws from (SIM-MOD-01). The "draw index" of the build plan is split into the subject id and an attempt index (C4).

**Why.** If entity A evaluates three candidates and numbers its draws 0, 1, 2 in loop order, then a change in candidate order, or the removal of one candidate, shifts the others. Keying by the candidate's stable id removes the dependency. It is also what keeps two plans synchronised under common random numbers when one plan has an extra unit.

**Test.** Metamorphic: add an isolated entity far from everything; every other entity's logged draws are byte-identical (SIM-VV-04).

### SIM-RNG-04 From 32 bits to a decision, in integers

**Pattern.** The engine, not the module, turns a word into an outcome.

- A chance p is stored as an integer threshold `t = round(p × 2^32)`, computed at bind time by the decimal parser. The event happens if `u < t`. Handle p = 1 separately, since 2^32 does not fit.
- Uniform integer in [0, n): `mulhi(u, n)`, biased by at most n / 2^32; add Lemire's rejection step where exactness matters [M].
- A 53-bit fraction from two words: `((hi >>> 5) * 67108864 + (lo >>> 6)) / 9007199254740992`, exact operations only.

Log the address, the raw word and the threshold, as the build plan requires. A reader can then re-derive every outcome without running any model code.

### SIM-RNG-05 Statistical evidence

| Generator | Reported result | Label |
|---|---|---|
| Random123 family | Pass SmallCrush, Crush and BigCrush. The paper lists minimum Crush-resistant rounds for Threefry-4x32 (12), 2x64 (13), 4x64 (12) and Philox-4x32 (7), 2x64 (6), 4x64 (7), and recommends 20 and 10 rounds for margin | [V] |
| Threefry-2x32 specifically | Not in the paper's table as I read it; covered by the README's statement about all generators in the library. The documentation says default rounds include a safety margin | [V] (C3) |
| Squares | 300 BigCrush runs with random keys; PractRand to 256 GB for 300 keys and to 32 TB for 25 keys; no failures reported by its author | [V] |
| PCG, xoshiro, SplitMix | PractRand results exist on the PCG site and in Lemire's `testingRNG`; I did not open them today | [M] |
| Threefry or Philox under PractRand | I found no primary source today | Unverified |

A cipher-quality generator can still be misused by a poor addressing scheme. So test the scheme: a tool in `tools` that enumerates addresses the way the simulation does (entities by ticks by purposes, interleaved) and pipes the words to PractRand offline. Record the result in the decision record. This is a one-off check, not a pull-request gate.

### SIM-RNG-06 Seeds

**Pattern.** `runSeed(r) = threefry(counter = (r, 0), key = batchSeed)`. A run seed depends on the replication index r only, never on the plan, parameter set or worker. A single run from the interface is replication 0 of a batch of one. The manifest stores the batch seed and the rule's version.

**Applies.** `sim` M8; batch M13.

### SIM-RNG-07 Common random numbers

**Pattern.** Two alternatives are compared on the same replication indices, so entity e, purpose p, tick t and subject s meet the same word under both. The condition for this to reduce variance is synchronisation: the same word must drive the same decision in both systems [M: standard result; see Law's textbook]. SIM-RNG-02 and -03 provide it by construction.

**Pitfalls.** Synchronisation is lost, harmlessly, once the alternatives diverge (different subjects at the same tick draw independent words). It is lost entirely across different tick lengths. Common random numbers can increase variance if the two responses react in opposite directions to the same word; report the measured ratio Var(D) / (Var(A) + Var(B)) beside every paired comparison so the benefit is visible (SIM-MC-06).

---

## 3. Simulation kernel structure

### SIM-KRN-01 Fixed step with embedded events

**Pattern.** A fixed tick drives continuous activity (movement, perception). A scheduled-effects queue holds instant events with integer-millisecond due times. Each tick processes due events in (time, stable id, sequence) order at a fixed point. A pure discrete-event kernel would suit only if nothing moved continuously.

| Approach | Strength | Weakness here |
|---|---|---|
| Fixed step | Simple, parallel-friendly, constant cost, easy replay | Step-size effects; sub-tick ordering must be designed |
| Discrete event (DEVS, SimPy) | Exact event times, no idle work | Movement and line of sight are continuous; every pair interaction becomes an event prediction problem |
| Hybrid | Both, with a declared boundary | Two mechanisms to test |

Lessons from established frameworks [M unless marked]:

- **DEVS.** An atomic model is state, a time-advance function, internal and external transition functions and an output function. Parallel DEVS adds a confluent transition function for an internal and an external event at the same instant. The lesson: simultaneous events need an explicit rule, never an incidental one.
- **SimPy.** The event heap is keyed by (time, priority, insertion counter). The lesson: the last key must be a deterministic sequence number.
- **MASON and Repast.** Agents scheduled at the same time and ordering are executed in a seeded random order by default. The lesson: where order must not favour anyone, either randomise it with the run's seed or, better, make the update order-independent (SIM-KRN-03).
- **HLA.** Conservative time management lets federates advance in parallel when every message has a minimum delay (lookahead). The lesson: a minimum command and effect delay of one tick is what makes a two-phase tick sound.
- **DIS.** Dead reckoning sends a new state only when the receiver's extrapolation would exceed an error threshold. The lesson applies to the track file and to stale tracks (SIM-LOG-09, SIM-PER-05), not to the kernel.
- **ASAM Open Simulation Interface.** It separates `GroundTruth`, a `SensorView` "derived from GroundTruth and used as input to sensor models", and `SensorData` produced by sensor models [V]. This is the same three-stage split as the build plan's detection stages and a useful naming precedent.
- **Box2D 3** [V]. Multithreaded determinism came from per-thread results merged in a fixed order, not from locks: atomics prevent data races, not ordering differences. Determinism is tested by a scenario hash in continuous integration on several compilers and architectures. Recreating a world could change body order because of pool free lists.
- **Factorio** [V]. Two desynchronisation cases: a serialiser changed table iteration order, and a cached value was not saved and was recomputed differently on load. The lessons: serialisation must preserve any order the simulation depends on, and derived state must be either saved or rebuilt identically.
- **Unity DOTS.** I could not verify the current cross-platform determinism status today; do not cite it in the plans.

### SIM-KRN-02 The system schedule is data

**Pattern.** The tick is a table, not code order scattered across files.

```ts
type SystemSpec = {
  id: string; phase: 'input' | 'effects' | 'decide' | 'resolve' | 'commit' | 'perceive' | 'emit';
  order: number; everyTicks: number; offset: number;
  reads: ComponentId[]; writes: ComponentId[];
};
```

The table is validated at start: within a phase no two systems write the same component, and a `decide` system writes nothing but intents. The table's canonical hash is part of the engine version in the run manifest, so a reordering is a visible version change with a new golden digest.

A workable phase order: (1) accept commands that fall due; (2) fire scheduled effects that fall due; (3) decide: every system reads state at t and writes intents; (4) resolve conflicts between intents; (5) commit to state at t+1; (6) perceive: detection opportunities on the committed state, then the per-side reducers; (7) emit log records and the display buffer.

**Applies.** `sim` M8 work package 2; the rule engine's "fixed point in the tick" at M11 is a row in this table; module slots at M10 add rows, not code paths.

**Pitfalls.** `everyTicks` is how the visibility recheck schedule (PA-6) is expressed; any value other than 1 is a named assumption. Stagger with `offset = stableId % everyTicks`, never with slot index.

**Test.** Validation of the table; a golden hash of the table itself.

### SIM-KRN-03 Two-phase update with intents

**Pattern.** Decision systems never mutate shared state. They append fixed-size intent records to a per-system buffer. The resolve phase sorts intents by (kind, target id, source id) and applies a declared rule for contention (for example: first by priority, then lowest stable id). The commit phase applies the survivors.

Double buffering (read arrays at t, write arrays at t+1, swap) is the simplest form and suits movement. Intents are needed where two entities can affect the same target or resource.

**Pitfalls.** Cost: one copy of the entity arrays per tick; at 48 bytes × 1,000 entities this is negligible [A]. The trap is partial adoption: one system that reads t+1 state "because it is already there" reintroduces order dependence. Enforce by types: decide-phase systems receive a `Readonly` view of t and a write-only intent sink.

**Test.** Slot permutation (SIM-KRN-10); mirrored scenarios where sides are swapped must give mirrored results.

### SIM-KRN-04 Display buffer without tearing (C5)

**Pattern.** Three buffers and one atomic word. The writer always owns one buffer, the reader always owns one, and the third is "ready". Neither side ever waits or retries.

```ts
const DIRTY = 4;                           // ctrl[0] = index of the ready buffer (0..2) | DIRTY
export class Publisher {                   // sim worker
  private w = 0;
  constructor(private ctrl: Int32Array, private bufs: Int32Array[]) { Atomics.store(ctrl, 0, 1); }
  get back(): Int32Array { return this.bufs[this.w]; }
  publish(): void { this.w = Atomics.exchange(this.ctrl, 0, this.w | DIRTY) & 3; }
}
export class Subscriber {                  // renderer
  private r = 2;
  constructor(private ctrl: Int32Array, private bufs: Int32Array[]) {}
  front(): Int32Array {
    if (Atomics.load(this.ctrl, 0) & DIRTY) this.r = Atomics.exchange(this.ctrl, 0, this.r) & 3;
    return this.bufs[this.r];
  }
}
```

A randomised interleaving of 1,000 publish and read steps kept the three roles on three distinct buffers [P]. Each buffer carries its tick number and both the previous and current positions, so the renderer interpolates from one consistent buffer.

**Why two buffers fail.** After a flip, the old front buffer becomes the write target. A reader that loaded the index just before the flip is still reading it. At 1 times speed the window is tiny; at 60 times speed a tick takes under 17 ms and laps are routine.

**Applies.** `app:shared/worker-client` M7; `sim` emit phase.

**Pitfalls.** The display buffer is a projection, not the simulation's state (C6, SIM-PER-03). It is outside the digest. Cost: three copies of about 24 KB at 1,000 entities [A].

**Test.** A stress test with a writer at full speed and a reader that checks a per-buffer checksum written last by the writer.

### SIM-KRN-05 Commands and delays

**Pattern.** A command is a serialisable record. Three ticks are distinct and all logged: when it was issued (the first tick not yet started when the worker received it), when it takes effect (issue plus the modelled delay from a table), and when it completes. The log record is written before the command is applied. The delay queue is state: it is in the snapshot.

**Applies.** `sim` M8 work package 9; worker protocol M9; undo and tactic recording reuse the same record shape (SIM-EDT-01).

**Pitfalls.** The window must not decide the issue tick; the worker assigns it and acknowledges it (SIM-WFL-03). A command issued while paused is logged at the paused tick (M9 unit test). Commands from two sources in the same tick are ordered by (side, source sequence), not by arrival.

**Test.** Re-simulating from the manifest and the input records alone reproduces the full log (SIM-LOG-01).

### SIM-KRN-06 Scheduled effects queue

**Pattern.** A timing wheel with one bucket per tick: a ring of 4,096 buckets covers 68 minutes at 1 s [A], with an overflow list for later items. Draining a bucket sorts it by (due milliseconds, stable id, sequence). Insert and cancel are constant time; cancel is lazy, by generation check.

| Structure | Insert / pop | Note |
|---|---|---|
| Binary heap on typed arrays | log n | Simplest; fine up to tens of thousands of pending items; pop order needs a composite key |
| Timing wheel | Constant, plus a small sort per bucket | Natural for a fixed tick; snapshot is a flat list |
| Calendar queue | Constant amortised | Sensitive to bucket-width tuning; not worth it here [M] |

Either of the first two meets the budget. The wheel is recommended because its contents serialise in a canonical order (a sorted list) regardless of insertion history, which makes the snapshot byte-stable.

**Pitfalls.** A heap's internal array layout depends on insertion history. If a heap is used, serialise it as a sorted list and rebuild it on restore, and make sure pop order depends only on keys, never on layout.

**Test.** Snapshot, restore and continue at random ticks (planned); a property test that two different insertion orders of the same items give the same snapshot bytes.

### SIM-KRN-07 Sampling inside a tick

**Pattern.** Movement advances a distance along a leg. Cells crossed within the tick are enumerated by an integer grid traversal (the Amanatides and Woo algorithm [M]) that yields each cell boundary crossing with an integer-millisecond time. Systems that care (obstacle entry, exposure through a gap) consume this ordered list instead of the end-of-tick position. Sub-tick events from all entities are merged by (time, stable id).

**Applies.** `sim` movement M8 (PA-5 rule 2); visibility service.

**Pitfalls.** Sub-tick visibility for every pair is unaffordable; restrict it to pairs flagged by the range cull and state the sampling interval as an assumption. Crossing exactly through a cell corner needs a declared rule (for example: prefer the x step), or mirrored scenarios will not mirror.

**Test.** An entity at 15 m/s across a 5 m gap is recorded as exposed for 333 ms ± 1 ms at any tick length; corner-crossing vectors.

### SIM-KRN-08 Step-size studies as software

**Pattern.** A tool in `tools` runs a fixture at tick lengths dt, dt/2 and dt/4 and reports, per summary measure, the differences and the observed order p = log2(|f(dt) − f(dt/2)| / |f(dt/2) − f(dt/4)|) (Richardson's method [M]). The report is stored with the engine and model versions.

**Pitfalls.** Random draws are addressed by tick, so runs at different tick lengths are not paired. For stochastic measures the study compares distributions over N seeds with intervals; it cannot be a single-seed difference. For deterministic measures (arrival times) one run per step is enough. The engine's conversion from a declared rate to a per-tick chance needs an exponential from `detmath` with its own vectors; that conversion is numerics owned by the kernel, and a module never sees the tick length (PA-5 rule 1).

**Applies.** M8 and M10 verification.

### SIM-KRN-09 Entity storage and identity

**Pattern.** Three numbers per entity, kept apart: the stable id (allocated from the scenario counter, never reused; used in logs, random addresses and tie-breaks), the slot (dense index into the arrays; an implementation detail), and a generation (incremented when a slot is reused, so stale handles are detected). An `Int32Array` maps id to slot.

Iteration that can affect results goes in ascending stable-id order. Removal leaves a tombstone or compacts while preserving id order; swap-remove is banned because it changes order.

**Pitfalls.** Sparse optional data goes in side tables keyed by stable id and sorted by it, not in `Map` iteration order.

### SIM-KRN-10 Permutation invariance, defined precisely (C7)

**Pattern.** Two different tests, with different claims.

1. **Slot and insertion permutation.** Load the same scenario with entities inserted in a shuffled order, so slots differ while stable ids are unchanged. The digest must be byte-identical. This is exact and should run on every fixture.
2. **Relabelling ids.** Apply a bijection to stable ids. Random addresses and tie-breaks change, so the digest changes. What must hold: on fixtures with no draws and no ties, the log is identical after mapping ids back; on stochastic fixtures, summary statistics over seeds agree within their intervals. This is a weaker, statistical claim and belongs in the nightly suite.

**Applies.** M8 property tests.

### SIM-KRN-11 Wall clock stays outside

**Pattern.** The kernel exposes `step(): TickResult` and knows nothing about real time. A pacing shell in the worker accumulates real elapsed time, multiplies by the speed factor and calls `step()` while the accumulator holds a full tick, up to a per-frame budget (the accumulator loop described in "Fix Your Timestep!" [M]). If it cannot keep up it reports the achieved factor (M9) and drops accumulated time, never ticks.

**Test.** The digest is identical at every speed factor, with pauses, and when driven by the command-line runner with no pacing at all (M9 golden).

---

## 4. Event sourcing for a simulation

### SIM-LOG-01 Three kinds of record

**Pattern.** Every record is one of: an **input** (run manifest, commands, manual rulings, overrides: everything needed to re-simulate), a **derived** record (what the engine computed from inputs: detections, draws, outcomes, state changes), or an **annotation** (bookmarks, notes: never read by the engine). The kind is a field in the envelope.

This is the main difference from business event sourcing, where events are the only truth and state is derived. Here the inputs plus the pinned engine, modules and tables are the truth, and derived records are a cache that can be checked.

| Operation | Reads | Needs the original code and tables? |
|---|---|---|
| Replay (scrub, review) | Track file, derived records, index | No |
| Re-simulation (verify, regenerate a batch run) | Manifest and inputs | Yes, exactly |
| Branch | Snapshot, inputs up to the branch tick, new inputs | Yes |

**Applies.** `domain` formats M8 work package 1; `sim` replay reader M12.

**Test.** Re-simulate from inputs only and compare the derived-record digest with the stored one. This is the golden test, and it is also the tool that tells a user whether an old run still reproduces under the installed modules.

### SIM-LOG-02 Envelope and total order

**Pattern.**

```ts
type LogRecord = {
  seq: number;            // dense, from 0; assigned in canonical order, not emit order
  tick: number; tMs: number;
  kind: 'input' | 'derived' | 'note';
  type: string; v: number;            // event type and its schema version
  cause?: number;                     // seq of the record that caused this one
  vis: number;                        // bit mask of sides allowed to see it; 0 = umpire only
  data: Canon;                        // integers, strings, arrays, objects; no floats
};
```

Within a tick, records are ordered by (phase, system order, stable id, local index) and `seq` is assigned after that sort. Parallel systems therefore cannot influence `seq`.

**Pitfalls.** "Every event names its cause" (a conservation check in the build plan) becomes a schema rule: `cause` is required for every derived record except tick-driven ones. The `vis` mask is set where the record is created, inside the worker, and is what the side filter uses (SIM-PER-03); it must be covered by the blind-change test.

### SIM-LOG-03 Canonical text

**Pattern.** The log is JSON Lines: one canonical object per line, LF endings, UTF-8. Canonical means the RFC 8785 rules restricted to integers: keys sorted by UTF-16 code units, no insignificant white space, strings escaped as ECMAScript does [M].

```ts
type Canon = null | boolean | number | string | Canon[] | { [k: string]: Canon };
export function canon(v: Canon): string {
  if (v === null || typeof v === 'boolean') return String(v);
  if (typeof v === 'number') {
    if (!Number.isSafeInteger(v)) throw new Error('non-integer in canonical data');
    return String(v);                                     // -0 prints as "0"
  }
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  const keys = Object.keys(v).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
```

Probe [P]: the writer emits `{"10":1,"9":2,...}` where the engine's native order is `9` then `10`. That difference is why the explicit sort is needed.

**Why not full RFC 8785.** Its number rule depends on the ECMAScript double-to-string algorithm. It is well defined, but excluding floats removes the question. **Why not canonical CBOR now.** RFC 8949 section 4.2 defines a deterministic encoding (shortest-form integers, definite lengths, map keys sorted bytewise) [M] and would be smaller and faster to parse. The performance file's probe of one million events per second for text is enough, and text diffs cleanly. Keep CBOR as the documented upgrade if log volume becomes a problem; the envelope above maps to it directly. Project memory records a later preference for binary log files; see SIM-OWN-02.

**Pitfalls.** Reject lone surrogates and non-normalised strings at the schema boundary; only user-entered names can carry them. Never write wall-clock time into a digested file; put it in a separate `meta.json` that the digest excludes.

**Test.** `canon(parse(canon(x))) === canon(x)` as a property; a committed fixture whose bytes are compared on every runtime.

### SIM-LOG-04 Segments, digests and chains

**Pattern.** The log is cut into segments of a fixed number of ticks (256 is a reasonable start: 36 segments for a 9,000-tick run [A]). Each segment has a digest over its uncompressed canonical bytes. The run digest is a chain: `h[i] = SHA-256(h[i-1] || segmentDigest[i])`, started from the manifest digest, with the track file chained the same way and both folded into one final value.

| Structure | Gives | Use here |
|---|---|---|
| One digest over the whole file | Equality only | Too coarse: a mismatch says nothing about where |
| Hash chain over segments | Prefix equality at any segment boundary; append-only evidence | Yes. Branch tests compare chain values |
| Merkle tree over segments | Proof that one segment belongs to a run in log n hashes | Not needed at tens of segments; a flat list of segment digests is the same thing. Worth it only for thousands of segments or verification by a party that does not hold the file |

Add a cheap per-tick state hash (a 32-bit multiply-xor hash over the entity arrays using `Math.imul`) written into the index in verification runs. When two runtimes disagree, the first differing tick is found by comparing two arrays, not by bisecting runs. Box2D tests determinism with a state hash in continuous integration [V], and Factorio compares state checksums between peers [M]; this is the same practice.

**Applies.** M8 work packages 1 and 10; M12 branch golden test.

**Pitfalls.** SHA-256 is not reachable the same way everywhere: `crypto` is a banned global in engines, WebCrypto is asynchronous, and `node:crypto` does not exist in a renderer worker. Either put hashing behind a port or carry a small pure-TypeScript SHA-256 in `domain` tested against the published vectors. The digest is over uncompressed bytes (build plan); compress each segment as an independent gzip member so that seeking needs one segment.

**Test.** Known-answer vectors for the hash; flipping one byte in segment k changes chain values from k onward and none before.

### SIM-LOG-05 Schema versions and upcasting

**Pattern.** Four version axes, never merged: file format version (container layout), event schema version (per event type, the `v` field), engine version (kernel and system table hash) and model versions with the table hash. Old logs are never rewritten. The reader passes each record through a chain of pure upcasters (`v1 → v2 → v3`) so that every consumer sees only the current shape. This is the standard event-sourcing approach to versioning [M: Young, "Versioning in an Event Sourced System"].

Rules that keep upcasting possible: within a version, changes are additive with defaults; a change of meaning is a new event type, not a new version; an upcaster may not need information that is not in the record.

**Pitfalls.** Upcasting changes bytes, so digests are always verified on the stored bytes before upcasting. A derived record upcast from an old engine is still what the old engine computed; the review screen shows the original engine and model versions (M12 risk line).

**Test.** A frozen log fixture for every released schema version, kept forever; the test upcasts each and runs the current replay reader over it.

### SIM-LOG-06 Snapshots and cadence

**Pattern.** A snapshot is the complete state at a tick boundary in canonical form: entity arrays, per-side pictures, scheduled-effects list, command delay queue, id counters. Counter-based random streams add nothing (build plan).

Cadence follows from two budgets. Scrubbing reads the track and does not use snapshots. Branching re-simulates from the nearest snapshot: at 5 ms per tick, a snapshot every 64 ticks bounds the wait at 320 ms [A]. At about 200 KB each (the performance file's estimate), 9,000 ticks give 141 snapshots and 28 MB before compression [A]. Aligning snapshots with track keyframes (also every 64 ticks) gives one seek table for both.

**Pitfalls.** The Factorio lesson [V]: anything that influences results and is not in the snapshot is a bug. Caches (visibility reuse, derived stream keys, spatial grid) must be either provably pure or included. Prove purity with a metamorphic test: the digest with every cache disabled equals the digest with caches on.

**Test.** Snapshot, restore, continue equals an uninterrupted run, at random ticks (planned). Add: snapshot bytes at tick t are identical whether the run got there directly or by restore from an earlier snapshot.

### SIM-LOG-07 Branching with a shared prefix

**Pattern.** Segments and snapshots are stored by content digest (`segments/<digest>`). A run is a manifest that lists segment digests in order. A branch is a new manifest whose list starts with the parent's digests up to the branch point, plus `parent` (run id, chain value at the branch tick) and its own new segments. The shared prefix is the same files, so "byte for byte" equality (M12 golden) holds by construction and costs no disk.

**Pitfalls.** A branch tick inside a segment: split the segment at the branch tick when writing the child (the child's first new segment starts at the branch tick), and verify the partial prefix with the per-tick hashes. Deleting a parent must not delete segments a child still lists: reference-count or scan manifests before deleting. A branch needs the parent's engine, modules and tables to re-simulate; the manifest pins them and the screen says so when they differ (build plan).

**Test.** Branch at a random tick with no new input: the child's digest equals the parent's. Branch with one new command: chain values match up to the branch tick and differ after.

### SIM-LOG-08 Index for seeking and queries

**Pattern.** A sidecar binary index, rebuildable from the log and outside the digest: per tick, the byte offset in the uncompressed stream, the segment number and the record count; per event type, a sorted list of record positions for key-event queries (M12). It is written while the run is produced and rebuilt silently if missing or stale (its header stores the log's chain value).

**Pitfalls.** The index is derived data. If the index and the log disagree, the log wins; never repair a log from an index.

**Test.** Delete the index, reopen the run, and compare the rebuilt index byte for byte with the original.

### SIM-LOG-09 Binary track file

**Pattern.** As in PA-4 and the performance file, one level deeper:

- Header: magic, format version, byte-order flag, tick length, entity table (stable ids ascending), keyframe interval.
- Keyframe block: `int32` x and y in millimetres, `uint16` heading, a state byte, and a presence bit per entity (entities appear and disappear).
- Delta block: `int16` x and y deltas. The value −32,768 is an escape meaning "absolute `int32` values follow in this block's side table" (C11). At a 1 s tick an `int16` delta holds 32.767 m [A], which a vehicle above 118 km/h or any relocation (embark, placement by the umpire) exceeds.
- Each block carries its digest; blocks chain as in SIM-LOG-04.

The dead-reckoning idea from DIS [M] is an alternative encoding: store a sample only when linear extrapolation would be wrong by more than a threshold. It compresses better for steady movement but makes seek cost variable. The fixed keyframe design meets the 50 ms budget with simpler code; keep it.

**Pitfalls.** The track is derived data and must equal what the simulation held. A dump tool (planned) and a test that replay state equals simulation state at every tick (M12 unit test) are the guard.

### SIM-LOG-10 Files that diff cleanly

**Pattern.** For anything a person may compare (scenario, tables, tactics): canonical key order, two-space indent, LF, a final newline, collections sorted by id unless order has meaning, one entity per line group. For logs: one record per line. No file that is digested contains a time stamp, a host name, a path or a locale-formatted number.

**Applies.** `domain` writer M3; reused at M4, M8, M14.

---

## 5. Module contracts

### SIM-MOD-01 The interface

**Pattern.** One shape for every slot. Everything a module needs is declared as data, and the function is pure.

```ts
export interface ModelModule<I, P, O> {
  readonly id: string;                       // registry key
  readonly version: string;                  // semver, see SIM-MOD-03
  readonly status: 'placeholder' | 'supplied';
  readonly input: RecordSchema<I>;           // field names, units, ranges
  readonly params: ParamSchema<P>;           // table, row key, column, unit, valid range
  readonly output: OutputSchema<O>;          // event types it may return
  readonly draws: readonly DrawDecl[];       // purpose id and the most draws per call
  readonly promises: readonly PropertyDecl[];// bounds, monotone-in declarations
  evaluate(input: Readonly<I>, params: Readonly<P>, draw: DrawFn): O;
}
type DrawFn = (purposeIndex: number, attempt?: number) => number;   // uint32
```

The engine builds the input record, binds parameters, constructs `draw` so that it addresses the generator (SIM-RNG-02) and logs each call, converts declared rates and durations to ticks, and writes the output as derived records. The module sees none of that machinery, and never sees the tick length, the entity store or another side's data.

**Applies.** `sim` M8 work package 4 (detection slot); M10 (all slots).

**Pitfalls.** A `draw` callback lets a module draw a data-dependent number of words. That is acceptable only because addresses do not depend on call count; the declared maximum is enforced at run time.

### SIM-MOD-02 Purity, enforced four ways

1. **Lint.** A module file may import only the model API and `detmath`. Module-level `let`, `var`, mutable class statics and closures over mutable state are banned.
2. **Frozen inputs.** In the test build, inputs and parameters are deep-frozen and wrapped in a recording proxy; reading a field that the schema does not declare fails the contract kit.
3. **Repeat and reorder.** The kit calls `evaluate` twice with the same arguments, and calls a batch in two different orders. Any difference is hidden state.
4. **Draw accounting.** Draws used must be within the declared purposes and counts.

**Test.** These four are the core of the contract kit (SIM-MOD-04).

### SIM-MOD-03 Registry, versions and pinning

**Pattern.** The registry maps (id, version) to a module and its content hash. The run manifest pins, for every slot: id, version, content hash of the module's built source, and the hash of the parameter rows it bound. The assumption hash covers all of these.

Semver needs a local meaning, because any output change alters digests:

| Change | Bump | Evidence required |
|---|---|---|
| Interface (inputs, outputs, parameters) | Major | Engine slot change; migration note |
| Any output differs for any input | Minor | New golden vectors; validation status resets (build plan) |
| Output-identical (refactor, speed) | Patch | Old and new builds agree on all golden vectors and on a large random differential run |

**Pitfalls.** The content hash, not the version string, is the identity. Two builds with the same version and different hashes must be refused.

### SIM-MOD-04 Contract kit as a library

**Pattern.** `sim/testing` exports `runContractKit(module, vectors?)`. The repository runs it for every registered module with `describe.each`; the owner's module authors run the same function. It covers the build plan's list (accuracy file section 11) and the purity checks above. Random inputs come from fast-check arbitraries generated from the declared input schema, so a module with a wrong range declaration fails by itself.

**Test of the kit.** A set of deliberately broken modules (hidden counter, undeclared read, out-of-bounds output, draw from an undeclared purpose, dependence on call order), each of which the kit must reject. Without these, the kit's own strength is unknown; mutation testing of the kit is the systematic version (SIM-VV-08).

### SIM-MOD-05 Parameter binding

**Pattern.** At run start, binding resolves every declared parameter to a table row, converts the decimal text to a scaled integer in the declared unit (SIM-DET-09), checks the validity range, and freezes the result. The binding list (table, row key, column, unit, integer value, status) in canonical form is what gets hashed.

**Pitfalls.** An input outside a parameter's declared validity range at evaluation time must produce a logged "out of range" outcome under a declared policy (clamp or refuse); silent extrapolation is the failure to prevent. Unused rows are flagged (build plan), which needs the binding list to be complete across all modules in the run.

**Test.** A row with the wrong dimension, a missing row and an out-of-range value are each rejected with a message that names the table and row.

### SIM-MOD-06 Loading and sandboxing

**Recommendation.** Do not load module code at run time in M10. Modules are compiled into a "module pack" by a `tools` command that runs lint and the contract kit and writes the content hashes; the app loads packs that the build produced.

Reasons: the app's security posture (fuses, content security policy without `eval`) forbids dynamic code; determinism lint must run over module source; and JavaScript has no cheap in-process sandbox. Workers already keep modules away from the DOM and from Node APIs when the engine runs in the renderer.

If run-time loading of third-party modules becomes a requirement, WebAssembly is the cleanest boundary: a module with no imports except `draw` is pure by construction. That is a later decision with its own cost. I did not check the status of the ShadowRealm proposal today; do not plan on it.

### SIM-MOD-07 Placeholders and external vectors

**Pattern.** `status: 'placeholder'` is carried into every output record, into the manifest and into the assumption panel; banners are derived from the manifest and cannot be switched off (build plan). Golden vectors from the owner are JSON Lines of `{input, paramsRef, draws, expected}` with exact integer comparison; the vector file's hash is recorded with the validation entry. The runner (`tools`, M10 work package 6) is the contract kit called with a vector file.

---

## 6. Perception and information separation

### SIM-PER-01 Separate stores, separate packages

**Pattern.** `sim/truth` holds the entity store. `sim/perception` holds one picture per side and a reducer `(picture, detectionAndReportEvents, tick, rules) → picture`. A package-boundary lint rule forbids any import from `truth` into `perception` (build plan). One level deeper: also forbid `perception` from receiving a function or object created in `truth` (a closure is an import path the lint cannot see). The reducer's arguments are plain data only.

The opportunity records of detection stage 1 are the only bridge, and they are derived records in the log, so the bridge is auditable. This mirrors the GroundTruth, SensorView, SensorData split in ASAM OSI [V].

### SIM-PER-02 Capability-style access and side-local ids

**Pattern.** Code that acts for a side (rules, the side view, order validation) receives a `SideView` object exposing own units and tracks. It cannot name the truth store: the type is not exported from the package. TypeScript brands prevent accidents; they are not a security boundary, and on one machine none is claimed (build plan).

Tracks get ids from a per-side counter (C12). The worker keeps the track-to-entity association privately. If a track carried the real entity id, the ids a side sees would reveal gaps and therefore the number of unseen units, and the M9 test "no side-view message carries an undetected entity id" would pass while information still leaked.

**Applies.** `sim` M8 work package 8; M9 side filter; M11 rules.

### SIM-PER-03 One choke point, and the display buffer (C6)

**Pattern.** Everything that leaves the worker for the window passes through one function per channel, typed so that only side-safe messages compile: `post(view: ViewMode, msg: SideSafe<Msg>)`. In a side view the emit phase builds the display buffer from the side's picture (own units from truth, others from tracks at their last known positions). The simulation's entity arrays are never the shared buffer the renderer maps. In umpire view the buffer is built from truth.

**Pitfalls.** Switching view must swap the buffer contents within one tick and blank the old one; the M9 verification line ("switching views never shows unseen units") depends on it. The event stream to the inspector is filtered by the `vis` mask (SIM-LOG-02). Timing and message-size side channels exist and are out of scope on a single machine.

**Test.** The view-leak test (planned) extended to the shared buffer: in a side view, scan the buffer for any position within 1 mm of an undetected entity's true position.

### SIM-PER-04 Non-interference as a metamorphic test

**Pattern.** State the property formally and generate cases. For two runs whose inputs differ only in ways side A cannot observe, every A-directed output is byte-identical: A's picture, A's display buffer, messages filtered for A, and (M11) decisions by A's rules.

With fast-check: generate a base scenario and a mutation applied to entities that A never detects; run both; use `fc.pre` to discard cases where A's detection-event streams differ; assert equality of A-directed outputs. The build plan's blind-change, divergent-truth and rebuild-from-events tests are instances; the generated form finds cases nobody listed.

**Pitfalls.** The precondition can discard most cases if mutations are large; mutate entities outside every A sensor's maximum range first, then tighten.

### SIM-PER-05 Track ageing structures

**Pattern.** A track stores the tick and content of its last supporting event. Its age class (fresh, stale, lost) is computed at read time from `currentTick − lastEventTick` and a table rule, so ageing mutates nothing and needs no per-tick pass. Expiry (dropping a track) is a scheduled effect at `lastEventTick + dropAfter`; a later detection invalidates it by generation check (lazy cancel, SIM-KRN-06).

**Pitfalls.** Showing a stale track at an extrapolated position (dead reckoning) is a display choice that invents information; if offered, it is a labelled overlay computed in the window from track data only. Merging two tracks of one entity, or splitting one track, depends on the truth association and must be driven by events, never by a peek at truth.

**Test.** Divergent truth (planned): after the last detection, two different true paths give byte-identical track histories.

---

## 7. Rule engines as data

### SIM-RUL-01 Which formalism

| Formalism | Fits | Does not fit |
|---|---|---|
| Priority list of condition-action rules (decision list) | Reactive rules per unit; easy to explain: "rule 7 fired because A and B" | Long sequences |
| Finite state machine per unit | Drill phases: a small number of named states with entry actions | Many cross-cutting conditions (state explosion) |
| Behaviour tree | Sequencing with fallbacks; the active path is the explanation | Authoring and editor cost; tick-by-tick traversal semantics to learn |
| Utility scoring | Graded choices among many options | Needs numeric tuning that would look like model content; ties; weaker explanations |
| Forward chaining (Rete) | Many rules joined over many changing facts | Overkill here (SIM-RUL-05) |

**Recommendation.** A priority list selects a response per unit; the response is a battle drill template from M6, executed as a small state machine (a sequence of steps with completion conditions). Rules choose; templates sequence. Both are data.

### SIM-RUL-02 Rule schema and semantics

```ts
type Rule = {
  id: string; priority: number;
  scope: { roles?: string[]; echelons?: string[]; tags?: string[] };   // which units it applies to
  wakeOn: FactKey[];                 // facts whose change can make it true
  when: Expr;                        // SIM-RUL-03
  then: Action[];                    // commands, as in SIM-KRN-05
  cooldownTicks?: number; once?: boolean;
  explainKey: string;                // i18n key for the inspector
};
```

Semantics: at the rule engine's row in the system table, for each unit in ascending stable-id order, evaluate applicable rules in (priority descending, rule id ascending) order; the first whose condition holds fires. Its actions become commands in the queue and take effect through the normal delay path. Nothing a rule does is visible to another rule in the same tick. There is no chaining and therefore no fixed point to compute and no order ambiguity.

**Applies.** `domain` schema and `sim` engine, M11 work packages 1 and 2.

**Pitfalls.** "First match" hides lower rules permanently if a high rule's condition is too broad; the editor should warn about unreachable rules (a rule whose scope and condition are implied by a higher one is detectable for simple conditions).

### SIM-RUL-03 Expression format and its safety

**Pattern.** A typed expression tree in JSON with a closed operator set:

```ts
type Expr =
  | { op: 'and' | 'or'; args: Expr[] } | { op: 'not'; arg: Expr }
  | { op: 'lt' | 'le' | 'eq' | 'ge' | 'gt'; left: Term; right: Term }
  | { op: 'in'; left: Term; set: (string | number)[] };
type Term = { fact: FactKey } | { const: number; unit: UnitId } | { const: string };
```

Facts come from a catalogue with a type and unit per key, computed only from the side's picture and own state (which puts rule decisions under the blind-change test). Values are integers. An unknown fact makes its comparison false, and the explanation records "unknown".

**Why not JsonLogic as is.** It is a reasonable model and its JavaScript library is current at 2.0.5 [V], but it resolves `var` paths against arbitrary data, has had a prototype-pollution defect in its operator lookup (CVE-2021-4329, fixed in 2.0.1) [V, secondary source], includes operators for calling methods on data [M], uses JavaScript's loose equality and floating-point arithmetic [M], and has no types or units. A closed tree validated by Zod, with fact keys checked against the catalogue, has none of these surfaces. Borrow its shape, not its evaluator.

**Safety rules.** No path strings evaluated against objects; lookups go through a `Map` built from the catalogue. Depth and node-count limits at load. Expressions compile once to closures; no `eval` or `new Function` (the content security policy forbids them anyway).

**Test.** Unit tests per operator (planned); a property test that the compiled closure and a naive tree-walking interpreter agree on random expressions and facts.

### SIM-RUL-04 Explanations

**Pattern.** When a rule fires, log a derived record: unit, rule id, rule content hash, and the facts read with their values. That answers "which rule fired and why". "Why not rule X" is answered on demand in the inspector by re-evaluating from the snapshot and picture at that tick, which is cheap and pure; it is not logged for every rule and tick.

### SIM-RUL-05 Cost and indexing

The M11 gate is 200 rules over 100 units in 0.5 ms: 20,000 evaluations at 25 ns each [A]. A compiled five-node condition costs roughly that much [my estimate; measure at M11], so naive evaluation has no margin. Three steps, in order:

1. **Scope index.** At load, bucket rules by role, echelon and tag. A unit then sees perhaps 10 to 20 rules, not 200. This is exact.
2. **Wake index.** Each rule lists the facts that can make it true. A unit is evaluated only when one of its facts changed this tick (a dirty bit set by the perception reducer or by own-state changes) or a cooldown expired. Most ticks, most units are clean. This is exact if `wakeOn` is derived from the expression automatically, not written by hand.
3. **Shared facts.** Aggregate facts ("range to nearest known threat") are computed once per unit per tick from the spatial grid and cached for all rules.

A declared evaluation period (every k ticks) is a fourth option but changes results, so it would be a named assumption.

**When Rete would pay.** Rete indexes joins between fact types and keeps partial matches between cycles [M]. It pays when conditions join several fact collections with many members each and the fact base changes slowly, for example hundreds of rules of the form "some track of type T within range R of some unit of group G". Here such joins are pre-computed as aggregate facts, each condition reads one unit's facts, and chaining is excluded, so Rete's machinery would add state to snapshot and nothing to gain.

**Test.** Differential: indexed evaluation against naive evaluation of all rules for all units, byte-identical decisions on random scenarios.

---

## 8. State machines for application workflows

### SIM-WFL-01 Run lifecycle as a reducer

**Pattern.** A discriminated union and a pure transition function that returns the next state and a list of effects as data.

```ts
type RunState =
  | { s: 'idle' } | { s: 'loading'; runId: string }
  | { s: 'ready'; tick: number }
  | { s: 'running'; tick: number; speed: number; stopAt?: number }   // stopAt = turn-based
  | { s: 'pausing'; tick: number } | { s: 'paused'; tick: number; why: 'user' | 'turn' | 'ruling' }
  | { s: 'finished'; tick: number } | { s: 'failed'; error: string };
type Effect = { post: WorkerCommand } | { persist: 'run' };
function transition(st: RunState, ev: RunEvent): { state: RunState; effects: Effect[] };
```

Turn-based mode is `running` with `stopAt`; a manual ruling (M10) is `paused` with `why: 'ruling'`. A `switch` with a `never` check makes a missing case a compile error. The same transitions are also exported as a table (`from`, `event`, `to`) for tests and documentation.

**Applies.** `app:entities/run` M9.

### SIM-WFL-02 XState 5 or hand-written

| | Hand-written reducer | XState 5 |
|---|---|---|
| Version risk | None | `latest` is 5.33.5; 6.0.0 is at beta 12 [V], so an API change is coming |
| Size and cost | A few hundred lines | About 15 KB minified according to one secondary article [V, not an official figure; gzipped size unverified]; negligible run-time cost for machines this small [my judgement] |
| Hierarchy, parallel regions, history, delays, invoked actors | By hand | Built in |
| Workflow defined as data in a doctrine pack | Natural: the table is the data | Machines are configuration, but guards and actions are code references |
| Path generation for tests | A 30-line breadth-first search over the table | `xstate/graph`: `getShortestPaths`, `getSimplePaths`, `createTestModel` [V] |

**Recommendation.** Hand-written reducers for both the run lifecycle (M9) and the guided workflow (M6). The run lifecycle has about eight states and no hierarchy. The troop-leading workflow must be data in the doctrine pack (M6 work package 1), which a table-driven reducer gives directly. Revisit XState only if a workflow needs parallel regions or history states, and then pin 5.x.

### SIM-WFL-03 The worker is the authority on time

**Pattern.** The window's state machine is optimistic and the worker confirms: `running → pausing` on the user's click, `pausing → paused(tick)` on the worker's acknowledgement carrying the tick. Orders given while paused are logged at the acknowledged tick. The window never invents a tick number.

**Test.** A property test with a fake worker that delays and reorders acknowledgements: the state never shows `paused` at a tick the worker did not report.

### SIM-WFL-04 Model-based tests from the table

**Pattern.** Two layers. (1) Coverage: generate the shortest path to every state and across every transition from the table; run each against the reducer, and a handful through Playwright by mouse and by touch. (2) Random: fast-check commands (`check`, `run`, `toString`; `fc.commands`; `modelRun` or `asyncModelRun`) drive long random event sequences, including invalid events, against a simple model; a failure is replayed from the reported seed, path and `replayPath` [V].

This is what "the state machine never reaches an undefined state" (M6 property) means in practice.

---

## 9. Undo, redo and editing

### SIM-EDT-01 Commands for intent, patches for inversion

**Pattern.** Every edit is a serialisable command applied by a pure function. The inverse is not hand-written: the command is applied inside Immer's `produceWithPatches`, which returns the patches and the inverse patches [M; Immer `latest` is 11.1.21 [V]]. The undo stack stores `{command, inversePatches}`; redo re-applies the command.

| Approach | For | Against |
|---|---|---|
| Hand-written inverse commands | Compact | Every command needs a correct inverse; a steady source of bugs |
| Full snapshots | Trivial | Memory; no record of intent |
| Patches only (Immer, JSON Patch RFC 6902) | Automatic inverse; structural sharing keeps memory small | No intent: cannot be replayed on a different document |
| Commands plus generated inverse patches | Intent for recording and replay (M4 golden, M14 tactics); correct undo for free | Two representations to keep |

**Applies.** `app:entities/scenario` M3; reused by the M4 scripted-session golden and the M14 recorder.

**Pitfalls.** Patch paths use array indices, which are fragile when arrays reorder. Store collections as records keyed by id plus an explicit order array. Immer freezes results in development; keep large typed arrays out of the document (terrain never lives in it).

### SIM-EDT-02 Coalescing

**Pattern.** A drag keeps a transient preview outside history and commits one command on release. Where intermediate commands are useful (live validation), coalesce by gesture id: the new command replaces the top entry's command while the top entry keeps its original inverse patches.

**Test.** A drag of 200 pointer moves produces one undo step, and undoing it restores the pre-drag bytes.

### SIM-EDT-03 Stable ids and undo

**Pattern.** Ids come from a counter in the document (build plan). The command records the id it allocated, so replaying a command script reproduces ids.

**A decision to record.** If undo restores bytes exactly (M3 property), it also rolls the counter back, and the next creation reuses the id of the undone entity. That is safe only while nothing outside the undo stack has captured the id. Runs and tactics therefore pin the scenario's content hash, so a reference to "unit 17" can never silently bind to a different unit 17. The alternative, a counter that never rolls back, breaks the byte-exact undo property.

### SIM-EDT-04 Byte-stable saves

**Pattern.** The scenario writer is the canonical writer of SIM-LOG-03 with indentation. Geographic coordinates are integers: store latitude and longitude in units of 10^-8 degree (1.1 mm of latitude [A]); 10^-7 degree is 1.1 cm, which does not leave room under the 1 cm round-trip requirement at M4. Values fit below 2^53.

**Test.** Save, load, save gives identical bytes (planned). Load on Windows, save on Linux, compare.

### SIM-EDT-05 Migrations

**Pattern.** `migrate[n]` is a pure function from version n to n+1. Loading runs the chain, then the schema parse. Saving always writes the current version. Rules: forward only; a newer file is refused with a clear message; the pre-migration file is kept as a backup; a migration allocates ids only from the document's counter and reads no clock.

**Test.** One frozen fixture per released version, never regenerated; each migrates to the current version and matches a golden canonical file. A property test that migration is deterministic (twice gives the same bytes).

---

## 10. Verification and validation practice

### SIM-VV-01 Vocabulary for the documents

Verification asks whether the code implements the stated model; validation asks whether the model is accurate enough for an intended use; accreditation is the official decision by the using organisation that a model and its data are acceptable for a specific purpose [M: Sargent; US defence VV&A usage]. Sargent's framework adds conceptual-model validity and data validity as separate items [M]. The software can produce verification evidence and package validation evidence; accreditation is the owner's act and the tool must never imply it.

### SIM-VV-02 A credibility record, not a score

NASA-STD-7009 assesses credibility by separate factors, each on a level scale, and requires that uncertainty and limitations be reported with results [V for the reporting requirement; 7009B approved 5 March 2024]. Revision A used eight factors (verification, validation, input pedigree, results uncertainty, results robustness, use history, management, people qualifications) at levels 0 to 4 [M]; I could not confirm today whether 7009B keeps that list.

**Pattern.** Borrow the structure, not the numbers: a per-run record with one line per factor the software can evidence (test-suite version and result; placeholder counts by status; whether intervals and a sensitivity run exist) and "not assessed" for the rest. No single combined score. It extends the assumptions panel (accuracy file section 12).

### SIM-VV-03 Invariants in a checked build

**Pattern.** Conservation and range rules are a list of named predicates run every tick in a checked build: counts conserved, stocks non-negative, displacement within maximum speed, no duplicate random address (SIM-RNG-02), integer ranges (SIM-DET-04), every derived record has a cause. The checked build is used in tests and behind a `--verify` flag of the runner.

**Test.** The digest with checks on equals the digest with checks off, so the checks are proven not to perturb the run.

### SIM-VV-04 Metamorphic relations for the kernel

Beyond the build plan's list: slot permutation (SIM-KRN-10); adding an isolated entity leaves every other entity's records unchanged; a no-op command changes only its own log line; split run (snapshot at k, restore, continue) equals the whole run; caches off equals caches on; any worker count, chunk size, speed factor or pause pattern gives the same digest; translating terrain and entities by whole cells translates the results. Each relation is one fast-check property over generated small scenarios.

### SIM-VV-05 Differential testing against a reference kernel

**Pattern.** A second kernel in `sim/testing`, written for obviousness: arrays of objects, all pairs with no spatial index, no caches, no reuse, the same module calls and the same canonical log writer. On fixtures of up to about 50 entities, its log must equal the fast kernel's byte for byte.

This is where each optimisation in the performance file (range cull, group reject, reuse, one walk for both directions) is proven to change nothing, and where the declared schedule (PA-6) is shown to be the only one that does.

### SIM-VV-06 Golden digests in practice

Store, per fixture: the run digest, the segment digests and the per-tick state hashes. A changed digest needs a written reason (build plan); a tool prints the first differing tick and record between two runs so the reason can be found. Run goldens on the full matrix, plus `--jitless` (SIM-DET-01).

### SIM-VV-07 Property-based and model-based tests

fast-check 4.11.0 is the plan's choice. Practice: fix the seed in pull-request runs and log it; run a nightly job with a fresh seed and a larger run count; commit every counterexample as a named regression case. Use the command model (SIM-WFL-04) for the kernel's public interface too: issue command, step, snapshot, restore, branch, against a small reference model.

### SIM-VV-08 Mutation testing

**Pattern.** Stryker (`latest` 10.1.1 [V]) nightly on small pure modules only: `detmath`, the canonical writer, comparators and tie-breaks, the statistics module, the contract kit. A surviving mutant in a comparator is a determinism defect waiting to happen. I did not verify Stryker's runner support for Vitest 5 today; check it at M0 before committing to it.

### SIM-VV-09 Telling the user

Fixed wording and banners are in the build plan. Software additions: every number shown from a batch is a value object that carries its interval, run count and assumption hash, so a chart component cannot render a bare number; exports refuse to render without the banner fields.

---

## 11. Monte Carlo and output analysis as software

### SIM-MC-01 Result records and exact aggregation

**Pattern.** Each run writes one fixed-layout integer record (counts, times in milliseconds, flags including "censored") into slot r of the batch result array. Aggregates are integer sums, integer sums of squares (BigInt at aggregation time; not a hot path) and fixed-bin integer histograms. Integer addition is associative and commutative, so the result is independent of worker count and completion order by construction, with no ordering rule to get wrong.

**Pitfalls.** Welford's online mean and variance [M] is fine for a live convergence chart, but its merged form is floating-point and not associative; use it for display only, fed in index order. A t-digest [M] is approximate and its result depends on insertion and merge order; do not use it for anything digested.

**Applies.** `sim` statistics M13 work packages 2 and 3.

### SIM-MC-02 What the batch digest covers

**Pattern.** The batch digest (M13 golden) covers the batch manifest, the per-run digests and the integer aggregates. Intervals and other derived statistics are computed from the aggregates for display. Compute them with `detmath` anyway, so two machines print the same report, but keep them outside the digest so that a change to an interval method does not invalidate stored batches.

### SIM-MC-03 Deterministic stopping (C8)

**Pattern.** The stop rule is a pure function of the result records 0 to n − 1, evaluated only at fixed checkpoints (n = 100, 150, 200, ...). The batch result is defined as the prefix up to the first checkpoint that satisfies the rule. Workers may have finished runs beyond it; those are discarded, not included.

**Why.** If the rule looked at "runs completed so far", six workers and one worker would stop at different counts and report different numbers, breaking the M13 property test.

**Cost.** Wasted work is at most one checkpoint interval plus the worker count.

### SIM-MC-04 Intervals

| Quantity | Method | Notes |
|---|---|---|
| Share | Wilson score interval (build plan) | Needs only a square root, so it is exact-subset arithmetic |
| Share, cross-check | Agresti-Coull (add z^2/2 successes and z^2/2 failures, then the simple formula) | Slightly wider; a useful test oracle for the Wilson code [M] |
| Mean | Student t on the replications | Quantiles from a committed table |
| Percentile | Order-statistic interval: the interval between two ranks from the binomial distribution; for a median of 500 runs, ranks 228 to 273 [A] | Distribution-free, exact, no resampling |
| Anything else | Seeded bootstrap, percentile method, 2,000 resamples | Draws addressed as (batch seed, purpose "bootstrap", statistic id, resample, index) |

Brown, Cai and DasGupta's comparison is the usual reference for preferring Wilson at small n [M]. The order-statistic interval is a cheaper default for percentiles than the bootstrap the build plan names; keep the bootstrap for statistics with no closed form.

**Test.** Textbook cases (planned); a coverage simulation as a nightly test: draw 10,000 synthetic samples from a known distribution and check that each interval covers the truth at close to the nominal rate.

### SIM-MC-05 Sequential stopping caveat

Stopping when the observed half-width first falls below a target gives intervals that cover less often than stated, most at small n; the rule is valid asymptotically as the target shrinks [M: Glynn and Whitt 1992; Law's textbook]. The build plan's minimum of 100 runs and the checkpoints above limit the effect. Report "stopped by rule at n = ..." with the result, and let the coverage simulation (SIM-MC-04) include the stop rule so its real coverage is measured, not assumed.

### SIM-MC-06 Paired comparison

**Pattern.** With common random numbers, analyse per-replication differences D = A − B: a t interval on the mean of D for numeric measures; for shares, D takes values −1, 0, 1 and the interval is on its mean. Show the variance ratio of SIM-RNG-07 so the user sees whether pairing helped. For more than two alternatives, use all pairwise intervals with a Bonferroni adjustment; it is valid under common random numbers and simple to explain.

**Ranking and selection.** Procedures that pick the best alternative with a stated probability exist: two-stage indifference-zone procedures (Rinott), fully sequential ones that exploit common random numbers (Kim and Nelson), and budget allocation (OCBA) [M]. The build plan's rule is that charts never declare a winner, so these are not needed for two to four courses of action. They become relevant only if the owner later wants automated screening of many variants.

### SIM-MC-07 Sensitivity designs and their cost

Costs for k = 38 parameters, the platoon fixture at 3.6 s per run and 6 workers (build plan figures; arithmetic mine). On the 4 to 6 core target machine recorded in project memory, 3 to 5 workers multiply these times by 2 to 1.2 (SIM-OWN-03).

| Design | Points | Runs at 20 seeds | Wall time | Gives |
|---|---|---|---|---|
| One at a time, low and high | 2k + 1 = 77 | 1,540 | 15 min | Tornado chart; no interactions |
| Morris, r = 10 | r(k + 1) = 390 | 7,800 | 78 min | Ranking plus a signal of interaction or non-linearity |
| Latin hypercube, 10 per parameter | 380 | 7,600 | 76 min | Space-filling sample for scatter plots and regression |
| Sobol indices, N = 1,024 | N(k + 2) = 40,960 | 819,200 | 137 hours | First-order and total indices; not affordable at k = 38 |
| Sobol after screening to k = 8 | 10,240 | 204,800 | 34 hours; 1.7 hours at one seed per point | Indices for the parameters that matter |

**Pattern.** Screen with Morris, then spend on the survivors. Designs are generated deterministically: Morris trajectories and Latin hypercube permutations from addressed draws; Sobol points from committed direction numbers with integer xor [M: Joe and Kuo]. Parameter values are integer steps within each row's range column. All design points share replication seeds (SIM-RNG-06).

**Pitfalls.** Variance-based indices on a stochastic model need either replications at each point or the seed treated as a factor; with one common seed per point the indices describe that seed's response surface only. Say which on the chart.

### SIM-MC-08 Two kinds of spread

**Pattern.** A nested design, P parameter sets by S seeds (build plan), stored as a P × S table. Present: one distribution per parameter set drawn together (a family of curves), and a decomposition by the law of total variance: within-set variance (chance) is the mean over sets of the seed variance; between-set variance (parameter doubt) is the variance of the set means minus the within-set variance divided by S, floored at zero [M: one-way random-effects estimate]. Using the same seeds across parameter sets sharpens the between-set comparison.

**Pitfalls.** The between-set figure reflects the ranges in the table's range column, which are placeholders too. The chart must say so.

---

## 12. Recording and reuse

### SIM-REC-01 A tactic is a command script with symbols

**Pattern.** The recorder taps the editor's command stream (SIM-EDT-01), keeps the relevant commands, replaces entity ids with local symbols (`$element1`), and expresses positions in an anchor frame. Applying a tactic binds symbols to units in the target scenario, transforms positions, allocates new ids from the target's counter and submits ordinary commands, so undo, validation and logging need nothing new.

**Applies.** `domain` tactic schema and `app:features/record-tactic`, M14.

### SIM-REC-02 Anchoring

| Method | How | Use |
|---|---|---|
| Two-point similarity | Source anchors A0, A1 and target anchors B0, B1 define translate, rotate and optional scale | Default. Scale locked to 1 unless the user unlocks it |
| Feature-relative | Steps are stored relative to named control measures ("300 m short of the objective along the axis, 50 m left") and re-bound to the target's measures | Most robust; needs the tactic to name its measures |
| Three or more points, affine | Least-squares fit | Avoid: it introduces shear, which has no meaning for a formation |

The two-point transform needs no trigonometry. Treat UTM points as complex numbers: `p' = B0 + (p − A0) × (B1 − B0) / (A1 − A0)`. With integer millimetres this is integer multiplications and one division, rounded once at the end; for a rigid transform, normalise the ratio with an integer square root. When source and target anchors are equal the ratio is exactly 1, so "record then apply on the same anchors reproduces the commands" (M14 property) holds exactly, not approximately.

**Pitfalls.** Products of millimetre coordinates exceed 2^53 over a few kilometres; subtract the anchor first and use the 16-bit split of SIM-DET-04, or BigInt (this is not a hot path). Mirroring (left and right swapped) is a separate explicit option, never inferred.

### SIM-REC-03 Re-validation

**Pattern.** A transformed step is a proposal. Validators then run: inside the pack; passable for the unit's movement type; routes are re-planned between transformed waypoints with the M5 router, never copied vertex by vertex; timings recomputed; and predicates the tactic declared ("support position has a sight line to the objective") re-checked with the M2 kernel. Where a position fails, a deterministic spiral search proposes the nearest cell that passes. The result is a per-step report: kept, adjusted (with distance) or failed. The user confirms.

**Test.** Apply a recorded tactic to a second area in an end-to-end test (planned) and assert that the report lists every adjusted step.

### SIM-REC-04 Live capture

**Options.** (a) `canvas.captureStream()` on the map canvas into `MediaRecorder`: no permission prompt and no operating-system picker, but HTML overlays are not included [M]. (b) `getDisplayMedia` with `session.setDisplayMediaRequestHandler` in the main process: captures the whole window; on Linux with PipeWire, `desktopCapturer.getSources` returns a single source and the system picker is involved, and the request can fail if the user cancels [V].

**Recommendation.** Option (a) for the map with overlays composited onto a recording canvas, falling back to (b) for whole-window capture. Test (b) on the target Linux desktop at M12; Wayland behaviour is the risk.

### SIM-REC-05 Codecs in Electron 45

| Codec | Status | Licence | Use |
|---|---|---|---|
| VP9 in WebM | Software encoder bundled with Chromium; long supported by `MediaRecorder` [M] | Royalty-free | Default |
| AV1 | Encoding through WebCodecs is well supported on desktop browsers but compute-heavy [V] | Royalty-free | Optional, for small files |
| H.264 in MP4 | Electron builds with proprietary codecs enabled [V]; `MediaRecorder` gained MP4 muxing in Chrome 126 [V]. Encoder availability can depend on the operating system and hardware [M] | Patented; MDN advises reviewing use with legal counsel [V] | Offer only if a run-time check passes and the owner accepts the licence position. It is the format that opens everywhere |
| HEVC | Only where the operating system provides it; Windows and macOS first [V] | Patented | Do not use |

Nothing here needs the network. I could not confirm from a primary source exactly which strings `MediaRecorder.isTypeSupported` and `VideoEncoder.isConfigSupported` accept in Electron 45 on Windows and Linux. The M12 task "the clip codec is checked for offline availability" should be a test that calls both in the packaged app on both systems and records the answers. Because ffmpeg is a separate shared library in Electron [V], an installation can swap in a build without the proprietary codecs; the app must not assume H.264 exists.

### SIM-REC-06 Rendered video from replay

**Pattern.** Not real time. For frame i: set replay time to i / fps; wait until the map reports it is fully rendered; wrap the canvas in a `VideoFrame` with timestamp i × 10^6 / fps microseconds; encode with `VideoEncoder`; mux. Mediabunny is a zero-dependency TypeScript muxer for MP4 and WebM that drives WebCodecs, under MPL-2.0 [V]; check that licence against the project's licence policy at M12.

**What can be promised.** The frame sequence is a pure function of the run and the camera script: the same frames in the same order on any machine, however slow. The encoded bytes are not reproducible across machines (encoder threads, hardware paths, GPU rasterisation), so do not put a video file under a golden hash.

**Pitfalls.** Reading a WebGL canvas after the frame has been presented needs the drawing buffer preserved or the read done inside the render callback [M; confirm the option name in MapLibre 6]. Tiles and symbols must be loaded before each grab, or frames differ between runs.

**Test.** Frame count and timestamps equal the script; a hash of the raw pixels of frame 0 from two runs on the same machine is equal.

---

## 13. Geospatial correctness in software

### SIM-GEO-01 MGRS and UTM (C10)

**Pattern.** The pack's forced zone is an internal working grid. The MGRS readout and the MGRS grid overlay are computed from WGS 84 latitude and longitude with the standard zone rules. Otherwise a point east of 24 degrees east in a zone-34 pack would be shown with a zone-34 reference that no other system produces.

Greece lies in zones 34 and 35 and in latitude bands S (32 to 40 degrees north) and T (40 to 48), so four grid zone designators meet inside the country and a pack can straddle a band boundary as well as a zone boundary [A].

Pitfalls to encode as tests [V unless marked]: references are truncated, never rounded (UTM coordinates are rounded); band X is 12 degrees tall; letters I and O are skipped; the Norway and Svalbard zones are irregular; the hemisphere letters N and S collide with band letters in loosely written UTM strings; the 100 km square letters repeat, so a reference without the band is ambiguous [M]; polar areas use a different system and are out of scope.

**Libraries.** `mgrs` 2.2.0 from the proj4js project [V] and Chris Veness's geodesy scripts, which implement Karney's series, accurate to nanometres within 3,900 km of the central meridian [V]. I did not verify today how `mgrs` rounds or what point of a square its parser returns; do not assume, test against a reference set produced by NGA's GEOTRANS or GeographicLib [M]. The `domain` package needs its own small integer-safe implementation or a vendored one, because proj4 stays out of engines.

### SIM-GEO-02 Three kinds of bearing

**Pattern.** `GridBearing`, `TrueBearing` and `MagneticBearing` are distinct branded types over the same binary angle. The only conversions are functions that take the point's grid convergence or the pack's declination.

- Grid convergence varies across a pack: about 0.15 degrees over 20 km east to west at latitude 39 [A]. Use a per-point value (a linear fit across the pack is enough) if readouts are to 0.1 degree.
- Magnetic declination comes from WMM2025, valid until 31 December 2029 [V]. Ship the coefficient file as data, evaluate it in `tools` or `app` (it needs trigonometry, so not in engines), and store in the pack manifest: model name, evaluation date, declination and annual change. Warn when the date in use is outside the model's validity. A WMM2030 file will be needed at the end of 2029, without a code change.
- The high-resolution model is not needed for a readout. Local anomalies are in neither model.

**Test.** Declination at fixed points and dates against the model's published test values; a type-level test that adding a grid bearing to a true bearing does not compile.

### SIM-GEO-03 Forced zones and scale

A pack forced into one zone can extend past its edge. Point scale grows with distance from the central meridian: 0.04 % at 3 degrees (the build plan's figure) and 0.11 % at 4 degrees at latitude 39, which is 21 m in 20 km [A]. The measure tool should report geodesic distance (M1 already tests against geodesic values); engines work in grid millimetres and the pack manifest should record the maximum scale error so that it can sit on the data card.

### SIM-GEO-04 Vertical datums

Heights are ellipsoidal or orthometric, and orthometric heights refer to a geoid model or a national datum. The difference is tens of metres [M], so mixing them is not a subtle error. GeoTIFF files often carry no vertical reference. The builder therefore requires an explicit vertical-datum argument per input, refuses mixtures (build plan) and records the datum. Elevations in imported GPX tracks vary by device; treat them as unreliable when comparing with pack heights.

### SIM-GEO-05 GDAL pipeline and PMTiles (C9)

GDAL 3.13.0 [V] warps, mosaics, contours and cuts tiles, but its PMTiles driver reads and writes vector tiles only, always in Web Mercator [V]. So:

| Product | Pipeline |
|---|---|
| Analysis grids | `gdalwarp` to the forced zone with target-aligned pixels on whole metres (bilinear for elevation, nearest for classes), then our own TypeScript grid-store writer (PA-3) |
| Contours | `gdal_contour` to a vector file, then GDAL's PMTiles driver or tippecanoe |
| Basemap and display elevation | Raster tiling with GDAL (`gdal2tiles` or `gdal raster tile`) to a tile directory or MBTiles, then the `pmtiles convert` tool from the PMTiles project [M for the converter] |

**Pitfalls.** The PMTiles driver is multi-threaded by default (`GDAL_NUM_THREADS`) [V]. Elevation encoded into image tiles must use a lossless format; a lossy one corrupts heights.

### SIM-GEO-06 Reproducible packs

**Pattern.** Two hashes. The inputs hash covers source files and the builder's version and arguments. The content hash is computed over canonical decoded content (tile payloads uncompressed, in tile-id order; grid tiles as integer arrays), not over container bytes. This is the log's "digest over uncompressed bytes" rule applied to packs.

**Why.** Container bytes vary with thread scheduling, compressor versions, embedded time stamps and database page layout. Floating-point resampling can vary with GDAL and PROJ versions and with the processor. Our own writer is integer TypeScript and is reproducible by construction; GDAL's output is an input artefact to it.

**Practice.** Pin GDAL and PROJ by container image digest for the builder; run final writers single-threaded; set `SOURCE_DATE_EPOCH`; sort features before tiling. The build plan's position (equal across the two systems is reported, not required) is right; the content hash makes equality likely where it matters.

**Test.** Build twice on one machine and compare content hashes (required); compare across systems (reported).

### SIM-GEO-07 GeoTIFF import

geotiff 3.0.5 is the plan's choice. Checks to code: pixel-is-area against pixel-is-point (a half-cell shift) [M]; the no-data tag and NaN; the projection must be the pack's UTM zone, read from the GeoKeys, with a refusal that names the `gdalwarp` command to fix it; compression schemes the bundled decoders do not cover fail with a clear message. Floats are quantised to centimetres with one declared rounding rule at import (SIM-DET-04).

**Test.** A fixture per pitfall; a one-cell checkerboard that exposes a half-cell shift.

---

## 14. Adjustments for decisions recorded after the build plan files

The project's stored memory, read today, records decisions that are not in the `build-plan/` files: all ten amendments accepted; a target machine of 4 to 6 cores and 8 GB; Rust and WebAssembly for the hot kernels from their first milestone; embedded SQLite for queryable data, with binary files for logs, tracks and tiles; WebGPU as an optional toggle for analysis and display only. I treat these as background, not as instructions; the main session should confirm them. Their effect on the patterns above:

### SIM-OWN-01 Rust and WebAssembly kernels

- **Reference and fast kernels.** The TypeScript kernel becomes the reference kernel of SIM-VV-05 and the Rust kernel the fast one. Byte-identical logs on the small fixtures are the adoption test, as the performance file already requires for any WebAssembly kernel.
- **Arithmetic.** Rust specifies `+ - * / %`, `sqrt`, casts and comparisons as IEEE-exact, with NaN sign and payload the only non-determinism; contraction into fused multiply-add happens only through an explicit `mul_add` [V: RFC 3514]. The integer-state rule carries over unchanged: no `f32` or `f64` in digested state on the Rust side either.
- **Maths functions.** The RFC says nothing about the precision of `sin` or `cos` [V]. Compiled into the module they give the same bits on every host [M], but not the same bits as a TypeScript `detmath`. Choose one reference: kernels avoid such functions (the integer table and CORDIC patterns port directly), or `detmath` is one Rust crate compiled to WebAssembly and called from TypeScript too.
- **Iteration order.** Rust's default `HashMap` hasher is randomly seeded [M]. Ban `HashMap` and `HashSet` iteration in kernel crates (Clippy's `disallowed_types`); use `BTreeMap` or sorted vectors.
- **WebAssembly-level sources.** Wasmtime's guide names four: host imports, NaN bits, relaxed SIMD, and whether memory growth succeeds [V]. So: no imports beyond `draw` and logging; allocate the maximum memory up front or treat a failed growth as fatal, never as a branch; no relaxed SIMD.
- **Random numbers.** A native 64-bit multiply removes the cost argument against Philox, but the generator must give the same words in TypeScript (reference kernel, tools, re-derivation of logged draws). Keep Threefry-4x32-20 and run both implementations against the same known answers.
- **Threads.** Fixed slots and index-order reduction (performance file section 5) apply to WebAssembly threads as they do to workers. Avoid parallel reductions whose combine order varies with scheduling [M].

**Test.** The digest matrix gains the WebAssembly kernel as a row on every runtime; the differential test of SIM-VV-05 runs on every pull request.

### SIM-OWN-02 SQLite and binary logs

- **SQLite holds derived data only.** A database file's bytes depend on page layout, free pages and library version [M], so it can never be under a digest. Use it for what is queried: the log index (SIM-LOG-08), batch result tables (SIM-MC-01), the run catalogue, the tactics library. Every table must be rebuildable from the canonical files, and a test deletes the database and rebuilds it.
- **A binary log keeps the same design.** Use the deterministic CBOR encoding or fixed-layout records with the envelope, segments and chain of SIM-LOG-02 to -04, and keep a dump tool so that logs still diff as text. The brief for this research says "text log" and memory says "binary"; settle it in the M8 plan.
- **Queries that feed results.** Always `ORDER BY` a unique key; aggregate integers only (a sum over floating-point rows depends on row order); use `STRICT` tables.
- **Access.** `node:sqlite` is a release candidate in Node 24.24.0 and is synchronous [V]. It would serve the main process, the utility process and the command-line runner, not renderer workers. I did not verify that Electron 45 exposes it unchanged. The alternatives are a native module that must be rebuilt for each Electron version, or SQLite compiled to WebAssembly [M].

### SIM-OWN-03 Target machine

With 4 to 6 cores, batch and sensitivity wall times in SIM-MC-07 grow by a factor of 1.2 to 2. The memory costs introduced in this file (three display buffers of about 24 KB; about 28 MB of snapshots per run) are immaterial at 8 GB.

---

## What I could not verify on 9 December 2026

- The exact V8 version in Electron 45 (inferred as 15.6 from Chromium 156).
- Explicit BigCrush coverage of Threefry-2x32 in a primary table; PractRand results for Threefry or Philox.
- The known-answer vectors against the Random123 file itself (my implementations reproduce the values I quoted from memory).
- XState 5 bundle size from an official source; anything about the XState 6 release date.
- Which recording MIME types and encoder configurations Electron 45 accepts on Windows and Linux.
- The factor list of NASA-STD-7009B (only its date and a glossary summary were read).
- Rounding and parsing behaviour of the `mgrs` 2.2.0 package; the JavaScript port status of GeographicLib.
- Whether a GDAL 3.14 has been released (only 3.13.0 was found); the first version with `gdal raster tile`.
- Stryker 10 with Vitest 5; Immer 11's patch API (described from earlier versions).
- Unity DOTS cross-platform determinism; the ShadowRealm proposal; current PCG and xoshiro PractRand reports.
- Whether Electron 45 exposes `node:sqlite`; which SQLite version Node 24 bundles; how Rust's maths functions are implemented on the WebAssembly target.
- The decisions in section 14 come from stored project memory, not from the build plan files; confirm them with the owner's record.
- The ESLint selectors in SIM-DET-02 were not run.
- Everything marked [M].

## Sources

Opened on 9 December 2026 (some as stored copies):

- [Whose maths is it? (stdlib)](https://dev.to/stdlib/whose-maths-is-it-knc): exact and approximated `Math` members; V8's sources of maths code by version; reported differences.
- [bounce issue 8: simulation diverges between JS engines](https://codeberg.org/perplexdotgg/bounce/issues/8): Node 20 against Chrome 149; deterministic `sin`, `cos`, `atan` replacements.
- [Random123 repository](https://github.com/DEShawResearch/random123): generators, TestU01 statement, known-answer tests.
- [Random123 1.09 documentation, counter-based generators](https://www.thesalmons.org/john/random123/releases/1.09/docs/CBRNG.html): keys from application variables; safety margin in default rounds.
- [Parallel random numbers: as easy as 1, 2, 3 (copy)](https://users.cs.utah.edu/~hari/teaching/bigdata/random123sc11.pdf): Crush-resistant round counts; key and counter usage; the reuse warning.
- [Squares: a fast counter-based RNG](https://arxiv.org/abs/2004.06278v6) and its [PDF](https://arxiv.org/pdf/2004.06278): rounds, tests, key requirements.
- npm dist-tags for [xstate](https://registry.npmjs.org/-/package/xstate/dist-tags), [immer](https://registry.npmjs.org/-/package/immer/dist-tags), [@stryker-mutator/core](https://registry.npmjs.org/-/package/@stryker-mutator/core/dist-tags), [mgrs](https://registry.npmjs.org/-/package/mgrs/dist-tags), [json-logic-js](https://registry.npmjs.org/-/package/json-logic-js/dist-tags).
- [Stately: graph and paths](https://stately.ai/docs/xstate-graph): `xstate/graph`, path functions, `createTestModel`.
- [XState v5 state machines in 2026 (secondary)](https://blog.codercops.com/blog/xstate-v5-state-machines-ui-2026): the 15 KB figure.
- [fast-check: model-based testing](https://fast-check.dev/docs/advanced/model-based-testing/): commands, runners, replay.
- [Box2D: Determinism](https://box2d.org/posts/2024/08/determinism/): contraction off, own trigonometry, ordered merge, hash test.
- [Factorio Friday Facts 340: Deep desyncs](https://factorio.com/blog/post/fff-340): iteration order and unsaved derived state.
- [ASAM OSI 3.6.0, SensorView](https://opensimulationinterface.github.io/osi-antora-generator/asamosi/V3.6.0/gen/structosi3_1_1SensorView.html): ground truth, sensor view, sensor data.
- [Wasm 3.0 announcement](https://webassembly.org/news/2025-09-17-wasm-3.0/): deterministic profile, relaxed SIMD.
- [NASA-STD-7009B glossary entry (Validas)](https://www.validas.de/resources/glossary/nasa-std-7009b): date and summary. The standard itself: [NASA-STD-7009B](https://standards.nasa.gov/sites/default/files/standards/NASA/B/1/NASA-STD-7009B-Final-3-5-2024.pdf) (found, not read).
- [CVE-2021-4329 summary (Wiz)](https://www.wiz.io/vulnerability-database/cve/cve-2021-4329): json-logic-js; the page is machine-written and internally inconsistent, so confirm against the national vulnerability database.
- [GDAL 3.13.0 release announcement](https://lists.osgeo.org/pipermail/gdal-dev/2026-May/061612.html) and the [GDAL PMTiles driver](https://gdal.org/en/stable/drivers/vector/pmtiles.html).
- [Movable Type: UTM and MGRS](https://movable-type.co.uk/scripts/latlong-utm-mgrs.html): truncation, bands, exceptions, Karney accuracy.
- [WMM2025 and WMMHR2025 (CIRES)](https://geomag.colorado.edu/wmm2025-and-wmmhr2025): dates, validity, coefficients, public domain.
- [Electron `build/args/all.gn`](https://github.com/electron/electron/blob/main/build/args/all.gn) and a [mirror of `release.gn`](https://source-hub.etos-pro.ru/Electron/electron/src/branch/main/build/args/release.gn): proprietary codecs, ffmpeg as a shared library.
- [Electron desktopCapturer](https://www.electronjs.org/docs/latest/api/desktop-capturer): display media handler; PipeWire behaviour.
- [Chrome 126 release notes](https://developer.chrome.com/release-notes/126): MP4 muxing in `MediaRecorder`. Intents: [MP4 container](https://groups.google.com/a/chromium.org/g/blink-dev/c/p1OMVj1FrMI), [H.26x updates](https://groups.google.com/a/chromium.org/g/blink-dev/c/YJ1QijNiHeM).
- [MDN: WebCodecs codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection): codec licensing notes; `isConfigSupported`.
- [Mediabunny introduction](https://mediabunny.dev/guide/introduction): scope, licence, WebCodecs use.
- [Node.js 24 `node:sqlite` documentation](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html): stability and API.
- [Rust RFC 3514, float semantics](https://rust-lang.github.io/rfcs/3514-float-semantics.html): exact operations; NaN non-determinism.
- [Wasmtime: deterministic Wasm execution](https://docs.wasmtime.dev/examples-deterministic-wasm-execution.html): sources of non-determinism.
- [typescript-eslint: require-array-sort-compare](https://typescript-eslint.io/rules/require-array-sort-compare): rule exists (search result).

Cited from prior knowledge, not opened today (verify before quoting):

- [RFC 8785, JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785); [RFC 8949, CBOR, section 4.2](https://www.rfc-editor.org/rfc/rfc8949); [RFC 6902, JSON Patch](https://www.rfc-editor.org/rfc/rfc6902).
- [Fix Your Timestep! (Fiedler)](https://gafferongames.com/post/fix_your_timestep/); [V8: Getting things sorted](https://v8.dev/blog/array-sort); [Immer patches](https://immerjs.github.io/immer/patches); [SimPy documentation](https://simpy.readthedocs.io/).
- Zeigler, Praehofer, Kim, *Theory of Modeling and Simulation* (DEVS); the MASON manual; Repast Simphony documentation; IEEE 1278.1 (DIS) and IEEE 1516 (HLA).
- Sargent, "Verification and validation of simulation models" (link in `build-plan/04-sources.md`); Law, *Simulation Modeling and Analysis*; Glynn and Whitt, "The asymptotic validity of sequential stopping rules for stochastic simulations" (1992).
- Brown, Cai, DasGupta, "Interval estimation for a binomial proportion" (2001); Morris (1991); Saltelli et al. (2010) on Sobol index estimators; Joe and Kuo, Sobol direction numbers; Kim and Nelson (2001); Rinott (1978); Welford (1962); Dunning, t-digest.
- Amanatides and Woo, "A fast voxel traversal algorithm for ray tracing" (1987); Lemire, "Fast random integer generation in an interval" (2019); Brown, "Calendar queues" (1988).
- Young, *Versioning in an Event Sourced System*; L'Ecuyer and Simard, TestU01; Doty-Humphrey, PractRand; O'Neill, PCG; Lemire, `testingRNG`.
- NGA GEOTRANS; Karney, GeographicLib; NASA-STD-7009A.

