/**
 * The kept lines and views as text, for the list of what is drawn on the map (M2 plan, T31).
 *
 * @remarks
 * Owns: a row for each, with what it says, and the menu that opens, renames, hides and deletes it.
 * Does not own: the list's place beside the measurements (`widgets/layers-panel`) or the cards.
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { cssColor, List, ListRow } from '@/shared/ui/index.ts';
import { lengthText } from '../lib/length-text.ts';
import { isSeen } from '../lib/overlay.ts';
import { placeNames, titleOf } from '../lib/names.ts';
import { isOffMap, type Kept } from '../model/kept.ts';
import { areasOf } from '../model/areas.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { KeptMenu } from './kept-menu.tsx';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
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
      const all =
        counts === null ? 0 : counts.seen + counts.marginal + counts.hidden + counts.unknown;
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
      parts.push(problem === 'outside' ? t('kept.outside') : t('kept.failed'));
    }
    if (isOffMap(kept)) parts.push(t('kept.notShown'));
    return parts.join(' · ');
  };
}

export function KeptList({ map, terrain, api }: TerrainToolsProps) {
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const { subscribe, getState } = tools.store;
  const kept = useSyncExternalStore(subscribe, () => getState().kept);
  const openLine = useSyncExternalStore(subscribe, () => getState().openLine);
  const openView = useSyncExternalStore(subscribe, () => getState().openView);
  const words = useNames();
  const detailOf = useDetail();
  if (kept.length === 0) return null;
  return (
    <List label={t('kept.list')}>
      {kept.map((each) => {
        const { id, kind } = each;
        const isOpen = id === openLine || id === openView;
        return (
          <ListRow
            key={id}
            label={titleOf(each, words)}
            detail={detailOf(each)}
            mark={
              <span
                className={styles['mark']}
                data-kind={kind}
                style={{ background: colorOf(each) }}
              />
            }
            isSelected={isOpen}
            onPress={() => {
              if (!isOpen) tools.open(id);
              else if (id === openLine) tools.clearLine();
              else tools.clearView();
            }}
          >
            <KeptMenu
              kept={each}
              tools={tools}
              {...(kind === 'view' && !isOffMap(each) ? { onSeveral: overview.openAll } : {})}
            />
          </ListRow>
        );
      })}
    </List>
  );
}

/** Whether anything is kept, for a list that would else say that it is empty. */
export function useHasKept({ map, terrain, api }: TerrainToolsProps): boolean {
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  return useSyncExternalStore(tools.store.subscribe, () => tools.store.getState().kept.length > 0);
}
