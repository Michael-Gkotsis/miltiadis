/**
 * What can be done to the chosen drawings, one or several (ADR-0074).
 *
 * @remarks
 * Owns: the buttons and the fields, and which of them suit what is chosen.
 * Does not own: what they do (`../model/arranging.ts`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Select } from '@/shared/ui/index.ts';
import {
  canSimplify,
  conversionsOf,
  isPlainLine,
  leastApartOf,
  reversed,
  simpler,
} from '../lib/changes.ts';
import { metresText, nameOf, type Wording } from '../lib/readout.ts';
import { groupOf } from '../model/in-groups.ts';
import type { MeasureKind } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './measure-editor.module.css';
import { NumberField } from './number-field.tsx';
import { SIMPLIFY_PX } from './use-drawing-commands.ts';

interface ChangeEditorProps {
  readonly session: MeasureSession;
  readonly words: Wording;
  /** One or more. */
  readonly chosen: readonly Measurement[];
}

const ALONG_M = 1_000;

const NO_GROUP = 'none';
const DIFFERENT = 'different';

/** The group that the chosen ones are in; the choice of another moves them there. */
function GroupChoice({ session, chosen }: Pick<ChangeEditorProps, 'session' | 'chosen'>) {
  const { t } = useTranslation('drawing');
  const { subscribe, getState } = session.store;
  const groups = useSyncExternalStore(subscribe, () => getState().groups);
  const its = new Set(chosen.map((each) => groupOf(groups, each)?.id ?? null));
  const [first] = its;
  if (groups.length === 0) return null;
  return (
    <Select
      label={t('change.group')}
      options={[
        ...(its.size > 1 ? [{ value: DIFFERENT, label: t('change.differentGroups') }] : []),
        { value: NO_GROUP, label: t('change.noGroup') },
        ...groups.map(({ id, name }) => ({ value: String(id), label: name })),
      ]}
      value={its.size > 1 ? DIFFERENT : String(first ?? NO_GROUP)}
      onChange={(id) => {
        if (id === DIFFERENT) return;
        session.arrange.group(
          chosen.map((each) => each.id),
          id === NO_GROUP ? null : Number(id),
        );
      }}
    />
  );
}

function MoreChanges({ session, words, chosen }: ChangeEditorProps) {
  const { t } = useTranslation('drawing');
  const { arrange } = session;
  const { subscribe, getState, setState } = session.store;
  const askedField = useSyncExternalStore(subscribe, () => getState().askedField);
  /** For the field that a key asked for. */
  const wanted = (field: typeof askedField) => ({
    isWanted: askedField === field,
    onTaken: () => {
      setState({ askedField: null });
    },
  });
  const ids = chosen.map(({ id }) => id);
  const [one] = chosen;
  const only = chosen.length === 1 ? one : undefined;
  const lines = chosen.filter(isPlainLine);
  const conversions: Readonly<Partial<Record<MeasureKind, string>>> = {
    line: t('change.toLine'),
    closed: t('change.toArea'),
    corridor: t('change.toCorridor'),
  };
  const possible = chosen
    .map(conversionsOf)
    .reduce((all, each) => all.filter((kind) => each.includes(kind)));
  return (
    <>
      <span className={styles['pairs']}>
        <Button
          onPress={() => {
            arrange.order(ids, 'front');
          }}
        >
          {t('change.front')}
        </Button>
        <Button
          onPress={() => {
            arrange.order(ids, 'back');
          }}
        >
          {t('change.back')}
        </Button>
        {lines.length === chosen.length && (
          <Button
            onPress={() => {
              arrange.alter(ids, reversed);
            }}
          >
            {t('change.reverse')}
          </Button>
        )}
        {chosen.some(canSimplify) && (
          <Button
            onPress={() => {
              const leastM = SIMPLIFY_PX * session.metresPerPx();
              arrange.alter(ids, (each) => simpler(each, leastM));
            }}
          >
            {t('change.simplify')}
          </Button>
        )}
        {lines.length === 2 && chosen.length === 2 && (
          <Button
            onPress={() => {
              arrange.connect(ids);
            }}
          >
            {t('change.connect')}
          </Button>
        )}
        {possible.map((kind) => (
          <Button
            key={kind}
            onPress={() => {
              arrange.convert(ids, kind);
            }}
          >
            {conversions[kind]}
          </Button>
        ))}
      </span>
      <NumberField
        {...wanted('turn')}
        label={t('change.turn')}
        value={0}
        least={-360}
        most={360}
        onChange={(deg) => {
          arrange.turn(ids, deg);
        }}
      />
      <NumberField
        {...wanted('size')}
        label={t('change.size')}
        value={100}
        least={1}
        most={10_000}
        onChange={(percent) => {
          arrange.size(ids, percent / 100);
        }}
      />
      {only !== undefined && lines.length === 1 && (
        <NumberField
          key={only.id}
          {...wanted('along')}
          label={t('change.along')}
          value={ALONG_M}
          least={leastApartOf(only)}
          most={1_000_000}
          isAsked
          onChange={(everyM) => {
            arrange.markAlong(only.id, everyM, {
              group: t('change.alongGroup', { name: nameOf(words, only) }),
              labelOf: (metres) => metresText(words, metres),
            });
          }}
        />
      )}
      <GroupChoice session={session} chosen={chosen} />
    </>
  );
}

export function ChangeEditor({ session, words, chosen }: ChangeEditorProps) {
  const { t } = useTranslation('drawing');
  const [isMore, setIsMore] = useState(false);
  const copied = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().copiedLook,
  );
  const askedField = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().askedField,
  );
  // A key asks for a field that stands under "More".
  if (askedField !== null && askedField !== 'type' && !isMore) setIsMore(true);
  const { arrange } = session;
  const ids = chosen.map(({ id }) => id);
  const [one] = chosen;
  const isLocked = chosen.every(({ id }) => session.isLocked(id));
  if (one === undefined) return null;
  return (
    <fieldset className={styles['ring']}>
      <legend className={styles['legend']}>{t('change.label')}</legend>
      <span className={styles['pairs']}>
        {!isLocked && (
          <>
            <Button
              onPress={() => {
                const { look, paint, labelStyle } = one;
                session.store.setState({ copiedLook: { look, paint, labelStyle } });
              }}
            >
              {t('change.copyLook')}
            </Button>
            <Button
              isDisabled={copied === null}
              onPress={() => {
                if (copied !== null) arrange.alter(ids, (each) => ({ ...each, ...copied }));
              }}
            >
              {t('change.useLook')}
            </Button>
          </>
        )}
        <Button
          onPress={() => {
            arrange.duplicate(ids);
          }}
        >
          {t('change.duplicate')}
        </Button>
        <Button
          onPress={() => {
            arrange.lock(ids, !isLocked);
          }}
        >
          {isLocked ? t('change.unlock') : t('change.lock')}
        </Button>
        {!isLocked && (
          <Button
            variant="danger"
            onPress={() => {
              arrange.remove(ids);
            }}
          >
            {t('change.remove')}
          </Button>
        )}
        {!isLocked && (
          <Button
            isPressed={isMore}
            onPress={() => {
              setIsMore(!isMore);
            }}
          >
            {t('change.more')}
          </Button>
        )}
      </span>
      {isLocked && <p className={styles['help']}>{t('change.locked')}</p>}
      {isMore && !isLocked && <MoreChanges session={session} words={words} chosen={chosen} />}
    </fieldset>
  );
}
