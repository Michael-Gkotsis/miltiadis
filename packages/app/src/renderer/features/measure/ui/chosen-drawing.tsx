/**
 * The chosen drawing under the list: what it is, the fields that change it, and its legs.
 *
 * @remarks
 * Owns: its figures in full, and the legs as rows, each lit up on the map and removable.
 * Does not own: the fields (`measure-editor.tsx`), the place of the card (`widgets/side-panel`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, List, ListRow } from '@/shared/ui/index.ts';
import { figuresOf, nameOf, riseText, summaryOf, textOf, type Wording } from '../lib/readout.ts';
import { legsOf } from '../lib/shape.ts';
import type { Measurement } from '../model/measurement.ts';
import { measureSessionOf, type MeasureSession } from '../model/measure-session.ts';
import { idOfChosen, riseOf } from '../model/measure-state.ts';
import styles from './measure-editor.module.css';
import { MeasureEditor } from './measure-editor.tsx';
import type { DrawnGround } from './use-drawn-ground.ts';
import { useWording } from './use-wording.ts';

export interface ChosenDrawingProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
  /** What others know of the ground under it. */
  readonly tells?: ((ground: DrawnGround) => ReactNode) | undefined;
}

interface LegsProps {
  readonly measurement: Measurement;
  readonly session: MeasureSession;
  readonly words: Wording;
}

function Legs({ measurement, session, words }: LegsProps) {
  const { t } = useTranslation('measure');
  const { subscribe, getState } = session.store;
  const picked = useSyncExternalStore(subscribe, () => getState().picked);
  const { id } = measurement;
  const name = nameOf(words, measurement);
  return (
    <List label={t('list.legs', { name })}>
      {legsOf(measurement).map((_, leg) => {
        const legName = t('list.leg', { number: String(leg + 1) });
        const isPicked = picked?.leg === leg && picked.at === undefined;
        return (
          <ListRow
            key={leg}
            label={legName}
            detail={textOf(summaryOf(words, measurement, leg))}
            isSelected={isPicked}
            onPress={() => {
              session.pick(isPicked ? { id } : { id, leg });
            }}
            onHint={(isOn) => {
              session.hint(isOn ? { id, leg } : null);
            }}
          >
            {!session.isLocked(id) && (
              <Button
                variant="ghost"
                label={t('list.removeLeg', { leg: legName, name })}
                onPress={() => {
                  session.removeLeg(id, leg);
                }}
              >
                {t('list.remove')}
              </Button>
            )}
          </ListRow>
        );
      })}
    </List>
  );
}

export function ChosenDrawing({ map, api, tells }: ChosenDrawingProps) {
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const { subscribe, getState } = session.store;
  const chosen = useSyncExternalStore(subscribe, () => {
    const state = getState();
    return state.committed.find(({ id }) => id === idOfChosen(state));
  });
  const rises = useSyncExternalStore(subscribe, () => getState().rises);
  if (chosen === undefined) return null;
  const figures = [figuresOf(words, chosen), riseText(words, riseOf(rises, chosen))];
  return (
    <>
      <p className={styles['figures']}>{figures.filter((text) => text !== '').join(' · ')}</p>
      <MeasureEditor measurement={chosen} words={words} session={session} tells={tells} />
      {legsOf(chosen).length > 1 && <Legs measurement={chosen} words={words} session={session} />}
    </>
  );
}
