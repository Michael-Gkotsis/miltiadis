import { useTranslation } from 'react-i18next';
import { Button, Popover, RadioGroup, Slider } from '@/shared/ui/index.ts';
import {
  LABEL_PLACES,
  OUTLINES,
  type LabelPlace,
  type LabelStyle,
  type Outline,
} from '../model/measurement.ts';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';

interface LabelStyleEditorProps {
  /** Whose label it is, for the names of the buttons. */
  readonly of: string;
  /** A text of its own can also be turned. */
  readonly isText: boolean;
  /** The label of a line can stand in its middle or along it. */
  readonly isOfLine: boolean;
  readonly value: LabelStyle;
  readonly onChange: (style: LabelStyle) => void;
}

/** Legible on a printed map at arm's length, up to a heading across the ground. */
const LEAST_PX = 10;
const MOST_PX = 48;
const TURN_STEP_DEG = 5;

/** How a label or a text is written: size, weight, slant, colour, outline and turn. */
export function LabelStyleEditor({ of, isText, isOfLine, value, onChange }: LabelStyleEditorProps) {
  const { t } = useTranslation('measure');
  const { sizePx, isBold, isItalic, outline, paint, place, turnDeg } = value;
  const { t: drawingT } = useTranslation('drawing');
  const places: Readonly<Record<LabelPlace, string>> = {
    end: drawingT('label.end'),
    middle: drawingT('label.middle'),
    along: drawingT('label.along'),
  };
  const change = (to: Partial<LabelStyle>): void => {
    onChange({ ...value, ...to });
  };
  const names: Readonly<Record<Outline, string>> = {
    light: t('style.light'),
    dark: t('style.dark'),
    none: t('style.none'),
  };
  const outlineText = t('style.outlineButton', { name: names[outline] });
  return (
    <fieldset className={styles['ring']}>
      <legend className={styles['legend']}>
        {isText ? t('style.ofText') : t('style.ofLabel')}
      </legend>
      <Slider
        label={t('style.size')}
        value={sizePx}
        min={LEAST_PX}
        max={MOST_PX}
        valueText={t('style.pixels', { value: String(sizePx) })}
        onChange={(next) => {
          change({ sizePx: next });
        }}
      />
      <span className={styles['choices']}>
        <Button
          isPressed={isBold}
          onPress={() => {
            change({ isBold: !isBold });
          }}
        >
          <strong>{t('style.bold')}</strong>
        </Button>
        <Button
          isPressed={isItalic}
          onPress={() => {
            change({ isItalic: !isItalic });
          }}
        >
          <em>{t('style.italic')}</em>
        </Button>
        <PaintChoice
          of={t('style.labelOf', { of })}
          value={paint}
          onChange={(next) => {
            change({ paint: next });
          }}
        />
        <Popover
          label={t('style.outline')}
          trigger={<Button label={`${outlineText}, ${of}`}>{outlineText}</Button>}
        >
          <RadioGroup
            label={t('style.outline')}
            value={outline}
            onChange={(next) => {
              change({ outline: next });
            }}
            options={OUTLINES.map((each) => ({ value: each, label: names[each] }))}
          />
        </Popover>
      </span>
      {isOfLine && (
        <RadioGroup
          label={drawingT('label.place')}
          value={place}
          onChange={(next) => {
            change({ place: next });
          }}
          options={LABEL_PLACES.map((each) => ({ value: each, label: places[each] }))}
        />
      )}
      {isText && (
        <Slider
          label={t('style.turn')}
          value={turnDeg / TURN_STEP_DEG}
          min={-180 / TURN_STEP_DEG}
          max={180 / TURN_STEP_DEG}
          valueText={t('style.degrees', { value: String(turnDeg) })}
          onChange={(step) => {
            change({ turnDeg: step * TURN_STEP_DEG });
          }}
        />
      )}
    </fieldset>
  );
}
