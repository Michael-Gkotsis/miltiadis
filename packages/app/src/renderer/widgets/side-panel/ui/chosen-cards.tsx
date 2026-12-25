import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EyeGlyph, FOLDER_GLYPH, IconButton, type MenuPlace } from '@/shared/ui/index.ts';
import styles from './drawings-part.module.css';
import { FootCard } from './foot-card.tsx';

const glyph = (path: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
const LOCKED = glyph('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3');
const UNLOCKED = glyph('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.5-1.8');
const BIN = glyph('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13');
const DOWN = glyph('M6 9l6 6 6-6');
const UP = glyph('M6 15l6-6 6 6');

interface OneCardProps {
  readonly name: string;
  readonly detail: string;
  readonly picture: ReactNode;
  readonly isLocked: boolean;
  /** The lock of its group holds it, which its own cannot take off. */
  readonly isLockedByGroup: boolean;
  readonly onLock: () => void;
  /** A key asked for a field in it, so it cannot stay folded. */
  readonly isAsked: boolean;
  readonly children: ReactNode;
}

/** The card of the one chosen drawing. */
export function OneCard(props: OneCardProps) {
  const { name, detail, picture, isLocked, isLockedByGroup, onLock, isAsked, children } = props;
  const { t } = useTranslation('side-panel');
  const [isFolded, setIsFolded] = useState(false);
  if (isAsked && isFolded) setIsFolded(false);
  return (
    <FootCard
      label={t('chosen.label')}
      header={
        <div className={styles['chosen']}>
          <span className={styles['picture']} aria-hidden="true">
            {picture}
          </span>
          <div className={styles['names']}>
            <h3 className={styles['name']}>{name}</h3>
            <p className={styles['detail']}>{detail}</p>
          </div>
          <IconButton
            label={isLocked ? t('chosen.unlock', { name }) : t('chosen.lock', { name })}
            words=""
            icon={isLocked || isLockedByGroup ? LOCKED : UNLOCKED}
            isDisabled={isLockedByGroup}
            onPress={onLock}
          />
          <IconButton
            label={isFolded ? t('chosen.unfold') : t('chosen.fold')}
            words=""
            icon={isFolded ? UP : DOWN}
            onPress={() => {
              setIsFolded(!isFolded);
            }}
          />
        </div>
      }
    >
      {isFolded ? undefined : children}
    </FootCard>
  );
}

interface SeveralCardProps {
  readonly count: number;
  /** Some of them are drawings, which have a look and a lock. */
  readonly hasDrawings: boolean;
  readonly isLocked: boolean;
  readonly onMakeGroup: () => void;
  readonly onMove: (at: MenuPlace) => void;
  readonly onHide: () => void;
  readonly onLock: () => void;
  readonly onRemove: () => void;
  readonly onDone: () => void;
  /** A key asked for one of the fields for the look. */
  readonly isAsked: boolean;
  /** The fields for the look of the drawings. */
  readonly look: ReactNode;
}

/** The card of several that are chosen together: what suits all of them. */
export function SeveralCard(props: SeveralCardProps) {
  const { count, hasDrawings, isLocked, isAsked, look } = props;
  const { t } = useTranslation('side-panel');
  const [isLookOpen, setIsLookOpen] = useState(false);
  if (isAsked && !isLookOpen) setIsLookOpen(true);
  const buttons = useRef<HTMLDivElement>(null);
  const isNone = count === 0;
  return (
    <FootCard
      label={t('chosen.several')}
      header={
        <p className={styles['count']} aria-live="polite">
          {isNone ? t('chosen.chooseHelp') : t('chosen.count', { count })}
        </p>
      }
    >
      <div className={styles['all']}>
        <div ref={buttons} className={styles['buttons']}>
          <Button
            variant="primary"
            icon={FOLDER_GLYPH}
            isDisabled={isNone}
            onPress={props.onMakeGroup}
          >
            {t('chosen.makeGroup')}
          </Button>
          <Button
            isDisabled={isNone}
            onPress={() => {
              const rect = buttons.current?.getBoundingClientRect();
              if (rect !== undefined) props.onMove({ x: rect.left + rect.width / 2, y: rect.top });
            }}
          >
            {t('chosen.move')}
          </Button>
          <Button icon={<EyeGlyph isCrossed />} isDisabled={isNone} onPress={props.onHide}>
            {t('chosen.hide')}
          </Button>
          <Button
            icon={isLocked ? UNLOCKED : LOCKED}
            isDisabled={!hasDrawings}
            onPress={props.onLock}
          >
            {isLocked ? t('chosen.unlockAll') : t('chosen.lockAll')}
          </Button>
          <Button
            isDisabled={!hasDrawings}
            isPressed={isLookOpen}
            onPress={() => {
              setIsLookOpen(!isLookOpen);
            }}
          >
            {t('chosen.look')}
          </Button>
          <Button icon={BIN} isDisabled={isNone} onPress={props.onRemove}>
            {t('chosen.remove', { count })}
          </Button>
        </div>
        {isLookOpen && hasDrawings && look}
        <Button onPress={props.onDone}>{t('chosen.done')}</Button>
      </div>
    </FootCard>
  );
}
