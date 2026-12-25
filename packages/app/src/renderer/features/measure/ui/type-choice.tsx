import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Select } from '@/shared/ui/index.ts';
import type { Measurement } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { canBeOf } from '../model/own-types.ts';
import styles from './measure-editor.module.css';

const NONE = 'none';

/** Which of the planner's own types a drawing is of, and the way to its meaning. */
export function TypeChoice({
  measurement,
  session,
}: {
  readonly measurement: Measurement;
  readonly session: MeasureSession;
}) {
  const { t } = useTranslation('drawing');
  const { subscribe, getState, setState } = session.store;
  const ownTypes = useSyncExternalStore(subscribe, () => getState().ownTypes);
  const { id, kind, typeId } = measurement;
  const fitting = ownTypes.filter((type) => type.id === typeId || canBeOf(kind, type));
  return (
    <>
      {fitting.length > 0 && (
        <Select
          label={t('types.type')}
          value={typeId === null ? NONE : String(typeId)}
          options={[
            { value: NONE, label: t('types.none') },
            ...fitting.map((type) => ({ value: String(type.id), label: type.name })),
          ]}
          onChange={(next) => {
            session.giveType(id, next === NONE ? null : Number(next));
          }}
        />
      )}
      <span className={styles['pairs']}>
        <Button
          onPress={() => {
            setState({ typeInHand: typeId ?? 'of-chosen' });
          }}
        >
          {typeId === null ? t('types.from') : t('types.edit')}
        </Button>
        <Button
          onPress={() => {
            setState({ meaningOf: 'chosen' });
          }}
        >
          {t('meaning.open')}
        </Button>
      </span>
    </>
  );
}
