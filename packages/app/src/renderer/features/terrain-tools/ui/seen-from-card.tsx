/**
 * Which parts of a drawn line are seen from a place (M2 plan, T62).
 *
 * @remarks
 * Owns: the words, the lengths and the graph of it, and its marks on the map.
 * Does not own: the answer (`../model/seen-from.ts`), painting the graph (`../lib/paint-section.ts`) or the
 * line itself (`features/measure`).
 * Runs in: Electron renderer.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useHeights } from '@/entities/height-origin/index.ts';
import { useKindWord } from '@/entities/ground/index.ts';
import type { GeoJsonOverlay } from '@/shared/map-adapter/index.ts';
import { Button, Slider } from '@/shared/ui/index.ts';
import { lengthText } from '../lib/length-text.ts';
import { titleOf } from '../lib/names.ts';
import { seenFeaturesOf, seenLayers } from '../lib/seen-overlay.ts';
import { SEEN_CLASSES, seenLengthsOf } from '../lib/seen-runs.ts';
import { distanceMmAt, stationAt } from '../lib/section.ts';
import { MOST_REACH_M } from '../model/answers.ts';
import { areasOf } from '../model/areas.ts';
import type { OpenPath } from '../model/drawn-lines.ts';
import { LINE_LOOKS, lineLabels } from '../model/analysis-words.ts';
import type { SeenFromState } from '../model/seen-from.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { useLineName } from './along-controls.tsx';
import { BlockSwitch } from './block-switch.tsx';
import { CardHeader } from './card-header.tsx';
import { DataLine } from './data-line.tsx';
import { SectionChart } from './section-chart.tsx';
import { Swatch } from './swatch.tsx';
import styles from './terrain-tools.module.css';
import type { AnswerCardProps, TerrainToolsProps } from './tool-props.ts';
import { useFold } from './use-fold.ts';
import { useLength, useMetres } from './use-metres.ts';
import { useNames } from './use-names.ts';

/** Lines and marks of the answer on the map, as long as the card is there. */
function useMarks(
  { map }: Pick<TerrainToolsProps, 'map'>,
  { answer, eye }: SeenFromState,
  eyeName: string,
  cursor: number | null,
): void {
  const overlay = useRef<GeoJsonOverlay | null>(null);
  useEffect(() => {
    const made = map.createGeoJsonOverlay('seen-from', 'analysis', seenLayers);
    overlay.current = made;
    return () => {
      overlay.current = null;
      made.remove();
    };
  }, [map]);
  useEffect(() => {
    const places = answer?.path.places ?? [];
    overlay.current?.setData(
      seenFeaturesOf({
        places,
        runs: answer?.runs ?? [],
        eye: eye === null ? null : { at: eye.at, name: eyeName },
        read: cursor === null ? null : (places[cursor] ?? null),
      }),
    );
  }, [answer, eye, eyeName, cursor]);
}

function Card({
  state,
  line,
  ...props
}: AnswerCardProps & { readonly state: SeenFromState; readonly line: OpenPath }) {
  const { map, terrain, api } = props;
  const { t, i18n } = useTranslation('terrain-tools');
  const locale = i18n.language;
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ seenFrom }] = useState(() => areasOf(map, terrain, api.settings));
  const { kept, isPicking } = useSyncExternalStore(tools.store.subscribe, tools.store.getState);
  const { observerMm, targetMm, blockMode } = useSyncExternalStore(
    tools.settings.store.subscribe,
    tools.settings.store.getState,
  );
  const { answer, eye, problem } = state;
  const words = useNames();
  const kindWord = useKindWord();
  const metres = useMetres();
  const heightOf = (mm: number): string => metres(mm, mm % 1000 === 0 ? 0 : 1);
  const lengthOf = useLength();
  const heights = useHeights(api.settings);
  const fold = useFold(map, 'seenFrom', true, null);
  const lineName = useLineName(terrain, line);
  const [width, setWidth] = useState(0);
  const [read, setRead] = useState<number | null>(null);

  const section = answer?.path.section ?? null;
  const cursor = section === null || read === null ? null : stationAt(section, read);
  const from = kept.find(({ id }) => id === eye?.keptId);
  const placeName = from === undefined ? null : titleOf(from, words);
  useMarks(props, state, placeName ?? t('seenFrom.eye'), cursor);

  const marks = useMemo(
    () => ({
      heights,
      metres: (value: number) => lengthText(t, locale, value),
      along: { stops: answer?.path.stops ?? [], steepest: null },
      grades: null,
      part: null,
      runs: [],
      kind: kindWord,
      seen: answer?.runs ?? [],
    }),
    [answer, heights, kindWord, t, locale],
  );
  const labels = lineLabels(t);
  const lengths = seenLengthsOf(answer?.runs ?? [], section?.lengthMm ?? 0);
  const title =
    eye === null
      ? t('seenFrom.untitled', { line: lineName })
      : t('seenFrom.title', { line: lineName, place: placeName ?? t('seenFrom.place') });
  const status = isPicking
    ? t('seenFrom.tap')
    : problem === 'outside'
      ? t('problems.outside')
      : problem === 'far'
        ? t('seenFrom.far', { km: MOST_REACH_M / 1000 })
        : problem !== null
          ? t('problems.failed')
          : answer === null
            ? t('overview.working')
            : '';
  const last = (answer?.classes.length ?? 1) - 1;
  const goTo = (part: number): void => {
    const at = answer?.path.places[Math.round(part * last)];
    if (at !== undefined) map.camera.flyTo(at);
  };
  return (
    <section
      className={`${styles['card'] ?? ''} ${styles['wide'] ?? ''}`}
      data-folded={fold.isFolded || undefined}
      aria-label={title}
    >
      <CardHeader
        title={title}
        fold={fold}
        brief={
          section === null
            ? status
            : t('seenFrom.brief', {
                seen: lengthOf(lengths.seen),
                length: lengthOf(section.lengthMm),
              })
        }
        closeLabel={t('seenFrom.close')}
        onClose={() => {
          if (isPicking) tools.putPicked(null);
          seenFrom.close();
        }}
      >
        <Button
          variant="ghost"
          onPress={() => {
            if (isPicking) tools.putPicked(null);
            else seenFrom.choosePlace(line);
            map.focus();
          }}
        >
          {isPicking ? t('seenFrom.cancel') : t('seenFrom.choose')}
        </Button>
      </CardHeader>
      {fold.isFolded ? null : (
        <>
          {problem === 'outside' && eye !== null && props.wayOn([eye.at])}
          <p className={styles['detail']} role="status">
            {status}
          </p>
          {answer !== null && section !== null && (
            <>
              <SectionChart
                settings={api.settings}
                section={section}
                marks={marks}
                label={t(
                  lengths.probablyHidden > 0 ? 'seenFrom.chartEstimated' : 'seenFrom.chart',
                  {
                    seen: lengthOf(lengths.seen),
                    uncertain: lengthOf(lengths.uncertain),
                    probably: lengthOf(lengths.probablyHidden),
                    hidden: lengthOf(lengths.hidden),
                  },
                )}
                cursor={cursor}
                isTrueScale={false}
                width={width}
                onWidth={setWidth}
                onRead={setRead}
                onPress={goTo}
              />
              <Slider
                label={t('seenFrom.slider')}
                value={cursor ?? 0}
                min={0}
                max={last}
                valueText={t('seenFrom.read', {
                  at: lengthOf(distanceMmAt(section, cursor ?? 0)),
                  class: labels[answer.classes[cursor ?? 0] ?? 'unknown'],
                })}
                onChange={(station) => {
                  setRead(station / Math.max(1, last));
                }}
              />
              <ul className={styles['slopes']} aria-label={t('seenFrom.legend')}>
                {SEEN_CLASSES.map((id) =>
                  (id === 'unknown' || id === 'probablyHidden') && lengths[id] === 0 ? null : (
                    <li key={id}>
                      <Swatch look={LINE_LOOKS[id]} />
                      {t('seenFrom.of', { class: labels[id], length: lengthOf(lengths[id]) })}
                    </li>
                  ),
                )}
              </ul>
              <p className={styles['detail']}>
                {t('seenFrom.heights', {
                  eye: heightOf(observerMm),
                  target: heightOf(targetMm),
                })}
              </p>
              <DataLine terrain={terrain} blockMode={blockMode} />
              <BlockSwitch terrain={terrain} settings={tools.settings} isOfArea doesWarn />
            </>
          )}
        </>
      )}
    </section>
  );
}

/** The card of the line that is looked at; nothing while there is none. */
export function SeenFromCard(props: AnswerCardProps) {
  const { map, terrain, api } = props;
  const [{ seenFrom }] = useState(() => areasOf(map, terrain, api.settings));
  const state = useSyncExternalStore(seenFrom.store.subscribe, seenFrom.store.getState);
  return state.line === null ? null : (
    <Card
      key={`${String(state.line.id)} ${String(state.line.path)}`}
      {...props}
      state={state}
      line={state.line}
    />
  );
}
