import { useId, type ReactNode } from 'react';
import { DialogTrigger } from 'react-aria-components/Dialog';
import { Popover as AriaPopover } from 'react-aria-components/Popover';
import styles from './popover.module.css';

export interface PopoverProps {
  /** A `Button` or an `IconButton`: it opens the popover, and focus returns to it. */
  readonly trigger: ReactNode;
  /** The accessible name of what opens. */
  readonly label: string;
  readonly children: ReactNode;
  /** The side of the trigger; it takes the other side when this one has no room. */
  readonly placement?: 'top' | 'bottom' | 'left' | 'right';
  /** Leave out, with `onOpenChange`, for a popover that keeps its own state. */
  readonly isOpen?: boolean;
  readonly onOpenChange?: (isOpen: boolean) => void;
}

/** A small task beside the control it belongs to, closed by `Esc` or a press outside. */
export function Popover({
  trigger,
  label,
  children,
  placement = 'bottom',
  ...state
}: PopoverProps) {
  const nameId = useId();
  return (
    <DialogTrigger {...state}>
      {trigger}
      {/*
       * The box is the dialog itself. With a dialog nested in it, React Aria puts its hidden
       * "Dismiss" buttons outside every landmark. It is named by `label`, not by its trigger.
       */}
      <AriaPopover
        placement={placement}
        aria-labelledby={nameId}
        className={styles['popover'] ?? ''}
      >
        <span id={nameId} hidden>
          {label}
        </span>
        <div className={styles['content'] ?? ''}>{children}</div>
      </AriaPopover>
    </DialogTrigger>
  );
}
