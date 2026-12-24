# Changelog

What changed in Miltiadis, for the people who use it and build it.

The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/). Nothing has been released yet.

## [Unreleased]

Version 0.0.0: milestone M0, foundations, and milestone M1, offline map. There is no planning with
forces in the application yet. How to see it: [the M1 demo](docs/demos/M1-demo.md), and before it
[the M0 demo](docs/demos/M0-demo.md).

### Added

The offline map (M1):

- **Terrain packs**: a folder with the map of an area, opened from a library folder or on its own, with
  no network. Hillshade, contours, land cover, roads, water, buildings, place names and the grid, each
  switched on and off. Zoom, turn and tilt by mouse, keyboard and touch. The wheel held down moves the
  map, also while drawing. **Whole map** (`F`) brings the open pack back into view from anywhere.
- **Drawings can be changed**: chosen in the list or on the map, each is lit up and takes a label, a
  colour and new places for its points. A distance lists its legs, each with its own figures and
  removed on its own; a leg starts at the point nearest the pointer, or at a chosen one.
  A point let go near another joins it exactly; a ring shows which one before.
- **The shape of a distance**: straight, curved (`U`) or along the roads of the map (`H`), changed at any
  time without losing a point. `K` bends one leg. `Ctrl` held keeps to angles 15° apart.
- **Labels and texts** have a size, bold, italic, a colour and an outline; a text can be turned.
- **Open terrain pack** says how many packs there are and finds them by a part of their name.
- **Range rings** each have a slider, a label and a coloured area; the mouse wheel resizes the ring
  under it. **Text** (`T`) writes on the map. Icon buttons say their name and key in a tooltip.
- **Shortcuts** (the question mark on the map, `F1` or `?`): a list of every shortcut.
- The reference under the pointer, **go to a position**, and copying a reference from the menu of a place.
- **WGS 84 MGRS, ED50 MGRS or Greek Grid TM87**, with the system named beside every reference.
- **Distance, bearing, area and range rings**. Bearings from grid, true or magnetic north, in degrees and
  mils. The figures and buttons stand in the corner of the map, clear of what is being drawn.
  Every click adds a leg; finish, undo, cancel, add leg and remove have a key each and stand in the menu
  of a right click or a long press.
- A terrain pack builder on the command line (GDAL), for elevation, vector data and optional imagery.
- A message over the map when the files of the open terrain pack stop answering, and one when something
  in the background stops working, with a way to restart or to open the diagnostics.

What a planner saw first (M0):

- A desktop application for Windows and Linux that needs no network and makes no request of any kind.
- A map that moves and zooms by mouse, keyboard and touch.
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
  installing, and since M1 a `.deb` package. They are not signed, and there is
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

- No planning with forces yet. No map data ships with the application: a planner opens a terrain pack.
- Elevation and slope at the pointer are blank until M2. Map sheets, drawn or scanned, cannot be imported
  before M15.
- The points of a finished measurement cannot be dragged.
- ED50 references have not been compared with a printed Greek sheet.
- The benchmarks on the reference laptop are not run yet. They are due before milestone M1 closes.
