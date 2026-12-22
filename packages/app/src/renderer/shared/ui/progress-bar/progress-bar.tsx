import { ProgressBar as AriaProgressBar } from 'react-aria-components/ProgressBar';
import styles from './progress-bar.module.css';

export interface ProgressBarProps {
  /** The accessible name; the surface shows its own heading. */
  readonly label: string;
  /** Done so far, from 0 to 100. */
  readonly value: number;
  /** Written under the bar and read out in place of the percentage. */
  readonly valueText?: string;
}

/** How far an operation has come. A value in a range that is not progress is a meter, not this. */
export function ProgressBar({ label, value, valueText }: ProgressBarProps) {
  return (
    <AriaProgressBar
      aria-label={label}
      value={value}
      {...(valueText === undefined ? {} : { valueLabel: valueText })}
      className={styles['progress'] ?? ''}
    >
      {({ percentage = 0 }) => (
        <>
          {/* The fill's width is an SVG attribute: the policy allows no style attribute. */}
          <svg className={styles['track']} aria-hidden="true">
            <rect className={styles['fill']} width={`${String(percentage)}%`} height="100%" />
          </svg>
          {valueText !== undefined && <span className={styles['text']}>{valueText}</span>}
        </>
      )}
    </AriaProgressBar>
  );
}
