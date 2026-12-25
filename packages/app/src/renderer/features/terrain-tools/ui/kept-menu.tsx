import { useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ContextMenu, IconButton, type ContextMenuItem } from '@/shared/ui/index.ts';
import { titleOf } from '../lib/names.ts';
import { isOffMap, type Kept } from '../model/kept.ts';
import type { TerrainTools } from '../model/terrain-tools.ts';
import { useNames } from './use-names.ts';

interface KeptMenuProps {
  readonly kept: Kept;
  readonly tools: TerrainTools;
  /** Shows what this view and the other kept ones see together; left out for a line. */
  readonly onSeveral?: () => void;
}

/** What can be done with a kept line or view in its own card; in the list, `widgets/side-panel` has the menu. */
export function KeptMenu({ kept, tools, onSeveral }: KeptMenuProps) {
  const { t } = useTranslation('terrain-tools');
  const words = useNames();
  const box = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const { id } = kept;
  const isHidden = isOffMap(kept);
  /** Not by its own word, so there is nothing to take back here. */
  const isAwayWithOthers = kept.isAway && !kept.isHidden;
  const isLocked = useSyncExternalStore(tools.store.subscribe, () => tools.isLocked(id));
  const items: ContextMenuItem[] = [
    ...(onSeveral === undefined
      ? []
      : [{ id: 'several', label: t('several.menu'), onAction: onSeveral }]),
    {
      id: 'hide',
      label: isHidden ? t('kept.show') : t('kept.hide'),
      ...(isAwayWithOthers ? { isDisabled: true, description: t('kept.awayWithOthers') } : {}),
      onAction: () => {
        tools.setHidden(id, !isHidden);
      },
    },
    {
      id: 'delete',
      label: t('kept.delete'),
      ...(isLocked ? { isDisabled: true, description: t('kept.groupLocked') } : {}),
      onAction: () => {
        tools.remove(id);
      },
    },
  ];
  return (
    <span ref={box}>
      <IconButton
        label={t('kept.more', { name: titleOf(kept, words) })}
        words={t('kept.moreWords')}
        icon={
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth="3" strokeLinecap="round" />
          </svg>
        }
        onPress={() => {
          const rect = box.current?.getBoundingClientRect();
          if (rect !== undefined) setAt({ x: rect.left, y: rect.bottom });
        }}
      />
      <ContextMenu
        at={at}
        label={t('kept.more', { name: titleOf(kept, words) })}
        items={items}
        onClose={() => {
          setAt(null);
        }}
      />
    </span>
  );
}
