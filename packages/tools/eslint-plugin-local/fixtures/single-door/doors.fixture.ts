// @path packages/app/src/main/storage/settings-repo.ts
// Fixture of local/single-door: each outside capability has one door.
// @fails local/single-door nodeSqlite
import { DatabaseSync } from 'node:sqlite';
// @fails local/single-door nodeSqlite
export * from 'node:sqlite';
// @fails local/single-door nodeSqlite
export const lazy = await import('node:sqlite');
export { DatabaseSync };

// @path packages/app/src/main/storage/node-sqlite-driver.ts
import { DatabaseSync } from 'node:sqlite';
export { DatabaseSync };

// @path packages/app/src/renderer/widgets/map-canvas/index.ts
// @fails local/single-door maplibre
import maplibre from 'maplibre-gl';
// @fails local/single-door maplibre
import 'maplibre-gl/dist/maplibre-gl.css';
export { maplibre };

// @path packages/app/src/renderer/shared/map-adapter/index.ts
import maplibre from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
export { maplibre };

// @path packages/app/src/ipc-contract/probe.ts
// @fails local/single-door classicZod
import { z } from 'zod';
// @fails local/single-door classicZod
export type { ZodType } from 'zod/v4';
// @fails local/single-door classicZod
export const lazy = await import('zod/v4/classic');
import * as mini from 'zod/mini';
export { mini, z };

// @path packages/app/src/renderer/shared/lib/spawn.ts
// @fails local/single-door worker
export const a = new Worker(new URL('./w.ts', import.meta.url));
// @fails local/single-door worker
export const b = new SharedWorker('w.js');
export const c = new Map();

// @path packages/app/src/renderer/shared/worker-client/index.ts
export const a = new Worker(new URL('./w.ts', import.meta.url));

// @path packages/app/src/renderer/features/plan-route/model.ts
// @fails local/single-door windowBridge
export const a = window.bridge.settingsGet();
// @fails local/single-door windowBridge
export const b = window['bridge'];
// @fails local/single-door windowBridge
export const c = globalThis.bridge;
export const d = window.innerWidth;

// @path packages/app/src/renderer/shared/api/index.ts
export const a = window.bridge.settingsGet();

// @path packages/app/src/main/ipc/handlers/app.ts
// @fails local/single-door ipcMainHandle
ipcMain.handle('app:version', () => '1');
// @fails local/single-door ipcMainHandle
ipcMain.on('app:event', () => undefined);
ipcMain.removeHandler('app:version');

// @path packages/app/src/main/ipc/register.ts
ipcMain.handle('app:version', () => '1');

// @path packages/app/src/main/window.ts
// @fails local/single-door contextBridge
import { contextBridge } from 'electron';
// @fails local/single-door contextBridge
export const a = electron.contextBridge;
import { app } from 'electron';
export { app, contextBridge };

// @path packages/app/src/preload/index.ts
import { contextBridge } from 'electron';
export const a = contextBridge;

// @path packages/app/src/renderer/shared/lib/project.ts
// @fails local/single-door proj4
import proj4 from 'proj4';
// @fails local/single-door proj4
export const lazy = await import('proj4/lib/index.js');
export { proj4 };

// @path packages/tools/src/geo-data/oracle.ts
import proj4 from 'proj4';
export { proj4 };

// @path packages/terrain/src/jobs/los-job.ts
// @fails local/single-door memoryView
export const a = new Int32Array(k.memory.buffer, 64, 4);
// @fails local/single-door memoryView
export const b = new DataView(memory.buffer);
export const c = new Uint8Array(tile.buffer, 0, 4);

// @path packages/terrain/src/memory/views.ts
export const a = new Int32Array(memory.buffer, 64, 4);
