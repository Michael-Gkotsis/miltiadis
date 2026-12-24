import { expect, test } from 'vitest';
import { createRegisterChannel } from '../register.ts';
import { readBuildManifest, registerAppHandlers } from './app.ts';

const manifest = {
  kind: 'build-manifest',
  schemaVersion: 1,
  appVersion: '0.0.0',
  commit: 'example',
  flavour: 'release',
  electron: '0.0.0',
  node: '0.0.0',
  typescript: '0.0.0',
  rustc: '0.0.0',
  lockHashes: { pnpmLock: '1'.repeat(64), cargoLock: '2'.repeat(64) },
  kernels: { sha256: '3'.repeat(64), bytes: 1, abiVersion: 1, layoutHash: 1, builtOn: 'linux' },
  fuses: { RunAsNode: false },
} as const;

const runtime = { electron: '1', chromium: '2', node: '3', v8: '4', sqlite: '5' };
const installed = {
  catalogueVersion: Promise.resolve(1),
  dataFolder: 'example',
  restart: () => undefined,
};

/** Serves `app:getBuildInfo` over a packaged `build-manifest.json` and returns its answer. */
async function answer(readFile: () => Promise<string>): Promise<unknown> {
  let listener: ((event: never, request: unknown) => Promise<unknown>) | undefined;
  const register = createRegisterChannel({
    ipcMain: {
      handle: (channel, served) => {
        if (channel === 'app:getBuildInfo') listener = served;
      },
    },
    isAllowedSender: () => true,
    report: () => undefined,
    validateResponses: true,
  });
  registerAppHandlers(register, {
    manifest: readBuildManifest(readFile),
    runtime,
    ...installed,
  });
  return listener?.(undefined as never, {});
}

test(
  'app:getBuildInfo answers with the packaged manifest only when its schema accepts it',
  { tags: ['format'] },
  async () => {
    expect(await answer(() => Promise.resolve(JSON.stringify(manifest)))).toEqual({
      ok: true,
      value: { ...manifest, runtime, catalogueVersion: 1, dataFolder: 'example' },
    });
    const refused = { ok: false, error: { code: 'ipc.handler-failed' } };
    const newer = JSON.stringify({ ...manifest, schemaVersion: 2 });
    expect(await answer(() => Promise.resolve(newer))).toMatchObject(refused);
    // A development build has no manifest.
    expect(await answer(() => Promise.reject(new Error('ENOENT')))).toMatchObject(refused);
  },
);
