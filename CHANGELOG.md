# Changelog

What changed in Miltiadis, for the people who use it and build it.

The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/). Nothing has been released yet.

## [Unreleased]

Milestone M0, foundations, version 0.0.0. There is no planning in the application yet: M0 builds the
base that the later milestones stand on. How to see it: [the M0 demo](docs/demos/M0-demo.md).

### Added

What a planner sees:

- A desktop application for Windows and Linux that needs no network and makes no request of any kind.
- An empty map that moves and zooms by mouse, keyboard and touch. North stays up.
- A clear message when the computer cannot draw the map, and a warning when it draws the map without
  graphics acceleration.
- **About and diagnostics** (`Ctrl+Alt+D`, or the version label): the version, the build, the kernels,
  the database and Electron's fuses.
- A **hardware probe**, quick or full, that measures what this computer can do and saves the result.
- A **performance overlay** (`Ctrl+Alt+P`) with frame times. The application remembers whether it is on.
- **Export diagnostics**: one zip file that you can open and read before you pass it on. It holds no
  scenario content.
- An English interface, with the texts kept apart so that other languages can be added.
- For Windows a setup file and a portable zip, for Linux an AppImage, which is one file that needs no
  installing. They are not signed, and there is
  no updater.

The foundations:

- Separate packages for the values (`domain`), the terrain, the simulation, the symbology, the
  application and the tools, with lint rules that hold the direction of imports.
- Engines that give the same result on every computer: integers, a fixed set of `Math` functions,
  and compiled kernels (Rust to WebAssembly) checked against a TypeScript reference and known answers.
- A local database for the catalogue and the settings, with migrations and recovery of a damaged file.
- A locked-down window: a strict content policy, a sandboxed page and nine Electron fuses.
- Checks that guard the code, run on Linux: compilers, lint, tests with a named purpose and a
  budget, end-to-end journeys by mouse and by touch, counter gates, offline tests, licence,
  supply-chain and documentation checks.
- A hardware profile of the reference laptop, and the budgets restated from it.
- Decision records in [docs/decisions](docs/decisions/), and the questions M0 had to answer about the
  platform in the [spike report](docs/spikes/M0-spike-report.md). Eight of those checks stay and run
  when the platform changes; the answers of the others are kept in
  [ADR-0041](docs/decisions/0041-answers-of-the-spikes-deleted-after-m0.md).

### Known limits

- No planning functions yet, and no map data.
- The benchmarks on the reference laptop are not run yet. They are due before milestone M1 closes.
