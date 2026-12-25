import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, RadioGroup, Switch, TextField } from '@/shared/ui/index.ts';
import { nameOf, type Wording } from '../lib/readout.ts';
import { hasFill, isEdge, isPath, isWords } from '../model/kinds.ts';
import { SHAPES, type LineShape, type Measurement } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { ChangeEditor } from './change-editor.tsx';
import { LookEditor } from './look-editor.tsx';
import { LabelStyleEditor } from './label-style-editor.tsx';
import styles from './measure-editor.module.css';
import { MarkerEditor } from './marker-editor.tsx';
import { PaintChoice } from './paint-choice.tsx';
import { TypeChoice } from './type-choice.tsx';
import { SizeEditor } from './size-editor.tsx';
import { RingsEditor } from './rings-editor.tsx';
import { useDrawnGround, type DrawnGround } from './use-drawn-ground.ts';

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
  const { id, kind, shape, bends } = measurement;
  const shapes = isEdge(kind) ? SHAPES.filter((each) => each !== 'roads') : SHAPES;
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
        options={shapes.map((value) => ({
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
      {isPath(kind) && (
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
      )}
    </>
  );
}

/** The fields that change the chosen drawing, in the card under the list. */
export function MeasureEditor({
  measurement,
  session,
  words,
  tells,
}: MeasureEditorProps & {
  /** What others know of the ground under it. */
  readonly tells?: ((ground: DrawnGround) => ReactNode) | undefined;
}) {
  const ground = useDrawnGround(measurement);
  const { t } = useTranslation('measure');
  const { id, kind, label, labelStyle, look, paint, rings, extent, marker, hasFigures } =
    measurement;
  const { t: drawingT } = useTranslation('drawing');
  const hasLine = kind !== 'rings' && kind !== 'text' && kind !== 'marker' && kind !== 'note';
  const canHaveType = kind !== 'rings' && kind !== 'bearing' && !isWords(kind);
  const name = nameOf(words, measurement);
  const changes = (
    <>
      {ground !== null && tells?.(ground)}
      <ChangeEditor session={session} words={words} chosen={[measurement]} />
    </>
  );
  if (session.isLocked(id)) return <div className={styles['editor']}>{changes}</div>;
  return (
    <div className={styles['editor']}>
      <TextField
        label={isWords(kind) ? t('editor.text') : t('editor.label')}
        value={label}
        onChange={(text) => {
          session.update(id, { label: text });
        }}
      />
      {canHaveType && <TypeChoice measurement={measurement} session={session} />}
      {(isPath(kind) || isEdge(kind)) && (
        <ShapeEditor measurement={measurement} session={session} />
      )}
      {extent !== null && (
        <SizeEditor
          kind={kind}
          value={extent}
          onChange={(next) => {
            session.update(id, { extent: next });
          }}
        />
      )}
      {marker !== null && (
        <MarkerEditor
          value={marker}
          paint={paint}
          onChange={(next) => {
            session.update(id, { marker: next });
          }}
        />
      )}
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
        <>
          <PaintChoice
            of={name}
            value={paint}
            onChange={(next) => {
              session.update(id, { paint: next });
            }}
          />
          {hasLine && (
            <LookEditor
              of={name}
              hasEnds={!hasFill(kind) || kind === 'corridor'}
              hasFill={hasFill(kind)}
              value={look}
              paint={paint}
              onChange={(next) => {
                session.update(id, { look: next });
              }}
            />
          )}
        </>
      )}
      <LabelStyleEditor
        of={name}
        isText={kind === 'text'}
        isOfLine={isPath(kind) && kind !== 'wide-arrow'}
        value={labelStyle}
        onChange={(next) => {
          session.update(id, { labelStyle: next });
        }}
      />
      {hasLine && (
        <Switch
          label={drawingT('label.figures')}
          isSelected={hasFigures}
          onChange={(next) => {
            session.update(id, { hasFigures: next });
          }}
        />
      )}
      {changes}
      <p className={styles['help']}>
        {kind === 'rings' ? t('editor.ringsHelp') : t('editor.help')}
      </p>
    </div>
  );
}
