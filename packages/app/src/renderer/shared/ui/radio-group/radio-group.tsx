import { useId, type ReactNode } from 'react';
import { Label } from 'react-aria-components/Label';
import {
  RadioButton,
  RadioField,
  RadioGroup as AriaRadioGroup,
} from 'react-aria-components/RadioGroup';
import styles from './radio-group.module.css';

export interface RadioOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** A line under the label: what the choice is for. */
  readonly description?: string;
  /** A short fact at the end of the row, such as what the choice costs. */
  readonly aside?: string;
  /** What the choice looks like, before its label; the label says it in words. */
  readonly picture?: ReactNode;
  /** The label is only read aloud, beside a picture that says it. */
  readonly isLabelHidden?: boolean;
  /** Shown, but not to be chosen now; the description says why. */
  readonly isDisabled?: boolean;
}

export interface RadioGroupProps<T extends string> {
  /** The name of the group, shown above its choices. */
  readonly label: string;
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly options: readonly RadioOption<T>[];
  /** Side by side as one bar, for two or three short choices; `label` is then only read aloud. */
  readonly isBar?: boolean;
  /** In a frame, the chosen row filled: for choices that cost something. */
  readonly isFramed?: boolean;
}

/** One row: named by its label alone, with the description read after it. */
function Choice<T extends string>({
  value,
  label,
  description,
  aside,
  picture,
  isLabelHidden = false,
  isDisabled = false,
}: RadioOption<T>) {
  const labelId = useId();
  const descriptionId = useId();
  const asideId = useId();
  const described = [
    ...(description === undefined ? [] : [descriptionId]),
    ...(aside === undefined ? [] : [asideId]),
  ].join(' ');
  return (
    <RadioField
      value={value}
      isDisabled={isDisabled}
      {...(isLabelHidden ? { 'aria-label': label } : { 'aria-labelledby': labelId })}
      {...(described === '' ? {} : { 'aria-describedby': described })}
    >
      <RadioButton className={styles['row'] ?? ''}>
        <span className={styles['dot']} aria-hidden="true" />
        {picture !== undefined && <span aria-hidden="true">{picture}</span>}
        <span>
          {!isLabelHidden && (
            <span id={labelId} className={styles['name']}>
              {label}
            </span>
          )}
          {description !== undefined && (
            <span id={descriptionId} className={styles['description']}>
              {description}
            </span>
          )}
        </span>
        {aside !== undefined && (
          <span id={asideId} className={styles['aside']}>
            {aside}
          </span>
        )}
      </RadioButton>
    </RadioField>
  );
}

/** One choice of a few: each row is a target, the arrow keys move between them. */
export function RadioGroup<T extends string>({
  label,
  value,
  onChange,
  options,
  isBar = false,
  isFramed = false,
}: RadioGroupProps<T>) {
  const choices = options.map((option) => <Choice key={option.value} {...option} />);
  return (
    <AriaRadioGroup
      value={value}
      onChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen !== undefined) onChange(chosen.value);
      }}
      className={styles[isBar ? 'bar' : 'group'] ?? ''}
      {...(isBar ? { 'aria-label': label } : {})}
    >
      {!isBar && <Label className={styles['label'] ?? ''}>{label}</Label>}
      {isFramed ? <div className={styles['frame']}>{choices}</div> : choices}
    </AriaRadioGroup>
  );
}
