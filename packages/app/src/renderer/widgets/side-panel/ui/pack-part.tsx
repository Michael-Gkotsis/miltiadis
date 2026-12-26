import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import {
  AddedHeights,
  AddHeightsButton,
  SmallerCopyButton,
  createAddHeights,
  createJoinPacks,
  createNewPack,
  JoinPacks,
  NewPack,
  type AddHeightsDeps,
  type NewPackDeps,
  type NewPackProps,
} from '@/features/new-pack/index.ts';
import { OpenPack, openPackOf, type OpenPackProps } from '@/features/open-pack/index.ts';
import { byWorth, RegionList, regionOf } from '@/features/region-packs/index.ts';
import { createIpcNewPack } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { useCommands } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import styles from './side-panel.module.css';

export interface PackPartProps {
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: OpenPackProps['api'] & Omit<NewPackDeps['api'] & AddHeightsDeps['api'], 'newPack'>;
  /** Its panel is open; closed, only the dialogs show. */
  readonly isOpen: boolean;
  /** Told when a dialog closes over work that goes on, whose line stands here. */
  readonly onWork: () => void;
}

const now = (): number => performance.now();

/**
 * The open terrain pack and the ways to another. It goes on while its panel is closed: it opens
 * the pack of the last start, takes what is dropped on the window and holds the dialogs.
 */
export function PackPart({ map, packs, terrain, api, isOpen, onWork }: PackPartProps) {
  const [withFiles] = useState(() => ({ ...api, newPack: createIpcNewPack() }));
  const { t } = useTranslation('join-packs');
  const [region] = useState(() => regionOf({ api, packs }));
  const [joinPacks] = useState(() =>
    createJoinPacks({
      api: withFiles.newPack,
      now,
      nameFor: ([first = '', second = '', ...others]) =>
        others.length > 0
          ? t('more', { first, second, count: others.length })
          : second === ''
            ? first
            : t('two', { first, second }),
    }),
  );
  const [newPack] = useState(() => createNewPack({ api: withFiles, now }));
  const [addHeights] = useState(() => createAddHeights({ api: withFiles, packs }));
  const isMakingPack = useSyncExternalStore(
    newPack.store.subscribe,
    () => newPack.store.getState().isOpen,
  );
  const isAddingHeights = useSyncExternalStore(
    addHeights.store.subscribe,
    () => addHeights.store.getState().isOpen,
  );
  const isAtWork = useSyncExternalStore(newPack.store.subscribe, () => {
    const { isOpen, build } = newPack.store.getState();
    return !isOpen && build !== null;
  });
  const isAddingOn = useSyncExternalStore(addHeights.store.subscribe, () => {
    const { isOpen, adding } = addHeights.store.getState();
    return !isOpen && adding !== null;
  });
  const isJoining = useSyncExternalStore(joinPacks.store.subscribe, () => {
    const { isOpen, build } = joinPacks.store.getState();
    return !isOpen && build !== null;
  });
  useEffect(() => {
    if (isAtWork || isAddingOn || isJoining) onWork();
  }, [isAtWork, isAddingOn, isJoining, onWork]);
  useEffect(
    () =>
      region.onJoin(({ beside, round }) => {
        const open = packs.store.getState().pack?.item;
        if (open === undefined) return;
        joinPacks.show({
          // As on the map: of two that are alike, the first counts.
          packs: [...region.store.getState().rows].sort(byWorth).map(({ item, name, extent }) => ({
            item,
            name,
            box: [
              extent.minLonE7 / 1e7,
              extent.minLatE7 / 1e7,
              extent.maxLonE7 / 1e7,
              extent.maxLatE7 / 1e7,
            ],
          })),
          open,
          beside,
          round: round === null ? null : [round.lonDeg, round.latDeg],
        });
      }),
    [region, packs, joinPacks],
  );
  const canAddHeights = useSyncExternalStore(
    packs.store.subscribe,
    () => (packs.store.getState().pack?.manifest.analysisGrid ?? null) !== null,
  );
  const canJoin = useSyncExternalStore(
    region.store.subscribe,
    () => region.store.getState().rows.length > 1,
  );
  useCommands({
    ...(canAddHeights
      ? {
          betterHeights() {
            addHeights.show();
            return undefined;
          },
        }
      : {}),
    ...(canJoin
      ? {
          joinPacks() {
            region.join({ beside: null, round: null });
            return undefined;
          },
        }
      : {}),
    openPack() {
      openPackOf(api, packs).show();
      return undefined;
    },
    newPack() {
      newPack.show();
      return undefined;
    },
  });
  const [leaveNewPack] = useState(() => () => {
    // Asked now, not when this was drawn: a drop can come right after the dialog appeared.
    if (newPack.store.getState().isOpen) newPack.hide();
  });
  /** Opens the pack in the middle of a large area and shows all of it: the region draws the others beside it. */
  const openArea: NewPackProps['onOpenArea'] = (items, [west, south, east, north]) => {
    const [lonE7, latE7] = [((west + east) / 2) * 1e7, ((south + north) / 2) * 1e7];
    const middle = region.store
      .getState()
      .rows.find(
        ({ item, extent }) =>
          items.includes(item) &&
          extent.minLonE7 <= lonE7 &&
          extent.maxLonE7 >= lonE7 &&
          extent.minLatE7 <= latE7 &&
          extent.maxLatE7 >= latE7,
      );
    const item = middle?.item ?? items[0];
    if (item === undefined) return;
    void openPackOf(api, packs)
      .open(item)
      .then(() => map?.camera.fitBox({ west, south, east, north }));
  };
  const offers = useMemo(
    () => ({
      'open-pack': { run: openPackOf(api, packs).show },
      'new-pack': { run: newPack.show },
      'better-heights': { run: canAddHeights ? addHeights.show : null },
    }),
    [api, packs, newPack, addHeights, canAddHeights],
  );
  useGuideOffers(offers);
  return (
    <div className={styles['pack']}>
      <NewPack
        model={newPack}
        now={now}
        onOpenPack={(item) => {
          void openPackOf(api, packs).open(item);
        }}
        onOpenArea={openArea}
      />
      <JoinPacks
        model={joinPacks}
        now={now}
        onOpenPack={(item) => {
          void openPackOf(api, packs).open(item);
        }}
      />
      {isOpen && <RegionList region={region} packs={packs} />}
      <OpenPack
        api={api}
        packs={packs}
        isListed={isOpen}
        onNewPack={newPack.show}
        onMapFiles={isAddingHeights ? addHeights.takeDropped : newPack.takeDropped}
        isMakingPack={isMakingPack || isAddingHeights}
        onFinishedPack={isAddingHeights ? null : leaveNewPack}
        actions={
          <>
            <AddHeightsButton model={addHeights} packs={packs} />
            <SmallerCopyButton model={newPack} packs={packs} />
          </>
        }
      />
      <AddedHeights
        isListed={isOpen}
        model={addHeights}
        packs={packs}
        terrain={terrain}
        map={map}
      />
    </div>
  );
}
