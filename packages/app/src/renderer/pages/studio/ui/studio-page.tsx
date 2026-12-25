import type { Settings } from '@miltiadis/domain';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TITLE } from '@/entities/map-project/index.ts';
import {
  KeysHelp,
  PlayBar,
  SaveWindow,
  Stage,
  StartVideo,
  StepCard,
  StudioBar,
  ThingsList,
  TimeLine,
  useStudioKeys,
  useVideo,
  type Saving,
  type Studio,
} from '@/features/studio/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MapCanvas } from '@/widgets/map-canvas/index.ts';
import styles from './studio-page.module.css';

export interface StudioPageProps {
  readonly map: MapAdapter;
  readonly settings: Settings;
  readonly studio: Studio;
  readonly saving: Saving;
  /** Writes the project to its file. */
  readonly onSaveProject: () => void;
  /** The column at the right, under the bar; it takes no room while it is empty. */
  readonly side: ReactNode;
}

export function StudioPage(props: StudioPageProps) {
  const { map, settings, studio, saving, onSaveProject, side } = props;
  const { t } = useTranslation('studio');
  const { document } = studio;
  const { video } = useVideo(studio);
  const { name } = useSyncExternalStore(document.store.subscribe, () => document.get(TITLE));
  const [zoom, setZoom] = useState(1);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const showHelp = (): void => {
    setIsHelpOpen(true);
  };
  useStudioKeys({ studio, saving, zoom, onZoom: setZoom, onHelp: showHelp, onSaveProject });
  return (
    <main className={styles['page']}>
      <h1 className={styles['title']}>{t('bar.title')}</h1>
      <div className={styles['top']}>
        <StudioBar studio={studio} saving={saving} onHelp={showHelp} />
      </div>
      <div className={styles['list']}>
        {video !== null && <ThingsList studio={studio} video={video} />}
      </div>
      <div className={styles['stage']}>
        <Stage studio={studio}>
          <MapCanvas map={map} settings={settings} />
        </Stage>
      </div>
      <div className={styles['card']}>{video !== null && <StepCard studio={studio} />}</div>
      <div className={styles['foot']}>
        {video === null ? (
          <StartVideo studio={studio} />
        ) : (
          <>
            <PlayBar studio={studio} video={video} zoom={zoom} onZoom={setZoom} />
            <div className={styles['timeLine']}>
              <TimeLine studio={studio} video={video} zoom={zoom} />
            </div>
          </>
        )}
      </div>
      <div className={styles['side']}>{side}</div>
      <KeysHelp isOpen={isHelpOpen} onOpenChange={setIsHelpOpen} />
      {video !== null && <SaveWindow saving={saving} video={video} title={name} />}
    </main>
  );
}
