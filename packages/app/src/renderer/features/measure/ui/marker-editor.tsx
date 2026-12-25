import { useTranslation } from 'react-i18next';
import { RadioGroup, Slider } from '@/shared/ui/index.ts';
import { MARKER_PATHS } from '../lib/marker-pictures.ts';
import { edgeOf, PAINT_COLORS, PLAIN_COLOR } from '../lib/paints.ts';
import { MARKERS, type Marker, type MarkerIcon, type Paint } from '../model/measurement.ts';
import editorStyles from './measure-editor.module.css';
import styles from './look.module.css';
import { NumberField } from './number-field.tsx';

/** UNITS: CSS pixels. */
const [LEAST_PX, MOST_PX] = [16, 64];
const MOST_NUMBER = 999;

interface MarkerEditorProps {
  readonly value: Marker;
  readonly paint: Paint | null;
  readonly onChange: (marker: Marker) => void;
}

/** The form, the size and the number of a marker. */
export function MarkerEditor({ value, paint, onChange }: MarkerEditorProps) {
  const { t } = useTranslation('drawing');
  const { icon, sizePx, number } = value;
  const names: Readonly<Record<MarkerIcon, string>> = {
    dot: t('marker.icons.dot'),
    ring: t('marker.icons.ring'),
    triangle: t('marker.icons.triangle'),
    cross: t('marker.icons.cross'),
    star: t('marker.icons.star'),
    flag: t('marker.icons.flag'),
    house: t('marker.icons.house'),
    number: t('marker.icons.number'),
  };
  return (
    <fieldset className={editorStyles['ring']}>
      <legend className={editorStyles['legend']}>{t('marker.label')}</legend>
      <RadioGroup
        label={t('marker.label')}
        value={icon}
        onChange={(next) => {
          onChange({ ...value, icon: next });
        }}
        options={MARKERS.map((each) => ({
          value: each,
          label: names[each],
          picture: (
            <svg className={styles['marker']} viewBox="0 0 24 24">
              <path
                d={MARKER_PATHS[each]}
                fill={paint === null ? PLAIN_COLOR : PAINT_COLORS[paint]}
                stroke={edgeOf(paint)}
                strokeWidth={1}
              />
            </svg>
          ),
        }))}
      />
      {icon === 'number' && (
        <NumberField
          {...{ label: t('marker.number'), value: number, least: 0, most: MOST_NUMBER }}
          onChange={(next) => {
            onChange({ ...value, number: Math.round(next) });
          }}
        />
      )}
      <Slider
        {...{ label: t('marker.size'), value: sizePx, min: LEAST_PX, max: MOST_PX }}
        valueText={t('look.pixels', { value: String(sizePx) })}
        onChange={(next) => {
          onChange({ ...value, sizePx: next });
        }}
      />
    </fieldset>
  );
}
