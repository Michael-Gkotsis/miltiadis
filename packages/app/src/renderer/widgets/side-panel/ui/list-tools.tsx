import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, FOLDER_GLYPH, IconButton, TextField, TICK_GLYPH } from '@/shared/ui/index.ts';
import styles from './drawings-part.module.css';

const FOLD = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 4l5 5 5-5M7 20l5-5 5 5" />
  </svg>
);
const UNFOLD = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 9l5-5 5 5M7 15l5 5 5-5" />
  </svg>
);

interface ListToolsProps {
  readonly find: string;
  readonly onFind: (typed: string) => void;
  /** The search is to take the keyboard, and `onFindTaken` says that it has. */
  readonly isFindAsked: boolean;
  readonly onFindTaken: () => void;
  readonly isAllFolded: boolean;
  readonly onFoldAll: () => void;
  readonly onNewGroup: () => void;
  readonly isChoosing: boolean;
  /** Starts and ends choosing several; `null` while there is nothing to choose. */
  readonly onChoose: (() => void) | null;
  /** The way back while only some are shown; else `null`. */
  readonly onShowRest: (() => void) | null;
}

/** What stands over the list of the Drawings panel. */
export function ListTools(props: ListToolsProps) {
  const { find, onFind, isAllFolded, onFoldAll, onNewGroup, isChoosing, onChoose, onShowRest } =
    props;
  const { isFindAsked, onFindTaken } = props;
  const { t } = useTranslation('side-panel');
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isFindAsked) return;
    field.current?.querySelector('input')?.select();
    onFindTaken();
  }, [isFindAsked, onFindTaken]);
  return (
    <div className={styles['tools']}>
      <div className={styles['line']}>
        <div ref={field} className={styles['find']}>
          <TextField
            isLabelHidden
            label={t('list.find')}
            placeholder={t('list.find')}
            value={find}
            onChange={onFind}
          />
        </div>
        <IconButton
          label={isAllFolded ? t('list.openAll') : t('list.foldAll')}
          words=""
          icon={isAllFolded ? UNFOLD : FOLD}
          onPress={onFoldAll}
        />
      </div>
      <div className={styles['pair']}>
        <Button icon={FOLDER_GLYPH} onPress={onNewGroup}>
          {t('list.newGroup')}
        </Button>
        <Button
          icon={TICK_GLYPH}
          isPressed={isChoosing}
          isDisabled={onChoose === null}
          onPress={() => onChoose?.()}
        >
          {t('list.choose')}
        </Button>
      </div>
      {onShowRest !== null && (
        <div className={styles['only']} role="status">
          <p>{t('list.only')}</p>
          <Button onPress={onShowRest}>{t('list.showAll')}</Button>
        </div>
      )}
    </div>
  );
}
