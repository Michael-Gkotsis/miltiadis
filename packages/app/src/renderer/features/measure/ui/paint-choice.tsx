import { useTranslation } from 'react-i18next';
import { Button, Popover, RadioGroup } from '@/shared/ui/index.ts';
import { PALETTE } from '../lib/paints.ts';
import { PAINTS, type Paint } from '../model/measurement.ts';
import styles from './measure-editor.module.css';
import { useLookNames } from './use-look-names.ts';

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
  const { paints: names } = useLookNames();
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
              style={value === null ? {} : { background: PALETTE.paints[value] }}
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
                  <span
                    className={styles['swatch']}
                    style={{ background: PALETTE.paints[paint] }}
                  />
                ),
              }),
        }))}
      />
    </Popover>
  );
}
