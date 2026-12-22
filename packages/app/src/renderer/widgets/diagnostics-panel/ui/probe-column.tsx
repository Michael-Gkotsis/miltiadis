import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCount, formatMeasure } from '@/shared/lib/index.ts';
import { ProgressBar, VisuallyHidden } from '@/shared/ui/index.ts';
import { progressOf, SINGLE_SECONDS, SUSTAINED_SECONDS } from '../lib/progress.ts';
import { PROBE_STEPS, type NotRun, type ProbeState, type ProbeStep } from '../model/probe-state.ts';
import styles from './diagnostics-dialog.module.css';
import { CHECK, CLOCK, CROSS } from './glyphs.tsx';

const GIB = 1024 * 1024 * 1024;
const KERNEL_LOOPS = 4;

type Mark = 'done' | 'running' | 'toDo' | 'failed';

/** The time of `performance.now`, renewed twice a second while `isTicking`. */
function useNow(isTicking: boolean): number {
  const [nowMs, setNowMs] = useState(() => performance.now());
  useEffect(() => {
    if (!isTicking) return undefined;
    const timer = setInterval(() => {
      setNowMs(performance.now());
    }, 500);
    return () => {
      clearInterval(timer);
    };
  }, [isTicking]);
  return nowMs;
}

/** The texts of the dialog that depend on what was measured. */
function useProbeTexts() {
  const { t, i18n } = useTranslation('diagnostics-panel');
  const locale = i18n.language;
  const count = (value: number): string => formatCount(locale, value);
  const time = (seconds: number): string =>
    t('values.time', {
      minutes: formatMeasure(locale, Math.floor(seconds / 60)),
      seconds: formatMeasure(locale, seconds % 60).padStart(2, '0'),
    });
  const ofTotal = (done: string, total: string): string => t('values.ofTotal', { done, total });
  const notRun = (reason: NotRun | 'done' | undefined): string => {
    switch (reason) {
      case 'quick-mode':
        return t('values.quickProbe');
      case 'on-battery':
        return t('values.onBattery');
      case 'cancelled':
        return t('values.cancelled');
      case 'done':
      case undefined:
        return '';
    }
  };
  const names: Readonly<Record<ProbeStep, string>> = {
    isolation: t('steps.isolation'),
    buffers: t('steps.buffers'),
    scaling: t('steps.scaling'),
    'ranged-read': t('steps.rangedRead'),
    graphics: t('steps.graphics'),
    loops: t('steps.loops'),
    sustained: t('steps.sustained'),
    single: t('steps.single'),
  };
  const marks: Readonly<Record<Mark, string>> = {
    done: t('steps.stateDone'),
    running: t('steps.stateRunning'),
    toDo: t('steps.stateToDo'),
    failed: t('steps.stateFailed'),
  };

  /** What the row of `step` says of its result; `inStepS` is set for the step that runs. */
  const detail = (step: ProbeStep, state: ProbeState, inStepS: number | null): string => {
    if (state.kind === 'idle') return '';
    const { results } = state;
    switch (step) {
      case 'isolation':
        return results.isolation === undefined
          ? ''
          : t('values.isolation', { isolated: String(results.isolation) });
      case 'buffers':
        return results.buffers === undefined
          ? ''
          : t('values.gib', { value: formatMeasure(locale, results.buffers / GIB, 1) });
      case 'scaling':
        return results.scaling === undefined
          ? ''
          : t('values.knee', { knee: count(results.scaling) });
      case 'ranged-read':
        return results['ranged-read'] === undefined
          ? ''
          : t('values.p95', { ms: formatMeasure(locale, results['ranged-read'], 1) });
      case 'graphics':
        return results.graphics === undefined
          ? ''
          : t('values.graphicsClass', { graphicsClass: results.graphics });
      case 'loops':
        return results.loops === undefined
          ? ''
          : ofTotal(count(results.loops), count(KERNEL_LOOPS));
      case 'sustained':
        if (inStepS !== null) {
          return ofTotal(time(Math.min(inStepS, SUSTAINED_SECONDS)), time(SUSTAINED_SECONDS));
        }
        return results.sustained === 'done'
          ? ofTotal(time(SUSTAINED_SECONDS), time(SUSTAINED_SECONDS))
          : notRun(results.sustained);
      case 'single':
        if (inStepS !== null) {
          return ofTotal(time(Math.min(inStepS, SINGLE_SECONDS)), time(SINGLE_SECONDS));
        }
        return typeof results.single === 'number'
          ? t('values.roundsPerS', { rate: formatMeasure(locale, results.single, 1) })
          : notRun(results.single);
    }
  };

  return { t, names, marks, time, detail };
}

/** Where the step stands in the run that the state holds. */
function markOf(step: ProbeStep, state: ProbeState): Mark {
  if (state.kind === 'idle') return 'toDo';
  // A run that was not made has no tick, however far the probe has come.
  const result = step === 'sustained' || step === 'single' ? state.results[step] : undefined;
  if (typeof result === 'string' && result !== 'done') return 'toDo';
  if (state.kind === 'done') return 'done';
  const at = PROBE_STEPS.indexOf(state.step);
  const index = PROBE_STEPS.indexOf(step);
  if (index < at) return 'done';
  if (index > at) return 'toDo';
  return state.kind === 'failed' ? 'failed' : 'running';
}

const GLYPHS: Readonly<Record<Mark, typeof CHECK | null>> = {
  done: CHECK,
  running: CLOCK,
  toDo: null,
  failed: CROSS,
};

interface ProbeColumnProps {
  readonly probe: ProbeState;
  /** Why no probe can start now, or `null`. */
  readonly needs: string | null;
}

export function ProbeColumn({ probe, needs }: ProbeColumnProps) {
  const { t, names, marks, time, detail } = useProbeTexts();
  const nowMs = useNow(probe.kind === 'running');
  const heading =
    probe.kind === 'idle'
      ? t('probe.heading')
      : probe.mode === 'full'
        ? t('probe.headingFull')
        : t('probe.headingQuick');
  const onBattery = probe.kind === 'idle' ? null : probe.onBattery;
  const inStepS =
    probe.kind === 'running' ? Math.floor(Math.max(0, nowMs - probe.stepStartedMs) / 1000) : null;

  let bar = null;
  let announce = probe.kind === 'idle' && probe.wasCancelled ? t('probe.cancelled') : '';
  if (probe.kind === 'running') {
    const { percent, remainingS } = progressOf(
      probe.mode,
      probe.onBattery,
      probe.step,
      inStepS ?? 0,
    );
    const left =
      probe.mode === 'full' && probe.onBattery === false
        ? t('probe.timeLeftPlugged', { time: time(remainingS) })
        : t('probe.timeLeft', { time: time(remainingS) });
    bar = (
      <ProgressBar
        label={t('probe.heading')}
        value={percent}
        valueText={probe.isStopping ? t('probe.finishing') : left}
      />
    );
    announce = t('probe.announceRunning', { step: names[probe.step] });
  } else if (probe.kind === 'done') {
    bar = <ProgressBar label={t('probe.heading')} value={100} valueText={t('probe.finished')} />;
    announce = t('probe.announceDone');
  } else if (probe.kind === 'failed') {
    announce = t('probe.failedAt', { step: names[probe.step] });
  }

  return (
    <div className={styles['column']}>
      <div className={styles['probeHead']}>
        <h3 className={styles['heading']}>{heading}</h3>
        {onBattery !== null && (
          <span className={`${styles['chip'] ?? ''} ${onBattery ? (styles['battery'] ?? '') : ''}`}>
            {onBattery ? t('probe.onBattery') : t('probe.onMains')}
          </span>
        )}
      </div>
      {bar}
      {probe.kind === 'idle' && <p className={styles['note']}>{t('probe.intro')}</p>}
      {probe.kind === 'idle' && probe.wasCancelled && (
        <p className={styles['note']}>{t('probe.cancelled')}</p>
      )}
      {probe.kind === 'failed' && <p className={styles['failure']}>{announce}</p>}
      {needs !== null && probe.kind !== 'running' && <p className={styles['note']}>{needs}</p>}
      <ul className={styles['steps']}>
        {PROBE_STEPS.map((step) => {
          const mark = markOf(step, probe);
          return (
            <li key={step} className={`${styles['step'] ?? ''} ${styles[mark] ?? ''}`}>
              <span className={styles['mark']}>{GLYPHS[mark]}</span>
              <span className={styles['name']}>
                {names[step]}
                <VisuallyHidden>{marks[mark]}</VisuallyHidden>
              </span>
              <span className={styles['detail']}>
                {detail(step, probe, mark === 'running' ? inStepS : null)}
              </span>
            </li>
          );
        })}
      </ul>
      <VisuallyHidden>
        <span role="status">{announce}</span>
      </VisuallyHidden>
    </div>
  );
}
