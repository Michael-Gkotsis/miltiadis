import { useTranslation } from 'react-i18next';
import { TextField } from '@/shared/ui/index.ts';
import { nameOf, type Wording } from '../lib/readout.ts';
import type { Measurement } from '../model/measurement.ts';
import type { Change } from '../model/measure-session.ts';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';
import { RingsEditor } from './rings-editor.tsx';

interface MeasureEditorProps {
  readonly measurement: Measurement;
  readonly onChange: (change: Change) => void;
  readonly words: Wording;
}

/** The fields that change the chosen drawing, under its row in the list. */
export function MeasureEditor({ measurement, onChange, words }: MeasureEditorProps) {
  const { t } = useTranslation('measure');
  const { kind, label, paint, rings } = measurement;
  const name = nameOf(words, measurement);
  return (
    <div className={styles['editor']}>
      <TextField
        label={kind === 'text' ? t('editor.text') : t('editor.label')}
        value={label}
        onChange={(text) => {
          onChange({ label: text });
        }}
      />
      {kind === 'rings' ? (
        <RingsEditor
          label={t('radii.all')}
          rings={rings}
          onChange={(next) => {
            onChange({ rings: next });
          }}
          words={words}
        />
      ) : (
        <PaintChoice
          of={name}
          value={paint}
          onChange={(next) => {
            onChange({ paint: next });
          }}
        />
      )}
      <p className={styles['help']}>
        {kind === 'rings' ? t('editor.ringsHelp') : t('editor.help')}
      </p>
    </div>
  );
}
