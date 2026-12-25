import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, TextField } from '@/shared/ui/index.ts';
import type { NamedView, NamedViews } from '../model/named-views.ts';

/** What the window for a name is open for: a view of the list, or the one on the map. */
export interface Naming {
  readonly view: NamedView | null;
  readonly name: string;
}

interface NameViewProps {
  readonly views: NamedViews;
  readonly naming: Naming;
  /** Told when the window has done its work, or was called off. */
  readonly onDone: (isNamed: boolean) => void;
}

/** The window for the name of a view. */
export function NameView({ views, naming: { view, name: first }, onDone }: NameViewProps) {
  const { t } = useTranslation('named-views');
  const [name, setName] = useState(first);
  const cancel = (): void => {
    onDone(false);
  };
  const apply = (): void => {
    if (name.trim() === '') return;
    if (view === null) views.keep(name);
    else views.rename(view.id, name);
    onDone(true);
  };
  return (
    <Dialog
      isOpen
      onOpenChange={cancel}
      title={view === null ? t('keepTitle') : t('renameTitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button onPress={cancel}>{t('cancel')}</Button>
          <Button variant="primary" isDisabled={name.trim() === ''} onPress={apply}>
            {view === null ? t('save') : t('apply')}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <TextField
          autoFocus
          label={t('name')}
          value={name}
          onChange={(text) => {
            setName(text.slice(0, 200));
          }}
        />
      </form>
    </Dialog>
  );
}
