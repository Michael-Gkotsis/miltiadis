import type { Settings } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { lookSettingOf, type LookId } from '@/shared/config/index.ts';
import { useCommands } from '@/shared/lib/index.ts';
import { Button, Popover, RadioGroup, type RadioOption } from '@/shared/ui/index.ts';

const HALF_LIT = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
  </svg>
);

/** The button for how the application looks: a choice is shown at once, behind the open menu. */
export function DisplayMenu({ settings }: { readonly settings: Settings }) {
  const { t } = useTranslation('top-bar');
  const { store, set } = lookSettingOf(settings);
  const { look } = useSyncExternalStore(store.subscribe, store.getState);
  const options: readonly RadioOption<LookId>[] = [
    { value: 'day', label: t('display.looks.day.name'), description: t('display.looks.day.use') },
    {
      value: 'dark',
      label: t('display.looks.dark.name'),
      description: t('display.looks.dark.use'),
    },
    {
      value: 'night',
      label: t('display.looks.night.name'),
      description: t('display.looks.night.use'),
    },
  ];
  useCommands({
    // The next one, and after the last the first; the short line names it.
    display() {
      const now = options.findIndex(({ value }) => value === look);
      const next = options[(now + 1) % options.length];
      if (next !== undefined) set(next.value);
      return next?.label;
    },
  });
  return (
    <Popover
      label={t('display.button')}
      trigger={<Button icon={HALF_LIT}>{t('display.button')}</Button>}
    >
      <RadioGroup label={t('display.look')} value={look} onChange={set} options={options} />
    </Popover>
  );
}
