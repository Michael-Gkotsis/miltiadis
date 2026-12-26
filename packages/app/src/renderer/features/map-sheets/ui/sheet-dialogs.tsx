import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout, Dialog, TextField } from '@/shared/ui/index.ts';
import type { MapSheets, SheetWords } from '../model/map-sheets.ts';
import type { Asked } from './sheet-menu.tsx';

/** What a record takes. */
const MOST = { name: 120, source: 300, marking: 120 } as const;

interface WordsFieldProps {
  readonly of: keyof SheetWords;
  readonly words: SheetWords;
  readonly onChange: (words: SheetWords) => void;
}

/** One of the words of a sheet. */
export function WordsField({ of, words, onChange }: WordsFieldProps) {
  const { t } = useTranslation('map-sheets');
  const labels = {
    name: t('words.name'),
    source: t('words.source'),
    marking: t('words.marking'),
  };
  return (
    <TextField
      label={labels[of]}
      value={words[of]}
      {...(of === 'marking' ? { placeholder: t('words.none') } : {})}
      onChange={(text) => {
        onChange({ ...words, [of]: text.slice(0, MOST[of]) });
      }}
    />
  );
}

interface AskProps {
  readonly sheets: MapSheets;
  readonly asked: Asked;
  readonly onClose: () => void;
}

function Words({ sheets, asked: { row }, onClose }: AskProps) {
  const { t } = useTranslation('map-sheets');
  const { name } = row.shown;
  const { source = '', marking = '' } = row.sheet ?? {};
  const [words, setWords] = useState<SheetWords>({ name, source, marking });
  const [state, setState] = useState<'asking' | 'busy' | 'failed'>('asking');
  const isReady = words.name.trim() !== '' && state !== 'busy';
  const apply = (): void => {
    if (!isReady) return;
    setState('busy');
    const next = {
      name: words.name.trim(),
      source: words.source.trim(),
      marking: words.marking.trim(),
    };
    void sheets.describe(row.shown.sheetId, next).then((isDone) => {
      if (isDone) onClose();
      else setState('failed');
    });
  };
  return (
    <Dialog
      isOpen
      onOpenChange={onClose}
      title={t('words.title')}
      closeLabel={t('words.close')}
      footer={
        <>
          <Button onPress={onClose}>{t('words.cancel')}</Button>
          <Button variant="primary" isDisabled={!isReady} onPress={apply}>
            {t('words.apply')}
          </Button>
        </>
      }
    >
      {state === 'failed' && (
        <Callout tone="danger" role="alert">
          {t('words.failed')}
        </Callout>
      )}
      <WordsField of="name" words={words} onChange={setWords} />
      <WordsField of="source" words={words} onChange={setWords} />
      <WordsField of="marking" words={words} onChange={setWords} />
    </Dialog>
  );
}

function Remove({ sheets, asked: { row }, onClose }: AskProps) {
  const { t } = useTranslation('map-sheets');
  const { sheetId, name } = row.shown;
  return (
    <Dialog
      isOpen
      onOpenChange={onClose}
      title={t('remove.title')}
      closeLabel={t('remove.close')}
      footer={
        <>
          <Button onPress={onClose}>{t('remove.cancel')}</Button>
          <Button
            variant="danger"
            onPress={() => {
              void sheets.remove(sheetId);
              onClose();
            }}
          >
            {t('remove.remove')}
          </Button>
        </>
      }
    >
      <p>{row.sheet === null ? t('remove.missing', { name }) : t('remove.text', { name })}</p>
    </Dialog>
  );
}

/** The window that a sheet of the list is asked about in. */
export function AskAboutSheet(props: AskProps) {
  return props.asked.about === 'words' ? <Words {...props} /> : <Remove {...props} />;
}
