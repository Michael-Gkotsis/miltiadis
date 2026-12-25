/**
 * Every finished drawing as text, with its legs, the fields that change it and a way to remove it
 * (M1 plan 8).
 *
 * @remarks
 * Owns: the rows. What is drawn on the map is in them as words, for those who do not see the map; the
 * row that the pointer or the keyboard is on is lit up on the map.
 * Does not own: the drawings (`../model`) or their figures (`../lib`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, EyeGlyph, List, ListRow } from '@/shared/ui/index.ts';
import { figuresOf, nameOf, riseText, summaryOf, textOf, type Wording } from '../lib/readout.ts';
import { legsOf } from '../lib/shape.ts';
import type { Measurement } from '../model/measurement.ts';
import {
  riseOf,
  measureSessionOf,
  type MeasureSession,
  type Rise,
  type Target,
} from '../model/measure-session.ts';
import { MeasureEditor } from './measure-editor.tsx';
import { RemovedNote } from './removed-note.tsx';
import { useWording } from './use-wording.ts';
import styles from './measure-list.module.css';

export interface MeasureListProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
  /** Something else is in the list around it, which is then not said to be empty. */
  readonly isAmongOthers?: boolean;
}

interface RowProps {
  readonly measurement: Measurement;
  readonly session: MeasureSession;
  readonly words: Wording;
  readonly rise: Rise | undefined;
  /** Shown on the map: its legs are listed. */
  readonly isShown: boolean;
  /** What of it is chosen: it can then be changed here. */
  readonly picked: Target | null;
}

/** What the row and its button do with `target`. */
function rowActions({ session, picked }: RowProps, target: Target) {
  const isPicked = picked !== null && picked.leg === target.leg && picked.at === undefined;
  return {
    isSelected: isPicked,
    onPress: () => {
      if (isPicked) session.dismiss();
      else session.pick(target);
    },
    onHint: (isOn: boolean) => {
      session.hint(isOn ? target : null);
    },
  };
}

function Legs(props: RowProps) {
  const { measurement, session, words } = props;
  const { t } = useTranslation('measure');
  const { id } = measurement;
  const name = nameOf(words, measurement);
  return (
    <List label={t('list.legs', { name })}>
      {legsOf(measurement).map((_, leg) => {
        const legName = t('list.leg', { number: String(leg + 1) });
        return (
          <ListRow
            key={leg}
            label={legName}
            detail={textOf(summaryOf(words, measurement, leg))}
            {...rowActions(props, { id, leg })}
          >
            <Button
              variant="ghost"
              label={t('list.removeLeg', { leg: legName, name })}
              onPress={() => {
                session.removeLeg(id, leg);
              }}
            >
              {t('list.remove')}
            </Button>
          </ListRow>
        );
      })}
    </List>
  );
}

function Row(props: RowProps) {
  const { measurement, session, words, rise, isShown, picked } = props;
  const { t } = useTranslation('measure');
  const { id, isHidden = false } = measurement;
  const name = nameOf(words, measurement);
  const below = useRef<HTMLDivElement>(null);
  const isPicked = picked !== null;
  // Chosen on the map, it may stand far down in the list.
  useEffect(() => {
    if (isPicked) below.current?.parentElement?.scrollIntoView({ block: 'nearest' });
  }, [isPicked]);
  return (
    <ListRow
      label={name}
      isFaded={isHidden}
      detail={[
        figuresOf(words, measurement),
        riseText(words, rise),
        isHidden ? t('list.notShown') : '',
      ]
        .filter((text) => text !== '')
        .join(' · ')}
      {...rowActions(props, { id })}
      below={
        <div ref={below}>
          {isPicked && <MeasureEditor measurement={measurement} words={words} session={session} />}
          {isShown && legsOf(measurement).length > 1 && <Legs {...props} />}
        </div>
      }
    >
      <Button
        variant="ghost"
        label={isHidden ? t('list.show', { name }) : t('list.hide', { name })}
        onPress={() => {
          session.setHidden(id, !isHidden);
        }}
      >
        <EyeGlyph isCrossed={isHidden} />
      </Button>
      <Button
        variant="ghost"
        label={t('list.removeLabel', { name })}
        onPress={() => {
          session.remove(id);
        }}
      >
        {t('list.remove')}
      </Button>
    </ListRow>
  );
}

export function MeasureList({ map, api, isAmongOthers = false }: MeasureListProps) {
  const { t } = useTranslation('measure');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const { subscribe, getState } = session.store;
  const committed = useSyncExternalStore(subscribe, () => getState().committed);
  const shownId = useSyncExternalStore(subscribe, () => getState().shownId);
  const picked = useSyncExternalStore(subscribe, () => getState().picked);
  const rises = useSyncExternalStore(subscribe, () => getState().rises);

  if (committed.length === 0) {
    return (
      <>
        {!isAmongOthers && <p className={styles['empty']}>{t('list.empty')}</p>}
        <RemovedNote session={session} />
      </>
    );
  }
  return (
    <>
      <List label={t('list.label')}>
        {committed.map((measurement) => (
          <Row
            key={measurement.id}
            measurement={measurement}
            session={session}
            words={words}
            rise={riseOf(rises, measurement)}
            isShown={measurement.id === shownId}
            picked={measurement.id === picked?.id ? picked : null}
          />
        ))}
      </List>
      <RemovedNote session={session} />
    </>
  );
}
