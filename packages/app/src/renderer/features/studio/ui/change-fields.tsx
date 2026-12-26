import { savedPlace, type SavedStep, type SavedVideo } from '@miltiadis/domain';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  NumberField,
  Popover,
  RadioGroup,
  Select,
  Slider,
  Switch,
  TextField,
} from '@/shared/ui/index.ts';
import { fieldsOf } from '../lib/step-choices.ts';
import type { Paint, Studio } from '../model/studio.ts';
import type { SceneThing } from '../lib/new-steps.ts';
import styles from './step-card.module.css';

type Change = NonNullable<SavedStep['change']>;
type Line = NonNullable<Change['line']>;
type Fill = NonNullable<Change['fill']>;

interface ChangeFieldsProps {
  readonly studio: Studio;
  readonly video: SavedVideo;
  readonly step: SavedStep;
  readonly change: Change;
  readonly sort: SceneThing['sort'];
}

const KEEP = 'keep';
const LINES = [
  'solid',
  'dashed',
  'dotted',
  'dash-dot',
  'dash-dot-dot',
  'double',
  'ticks',
  'arrows',
] as const;
const FILLS = ['none', 'even', 'stripes', 'crossed', 'dots'] as const;
const PAINTS = [
  'blue',
  'red',
  'green',
  'orange',
  'violet',
  'yellow',
  'brown',
  'black',
  'white',
] as const;
/** Where a value begins that was left as it is. */
const FIRST = {
  widthPx: 6,
  strengthPct: 50,
  sizePx: 24,
  radiusMm: 1_000_000,
  targetMm: 2000,
} as const;
/** UNITS: metres. */
const MOST_RADIUS_M = 1_000_000;
const MOST_TARGET_M = 1000;

/** A value that a step can also leave alone. */
function Optional(props: {
  readonly label: string;
  readonly isGiven: boolean;
  readonly onChange: (isGiven: boolean) => void;
  readonly children: ReactNode;
}) {
  return (
    <>
      <Switch label={props.label} isSelected={props.isGiven} onChange={props.onChange} />
      {props.isGiven && props.children}
    </>
  );
}

/** What a step that changes a thing gives it. */
export function ChangeFields({ studio, video, step, change, sort }: ChangeFieldsProps) {
  const { t } = useTranslation('studio');
  const set = (next: Partial<Change>): void => {
    const gesture = `studio-change-${String(step.id)}-${Object.keys(next).join('-')}`;
    studio.videos.changeStep(video.id, step.id, { change: { ...change, ...next } }, gesture);
  };
  const lines: Readonly<Record<Line, string>> = {
    solid: t('lines.solid'),
    dashed: t('lines.dashed'),
    dotted: t('lines.dotted'),
    'dash-dot': t('lines.dashDot'),
    'dash-dot-dot': t('lines.dashDotDot'),
    double: t('lines.double'),
    ticks: t('lines.ticks'),
    arrows: t('lines.arrows'),
  };
  const fills: Readonly<Record<Fill, string>> = {
    none: t('fills.none'),
    even: t('fills.even'),
    stripes: t('fills.stripes'),
    crossed: t('fills.crossed'),
    dots: t('fills.dots'),
  };
  const paints: Readonly<Record<Paint, string>> = {
    blue: t('paints.blue'),
    red: t('paints.red'),
    green: t('paints.green'),
    yellow: t('paints.yellow'),
    orange: t('paints.orange'),
    violet: t('paints.violet'),
    brown: t('paints.brown'),
    black: t('paints.black'),
    white: t('paints.white'),
  };
  const keep = { value: KEEP, label: t('change.keep') } as const;
  const swatchOf = (paint: Paint | null): ReactNode => (
    <span
      className={styles['swatch']}
      style={paint === null ? {} : { background: studio.paints[paint] }}
      aria-hidden="true"
    />
  );
  const isKept = step.thing.of === 'kept';
  const strengthLabel = isKept ? t('change.keptStrength') : t('change.strength');
  const placeLabel = isKept ? t('change.target') : t('change.place');
  const editors: Readonly<Record<keyof Change, () => ReactNode>> = {
    paint: () => (
      <Popover
        label={t('change.paint')}
        trigger={
          <Button icon={swatchOf(change.paint)}>
            {t('change.paintIs', {
              name: change.paint === null ? keep.label : paints[change.paint],
            })}
          </Button>
        }
      >
        <RadioGroup
          label={t('change.paint')}
          value={change.paint ?? KEEP}
          onChange={(next) => {
            set({ paint: next === KEEP ? null : next });
          }}
          options={[
            keep,
            ...PAINTS.map((value) => ({ value, label: paints[value], picture: swatchOf(value) })),
          ]}
        />
      </Popover>
    ),
    line: () => (
      <Select
        label={t('change.line')}
        value={change.line ?? KEEP}
        onChange={(next) => {
          set({ line: next === KEEP ? null : next });
        }}
        options={[keep, ...LINES.map((value) => ({ value, label: lines[value] }))]}
      />
    ),
    fill: () => (
      <Select
        label={t('change.fill')}
        value={change.fill ?? KEEP}
        onChange={(next) => {
          set({ fill: next === KEEP ? null : next });
        }}
        options={[keep, ...FILLS.map((value) => ({ value, label: fills[value] }))]}
      />
    ),
    widthPx: () => (
      <Optional
        label={t('change.width')}
        isGiven={change.widthPx !== null}
        onChange={(isGiven) => {
          set({ widthPx: isGiven ? FIRST.widthPx : null });
        }}
      >
        <Slider
          label={t('change.width')}
          value={change.widthPx ?? FIRST.widthPx}
          min={1}
          max={20}
          valueText={t('change.pixels', { value: String(change.widthPx ?? FIRST.widthPx) })}
          onChange={(widthPx) => {
            set({ widthPx });
          }}
        />
      </Optional>
    ),
    strengthPct: () => (
      <Optional
        label={strengthLabel}
        isGiven={change.strengthPct !== null}
        onChange={(isGiven) => {
          set({ strengthPct: isGiven ? FIRST.strengthPct : null });
        }}
      >
        <Slider
          label={strengthLabel}
          value={change.strengthPct ?? FIRST.strengthPct}
          min={0}
          max={100}
          valueText={t('step.percent', { value: String(change.strengthPct ?? FIRST.strengthPct) })}
          onChange={(strengthPct) => {
            set({ strengthPct });
          }}
        />
      </Optional>
    ),
    sizePx: () => (
      <Optional
        label={t('change.size')}
        isGiven={change.sizePx !== null}
        onChange={(isGiven) => {
          set({ sizePx: isGiven ? FIRST.sizePx : null });
        }}
      >
        <Slider
          label={t('change.size')}
          value={change.sizePx ?? FIRST.sizePx}
          min={8}
          max={96}
          valueText={t('change.pixels', { value: String(change.sizePx ?? FIRST.sizePx) })}
          onChange={(sizePx) => {
            set({ sizePx });
          }}
        />
      </Optional>
    ),
    text: () => (
      <Optional
        label={t('change.text')}
        isGiven={change.text !== null}
        onChange={(isGiven) => {
          set({ text: isGiven ? '' : null });
        }}
      >
        <TextField
          label={t('change.text')}
          value={change.text ?? ''}
          onChange={(text) => {
            set({ text });
          }}
        />
      </Optional>
    ),
    radiusMm: () => (
      <Optional
        label={t('change.radius')}
        isGiven={change.radiusMm !== null}
        onChange={(isGiven) => {
          set({ radiusMm: isGiven ? FIRST.radiusMm : null });
        }}
      >
        <NumberField
          label={t('change.radius')}
          value={(change.radiusMm ?? FIRST.radiusMm) / 1000}
          min={1}
          max={MOST_RADIUS_M}
          error={t('step.error', { least: '1', most: String(MOST_RADIUS_M) })}
          onChange={(metres) => {
            set({ radiusMm: Math.round(metres * 1000) });
          }}
        />
      </Optional>
    ),
    targetMm: () => (
      <Optional
        label={t('change.targetHeight')}
        isGiven={change.targetMm != null}
        onChange={(isGiven) => {
          set({ targetMm: isGiven ? FIRST.targetMm : null });
        }}
      >
        <NumberField
          label={t('change.targetHeight')}
          value={(change.targetMm ?? FIRST.targetMm) / 1000}
          min={0}
          max={MOST_TARGET_M}
          error={t('step.error', { least: '0', most: String(MOST_TARGET_M) })}
          onChange={(metres) => {
            set({ targetMm: Math.round(metres * 1000) });
          }}
        />
      </Optional>
    ),
    place: () => (
      <Optional
        label={placeLabel}
        isGiven={change.place !== null}
        onChange={(isGiven) => {
          set({ place: isGiven ? placeInView() : null });
        }}
      >
        <Button
          onPress={() => {
            set({ place: placeInView() });
          }}
        >
          {t('change.placeHere')}
        </Button>
      </Optional>
    ),
  };
  const placeInView = (): Change['place'] => {
    const map = studio.mapNow();
    return map === null ? null : [...savedPlace(map.camera.pose().center)];
  };
  return fieldsOf(step.thing, sort).map((field) => <div key={field}>{editors[field]()}</div>);
}
