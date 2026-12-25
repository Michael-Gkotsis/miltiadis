/**
 * The section along the line and, for a sight line, whether B is seen from A (M2 plan 8).
 *
 * @remarks
 * Owns: the words of the answer, the chart with its readout and the same figures as a table.
 * Does not own: painting (`../lib/paint-section.ts`) or the line on the map (`terrain-toolbar.tsx`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import { distanceMmAt, figuresOf, stationsOf, type Section } from '../lib/section.ts';
import { placeNames, type PlaceNames } from '../lib/names.ts';
import type { LineAnswer } from '../model/answers.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { DataLine } from './data-line.tsx';
import { HeightFields } from './height-fields.tsx';
import { KeptMenu } from './kept-menu.tsx';
import { KeptNames } from './kept-names.tsx';
import { SectionChart } from './section-chart.tsx';
import styles from './terrain-tools.module.css';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
import { useNames } from './use-names.ts';

/** Rows of the table. */
const TABLE_ROWS = 21;

/** Lengths and heights in metres, in the words of the language. */
function useMetres() {
  const { t, i18n } = useTranslation('terrain-tools');
  return (mm: number, digits = 0): string =>
    t('metres', { value: formatMeasure(i18n.language, mm / 1000, digits) });
}

/** The answer in one line, and what it rests on in a second one. */
function useSightWords(names: PlaceNames): (sight: NonNullable<LineAnswer['sight']>) => {
  readonly main: string;
  readonly detail: string;
  readonly tone: 'good' | 'warn' | 'bad' | 'quiet';
} {
  const { t } = useTranslation('terrain-tools');
  const metres = useMetres();
  return (sight) => {
    const { minClearMm, marginMm, firstBlockDistMm, requiredMm } = sight;
    const error =
      marginMm === null
        ? t('sight.errorNotStated')
        : t('sight.margin', { metres: metres(marginMm, 1) });
    const gap = t('sight.gap', { metres: metres(minClearMm, 1) });
    const block =
      firstBlockDistMm === null
        ? ''
        : t('sight.blocked', {
            ...names,
            distance: metres(firstBlockDistMm),
            height: metres(Math.max(0, requiredMm), 1),
          });
    switch (sight.class) {
      case 'visible':
        return { main: t('sight.seen', { ...names }), detail: `${gap} ${error}`, tone: 'good' };
      case 'marginal-visible':
        return {
          main: t('sight.marginalSeen', { ...names }),
          detail: `${gap} ${error}`,
          tone: 'warn',
        };
      case 'marginal-hidden':
        return {
          main: t('sight.marginalHidden', { ...names }),
          detail: `${block} ${error}`,
          tone: 'warn',
        };
      case 'hidden':
        return { main: t('sight.hidden', { ...names }), detail: `${block} ${error}`, tone: 'bad' };
      case 'unknown':
        return { main: t('sight.unknown'), detail: t('sight.unknownDetail'), tone: 'quiet' };
    }
  };
}

function SectionTable({ section }: { readonly section: Section }) {
  const { t } = useTranslation('terrain-tools');
  const metres = useMetres();
  return (
    <div className={styles['tableBox']}>
      <table className={styles['table']}>
        <thead>
          <tr>
            <th scope="col">{t('table.distance')}</th>
            <th scope="col">{t('table.ground')}</th>
            {section.lineMm !== null && <th scope="col">{t('table.line')}</th>}
          </tr>
        </thead>
        <tbody>
          {stationsOf(section, TABLE_ROWS).map((station) => {
            const ground = section.groundMm[station] ?? null;
            const line = section.lineMm?.[station];
            return (
              <tr key={station}>
                <th scope="row">{metres(distanceMmAt(section, station))}</th>
                <td>{ground === null ? '—' : metres(ground, 1)}</td>
                {line !== undefined && <td>{metres(line, 1)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SectionCard({ map, terrain, api }: TerrainToolsProps) {
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const state = useSyncExternalStore(tools.store.subscribe, tools.store.getState);
  const { tool, places, line, lineProblem, openLine, naming } = state;
  const kept = state.kept.find(({ id }) => id === openLine);
  const names = placeNames(kept, useNames());
  const { blockMode } = useSyncExternalStore(
    tools.settings.store.subscribe,
    tools.settings.store.getState,
  );
  const [part, setPart] = useState<number | null>(null);
  const [isTable, setIsTable] = useState(false);
  const metres = useMetres();
  const wordsOf = useSightWords(names);
  const isInUse = tool === 'sight' || tool === 'profile';
  if (!isInUse && places.line === null) return null;

  const kind = line?.kind ?? (tool === 'profile' ? 'profile' : 'sight');
  const title = kind === 'profile' ? t('tools.profile') : t('tools.sight');
  const section = line?.section;
  const words = line?.sight == null ? null : wordsOf(line.sight);
  const figures = section === undefined ? null : figuresOf(section);
  // The place is kept as a part of the length, since the line changes under the cursor.
  const last = section === undefined ? 0 : section.groundMm.length - 1;
  const cursor = part === null || section === undefined ? null : Math.round(part * last);
  const ground = cursor === null ? null : (section?.groundMm[cursor] ?? null);
  const status =
    lineProblem === 'outside'
      ? t('problems.outside')
      : lineProblem === 'failed'
        ? t('problems.failed')
        : places.line === null
          ? t('line.first')
          : t('line.second');
  const summary =
    figures === null
      ? ''
      : t('line.figures', {
          length: metres(section?.lengthMm ?? 0),
          lowest: metres(figures.lowestMm),
          highest: metres(figures.highestMm),
          climb: metres(figures.climbMm),
          descent: metres(figures.descentMm),
        });
  return (
    <section className={`${styles['card'] ?? ''} ${styles['wide'] ?? ''}`} aria-label={title}>
      <header className={styles['header']}>
        <h2 className={styles['title']}>{title}</h2>
        {kept === undefined && section !== undefined && places.line?.b != null && (
          <Button
            variant="primary"
            onPress={() => {
              tools.keep('line');
            }}
          >
            {t('kept.keep')}
          </Button>
        )}
        {section !== undefined && (
          <Button
            variant="ghost"
            isPressed={isTable}
            onPress={() => {
              setIsTable(!isTable);
            }}
          >
            {t('table.show')}
          </Button>
        )}
        {kept !== undefined && <KeptMenu kept={kept} tools={tools} isInCard />}
        <IconButton
          label={kept === undefined ? t('line.close') : t('kept.close')}
          icon={CLOSE_GLYPH}
          onPress={() => {
            tools.clearLine();
            if (isInUse) tools.choose(null);
          }}
        />
      </header>
      {kept !== undefined && (
        <KeptNames
          key={`${String(kept.id)} ${String(naming)}`}
          kept={kept}
          tools={tools}
          isNaming={naming > 0}
        />
      )}
      <div role="status">
        {section === undefined ? (
          <p className={styles['detail']}>{status}</p>
        ) : (
          <>
            {words !== null && (
              <p className={styles['answer']} data-tone={words.tone}>
                {words.main}
              </p>
            )}
            <p className={styles['detail']}>{words === null ? summary : words.detail}</p>
            {places.held !== null && places.held !== 'observer' && (
              <p className={styles['detail']}>{t('line.held', { end: names[places.held] })}</p>
            )}
          </>
        )}
      </div>
      {section !== undefined && (
        <>
          {isTable ? (
            <SectionTable section={section} />
          ) : (
            <SectionChart
              section={section}
              names={names}
              label={summary}
              cursor={cursor}
              onCursor={(station) => {
                setPart(last === 0 ? 0 : station / last);
              }}
            />
          )}
          <p className={styles['detail']}>
            {cursor === null
              ? t('line.cells', {
                  length: metres(section.lengthMm),
                  cell: metres(section.cellMm, section.cellMm < 1000 ? 1 : 0),
                })
              : t('line.cursor', {
                  distance: metres(distanceMmAt(section, cursor)),
                  ground: ground === null ? '—' : metres(ground, 1),
                })}
          </p>
          <DataLine terrain={terrain} blockMode={kind === 'sight' ? blockMode : null} />
        </>
      )}
      {kind === 'sight' && (
        <div className={styles['fields']}>
          <HeightFields settings={tools.settings} />
        </div>
      )}
    </section>
  );
}
