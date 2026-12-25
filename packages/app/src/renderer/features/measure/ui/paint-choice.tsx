import { useTranslation } from 'react-i18next';
import { Button, Popover, RadioGroup } from '@/shared/ui/index.ts';
import { PAINT_COLORS } from '../lib/paints.ts';
import { PAINTS, type Paint } from '../model/measurement.ts';
import styles from './measure-editor.module.css';

const CHOICES = ['none', ...PAINTS] as const;

interface PaintChoiceProps {
  /** What is painted, for the names of several of these on one screen. */
  readonly of: string;
  readonly value: Paint | null;
  readonly onChange: (paint: Paint | null) => void;
}

/** The colour of a drawing or of one ring, chosen from the few that read well on the map. */
export function PaintChoice({ of, value, onChange }: PaintChoiceProps) {
  const { t } = useTranslation('measure');
  const { t: drawingT } = useTranslation('drawing');
  const names: Readonly<Record<Paint | 'none', string>> = {
    none: t('paint.none'),
    blue: t('paint.blue'),
    red: t('paint.red'),
    green: t('paint.green'),
    orange: t('paint.orange'),
    violet: t('paint.violet'),
    yellow: drawingT('paint.yellow'),
    brown: drawingT('paint.brown'),
    black: drawingT('paint.black'),
    white: drawingT('paint.white'),
  };
  const text = t('paint.button', { name: names[value ?? 'none'] });
  return (
    <Popover
      label={t('paint.of', { of })}
      trigger={
        <Button
          label={`${text}, ${of}`}
          icon={
            <span
              className={styles['swatch']}
              style={value === null ? {} : { background: PAINT_COLORS[value] }}
              aria-hidden="true"
            />
          }
        >
          {text}
        </Button>
      }
    >
      <RadioGroup
        label={t('paint.of', { of })}
        value={value ?? 'none'}
        onChange={(next) => {
          onChange(next === 'none' ? null : next);
        }}
        options={CHOICES.map((paint) => ({
          value: paint,
          label: names[paint],
          ...(paint === 'none'
            ? {}
            : {
                picture: (
                  <span className={styles['swatch']} style={{ background: PAINT_COLORS[paint] }} />
                ),
              }),
        }))}
      />
    </Popover>
  );
}
