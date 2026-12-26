import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BUILD_STEPS,
  type AreaAnswer,
  type BuildFailureCode,
  type BuildStep,
  type Compared,
} from '@/shared/api/index.ts';
import { Callout, ProgressBar } from '@/shared/ui/index.ts';
import {
  costOf,
  isUnfinished,
  type NewPackState,
  type PackBuild,
  type RunningBuild as Running,
} from '../model/new-pack.ts';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

function useStepNames(): Readonly<Record<BuildStep, string>> {
  const { t } = useTranslation('new-pack');
  return {
    files: t('build.step.files'),
    heights: t('build.step.heights'),
    grid: t('build.step.grid'),
    contours: t('build.step.contours'),
    features: t('build.step.features'),
    map: t('build.step.map'),
    check: t('build.step.check'),
  };
}

/** How one step stands; `tookMs` is `null` until it is over, and for one that there was no work for. */
function standOf(
  step: BuildStep,
  { steps }: Running,
): { readonly state: 'done' | 'now' | 'waiting'; readonly tookMs: number | null } {
  const index = steps.findIndex((begun) => begun.step === step);
  const begun = steps[index];
  if (begun === undefined) {
    const last = steps.at(-1);
    const isPast = last !== undefined && BUILD_STEPS.indexOf(step) < BUILD_STEPS.indexOf(last.step);
    return { state: isPast ? 'done' : 'waiting', tookMs: null };
  }
  const next = steps[index + 1];
  if (next === undefined) return { state: 'now', tookMs: null };
  return { state: 'done', tookMs: next.sinceMs - begun.sinceMs };
}

/** The clock of the model, read once a second. */
function useClock(now: () => number): number {
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => {
      setTime(now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [now]);
  return time;
}

interface RunningBuildProps {
  readonly build: Running;
  readonly name: string;
  /** How long the whole build was estimated to take. */
  readonly seconds: number;
  readonly now: () => number;
  /** The steps that this build has. */
  readonly steps?: readonly BuildStep[];
}

/** A build that runs: how far it is and how long each step took. */
export function RunningBuild({
  build,
  name,
  seconds,
  now,
  steps = BUILD_STEPS,
}: RunningBuildProps) {
  const { t } = useTranslation('new-pack');
  const names = useStepNames();
  const time = useClock(now);
  const passed = Math.max(0, (time - build.startedMs) / 1000);
  const { pack } = build;
  // Packs of a large area that were finished before are not built again.
  const whole = pack === null ? seconds : (seconds * (pack.of - pack.first + 1)) / pack.of;
  const left = whole - passed;
  // The estimate is one of time only, so the bar waits near its end for the pack itself.
  const share = Math.min(97, (100 * passed) / Math.max(1, whole));
  const minutes = Math.round(left / 60);
  const text = left > 0 ? t('build.secondsLeft') : t('build.longer');
  const duration = (ms: number): string => {
    const took = Math.max(1, Math.round(ms / 1000));
    return took < 60
      ? t('build.seconds', { value: took })
      : t('build.minutes', { minutes: Math.floor(took / 60), seconds: took % 60 });
  };
  return (
    <>
      <h3 className={styles['title']}>{t('build.title', { name })}</h3>
      <ProgressBar
        label={t('build.title', { name })}
        value={share}
        valueText={left >= 60 ? t('build.minutesLeft', { count: minutes }) : text}
      />
      {pack !== null && (
        <p role="status" className={styles['text']}>
          {t('build.pack', { at: pack.at, of: pack.of })}
        </p>
      )}
      <p className={styles['muted']}>
        {t('build.goesOn')}
        {pack !== null && ` ${t('area.packs.later')}`}
      </p>
      <ol className={styles['steps']} aria-label={t('build.list')}>
        {steps.map((step) => {
          const { state, tookMs } = standOf(step, build);
          return (
            <li key={step} className={styles['step']} data-state={state}>
              <span className={styles['mark']} aria-hidden="true" />
              <span>{names[step]}</span>
              <span className={styles['muted']}>
                {tookMs !== null && duration(tookMs)}
                {state === 'now' && t('build.running')}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Why a pack was not built, in one sentence; without `state` no figures are given. */
function useFailures(state: NewPackState | null): (code: BuildFailureCode) => string {
  const { t } = useTranslation('new-pack');
  const { bytes } = useWords();
  return (code) => {
    switch (code) {
      case 'no-space': {
        const cost = state && costOf(state);
        const estimate = state?.estimate ?? null;
        if (estimate === null || cost === null) return t('failed.noSpaceShort');
        return t('failed.noSpace', {
          need: bytes(cost.workBytes),
          free: bytes(estimate.freeBytes),
        });
      }
      case 'no-heights':
        return t('failed.noHeights');
      case 'too-large':
        return t('failed.tooLarge');
      case 'tools-missing':
        return t('failed.toolsMissing');
      case 'busy':
        return t('failed.busy');
      // Only better heights over a finished pack can be refused for where they count from.
      case 'datums-apart':
      case 'failed':
        return t('failed.failed');
    }
  };
}

/** A finished pack: how close it is to the files that it was made of. */
export function BuiltPack({
  name,
  compared,
}: {
  readonly name: string;
  readonly compared: Compared;
}) {
  const { t } = useTranslation('new-pack');
  const { difference } = useWords();
  const { hasEveryPixel, heights, surface, originals, leftOut } = compared;
  // A pack holds heights in whole centimetres, so half of one is the rounding alone.
  const isSame = heights !== null && heights.largestMm <= 5;
  const within = ({ p95Mm, largestMm }: NonNullable<Compared['heights']>): string =>
    t('built.within', { usual: difference(p95Mm), most: difference(largestMm) });
  const rows: readonly (readonly [string, string])[] = [
    ...(hasEveryPixel === null
      ? []
      : [
          [
            t('built.pictures'),
            hasEveryPixel ? t('built.everyPixel') : t('built.compressed'),
          ] as const,
        ]),
    ...(heights === null
      ? []
      : [[t('built.heights'), isSame ? t('built.same') : within(heights)] as const]),
    ...(surface === null ? [] : [[t('built.surface'), within(surface)] as const]),
    [
      t('built.originals'),
      originals === 0
        ? t('built.notKept')
        : leftOut.length > 0
          ? t('built.keptExcept', { names: leftOut.join(', ') })
          : t('built.kept'),
    ],
  ];
  return (
    <div role="status" className={styles['column']}>
      <h3 className={styles['title']}>{t('built.title', { name })}</h3>
      <p className={styles['text']}>{t('built.text')}</p>
      <dl className={styles['compared']}>
        {rows.map(([term, value]) => (
          <div key={term} className={styles['comparison']}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {heights !== null && !isSame && <p className={styles['muted']}>{t('built.why')}</p>}
      {surface !== null && <p className={styles['muted']}>{t('built.whySurface')}</p>}
      {leftOut.length > 0 && <p className={styles['muted']}>{t('built.whyExcept')}</p>}
    </div>
  );
}

/** A large area whose build is over: how many of its packs are ready, and why the others are not. */
export function BuiltArea({ name, area }: { readonly name: string; readonly area: AreaAnswer }) {
  const { t } = useTranslation('new-pack');
  const why = useFailures(null);
  const { parts, items, failed } = area;
  const isWhole = !isUnfinished(area);
  const details = failed.filter((pack) => pack.details !== '');
  return (
    <div role="status" className={styles['column']}>
      <h3 className={styles['title']}>
        {isWhole
          ? t('built.title', { name })
          : t('builtArea.part', { name, built: items.length, count: parts })}
      </h3>
      <p className={styles['text']}>{t('builtArea.text', { count: items.length })}</p>
      {failed.length > 0 && (
        <Callout tone={isWhole ? 'info' : 'danger'}>
          <ul className={styles['files']}>
            {failed.map(({ part, code }) => (
              <li key={part}>{t('builtArea.failed', { part, why: why(code) })}</li>
            ))}
          </ul>
        </Callout>
      )}
      {isWhole && !area.hasOverview && (
        <p className={styles['muted']}>{t('builtArea.noOverview')}</p>
      )}
      {!isWhole && <p className={styles['text']}>{t('builtArea.goOn')}</p>}
      {details.length > 0 && (
        <details className={styles['details']}>
          <summary>{t('failed.details')}</summary>
          <pre tabIndex={0}>
            {details.map((pack) => `${String(pack.part)}: ${pack.details}`).join('\n')}
          </pre>
        </details>
      )}
    </div>
  );
}

/** A build that ended without a pack: why, and what is left of it. */
export function FailedBuild({
  build,
  state,
}: {
  readonly build: Extract<PackBuild, { kind: 'failed' }>;
  readonly state: NewPackState;
}) {
  const { t } = useTranslation('new-pack');
  const why = useFailures(state)(build.code);
  return (
    <>
      <h3 className={styles['title']}>{t('failed.title')}</h3>
      <Callout tone="danger" role="alert">
        {why}
      </Callout>
      <p className={styles['text']}>
        {build.code === 'no-space' && `${t('failed.space')} `}
        {t('failed.kept')}
      </p>
      {build.details !== '' && (
        <details className={styles['details']}>
          <summary>{t('failed.details')}</summary>
          <pre tabIndex={0}>{build.details}</pre>
        </details>
      )}
    </>
  );
}
