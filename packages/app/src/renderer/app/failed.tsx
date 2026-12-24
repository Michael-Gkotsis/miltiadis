import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';

/**
 * The fallback in place of a workspace that failed. A function, for the hook that a class cannot use;
 * a module of its own, loaded at the first failure.
 */
export function Failed({ onReload }: { readonly onReload: () => void }) {
  const { t } = useTranslation('errors');
  return (
    <Callout
      tone="danger"
      role="alert"
      title={t('workspace.title')}
      actions={[{ label: t('workspace.reload'), onPress: onReload }]}
    >
      {t('workspace.text')}
    </Callout>
  );
}
