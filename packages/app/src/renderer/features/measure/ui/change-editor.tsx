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
import { Button, TextField } from '@/shared/ui/index.ts';
import {
  canSimplify,
  conversionsOf,
  isPlainLine,
  leastApartOf,
  reversed,
  simpler,
} from '../lib/changes.ts';
import { metresText, nameOf, type Wording } from '../lib/readout.ts';
import type { MeasureKind } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './measure-editor.module.css';
import { NumberField } from './number-field.tsx';

interface ChangeEditorProps {
  readonly session: MeasureSession;
  readonly words: Wording;
  /** One or more. */
  readonly chosen: readonly Measurement[];
}

/** What shows least goes first: nothing that lies nearer to the line than this. */
const SIMPLIFY_PX = 2;
const ALONG_M = 1_000;

interface GroupFieldProps {
  readonly value: string;
  readonly onChange: (name: string) => void;
}

/**
 * The name of a group; it counts from `Enter`, as the help under it says. A letter that counted at once would move
 * the drawing into another group of the list, and this field with it; so would leaving it for a button, which
 * would be gone before it is let go.
 */
function GroupField({ value, onChange }: GroupFieldProps) {
  const { t } = useTranslation('drawing');
  const [typed, setTyped] = useState<string | null>(null);
  const set = (): void => {
    if (typed === null) return;
    setTyped(null);
    if (typed.trim() !== value) onChange(typed.trim());
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        set();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setTyped(null);
      }}
    >
      <TextField
        label={t('change.group')}
        description={t('change.groupHelp')}
        value={typed ?? value}
        onChange={setTyped}
      />
    </form>
  );
}

function MoreChanges({ session, words, chosen }: ChangeEditorProps) {
  const { t } = useTranslation('drawing');
  const { arrange } = session;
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
  const groups = new Set(chosen.map(({ group }) => group));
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
        label={t('change.turn')}
        value={0}
        least={-360}
        most={360}
        onChange={(deg) => {
          arrange.turn(ids, deg);
        }}
      />
      <NumberField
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
      <GroupField
        // What was typed for others is not meant for these.
        key={ids.join()}
        value={groups.size === 1 ? (one?.group ?? '') : ''}
        onChange={(name) => {
          arrange.group(ids, name);
        }}
      />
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
  const { arrange } = session;
  const ids = chosen.map(({ id }) => id);
  const [one] = chosen;
  const isLocked = chosen.every((each) => each.isLocked);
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
        {chosen.length > 1 && !isLocked && (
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
