import type { ReactNode } from 'react';
import { Button } from '../button/button.tsx';
import styles from './callout.module.css';

export interface CalloutAction {
  readonly label: string;
  readonly onPress: () => void;
  /** As the `icon` of a `Button`. */
  readonly icon?: ReactNode;
}

export interface CalloutProps {
  readonly tone: 'warning' | 'info' | 'danger';
  /** `status` for one that appears after an action or check, `alert` for one that blocks. */
  readonly role?: 'note' | 'status' | 'alert';
  readonly title?: string;
  readonly children: ReactNode;
  readonly actions?: readonly CalloutAction[];
}

/** A message placed in the content, with an icon, an optional title and buttons under the text. */
export function Callout({ tone, role = 'note', title, children, actions = [] }: CalloutProps) {
  return (
    <div role={role} className={`${styles['callout'] ?? ''} ${styles[tone] ?? ''}`}>
      <svg className={styles['icon']} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l10 18H2z" />
        <path d="M12 10v5M12 18v.5" />
      </svg>
      <div className={styles['body']}>
        {title !== undefined && <p className={styles['title']}>{title}</p>}
        <p className={styles['text']}>{children}</p>
        {actions.length > 0 && (
          <div className={styles['actions']}>
            {actions.map((action) => (
              <Button key={action.label} icon={action.icon} onPress={action.onPress}>
                {action.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
