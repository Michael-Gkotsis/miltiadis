import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/index.ts';
import { nameOf } from '../lib/readout.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './measure-list.module.css';

/** Says which drawing was removed last, with the button that brings it back. */
export function RemovedNote({ session }: { readonly session: MeasureSession }) {
  const { t } = useTranslation('measure');
  const { subscribe, getState } = session.store;
  const isEmpty = useSyncExternalStore(subscribe, () => getState().committed.length === 0);
  const removed = useSyncExternalStore(subscribe, () => getState().removed);
  const name = removed === null ? '' : nameOf({ t }, removed.drawing);
  if (isEmpty && removed === null) return null;
  // The region is there before its text, so that the text is read when it comes.
  return (
    <div role="status">
      {removed !== null && (
        <div className={styles['removed']}>
          <span className={styles['what']}>{t('list.removed', { name })}</span>
          <Button
            variant="ghost"
            label={t('list.bringBackLabel', { name })}
            onPress={session.bringBack}
          >
            {t('list.bringBack')}
          </Button>
        </div>
      )}
    </div>
  );
}
