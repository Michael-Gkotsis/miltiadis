/**
 * Puts what the terrain tools have on the map, whatever else stands on the page (M2 plan 8, T31, T105).
 *
 * @remarks
 * Owns: the overlay with the lines, the places and what is kept, the lines in the air of the raised ground, and
 * how much of each view and of the slopes is there while a video is shown; `toolsAt` and `profileBesideAt`: the same for one
 * frame of a video.
 * Does not own: what is drawn (`things-on-map.ts`), its features (`../lib`) or the answers (`terrain-tools.ts`).
 * Runs in: Electron renderer.
 */
import type { Settings } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { heightOriginOf, heightsOf, type Heights } from '@/entities/height-origin/index.ts';
import { isSameOnMap, momentOnMapOf, type Moment } from '@/entities/moment/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { AirLine, MapAdapter, OverlayData, ShareOf } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { airLinesOf, hitOf } from '../lib/air.ts';
import { arcsBeyond } from '../lib/edge.ts';
import { lengthText } from '../lib/length-text.ts';
import { nameWordsOf } from '../lib/names.ts';
import { featuresOf, toolLayers, type Drawn } from '../lib/overlay.ts';
import { areasOf } from './areas.ts';
import { drawnLinesOf } from './drawn-lines.ts';
import { terrainToolsOf, type TerrainTools } from './terrain-tools.ts';
import { slopeLayerOf } from './slope-layer.ts';
import {
  drawnAt,
  drawnNow,
  hasSlopes,
  keptThings,
  profileAt,
  shareAt,
  type KeptThing,
  type ProfileShown,
} from './things-on-map.ts';
import { turnedOf, type Turned } from './turned.ts';

/** The id of the overlay. */
const TOOLS = 'terrain-tools';

const heightsNow = (settings: Settings, i18n: I18n): Heights =>
  heightsOf(
    heightOriginOf(settings).store.getState(),
    i18n.getFixedT(null, 'height-origin'),
    i18n.language,
  );

/** On the raised ground the height at which a line meets it is written beside the place. */
function withHit(each: Drawn, settings: Settings, i18n: I18n): Drawn {
  const hit = hitOf(each);
  if (hit === null) return each;
  const t = i18n.getFixedT(null, 'terrain-tools');
  const heights = heightsNow(settings, i18n);
  const metres = (mm: number): string =>
    t('metres', { value: formatMeasure(i18n.language, mm / 1000) });
  const { heightMm, distanceMm, requiredMm } = hit;
  const far = { distance: metres(distanceMm), place: each.names.a };
  return {
    ...each,
    ...(heightMm === null
      ? {}
      : { hitLabel: t('air.hit', { height: heights.short(heightMm), ...far }) }),
    ...(requiredMm === null ? {} : { mastLabel: t('air.mast', { height: metres(requiredMm) }) }),
  };
}

/** The tools, and the answers for what a video changes of them. */
export interface ToolsInVideo extends Pick<TerrainTools, 'store'> {
  readonly turned: Turned;
}

export interface ToolsAt {
  /** By the ids of the overlays. */
  readonly overlays: ReadonlyMap<string, OverlayData>;
  /** On raised ground only. */
  readonly air: readonly AirLine[];
  readonly shareOf: ShareOf;
}

/** What is kept as `moment` shows it, on raised or on flat ground. */
export function toolsAt(
  { store, turned }: ToolsInVideo,
  settings: Settings,
  i18n: I18n,
  moment: Moment,
  isRaised: boolean,
): ToolsAt {
  const t = i18n.getFixedT(null, 'terrain-tools');
  const state = store.getState();
  const length = (mm: number): string => lengthText(t, i18n.language, mm / 1000);
  const drawn = drawnAt(state, nameWordsOf(t), moment, length, turned);
  const all = isRaised ? drawn.map((each) => withHit(each, settings, i18n)) : drawn;
  return {
    overlays: new Map([[TOOLS, featuresOf(all)]]),
    air: isRaised ? all.flatMap(airLinesOf) : [],
    shareOf: shareAt(state, moment),
  };
}

/** A profile beside the map, and how its heights and its length read. */
export interface ProfileBeside extends Omit<ProfileShown, 'lengthMm'> {
  readonly heightText: (mm: number) => string;
  readonly length: string;
}

/** The kept profile that `moment` shows beside the map; null for none. */
export function profileBesideAt(
  { store, turned }: ToolsInVideo,
  settings: Settings,
  i18n: I18n,
  moment: Moment,
): ProfileBeside | null {
  const t = i18n.getFixedT(null, 'terrain-tools');
  const profile = profileAt(store.getState(), nameWordsOf(t), moment, turned);
  if (profile === null) return null;
  const { lengthMm, ...shown } = profile;
  const heights = heightsNow(settings, i18n);
  return {
    ...shown,
    heightText: (mm) => heights.short(mm),
    length: lengthText(t, i18n.language, lengthMm / 1000),
  };
}

/** What is kept, as the studio lists it. */
export const thingsKept = (
  { store }: Pick<TerrainTools, 'store'>,
  i18n: I18n,
): readonly KeptThing[] =>
  keptThings(store.getState(), nameWordsOf(i18n.getFixedT(null, 'terrain-tools')));

/** Follows the tools of `map` for as long as it lives. */
export function followTools(
  map: MapAdapter,
  terrain: TerrainClient,
  settings: Settings,
  i18n: I18n,
): void {
  const tools = terrainToolsOf(map, terrain, settings);
  const { overview } = areasOf(map, terrain, settings);
  const slopes = slopeLayerOf(map, terrain);
  const turned = turnedOf(tools, terrain);
  const at = momentOnMapOf(map);
  const overlay = map.createGeoJsonOverlay(TOOLS, 'analysis', toolLayers);

  /** How far along its line the eye is; null while it is on none. */
  const eyeOnLine = (): string | null => {
    const { open } = overview.store.getState();
    if (open?.kind !== 'along' || open.isWhole) return null;
    const { id, path } = open.line;
    const found = drawnLinesOf(terrain).store.getState().answers.get(id)?.[path];
    if (typeof found !== 'object') return null;
    const t = i18n.getFixedT(null, 'terrain-tools');
    return lengthText(t, i18n.language, (found.section.lengthMm * open.part) / 1000);
  };
  /** What the edge of the open pack leaves out of the view that shows. */
  const beyondEdge = ({ places, view }: ReturnType<typeof tools.store.getState>) => {
    const ground = terrain.store.getState();
    if (places.observer === null || view === null || ground.status !== 'ready') return [];
    return arcsBeyond(ground.frame, places.observer, tools.settings.store.getState().radiusM);
  };
  const draw = (): void => {
    const { moment } = at.getState();
    const isRaised = map.relief.get() !== null;
    if (moment !== null) {
      const { overlays, air, shareOf } = toolsAt(
        { store: tools.store, turned },
        settings,
        i18n,
        moment,
        isRaised,
      );
      turned.ask(tools.store.getState().kept, moment);
      const data = overlays.get(TOOLS);
      if (data !== undefined) overlay.setData(data);
      map.air.setLines(air);
      map.analysis.setShares(shareOf);
      return;
    }
    const areSeveral = overview.store.getState().open?.kind === 'several';
    const words = nameWordsOf(i18n.getFixedT(null, 'terrain-tools'));
    const state = tools.store.getState();
    const drawn = drawnNow(state, words, areSeveral, eyeOnLine(), beyondEdge(state));
    const all = isRaised ? drawn.map((each) => withHit(each, settings, i18n)) : drawn;
    overlay.setData(featuresOf(all));
    map.air.setLines(isRaised ? all.flatMap(airLinesOf) : []);
    map.analysis.setShares(null);
  };
  draw();
  tools.store.subscribe(draw);
  turned.onAnswer(draw);
  overview.store.subscribe(({ open }, before) => {
    if (open?.kind !== before.open?.kind) draw();
  });
  at.subscribe(({ moment }, before) => {
    if (isSameOnMap(moment, before.moment)) return;
    slopes.setInVideo(hasSlopes(moment));
    // Its card takes the single views off the map, and a video is of those.
    const isSeveral = overview.store.getState().open?.kind === 'several';
    if (before.moment === null && isSeveral) overview.close();
    draw();
  });
  heightOriginOf(settings).store.subscribe(draw);
  map.relief.onChange(draw);
  i18n.on('languageChanged', draw);
}
