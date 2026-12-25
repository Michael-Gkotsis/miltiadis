import { useTranslation } from 'react-i18next';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import type { Pictures } from '../model/pictures.ts';

/** The entry of the "Export" menu that opens the window for a picture. */
export function usePictureItem(pictures: Pictures): ContextMenuItem {
  const { t } = useTranslation('studio');
  return {
    id: 'picture',
    label: t('picture.item'),
    description: t('picture.itemFor'),
    onAction: pictures.open,
  };
}
