/**
 * The terrain service in the application: one worker holds it and answers the window (M2 plan 2.3, 7.1).
 *
 * @remarks
 * Owns: `startService`: the shared memory, the pool over message channels, and an answer to each question.
 * A viewshed is asked for once and then layer by layer, so that every message is a question or its answer.
 * Does not own: the service (`@miltiadis/terrain`); starting workers (the window).
 * Runs in: Web Worker.
 *
 * INVARIANT: a layer that the window was given stays in the memory until the window releases it or opens
 * another pack; one that the window never fetched is released here when its run is replaced.
 */
import { err, ok, type Result } from '@miltiadis/domain';
import {
  createTerrainService,
  marginsOf,
  packDescriptorOf,
  type PackDescriptor,
  type TerrainError,
  type TerrainPool,
  type TerrainService,
  type ViewshedLayer,
  type ViewshedRun,
} from '@miltiadis/terrain';
import {
  createTerrainMemory,
  MEMORY_CLASSES,
  memoryClassFor,
  type MemoryClass,
  type MemorySizes,
} from '@miltiadis/terrain/kernels';
import type {
  LayerMessage,
  PoolMessage,
  PoolReply,
  TerrainAnswers,
  TerrainEngine,
  TerrainQuestion,
  TerrainStart,
  TerrainWork,
} from '../terrain-messages.ts';
import { packBytes } from './pack-bytes.ts';

type ServiceStart = Extract<TerrainStart, { readonly kind: 'start-service' }>;

/** The running service. */
export interface ServiceEnd {
  readonly engine: TerrainEngine;
  answer(question: TerrainQuestion): Promise<TerrainAnswers[keyof TerrainAnswers]>;
}

/** What a test passes instead. */
export interface ServiceEndDeps {
  readonly get?: typeof fetch;
  readonly sizes?: Readonly<Record<MemoryClass, MemorySizes>>;
}

/** The largest memory up to the class of the machine that the system grants. */
function reserve(start: ServiceStart, sizes: Readonly<Record<MemoryClass, MemorySizes>>) {
  const { memoryClass: wanted, totalBytes, isReservationCharged } = start;
  const facts = { totalBytes, isReservationCharged, maxSharedPages: null };
  const first = wanted === 'auto' ? memoryClassFor(facts) : wanted;
  const order = ['large', 'target', 'small'] as const;
  for (const memoryClass of order.slice(order.indexOf(first))) {
    const made = createTerrainMemory(sizes[memoryClass]);
    // SAFETY: the terrain package types the memory by the members it uses; this is the real one.
    if (made.ok) return { memoryClass, memory: made.value as WebAssembly.Memory };
  }
  return undefined;
}

/** A viewshed that is being fetched. */
interface Fetched {
  readonly run: ViewshedRun;
  readonly ready: ViewshedLayer[];
  /** Resolves when there is another layer, or the end. */
  wake: (() => void) | undefined;
  end: Result<void, TerrainError> | undefined;
}

/** Makes the memory, attaches the pool and starts the service; a text says why it could not. */
export async function startService(
  start: ServiceStart,
  { get = fetch, sizes = MEMORY_CLASSES }: ServiceEndDeps = {},
): Promise<Result<ServiceEnd, string>> {
  const { ports, module } = start;
  const reserved = reserve(start, sizes);
  if (reserved === undefined) return err('memory.reserve');
  const { memory } = reserved;
  let mountId = '';
  let kernels: 'wasm' | 'ts' = 'ts';

  // One question at a time goes to a pool worker, so the next message is its answer.
  const ask = (port: MessagePort, message: PoolMessage): Promise<PoolReply> =>
    new Promise((resolve) => {
      port.onmessage = ({ data }: MessageEvent<PoolReply>): void => {
        resolve(data);
      };
      port.postMessage(message);
    });
  const attached = await Promise.all(
    ports.map((port, worker) => ask(port, { kind: 'attach', memory, module, worker })),
  );
  for (const answer of attached) {
    if (answer.kind === 'attached' && answer.code !== null) return err(answer.code);
  }

  const openIn = async (
    port: MessagePort,
    pack: PackDescriptor,
  ): Promise<Extract<PoolReply, { readonly kind: 'opened' }>['result']> => {
    const answer = await ask(port, { kind: 'open', mountId, pack });
    return answer.kind === 'opened' ? answer.result : err({ code: 'terrain.kernel' });
  };
  const pool: TerrainPool = {
    workers: ports.length,
    async open(pack) {
      const [first, ...others] = ports;
      if (first === undefined) return err({ code: 'terrain.kernel' });
      const opened = await openIn(first, pack);
      if (!opened.ok) return opened;
      ({ kernels } = opened.value);
      const rest = await Promise.all(others.map((port) => openIn(port, pack)));
      return rest.find((result) => !result.ok) ?? ok(undefined);
    },
    close: () => Promise.resolve(),
  };
  const service: TerrainService = createTerrainService({
    memory,
    pool,
    bytes: packBytes(() => mountId, get),
  });

  const runs = new Map<number, Fetched>();
  const held = new Map<number, () => void>();
  let lastId = 0;
  let lastView: TerrainWork['lastView'] = null;
  const nextId = (): number => (lastId += 1);
  const drop = (id: number, fetched: Fetched): void => {
    runs.delete(id);
    for (const layer of fetched.ready.splice(0)) layer.release();
  };

  /** What the window gets of a layer: a number in place of the function that ends the hold on it. */
  const handOver = <T extends { readonly release: () => void }>({
    release,
    ...plain
  }: T): Omit<T, 'release'> & { readonly id: number } => {
    const id = nextId();
    held.set(id, release);
    return { ...plain, id };
  };

  const startViewshed = ({
    request,
    options,
  }: Extract<TerrainQuestion, { readonly kind: 'viewshed' }>): number => {
    const ready: ViewshedLayer[] = [];
    const id = nextId();
    const startedAt = performance.now();
    const before = service.counters().r2Samples;
    const run = service.viewshed(
      request,
      (layer) => {
        ready.push(layer);
        fetched.wake?.();
      },
      options,
    );
    const fetched: Fetched = { run, ready, wake: undefined, end: undefined };
    runs.set(id, fetched);
    void run.done.then((end) => {
      const samples = service.counters().r2Samples - before;
      const ms = performance.now() - startedAt;
      if (end.ok && samples > 0) lastView = { ms, nsPerSample: (ms * 1e6) / samples };
      fetched.end = end;
      fetched.wake?.();
    });
    return id;
  };

  const nextLayer = async (id: number): Promise<TerrainAnswers['next-layer']> => {
    const fetched = runs.get(id);
    if (fetched === undefined) return err({ code: 'terrain.cancelled' });
    while (fetched.ready.length === 0 && fetched.end === undefined) {
      await new Promise<void>((resolve) => (fetched.wake = resolve));
    }
    const isStopped = fetched.end?.ok === false;
    const layer = isStopped ? undefined : fetched.ready.shift();
    if (layer === undefined) {
      drop(id, fetched);
      return fetched.end?.ok === false ? fetched.end : ok(null);
    }
    const message: LayerMessage = handOver(layer);
    return ok(message);
  };

  const answer = async (
    question: TerrainQuestion,
  ): Promise<TerrainAnswers[keyof TerrainAnswers]> => {
    switch (question.kind) {
      case 'open': {
        const pack = packDescriptorOf(question.pack, question.patches);
        if (pack === undefined) return err({ code: 'terrain.no-grid' });
        // The window draws nothing of the pack before from here on.
        for (const [id, fetched] of runs) drop(id, fetched);
        for (const release of held.values()) release();
        held.clear();
        ({ mountId } = question);
        const opened = await service.openPack(pack);
        return opened.ok ? ok({ kernels, marginsMm: marginsOf(pack.errorsMm) }) : opened;
      }
      case 'sight':
        return service.lineOfSight(question.request, question.options);
      case 'sights':
        return service.sightsFrom(question.request, question.options);
      case 'exposure': {
        const found = await service.exposure(question.request, question.options);
        return found.ok ? ok(handOver(found.value)) : found;
      }
      case 'profile':
        return service.profile(question.request, question.options);
      case 'heights':
        return service.heightsAt(question.points, question.options);
      case 'slope':
        // SAFETY: the service copies the tiles out of the shared memory.
        return (await service.slopeTiles(
          question.tiles,
          question.options,
        )) as TerrainAnswers['slope'];
      case 'cover':
        // SAFETY: as those of the slopes.
        return (await service.coverTiles(
          question.tiles,
          question.options,
        )) as TerrainAnswers['cover'];
      case 'viewshed':
        return startViewshed(question);
      case 'next-layer':
        return nextLayer(question.run);
      case 'progress':
        return runs.get(question.run)?.run.progress() ?? null;
      case 'release':
        held.get(question.layer)?.();
        held.delete(question.layer);
        return null;
      case 'cancel-stream':
        service.cancelStream(question.stream);
        return null;
      case 'work':
        return {
          tilesLoaded: service.counters().tilesDecoded,
          waiting: service.waiting(),
          lastView,
        };
      case 'usage':
        return service.ledger().map(({ id, usedBytes, limitBytes }) => ({
          id,
          usedBytes,
          limitBytes,
        }));
    }
  };
  const { memoryClass } = reserved;
  return ok({ engine: { memory, memoryClass, workers: ports.length }, answer });
}
