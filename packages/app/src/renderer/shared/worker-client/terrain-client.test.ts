import { parsePackManifest, type PackManifest, type Result } from '@miltiadis/domain';
import { aPackManifest } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { serve, type WorkerScope } from '../../../workers/serve.ts';
import { runPoolWorker } from '../../../workers/terrain/pool-end.ts';
import { startService, type ServiceEnd } from '../../../workers/terrain/service-end.ts';
import type { TerrainMessage, TerrainReply } from '../../../workers/terrain-messages.ts';
import gridUrl from '../../../../e2e/fixtures/packs/fixture-tiny.tpack/grid/elevation.tgs?url&inline';
import manifestText from '../../../../e2e/fixtures/packs/fixture-tiny.tpack/manifest.json?raw';
import { createTerrainClient, terrainOpened, type TerrainLayer } from './terrain-client.ts';
import { compileKernels, startTerrainHost } from './terrain-host.ts';

let grid: Promise<Uint8Array<ArrayBuffer>> | undefined;
const readGrid = async (): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await (await fetch(gridUrl)).arrayBuffer());

/** Answers the ranges of the pack's one grid file as main does, for the one mount that is open. */
const get = async (input: unknown, init?: RequestInit): Promise<Response> => {
  if (input !== 'app://bundle/~pack/mounted/grid/elevation.tgs') {
    return new Response(null, { status: 404 });
  }
  const range = new Headers(init?.headers).get('Range') ?? '';
  const [, first = '0', last = '0'] = /^bytes=(\d+)-(\d+)$/.exec(range) ?? [];
  grid ??= readGrid();
  return new Response((await grid).slice(Number(first), Number(last) + 1), { status: 206 });
};

const nextTurn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** A worker on this thread: the entry file without its global scope. */
function inThread(notes: string[]) {
  const inWorker = new Map<string, (event: never) => void>();
  const inWindow = new Map<string, (event: { data: unknown }) => void>();
  const scope = {
    postMessage: (data: unknown) => inWindow.get('message')?.({ data }),
    addEventListener: (type: string, listener: (event: never) => void) =>
      inWorker.set(type, listener),
  } satisfies WorkerScope;
  let service: ServiceEnd | undefined;
  serve<TerrainReply>(scope, async (body) => {
    const message = body as TerrainMessage;
    if (message.kind === 'start-pool') {
      runPoolWorker(message.port, {
        get: get,
        onNote: (source) => notes.push(source),
        pause: nextTurn,
      });
      return { kind: 'pool-started' };
    }
    if (message.kind === 'start-service') {
      const small = { poolBlocks: 64, heapPages: 512 };
      const sizes = { small, target: small, large: small };
      const started = await startService(message, { get: get, sizes });
      if (!started.ok) return { kind: 'failed', code: started.error };
      service = started.value;
      return { kind: 'service-started', engine: service.engine };
    }
    if (service === undefined) throw new Error('not started');
    return { kind: 'answer', value: await service.answer(message) };
  });
  const throwInWorker = (reason: unknown): void => {
    inWorker.get('unhandledrejection')?.({ reason, preventDefault: () => undefined } as never);
  };
  const worker = {
    postMessage: (data: unknown) => inWorker.get('message')?.({ data } as never),
    addEventListener: (type: string, listener: unknown) =>
      void inWindow.set(type, listener as never),
    terminate: () => undefined,
  };
  return { worker, throwInWorker };
}

function aClient() {
  const notes: string[] = [];
  const workers: ReturnType<typeof inThread>[] = [];
  const client = createTerrainClient({
    settings: () => Promise.resolve({ kernelSet: 'ts', memoryClass: 'small' }),
    onFault: (source) => notes.push(source),
    start: (options) =>
      startTerrainHost(options, {
        workers: 2,
        start: () => {
          const made = inThread(notes);
          workers.push(made);
          return made.worker;
        },
      }),
  });
  return { client, notes, workers };
}

function okOf<T>(result: Result<T, { readonly code: string }>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function fixture(): PackManifest {
  const manifest = parsePackManifest(new TextEncoder().encode(manifestText));
  if (!manifest.ok) throw manifest.error;
  return manifest.value;
}

// slow: it reads a real pack through both ends of the messages and calculates in TypeScript.
test(
  'the window gets heights, a sight line and a viewshed layer by layer from the service and its pool, and an answer for a pack without heights',
  { tags: ['format', 'slow'] },
  async () => {
    const { client, notes, workers } = aClient();
    const at = { xMm: 2_000_000, yMm: 2_000_000 };
    await client.openPack({ mountId: 'mapped', manifest: aPackManifest(), patches: [] });
    expect(client.store.getState()).toEqual({ status: 'no-heights' });
    expect(workers).toEqual([]);
    expect(await client.heightsAt([at])).toEqual({
      ok: false,
      error: { code: 'terrain.cancelled' },
    });

    const manifest = fixture();
    await client.openPack({ mountId: 'mounted', manifest, patches: [] });
    expect(client.store.getState()).toMatchObject({
      status: 'ready',
      kernels: 'ts',
      engine: { workers: 2, memoryClass: 'small' },
    });

    const heights = await client.heightsAt([at]);
    const {
      level,
      groundMm: [groundMm],
    } = okOf(heights);
    expect(groundMm).toBeGreaterThan(0);

    const [tile] = okOf(await client.slopeTiles([{ level, col: 0, row: 0 }]));
    expect(tile).toHaveLength(512 * 512);

    const heightsOfEyes = { observerHeightMm: 2000, targetHeightMm: 1000 };
    const rules = { blockMode: 'bare', isCurved: true } as const;
    const b = { xMm: 2_300_000, yMm: 2_100_000 };
    const sight = await client.lineOfSight({ a: at, b, ...heightsOfEyes, ...rules });
    expect(sight.ok && sight.value.lengthMm).toBeGreaterThan(300_000);

    const request = { observer: at, radiusMm: 200_000, ...heightsOfEyes, ...rules };
    const layers: TerrainLayer[] = [];
    const { done } = client.viewshed(request, (layer) => layers.push(layer), { stream: 1 });
    expect(await done).toEqual({ ok: true, value: undefined });
    expect(layers.at(-1)?.isPreview).toBe(false);
    expect(layers.at(-1)?.counts.seen).toBeGreaterThan(0);
    for (const layer of layers) layer.release();
    const usage = await client.usage();
    const work = await client.work();
    expect(work?.tilesLoaded).toBeGreaterThan(0);
    expect(work?.lastView?.nsPerSample).toBeGreaterThan(0);
    expect(usage?.find(({ id }) => id === 'terrain.tiles')?.usedBytes).toBeGreaterThan(0);

    // A pack whose files do not answer, then the first one again.
    await client.openPack({ mountId: 'gone', manifest, patches: [] });
    expect(client.store.getState()).toEqual({ status: 'failed', code: 'terrain.read' });
    const again = client.openPack({ mountId: 'mounted', manifest, patches: [] });
    expect((await client.heightsAt([at])).ok).toBe(false);
    await terrainOpened(client);
    expect(client.store.getState().status).toBe('ready');
    await again;
    expect(await client.heightsAt([at])).toEqual(heights);
    expect(notes).toEqual([]);

    // One worker fails: all end, the question under way has an answer, and the next pack starts new ones.
    const open = client.profile({ a: at, b });
    workers[0]?.throwInWorker(new RangeError('lost'));
    expect(await open).toEqual({ ok: false, error: { code: 'terrain.cancelled' } });
    expect(client.store.getState()).toEqual({ status: 'failed', code: 'worker.fault' });
    expect(notes).toEqual(['worker-rejection']);
    await client.openPack({ mountId: 'mounted', manifest, patches: [] });
    expect(await client.heightsAt([at])).toEqual(heights);
    expect(workers).toHaveLength(6);
  },
);

test(
  'a kernel module that is not the one of the build is not compiled',
  { tags: ['security'] },
  async () => {
    // The smallest module there is: its magic number and version.
    const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    const sha256 = '93a44bbb96c751218e4c00d479e4c14358122a389acca16205b1e4d0dc5f9476';
    await expect(compileKernels(bytes, sha256)).resolves.toBeInstanceOf(WebAssembly.Module);
    await expect(compileKernels(bytes.slice(0, 7), sha256)).rejects.toMatchObject({
      code: 'kernel.digest',
    });
  },
);
