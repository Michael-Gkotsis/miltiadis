import { useTranslation } from 'react-i18next';
import styles from './new-pack.module.css';

interface StepsProps {
  /** The names of the steps, in order. */
  readonly steps: readonly string[];
  /** The index of the step that the planner is at. */
  readonly at: number;
}

/** Where the planner is: the steps of a dialog with their numbers. */
export function Steps({ steps, at }: StepsProps) {
  const { t } = useTranslation('new-pack');
  return (
    <ol className={styles['stepper']} aria-label={t('steps.label')}>
      {steps.map((name, i) => (
        <li
          key={name}
          data-state={i < at ? 'done' : i === at ? 'now' : 'waiting'}
          {...(i === at ? { 'aria-current': 'step' } : {})}
          {...(i < at ? { 'aria-label': t('steps.done', { step: name }) } : {})}
        >
          <span className={styles['number']} aria-hidden="true">
            {i < at ? null : i + 1}
          </span>
          {name}
        </li>
      ))}
    </ol>
  );
}
