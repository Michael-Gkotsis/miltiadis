import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Wording } from '../lib/readout.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './measure-tools.module.css';
import { RingsEditor } from './rings-editor.tsx';

interface RingsCardProps {
  readonly session: MeasureSession;
  readonly words: Wording;
}

/** The rings that are put down next, beside the tool while it is in use and none are chosen. */
export function RingsCard({ session, words }: RingsCardProps) {
  const { t } = useTranslation('measure');
  const { nextRings, picked } = useSyncExternalStore(
    session.store.subscribe,
    session.store.getState,
  );
  // Those just put down are changed in the list, so that no two cards show rings at once.
  if (picked !== null) return null;
  return (
    <div className={styles['card']}>
      <RingsEditor
        label={t('radii.label')}
        rings={nextRings}
        onChange={session.setNextRings}
        words={words}
        isCompact
      />
    </div>
  );
}
