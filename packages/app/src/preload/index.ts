/**
 * The preload entry: exposes the bridge to the page as `window.bridge` (M0 plan 7.5; STD-SEC-07).
 *
 * @remarks
 * Owns: the only use of `contextBridge`.
 * Does not own: what the bridge holds (`bridge.ts`).
 * Runs in: Electron preload, sandboxed. It is built to one CommonJS file (`out/preload/index.cjs`),
 * because a sandboxed preload cannot be an ES module.
 */
import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { createBridge } from './bridge.ts';

contextBridge.exposeInMainWorld(
  'bridge',
  createBridge(ipcRenderer, (file) => webUtils.getPathForFile(file)),
);
