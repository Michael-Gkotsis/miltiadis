import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Popover, RadioGroup, Slider, Switch } from '@/shared/ui/index.ts';
import {
  ENDS,
  FILLS,
  LEAST_STRENGTH_PCT,
  LEAST_WIDTH_PX,
  LINE_LOOKS,
  MOST_STRENGTH_PCT,
  MOST_WIDTH_PX,
  type Look,
} from '../model/look.ts';
import type { Paint } from '../model/measurement.ts';
import editorStyles from './measure-editor.module.css';
import { FillPicture, LinePicture } from './look-picture.tsx';
import styles from './look.module.css';
import { useLookNames } from './use-look-names.ts';

interface PartChoiceProps<T extends string> {
  /** What is chosen, such as "Line". */
  readonly part: string;
  /** Whose look it is, for the names of several of these on one screen. */
  readonly of: string;
  readonly value: T;
  readonly choices: readonly T[];
  readonly names: Readonly<Record<T, string>>;
  readonly picture: (value: T) => ReactNode;
  readonly onChange: (value: T) => void;
}

/** One part of a look: a button that shows it, and all it can be behind the button. */
function PartChoice<T extends string>(props: PartChoiceProps<T>) {
  const { part, of, value, choices, names, picture, onChange } = props;
  const { t } = useTranslation('drawing');
  const text = t('look.button', { part, name: names[value] });
  const label = t('look.of', { part, of });
  return (
    <Popover
      label={label}
      trigger={
        <Button label={`${text}, ${of}`} icon={<span aria-hidden="true">{picture(value)}</span>}>
          {text}
        </Button>
      }
    >
      <RadioGroup
        label={label}
        value={value}
        onChange={onChange}
        options={choices.map((each) => ({
          value: each,
          label: names[each],
          picture: picture(each),
        }))}
      />
    </Popover>
  );
}

interface LookEditorProps {
  readonly of: string;
  /** Has it ends, as a line has, or a fill, as an area has. */
  readonly hasEnds: boolean;
  readonly hasFill: boolean;
  readonly value: Look;
  readonly paint: Paint | null;
  readonly onChange: (look: Look) => void;
}

/** How a drawing looks but for its colour: its line, its ends, its width and its fill. */
export function LookEditor({ of, hasEnds, hasFill, value, paint, onChange }: LookEditorProps) {
  const { t } = useTranslation('drawing');
  const { line, start, end, widthPx, fill, strengthPct, hasPoints } = value;
  const change = (to: Partial<Look>): void => {
    onChange({ ...value, ...to });
  };
  const { lines, ends, fills } = useLookNames();
  const plain = { line: 'solid', start: 'none', end: 'none', widthPx: 2 } as const;
  return (
    <fieldset className={editorStyles['ring']}>
      <legend className={editorStyles['legend']}>{t('look.label')}</legend>
      <span className={styles['looks']}>
        <PartChoice
          part={t('look.line')}
          of={of}
          value={line}
          choices={LINE_LOOKS}
          names={lines}
          picture={(each) => <LinePicture look={{ ...plain, line: each }} paint={paint} />}
          onChange={(next) => {
            change({ line: next });
          }}
        />
        {hasEnds && (
          <>
            <PartChoice
              part={t('look.start')}
              of={of}
              value={start}
              choices={ENDS}
              names={ends}
              picture={(each) => <LinePicture look={{ ...plain, start: each }} paint={paint} />}
              onChange={(next) => {
                change({ start: next });
              }}
            />
            <PartChoice
              part={t('look.end')}
              of={of}
              value={end}
              choices={ENDS}
              names={ends}
              picture={(each) => <LinePicture look={{ ...plain, end: each }} paint={paint} />}
              onChange={(next) => {
                change({ end: next });
              }}
            />
          </>
        )}
        {hasFill && (
          <PartChoice
            part={t('look.fill')}
            of={of}
            value={fill}
            choices={FILLS}
            names={fills}
            picture={(each) => <FillPicture fill={each} paint={paint} />}
            onChange={(next) => {
              change({ fill: next });
            }}
          />
        )}
      </span>
      <Slider
        label={t('look.width')}
        value={widthPx}
        min={LEAST_WIDTH_PX}
        max={MOST_WIDTH_PX}
        valueText={t('look.pixels', { value: String(widthPx) })}
        onChange={(next) => {
          change({ widthPx: next });
        }}
      />
      {hasFill && fill !== 'none' && (
        <Slider
          label={t('look.strength')}
          value={strengthPct}
          min={LEAST_STRENGTH_PCT}
          max={MOST_STRENGTH_PCT}
          valueText={t('look.percent', { value: String(strengthPct) })}
          onChange={(next) => {
            change({ strengthPct: next });
          }}
        />
      )}
      <Switch
        label={t('look.points')}
        isSelected={hasPoints}
        onChange={(next) => {
          change({ hasPoints: next });
        }}
      />
    </fieldset>
  );
}
