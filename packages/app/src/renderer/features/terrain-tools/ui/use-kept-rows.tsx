/**
 * The kept lines and views as rows for a list of everything on the map (M2 plan, T31).
 *
 * @remarks
 * Owns: what the row of each says and shows.
 * Does not own: the list, the groups and the menu of a row (`widgets/side-panel`), or the cards.
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { cssColor } from '@/shared/ui/index.ts';
import { lengthText } from '../lib/length-text.ts';
import { isSeen } from '../lib/overlay.ts';
import { placeNames, titleOf } from '../lib/names.ts';
import { cellsOf } from '../model/answers.ts';
import { isOffMap, type Kept } from '../model/kept.ts';
import { areasOf } from '../model/areas.ts';
import { terrainToolsOf, type TerrainTools } from '../model/terrain-tools.ts';
import type { TerrainToolsProps } from './tool-props.ts';
import styles from './terrain-tools.module.css';
import { useNames } from './use-names.ts';

/** The colour that it has on the map, in the shade that stands off a panel. */
function colorOf({ kind, line }: Kept): string {
  if (kind === 'view') return cssColor('map-viewshed');
  if (line?.sight == null) return cssColor('accent');
  return cssColor(isSeen(line) ? 'success' : 'map-blocked');
}

/** What a kept one says, in one line. */
function useDetail(): (kept: Kept) => string {
  const { t, i18n } = useTranslation('terrain-tools');
  const words = useNames();
  const metres = (value: number): string => lengthText(t, i18n.language, value);
  return (kept) => {
    const { kind, line, counts, problem, radiusM } = kept;
    const { a, b } = placeNames(kept, words);
    const parts: string[] = [];
    if (kind === 'view') {
      parts.push(t('tools.view'), a, t('kept.range', { metres: metres(radiusM) }));
      const all = counts === null ? 0 : cellsOf(counts);
      if (counts !== null && all > 0) {
        const percent = formatMeasure(i18n.language, (100 * counts.seen) / all, 1);
        parts.push(t('kept.visible', { share: t('share', { percent }) }));
      }
    } else {
      if (kind === 'profile') parts.push(t('tools.profile'));
      parts.push(t('kept.fromTo', { a, b }));
      switch (line?.sight?.class) {
        case 'visible':
          parts.push(t('kept.seen'));
          break;
        case 'marginal-visible':
        case 'marginal-hidden':
          parts.push(t('kept.uncertain'));
          break;
        case 'probably-hidden':
          parts.push(t('kept.probablyHidden'));
          break;
        case 'hidden':
          parts.push(t('kept.hidden'));
          break;
        case 'unknown':
          parts.push(t('kept.unknown'));
          break;
        case undefined:
      }
      if (line !== null) parts.push(metres(line.section.lengthMm / 1000));
    }
    if (problem !== null) {
      parts.push(
        problem === 'outside'
          ? t('kept.outside')
          : problem === 'far'
            ? t('kept.far')
            : problem === 'near'
              ? t('kept.near')
              : t('kept.failed'),
      );
    }
    if (isOffMap(kept)) parts.push(t('kept.notShown'));
    return parts.join(' · ');
  };
}

export interface KeptRow {
  readonly id: number;
  readonly groupId: number | null;
  readonly name: string;
  readonly detail: string;
  readonly picture: ReactNode;
  /** Its card is open. */
  readonly isSelected: boolean;
  readonly isOff: boolean;
}

export interface KeptRows {
  readonly tools: TerrainTools;
  /** In the order of the list. */
  readonly items: readonly Pick<KeptRow, 'id' | 'groupId' | 'name' | 'isOff' | 'isSelected'>[];
  /** The row of one of them, for those in sight. */
  readonly rowOf: (id: number) => KeptRow | null;
  /** Closes its card; it stays on the map. */
  readonly close: (id: number) => void;
  /** Moves the map to its first place; without `isAlways` only if that is out of sight. */
  readonly bring: (id: number, isAlways?: boolean) => void;
  /** Shows what several views see together, from the view `id` on; `null` for a line or one off the map. */
  readonly onSeveral: (id: number) => (() => void) | null;
}

export function useKeptRows({ map, terrain, api }: TerrainToolsProps): KeptRows {
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const { subscribe, getState } = tools.store;
  const kept = useSyncExternalStore(subscribe, () => getState().kept);
  const openLine = useSyncExternalStore(subscribe, () => getState().openLine);
  const openView = useSyncExternalStore(subscribe, () => getState().openView);
  const words = useNames();
  const detailOf = useDetail();
  return {
    tools,
    items: kept.map((each) => ({
      id: each.id,
      groupId: each.groupId,
      name: titleOf(each, words),
      isOff: isOffMap(each),
      isSelected: each.id === openLine || each.id === openView,
    })),
    rowOf(id) {
      const its = kept.find((each) => each.id === id);
      if (its === undefined) return null;
      return {
        id,
        groupId: its.groupId,
        name: titleOf(its, words),
        detail: detailOf(its),
        picture: (
          <span
            className={styles['mark']}
            data-kind={its.kind}
            style={{ background: colorOf(its) }}
          />
        ),
        isSelected: id === openLine || id === openView,
        isOff: isOffMap(its),
      };
    },
    close(id) {
      if (id === openLine) tools.clearLine();
      if (id === openView) tools.clearView();
    },
    bring(id, isAlways = false) {
      const at = kept.find((each) => each.id === id)?.a;
      if (at === undefined) return;
      const { west, south, east, north } = map.camera.view();
      const isSeen =
        at.lonDeg >= west && at.lonDeg <= east && at.latDeg >= south && at.latDeg <= north;
      if (isAlways || !isSeen) map.camera.flyTo(at);
    },
    onSeveral(id) {
      const its = kept.find((each) => each.id === id);
      return its?.kind === 'view' && !isOffMap(its) ? overview.openAll : null;
    },
  };
}
