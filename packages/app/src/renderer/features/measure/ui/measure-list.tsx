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
import type { Geodetic } from '@miltiadis/domain';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, EyeGlyph, List, ListRow } from '@/shared/ui/index.ts';
import { figuresOf, nameOf, riseText, summaryOf, textOf, type Wording } from '../lib/readout.ts';
import { legsOf } from '../lib/shape.ts';
import type { Measurement } from '../model/measurement.ts';
import { riseOf, type Rise, type Target } from '../model/measure-state.ts';
import { measureSessionOf, type MeasureSession } from '../model/measure-session.ts';
import { SeveralCard } from './several-card.tsx';
import { MeasureEditor } from './measure-editor.tsx';
import { useWording } from './use-wording.ts';
import type { DrawnGround } from './use-drawn-ground.ts';
import styles from './measure-list.module.css';

export interface MeasureListProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
  /** Something else is in the list around it, which is then not said to be empty. */
  readonly isAmongOthers?: boolean;
  /** Whether a place is on the pack that is on the map. */
  readonly isOnMap: (at: Geodetic) => boolean;
  /** What others know of the ground under the chosen drawing, shown in its card. */
  readonly tells?: ((ground: DrawnGround) => ReactNode) | undefined;
}

interface RowProps {
  readonly measurement: Measurement;
  readonly session: MeasureSession;
  readonly words: Wording;
  readonly rise: Rise | undefined;
  /** Shown on the map: its legs are listed. */
  readonly isShown: boolean;
  /** One of several that are chosen. */
  readonly isAmongChosen: boolean;
  /** What of it is chosen: it can then be changed here. */
  readonly picked: Target | null;
  readonly tells: MeasureListProps['tells'];
  readonly isOnMap: MeasureListProps['isOnMap'];
}

/** What the row and its button do with `target`. */
function rowActions({ session, picked, isAmongChosen }: RowProps, target: Target) {
  const isPicked = picked !== null && picked.leg === target.leg && picked.at === undefined;
  return {
    isSelected: isPicked || (isAmongChosen && target.leg === undefined),
    onPress: () => {
      if (session.store.getState().isChoosingSeveral) session.pickAlso(target.id);
      else if (isPicked) session.dismiss();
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
            {!measurement.isLocked && (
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

function Row(props: RowProps) {
  const { measurement, session, words, rise, isShown, picked, tells, isOnMap } = props;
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
        measurement.points.some(isOnMap) ? '' : t('list.outside'),
        isHidden ? t('list.notShown') : '',
      ]
        .filter((text) => text !== '')
        .join(' · ')}
      {...rowActions(props, { id })}
      below={
        <div ref={below}>
          {isPicked && (
            <MeasureEditor
              measurement={measurement}
              words={words}
              session={session}
              tells={tells}
            />
          )}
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
      {!measurement.isLocked && (
        <Button
          variant="ghost"
          label={t('list.removeLabel', { name })}
          onPress={() => {
            session.remove(id);
          }}
        >
          {t('list.remove')}
        </Button>
      )}
    </ListRow>
  );
}

interface Listed {
  readonly name: string | null;
  readonly members: readonly Measurement[];
}

/** The drawings in their order, each group where its first one stands. */
function inGroups(committed: readonly Measurement[]): readonly Listed[] {
  const listed = new Map<string | number, Measurement[]>();
  for (const each of committed) {
    const key = each.group ?? each.id;
    listed.set(key, [...(listed.get(key) ?? []), each]);
  }
  return Array.from(listed.values(), (members) => ({ name: members[0]?.group ?? null, members }));
}

export function MeasureList({ map, api, isAmongOthers = false, isOnMap, tells }: MeasureListProps) {
  const { t } = useTranslation('measure');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const { subscribe, getState } = session.store;
  const committed = useSyncExternalStore(subscribe, () => getState().committed);
  const shownId = useSyncExternalStore(subscribe, () => getState().shownId);
  const picked = useSyncExternalStore(subscribe, () => getState().picked);
  const rises = useSyncExternalStore(subscribe, () => getState().rises);

  const several = useSyncExternalStore(subscribe, () => getState().several);
  const { t: drawingT } = useTranslation('drawing');
  const above = <SeveralCard session={session} words={words} />;

  if (committed.length === 0) {
    return (
      <>
        {above}
        {!isAmongOthers && <p className={styles['empty']}>{t('list.empty')}</p>}
      </>
    );
  }
  const row = (measurement: Measurement) => (
    <Row
      key={measurement.id}
      isAmongChosen={several.includes(measurement.id)}
      measurement={measurement}
      session={session}
      words={words}
      rise={riseOf(rises, measurement)}
      isShown={measurement.id === shownId}
      picked={measurement.id === picked?.id ? picked : null}
      tells={tells}
      isOnMap={isOnMap}
    />
  );
  return (
    <>
      {above}
      <List label={t('list.label')}>
        {inGroups(committed).map(({ name, members }) => {
          if (name === null) return members.map(row);
          const ids = members.map(({ id }) => id);
          return (
            <ListRow
              key={`group ${name}`}
              label={name}
              detail={drawingT('several.count', { count: ids.length })}
              isSelected={ids.length === several.length && ids.every((id) => several.includes(id))}
              onPress={() => {
                session.pickAll(ids);
              }}
              below={<List label={name}>{members.map(row)}</List>}
            />
          );
        })}
      </List>
    </>
  );
}
