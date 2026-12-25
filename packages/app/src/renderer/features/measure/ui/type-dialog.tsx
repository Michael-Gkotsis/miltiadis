/**
 * The dialog in which a planner makes a type of drawing or changes one (ADR-0074).
 *
 * @remarks
 * Owns: the fields and what a new type begins with: a plain line, or the look of the drawing it is made of.
 * Does not own: keeping the type (`../model/type-keeping.ts`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, Select, TextField } from '@/shared/ui/index.ts';
import { hasFill, type MeasureKind } from '../model/kinds.ts';
import { firstLookOf } from '../model/look.ts';
import { FIGURE_STYLE, FIRST_MARKER } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import type { MeasureState } from '../model/measure-state.ts';
import { lookFrom, type OwnType } from '../model/own-types.ts';
import { useDrawTools, type DrawKind } from './draw-tools.ts';
import { LookEditor } from './look-editor.tsx';
import { MarkerEditor } from './marker-editor.tsx';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';

type Draft = Omit<OwnType, 'id'>;

const PLAIN: Draft = {
  name: '',
  meaning: '',
  kind: 'line',
  look: firstLookOf('line'),
  paint: 'black',
  labelStyle: FIGURE_STYLE,
  marker: null,
};

type InHand = NonNullable<MeasureState['typeInHand']>;

function draftOf(session: MeasureSession, inHand: InHand): Draft {
  const { committed, ownTypes, picked } = session.store.getState();
  const old = ownTypes.find(({ id }) => id === inHand);
  if (old !== undefined) return old;
  const chosen = inHand === 'of-chosen' ? committed.find(({ id }) => id === picked?.id) : undefined;
  // Range rings and words have no look that a type could give.
  if (chosen === undefined || ['rings', 'bearing', 'text', 'note'].includes(chosen.kind)) {
    return PLAIN;
  }
  return { ...PLAIN, name: chosen.label, ...lookFrom(chosen) };
}

const isDrawKind = (kind: MeasureKind, kinds: readonly DrawKind[]): kind is DrawKind =>
  kinds.some((each) => each === kind);

function TypeFields({
  session,
  inHand,
}: {
  readonly session: MeasureSession;
  readonly inHand: InHand;
}) {
  const { t } = useTranslation('drawing');
  const [type, setType] = useState(() => draftOf(session, inHand));
  const [isMissing, setIsMissing] = useState(false);
  const tools = useDrawTools();
  const { name, meaning, kind, look, paint, marker } = type;
  const isOld = typeof inHand === 'number';
  // SAFETY: the keys of the table are the kinds that it is typed by.
  const kinds = (Object.keys(tools) as DrawKind[]).filter(
    (each) => each !== 'text' && each !== 'note',
  );
  const change = (to: Partial<Draft>): void => {
    setType({ ...type, ...to });
  };
  const close = (): void => {
    session.store.setState({ typeInHand: null });
  };
  const keep = (): void => {
    if (name.trim() === '') {
      setIsMissing(true);
      return;
    }
    const kept = { ...type, name: name.trim() };
    const { picked } = session.store.getState();
    if (isOld) session.changeType({ ...kept, id: inHand });
    else session.addType(kept, inHand === 'of-chosen' ? (picked?.id ?? null) : null);
    close();
  };
  return (
    <form
      className={styles['fields']}
      onSubmit={(event) => {
        event.preventDefault();
        keep();
      }}
    >
      <TextField
        label={t('types.name')}
        value={name}
        onChange={(next) => {
          setIsMissing(false);
          change({ name: next });
        }}
        {...(isMissing ? { error: t('types.nameNeeded') } : {})}
      />
      <TextField
        label={t('types.meaning')}
        description={t('types.meaningHelp')}
        value={meaning}
        onChange={(next) => {
          change({ meaning: next });
        }}
      />
      <Select
        label={t('types.tool')}
        value={isDrawKind(kind, kinds) ? kind : 'line'}
        options={kinds.map((each) => ({ value: each, label: tools[each].label }))}
        onChange={(next) => {
          change({
            kind: next,
            look: firstLookOf(next),
            marker:
              next === 'marker' ? { icon: FIRST_MARKER.icon, sizePx: FIRST_MARKER.sizePx } : null,
          });
        }}
      />
      <PaintChoice
        of={t('types.type')}
        value={paint}
        onChange={(next) => {
          change({ paint: next });
        }}
      />
      {marker === null ? (
        <LookEditor
          of={t('types.type')}
          hasEnds={!hasFill(kind) || kind === 'corridor'}
          hasFill={hasFill(kind)}
          value={look}
          paint={paint}
          onChange={(next) => {
            change({ look: next });
          }}
        />
      ) : (
        <MarkerEditor
          value={{ ...marker, number: 1 }}
          isOfType
          paint={paint}
          onChange={({ icon, sizePx }) => {
            change({ marker: { icon, sizePx } });
          }}
        />
      )}
      {isOld && <p className={styles['help']}>{t('types.changes')}</p>}
      <span className={styles['buttons']}>
        {isOld && (
          <Button
            variant="danger"
            onPress={() => {
              session.removeType(inHand);
              close();
            }}
          >
            {t('types.remove')}
          </Button>
        )}
        <Button variant="primary" onPress={keep}>
          {t('types.keep')}
        </Button>
      </span>
    </form>
  );
}

export function TypeDialog({ session }: { readonly session: MeasureSession }) {
  const { t } = useTranslation('drawing');
  const { subscribe, getState, setState } = session.store;
  const inHand = useSyncExternalStore(subscribe, () => getState().typeInHand);
  return (
    <Dialog
      isOpen={inHand !== null}
      onOpenChange={() => {
        setState({ typeInHand: null });
      }}
      title={typeof inHand === 'number' ? t('types.dialogEdit') : t('types.dialogNew')}
      closeLabel={t('types.close')}
    >
      {inHand !== null && <TypeFields key={inHand} session={session} inHand={inHand} />}
    </Dialog>
  );
}
