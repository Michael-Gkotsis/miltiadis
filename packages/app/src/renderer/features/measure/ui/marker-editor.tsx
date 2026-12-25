import { useTranslation } from 'react-i18next';
import { RadioGroup, Slider } from '@/shared/ui/index.ts';
import { MARKERS, type Marker, type Paint } from '../model/measurement.ts';
import editorStyles from './measure-editor.module.css';
import { MarkerPicture } from './marker-picture.tsx';
import { NumberField } from './number-field.tsx';
import { useLookNames } from './use-look-names.ts';

/** UNITS: CSS pixels. */
const [LEAST_PX, MOST_PX] = [16, 64];
const MOST_NUMBER = 999;

interface MarkerEditorProps {
  readonly value: Marker;
  readonly paint: Paint | null;
  readonly onChange: (marker: Marker) => void;
  /** Of a type: its drawings each have a number of their own. */
  readonly isOfType?: boolean;
}

/** The form, the size and the number of a marker. */
export function MarkerEditor({ value, paint, onChange, isOfType = false }: MarkerEditorProps) {
  const { t } = useTranslation('drawing');
  const { icon, sizePx, number } = value;
  const { markers: names } = useLookNames();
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
          picture: <MarkerPicture icon={each} paint={paint} />,
        }))}
      />
      {icon === 'number' && !isOfType && (
        <NumberField
          label={t('marker.number')}
          value={number}
          least={0}
          most={MOST_NUMBER}
          onChange={(next) => {
            onChange({ ...value, number: Math.round(next) });
          }}
        />
      )}
      <Slider
        label={t('marker.size')}
        value={sizePx}
        min={LEAST_PX}
        max={MOST_PX}
        valueText={t('look.pixels', { value: String(sizePx) })}
        onChange={(next) => {
          onChange({ ...value, sizePx: next });
        }}
      />
    </fieldset>
  );
}
