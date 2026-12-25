---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: M2 plan section 1.6 (T27); ADR-0057; the owner's messages of 24 December 2026, 19:03 and 19:04 UTC, and the card on Zstandard, 19:29 UTC
---
# Ship our own small build of GDAL, with GEOS as a file that users can replace

## Context and Problem Statement
ADR-0057 puts GDAL into the application so that a planner can make packs from files. The ready-made set holds GPL and MPL parts, network code and libraries with known faults. Which GDAL ships, and on what terms?

## Considered Options
- (a) The ready-made set.
- (b) Our own build from pinned sources, without network code and GPL or MPL parts, with GEOS.
- (c) The same without GEOS (LGPL-2.1), with a writer of vector tiles of our own.
- (d) No GDAL.

## Decision Outcome
Option (b). It adds about 10 MB to an installer. GEOS stands alone in its file so that a user can replace it; its licence text ships and its exact source goes beside the download. The application checks the other files against its build manifest before it starts them, and lets a replaced GEOS through.

JPEG 2000 is left out, because its library has open security findings.

### Consequences
- Good, because both systems make the same sample pack as the full GDAL.
- Good, because it has no code that could open a connection.
- Bad, because Sentinel-2 pictures in JPEG 2000 cannot be read. The application says so.
- Bad, because a security fix in one of its libraries needs a release of ours.
- Open: it has not yet run on real Windows.

### Confirmation
[`ci/gdal-app/README.md`](../../ci/gdal-app/README.md) with licences, sizes and advisories; `pnpm tools licences`; `new-pack.journey`.
