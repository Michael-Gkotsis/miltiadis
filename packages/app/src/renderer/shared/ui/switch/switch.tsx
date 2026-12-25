import { useId } from 'react';
import { SwitchButton, SwitchField } from 'react-aria-components/Switch';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.tsx';
import styles from './switch.module.css';

export interface SwitchProps {
  readonly label: string;
  /** A line under the label: what the setting acts on, or its shortcut. */
  readonly description?: string;
  /** Leave out, with `defaultSelected`, for a switch that keeps its own state. */
  readonly isSelected?: boolean;
  readonly defaultSelected?: boolean;
  /** The label is only read out, where what it switches is named beside it. */
  readonly isLabelHidden?: boolean;
  readonly isDisabled?: boolean;
  readonly onChange?: (isSelected: boolean) => void;
}

/** A setting that takes effect at once: the whole row is the target. */
export function Switch({ label, description, isLabelHidden = false, ...props }: SwitchProps) {
  const labelId = useId();
  const descriptionId = useId();
  return (
    // Named by the label alone; the description is read after it.
    <SwitchField
      {...props}
      aria-labelledby={labelId}
      {...(description === undefined ? {} : { 'aria-describedby': descriptionId })}
    >
      <SwitchButton className={styles['row'] ?? ''}>
        <span>
          <span id={labelId} className={styles['label']}>
            {isLabelHidden ? <VisuallyHidden>{label}</VisuallyHidden> : label}
          </span>
          {description !== undefined && (
            <span id={descriptionId} className={styles['description']}>
              {description}
            </span>
          )}
        </span>
        <span className={styles['track']} aria-hidden="true">
          <span className={styles['thumb']} />
        </span>
      </SwitchButton>
    </SwitchField>
  );
}
