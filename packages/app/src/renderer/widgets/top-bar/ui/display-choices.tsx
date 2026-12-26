import type { Settings, SettingValue } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { lookSettingOf, type LookId } from '@/shared/config/index.ts';
import { useCommands } from '@/shared/lib/index.ts';
import { RadioGroup, type RadioOption } from '@/shared/ui/index.ts';

type Locale = SettingValue<'ui.locale'>;

interface DisplayProps {
  readonly settings: Settings;
}

/** The looks, by name and by what they are for. */
function useLooks({ settings }: DisplayProps) {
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
  return { options, look, set };
}

/** The key of the looks: the next one, and after the last the first; the short line names it. */
export function useDisplayCommand(props: DisplayProps): void {
  const { options, look, set } = useLooks(props);
  useCommands({
    display() {
      const now = options.findIndex(({ value }) => value === look);
      const next = options[(now + 1) % options.length];
      if (next !== undefined) set(next.value);
      return next?.label;
    },
  });
}

/** How the application looks and the language it speaks: a choice is shown at once, behind the open card. */
export function DisplayChoices({ settings }: DisplayProps) {
  const { t, i18n } = useTranslation('top-bar');
  const { options, look, set } = useLooks({ settings });
  // Each by its own name, so that it is found by who cannot read the other one.
  const languages: readonly RadioOption<Locale>[] = [
    { value: 'en', label: t('display.languages.en') },
    { value: 'el', label: t('display.languages.el') },
  ];
  return (
    <>
      <RadioGroup label={t('display.look')} value={look} onChange={set} options={options} />
      <RadioGroup
        label={t('display.language')}
        value={i18n.language === 'el' ? 'el' : 'en'}
        onChange={(locale) => void settings.set('ui.locale', locale)}
        options={languages}
      />
    </>
  );
}
