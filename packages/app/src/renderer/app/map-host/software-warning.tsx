import { Callout } from '@/shared/ui/index.ts';
import { MESSAGES } from './messages.ts';

interface SoftwareWarningProps {
  readonly onDismiss: () => void;
}

export function SoftwareWarning({ onDismiss }: SoftwareWarningProps) {
  return (
    <Callout
      tone="warning"
      role="status"
      title={MESSAGES.softwareTitle}
      actions={[{ label: MESSAGES.dismiss, onPress: onDismiss }]}
    >
      {MESSAGES.softwareText}
    </Callout>
  );
}
