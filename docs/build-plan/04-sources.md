# Sources

Every page below was opened on 9 December 2026 and used in the plan. Some were served from a stored copy, a few days to a few weeks old. Version numbers were read from the live npm registry.

## Versions and platform

- [Electron releases](https://releases.electronjs.org/): Electron 45 ships Chromium 156 and Node 24; versions 43 to 45 are current.
- [Electron support timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines): the latest three stable majors are supported.
- [npm registry dist-tags, for example maplibre-gl](https://registry.npmjs.org/-/package/maplibre-gl/dist-tags): current versions of every package named in the versions table, read from the same endpoint per package.
- [Node.js release index](https://nodejs.org/dist/index.json): Node 24.24 and 26.15 are LTS; their V8 versions.
- [Node.js worker_threads](https://nodejs.org/api/worker_threads.html): workers share `SharedArrayBuffer`; transfer rules; worker pools.
- [Electron protocol API](https://www.electronjs.org/docs/latest/api/protocol): privileged schemes and `protocol.handle`; range support is not documented.
- [Electron utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process): a Node child process with message ports.
- [Electron fuses](https://www.electronjs.org/docs/latest/tutorial/fuses): fuse list and defaults.
- [Electron command-line switches](https://www.electronjs.org/docs/latest/api/command-line-switches): `--force_high_performance_gpu`, `--js-flags`.
- [Electron and the V8 memory cage](https://www.electronjs.org/blog/v8-memory-cage): buffers must be allocated by V8 from Electron 21, which is why arenas are plain shared buffers.
- [V8 v8-internal.h](https://chromium.googlesource.com/v8/v8.git/+/main/include/v8-internal.h): sandbox buffer limit of 32 GB minus 1 byte.
- [V8 v8-array-buffer.h](https://chromium.googlesource.com/v8/v8.git/+/main/include/v8-array-buffer.h): `kMaxByteLength` definition.
- [Browser memory limits](https://textslashplain.com/2020/09/15/browser-memory-limits/): Chromium process and allocation limits.
- [A guide to enable cross-origin isolation](https://web.dev/articles/cross-origin-isolation-guide): headers needed for `SharedArrayBuffer`; workers need them too.
- [VS Code issue 116715](https://github.com/microsoft/vscode/issues/116715): isolation is not possible on `file://`; a custom protocol is the route in Electron.

## Map, symbols, tooling

- [MapLibre GL JS releases](https://github.com/maplibre/maplibre-gl-js/releases): v6 release notes.
- [MapLibre v5 to v6 migration guide](https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/): ESM-only, WebGL2 required, `setWorkerUrl()`.
- [MapLibre CustomLayerInterface](https://maplibre.org/maplibre-gl-js/docs/API/interfaces/CustomLayerInterface/): custom WebGL layers, including terrain hooks.
- [MapLibre large data guide](https://maplibre.org/maplibre-gl-js/docs/guides/large-data/): symbol collision cost; allow-overlap advice.
- [MapLibre GeoJSONSource](https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/): `setData` and `updateData`.
- [MapLibre style specification: glyphs](https://maplibre.org/maplibre-style-spec/glyphs/): local fonts when `glyphs` is omitted, from 5.11.
- [PMTiles for MapLibre](https://docs.protomaps.com/pmtiles/maplibre): protocol registration and elevation sources.
- [PMTiles JavaScript README](https://github.com/protomaps/PMTiles/blob/main/js/README.md): basic use; it does not document custom sources.
- [mil-sym-ts](https://github.com/missioncommand/mil-sym-ts): standards covered, GeoJSON output, Apache-2.0, web and Node packages.
- [Playwright Electron API](https://playwright.dev/docs/api/class-electron): experimental; launch options; no touch option.
- [Playwright Touchscreen](https://playwright.dev/docs/api/class-touchscreen): tap only, and needs `hasTouch`.
- [Steiger](https://github.com/feature-sliced/steiger): beta status, rules and configuration.
- [Vitest browser mode](https://vitest.dev/guide/browser/): providers; version 5.1.2.
- [Vitest features](https://vitest.dev/guide/features.html): `bench` through tinybench.
- [electron-vite guide](https://electron-vite.org/guide/): one config for main, preload and renderer.
- [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/): native compiler; no programmatic API; TypeScript 6 side by side.

## WebAssembly and WebGPU

- [WebAssembly feature status](https://webassembly.org/features/) and its [data file](https://raw.githubusercontent.com/WebAssembly/website/main/features.json): versions for threads, SIMD, relaxed SIMD and memory64 in Chrome and Node.
- [Up to 4GB of memory in WebAssembly](https://v8.dev/blog/4gb-wasm-memory): the 32-bit memory limit.
- [Is Memory64 actually worth using?](https://spidermonkey.dev/blog/2025/01/15/is-memory64-actually-worth-using.html): 10 % to over 100 % slowdown; 16 GB cap.
- [WebGPU implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status): Chromium defaults per platform, including Linux.
- [What's new in WebGPU, Chrome 144](https://developer.chrome.com/blog/new-in-webgpu-144): gradual Linux rollout.

## Determinism and random numbers

- [Whose maths is it?](https://dev.to/stdlib/whose-maths-is-it-knc): `Math` results differ by engine, platform and version; `sqrt` exact since ES2025.
- [ECMA-262, the Math object](https://read262.netlify.app/numbers-and-dates/math-object): implementation-approximated functions; fdlibm recommendation.
- [openSUSE request 1120770](https://build.opensuse.org/request/show/1120770): V8 builds can switch between glibc and fdlibm trigonometry by a build flag, which supports DR-3.
- [Random123](https://github.com/DEShawResearch/random123): Threefry and Philox variants; BigCrush results.
- [Counter-based random number generator](https://en.wikipedia.org/wiki/Counter-based_random_number_generator): definition and use in parallel code.

## Terrain, visibility and movement

- [gdal_viewshed](https://gdal.org/en/stable/programs/gdal_viewshed.html): algorithm, curvature coefficient 6/7, output modes.
- [A comparison of I/O-efficient algorithms for visibility computation on massive grid terrains](https://ar5iv.labs.arxiv.org/html/1810.01946): R3, R2, XDraw and sweep algorithms; cost and accuracy.
- [USGS topographic data quality levels](https://www.usgs.gov/3d-elevation-program/topographic-data-quality-levels-qls): lidar vertical error by quality level.
- [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM): a surface model; under 4 m vertical error at 90 %.
- [Impact of input data (in)accuracy on overestimation of visible area in digital viewshed models](https://peerj.com/articles/4835): visible area by input model.
- [Simulation of the uncertainty of a viewshed](https://cartogis.org/docs/proceedings/archive/auto-carto-10/pdf/simulation-of-the-uncertainty-of-a-viewshed.pdf): probable viewsheds by Monte Carlo over elevation error.
- [Tobler's hiking function](https://en.wikipedia.org/wiki/Tobler%27s_hiking_function): reference speeds and the off-path factor.
- [Improved prediction of hiking speeds using a data driven approach](https://ar5iv.labs.arxiv.org/html/2303.16065): measured error of Tobler, Naismith and Campbell on GPS tracks.
- [NATO ET-148 final report on the Reference Mobility Model](https://www.mtu.edu/cdt/downloadable-materials/et-148-final-report-to-nato.pdf): inputs, outputs and limits of the model.

## Verification and statistics

- [Verification and validation of simulation models](https://www.informs-sim.org/wsc05papers/014.pdf): definitions and validation techniques.
- [Binomial proportion confidence interval](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval): Wilson interval against the normal approximation.
- [Variance reduction](https://en.wikipedia.org/wiki/Variance_reduction): common random numbers and the need to synchronise streams.
- [Morris method](https://en.wikipedia.org/wiki/Morris_method): run count and measures for screening.

## Opened but not usable

- NATO STO report TR-AVT-248 summary: the site returned an error.
- Random123 documentation on Debian sources: blocked to automated readers.
- The live ECMA-262 page at tc39.es: the Math section could not be retrieved; a mirror was used.
