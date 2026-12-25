import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/shared/ui/index.ts';

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly least: number;
  readonly most: number;
  readonly onChange: (value: number) => void;
  /** `value` is only offered: it counts when `Enter` is pressed, also as it stands. */
  readonly isAsked?: boolean;
  /** A key asked for this field: it takes the keyboard, with its number marked, and tells `onTaken`. */
  readonly isWanted?: boolean;
  readonly onTaken?: () => void;
}

/** A number with a point or a comma, as it is typed in Greek and in English. */
const read = (text: string): number =>
  /^\s*[-−]?\d+([.,]\d+)?\s*$/.test(text)
    ? Number(text.replace(',', '.').replace('−', '-'))
    : Number.NaN;

/** A number that is typed; it counts from `Enter`, or when the field is left; `Esc` takes it back. */
export function NumberField(all: NumberFieldProps) {
  const { label, value, least, most, onChange, isAsked = false, isWanted = false, onTaken } = all;
  const { t } = useTranslation('drawing');
  // `null` while the field follows the drawing.
  const [typed, setTyped] = useState<string | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  /** `Esc` was pressed: the field is left at once, and that does not count. */
  const isTakenBack = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const take = useEffectEvent(() => {
    const input = form.current?.querySelector('input');
    input?.focus();
    input?.select();
    onTaken?.();
  });
  useEffect(() => {
    if (isWanted) take();
  }, [isWanted]);
  const set = (): void => {
    if (typed === null && !isAsked) return;
    const next = typed === null ? value : read(typed);
    const isRight = next >= least && next <= most;
    setIsWrong(!isRight);
    if (!isRight) return;
    onChange(next);
    setTyped(null);
  };
  const leave = (): void => {
    if (isTakenBack.current) isTakenBack.current = false;
    else set();
  };
  return (
    <form
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        set();
      }}
      onBlur={isAsked ? undefined : leave}
      // Before the field itself hears of it, which then lets go of the focus.
      onKeyDownCapture={(event) => {
        if (event.key !== 'Escape') return;
        isTakenBack.current = !isAsked;
        setTyped(null);
        setIsWrong(false);
      }}
    >
      <TextField
        label={label}
        value={typed ?? String(Math.round(value * 100) / 100)}
        onChange={(next) => {
          setTyped(next);
          setIsWrong(false);
        }}
        {...(isWrong
          ? { error: t('size.error', { least: String(least), most: String(most) }) }
          : {})}
        isMono
      />
    </form>
  );
}
