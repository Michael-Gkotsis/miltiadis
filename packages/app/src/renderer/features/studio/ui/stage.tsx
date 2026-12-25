import { useEffect, useRef, type ReactNode } from 'react';
import { savedView } from '@/entities/map-project/index.ts';
import { momentOnMapOf } from '@/entities/moment/index.ts';
import { measureText, paintMarks } from '../lib/draw-marks.ts';
import { dotsToUnit, frameMarks } from '../lib/frame-marks.ts';
import { STAGE } from '../lib/video-size.ts';
import { frameAt } from '../model/frames.ts';
import type { Studio } from '../model/studio.ts';
import styles from './stage.module.css';
import { useSize } from './use-size.ts';
import { useVideo } from './use-studio.ts';

interface StageProps {
  readonly studio: Studio;
  /** The map, which fills what it stands in. */
  readonly children: ReactNode;
}

/** Paints the words, the title, the scale and the height profile over the map, as they stand on the file. */
function useMarks(studio: Studio) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { video } = useVideo(studio);
  useEffect(() => {
    const [canvas, map] = [ref.current, studio.mapNow()];
    const context = canvas?.getContext('2d') ?? null;
    if (canvas === null || context === null || map === null) return undefined;
    const paint = (): void => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      const { moment } = momentOnMapOf(map).getState();
      if (moment === null || video === null) return;
      // Of the map as it stands, which can have been moved by hand.
      const view = savedView(map.camera.pose());
      const pixelRatio = canvas.width / STAGE[video.shape].width;
      const size = { widthPx: canvas.width, heightPx: canvas.height, pixelRatio };
      const chart = studio.chartAt(moment);
      const frame = frameAt(video, { ...moment, view }, studio.marksOf(video), chart, size);
      paintMarks(context, frameMarks(frame, measureText(context)), dotsToUnit(frame));
    };
    let asked = 0;
    let isGone = false;
    const ask = (): void => {
      if (isGone) return;
      cancelAnimationFrame(asked);
      asked = requestAnimationFrame(paint);
    };
    const stops = [momentOnMapOf(map).subscribe(ask), map.onMoveEnd(ask)];
    ask();
    // A profile that is still being worked out comes later.
    void studio.settled().then(ask);
    return () => {
      isGone = true;
      cancelAnimationFrame(asked);
      for (const stop of stops) stop();
    };
  }, [studio, video]);
  return { ref, video };
}

/**
 * The map in the shape of the video. It always has the same size and is made smaller or larger as a whole, so
 * that lines and letters take the same part of it as of the file.
 */
export function Stage({ studio, children }: StageProps) {
  const room = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(room);
  const { ref, video } = useMarks(studio);
  const stage = STAGE[video?.shape ?? 'wide'];
  const scale = Math.min(width / stage.width, height / stage.height);
  const ratio = Math.max(1, window.devicePixelRatio);
  return (
    <div ref={room} className={styles['room']}>
      <div
        className={styles['stage']}
        style={{
          width: stage.width,
          height: stage.height,
          transform: `translate(-50%, -50%) scale(${String(scale)})`,
        }}
      >
        {children}
        <canvas
          ref={ref}
          className={styles['marks']}
          width={stage.width * ratio}
          height={stage.height * ratio}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
