import { useId, type ReactNode } from 'react';
import { CheckboxButton, CheckboxField } from 'react-aria-components/Checkbox';
import styles from './checkbox.module.css';

export interface CheckboxProps {
  readonly label: string;
  /** A line under the label. */
  readonly description?: string;
  /** A short fact at the end of the row, such as what it costs. */
  readonly aside?: string;
  /** What it stands for, before its label; the label says it in words. */
  readonly picture?: ReactNode;
  readonly isSelected: boolean;
  readonly isDisabled?: boolean;
  readonly onChange?: (isSelected: boolean) => void;
}

/** One of several things that are each taken or left; the whole row is the target. */
export function Checkbox({
  label,
  description,
  aside,
  picture,
  isDisabled = false,
  ...props
}: CheckboxProps) {
  const labelId = useId();
  const descriptionId = useId();
  const asideId = useId();
  const described = [
    ...(description === undefined ? [] : [descriptionId]),
    ...(aside === undefined ? [] : [asideId]),
  ].join(' ');
  return (
    <CheckboxField
      {...props}
      isDisabled={isDisabled}
      aria-labelledby={labelId}
      {...(described === '' ? {} : { 'aria-describedby': described })}
    >
      <CheckboxButton className={styles['row'] ?? ''}>
        <span className={styles['box']} aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        {picture !== undefined && (
          <span className={styles['picture']} aria-hidden="true">
            {picture}
          </span>
        )}
        <span>
          <span id={labelId} className={styles['name']}>
            {label}
          </span>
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
      </CheckboxButton>
    </CheckboxField>
  );
}
