import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { defineChannel } from '../../ipc-contract/define-channel.ts';
import { ALL_CHANNELS } from '../../ipc-contract/index.ts';
import { CHANNEL_NAMES, type ChannelName } from '../../ipc-contract/names.ts';
import { MAX_PAGE_PICTURES } from '../../ipc-contract/print.ts';
import { aRendererProbePart } from '../probe/renderer-part.testing.ts';
import { createRegisterChannel, type Rejection } from './register.ts';
import { createSenderCheck, type SenderEvent, type SenderFrame } from './sender.ts';

const JOB = '0123456789abcdef0123456789abcdef';
const HEIGHTS = {
  mountId: '0123456789abcdef',
  files: [1],
  name: 'Mound',
  source: { title: 'Survey', licence: 'CC0-1.0', attribution: '' },
  acquiredOn: '2024-05-31',
  verticalDatum: 'EPSG:5714',
  verticalErrorMm: 100,
  isPublishedError: false,
};
const A_BUILD = {
  name: 'North',
  area: [24, 38, 24.1, 38.1],
  files: [
    {
      id: 1,
      role: 'ground',
      source: { title: 'Heights', licence: 'CC-BY-4.0', attribution: '' },
    },
  ],
  verticalDatum: 'EPSG:5716',
  verticalErrorMm: 2000,
  buildingHeights: { typicalMm: 8000, floorMm: 3000 },
  isPublishedError: false,
  quality: 'exact',
  isKeepingFiles: true,
  sideM: null,
  rootId: 3,
};

const SHEET_TEXTS = { name: 'North', source: 'Own drawing', marking: '' };
const A_SHEET = {
  ...SHEET_TEXTS,
  mountId: '0123456789abcdef',
  replaces: null,
  placed: { by: 'file', crs: 'ED50 / UTM zone 34N' },
  margin: null,
  isWhiteClear: true,
};

const UID = '0123456789abcdef0123456789abcdef';
const A_HEAD = { name: 'Ridge', marking: '', pack: null };
const AN_ENTRY = { path: 'map.json', class: 'map', items: null, data: new Uint8Array(2) };
const A_CHANGE = {
  uid: UID,
  head: A_HEAD,
  entries: [AN_ENTRY],
  removed: ['studio.json'],
  isWork: true,
};

/** One payload each channel accepts; the type demands one for every name. */
const GOOD: Readonly<Record<ChannelName, unknown>> = {
  'app:getBuildInfo': {},
  'app:restart': {},
  'settings:get': { key: 'ui.locale' },
  'settings:set': { key: 'ui.locale', value: 'el' },
  'perf:mark': { name: 'shell-mounted', tMs: 12.5 },
  'diagnostics:log': { level: 'error', event: 'csp.violation', data: { directive: 'img-src' } },
  'diagnostics:export': {},
  'probe:begin': {},
  'probe:sample': { label: 'after-wasm-reserve' },
  'probe:finish': { rendererPart: aRendererProbePart() },
  'packs:open': { item: 7, isBeside: false },
  'packs:openOverview': { item: 7 },
  'packs:close': { mountId: '0123456789abcdef', isBeside: false },
  'packs:delete': { item: 7 },
  'packs:addHeights': HEIGHTS,
  'packs:removeHeights': { mountId: '0123456789abcdef', patchId: 'p0001' },
  'packs:list': { sort: 'name', after: { key: 'ridge', item: 3 }, limit: 200 },
  'packs:get': { item: 7 },
  'packs:recent': { limit: 20 },
  'packs:openFolder': {},
  'packs:openZip': {},
  'packs:openDropped': { path: '/x/ridge.tpack.zip' },
  'packs:cancelUnpack': {},
  'newPack:chooseFiles': { purpose: 'pack', kept: [1] },
  'newPack:addDropped': { purpose: 'heights', kept: [], paths: ['/x/heights.tif'] },
  'newPack:addKept': { mountId: '0123456789abcdef' },
  'newPack:answer': { purpose: 'pack', id: 1, crs: 'EPSG:2100', shapes: null, layers: [] },
  'newPack:preview': {
    purpose: 'pack',
    files: [1, 2],
    trees: [3],
    area: [24, 38, 24.1, 38.1],
    rootId: null,
    picture: { box: [23, 37, 25, 39], width: 256 },
  },
  'newPack:build': A_BUILD,
  'newPack:unfinished': {},
  'newPack:resume': { id: 'area-0123456789abcdef' },
  'newPack:forgetArea': { id: 'area-0123456789abcdef' },
  'newPack:lookAtJoin': { items: [1, 2], area: [24, 38, 24.1, 38.1], picture: null },
  'newPack:join': { name: 'North', area: [24, 38, 24.1, 38.1], items: [1, 2] },
  'newPack:cancel': { purpose: 'pack', forget: true },
  'library:listRoots': {},
  'library:addRoot': {},
  'library:removeRoot': { rootId: 2 },
  'library:rescan': {},
  'library:listProblems': { after: { rootId: 1, relPath: 'a.tpack' }, limit: 1 },
  'clipboard:writeText': { text: 'x'.repeat(200) },
  'export:saveFile': { kind: 'csv', name: 'Profile', bytes: new Uint8Array(1) },
  'export:video': { step: { do: 'patch', id: 1, offset: 0, bytes: new Uint8Array(1) } },
  'drawings:openFile': {},
  'projects:list': {},
  'projects:create': { head: A_HEAD, entries: [AN_ENTRY] },
  'projects:open': { uid: UID },
  'projects:openFile': {},
  'projects:autosave': A_CHANGE,
  'projects:saveFile': { isElsewhere: false, mayReplace: false },
  'projects:remove': { uid: UID },
  'projects:versions': {},
  'projects:keepVersion': { name: null },
  'projects:changeVersion': { n: 3, change: { kind: 'name', name: 'Second idea' } },
  'projects:goBack': { n: 3 },
  'projects:openVersion': { n: 3, name: 'Ridge, second idea' },
  'print:begin': { paper: 'a3', turn: 'wide', title: '', language: 'el' },
  'print:page': { job: JOB, page: 1, svg: '<svg xmlns="x"/>', pictures: [new Uint8Array(1)] },
  'print:savePdf': { job: JOB, name: 'Map' },
  'print:send': { job: JOB },
  'print:cancel': { job: JOB },
  'sheets:choose': { from: { by: 'drop', path: '/x/sheet.pdf' } },
  'sheets:look': { page: 1, layersOff: [] },
  'sheets:prepare': {
    mountId: '0123456789abcdef',
    drawing: { page: 1, dpi: 300, layersOff: ['12R'] },
  },
  'sheets:build': A_SHEET,
  'sheets:cancel': { forget: true },
  'sheets:change': { mountId: '0123456789abcdef', sheetId: 's0001', ...SHEET_TEXTS },
  'sheets:remove': { mountId: '0123456789abcdef', sheetId: 's0001' },
};

/** Payloads of the right shape with one wrong part, beyond the unknown key every channel refuses. */
const WRONG: Readonly<Partial<Record<ChannelName, readonly unknown[]>>> = {
  'settings:get': [{ key: 'ui.theme' }],
  'settings:set': [
    { key: 'ui.locale', value: 'fr' },
    { key: 'ui.locale' },
    { key: 'ui.theme', value: 'el' },
  ],
  'perf:mark': [{ name: 'first-map-frame', tMs: -1 }],
  'diagnostics:log': [
    { level: 'info', event: 'app.start', data: {} },
    { level: 'error', event: 'csp.violation', data: { directive: 'img-src', file: 'alpha' } },
  ],
  'probe:finish': [{ rendererPart: { isolation: {} } }, { rendererPart: { path: '/x' } }],
  'packs:open': [
    ...[
      { item: 0, isBeside: false },
      { item: 1.5, isBeside: false },
      { item: '7', isBeside: true },
    ],
    ...[{ item: 7, isBeside: false, folder: '/x' }, { item: 7 }, {}],
  ],
  'packs:addHeights': [
    { ...HEIGHTS, files: [] },
    { ...HEIGHTS, files: ['/x'] },
    { ...HEIGHTS, acquiredOn: '2024-02-30' },
    { ...HEIGHTS, folder: '/x' },
  ],
  'packs:removeHeights': [{ mountId: '0123456789abcdef', patchId: '../p0001' }, {}],
  'packs:openOverview': [{ item: 0 }, { item: 7, folder: '/x' }, {}],
  'packs:close': [
    { mountId: '0123456789ABCDEF', isBeside: false },
    { mountId: '../0123456789abc', isBeside: false },
    { mountId: '0123456789abcdef' },
  ],
  'packs:delete': [{ item: 0 }, { item: '../x' }, { item: 7, folder: '/x' }, {}],
  'packs:list': [
    { sort: 'name; DROP TABLE item', limit: 1 },
    { sort: 'name', limit: 201 },
    { sort: 'name', limit: 0 },
    { sort: 'name', limit: 1, after: { key: 'a', item: 0 } },
  ],
  'packs:get': [{ item: -1 }, {}],
  'export:saveFile': [
    { kind: 'exe', name: 'Profile', bytes: new Uint8Array(1) },
    { kind: 'csv', name: 'Profile', bytes: new Uint8Array() },
    { kind: 'csv', name: 'Profile', bytes: 'text' },
    { kind: 'csv', name: 'Profile', bytes: new Uint8Array(1), path: '/x' },
  ],
  'export:video': [
    { do: 'begin', id: 1, kind: 'avi', name: 'Way' },
    { do: 'begin', id: 1, kind: 'webm', name: 'Way', path: '/x' },
    { do: 'append', id: 1, bytes: new Uint8Array() },
    { do: 'patch', id: 1, offset: -1, bytes: new Uint8Array(1) },
    { do: 'finish', id: 1, name: '/x' },
    { do: 'finish' },
  ].map((step) => ({ step })),
  'print:begin': [{ paper: 'a2', turn: 'wide', title: '', language: 'el' }],
  'print:page': [
    { job: JOB, page: 27, svg: '<svg />', pictures: [] },
    { job: JOB, page: 1, svg: '<html>', pictures: [] },
    { job: JOB, page: 1, svg: '<svg />', pictures: ['/x.jpg'] },
    {
      job: JOB,
      page: 1,
      svg: '<svg />',
      pictures: Array(MAX_PAGE_PICTURES + 1).fill(new Uint8Array(1)),
    },
  ],
  'print:savePdf': [
    { job: JOB, name: 'Map', path: '/x' },
    { job: '../x', name: 'Map' },
  ],
  'print:send': [{ job: JOB, deviceName: 'x' }, {}],
  'print:cancel': [{}],
  'sheets:choose': [
    { from: { by: 'dialog', path: '/x' } },
    { from: { by: 'drop', path: '' } },
    { from: { by: 'sheet', mountId: '0123456789abcdef', sheetId: '../s0001' } },
  ],
  'sheets:look': [{ page: 0, layersOff: [] }],
  'sheets:prepare': [{ drawing: { page: 1, dpi: 5000, layersOff: [] } }, { drawing: '/x' }],
  'sheets:build': [
    { ...A_SHEET, replaces: 'p0001' },
    { ...A_SHEET, name: '' },
    { ...A_SHEET, folder: '/x' },
  ],
  'sheets:change': [{ mountId: '0123456789abcdef', sheetId: 's0001' }],
  'sheets:remove': [{ mountId: '../0123456789abc', sheetId: 's0001' }],
  'packs:recent': [{ limit: 21 }, {}],
  'packs:openFolder': [{ folder: '/x' }],
  'packs:openZip': [{ path: '/x' }],
  'packs:openDropped': [{ path: '' }, { path: 5 }, {}],
  'newPack:chooseFiles': [{ purpose: 'pack', kept: [], paths: ['/x'] }, {}],
  'newPack:addDropped': [[], [''], Array(50_001).fill('/x')].map((paths) => ({
    purpose: 'pack',
    kept: [],
    paths,
  })),
  'newPack:addKept': [{ mountId: '/x' }],
  'newPack:answer': ['/vsicurl/http://x', '+proj=longlat +nadgrids=/x', 'EPSG:1'].map((crs) => ({
    purpose: 'pack',
    id: 1,
    crs,
    shapes: null,
    layers: [],
  })),
  'newPack:preview': [
    { purpose: 'pack', files: ['/x'], area: [24, 38, 24.1, 38.1], rootId: null, picture: null },
    { purpose: 'pack', files: [1], area: [24, 38, 24.1, 91], rootId: null, picture: null },
    { purpose: 'pack', files: [1], area: [24, 38, 24.1, 38.1], rootId: '/x', picture: null },
  ],
  'newPack:build': [
    { ...A_BUILD, name: '' },
    { ...A_BUILD, files: [] },
    { ...A_BUILD, folder: '/x' },
    { ...A_BUILD, verticalErrorMm: 0 },
    { ...A_BUILD, sideM: 0 },
    { ...A_BUILD, buildingHeights: { typicalMm: 64_000, floorMm: 3000 } },
  ],
  'newPack:resume': [{ id: '../x' }, { id: 'area-1', folder: '/x' }],
  'newPack:forgetArea': [{ id: '../x' }],
  'newPack:lookAtJoin': [
    { items: [], area: [24, 38, 24.1, 38.1], picture: null },
    { items: ['/x'], area: [24, 38, 24.1, 38.1], picture: null },
  ],
  'newPack:join': [{ name: 'North', area: [24, 38, 24.1, 38.1], items: [1], folder: '/x' }],
  'newPack:cancel': [{ forget: true }, { purpose: 'all', forget: true }],
  'library:addRoot': [{ path: '/x' }],
  'projects:open': [{ uid: '../x' }, { uid: UID.toUpperCase() }, { uid: UID, path: '/x' }],
  'drawings:openFile': [{ path: '/x' }],
  'projects:openFile': [{ path: '/x' }],
  'projects:remove': [{ uid: '' }, { uid: `${UID}/..` }],
  'projects:autosave': [
    { ...A_CHANGE, entries: [{ ...AN_ENTRY, path: '../head.json' }] },
    { ...A_CHANGE, entries: [{ ...AN_ENTRY, path: 'manifest.json' }] },
    { ...A_CHANGE, entries: [{ ...AN_ENTRY, data: 'text' }] },
    { ...A_CHANGE, removed: ['/x'] },
    { ...A_CHANGE, uid: '../x' },
  ],
  'projects:saveFile': [{ isElsewhere: false, mayReplace: false, path: '/x' }],
  'projects:changeVersion': [
    { n: 0, change: { kind: 'remove' } },
    { n: 1, change: { kind: 'x' } },
  ],
  'projects:goBack': [{ n: '../1' }],
  'library:removeRoot': [{ rootId: 0 }, {}],
  'library:listProblems': [{ limit: 201 }, { limit: 1, after: { rootId: 1 } }],
  'clipboard:writeText': [
    { text: 'x'.repeat(201) },
    { text: '' },
    { text: 5 },
    { text: 'a', html: '<b>a</b>' },
    {},
  ],
};

const appContents = { name: 'the main window' };

const frame = (changed: Partial<SenderFrame> = {}): SenderFrame => ({
  origin: 'app://bundle',
  parent: null,
  detached: false,
  isDestroyed: () => false,
  ...changed,
});

const from = (senderFrame: SenderFrame | null, sender: unknown = appContents): SenderEvent => ({
  sender,
  senderFrame,
});

/** Every sender that is not the live main frame of our window at `app://bundle`. */
const WRONG_SENDERS: Readonly<Record<string, SenderEvent>> = {
  'a subframe': from(frame({ parent: {} })),
  'another origin': from(frame({ origin: 'https://example.com' })),
  'a look-alike origin': from(frame({ origin: 'app://bundle.example' })),
  'an opaque origin': from(frame({ origin: 'null' })),
  'no frame': from(null),
  'a destroyed frame': from(frame({ isDestroyed: () => true })),
  'a detached frame': from(frame({ detached: true })),
  'a disposed frame, which throws when read': from({
    ...frame(),
    get origin(): string {
      throw new Error('Render frame was disposed before WebFrameMain could be accessed');
    },
  }),
  'another web contents': from(frame(), { name: 'some other contents' }),
};

/** A register function over a fake `ipcMain`, with the listeners it installed and what it reported. */
function harness() {
  const listeners = new Map<string, (event: SenderEvent, request: unknown) => Promise<unknown>>();
  const reported: Rejection[] = [];
  const register = createRegisterChannel({
    ipcMain: {
      handle: (channel, listener) => {
        listeners.set(channel, listener);
      },
    },
    isAllowedSender: createSenderCheck((contents) => contents === appContents),
    report: (rejection) => reported.push(rejection),
    validateResponses: true,
  });
  const call = (channel: string, event: SenderEvent, request: unknown): Promise<unknown> =>
    listeners.get(channel)?.(event, request) ?? Promise.reject(new Error('no handler'));
  return { register, call, reported };
}

const refusedWith = (code: string) => ({ ok: false, error: { code } });

test(
  'every channel passes a good request from our window to its handler, and refuses a bad payload or a wrong sender before it',
  { tags: ['security'] },
  async () => {
    expect(ALL_CHANNELS.map((channel) => channel.name)).toEqual(Object.values(CHANNEL_NAMES));
    for (const channel of ALL_CHANNELS) {
      const { register, call, reported } = harness();
      const handled: unknown[] = [];
      register(channel, (request) => {
        handled.push(request);
        return { ok: false, error: { code: 'user.cancelled', message: 'recorded' } };
      });
      const name = channel.name;
      const good = GOOD[name];

      for (const bad of [undefined, 'text', { unexpected: true }, ...(WRONG[name] ?? [])]) {
        const label = `${name} ${bad === undefined ? 'nothing' : JSON.stringify(bad)}`;
        expect
          .soft(await call(name, from(frame()), bad), label)
          .toMatchObject(refusedWith('ipc.bad-request'));
      }
      for (const [label, event] of Object.entries(WRONG_SENDERS)) {
        expect
          .soft(await call(name, event, good), `${name} from ${label}`)
          .toMatchObject(refusedWith('ipc.bad-sender'));
      }
      expect.soft(handled, `${name}: nothing refused reaches the handler`).toEqual([]);

      expect
        .soft(await call(name, from(frame()), good))
        .toMatchObject(refusedWith('user.cancelled'));
      expect.soft(handled, name).toEqual([good]);
      // A handler's own refusal is not a rejection, and a report holds the channel and the code only.
      expect
        .soft(new Set(reported.map((r) => r.code)), name)
        .toEqual(new Set(['ipc.bad-request', 'ipc.bad-sender']));
      for (const rejection of reported) {
        expect.soft(Object.keys(rejection).sort()).toEqual(['channel', 'code']);
      }
    }
  },
);

test(
  'a handler that throws, or answers outside the response schema, gives ipc.handler-failed without its details',
  { tags: ['security'] },
  async () => {
    const throwing = defineChannel({
      name: 'perf:mark',
      request: z.strictObject({}),
      response: z.strictObject({ n: z.number() }),
    });
    for (const handler of [
      () => Promise.reject(new Error('/home/someone/secret.db')),
      () => ({ ok: true as const, value: { n: 1, extra: '/home/someone' } }),
    ]) {
      const { register, call, reported } = harness();
      register(throwing, handler);
      const reply = await call('perf:mark', from(frame()), {});
      expect(reply).toMatchObject(refusedWith('ipc.handler-failed'));
      expect(JSON.stringify([reply, reported])).not.toContain('someone');
      expect(reported).toEqual([{ channel: 'perf:mark', code: 'ipc.handler-failed' }]);
    }
  },
);
