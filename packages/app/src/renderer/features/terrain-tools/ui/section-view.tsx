/**
 * The chart of a section with what belongs to it, for a line of the terrain tools and for a drawn one (M2
 * plan 8, T60).
 *
 * @remarks
 * Owns: the chart or the table, the legend of the slopes, the figures of the chosen part and the line that
 * reads a place.
 * Does not own: the answer above it (`section-card.tsx`, `path-card.tsx`), its buttons
 * (`section-buttons.tsx`) or its state (`use-section-view.ts`).
 * Runs in: Electron renderer.
 */
import type { Settings } from '@miltiadis/domain';
import { useTranslation } from 'react-i18next';
import type { Heights } from '@/entities/height-origin/index.ts';
import { Button, CLOSE_GLYPH, cssColor, IconButton } from '@/shared/ui/index.ts';
import { SectionChart } from './section-chart.tsx';
import { SectionTable } from './section-table.tsx';
import styles from './terrain-tools.module.css';
import type { SectionViewState } from './use-section-view.ts';
import type { SectionWords } from './use-section-words.ts';

interface SectionViewProps {
  readonly view: SectionViewState;
  readonly words: SectionWords;
  readonly heights: Heights;
  readonly settings: Settings;
  /** What the chart shows, in words. */
  readonly label: string;
}

/** What "Choose a part" begins with. */
const MIDDLE = [1 / 3, 2 / 3] as const;

export function SectionView({ view, words, heights, settings, label }: SectionViewProps) {
  const { t } = useTranslation('terrain-tools');
  const { shown, isTable } = view;
  if (shown === null || words.marks === null) return null;
  return (
    <>
      {isTable ? (
        <SectionTable view={view} shown={shown} heights={heights} settings={settings} />
      ) : (
        <SectionChart
          settings={settings}
          section={shown.section}
          marks={words.marks}
          label={label}
          cursor={view.cursor}
          isTrueScale={view.isTrueScale}
          width={view.width}
          onWidth={view.setWidth}
          onRead={view.read}
          onPart={view.choosePart}
        />
      )}
      {words.legend.length > 0 && (
        <ul className={styles['slopes']} aria-label={t('grades.legend')}>
          {words.legend.map(({ id, color, width, text }) => (
            <li key={id}>
              <svg className={styles['swatch']} viewBox="0 0 16 12" aria-hidden="true">
                <path d="M0 6h16" stroke={cssColor('map-edge')} strokeWidth={width + 2} />
                <path d="M0 6h16" stroke={cssColor(color)} strokeWidth={width} />
              </svg>
              {text}
            </li>
          ))}
        </ul>
      )}
      {!isTable && (
        <div className={styles['part']} data-chosen={words.part !== null || undefined}>
          {words.part === null ? (
            <>
              <p className={styles['detail']}>{t('part.hint')}</p>
              <Button
                variant="ghost"
                onPress={() => {
                  view.choosePart(MIDDLE);
                }}
              >
                {t('part.choose')}
              </Button>
            </>
          ) : (
            <>
              <div role="status">
                <p className={styles['partMain']}>{words.part.main}</p>
                <p className={styles['detail']}>{words.part.detail}</p>
              </div>
              <IconButton
                label={t('part.clear')}
                icon={CLOSE_GLYPH}
                onPress={() => {
                  view.choosePart(null);
                }}
              />
            </>
          )}
        </div>
      )}
      {!isTable && words.read !== null && (
        <p className={styles['detail']} data-read>
          {words.read}
        </p>
      )}
    </>
  );
}
