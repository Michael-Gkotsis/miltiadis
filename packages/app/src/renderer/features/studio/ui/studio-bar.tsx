import type { SavedVideo } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  IconButton,
  NumberField,
  Popover,
  Select,
  Switch,
  TextField,
} from '@/shared/ui/index.ts';
import type { Studio } from '../model/studio.ts';
import type { Saving } from '../model/saving.ts';
import type { VideoShape } from '../lib/video-size.ts';
import { ADD, BACK, FILM, PICTURE, REDO, UNDO } from './glyphs.tsx';
import styles from './studio-bar.module.css';
import { lengthText } from './use-names.ts';
import { useVideo } from './use-studio.ts';

interface StudioBarProps {
  readonly studio: Studio;
  readonly saving: Saving;
}

/** The longest that a video can be, in seconds. */
const MOST_S = 3600;

const SHAPES = ['wide', 'four-three', 'square'] as const;
/** A name that is typed is one step of the undo. */
const gestureOf = (id: number): string => `studio-name-${String(id)}`;

function AboutVideo({ studio, video }: { readonly studio: Studio; readonly video: SavedVideo }) {
  const { t } = useTranslation('studio');
  const { videos } = studio;
  const shapes: Readonly<Record<VideoShape, string>> = {
    wide: t('shapes.wide'),
    'four-three': t('shapes.fourThree'),
    square: t('shapes.square'),
  };
  return (
    <Popover label={t('bar.more')} trigger={<Button>{t('bar.more')}</Button>}>
      <div className={styles['about']}>
        <TextField
          label={t('bar.rename')}
          value={video.name}
          onChange={(name) => {
            videos.change(video.id, { name }, gestureOf(video.id));
          }}
        />
        <Select
          label={t('bar.shape')}
          value={video.shape}
          onChange={(shape) => {
            videos.change(video.id, { shape });
          }}
          options={SHAPES.map((value) => ({
            value,
            label: shapes[value],
          }))}
        />
        <NumberField
          label={t('bar.length')}
          value={video.lengthMs / 1000}
          least={0.1}
          most={MOST_S}
          errorText={t('step.error', { least: '0.1', most: String(MOST_S) })}
          onChange={(seconds) => {
            videos.change(video.id, { lengthMs: seconds * 1000 });
          }}
        />
        <Switch
          label={t('bar.title2')}
          isSelected={video.hasTitle}
          onChange={(hasTitle) => {
            videos.change(video.id, { hasTitle });
          }}
        />
        <Switch
          label={t('bar.scale')}
          isSelected={video.hasScale}
          onChange={(hasScale) => {
            videos.change(video.id, { hasScale });
          }}
        />
        <Button
          variant="danger"
          onPress={() => {
            videos.remove(video.id);
          }}
        >
          {t('bar.remove')}
        </Button>
      </div>
    </Popover>
  );
}

/** The bar across the top of the studio. */
export function StudioBar({ studio, saving }: StudioBarProps) {
  const { t } = useTranslation('studio');
  const { video } = useVideo(studio);
  const { document } = studio;
  const { canUndo, canRedo } = useSyncExternalStore(
    document.store.subscribe,
    document.store.getState,
  );
  const all = useSyncExternalStore(document.store.subscribe, studio.all);
  const nameOf = ({ id, name }: SavedVideo): string =>
    name === ''
      ? t('bar.unnamed', { number: String(all.findIndex((one) => one.id === id) + 1) })
      : name;
  return (
    <section className={styles['bar']} aria-label={t('bar.label')}>
      <Button variant="ghost" icon={BACK} onPress={studio.close}>
        {t('bar.back')}
      </Button>
      <span className={styles['title']}>{t('bar.title')}</span>
      {video !== null && (
        <>
          <span className={styles['choice']}>
            <Select
              label={t('bar.video')}
              isLabelHidden
              value={String(video.id)}
              onChange={(id) => {
                studio.choose(Number(id));
              }}
              options={all.map((each) => ({ value: String(each.id), label: nameOf(each) }))}
            />
          </span>
          <AboutVideo studio={studio} video={video} />
          <IconButton
            label={t('bar.newEmpty')}
            icon={ADD}
            onPress={() => {
              studio.make('', false);
            }}
          />
          <span className={styles['note']}>{lengthText(video.lengthMs)}</span>
        </>
      )}
      <span className={styles['space']} />
      <IconButton label={t('bar.undo')} icon={UNDO} isDisabled={!canUndo} onPress={document.undo} />
      <IconButton label={t('bar.redo')} icon={REDO} isDisabled={!canRedo} onPress={document.redo} />
      {video !== null && (
        <>
          <Button
            icon={PICTURE}
            onPress={() => {
              saving.open('moment');
            }}
          >
            {t('bar.picture')}
          </Button>
          <Button
            variant="primary"
            icon={FILM}
            onPress={() => {
              saving.open('film');
            }}
          >
            {t('bar.film')}
          </Button>
        </>
      )}
    </section>
  );
}
