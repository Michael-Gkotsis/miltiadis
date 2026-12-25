import type { SavedVideo } from '@miltiadis/domain';
import { useTranslation } from 'react-i18next';
import { studioKeyText } from '@/shared/lib/index.ts';
import { Button, IconButton, Select } from '@/shared/ui/index.ts';
import { SPEEDS, type Studio } from '../model/studio.ts';
import { NARROWER, PLAY, REPEAT, STOP, thingGlyph, TO_END, TO_START, WIDER } from './glyphs.tsx';
import styles from './play-bar.module.css';
import { clockOf, lengthText } from './use-names.ts';
import { useStudioState } from './use-studio.ts';

interface PlayBarProps {
  readonly studio: Studio;
  readonly video: SavedVideo;
  /** How many times the time line is wider than its room. */
  readonly zoom: number;
  readonly onZoom: (zoom: number) => void;
}

export const MOST_ZOOM = 32;

function Clock({ studio, video }: Pick<PlayBarProps, 'studio' | 'video'>) {
  const { t } = useTranslation('studio');
  const at = useStudioState(studio, ({ atMs }) => clockOf(atMs));
  return (
    <span className={styles['clock']}>
      {t('time.at', { at, length: lengthText(video.lengthMs) })}
    </span>
  );
}

/** Playing, the time, and how the time line is shown. */
export function PlayBar({ studio, video, zoom, onZoom }: PlayBarProps) {
  const { t } = useTranslation('studio');
  const isPlaying = useStudioState(studio, ({ direction }) => direction !== 0);
  const speed = useStudioState(studio, (state) => state.speed);
  const isRepeating = useStudioState(studio, (state) => state.isRepeating);
  return (
    <section className={styles['bar']} aria-label={t('time.play')}>
      <IconButton
        label={t('time.start')}
        shortcut={studioKeyText('start')}
        icon={TO_START}
        onPress={() => {
          studio.seek(0);
        }}
      />
      <Button
        variant="primary"
        icon={isPlaying ? STOP : PLAY}
        onPress={() => {
          if (isPlaying) studio.stop();
          else studio.play();
        }}
      >
        {isPlaying ? t('time.stop') : t('time.play')}
      </Button>
      <IconButton
        label={t('time.end')}
        shortcut={studioKeyText('end')}
        icon={TO_END}
        onPress={() => {
          studio.seek(video.lengthMs);
        }}
      />
      <Clock studio={studio} video={video} />
      <span className={styles['space']} />
      <Button icon={thingGlyph('view')} onPress={studio.takeView}>
        {t('list.view')}
      </Button>
      <span className={styles['speed']}>
        <Select
          label={t('time.speed')}
          isLabelHidden
          value={String(speed)}
          onChange={(next) => {
            const chosen = SPEEDS.find((each) => String(each) === next);
            if (chosen !== undefined) studio.setSpeed(chosen);
          }}
          options={SPEEDS.map((each) => ({
            value: String(each),
            label: t('time.times', { value: String(each) }),
          }))}
        />
      </span>
      <IconButton
        label={t('time.repeat')}
        shortcut={studioKeyText('repeat')}
        icon={REPEAT}
        isSelected={isRepeating}
        onPress={() => {
          studio.setRepeating(!isRepeating);
        }}
      />
      <IconButton
        label={t('time.narrower')}
        icon={NARROWER}
        isDisabled={zoom <= 1}
        onPress={() => {
          onZoom(zoom / 2);
        }}
      />
      <IconButton
        label={t('time.wider')}
        icon={WIDER}
        isDisabled={zoom >= MOST_ZOOM}
        onPress={() => {
          onZoom(zoom * 2);
        }}
      />
    </section>
  );
}
