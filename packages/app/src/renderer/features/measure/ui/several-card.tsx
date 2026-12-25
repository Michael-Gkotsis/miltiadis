import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/index.ts';
import { hasFill } from '../model/kinds.ts';
import type { Wording } from '../lib/readout.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { ChangeEditor } from './change-editor.tsx';
import { LookEditor } from './look-editor.tsx';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';

/** What stands over the list of drawings: undo and redo, choosing several, and what is done to them. */
export function SeveralCard({
  session,
  words,
}: {
  readonly session: MeasureSession;
  readonly words: Wording;
}) {
  const { t } = useTranslation('drawing');
  const { subscribe, getState, setState } = session.store;
  const canUndo = useSyncExternalStore(subscribe, () => getState().canUndo);
  const canRedo = useSyncExternalStore(subscribe, () => getState().canRedo);
  const several = useSyncExternalStore(subscribe, () => getState().several);
  const isChoosing = useSyncExternalStore(subscribe, () => getState().isChoosingSeveral);
  const committed = useSyncExternalStore(subscribe, () => getState().committed);
  const chosen = committed.filter(({ id }) => several.includes(id));
  const [first] = chosen;
  if (committed.length === 0 && !canUndo && !canRedo) return null;
  const ids = chosen.map(({ id }) => id);
  return (
    <div className={styles['above']}>
      <span className={styles['pairs']} role="group" aria-label={t('history.label')}>
        <Button isDisabled={!canUndo} onPress={session.undo}>
          {t('history.undo')}
        </Button>
        <Button isDisabled={!canRedo} onPress={session.redo}>
          {t('history.redo')}
        </Button>
        {committed.length > 1 && (
          <>
            <Button
              isPressed={isChoosing}
              onPress={() => {
                if (!isChoosing) session.send({ type: 'choose', tool: 'select' });
                setState({ isChoosingSeveral: !isChoosing });
              }}
            >
              {t('several.choose')}
            </Button>
            <Button
              onPress={() => {
                if (first === undefined)
                  session.pickAll(committed.map(({ id }) => id).filter(session.isShownOnMap));
                else session.dismiss();
              }}
            >
              {first === undefined ? t('several.all') : t('several.none')}
            </Button>
          </>
        )}
      </span>
      {isChoosing && <p className={styles['help']}>{t('several.chooseHelp')}</p>}
      {first !== undefined && (
        <section className={styles['fields']} aria-label={t('several.label')}>
          <p className={styles['count']} aria-live="polite">
            {t('several.count', { count: chosen.length })}
          </p>
          <PaintChoice
            of={t('several.label')}
            value={first.paint}
            onChange={(paint) => {
              session.arrange.alter(ids, (each) => ({ ...each, paint }));
            }}
          />
          <LookEditor
            of={t('several.label')}
            hasEnds
            hasFill={chosen.some(({ kind }) => hasFill(kind))}
            value={first.look}
            paint={first.paint}
            onChange={(look) => {
              // Only what was changed: each keeps the rest of its own look.
              const changed = Object.entries(look).filter(([key, value]) => {
                // SAFETY: the keys of a look are those of its type.
                return first.look[key as keyof typeof look] !== value;
              });
              session.arrange.look(ids, Object.fromEntries(changed));
            }}
          />
          <ChangeEditor session={session} words={words} chosen={chosen} />
        </section>
      )}
    </div>
  );
}
