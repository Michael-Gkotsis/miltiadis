import type { ReactNode } from 'react';
import { Toolbar as AriaToolbar } from 'react-aria-components/Toolbar';
import styles from './toolbar.module.css';

export interface ToolbarProps {
  /** The accessible name. */
  readonly label: string;
  /** `vertical` for the tool rail and the map controls. */
  readonly orientation?: 'horizontal' | 'vertical';
  /** `IconButton`s; one with `isSelected` is a toggle. */
  readonly children: ReactNode;
}

/** A floating row or column of tools: one `Tab` stop, the arrow keys move inside it. */
export function Toolbar({ label, orientation = 'horizontal', children }: ToolbarProps) {
  return (
    <AriaToolbar aria-label={label} orientation={orientation} className={styles['toolbar'] ?? ''}>
      {children}
    </AriaToolbar>
  );
}
