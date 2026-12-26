import { WHOLE_SHARE, type SavedStep, type SavedVideo } from '@miltiadis/domain';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  NumberField,
  RadioGroup,
  Select,
  Slider,
  Switch,
  TextField,
} from '@/shared/ui/index.ts';
import { keyOf } from '@/entities/moment/index.ts';
import { canChange, partsOf, waysOf } from '../lib/step-choices.ts';
import { rowKeyOf, rowsOf } from '../lib/rows.ts';
import type { Studio } from '../model/studio.ts';
import type { NewStep } from '../lib/new-steps.ts';
import { ChangeFields } from './change-fields.tsx';
import { thingGlyph } from './glyphs.tsx';
import styles from './step-card.module.css';
import { secondsOf, useNames } from './use-names.ts';
import { useThings, useVideo } from './use-studio.ts';

interface StepCardProps {
  readonly studio: Studio;
}

interface StepProps {
  readonly studio: Studio;
  readonly video: SavedVideo;
  readonly step: SavedStep;
}

/** UNITS: seconds. */
const MOST_S = 3600;
const ONCE = 'once';
const FADE_MS = 500;
const FLAT = 'flat';
/** How many times its height the ground can be raised. */
const HEIGHTS = ['1', '2', '3'];
/** UNITS: degrees from straight down, as far as the map itself tilts. */
const MOST_TILT_FLAT = 60;
const MOST_TILT_RAISED = 80;

const percentOf = (share: number): number => Math.round((share * 100) / WHOLE_SHARE);
const shareOf = (percent: number): number => Math.round((percent * WHOLE_SHARE) / 100);

/** Changes of the same field, one after the other, are one step of the undo. */
const gestureOf = (id: number, change: object): string =>
  `studio-${Object.keys(change).join('-')}-${String(id)}`;

/** When a step begins, how long it takes and at what pace. */
function TimeFields({ studio, video, step }: StepProps) {
  const { t } = useTranslation('studio');
  const set = (change: Partial<NewStep>): void => {
    studio.videos.changeStep(video.id, step.id, change);
  };
  const errorText = t('step.error', { least: '0', most: String(MOST_S) });
  return (
    <>
      <div className={styles['pair']}>
        <NumberField
          label={t('step.begins')}
          value={step.startMs / 1000}
          min={0}
          max={MOST_S}
          error={errorText}
          onChange={(seconds) => {
            set({ startMs: Math.round(seconds * 1000) });
          }}
        />
        <NumberField
          label={t('step.takes')}
          value={step.lengthMs / 1000}
          min={0}
          max={MOST_S}
          error={errorText}
          onChange={(seconds) => {
            set({ lengthMs: Math.round(seconds * 1000) });
          }}
        />
      </div>
      <Select
        label={t('step.pace')}
        value={step.pace}
        onChange={(pace) => {
          set({ pace });
        }}
        options={[
          { value: 'eased', label: t('step.eased') },
          { value: 'even', label: t('step.even') },
        ]}
      />
    </>
  );
}

/** Which part of a line comes, in which direction, and what goes with it. */
function LineFields({ studio, video, step }: StepProps) {
  const { t } = useTranslation('studio');
  const [from, to] = [percentOf(step.fromShare), percentOf(step.toShare)];
  const set = (change: Partial<NewStep>): void => {
    studio.videos.changeStep(video.id, step.id, change, gestureOf(step.id, change));
  };
  return (
    <>
      <Slider
        label={t('step.from')}
        value={from}
        min={0}
        max={100}
        valueText={t('step.percent', { value: String(from) })}
        onChange={(next) => {
          set({ fromShare: Math.min(shareOf(next), step.toShare) });
        }}
      />
      <Slider
        label={t('step.to')}
        value={to}
        min={0}
        max={100}
        valueText={t('step.percent', { value: String(to) })}
        onChange={(next) => {
          set({ toShare: Math.max(shareOf(next), step.fromShare) });
        }}
      />
      <Select
        label={t('step.direction')}
        value={step.isBackwards ? 'back' : 'drawn'}
        onChange={(next) => {
          set({ isBackwards: next === 'back' });
        }}
        options={[
          { value: 'drawn', label: t('step.drawn') },
          { value: 'back', label: t('step.backwards') },
        ]}
      />
    </>
  );
}

function LineSwitches({ studio, video, step }: StepProps) {
  const { t } = useTranslation('studio');
  const set = (change: Partial<NewStep>): void => {
    studio.videos.changeStep(video.id, step.id, change);
  };
  return (
    <>
      {step.thing.of === 'drawing' && (
        <Switch
          label={t('step.follow')}
          isSelected={studio.isFollowed(step)}
          onChange={studio.follow}
        />
      )}
      <Switch
        label={t('step.rest')}
        isSelected={step.hasRest}
        onChange={(hasRest) => {
          set({ hasRest });
        }}
      />
      <Switch
        label={t('step.tip')}
        isSelected={step.hasLength}
        onChange={(hasLength) => {
          set({ hasLength });
        }}
      />
    </>
  );
}

/** The words of a video themselves: what they say, where they stand and how large. */
function WordsFields({ studio, video, step }: StepProps) {
  const { t } = useTranslation('studio');
  const { thing } = step;
  const words = thing.of === 'words' ? video.words.find(({ id }) => id === thing.id) : undefined;
  if (words === undefined) return null;
  const set = (change: Partial<typeof words>): void => {
    studio.videos.change(
      video.id,
      { words: video.words.map((each) => (each === words ? { ...each, ...change } : each)) },
      gestureOf(words.id, change),
    );
  };
  const slider = (label: string, field: 'xMilli' | 'yMilli' | 'sizeMilli', max: number) => (
    <Slider
      label={label}
      value={Math.round(words[field] / 10)}
      min={field === 'sizeMilli' ? 1 : 0}
      max={max}
      valueText={t('step.percent', { value: String(Math.round(words[field] / 10)) })}
      onChange={(percent) => {
        set({ [field]: percent * 10 });
      }}
    />
  );
  return (
    <>
      <TextField
        label={t('step.wordsText')}
        value={words.text}
        onChange={(text) => {
          set({ text });
        }}
      />
      {slider(t('change.across'), 'xMilli', 100)}
      {slider(t('change.down'), 'yMilli', 100)}
      {slider(t('change.size'), 'sizeMilli', 30)}
    </>
  );
}

function ViewFields({ studio, step }: StepProps) {
  const { t } = useTranslation('studio');
  const { view } = step;
  const tilt = Math.round((view?.pitchMilliDeg ?? 0) / 1000);
  const times = String((view?.heightScaleMilli ?? 1000) / 1000);
  // A pack without heights stays flat, and a map can stand at heights between the usual ones.
  const canRaise = view?.is3d === true || studio.mapNow()?.relief.canRaise() === true;
  const raised = canRaise ? [...new Set([...HEIGHTS, times])].sort() : [];
  return (
    <>
      {step.follows === null && <p className={styles['note']}>{t('step.viewHelp')}</p>}
      <Button icon={thingGlyph('view')} onPress={studio.replaceView}>
        {t('step.here')}
      </Button>
      {view !== null && (
        <>
          <Select
            label={t('step.ground')}
            value={view.is3d ? times : FLAT}
            onChange={(next) => {
              studio.raiseTo(next === FLAT ? null : Number(next));
            }}
            options={[
              { value: FLAT, label: t('step.flat') },
              ...raised.map((each) => ({ value: each, label: t('step.raised', { times: each }) })),
            ]}
          />
          <Slider
            label={t('step.tilt')}
            value={tilt}
            min={0}
            max={view.is3d ? MOST_TILT_RAISED : MOST_TILT_FLAT}
            valueText={t('step.degrees', { value: String(tilt) })}
            onChange={studio.tiltTo}
          />
        </>
      )}
    </>
  );
}

/** Whether the thing appears, changes or leaves. Another choice is another step of it. */
function KindChoice({ studio, step }: Pick<StepProps, 'studio' | 'step'>) {
  const { t } = useTranslation('studio');
  return (
    <RadioGroup
      label={t('kinds.label')}
      isBar
      value={step.kind}
      onChange={studio.turnTo}
      options={[
        { value: 'appears', label: t('kinds.appears') },
        { value: 'changes', label: t('kinds.changes'), isDisabled: !canChange(step) },
        { value: 'leaves', label: t('kinds.leaves') },
      ]}
    />
  );
}

/** What a step of a drawing or of words does. */
function ThingFields(props: StepProps) {
  const { studio, video, step } = props;
  const { t } = useTranslation('studio');
  const things = useThings(studio);
  const { wayName, partName } = useNames(studio);
  const key = rowKeyOf(step.thing);
  const thing = things.find(({ of, id }) => `${of}/${String(id)}` === key);
  const sort = thing?.sort ?? 'place';
  const parts = thing === undefined ? [] : partsOf(thing);
  const ways = waysOf(step.thing, sort);
  const { kind, change } = step;
  const set = (next: Partial<NewStep>): void => {
    studio.videos.changeStep(video.id, step.id, next);
  };
  return (
    <>
      {step.thing.of === 'words' && kind !== 'changes' && <WordsFields {...props} />}
      {parts.length > 1 && (
        <Select
          label={t('parts.label')}
          value={keyOf(step.thing)}
          onChange={(next) => {
            const part = parts.find((each) => keyOf(each) === next);
            if (part === undefined) return;
            const [first = 'fade'] = waysOf(part, sort);
            const way = waysOf(part, sort).includes(step.way) ? step.way : first;
            set({ thing: part, way: kind === 'changes' ? 'fade' : way });
          }}
          options={parts.map((part) => ({
            value: keyOf(part),
            label: partName({ thing: part }) || t('parts.all'),
          }))}
        />
      )}
      {kind !== 'changes' && (
        <Select
          label={t('ways.label')}
          value={step.lengthMs === 0 ? ONCE : step.way}
          onChange={(next) => {
            if (next === ONCE) set({ lengthMs: 0 });
            else set({ way: next, lengthMs: step.lengthMs === 0 ? FADE_MS : step.lengthMs });
          }}
          options={[
            ...ways.map((way) => ({ value: way, label: wayName(kind, way) })),
            { value: ONCE, label: t('ways.once') },
          ]}
        />
      )}
      {kind !== 'changes' && step.way === 'along' && <LineFields {...props} />}
      {change !== null && (
        <>
          <p className={styles['note']}>{t('step.strengthHelp')}</p>
          <ChangeFields studio={studio} video={video} step={step} change={change} sort={sort} />
        </>
      )}
      <TimeFields {...props} />
      {kind === 'appears' && step.way === 'along' && sort === 'line' && <LineSwitches {...props} />}
      {change !== null && <Button onPress={studio.changeHere}>{t('step.again')}</Button>}
    </>
  );
}

/** The steps of the chosen thing, where it has several. */
function StepChoice({ studio, video, step }: StepProps) {
  const { t } = useTranslation('studio');
  const { partName, stepWord } = useNames(studio);
  const row = rowsOf(video.steps).find(({ key }) => key === rowKeyOf(step.thing));
  const steps = row?.lanes.flat().sort((a, b) => a.startMs - b.startMs) ?? [];
  if (steps.length < 2) return null;
  return (
    <Select
      label={t('step.label')}
      value={String(step.id)}
      onChange={(id) => {
        studio.pick(Number(id));
      }}
      options={steps.map((each) => ({
        value: String(each.id),
        label: t('step.one', {
          at: secondsOf(each.startMs),
          what: [partName(each), stepWord(each, video.view.zoomMilli)].filter(Boolean).join(': '),
        }),
      }))}
    />
  );
}

/** What the chosen step does, and when. */
export function StepCard({ studio }: StepCardProps) {
  const { t } = useTranslation('studio');
  const { video, step } = useVideo(studio);
  const { thingName } = useNames(studio);
  return (
    <section className={styles['card']} aria-label={t('step.label')}>
      {video === null || step === null ? (
        <p className={styles['note']}>{t('step.none')}</p>
      ) : (
        <div className={styles['fields']}>
          <h2 className={styles['heading']}>{thingName(step, video)}</h2>
          <StepChoice studio={studio} video={video} step={step} />
          {step.thing.of !== 'view' && <KindChoice studio={studio} step={step} />}
          {/* Another step has fields of its own: what was typed for one does not stay for the next. The
              choices above stay, or the keyboard would lose its place in them. */}
          <Fragment key={step.id}>
            {step.thing.of === 'view' ? (
              <>
                <ViewFields studio={studio} video={video} step={step} />
                <TimeFields studio={studio} video={video} step={step} />
              </>
            ) : (
              <ThingFields studio={studio} video={video} step={step} />
            )}
          </Fragment>
          <Button
            variant="danger"
            onPress={() => {
              studio.pick(null);
              studio.videos.removeStep(video.id, step.id);
            }}
          >
            {t('step.remove')}
          </Button>
        </div>
      )}
    </section>
  );
}
