import type { ItemId } from '@miltiadis/domain';
import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/index.ts';
import type { Box } from '../model/area.ts';
import { isUnfinished, type NewPackModel } from '../model/new-pack.ts';
import { NewPackDialog } from './new-pack-dialog.tsx';
import styles from './new-pack.module.css';

export interface NewPackProps {
  readonly model: NewPackModel;
  /** The clock that the model was made with. */
  readonly now: () => number;
  /** Opens the finished pack on the map. */
  readonly onOpenPack: (item: ItemId) => void;
  /** Opens the finished packs of a large area, which covers this box, as one map. */
  readonly onOpenArea: (items: readonly ItemId[], area: Box) => void;
}

/**
 * The dialog "New pack from files" and, while it is closed over a build, the line that says how the
 * build stands.
 */
export function NewPack({ model, now, onOpenPack, onOpenArea }: NewPackProps) {
  const { t } = useTranslation('new-pack');
  const state = useSyncExternalStore(model.store.subscribe, model.store.getState);
  const { build, isOpen, name } = state;

  useEffect(() => model.connect(), [model]);

  const words = {
    running: t('status.building', { name }),
    built: t('status.ready', { name }),
    failed: t('status.failed', { name }),
    area:
      build?.kind === 'area' && isUnfinished(build.area)
        ? t('status.failed', { name })
        : t('status.ready', { name }),
  };
  return (
    <>
      {build !== null && !isOpen && (
        <section className={styles['status']} aria-label={t('status.label')}>
          <span role="status" className={styles['text']}>
            {words[build.kind]}
          </span>
          <Button onPress={model.show}>{t('status.show')}</Button>
        </section>
      )}
      <NewPackDialog
        model={model}
        state={state}
        now={now}
        onOpenPack={onOpenPack}
        onOpenArea={onOpenArea}
      />
    </>
  );
}
