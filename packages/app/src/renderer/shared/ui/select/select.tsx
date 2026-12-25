import { Button } from 'react-aria-components/Button';
import { Label } from 'react-aria-components/Label';
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox';
import { Popover } from 'react-aria-components/Popover';
import { Select as AriaSelect, SelectValue } from 'react-aria-components/Select';
import styles from './select.module.css';

export interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SelectProps<T extends string> {
  readonly label: string;
  /** For a list whose heading already says it, or with no room over it: the label is then only read aloud. */
  readonly isLabelHidden?: boolean;
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly options: readonly SelectOption<T>[];
  /** Nothing goes on before this is chosen. */
  readonly isAsking?: boolean;
}

/** One choice of several in the room of a text field. Few choices that matter are a `RadioGroup`. */
export function Select<T extends string>(all: SelectProps<T>) {
  const { label, value, onChange, options, isLabelHidden = false, isAsking = false } = all;
  return (
    <AriaSelect
      value={value}
      onChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen !== undefined) onChange(chosen.value);
      }}
      className={styles['select'] ?? ''}
    >
      <Label className={styles[isLabelHidden ? 'hidden' : 'label'] ?? ''}>{label}</Label>
      <Button className={styles['control'] ?? ''} {...(isAsking ? { 'data-asking': true } : {})}>
        <SelectValue className={styles['value'] ?? ''} />
        <svg className={styles['arrow']} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </Button>
      <Popover className={styles['popover'] ?? ''}>
        <ListBox className={styles['list'] ?? ''}>
          {options.map((option) => (
            <ListBoxItem
              key={option.value}
              id={option.value}
              textValue={option.label}
              className={styles['option'] ?? ''}
            >
              {option.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
