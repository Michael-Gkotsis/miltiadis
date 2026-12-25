/**
 * The heights along a line that was drawn by measuring (M2 plan, T32).
 *
 * @remarks
 * Owns: its card, with the climb and the descent, the steepest part and the chart, and what the card marks
 * on the map: the steepest part and the place that is read in the chart.
 * Does not own: the heights (`../model/drawn-lines.ts`), painting the chart (`../lib/paint-section.ts`) or the
 * line itself (`features/measure`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { roundedRise } from '@/shared/lib/index.ts';
import type {
  GeoJsonOverlay,
  OverlayFeature,
  OverlayLayerSpec,
} from '@/shared/map-adapter/index.ts';
import { Button, COLORS } from '@/shared/ui/index.ts';
import { distanceMmAt, figuresOf } from '../lib/section.ts';
import { drawnLinesOf, type OpenPath, type PathAnswer } from '../model/drawn-lines.ts';
import { CardHeader } from './card-header.tsx';
import { DataLine } from './data-line.tsx';
import { SectionChart } from './section-chart.tsx';
import { SectionTable } from './section-table.tsx';
import styles from './terrain-tools.module.css';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
import { useFold } from './use-fold.ts';
import { useHeights } from './use-heights.ts';
import { useMetres } from './use-metres.ts';

const color = COLORS.dark;

/** Over the drawing itself, and gone with it when its layer is switched off. */
const LAYERS: readonly OverlayLayerSpec[] = [
  {
    id: 'drawn-line-steepest',
    type: 'line',
    filter: ['==', ['get', 'role'], 'steepest'],
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': color['map-blocked'], 'line-width': 5 },
  },
  {
    id: 'drawn-line-read',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'read'],
    paint: {
      'circle-radius': 7,
      'circle-color': color['map-halo'],
      'circle-stroke-color': color['paper-ink'],
      'circle-stroke-width': 2,
    },
  },
];

const stationOf = ({ section }: PathAnswer, part: number): number =>
  Math.round(part * (section.groundMm.length - 1));

type Position = readonly [number, number];

/** What is marked on the map: the steepest part, and the place that is read. */
function marksOf(answer: PathAnswer | null, cursor: number | null): readonly OverlayFeature[] {
  if (answer === null) return [];
  const { steepest, places } = answer;
  const positions = (from: number, to: number): Position[] =>
    places.slice(from, to).map(({ lonDeg, latDeg }) => [lonDeg, latDeg]);
  const [read] = cursor === null ? [] : positions(cursor, cursor + 1);
  const all: OverlayFeature[] = [];
  if (steepest !== null) {
    const coordinates = positions(steepest.from, steepest.to + 1);
    all.push({
      ...{ type: 'Feature', properties: { role: 'steepest' } },
      geometry: { type: 'LineString', coordinates },
    });
  }
  if (read !== undefined) {
    all.push({
      ...{ type: 'Feature', properties: { role: 'read' } },
      geometry: { type: 'Point', coordinates: read },
    });
  }
  return all;
}

function Card({ map, terrain, api, open }: TerrainToolsProps & { readonly open: OpenPath }) {
  const { t } = useTranslation('terrain-tools');
  const drawn = drawnLinesOf(terrain);
  const {
    lines,
    answers,
    cursor: part,
  } = useSyncExternalStore(drawn.store.subscribe, drawn.store.getState);
  const [isTable, setIsTable] = useState(false);
  const metres = useMetres();
  const heights = useHeights(api.settings);
  const fold = useFold(map, 'path', true, null);
  const found = answers.get(open.id)?.[open.path];
  const answer = typeof found === 'object' ? found : null;
  const cursor = answer === null || part === null ? null : stationOf(answer, part);

  const overlay = useRef<GeoJsonOverlay | null>(null);
  useEffect(() => {
    const made = map.createGeoJsonOverlay('drawn-line', 'measure', LAYERS);
    overlay.current = made;
    return () => {
      overlay.current = null;
      made.remove();
    };
  }, [map]);
  useEffect(() => {
    overlay.current?.setData({ type: 'FeatureCollection', features: marksOf(answer, cursor) });
  }, [answer, cursor]);

  const section = answer?.section;
  const figures = section === undefined ? null : figuresOf(section);
  const steepest = answer?.steepest ?? null;
  const main =
    section === undefined || figures === null
      ? null
      : t('drawn.main', {
          length: metres(section.lengthMm),
          up: metres(roundedRise(figures.climbMm / 1000) * 1000),
          down: metres(roundedRise(figures.descentMm / 1000) * 1000),
        });
  const range =
    figures === null
      ? ''
      : `${t('drawn.range', {
          lowest: heights.short(figures.lowestMm),
          highest: heights.short(figures.highestMm),
        })}${heights.from === '' ? '' : ` ${t('origin.countedFrom', { from: heights.from })}`}`;
  const steep =
    section === undefined || steepest === null
      ? t('drawn.flat')
      : t('drawn.steepest', {
          percent: String(Math.round(steepest.percent)),
          length: metres(distanceMmAt(section, steepest.to - steepest.from)),
          start: metres(distanceMmAt(section, steepest.from)),
        });
  const status =
    found === 'outside'
      ? t('drawn.outside')
      : found === 'failed'
        ? t('problems.failed')
        : found === undefined
          ? t('drawn.working')
          : t('sight.unknownDetail');
  const ground = cursor === null ? null : (section?.groundMm[cursor] ?? null);
  const title = t('drawn.title', { name: lines.find(({ id }) => id === open.id)?.name ?? '' });
  return (
    <section
      className={`${styles['card'] ?? ''} ${styles['wide'] ?? ''}`}
      data-folded={fold.isFolded || undefined}
      aria-label={title}
    >
      <CardHeader
        title={title}
        fold={fold}
        brief={main ?? status}
        closeLabel={t('drawn.close')}
        onClose={drawn.close}
      >
        {main !== null && (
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
      </CardHeader>
      {fold.isFolded ? null : (
        <>
          <div role="status">
            {main === null ? (
              <p className={styles['detail']}>{status}</p>
            ) : (
              <>
                <p className={styles['answer']}>{main}</p>
                <p className={styles['detail']}>{`${range} ${steep}`}</p>
                {answer?.hasGaps === true && <p className={styles['detail']}>{t('drawn.gaps')}</p>}
              </>
            )}
          </div>
          {main !== null && answer !== null && section !== undefined && (
            <>
              {isTable ? (
                <SectionTable section={section} heights={heights} />
              ) : (
                <SectionChart
                  section={section}
                  heights={heights}
                  along={answer}
                  label={`${main}. ${range} ${steep}`}
                  cursor={cursor}
                  onCursor={(station) => {
                    drawn.read(station / (section.groundMm.length - 1));
                  }}
                />
              )}
              {cursor !== null && (
                <p className={styles['detail']}>
                  {t('line.cursor', {
                    distance: metres(distanceMmAt(section, cursor)),
                    ground: ground === null ? '—' : heights.full(ground, 1),
                  })}
                </p>
              )}
              <p className={styles['detail']}>
                {t('drawn.approximate', {
                  cell: metres(section.cellMm, section.cellMm < 1000 ? 1 : 0),
                })}
              </p>
              <DataLine terrain={terrain} blockMode={null} />
            </>
          )}
        </>
      )}
    </section>
  );
}

/** The card of the drawn line whose heights are open. */
export function PathCard(props: TerrainToolsProps) {
  const { store } = drawnLinesOf(props.terrain);
  const open = useSyncExternalStore(store.subscribe, () => store.getState().open);
  return open === null ? null : (
    <Card key={`${String(open.id)} ${String(open.path)}`} {...props} open={open} />
  );
}
