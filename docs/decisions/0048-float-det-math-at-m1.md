---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 1.5 (change 3), 4.1 and 9.3; SIM-DET-02 and -07 (no DR or PA id)
---
# Port the float functions of det-math from fdlibm at M1, over restricted domains

## Context and Problem Statement
UTM and MGRS in `domain` need sine, arctangent, exponentials and hyperbolics. The engines may call only the exact members of `Math` (ADR-0003), and the build plan had put deterministic math in M2.

## Considered Options
- Move the float half of `det-math` to M1, as ports of fdlibm; keep the integer half in M2.
- Leave all of it in M2.
- Call `Math` for display geodesy.

## Decision Outcome
Chosen option: "the float half at M1, as ports of fdlibm", because the projections cannot be written without it, and one implementation then gives the same numbers in the application and in Node.

The huge-argument reduction of fdlibm is not ported: an argument outside a function's domain (such as `|x| > 1,000,000` for the trigonometric ones) is an `InvariantError('det.domain')`. `atan2`, `sinh`, `asinh` and `atanh` use corrected forms, because fdlibm itself is up to two units in the last place off in them.

### Consequences
- Good, because results do not change with an engine upgrade.
- Bad, because M1 grew by the ports and their vector files.
- The fdlibm notice of Sun Microsystems ships in the third-party notices.

### Confirmation
Known-answer vectors, 2,048 rows a file, within one unit in the last place of the correctly rounded value, and one digest over all outputs that is equal on Node 24 and Node 26 (`det-math.golden.test.ts`, `ci/second-node.sh`); it was also checked once with `--jitless`. The same digest in the Electron renderer and utility process is exit item M01-X02 and is not yet shown.
