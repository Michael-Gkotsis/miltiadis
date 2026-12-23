import { Label } from 'react-aria-components/Label';
import {
  RadioButton,
  RadioField,
  RadioGroup as AriaRadioGroup,
} from 'react-aria-components/RadioGroup';
import styles from './radio-group.module.css';

export interface RadioGroupProps<T extends string> {
  /** The name of the group, shown above its choices. */
  readonly label: string;
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly options: readonly { readonly value: T; readonly label: string }[];
}

/** One choice of a few: each row is a target, the arrow keys move between them. */
export function RadioGroup<T extends string>({
  label,
  value,
  onChange,
  options,
}: RadioGroupProps<T>) {
  return (
    <AriaRadioGroup
      value={value}
      onChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen !== undefined) onChange(chosen.value);
      }}
      className={styles['group'] ?? ''}
    >
      <Label className={styles['label'] ?? ''}>{label}</Label>
      {options.map((option) => (
        <RadioField key={option.value} value={option.value}>
          <RadioButton className={styles['row'] ?? ''}>
            <span className={styles['dot']} aria-hidden="true" />
            {option.label}
          </RadioButton>
        </RadioField>
      ))}
    </AriaRadioGroup>
  );
}
