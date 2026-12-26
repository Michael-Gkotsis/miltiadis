/**
 * Keeps the map on the open terrain pack, with names in the language of the interface
 * (M1 plan 2.4, 3.5, 8), and hears from it when the pack's files stop answering.
 *
 * @remarks
 * Owns: telling the map which packs to draw: at once, at each opening and at each change of language;
 * marking the first complete frame of each opening; and passing a failed read of the pack on, to the
 * pack store and to the diagnostics log.
 * Does not own: opening a pack (`features/open-pack`), the store (`entities/terrain-pack`) or the
 * drawing (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: the map hears of a new pack inside the store's own call to its subscribers, so it has
 * let go of the earlier mount before main closes it.
 */
import type { i18n as I18n } from 'i18next';
import type { PackState, PackStore } from '@/entities/terrain-pack/index.ts';
import type { BasePack, MapAdapter } from '@/shared/map-adapter/index.ts';
import { markPackDrawn } from '@/shared/perf/index.ts';
import type { Report } from '../report.ts';

/** Follows `packs` and the language for as long as the application runs. */
export function showPack(
  map: MapAdapter,
  { store, send }: PackStore,
  i18n: I18n,
  report: Pick<Report, 'error'>,
  /** Hears of a pack beside the open one whose files stopped answering. */
  onBesideFailure: (mountId: string) => void,
): void {
  let shown: BasePack | null = null;
  let besideShown: PackState['beside'] = [];
  let overviewShown: PackState['overview'] = null;
  // The map says it once for each opening.
  map.onPackReadFailure((error, mountId) => {
    report.error('map-pack-read', error);
    if (mountId === store.getState().pack?.mountId) send({ kind: 'read-failed' });
    else onBesideFailure(mountId);
  });
  const show = (): void => {
    const { pack, beside, overview } = store.getState();
    const labelLocale = i18n.language === 'el' ? 'el' : 'en';
    const isSame =
      (shown?.manifest ?? null) === (pack?.manifest ?? null) &&
      beside === besideShown &&
      overview === overviewShown &&
      (shown === null || shown.labelLocale === labelLocale);
    if (isSame) return;
    const isOpening = pack !== null && pack.manifest !== shown?.manifest;
    shown = pack && { mountId: pack.mountId, manifest: pack.manifest, labelLocale };
    besideShown = beside;
    overviewShown = overview;
    const drawn = map.setBasePack(
      shown,
      beside.map(({ mountId, manifest }) => ({ mountId, manifest, labelLocale })),
      overview,
    );
    if (isOpening) void drawn.then(markPackDrawn);
  };
  store.subscribe(show);
  i18n.on('languageChanged', show);
  show();
}
