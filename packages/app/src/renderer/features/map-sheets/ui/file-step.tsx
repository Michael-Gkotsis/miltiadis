import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetPage } from '@/shared/api/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, Callout, Checkbox, Select, Switch } from '@/shared/ui/index.ts';
import { dpisFor, type ChosenFile, type Placing, type PlacingState } from '../model/placing.ts';
import styles from './map-sheets.module.css';
import { WordsField } from './sheet-dialogs.tsx';

interface StepProps {
  readonly placing: Placing;
  readonly state: PlacingState;
}

/** UNITS: metres of ground under one dot at 1:25000: an inch is 0.0254 m of paper. */
const pixelM = (dpi: number): number => (0.0254 / dpi) * 25_000;
const MEGA = 1_000_000;

/** The page as main drew it. */
function PagePicture({ look, label }: { readonly look: SheetPage; readonly label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { picture } = look;
  useEffect(() => {
    let isGone = false;
    void createImageBitmap(new Blob([new Uint8Array(picture)], { type: 'image/png' })).then(
      (bitmap) => {
        const element = canvas.current;
        if (!isGone && element !== null) {
          element.width = bitmap.width;
          element.height = bitmap.height;
          element.getContext('2d')?.drawImage(bitmap, 0, 0);
        }
        bitmap.close();
      },
      () => undefined,
    );
    return () => {
      isGone = true;
    };
  }, [picture]);
  return <canvas ref={canvas} role="img" aria-label={label} className={styles['page']} />;
}

/** The page of the file, and the way to its other pages. */
function Preview({ placing, state }: StepProps) {
  const { t } = useTranslation('map-sheets');
  const { file, page, look } = state;
  const pages = file?.outcome === 'pdf' ? file.pages : 1;
  return (
    <div className={styles['preview']}>
      <div className={styles['sheetOfFile']}>
        {look === null ? (
          <p className={styles['hint']}>{file?.outcome === 'picture' ? t('file.noPreview') : ''}</p>
        ) : (
          <PagePicture look={look} label={t('file.preview', { page })} />
        )}
      </div>
      {pages > 1 && (
        <div className={styles['pages']}>
          <Button
            label={t('file.before')}
            isDisabled={page <= 1}
            onPress={() => {
              placing.showPage(page - 1);
            }}
          >
            ‹
          </Button>
          <span role="status">{t('file.pageOf', { page, pages })}</span>
          <Button
            label={t('file.next')}
            isDisabled={page >= pages}
            onPress={() => {
              placing.showPage(page + 1);
            }}
          >
            ›
          </Button>
        </div>
      )}
    </div>
  );
}

function useFacts(): (chosen: ChosenFile) => string {
  const { t, i18n } = useTranslation('map-sheets');
  return (chosen) => {
    const { bytes, format } = chosen.file;
    const size =
      bytes >= MEGA
        ? t('file.megabytes', { size: formatMeasure(i18n.language, bytes / MEGA, 1) })
        : t('file.kilobytes', { size: formatMeasure(i18n.language, Math.ceil(bytes / 1000)) });
    if (chosen.outcome === 'pdf') return t('file.pdf', { pages: chosen.pages, size });
    return t('file.picture', {
      format: format === 'tiles' ? t('file.tiles') : format.toUpperCase(),
      size,
    });
  };
}

/** Which files are taken, and how a drawing becomes one. */
function Formats() {
  const { t } = useTranslation('map-sheets');
  const [isHow, setIsHow] = useState(false);
  return (
    <div className={styles['formats']}>
      <p className={styles['hint']}>{t('file.formats')}</p>
      <Button
        isPressed={isHow}
        onPress={() => {
          setIsHow(!isHow);
        }}
      >
        {isHow ? t('file.howHide') : t('file.how')}
      </Button>
      {isHow && (
        <div className={styles['how']}>
          <p>{t('file.howCorel')}</p>
          <p>{t('file.howLibre')}</p>
        </div>
      )}
    </div>
  );
}

/** Before there is a file. */
function NoFile({ placing, state }: StepProps) {
  const { t } = useTranslation('map-sheets');
  const { saveFirst, work } = state;
  return (
    <>
      {saveFirst !== null && (
        <Callout tone="warning" role="alert">
          {saveFirst.program === 'coreldraw'
            ? t('file.saveFirstCorel', { name: saveFirst.name })
            : t('file.saveFirstLibre', { name: saveFirst.name })}
        </Callout>
      )}
      <div className={styles['dropArea']}>
        <p>{t('file.drop')}</p>
        <Button
          variant="primary"
          isDisabled={work !== null}
          onPress={() => void placing.choose({ by: 'dialog' })}
        >
          {t('file.choose')}
        </Button>
      </div>
      <Formats />
    </>
  );
}

/** The first step: the file, which part of it, and what is said of it. */
export function FileStep({ placing, state }: StepProps) {
  const { t, i18n } = useTranslation('map-sheets');
  const facts = useFacts();
  const { file, look, layersOff, dpi, words, isWhiteClear } = state;
  if (file === null) return <NoFile placing={placing} state={state} />;
  const layers = look?.layers ?? [];
  const isPdf = file.outcome === 'pdf';
  const dpis = dpisFor(look);
  const setWords = (next: PlacingState['words']): void => {
    placing.set({ words: next });
  };
  const metres = formatMeasure(i18n.language, pixelM(dpi), 1);
  return (
    <div className={styles['fileStep']}>
      <Preview placing={placing} state={state} />
      <div className={styles['facts']}>
        <div className={`${styles['box'] ?? ''} ${styles['chosen'] ?? ''}`}>
          <span className={styles['text']}>
            <strong className={styles['name']}>{file.file.name}</strong>
            <span className={styles['detail']}>{facts(file)}</span>
          </span>
          <Button onPress={() => void placing.choose({ by: 'dialog' })}>{t('file.another')}</Button>
        </div>
        {layers.length > 0 && (
          <fieldset className={styles['layers']}>
            <legend>{t('file.layers')}</legend>
            {layers.map(({ id, name }) => (
              <Checkbox
                key={id}
                label={name}
                isSelected={!layersOff.includes(id)}
                onChange={(isOn) => {
                  placing.setLayer(id, isOn);
                }}
              />
            ))}
          </fieldset>
        )}
        {isPdf && look !== null && dpis.length === 0 && (
          <Callout tone="danger">{t('file.tooLarge')}</Callout>
        )}
        <div className={styles['pair']}>
          <WordsField of="name" words={words} onChange={setWords} />
          {isPdf && dpis.length > 0 && (
            <Select
              label={t('file.sharpness')}
              value={String(dpi)}
              options={dpis.map((each) => ({
                value: String(each),
                label: t('file.dpi', { dpi: String(each) }),
              }))}
              onChange={(next) => {
                placing.set({ dpi: Number(next) });
              }}
            />
          )}
        </div>
        {isPdf && <p className={styles['hint']}>{t('file.pixel', { metres })}</p>}
        <WordsField of="source" words={words} onChange={setWords} />
        <WordsField of="marking" words={words} onChange={setWords} />
        <div className={styles['box']}>
          <Switch
            label={t('file.white')}
            description={t('file.whiteFor')}
            isSelected={isWhiteClear}
            onChange={(next) => {
              placing.set({ isWhiteClear: next });
            }}
          />
        </div>
        <Formats />
      </div>
    </div>
  );
}
