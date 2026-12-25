import { Button } from 'react-aria-components/Button';
import { useTranslation } from 'react-i18next';
import styles from './plan-page.module.css';

/**
 * The version label, which opens the diagnostics. A module of its own, loaded once the shell is up,
 * so that React Aria stays out of the entry chunk.
 */
export function VersionButton({ onPress }: { readonly onPress: () => void }) {
  const { t } = useTranslation('shell');
  const version = t('version', { version: __APP_VERSION__ });
  const label = __BUILD_NAME__ === '' ? version : __BUILD_NAME__;
  return (
    // The label is the button's only face; the button gives it a target of the minimum size.
    <Button
      className={styles['version'] ?? ''}
      aria-label={t('openAbout', { label: label === version ? version : `${label}, ${version}` })}
      onPress={onPress}
    >
      <span className={styles['versionText']}>{label}</span>
    </Button>
  );
}
