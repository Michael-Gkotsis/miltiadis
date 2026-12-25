import { useSyncExternalStore } from 'react';
import { Button } from 'react-aria-components/Button';
import { useTranslation } from 'react-i18next';
import { useGuideDoor, type GuideDoor } from '@/shared/guide-door/index.ts';
import { useCommands } from '@/shared/lib/index.ts';
import styles from './guide-button.module.css';

function OpenOrClose({ door }: { readonly door: GuideDoor }) {
  const { t } = useTranslation('guide');
  const isOpen = useSyncExternalStore(
    door.store.subscribe,
    () => door.store.getState().mode !== 'closed',
  );
  useCommands({
    guide() {
      if (isOpen || door.store.getState().over !== null) door.close();
      else door.open();
      return undefined;
    },
  });
  return (
    <Button
      className={styles['button'] ?? ''}
      aria-pressed={isOpen}
      onPress={isOpen ? door.close : door.open}
    >
      <svg className={styles['icon']} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
      </svg>
      {t('button')}
    </Button>
  );
}

/** The button of the top bar that opens the guide beside the map, and closes it; its key does the same. */
export function GuideButton() {
  const door = useGuideDoor();
  return door === null ? null : <OpenOrClose door={door} />;
}
