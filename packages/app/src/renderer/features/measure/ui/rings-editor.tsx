import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Slider, TextField } from '@/shared/ui/index.ts';
import { MAX_RINGS, RADIUS_STEPS_M, radiiOf, stepOf, turned } from '../lib/radii.ts';
import { metresText, type Wording } from '../lib/readout.ts';
import type { Ring } from '../model/measurement.ts';
import { withRadii } from '../model/measure-session.ts';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';

interface RingsEditorProps {
  /** The label of the field with all radii. */
  readonly label: string;
  readonly rings: readonly Ring[];
  readonly onChange: (rings: readonly Ring[]) => void;
  readonly words: Wording;
  /** Only the radii: before the rings are on the map, where a tall card would cover the ground. */
  readonly isCompact?: boolean;
}

/** A new ring stands this many notches of the wheel beyond the largest: about half as far again. */
const NEXT_NOTCHES = 8;

/** All radii typed at once, for exact figures. */
function RadiiField({
  label,
  rings,
  onChange,
}: Pick<RingsEditorProps, 'label' | 'rings' | 'onChange'>) {
  const { t } = useTranslation('measure');
  // `null` while the field follows the rings.
  const [typed, setTyped] = useState<string | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  const set = (): void => {
    if (typed === null) return;
    const radii = radiiOf(typed);
    setIsWrong(radii === null);
    if (radii === null) return;
    onChange(withRadii(rings, radii));
    setTyped(null);
  };
  return (
    <form
      className={styles['fields']}
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        set();
      }}
    >
      <TextField
        label={label}
        value={typed ?? rings.map(({ radiusM }) => radiusM).join(', ')}
        onChange={(next) => {
          setTyped(next);
          setIsWrong(false);
        }}
        {...(isWrong ? { error: t('radii.error') } : {})}
        isMono
      />
      <Button onPress={set}>{t('radii.set')}</Button>
    </form>
  );
}

/** Each ring with its radius on a slider, its label and its colour; rings come and go. */
export function RingsEditor(all: RingsEditorProps) {
  const { label, rings, onChange, words, isCompact = false } = all;
  const { t } = useTranslation('measure');
  const change = (index: number, to: Partial<Ring>): void => {
    onChange(rings.map((ring, i) => (i === index ? { ...ring, ...to } : ring)));
  };
  const largest = Math.max(0, ...rings.map(({ radiusM }) => radiusM));
  return (
    <div className={styles['fields']}>
      <RadiiField label={label} rings={rings} onChange={onChange} />
      {rings.map((ring, i) => {
        const name = t('radii.ring', { number: String(i + 1) });
        const slider = (
          <Slider
            key={i}
            label={isCompact ? name : t('radii.radius')}
            value={stepOf(ring.radiusM)}
            min={0}
            max={RADIUS_STEPS_M.length - 1}
            valueText={metresText(words, ring.radiusM)}
            onChange={(step) => {
              change(i, { radiusM: RADIUS_STEPS_M[step] ?? ring.radiusM });
            }}
          />
        );
        if (isCompact) return slider;
        return (
          <fieldset key={i} className={styles['ring']}>
            <legend className={styles['legend']}>{name}</legend>
            {slider}
            <TextField
              label={t('editor.label')}
              value={ring.label}
              onChange={(text) => {
                change(i, { label: text });
              }}
            />
            <span className={styles['buttons']}>
              <PaintChoice
                of={name}
                value={ring.paint}
                onChange={(paint) => {
                  change(i, { paint });
                }}
              />
              {rings.length > 1 && (
                <Button
                  variant="ghost"
                  label={t('list.removeLabel', { name })}
                  onPress={() => {
                    onChange(rings.toSpliced(i, 1));
                  }}
                >
                  {t('list.remove')}
                </Button>
              )}
            </span>
          </fieldset>
        );
      })}
      <Button
        isDisabled={rings.length >= MAX_RINGS}
        onPress={() => {
          const radiusM = largest === 0 ? 300 : turned(largest, NEXT_NOTCHES);
          onChange([...rings, { radiusM, paint: null, label: '' }]);
        }}
      >
        {t('radii.add')}
      </Button>
    </div>
  );
}
