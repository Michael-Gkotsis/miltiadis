---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 3.1 to 3.4 and 9.3 (no DR or PA id)
---
# Make terrain pack v1 a folder of PMTiles archives, identified by a hash of its decoded content

## Context and Problem Statement
ADR-0006 decided that a command-line builder makes terrain packs and that the application only reads them. What is a pack on disk, and how is it told that two packs hold the same terrain?

## Decision Drivers
- The application reads tiles by ranges, without loading a whole archive.
- A pack comes from another person's machine.
- The same inputs should give a pack that can be recognised as the same (SIM-GEO-06).

## Considered Options
- A folder of PMTiles archives with a manifest, identity over decoded tile content.
- A zipped pack.
- Identity over the bytes of the container files.

## Decision Outcome
Chosen option: "a folder of PMTiles archives with a manifest, identity over decoded tile content", because a zipped pack would need stored entries and a second reader for ranged reads, and a hash of the container bytes would change with the deflate of a system or the layout of a directory while the terrain stayed the same.

Display tiles are in Web Mercator, which is what MapLibre draws. The manifest records the pack's one working UTM zone as the frame of M2's analysis grids. `manifest.json` is written last.

### Consequences
- Good, because every archive is read in ranges through one protocol.
- Good, because a changed name or description does not change the identity of a pack.
- Bad, because a pack is moved as a folder, or zipped and unzipped by hand.

### Confirmation
`pnpm tools pack verify` reads every tile and computes every hash again; the builder runs it on its own output. The golden test of the fixture pack holds the hashes of a rebuild (`packages/tools/src/pack/fixture-pack.golden.test.ts`).

## More Information
[Folder and hashes](../formats/terrain-pack-layout-and-hashes.md) and [manifest](../formats/terrain-pack-manifest-v1.md). The analysis grids of ADR-0006 come with M2.
