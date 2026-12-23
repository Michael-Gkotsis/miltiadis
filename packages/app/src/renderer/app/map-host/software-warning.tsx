import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';

interface SoftwareWarningProps {
  readonly onDismiss: () => void;
}

export function SoftwareWarning({ onDismiss }: SoftwareWarningProps) {
  const { t } = useTranslation('shell');
  return (
    <Callout
      tone="warning"
      role="status"
      title={t('graphics.software.title')}
      actions={[{ label: t('graphics.dismiss'), onPress: onDismiss }]}
    >
      {t('graphics.software.text')}
    </Callout>
  );
}
