import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { openPackOf } from '@/features/open-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { Callout } from '@/shared/ui/index.ts';

export interface UnreadableMapProps {
  readonly api: Pick<Api, 'packs' | 'library' | 'settings'>;
  readonly packs: PackStore;
  /** The name of the open pack. */
  readonly pack: string;
}

/** Says that the open pack's files stopped answering, with the ways on. */
export function UnreadableMap({ api, packs, pack }: UnreadableMapProps) {
  const { t } = useTranslation('shell');
  // The model of the pack dialog, so that both actions act on the one dialog.
  const openPack = openPackOf(api, packs);
  return (
    <Callout
      tone="danger"
      role="status"
      title={t('unreadableMap.title')}
      actions={[
        { label: t('unreadableMap.reopen'), onPress: () => void openPack.reopen() },
        { label: t('unreadableMap.choose'), onPress: openPack.show },
        {
          label: t('unreadableMap.dismiss'),
          onPress: () => {
            packs.send({ kind: 'read-failure-dismissed' });
          },
        },
      ]}
    >
      {t('unreadableMap.text', { pack })}
    </Callout>
  );
}
