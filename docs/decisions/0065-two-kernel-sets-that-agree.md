---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 3.9, 4.17 and 7.2 (IMP-01, IMP-02, IMP-04); ADR-0027
---
# Ship every kernel twice and change to TypeScript when the module fails

## Context and Problem Statement
The kernels are Rust in WebAssembly. A fault in the module, or a machine that cannot start it, must not leave a planner without analysis, and a wrong answer has to be found and repeated.

## Considered Options
- (a) The module alone.
- (b) The module, and a TypeScript twin of every kernel that ships beside it.
- (c) TypeScript alone.

## Decision Outcome
Option (b). Each worker tests its module at the start with known answers. When it cannot start, fails that test or traps three times, all workers go on with the TypeScript twins from the next call. The setting `terrain.kernelSet` chooses a set by hand.

A kernel changes in Rust, in TypeScript and in its vectors together (`pnpm tools kernel:triplets`, a step of `pnpm check`; the owner's card of 24 December 2026). One call can be kept as a file and run again by either set ([format page](../formats/kernel-capture-v1.md)).

### Consequences
- Good, because the twin proves the module right, byte for byte.
- Good, because a change of the set in the middle of a job does not show.
- Bad, because every kernel is written twice.
- Bad, because the twin is slower, 1.2 to 1.8 times in the viewsheds measured.

### Confirmation
`kernel-set.parity.test.ts`, `fallback.test.ts`; `pnpm tools kernel:fuzz`; the terrain journey runs with the TypeScript set.
