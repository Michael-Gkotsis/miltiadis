import type { IpcError } from '@/shared/api/index.ts';
import { Callout } from '@/shared/ui/index.ts';
import { useWords } from './use-words.ts';

/** Why the last action did not come about; nothing when it did. */
export function Refusal({ code }: { readonly code: IpcError['code'] | null }) {
  const { t, refusal } = useWords();
  if (code === null) return null;
  return (
    <Callout tone="danger" role="alert" title={t('refused.title')}>
      {refusal(code)}
    </Callout>
  );
}
