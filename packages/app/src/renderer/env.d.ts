/** The version of `packages/app/package.json`, written into the bundle by `electron.vite.config.mjs`. */
declare const __APP_VERSION__: string;
/** The name of a build that is handed out to be tried, such as "Test 5"; empty for none (`ci/installers.sh --name`). */
declare const __BUILD_NAME__: string;

/** SHA-256 of `kernels.wasm`, in lower-case hexadecimal, from the same place. */
declare const __KERNELS_SHA256__: string;

/** Asked by `app/perf-scenarios`, answered by `app/map-host`: `detail` is given the one map. */
interface WindowEventMap {
  'miltiadis:map-request': CustomEvent<
    (map: import('./shared/map-adapter/index.ts').MapAdapter) => void
  >;
  /** The same for the terrain service, answered by `app/open-terrain.ts`. */
  'miltiadis:terrain-request': CustomEvent<
    (terrain: import('./shared/worker-client/index.ts').TerrainClient) => void
  >;
}
