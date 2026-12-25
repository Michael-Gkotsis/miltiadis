import { useId, type ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import styles from './fold-group.module.css';

export interface FoldGroupProps {
  readonly label: string;
  /** A word or a number after the label, such as how many it holds. */
  readonly detail?: string;
  readonly isFolded: boolean;
  readonly onToggle: () => void;
  /** Buttons at the end of its header, such as the eye. */
  readonly actions?: ReactNode;
  /** What it holds; not made while it is folded. */
  readonly children: ReactNode;
}

/** A group of rows under a header that folds it. */
export function FoldGroup(props: FoldGroupProps) {
  const { label, detail, isFolded, onToggle, actions, children } = props;
  const bodyId = useId();
  return (
    <section className={styles['group']} aria-label={label}>
      <div className={styles['header']}>
        <h3 className={styles['heading']}>
          <Button
            className={styles['fold'] ?? ''}
            aria-expanded={!isFolded}
            {...(isFolded ? {} : { 'aria-controls': bodyId })}
            onPress={onToggle}
          >
            <svg
              className={styles['chevron']}
              data-folded={isFolded || undefined}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
            <span className={styles['label']}>{label}</span>
            {detail !== undefined && <span className={styles['detail']}>{detail}</span>}
          </Button>
        </h3>
        {actions}
      </div>
      {!isFolded && <div id={bodyId}>{children}</div>}
    </section>
  );
}
