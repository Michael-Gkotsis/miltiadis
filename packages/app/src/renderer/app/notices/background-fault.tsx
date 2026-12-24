import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';

interface BackgroundFaultProps {
  readonly onRestart: () => void;
  readonly onOpenDiagnostics: () => void;
  readonly onDismiss: () => void;
}

/** Says that something in the background stopped working, with the ways on. */
export function BackgroundFault(props: BackgroundFaultProps) {
  const { onRestart, onOpenDiagnostics, onDismiss } = props;
  const { t } = useTranslation('shell');
  return (
    <Callout
      tone="danger"
      role="status"
      title={t('backgroundFault.title')}
      actions={[
        { label: t('backgroundFault.restart'), onPress: onRestart },
        { label: t('backgroundFault.openDiagnostics'), onPress: onOpenDiagnostics },
        { label: t('backgroundFault.dismiss'), onPress: onDismiss },
      ]}
    >
      {t('backgroundFault.text')}
    </Callout>
  );
}
