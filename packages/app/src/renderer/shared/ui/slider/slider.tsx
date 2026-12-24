import { useId } from 'react';
import styles from './slider.module.css';

export interface SliderProps {
  readonly label: string;
  /** Whole numbers: the caller says what each stands for by `valueText`. */
  readonly value: number;
  readonly min: number;
  readonly max: number;
  /** The value in words, shown at the end of the label and read as the value. */
  readonly valueText: string;
  readonly onChange: (value: number) => void;
}

/**
 * One value on a track. The browser's own control, not React Aria's: that one reads the number of the
 * step aloud and has no place for a text such as "300 m".
 */
export function Slider({ label, value, min, max, valueText, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className={styles['slider']}>
      <span className={styles['head']}>
        <label htmlFor={id}>{label}</label>
        <span className={styles['value']} aria-hidden="true">
          {valueText}
        </span>
      </span>
      <input
        id={id}
        type="range"
        className={styles['input']}
        value={value}
        min={min}
        max={max}
        aria-valuetext={valueText}
        onChange={(event) => {
          onChange(event.target.valueAsNumber);
        }}
      />
    </div>
  );
}
