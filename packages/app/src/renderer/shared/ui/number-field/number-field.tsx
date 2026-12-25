import { useState } from 'react';
import { TextField } from '../text-field/text-field.tsx';

export interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly error: string;
  readonly onChange: (value: number) => void;
}

/** A figure in a decimal comma or point; it counts as soon as what is typed is one within the limits. */
export function NumberField({ label, value, min, max, error, onChange }: NumberFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const read = (text: string): number | null => {
    const found = /^\s*\d+([.,]\d*)?\s*$/.test(text) ? Number(text.replace(',', '.')) : null;
    return found !== null && found >= min && found <= max ? found : null;
  };
  const own = typed === null ? null : read(typed);
  // What was typed stays as it was typed, until the value is another one.
  const isTyped = typed !== null && (own === null || own === value);
  return (
    <TextField
      label={label}
      value={isTyped ? typed : String(value)}
      isMono
      onChange={(text) => {
        setTyped(text);
        const next = read(text);
        if (next !== null && next !== value) onChange(next);
      }}
      {...(isTyped && own === null ? { error } : {})}
    />
  );
}
