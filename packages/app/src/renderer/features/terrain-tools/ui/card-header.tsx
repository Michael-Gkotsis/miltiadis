import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import styles from './terrain-tools.module.css';
import type { Fold } from './use-fold.ts';

interface CardHeaderProps {
  readonly title: string;
  readonly fold: Fold;
  /** What the card says in one line while it is folded. */
  readonly brief: ReactNode;
  /** The buttons of the open card. */
  readonly children?: ReactNode;
  readonly closeLabel: string;
  /** What the card shows goes away with it, so its label starts with "Clear" and not with "Close". */
  readonly doesClear?: boolean;
  readonly onClose: () => void;
}

/** The head of a card, which is all that is left of a folded one. */
export function CardHeader({
  title,
  fold,
  brief,
  children,
  closeLabel,
  doesClear = false,
  onClose,
}: CardHeaderProps) {
  const { t } = useTranslation('terrain-tools');
  const { isFolded, toggle } = fold;
  return (
    <header className={styles['header']}>
      <h2 className={styles['title']}>{title}</h2>
      {isFolded ? (
        <p
          className={styles['brief']}
          title={typeof brief === 'string' ? brief : undefined}
          role="status"
        >
          {brief}
        </p>
      ) : (
        children
      )}
      <div className={styles['headerEnd']}>
        <IconButton
          label={isFolded ? t('fold.open', { name: title }) : t('fold.close', { name: title })}
          words={isFolded ? t('fold.openWords') : t('fold.closeWords')}
          icon={
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={isFolded ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
            </svg>
          }
          onPress={toggle}
        />
        <IconButton
          label={closeLabel}
          words={doesClear ? t('fold.clear') : t('fold.away')}
          icon={CLOSE_GLYPH}
          onPress={onClose}
        />
      </div>
    </header>
  );
}
