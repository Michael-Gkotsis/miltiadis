import { outputMarking } from '@miltiadis/domain';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { scaleText } from '../lib/scale-text.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Callout, Dialog, RadioGroup, Switch } from '@/shared/ui/index.ts';
import type { Pictures } from '../model/pictures.ts';
import type { PictureFile } from '../model/take-picture.ts';
import styles from './studio.module.css';

/** What the project says of itself. */
export interface About {
  /** Empty for a project without a name. */
  readonly title: string;
  readonly marking: string;
}

interface SavePictureProps {
  readonly pictures: Pictures;
  readonly about: About;
}

const SIZES = {
  hd: { widthPx: 1920, heightPx: 1080 },
  large: { widthPx: 3840, heightPx: 2160 },
} as const;

/** The window "Save a picture of the map", while it is open. */
export function SavePicture(props: SavePictureProps) {
  const { isOpen } = useSyncExternalStore(
    props.pictures.store.subscribe,
    props.pictures.store.getState,
  );
  return isOpen ? <PictureWindow {...props} /> : null;
}

function PictureWindow({ pictures, about }: SavePictureProps) {
  const { t, i18n } = useTranslation('studio');
  const { t: guide } = useTranslation('guide');
  const { isTilted, isBusy, hasFailed } = useSyncExternalStore(
    pictures.store.subscribe,
    pictures.store.getState,
  );
  const [size, setSize] = useState<keyof typeof SIZES>('large');
  const [file, setFile] = useState<PictureFile>('png');
  const [hasTitle, setHasTitle] = useState(true);
  const [hasScale, setHasScale] = useState(true);
  const marking = outputMarking(about.marking);
  const lengthText = (metres: number): string => scaleText(t, i18n.language, metres);
  const save = (): void => {
    const scale = hasScale ? { lengthText, north: t('north') } : null;
    const marks = { title: hasTitle && about.title !== '' ? about.title : null, marking, scale };
    void pictures.save({ ...SIZES[size], file, marks }, about.title || t('picture.fileName'));
  };
  return (
    <Dialog
      isOpen
      onOpenChange={pictures.close}
      title={t('picture.title')}
      headerLink={
        <GuideLink to="picture" isInWindow>
          {guide('links.guide')}
        </GuideLink>
      }
      closeLabel={t('picture.close')}
      footer={
        <>
          <span role="status" className={styles['note']}>
            {isBusy ? t('picture.drawing') : ''}
          </span>
          <Button onPress={pictures.close}>{t('picture.cancel')}</Button>
          <Button variant="primary" isDisabled={isBusy} onPress={save}>
            {t('picture.save')}
          </Button>
        </>
      }
    >
      {hasFailed && <Callout tone="danger">{t('picture.failed')}</Callout>}
      <p className={styles['note']}>{t('picture.shows')}</p>
      <RadioGroup
        label={t('picture.size')}
        value={size}
        onChange={setSize}
        options={[
          { value: 'hd', label: t('picture.hd'), description: t('picture.hdFor') },
          { value: 'large', label: t('picture.large'), description: t('picture.largeFor') },
        ]}
      />
      <RadioGroup
        label={t('picture.file')}
        value={file}
        onChange={setFile}
        options={[
          { value: 'png', label: t('picture.png'), description: t('picture.pngFor') },
          { value: 'clear', label: t('picture.clear'), description: t('picture.clearFor') },
          {
            value: 'svg',
            label: t('picture.svg'),
            description: isTilted ? t('picture.svgTilted') : t('picture.svgFor'),
            isDisabled: isTilted,
          },
        ]}
      />
      {about.title !== '' && (
        <Switch label={t('picture.name')} isSelected={hasTitle} onChange={setHasTitle} />
      )}
      <Switch label={t('picture.scale')} isSelected={hasScale} onChange={setHasScale} />
      <p className={styles['note']}>
        {t('picture.sources')} {marking !== null && t('picture.marking')}
      </p>
    </Dialog>
  );
}
