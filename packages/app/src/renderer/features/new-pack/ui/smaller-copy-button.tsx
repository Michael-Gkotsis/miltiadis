import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { Button } from '@/shared/ui/index.ts';
import type { NewPackModel } from '../model/new-pack.ts';

/** Makes a smaller copy of the open pack out of the files that it kept; absent for a pack without them. */
export function SmallerCopyButton({
  model,
  packs,
}: {
  readonly model: NewPackModel;
  readonly packs: PackStore;
}) {
  const { t } = useTranslation('new-pack');
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  if (pack?.manifest.quality !== 'exact' || pack.manifest.originals.length === 0) {
    return null;
  }
  const { name } = pack.manifest;
  return (
    <Button
      onPress={() => {
        void model.showSmaller(pack, t('built.smallerName', { name }).slice(0, 100));
      }}
    >
      {t('built.smaller')}
    </Button>
  );
}
