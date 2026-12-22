import type { ReactNode } from 'react';
import { VisuallyHidden as AriaVisuallyHidden } from 'react-aria-components/VisuallyHidden';

export interface VisuallyHiddenProps {
  readonly children: ReactNode;
}

/** Text that assistive technology reads and the screen does not show. */
export function VisuallyHidden({ children }: VisuallyHiddenProps) {
  return <AriaVisuallyHidden>{children}</AriaVisuallyHidden>;
}
