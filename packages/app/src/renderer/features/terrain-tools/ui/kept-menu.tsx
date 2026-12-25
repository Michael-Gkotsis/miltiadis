import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ContextMenu, IconButton, type ContextMenuItem } from '@/shared/ui/index.ts';
import { titleOf } from '../lib/names.ts';
import { isOffMap, type Kept } from '../model/kept.ts';
import type { TerrainTools } from '../model/terrain-tools.ts';
import { useNames } from './use-names.ts';

interface KeptMenuProps {
  readonly kept: Kept;
  readonly tools: TerrainTools;
  /** In its own card, where it is open already. */
  readonly isInCard?: boolean;
  /** Shows what this view and the other kept ones see together; left out for a line. */
  readonly onSeveral?: () => void;
}

/** What can be done with a kept line or view: open, rename, hide, delete. */
export function KeptMenu({ kept, tools, isInCard = false, onSeveral }: KeptMenuProps) {
  const { t } = useTranslation('terrain-tools');
  const words = useNames();
  const box = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const { id, kind } = kept;
  const isHidden = isOffMap(kept);
  const items: ContextMenuItem[] = [
    ...(isInCard
      ? []
      : [
          {
            id: 'open',
            label: kind === 'view' ? t('kept.openView') : t('kept.openLine'),
            onAction: () => {
              tools.open(id);
            },
          },
          {
            id: 'rename',
            label: t('kept.rename'),
            onAction: () => {
              tools.open(id, true);
            },
          },
        ]),
    ...(onSeveral === undefined
      ? []
      : [{ id: 'several', label: t('several.menu'), onAction: onSeveral }]),
    {
      id: 'hide',
      label: isHidden ? t('kept.show') : t('kept.hide'),
      onAction: () => {
        tools.setHidden(id, !isHidden);
      },
    },
    {
      id: 'delete',
      label: t('kept.delete'),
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
