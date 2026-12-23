import type { ReactNode } from 'react';
import styles from './list-row.module.css';

export interface ListProps {
  /** The accessible name. */
  readonly label: string;
  /** `ListRow`s. */
  readonly children: ReactNode;
}

export function List({ label, children }: ListProps) {
  return (
    <ul aria-label={label} className={styles['list']}>
      {children}
    </ul>
  );
}

export interface ListRowProps {
  readonly label: string;
  /** A line under the label: a unit, a source, a shortcut. */
  readonly detail?: string;
  /** One control at the end of the row, such as a remove button. */
  readonly children?: ReactNode;
}

/** One entry of a `List`. The row is text; what can be pressed is the control in it. */
export function ListRow({ label, detail, children }: ListRowProps) {
  return (
    <li className={styles['row']}>
      <span className={styles['text']}>
        <span className={styles['label']}>{label}</span>
        {detail !== undefined && <span className={styles['detail']}>{detail}</span>}
      </span>
      {children}
    </li>
  );
}
