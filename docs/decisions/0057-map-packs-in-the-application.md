---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: owner's card "Build the mapping toolkit into the app?" and message of 24 December 2026; replaces parts of ADR-0044 and ADR-0054 (no DR or PA id)
---
# Ship GDAL inside the application, open zipped packs directly, and design neighbouring packs as one map

## Context and Problem Statement
ADR-0044 put a screen "New pack from files" in the application at M2, with a GDAL that each planner installs. ADR-0054 said that GDAL never ships. A planner on an offline computer then needs a second installation before the first map, and a pack must be unzipped by hand. How does a planner get a map area into the application with the fewest steps?

## Considered Options
- GDAL inside the application.
- Another built-in tool, or our own code, with a similar or better result.
- GDAL installed by the planner, as decided the day before.

## Decision Outcome
Chosen option: "GDAL inside the application", because packs can then be made right after installing, on an offline computer, with one tested version for everyone.

- GDAL ships as programs that main starts, beside the ASAR archive, from M2 (M02-T26 and T27). M2 begins with a check of its size, licences and security. If anything looks wrong, the owner decides again.
- The owner's order if it cannot ship (message of 24 December 2026): another built-in way with a similar or better result, and only then a tool installed separately. In every case "New pack from files" is built, so that maps can still be imported from the planner's files.
- This replaces "GDAL is not bundled; the user installs it" in ADR-0044 and "GDAL is never shipped with the application" in ADR-0054. The rest of both stands: our own builds keep the set of `ci/gdal.lock`, and the command line still accepts a planner's GDAL.
- A zipped pack is opened directly at M2 (M02-T28): it is unpacked once into a library folder, checked and opened. ADR-0045 stands, since a pack is still read as a folder.
- Neighbouring packs shown together as one map are designed and costed in M2 (M02-T29) and shown to the owner. Nothing of it is built before the owner decides.
- LibreOffice, Inkscape and libcdr stay outside the application.

### Consequences
- Good, because no second installation is needed and every planner uses the same version.
- Bad, because the application grows. The set of today is about 63 MB compressed; a smaller build is planned.
- Bad, because a security fix in GDAL or its libraries needs a release of ours.
- Bad, because the set of today cannot ship as it is: it holds GPL and MPL libraries and two open advisories, and GDAL's vector tile writer needs GEOS, which is LGPL (M2 plan section 1.6).

### Confirmation
M02-T27 records size, licences and advisories. `check-installer` (M14) compares every GDAL file with the build manifest. The clean-install run makes a pack and opens a zipped one on a machine with no network and no GDAL.
