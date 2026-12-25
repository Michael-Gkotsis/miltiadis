/**
 * The layers of a drawing below its row, each with the choice of what it shows (M18 plan, T08).
 *
 * @remarks
 * Owns: what a layer holds in words, and its choice.
 * Does not own: the first guess, which main makes of the name of a layer.
 * Runs in: Electron renderer.
 */
import { useTranslation } from 'react-i18next';
import type { Shapes } from '@/shared/api/index.ts';
import { Select } from '@/shared/ui/index.ts';
import type { DrawingFile, FilesModel, FilesState } from '../model/files.ts';
import { useShapeNames } from './file-answer.tsx';
import styles from './new-pack.module.css';

type Layer = DrawingFile['layers'][number];

/** What a layer holds, such as "96 lines with heights". */
function useHolds(): (layer: Layer) => string {
  const { t } = useTranslation('new-pack');
  return ({ lines, areas, points, hasHeights }) => {
    const what = [
      ...(lines > 0 ? [t('drawing.lines', { count: lines })] : []),
      ...(areas > 0 ? [t('drawing.areas', { count: areas })] : []),
      ...(points > 0 ? [t('drawing.points', { count: points })] : []),
    ].join(', ');
    return hasHeights ? t('drawing.withHeights', { what }) : what;
  };
}

export function DrawingLayers({
  model,
  file,
  state,
}: {
  readonly model: Pick<FilesModel, 'answer'>;
  readonly file: DrawingFile;
  readonly state: FilesState;
}) {
  const { t } = useTranslation('new-pack');
  const names = useShapeNames();
  const holds = useHolds();
  const said = state.answers[file.id]?.layers ?? [];
  return (
    <ul className={styles['layers']} aria-label={t('drawing.label', { name: file.name })}>
      {file.layers.map((layer) => {
        const { name } = layer;
        const answer = said.find((one) => one.name === name);
        // What was just said shows before the drawing is read again.
        const shapes = answer === undefined ? layer.shapes : answer.shapes;
        return (
          <li key={name} className={styles['layer']}>
            <div className={styles['fileText']}>
              <span className={styles['fileName']}>{name}</span>
              <span className={styles['muted']}>{holds(layer)}</span>
            </div>
            <div className={styles['answers']}>
              <Select<Shapes | 'none'>
                label={t('drawing.layer', { name })}
                isLabelHidden
                value={shapes ?? 'none'}
                onChange={(value) => {
                  const others = said.filter((one) => one.name !== name);
                  const own = { name, shapes: value === 'none' ? null : value };
                  void model.answer(file.id, { layers: [...others, own] });
                }}
                options={[
                  { value: 'none', label: t('drawing.none') },
                  ...layer.mayBe.map((value) => ({ value, label: names[value] })),
                ]}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
