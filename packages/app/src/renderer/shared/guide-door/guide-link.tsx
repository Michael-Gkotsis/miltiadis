import type { ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { GUIDE_LINKS, type GuideLinkId } from './guide-door.ts';
import { useGuideDoor } from './guide-context.tsx';
import styles from './guide-link.module.css';

/** The open book of every way into the guide. */
const BOOK = (
  <svg className={styles['icon']} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
  </svg>
);

interface GuideLinkProps {
  readonly to: GuideLinkId;
  readonly children: ReactNode;
  /** The accessible name where the text alone does not say what it is about; it begins with the text. */
  readonly label?: string;
  /** It stands in a window, which stays open under the guide. */
  readonly isInWindow?: boolean;
}

/** A way from a window or a card to the chapter that explains it. */
export function GuideLink({ to, children, label, isInWindow = false }: GuideLinkProps) {
  const door = useGuideDoor();
  if (door === null) return null;
  return (
    <Button
      className={styles['link'] ?? ''}
      {...(label === undefined ? {} : { 'aria-label': label })}
      onPress={() => {
        if (isInWindow) door.openOver(GUIDE_LINKS[to]);
        else door.goTo(GUIDE_LINKS[to]);
      }}
    >
      {BOOK}
      {children}
    </Button>
  );
}
