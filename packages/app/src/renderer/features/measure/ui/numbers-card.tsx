/**
 * The card that adds the next leg by its bearing and its length (M2 plan, T61).
 *
 * @remarks
 * Owns: the two fields, what is wrong with them and showing the leg before it is added.
 * Does not own: where the leg ends (`../lib/typed-leg.ts`) or the drawing (`../model`).
 * Runs in: Electron renderer.
 */
import { type Geodetic } from '@miltiadis/domain';
import { systemName } from '@/shared/lib/index.ts';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, CLOSE_GLYPH, IconButton, TextField } from '@/shared/ui/index.ts';
import { northOf, type Wording } from '../lib/readout.ts';
import { endOfLeg, figureOf, MAX_LEG_M, MIN_LEG_M } from '../lib/typed-leg.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './measure-tools.module.css';

interface NumbersProps {
  readonly session: MeasureSession;
  readonly words: Wording;
}

/** Where the leg ends that the two fields give, if they give one. */
function useEnd(
  from: Geodetic,
  degrees: number | null,
  metres: number | null,
  { reference, system, decimalYear }: Wording,
): Geodetic | null {
  return useMemo(
    () =>
      degrees === null || metres === null
        ? null
        : endOfLeg(from, degrees, metres, { reference, system, decimalYear }),
    [from, degrees, metres, reference, system, decimalYear],
  );
}

function Fields({ session, words, from }: NumbersProps & { readonly from: Geodetic }) {
  const { t } = useTranslation('measure');
  const [bearing, setBearing] = useState('');
  const [length, setLength] = useState('');
  const degrees = figureOf(bearing, 0, 360);
  const metres = figureOf(length, MIN_LEG_M, MAX_LEG_M);
  const end = useEnd(from, degrees, metres, words);
  useEffect(() => {
    session.setTypedLeg(end === null ? null : { a: from, b: end });
    return () => {
      session.setTypedLeg(null);
    };
  }, [session, from, end]);
  const isWithoutNorth = degrees !== null && metres !== null && end === null;
  const name = systemName(words.system, words.locale);
  const bearingError = isWithoutNorth
    ? t('numbers.noGrid', { system: name })
    : bearing !== '' && degrees === null
      ? t('numbers.bearingError')
      : undefined;
  const isWrongLength = length !== '' && metres === null;
  return (
    <form
      className={styles['numbers']}
      onSubmit={(event) => {
        event.preventDefault();
        if (end !== null) session.addTypedLeg(end);
      }}
    >
      <TextField
        label={t('numbers.bearing', { north: northOf(words) })}
        value={bearing}
        onChange={setBearing}
        {...(bearingError === undefined ? {} : { error: bearingError })}
        autoFocus
        isMono
      />
      <TextField
        label={t('numbers.length')}
        value={length}
        onChange={setLength}
        {...(isWrongLength ? { error: t('numbers.lengthError', { max: String(MAX_LEG_M) }) } : {})}
        isMono
      />
      <Button variant="primary" isDisabled={end === null} type="submit">
        {t('numbers.add')}
      </Button>
    </form>
  );
}

/** Stands while it is wanted and there is a point to go on from; each leg starts with empty fields. */
export function NumbersCard({ session, words }: NumbersProps) {
  const { t } = useTranslation('measure');
  const { subscribe, getState } = session.store;
  const isOpen = useSyncExternalStore(subscribe, () => getState().isByNumbers);
  const from = useSyncExternalStore(subscribe, session.numbersFrom);
  if (!isOpen || from === null) return null;
  return (
    <section className={styles['card']} data-wide aria-label={t('numbers.title')}>
      <header className={styles['head']}>
        <h2 className={styles['title']}>{t('numbers.title')}</h2>
        <IconButton
          label={t('numbers.close')}
          icon={CLOSE_GLYPH}
          onPress={() => {
            session.setByNumbers(false);
          }}
        />
      </header>
      <Fields
        key={`${String(from.latDeg)} ${String(from.lonDeg)}`}
        session={session}
        words={words}
        from={from}
      />
    </section>
  );
}
