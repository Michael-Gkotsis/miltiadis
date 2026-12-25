import { useTranslation } from 'react-i18next';
import type { MeasureKind } from '../model/kinds.ts';
import type { Box, Extent, Sector, Strip } from '../model/measurement.ts';
import editorStyles from './measure-editor.module.css';
import { NumberField } from './number-field.tsx';

/** UNITS: metres. */
const [LEAST_M, MOST_M] = [1, 1_000_000];

interface EditorProps<T extends Extent> {
  readonly value: T;
  readonly onChange: (extent: Extent) => void;
}

const metres = { least: LEAST_M, most: MOST_M } as const;
const degrees = { least: 0, most: 360 } as const;

function BoxEditor({ kind, value, onChange }: EditorProps<Box> & { readonly kind: MeasureKind }) {
  const { t } = useTranslation('drawing');
  if (kind === 'circle') {
    return (
      <NumberField
        label={t('size.radius')}
        value={value.lengthM / 2}
        {...metres}
        onChange={(radius) => {
          onChange({ ...value, lengthM: radius * 2, widthM: radius * 2 });
        }}
      />
    );
  }
  return (
    <>
      <NumberField
        label={t('size.length')}
        value={value.lengthM}
        {...metres}
        onChange={(lengthM) => {
          onChange({ ...value, lengthM });
        }}
      />
      <NumberField
        label={t('size.width')}
        value={value.widthM}
        {...metres}
        onChange={(widthM) => {
          onChange({ ...value, widthM });
        }}
      />
      <NumberField
        label={t('size.turn')}
        value={value.turnDeg}
        {...degrees}
        onChange={(turnDeg) => {
          onChange({ ...value, turnDeg: turnDeg % 360 });
        }}
      />
    </>
  );
}

function SectorEditor({ value, onChange }: EditorProps<Sector>) {
  const { t } = useTranslation('drawing');
  const { fromDeg, toDeg, nearM, farM } = value;
  return (
    <>
      <NumberField
        label={t('size.from')}
        value={fromDeg}
        {...degrees}
        onChange={(next) => {
          onChange({ ...value, fromDeg: next % 360 });
        }}
      />
      <NumberField
        label={t('size.to')}
        value={toDeg}
        {...degrees}
        onChange={(next) => {
          onChange({ ...value, toDeg: next % 360 });
        }}
      />
      <NumberField
        label={t('size.near')}
        value={nearM}
        least={0}
        most={farM - LEAST_M}
        onChange={(next) => {
          onChange({ ...value, nearM: next });
        }}
      />
      <NumberField
        label={t('size.far')}
        value={farM}
        least={nearM + LEAST_M}
        most={MOST_M}
        onChange={(next) => {
          onChange({ ...value, farM: next });
        }}
      />
    </>
  );
}

function StripEditor({ value, onChange }: EditorProps<Strip>) {
  const { t } = useTranslation('drawing');
  const { widthM, headM } = value;
  return (
    <>
      <NumberField
        label={t('size.width')}
        value={widthM}
        {...metres}
        onChange={(next) => {
          onChange({
            ...value,
            widthM: next,
            headM: headM === null ? null : Math.max(headM, next),
          });
        }}
      />
      {headM !== null && (
        <NumberField
          label={t('size.head')}
          value={headM}
          least={widthM}
          most={MOST_M}
          onChange={(next) => {
            onChange({ ...value, headM: next });
          }}
        />
      )}
    </>
  );
}

/** The size on the ground, typed: metres and degrees from true north. */
export function SizeEditor({
  kind,
  value,
  onChange,
}: EditorProps<Extent> & { readonly kind: MeasureKind }) {
  const { t } = useTranslation('drawing');
  return (
    <fieldset className={editorStyles['ring']}>
      <legend className={editorStyles['legend']}>{t('size.label')}</legend>
      {value.kind === 'box' && <BoxEditor kind={kind} value={value} onChange={onChange} />}
      {value.kind === 'sector' && <SectorEditor value={value} onChange={onChange} />}
      {value.kind === 'strip' && <StripEditor value={value} onChange={onChange} />}
    </fieldset>
  );
}
