import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { ProjectDocument } from '@/entities/map-project/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { MAX_PAGE_LENGTH, type PagePrint } from '@/shared/api/index.ts';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { addWorkspaceMessages, createI18n } from '@/shared/i18n/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { createPrintSession } from './print-session.ts';

const packNamed = (name: string) => ({
  manifest: { name, builtOn: '2026-12-25', attribution: '© A', verticalDatum: 'EGM2008' },
});

/** A session whose map draws nothing, with what it did in the order in which it did it. */
function started() {
  const i18n = createI18n();
  addWorkspaceMessages(i18n);
  const did: string[] = [];
  const packs = createStore<{ pack: object; patches: []; beside: [] }>()(() => ({
    pack: packNamed('North'),
    patches: [],
    beside: [],
  }));
  /** What stands on the map as shapes; null for a map that is never done. */
  let shapes: string | null = null;
  let areSlopesDone: () => void = () => undefined;
  let openOther: () => void = () => undefined;
  const map = {
    camera: {
      view: () => ({ west: 26, south: 41, east: 26.2, north: 41.2 }),
      pose: () => ({ center: { latDeg: 41.1, lonDeg: 26.1 } }),
    },
    isGroupVisible: () => true,
    createPictureMap: () => ({
      drawShapes: (_view: object, _prefix: string, signal: AbortSignal) => {
        did.push('draw');
        if (shapes !== null) {
          const ground = { convertToBlob: () => Promise.resolve(new Blob()) };
          return Promise.resolve({ ground, nodes: [shapes], width: 1, height: 1 });
        }
        return new Promise((_, reject) => {
          signal.addEventListener('abort', () => {
            reject(new Error('given up'));
          });
        });
      },
      contourStepM: () => null,
      destroy: () => did.push('destroy'),
    }),
  };
  const session = createPrintSession({
    // SAFETY: of each, the session asks for no more than stands here.
    document: {
      get: ({ empty }: { empty: unknown }) => empty,
      note: () => did.push('note'),
    } as unknown as ProjectDocument,
    packs: { store: packs } as unknown as PackStore,
    settings: {
      store: createStore(() => ({ system: 'wgs84-mgrs' })),
    } as unknown as MapSettingsStore,
    print: {
      begin: () => Promise.resolve({ ok: true, value: { job: 1 } }),
      cancel: () => did.push('forget'),
    } as unknown as PagePrint,
    mapNow: () => map as unknown as MapAdapter,
    creditsNow: () => ['© A'],
    markingNow: () => null,
    drawings: () => ({}),
    cover: () => Promise.resolve(() => undefined),
    analysis: () => ({
      explained: () => [],
      subscribe: () => () => undefined,
      settled: () =>
        new Promise((resolve) => {
          areSlopesDone = resolve;
        }),
    }),
    onOtherProject: (heard) => {
      openOther = heard;
    },
  });
  return {
    session,
    did,
    i18n,
    packs,
    finishSlopes: () => {
      areSlopesDone();
    },
    openOther: () => {
      openOther();
    },
    drawShapes: (length: number) => {
      shapes = 'M'.repeat(length);
    },
  };
}

test(
  'a job waits for its slopes, says when a page is too full, and ends without a trace when another project or pack comes',
  { tags: ['format'] },
  async () => {
    const { session, did, i18n, packs, finishSlopes, openOther, drawShapes } = started();
    session.open();
    did.length = 0;

    const job = session.run('pdf', i18n);
    await Promise.resolve();
    expect(did).toEqual([]);
    finishSlopes();
    await expect.poll(() => did).toEqual(['draw']);

    openOther();
    expect(session.store.getState().settings).toBeNull();
    expect(session.givesBack()).toBe('nothing');
    await job;
    expect(session.store.getState()).toMatchObject({ job: null, failure: null });
    expect(did).toContain('forget');
    // Nothing of the old sheets was written into the project that came.
    expect(did).not.toContain('note');

    session.open();
    expect(session.givesBack()).toBe('view');
    // Better heights for the same pack: the sheets of before and after would not fit together.
    packs.setState({ patches: [] });
    expect(session.store.getState().settings).toBeNull();
    expect(session.givesBack()).toBe('view');

    session.open();
    packs.setState({ pack: packNamed('South') });
    expect(session.store.getState().settings).toBeNull();
    expect(session.givesBack()).toBe('relief');

    // A track of very many points: said as such, since trying again would not help.
    session.open();
    drawShapes(MAX_PAGE_LENGTH);
    const full = session.run('pdf', i18n);
    finishSlopes();
    await full;
    expect(session.store.getState().failure).toBe('page-too-full');
  },
);
