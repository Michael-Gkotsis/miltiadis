import type { ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components/Button';
import styles from './button.module.css';

export interface ButtonProps {
  readonly children: ReactNode;
  /**
   * The accessible name, for a button whose text does not say what it acts on, such as one of
   * several "Open" buttons. It begins with the visible text (WCAG 2.2, 2.5.3).
   */
  readonly label?: string;
  /** `primary` at most once in a panel or dialog, for the step that moves the plan forward. */
  readonly variant?: 'default' | 'primary' | 'ghost' | 'danger';
  /** A 24-unit stroke glyph before the label, with `aria-hidden`. */
  readonly icon?: ReactNode;
  readonly isDisabled?: boolean;
  /** For a button that switches something on and off: whether it is on. */
  readonly isPressed?: boolean;
  /** Mouse, touch, pen and keyboard alike. */
  readonly onPress?: () => void;
  /** `submit` sends the form it stands in, also by `Enter` in one of its fields; without `onPress`. */
  readonly type?: 'submit';
  /** `close` inside a `Dialog` closes it. */
  readonly slot?: 'close';
}

export function Button({
  children,
  label,
  variant = 'default',
  icon,
  isPressed,
  ...props
}: ButtonProps) {
  return (
    <AriaButton
      {...props}
      {...(label === undefined ? {} : { 'aria-label': label })}
      {...(isPressed === undefined ? {} : { 'aria-pressed': isPressed })}
      className={`${styles['button'] ?? ''} ${styles[isPressed === true ? 'primary' : variant] ?? ''}`}
    >
      {icon !== undefined && <span className={styles['icon']}>{icon}</span>}
      {children}
    </AriaButton>
  );
}
