/**
 * Opening a terrain pack: from the library or a folder, the last one at start, and what the dialog
 * shows of the library (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the calls to main that open, close and delete a pack, the setting `library.lastPack`, the state of the
 * dialog, marking when a pack was asked for, and the one model of a pack store (`openPackOf`).
 * Does not own: which pack is open (`entities/terrain-pack`), the catalogue or main's folder
 * dialogs (main), or showing anything (`../ui/`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: one pack is opened at a time: while one is under way every other request to open is
 * dropped, so two answers cannot cross.
 */
import type { ItemId, PackSummary, Result } from '@miltiadis/domain';
import { err, ok } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OpenPack, PackState, PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api, IpcError, LibraryProblemCode, UnpackProgress } from '@/shared/api/index.ts';
import { markPackRequest } from '@/shared/perf/index.ts';

/** How many of the recently opened packs the dialog lists first. */
const RECENT_SHOWN = 5;
/** How far back the last pack is looked for before the whole library is read. */
const RECENT_SEARCHED = 20;
/** The most rows that one call gives. */
const PAGE = 200;

/** Something in a library folder that could not be read. */
/** `newer_schema` is missing from what is listed: such a pack is a card among the packs. */
export interface LibraryProblem {
  /** The same for one place from one reading to the next, and for no other. */
  readonly key: string;
  /** The library folder's label and the name in it: no absolute path. */
  readonly place: string;
  readonly code: Exclude<LibraryProblemCode, 'newer_schema'>;
}

export type LibraryView =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | {
      readonly kind: 'ready';
      /** The packs opened last, the latest first. */
      readonly recent: readonly PackSummary[];
      /** Every pack of the library, by name. */
      readonly packs: readonly PackSummary[];
      readonly problems: readonly LibraryProblem[];
    };

/** What is being opened: a row, the folder of main's dialog, or a zip or a dropped thing. */
export type Opening = ItemId | 'folder' | 'zip';

/** What the dialog has to say beside the refusal of a pack, which the pack store holds. */
export type OpenPackNote =
  | { readonly kind: 'last-pack-missing' }
  | { readonly kind: 'folder-added'; readonly folder: string }
  | { readonly kind: 'folder-failed' }
  | { readonly kind: 'deleted' | 'forgotten' | 'delete-failed'; readonly name: string };

export interface OpenPackState {
  readonly isOpen: boolean;
  /** Read when the dialog is shown, and again after the catalogue changed. */
  readonly library: LibraryView;
  readonly note: OpenPackNote | null;
  readonly opening: Opening | null;
  /** The pack that the person is asked about before it is deleted; `isUnderWay` once they said yes. */
  readonly deletion: { readonly row: PackSummary; readonly isUnderWay: boolean } | null;
  /** How far main is with a zip; `null` while none is unpacked. */
  readonly unpacking: UnpackProgress | null;
}

export interface OpenPackModel {
  readonly store: StoreApi<OpenPackState>;
  /** Shows the dialog, as a person asks for it. */
  readonly show: () => void;
  readonly hide: () => void;
  /** Reads the library again. */
  readonly reload: () => Promise<void>;
  /** Opens a pack of the library; the dialog closes when it is on the map. */
  readonly open: (item: ItemId) => Promise<void>;
  /**
   * Opens the open pack's item again, after its files stopped answering; a refusal is said in the
   * dialog.
   */
  readonly reopen: () => Promise<void>;
  /** Asks main for a pack folder and opens it. */
  readonly openFolder: () => Promise<void>;
  /** Asks main for a zipped pack, which is unpacked once and opened. */
  readonly openZip: () => Promise<void>;
  /**
   * Opens a pack folder or a zipped pack that was dropped on the window; shows the dialog meanwhile.
   * Resolves to true when it holds no pack: the dialog is closed again, and the caller may take what was
   * dropped for map files.
   */
  readonly openDropped: (file: File) => Promise<boolean>;
  /** Stops the unpacking; nothing of it stays. */
  readonly cancelUnpack: () => void;
  /** Asks main for a folder of packs and adds it to the library. */
  readonly addFolder: () => Promise<void>;
  /** Asks whether the pack is to be deleted. */
  readonly askDelete: (row: PackSummary) => void;
  /** The answer no. One that is under way is not stopped. */
  readonly keepPack: () => void;
  /** The answer yes: closes the pack if it is on the map, and moves it to the recycle bin. */
  readonly deletePack: () => Promise<void>;
  /** Follows the catalogue while the dialog is shown, and an unpacking; returns the stop. */
  readonly connect: () => () => void;
  /**
   * At start, once: opens the pack that was on the map last, and shows the dialog when there is none
   * or it cannot be opened.
   */
  readonly restore: () => Promise<void>;
  /** Opens the pack with this uid and content, once no other is being opened; false when it is not there. */
  readonly openKnown: (known: {
    readonly uid: string;
    readonly contentHash: string;
  }) => Promise<boolean>;
}

export interface OpenPackDeps {
  readonly api: Pick<Api, 'packs' | 'library' | 'settings'>;
  readonly packs: PackStore;
}

/** Makes the one model of the application. */
export function createOpenPack({ api, packs }: OpenPackDeps): OpenPackModel {
  const store = createStore<OpenPackState>()(() => ({
    isOpen: false,
    library: { kind: 'loading' },
    note: null,
    opening: null,
    deletion: null,
    unpacking: null,
  }));
  let reads = 0;
  let isRestored = false;

  /** Every pack by name, or `null` when the catalogue fails. */
  async function everyPack(): Promise<PackSummary[] | null> {
    const rows: PackSummary[] = [];
    let after: Parameters<typeof api.packs.list>[0]['after'];
    do {
      const page = await api.packs.list({ sort: 'name', after, limit: PAGE });
      if (!page.ok) return null;
      rows.push(...page.value.rows);
      after = page.value.next ?? undefined;
    } while (after !== undefined);
    return rows;
  }

  /** Every problem with the label of its folder, or `null` when the catalogue fails. */
  async function everyProblem(): Promise<LibraryProblem[] | null> {
    const roots = await api.library.listRoots();
    if (!roots.ok) return null;
    const labels = new Map(roots.value.roots.map((root) => [root.id, root.label]));
    const problems: LibraryProblem[] = [];
    let after: Parameters<typeof api.library.listProblems>[0]['after'];
    do {
      const page = await api.library.listProblems({ after, limit: PAGE });
      if (!page.ok) return null;
      for (const { rootId, relPath, code } of page.value.rows) {
        // A pack made by a later version has a row of its own, whose card says why.
        if (code === 'newer_schema') continue;
        // `.` is a library folder that is itself the pack.
        const name = relPath === '.' ? [] : [relPath];
        const place = [labels.get(rootId) ?? '', ...name].join('/');
        problems.push({ key: `${String(rootId)}/${relPath}`, place, code });
      }
      after = page.value.next ?? undefined;
    } while (after !== undefined);
    return problems;
  }

  async function reload(): Promise<void> {
    reads += 1;
    const mine = reads;
    const [recent, all, problems] = await Promise.all([
      api.packs.recent(RECENT_SHOWN),
      everyPack(),
      everyProblem(),
    ]);
    // A later read is under way, and its answer is the newer one.
    if (mine !== reads) return;
    store.setState({
      library:
        recent.ok && all !== null && problems !== null
          ? { kind: 'ready', recent: recent.value.rows, packs: all, problems }
          : { kind: 'failed' },
    });
  }

  const reveal = (note: OpenPackNote | null): void => {
    store.setState({ isOpen: true, note });
    void reload();
  };

  /** One attempt to open a pack; true when it is now the open one. */
  async function attempt(
    what: Opening,
    call: () => Promise<Result<OpenPack & Pick<PackState, 'patches' | 'sheets'>, IpcError>>,
  ): Promise<boolean> {
    const { status, pack: previous } = packs.store.getState();
    if (status === 'opening') return false;
    store.setState({ opening: what, note: null });
    packs.send({ kind: 'opening' });
    const reply = await call();
    store.setState({ opening: null, unpacking: null });
    if (!reply.ok) {
      const { code } = reply.error;
      packs.send(code === 'user.cancelled' ? { kind: 'settled' } : { kind: 'refused', code });
      return false;
    }
    // The subscribers have the new pack when `send` returns, so the old mount can go.
    const { patches, sheets, ...opened } = reply.value;
    packs.send({ kind: 'opened', pack: opened, patches, sheets });
    const { mountId, manifest } = opened;
    // The same pack opened again keeps its id: closing it would take the new mount away.
    // One that is drawn beside the new pack from now on belongs to `features/region-packs`.
    const { beside } = packs.store.getState();
    const isKept = [mountId, ...beside.map((each) => each.mountId)].includes(
      previous?.mountId ?? '',
    );
    if (previous !== null && !isKept) await api.packs.close(previous.mountId);
    // A setting that cannot be written costs only the reopening at the next start.
    await api.settings.set('library.lastPack', {
      uid: manifest.id,
      contentHash: manifest.contentHash,
    });
    return true;
  }

  const openItem = (item: ItemId): Promise<boolean> =>
    attempt(item, async () => {
      markPackRequest();
      const reply = await api.packs.open(item);
      return reply.ok ? ok({ item, ...reply.value }) : err(reply.error);
    });

  /** Resolves at the next change of the pack store. */
  const settled = (): Promise<void> =>
    new Promise((resolve) => {
      const stop = packs.store.subscribe(() => {
        stop();
        resolve();
      });
    });

  /** The item that holds the pack of `last` now, or `null`. */
  async function find(last: { uid: string; contentHash: string }): Promise<ItemId | null> {
    const matches = (row: PackSummary): boolean =>
      row.status === 'ok' && row.uid === last.uid && row.contentHash === last.contentHash;
    // The copy that was opened last comes before any other copy.
    const recent = await api.packs.recent(RECENT_SEARCHED);
    const found = recent.ok ? recent.value.rows.find(matches) : undefined;
    return (found ?? (await everyPack())?.find(matches))?.item ?? null;
  }

  return {
    store,
    reload,
    show() {
      // A refusal that was read once is not shown again.
      if (packs.store.getState().status === 'failed') packs.send({ kind: 'settled' });
      reveal(null);
    },
    hide() {
      store.setState({ isOpen: false });
    },
    async open(item) {
      if (await openItem(item)) store.setState({ isOpen: false });
    },
    async reopen() {
      const { pack, status } = packs.store.getState();
      if (pack === null || status === 'opening') return;
      if (!(await openItem(pack.item))) reveal(null);
    },
    async openFolder() {
      const opened = await attempt('folder', async () => {
        const reply = await api.packs.openFolder();
        // The time that the person takes to choose a folder is not part of the opening.
        markPackRequest();
        return reply;
      });
      if (opened) store.setState({ isOpen: false });
    },
    async openZip() {
      const opened = await attempt('zip', async () => {
        const reply = await api.packs.openZip();
        markPackRequest();
        return reply;
      });
      if (opened) store.setState({ isOpen: false });
    },
    async openDropped(file) {
      if (packs.store.getState().status === 'opening') return false;
      if (!store.getState().isOpen) reveal(null);
      const opened = await attempt('zip', async () => {
        const reply = await api.packs.openDropped(file);
        markPackRequest();
        return reply;
      });
      const why = packs.store.getState().failure;
      const isNoPack = !opened && (why === 'zip.no-pack' || why === 'pack.missing');
      if (isNoPack) packs.send({ kind: 'settled' });
      if (opened || isNoPack) store.setState({ isOpen: false });
      return isNoPack;
    },
    cancelUnpack() {
      void api.packs.cancelUnpack();
    },
    async addFolder() {
      const reply = await api.library.addRoot();
      if (reply.ok) {
        store.setState({ note: { kind: 'folder-added', folder: reply.value.root.label } });
      } else if (reply.error.code !== 'user.cancelled') {
        store.setState({ note: { kind: 'folder-failed' } });
      }
    },
    askDelete(row) {
      if (packs.store.getState().status === 'opening') return;
      store.setState({ deletion: { row, isUnderWay: false }, note: null });
    },
    keepPack() {
      if (store.getState().deletion?.isUnderWay === false) store.setState({ deletion: null });
    },
    async deletePack() {
      const { deletion } = store.getState();
      if (deletion === null || deletion.isUnderWay) return;
      // A pack that is just being opened, such as one that was dropped meanwhile, may be this one.
      if (packs.store.getState().status === 'opening') return;
      const { row } = deletion;
      store.setState({ deletion: { row, isUnderWay: true } });
      const { pack, beside } = packs.store.getState();
      const drawn = beside.find(({ item }) => item === row.item);
      if (drawn !== undefined) {
        packs.send({ kind: 'beside', packs: beside.filter((each) => each !== drawn) });
        await api.packs.close(drawn.mountId);
      }
      if (pack?.item === row.item) {
        // Off the map before its files go, so that nothing reads them.
        packs.send({ kind: 'closed' });
        await api.packs.close(pack.mountId);
      }
      const reply = await api.packs.delete(row.item);
      if (reply.ok) {
        const last = await api.settings.get('library.lastPack');
        // Without this the next start would say that the pack is missing.
        if (last.ok && last.value?.uid === row.uid && last.value.contentHash === row.contentHash) {
          await api.settings.set('library.lastPack', null);
        }
      }
      const kind = !reply.ok
        ? 'delete-failed'
        : reply.value.outcome === 'recycled'
          ? 'deleted'
          : 'forgotten';
      store.setState({
        deletion: null,
        note: { kind, name: row.name },
      });
      await reload();
    },
    connect() {
      const stops = [
        api.library.subscribe(() => {
          if (store.getState().isOpen) void reload();
        }),
        api.packs.onUnpacking((unpacking) => {
          // One that arrives after the answer is about nothing any more.
          if (store.getState().opening === 'zip') store.setState({ unpacking });
        }),
      ];
      return () => {
        for (const stop of stops) stop();
      };
    },
    async restore() {
      if (isRestored) return;
      isRestored = true;
      const setting = await api.settings.get('library.lastPack');
      const last = setting.ok ? setting.value : null;
      const item = last === null ? null : await find(last);
      // The person was quicker: what they chose stands.
      if (packs.store.getState().status !== 'none') return;
      if (item === null) reveal(last === null ? null : { kind: 'last-pack-missing' });
      else if (!(await openItem(item))) reveal(null);
    },
    async openKnown(known) {
      const item = await find(known);
      while (packs.store.getState().status === 'opening') await settled();
      if (packs.store.getState().pack?.manifest.contentHash === known.contentHash) return true;
      return item !== null && openItem(item);
    },
  };
}

const models = new WeakMap<PackStore, OpenPackModel>();

/**
 * The one model over `packs`, made at the first call: the dialog and the map's message about an
 * unreadable pack act on the same one.
 */
export function openPackOf(api: OpenPackDeps['api'], packs: PackStore): OpenPackModel {
  let found = models.get(packs);
  if (found === undefined) {
    found = createOpenPack({ api, packs });
    models.set(packs, found);
  }
  return found;
}
