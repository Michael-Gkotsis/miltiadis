import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/shared/ui/index.ts';

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly least: number;
  readonly most: number;
  readonly onChange: (value: number) => void;
}

/** A number with a point or a comma, as it is typed in Greek and in English. */
const read = (text: string): number =>
  /^\s*\d+([.,]\d+)?\s*$/.test(text) ? Number(text.replace(',', '.')) : Number.NaN;

/** A number that is typed; it counts from `Enter`, or when the field is left. */
export function NumberField({ label, value, least, most, onChange }: NumberFieldProps) {
  const { t } = useTranslation('drawing');
  // `null` while the field follows the drawing.
  const [typed, setTyped] = useState<string | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  const set = (): void => {
    if (typed === null) return;
    const next = read(typed);
    const isRight = next >= least && next <= most;
    setIsWrong(!isRight);
    if (!isRight) return;
    onChange(next);
    setTyped(null);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        set();
      }}
      onBlur={set}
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
