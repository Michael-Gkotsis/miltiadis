---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 3.5, 3.6 and 5.2 (change C7); ADR-0027
---
# Reserve one shared memory of a fixed size, in three classes

## Context and Problem Statement
All terrain workers and the renderer read the same tiles and results. A shared memory that grows detaches or outdates every view on it, and the target machine has 8 GB. How large is the memory, and who decides what lies where?

## Considered Options
- (a) A memory that grows on demand.
- (b) One size for every machine.
- (c) A size chosen at the start from what the machine has, never changed after.

## Decision Outcome
Option (c). The classes are 736, 1,472 and 2,496 MiB with their fixed parts; the machine's memory and the largest shared memory that it granted choose one. When the system refuses the reservation, the next smaller class is tried.

Every offset is generated from one description (`packages/domain/src/layout/terrain-regions.layout.ts`) for TypeScript, Rust and the format page. The memory holds a pool of tiles, a heap for windows and results, the page table and the job board.

### Consequences
- Good, because a range that was checked once stays valid.
- Good, because no offset is written by hand.
- Good, because the pages are only promised by the system: what is never touched costs nothing.
- Bad, because a small machine keeps fewer tiles and reads them again from the disk.
- Bad, because a change of the layout is a new version, which is the owner's to approve.

### Confirmation
[Format page](../formats/memory-layout-v2.md); `pnpm tools layout:gen --check`; `packages/terrain/src/memory/memory.test.ts`.
