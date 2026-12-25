import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { said } from '@/shared/lib/index.ts';
import styles from './said-line.module.css';

/** Long enough to read one line, and gone before the next thing is done. */
const STANDS_MS = 3_500;

/** The short line that says what a key did, or why it did nothing (ADR-0087). */
export function SaidLine() {
  const { text, count } = useStore(said);
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    if (count === 0) return undefined;
    const timer = window.setTimeout(() => {
      setPassed(count);
    }, STANDS_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [count]);
  const isShown = count > passed && text !== '';
  return (
    // It stays on the page, since a reader hears only what changes in a region that was there before.
    <p className={styles['said']} role="status" data-said={isShown || undefined}>
      {isShown && <span key={count}>{text}</span>}
    </p>
  );
}
