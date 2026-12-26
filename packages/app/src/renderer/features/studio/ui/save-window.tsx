import type { SavedVideo } from '@miltiadis/domain';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout, Dialog, ProgressBar, RadioGroup } from '@/shared/ui/index.ts';
import type { VideoFormat } from '@/shared/video/index.ts';
import { dotsOf, HEIGHTS, type VideoHeight } from '../lib/video-size.ts';
import type { Saving } from '../model/saving.ts';
import type { PictureFile } from '../model/take-picture.ts';
import styles from './studio.module.css';

interface SaveWindowProps {
  readonly saving: Saving;
  readonly video: SavedVideo;
  /** What the file is proposed to be called where the video has no name. */
  readonly title: string;
}

/** The formats of a height as this computer has them; `null` until it is known. */
function useFormats(saving: Saving, height: VideoHeight): readonly VideoFormat[] | null {
  const [known, setKnown] = useState<{
    readonly height: VideoHeight;
    readonly formats: readonly VideoFormat[];
  } | null>(null);
  useEffect(() => {
    let isGone = false;
    void saving.formatsAt(height).then((formats) => {
      if (!isGone) setKnown({ height, formats });
    });
    return () => {
      isGone = true;
    };
  }, [saving, height]);
  return known?.height === height ? known.formats : null;
}

/** The window "Save" of the studio, while it is open. */
export function SaveWindow(props: SaveWindowProps) {
  const { store } = props.saving;
  const isOpen = useSyncExternalStore(store.subscribe, () => store.getState().isOpen);
  return isOpen ? <OpenWindow {...props} /> : null;
}

function OpenWindow({ saving, video, title }: SaveWindowProps) {
  const { t } = useTranslation('studio');
  const { what, phase, share, leftMs } = useSyncExternalStore(
    saving.store.subscribe,
    saving.store.getState,
  );
  const [height, setHeight] = useState<VideoHeight>(1080);
  const [wanted, setFormat] = useState<VideoFormat>('mp4');
  const [file, setFile] = useState<PictureFile>('png');
  const formats = useFormats(saving, height);
  const format = formats?.includes(wanted) === false ? (formats[0] ?? wanted) : wanted;
  const cannot = what === 'film' && formats?.length === 0;
  const isBusy = phase === 'working';
  const percent = Math.floor(share * 100);
  const minutes = leftMs === null ? null : Math.round(leftMs / 60_000);
  const sayProgress = (): string => {
    const done = { share: String(percent) };
    if (minutes === null) return share === 0 ? t('save.asking') : t('save.drawing', done);
    if (minutes === 0) return t('save.soon', done);
    return t('save.left', { ...done, minutes: String(minutes) });
  };
  const isTilted = (saving.viewNow() ?? video.view).pitchMilliDeg !== 0;
  const about = { 720: t('save.small'), 1080: t('save.hd'), 2160: t('save.large') };
  const formatOption = (value: VideoFormat, label: string, description: string) => {
    const isDisabled = formats?.includes(value) === false;
    return { value, label, description: isDisabled ? t('save.notHere') : description, isDisabled };
  };
  return (
    <Dialog
      isOpen
      // What took long is not lost by a press beside the window: only "Stop" stops it.
      isHeld={isBusy}
      onOpenChange={saving.close}
      title={t('save.title')}
      closeLabel={t('save.close')}
      footer={
        isBusy ? (
          <Button onPress={saving.stop}>{t('save.stop')}</Button>
        ) : (
          <>
            <Button onPress={saving.close}>
              {phase === 'saved' ? t('save.close') : t('save.cancel')}
            </Button>
            <Button
              variant="primary"
              isDisabled={cannot}
              onPress={() => {
                void saving.save({
                  heightPx: height,
                  format,
                  file,
                  name: video.name || title || t('bar.title'),
                });
              }}
            >
              {t('save.go')}
            </Button>
          </>
        )
      }
    >
      {phase === 'failed' && <Callout tone="danger">{t('save.failed')}</Callout>}
      {phase === 'too-many-packs' && <Callout tone="danger">{t('save.tooManyPacks')}</Callout>}
      {phase === 'saved' && (
        <Callout tone="info" role="status">
          {t('save.done')}
        </Callout>
      )}
      {isBusy ? (
        <ProgressBar label={t('save.title')} value={percent} valueText={sayProgress()} />
      ) : (
        <>
          <RadioGroup
            label={t('save.what')}
            isBar
            value={what}
            onChange={saving.choose}
            options={[
              { value: 'film', label: t('save.film') },
              { value: 'moment', label: t('save.moment') },
              { value: 'steps', label: t('save.steps') },
            ]}
          />
          {what === 'steps' && <p className={styles['note']}>{t('save.stepsFor')}</p>}
          <RadioGroup
            label={t('save.size')}
            value={String(height)}
            onChange={(next) => {
              const chosen = HEIGHTS.find((each) => String(each) === next);
              if (chosen !== undefined) setHeight(chosen);
            }}
            options={HEIGHTS.map((each) => {
              const { widthPx, heightPx } = dotsOf(video.shape, each);
              return {
                value: String(each),
                label: `${String(widthPx)} × ${String(heightPx)}`,
                description: about[each],
              };
            })}
          />
          {what === 'film' && (
            <RadioGroup
              label={t('save.format')}
              value={format}
              onChange={setFormat}
              options={[
                formatOption('mp4', t('save.mp4'), t('save.mp4For')),
                formatOption('webm', t('save.webm'), t('save.webmFor')),
              ]}
            />
          )}
          {what === 'moment' && (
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
          )}
        </>
      )}
      <p className={styles['note']}>
        {what === 'film' && t('save.slow')} {t('picture.sources')}
      </p>
    </Dialog>
  );
}
