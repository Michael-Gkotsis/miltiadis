import {
  aPackManifest,
  checkPackCatalogueContract,
  checkSettingsContract,
  createMemoryPackCatalogue,
  createMemorySettings,
} from '@miltiadis/domain/testing';
import { catalogueSources, type PackDetail, type SettingKey } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { packsGet, packsList } from '../../../ipc-contract/packs.ts';
import { createBridge, type IpcRendererPort } from '../../../preload/bridge.ts';
import { createApi } from './index.ts';

/**
 * A stand-in for main behind the real preload bridge: it keeps settings in memory and, like main,
 * sends the event before it answers.
 */
function loopback(): IpcRendererPort {
  const store = createMemorySettings();
  const listeners = new Set<(event: unknown, payload: unknown) => void>();
  return {
    invoke: async (channel, request) => {
      const { key, value } = request as { key: SettingKey; value?: never };
      if (channel === 'settings:get') {
        const got = await store.get(key);
        return got.ok ? { ok: true, value: { value: got.value } } : got;
      }
      if (channel !== 'settings:set') throw new Error(`no handler for ${channel}`);
      await store.set(key, value as never);
      for (const listener of listeners) listener({}, { key });
      return { ok: true, value: {} };
    },
    on: (_channel, listener) => listeners.add(listener),
    removeListener: (_channel, listener) => listeners.delete(listener),
  };
}

test('the IPC adapter meets the Settings port contract', { tags: ['format'] }, async () => {
  const { settings } = createApi(createBridge(loopback(), () => ''));
  expect(await checkSettingsContract(settings)).toEqual([]);
});

test(
  'a rejected call and a reply that breaks the contract come back as typed errors, never as exceptions',
  { tags: ['format'] },
  async () => {
    const answering = (answer: () => Promise<unknown>) =>
      createApi(createBridge({ invoke: answer, on: () => 0, removeListener: () => 0 }, () => ''));
    const failed = { ok: false, error: { code: 'ipc.handler-failed' } };

    const unhandled = answering(() => Promise.reject(new Error("No handler for 'probe:begin'")));
    expect(await unhandled.probe.begin()).toMatchObject(failed);
    expect(await unhandled.settings.get('ui.locale')).toMatchObject(failed);

    const wrong = answering(() =>
      Promise.resolve({ ok: true, value: { sinceProcessStartMs: '1' } }),
    );
    expect(await wrong.perf.mark('shell-mounted', 1)).toMatchObject(failed);

    // The envelope is right but the stored value is not one this key may hold.
    const stale = answering(() => Promise.resolve({ ok: true, value: { value: 'fr' } }));
    expect(await stale.settings.get('ui.locale')).toMatchObject({
      ok: false,
      error: { code: 'settings.invalid', field: 'ui.locale' },
    });
  },
);

/** The sort of the made-up names below, which are ASCII. */
const sortName = (name: string): string => name.toLowerCase();

const aPackDetail = (item: number, name: string, east: number): PackDetail => {
  const { contentHash, sources, extentE7 } = aPackManifest();
  return {
    item,
    uid: name,
    name,
    contentHash,
    utmZone: 34,
    finestCellMm: 1000,
    verticalDatum: 'EGM2008',
    licence: 'CC0-1.0',
    bytes: 8192,
    extent: { ...extentE7, minLonE7: extentE7.minLonE7 + east, maxLonE7: extentE7.maxLonE7 + east },
    isOverview: false,
    status: 'ok',
    modifiedAtMs: 1_000 + (item % 2),
    layers: [
      { key: 'basemap', format: 'pmtiles', cellMm: null, path: 'b.pmtiles', bytes: 1, contentHash },
    ],
    sources: catalogueSources(sources),
  };
};

test(
  'the IPC adapter meets the PackCatalogue port contract, and the events of the catalogue and of a fault reach their subscribers',
  { tags: ['format'] },
  async () => {
    const held = [aPackDetail(1, 'Zulu', 0), aPackDetail(2, 'alpha', 10_000_000)];
    const store = createMemoryPackCatalogue(held, sortName);
    const listeners = new Set<(event: unknown, payload: unknown) => void>();
    /** Main's side of the two channels of the port; a reply crosses as a copy. */
    const api = createApi(
      createBridge(
        {
          invoke: async (channel, request) => {
            if (channel === packsList.name) {
              const got = await store.list(packsList.request.parse(request));
              return structuredClone(got.ok ? { ok: true, value: got.value } : got);
            }
            if (channel !== packsGet.name) throw new Error(`no handler for ${channel}`);
            const got = await store.get(packsGet.request.parse(request).item);
            return got.ok
              ? { ok: true, value: got.value }
              : { ok: false, error: { code: got.error.code, message: channel } };
          },
          on: (_channel, listener) => listeners.add(listener),
          removeListener: (_channel, listener) => listeners.delete(listener),
        },
        () => '',
      ),
    );
    expect(await checkPackCatalogueContract(api.packs, held, sortName)).toEqual([]);

    let changes = 0;
    const stop = api.library.subscribe(() => (changes += 1));
    const send = (payload: unknown) => {
      for (const listener of listeners) listener({}, payload);
    };
    send({ kinds: ['terrain_pack'] });
    send({ kinds: 'everything' });
    stop();
    send({ kinds: ['terrain_pack'] });
    expect({ changes, listeners: listeners.size }).toEqual({ changes: 1, listeners: 0 });

    // A fault is heard by its source; anything else in the payload's place is not one.
    const faults: string[] = [];
    const deaf = api.diagnostics.subscribeFaults((source) => faults.push(source));
    send({ source: 'storage-thread' });
    send({ source: '/home/someone/catalogue.db' });
    deaf();
    send({ source: 'uncaught-exception' });
    expect({ faults, listeners: listeners.size }).toEqual({
      faults: ['storage-thread'],
      listeners: 0,
    });
  },
);
