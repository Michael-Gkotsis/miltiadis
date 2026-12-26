import { type ReactNode, type Ref, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { filtersAlongGround, readGraphicsFacts } from '@/shared/graphics/index.ts';
import {
  everyFrameAt,
  FRAME_BUDGET_MS,
  type LongFrame,
  onPackOpened,
  watchLongFrames,
} from '@/shared/perf/index.ts';
import { formatCount, formatMeasure } from '@/shared/lib/index.ts';
import { CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import { adapterName, webgpuName } from '../lib/adapter-name.ts';
import { createReadoutWriter, SPARK } from '../lib/write-readouts.ts';
import styles from './overlay-panel.module.css';
import type { PerfOverlayProps } from './perf-overlay.tsx';

/** Four updates a second (M0 plan 5.7). */
const UPDATE_MS = 250;
/** The memory, a question to a worker, and the longest stall are read once a second. */
const SLOW_UPDATE_MS = 1000;
const MB = 1e6;
const GRAPHICS_TONE = { hardware: 'good', software: 'warn', none: 'bad' } as const;
/** The probe's reasons as ICU selectors, which hold no hyphen. */
const REASONS = {
  'no-api': 'noApi',
  'no-adapter': 'noAdapter',
  'software-adapter': 'software',
  limits: 'limits',
  'device-failed': 'deviceFailed',
} as const;

interface RowProps {
  readonly name: string;
  /** A word on the value, before it. */
  readonly detail?: string | undefined;
  readonly tone?: 'good' | 'warn' | 'bad' | 'quiet' | undefined;
  /** Left out where the value is written through `valueRef`. */
  readonly children?: ReactNode;
  readonly valueRef?: Ref<HTMLSpanElement>;
}

function Row({ name, detail, tone, children, valueRef }: RowProps) {
  return (
    <div className={styles['row']}>
      <span className={styles['name']}>{name}</span>
      <span className={styles['figure']}>
        {detail !== undefined && (
          <span className={styles['detail']} title={detail}>
            {detail}
          </span>
        )}
        <span ref={valueRef} className={styles['value']} data-tone={tone}>
          {children}
        </span>
      </span>
    </div>
  );
}

/** The workers of the terrain service, and how much of their shared memory is in use. */
function TerrainRows({ terrain }: Pick<PerfOverlayProps, 'terrain'>) {
  const { t, i18n } = useTranslation('perf-overlay');
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  const memory = useRef<HTMLSpanElement>(null);
  const tiles = useRef<HTMLSpanElement>(null);
  const view = useRef<HTMLSpanElement>(null);
  const isReady = state.status === 'ready';
  const locale = i18n.language;
  useEffect(() => {
    if (!isReady) return;
    let isAsking = false;
    const update = async (): Promise<void> => {
      if (isAsking) return;
      isAsking = true;
      const [usage, work] = await Promise.all([terrain.usage(), terrain.work()]);
      isAsking = false;
      if (usage === null || work === null) return;
      if (memory.current === null || tiles.current === null || view.current === null) return;
      const sum = (key: 'usedBytes' | 'limitBytes'): string =>
        formatCount(locale, Math.round(usage.reduce((all, entry) => all + entry[key], 0) / MB));
      memory.current.textContent = t('terrainMemoryValue', {
        used: sum('usedBytes'),
        limit: sum('limitBytes'),
      });
      tiles.current.textContent = t('terrainTilesValue', {
        tiles: formatCount(locale, work.tilesLoaded),
        waiting: formatCount(locale, work.waiting),
      });
      const { lastView } = work;
      view.current.textContent =
        lastView === null
          ? t('terrainViewNone')
          : t('terrainViewValue', {
              ms: formatCount(locale, Math.round(lastView.ms)),
              ns: formatMeasure(locale, lastView.nsPerSample, 1),
            });
    };
    void update();
    return everyFrameAt(SLOW_UPDATE_MS, () => void update());
  }, [isReady, terrain, t, locale]);
  return (
    <>
      <Row name={t('terrain')} tone={isReady ? 'good' : 'quiet'}>
        {isReady
          ? t('terrainValue', { workers: state.engine.workers, kernels: state.kernels })
          : t('terrainOff')}
      </Row>
      {isReady && (
        <>
          <Row name={t('terrainMemory')} valueRef={memory} />
          <Row name={t('terrainTiles')} valueRef={tiles} />
          <Row name={t('terrainView')} valueRef={view} />
        </>
      )}
    </>
  );
}

/** What the longest frame of the last while was spent on. */
function StallRow() {
  const { t, i18n } = useTranslation('perf-overlay');
  const [longest, setLongest] = useState<LongFrame | null>(null);
  useEffect(() => {
    const frames = watchLongFrames();
    const stopUpdates = everyFrameAt(SLOW_UPDATE_MS, () => {
      setLongest(frames.longest());
    });
    return () => {
      stopUpdates();
      frames.stop();
    };
  }, []);
  if (longest === null) return <Row name={t('stall')}>{t('noStall')}</Row>;
  const milliseconds = (value: number): string => formatCount(i18n.language, Math.round(value));
  return (
    <Row
      name={t('stall')}
      detail={t('stallDetail', { drawing: milliseconds(longest.drawingMs) })}
      tone="warn"
    >
      {t('stallValue', { ms: milliseconds(longest.ms) })}
    </Row>
  );
}

export function OverlayPanel({ setting, stats, kernels, gpu, terrain }: PerfOverlayProps) {
  const { t, i18n } = useTranslation('perf-overlay');
  const { status } = useSyncExternalStore(kernels.store.subscribe, kernels.store.getState);
  const { result: webgpu } = useSyncExternalStore(gpu.store.subscribe, gpu.store.getState);
  // Asked once while the panel is up: each question makes two WebGL contexts.
  const [graphics] = useState(readGraphicsFacts);
  const [hasGroundFilter] = useState(filtersAlongGround);
  const [packOpenMs, setPackOpenMs] = useState<number | null>(null);
  const percentiles = useRef<HTMLSpanElement>(null);
  const over = useRef<HTMLSpanElement>(null);
  const mapFrames = useRef<HTMLSpanElement>(null);
  const bars = useRef<SVGPathElement>(null);
  const longBars = useRef<SVGPathElement>(null);

  useEffect(() => {
    kernels.ensure();
  }, [kernels]);

  useEffect(() => onPackOpened(setPackOpenMs), []);

  const locale = i18n.language;
  useEffect(() => {
    if (percentiles.current === null || over.current === null) return;
    if (mapFrames.current === null || bars.current === null || longBars.current === null) return;
    const nodes = {
      percentiles: percentiles.current,
      over: over.current,
      mapFrames: mapFrames.current,
      bars: bars.current,
      longBars: longBars.current,
    };
    const milliseconds = (value: number): string => formatMeasure(locale, value, 1);
    const count = (value: number): string => formatCount(locale, value);
    const texts = {
      percentiles: ({ p50, p95, p99 }: Readonly<Record<'p50' | 'p95' | 'p99', number>>) =>
        t('percentilesValue', {
          p50: milliseconds(p50),
          p95: milliseconds(p95),
          p99: milliseconds(p99),
        }),
      over: (long: number, total: number) =>
        t('overValue', { over: count(long), total: count(total) }),
      count,
      noFrames: t('noFrames'),
    };
    const update = createReadoutWriter(nodes, stats, texts);
    update();
    return everyFrameAt(UPDATE_MS, update);
  }, [stats, t, locale]);

  // At the end of the body and marked as React Aria's top layer, so that an open dialog neither
  // makes it inert nor closes by a press on it.
  return createPortal(
    <section
      className={styles['panel']}
      aria-label={t('label')}
      data-react-aria-top-layer
      data-side-panel
    >
      {/* The button is for everyone; what changes four times a second is hidden (M0 plan 8). */}
      <div className={styles['header']}>
        <span className={styles['heading']} aria-hidden="true">
          {t('title')}
        </span>
        <span className={styles['aside']}>
          <span className={styles['shortcut']} aria-hidden="true">
            {t('shortcut')}
          </span>
          <IconButton
            label={t('hide')}
            icon={CLOSE_GLYPH}
            preventFocusOnPress
            onPress={() => {
              setting.set(false);
            }}
          />
        </span>
      </div>
      <div aria-hidden="true">
        <svg className={styles['spark']} viewBox="0 0 160 30" width="100%" height="30">
          <line
            className={styles['budget']}
            x1={0}
            y1={SPARK.height - FRAME_BUDGET_MS}
            x2={SPARK.bars * SPARK.step}
            y2={SPARK.height - FRAME_BUDGET_MS}
            strokeDasharray="2 2"
            strokeWidth={0.6}
          />
          <path ref={bars} className={styles['bar']} />
          <path ref={longBars} className={styles['longBar']} />
        </svg>
        <p className={styles['caption']}>{t('caption')}</p>
        <Row name={t('percentiles')} valueRef={percentiles} />
        <Row name={t('over')} valueRef={over} />
        <StallRow />
        <Row name={t('isolated')} tone={crossOriginIsolated ? 'good' : 'bad'}>
          {t('isolatedValue', { isolated: String(crossOriginIsolated) })}
        </Row>
        <Row
          name={t('graphics')}
          detail={adapterName(graphics.renderer)}
          tone={GRAPHICS_TONE[graphics.class]}
        >
          {t('graphicsValue', { graphicsClass: graphics.class })}
        </Row>
        <Row name={t('groundFilter')} tone={hasGroundFilter ? 'good' : 'quiet'}>
          {t('groundFilterValue', { works: String(hasGroundFilter) })}
        </Row>
        <Row
          name={t('webgpu')}
          detail={
            webgpu === null
              ? undefined
              : webgpu.status === 'available'
                ? webgpuName(webgpu)
                : t('webgpuReason', { reason: REASONS[webgpu.reason] })
          }
          tone={webgpu?.status === 'available' ? 'good' : 'quiet'}
        >
          {t('webgpuValue', {
            state:
              webgpu === null ? 'pending' : webgpu.status === 'available' ? 'available' : 'off',
          })}
        </Row>
        <Row
          name={t('kernels')}
          tone={status === 'pass' ? 'good' : status === 'fail' ? 'bad' : 'quiet'}
        >
          {t('kernelsValue', { selfTest: status })}
        </Row>
        <TerrainRows terrain={terrain} />
        <div className={styles['counters']}>
          <Row name={t('mapFrames')} valueRef={mapFrames} />
          <Row name={t('packOpen')} tone={packOpenMs === null ? 'quiet' : undefined}>
            {packOpenMs === null
              ? t('noPackOpen')
              : t('packOpenValue', { ms: formatMeasure(locale, packOpenMs) })}
          </Row>
        </div>
        <p className={styles['note']}>{t('note')}</p>
      </div>
    </section>,
    document.body,
  );
}
