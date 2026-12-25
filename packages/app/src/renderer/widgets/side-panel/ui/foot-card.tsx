import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SplitEdge } from '@/shared/ui/index.ts';
import styles from './drawings-part.module.css';

/** The least height of the card, and of the list that it leaves over itself, in CSS pixels. */
const LEAST_PX = 120;

interface FootCardProps {
  /** The accessible name. */
  readonly label: string;
  readonly header: ReactNode;
  /** Left out while it is folded. */
  readonly children?: ReactNode;
}

/** The card under the list, for what is chosen: at most half as high as the panel until it is dragged. */
export function FootCard({ label, header, children }: FootCardProps) {
  const { t } = useTranslation('side-panel');
  const card = useRef<HTMLElement>(null);
  const [chosenPx, setChosenPx] = useState<number | null>(null);
  const [size, setSize] = useState({ nowPx: 0, mostPx: 0 });
  useEffect(() => {
    const element = card.current;
    if (element === null) return undefined;
    const watching = new ResizeObserver(() => {
      const panel = element.parentElement?.clientHeight ?? 0;
      setSize({ nowPx: element.offsetHeight, mostPx: Math.max(LEAST_PX, panel - LEAST_PX) });
    });
    watching.observe(element);
    return () => {
      watching.disconnect();
    };
  }, []);
  const isOpen = children !== undefined;
  const height = chosenPx === null ? null : Math.min(size.mostPx, Math.max(LEAST_PX, chosenPx));
  return (
    <section
      ref={card}
      aria-label={label}
      className={styles['foot']}
      style={isOpen && height !== null ? { height, maxHeight: 'none' } : {}}
    >
      {isOpen && (
        <SplitEdge
          part="below"
          label={t('chosen.height')}
          sizePx={size.nowPx}
          minPx={LEAST_PX}
          maxPx={size.mostPx}
          onChange={setChosenPx}
          onReset={() => {
            setChosenPx(null);
          }}
        />
      )}
      {header}
      {isOpen && <div className={styles['content']}>{children}</div>}
    </section>
  );
}
