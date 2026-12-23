import type { ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components/Button';
import styles from './button.module.css';

export interface ButtonProps {
  readonly children: ReactNode;
  /** `primary` at most once in a panel or dialog, for the step that moves the plan forward. */
  readonly variant?: 'default' | 'primary' | 'ghost' | 'danger';
  /** A 24-unit stroke glyph before the label, with `aria-hidden`. */
  readonly icon?: ReactNode;
  readonly isDisabled?: boolean;
  /** Mouse, touch, pen and keyboard alike. */
  readonly onPress?: () => void;
  /** `close` inside a `Dialog` closes it. */
  readonly slot?: 'close';
}

export function Button({ children, variant = 'default', icon, ...props }: ButtonProps) {
  return (
    <AriaButton {...props} className={`${styles['button'] ?? ''} ${styles[variant] ?? ''}`}>
      {icon !== undefined && <span className={styles['icon']}>{icon}</span>}
      {children}
    </AriaButton>
  );
}
