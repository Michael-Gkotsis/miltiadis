import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, RadioGroup, TextField } from '@/shared/ui/index.ts';
import { nameOf, type Wording } from '../lib/readout.ts';
import { SHAPES, type LineShape, type Measurement } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { LabelStyleEditor } from './label-style-editor.tsx';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';
import { RingsEditor } from './rings-editor.tsx';

interface MeasureEditorProps {
  readonly measurement: Measurement;
  readonly session: MeasureSession;
  readonly words: Wording;
}

/** How a distance runs between its points, and the bending of single legs. */
function ShapeEditor({ measurement, session }: Omit<MeasureEditorProps, 'words'>) {
  const { t } = useTranslation('measure');
  const isBending = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().isBending,
  );
  const { id, shape, bends } = measurement;
  const names: Readonly<Record<LineShape, string>> = {
    straight: t('shape.straight'),
    curved: t('shape.curved'),
    roads: t('shape.roads'),
  };
  return (
    <>
      <RadioGroup
        label={t('shape.label')}
        value={shape}
        onChange={(next) => {
          session.update(id, { shape: next });
        }}
        options={SHAPES.map((value) => ({
          value,
          label: names[value],
          ...(value === 'roads'
            ? {
                description: session.hasNoRoads() ? t('shape.noRoads') : t('shape.roadsHelp'),
                isDisabled: session.hasNoRoads(),
              }
            : {}),
        }))}
      />
      <span className={styles['buttons']}>
        <Button
          isPressed={isBending}
          onPress={() => {
            session.setBending(!isBending);
          }}
        >
          {t('shape.bend')}
        </Button>
        {bends.length > 0 && (
          <Button
            variant="ghost"
            onPress={() => {
              session.update(id, { bends: [] });
            }}
          >
            {t('shape.unbend')}
          </Button>
        )}
      </span>
    </>
  );
}

/** The fields that change the chosen drawing, under its row in the list. */
export function MeasureEditor({ measurement, session, words }: MeasureEditorProps) {
  const { t } = useTranslation('measure');
  const { id, kind, label, labelStyle, paint, rings } = measurement;
  const name = nameOf(words, measurement);
  return (
    <div className={styles['editor']}>
      <TextField
        label={kind === 'text' ? t('editor.text') : t('editor.label')}
        value={label}
        onChange={(text) => {
          session.update(id, { label: text });
        }}
      />
      {kind === 'distance' && <ShapeEditor measurement={measurement} session={session} />}
      {kind === 'rings' && (
        <RingsEditor
          label={t('radii.all')}
          rings={rings}
          onChange={(next) => {
            session.update(id, { rings: next });
          }}
          words={words}
        />
      )}
      {kind !== 'rings' && kind !== 'text' && (
        <PaintChoice
          of={name}
          value={paint}
          onChange={(next) => {
            session.update(id, { paint: next });
          }}
        />
      )}
      <LabelStyleEditor
        of={name}
        isText={kind === 'text'}
        value={labelStyle}
        onChange={(next) => {
          session.update(id, { labelStyle: next });
        }}
      />
      <p className={styles['help']}>
        {kind === 'rings' ? t('editor.ringsHelp') : t('editor.help')}
      </p>
    </div>
  );
}
