import type { ReactNode } from 'react';
import { Dialog as AriaDialog } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';
import { CLOSE_GLYPH } from '../glyphs.tsx';
import { IconButton } from '../icon-button/icon-button.tsx';
import styles from './dialog.module.css';
import { useKeptFocus } from './use-kept-focus.ts';

export interface DialogProps {
  readonly isOpen: boolean;
  /** Called with `false` by `Esc`, the close button, a press outside and a `close` slot button. */
  readonly onOpenChange: (isOpen: boolean) => void;
  /** True while work runs that a press outside would lose: only a button of the content ends it. */
  readonly isHeld?: boolean;
  readonly title: string;
  readonly closeLabel: string;
  readonly children: ReactNode;
  /** `wide` for two columns of content; `large` for a list that is searched, at its full height. */
  readonly size?: 'default' | 'wide' | 'large';
  /** Short text before the close button, such as the shortcut that opens the dialog. */
  readonly headerNote?: string;
  /** One link before the close button, such as the way to an explanation. */
  readonly headerLink?: ReactNode;
  /** Buttons under the content, the primary one last. */
  readonly footer?: ReactNode;
}

/**
 * A modal task that is finished or cancelled before work goes on. Focus moves into it, stays there,
 * and returns to where it was on close.
 */
export function Dialog({
  isOpen,
  onOpenChange,
  isHeld = false,
  title,
  closeLabel,
  children,
  size = 'default',
  headerNote,
  headerLink,
  footer,
}: DialogProps) {
  const close = (): void => {
    onOpenChange(false);
  };
  const dialog = useKeptFocus(isHeld ? null : close);
  return (
    <ModalOverlay
      isDismissable={!isHeld}
      isKeyboardDismissDisabled={isHeld}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className={styles['overlay'] ?? ''}
    >
      <Modal className={`${styles['modal'] ?? ''} ${styles[size] ?? ''}`}>
        <AriaDialog ref={dialog} className={styles['dialog'] ?? ''}>
          <div className={styles['header']}>
            <Heading slot="title" className={styles['title'] ?? ''}>
              {title}
            </Heading>
            <span className={styles['aside']}>
              {headerNote !== undefined && <span className={styles['note']}>{headerNote}</span>}
              {headerLink}
              {!isHeld && <IconButton slot="close" label={closeLabel} icon={CLOSE_GLYPH} />}
            </span>
          </div>
          <div className={styles['body']}>{children}</div>
          {footer !== undefined && <div className={styles['footer']}>{footer}</div>}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
