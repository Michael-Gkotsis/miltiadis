/**
 * The one project of the window: made once, on the pack that is on the map, and opened again at the start
 * (`docs/plans/map-projects.md`; `docs/progress/M2-structure.md` decision 3).
 *
 * @remarks
 * Owns: the list of the parts that a project saves, telling the project which pack is on the map, joining
 * what works on the map to it, opening the last project at the start, and the exchange of its drawings with
 * files of other map programs.
 * Does not own: the project (`entities/map-project`), the windows (`features/manage-projects`) or bringing
 * the pack of a project (`pack-of-project.ts`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
import { outputMarking } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import type { StoreApi } from 'zustand/vanilla';
import {
  createMapProject,
  GROUPS_PART,
  TITLE,
  type AnyProjectPart,
  type ProjectPack,
} from '@/entities/map-project/index.ts';
import { creditsOf, estimateNotices, type PackStore } from '@/entities/terrain-pack/index.ts';
import { createProjectWindows, type ProjectWindows } from '@/features/manage-projects/index.ts';
import {
  createDrawingExchange,
  drawingsAt,
  drawnThings,
  FILES,
  DRAWINGS_PART,
  measureSessionOf,
  placeOnLine,
  type DrawingExchange,
  type MeasureSession,
} from '@/features/measure/index.ts';
import {
  createMapSheets,
  createPlacing,
  SHEETS_PART,
  type MapSheets,
  type Placing,
} from '@/features/map-sheets/index.ts';
import {
  createNamedViews,
  keepPresentView,
  MAP_PART,
  type NamedViews,
} from '@/features/named-views/index.ts';
import {
  createPictures,
  createSaving,
  createStudio,
  marksOfVideos,
  STUDIO_PART,
  type Pictures,
  type Saving,
  type Studio,
  type StudioThing,
} from '@/features/studio/index.ts';
import { momentOnMapOf } from '@/entities/moment/index.ts';
import { openPackOf } from '@/features/open-pack/index.ts';
import { OUTLINES, regionOf } from '@/features/region-packs/index.ts';
import { createPrintSession, PRINT_PART, type PrintSession } from '@/features/print-map/index.ts';
import {
  analysisOnMap,
  areasOf,
  createAnswerChanges,
  drawnLinesOf,
  followTools,
  keepInProject,
  keepQuestions,
  KEPT_PART,
  profileBesideAt,
  slopeLayerOf,
  turnedOf,
  terrainToolsOf,
  thingsKept,
  toolsAt,
  type AnswerChanges,
  type KeptThing,
  type TerrainTools,
  type ToolsInVideo,
} from '@/features/terrain-tools/index.ts';
import { followLayersOfVideo, layersAt } from '@/features/toggle-layers/index.ts';
import {
  createIpcDrawings,
  createIpcPrint,
  createIpcProjects,
  createIpcSheets,
  type Api,
} from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { haveBlocks, metresPerPixelAt, type OverlayData } from '@/shared/map-adapter/index.ts';
import {
  readInWorker,
  terrainOpened,
  writeInWorker,
  type TerrainClient,
} from '@/shared/worker-client/index.ts';
import { gridForPicture } from '@/widgets/map-canvas/index.ts';
import type { MapHost } from '../map-host/host-store.ts';
import { followProject, type PackOfProject } from './pack-of-project.ts';
import { videoLayers } from './video-layers.ts';

/** The outlines of the packs are for the screen: a picture or a print shows none. */
const NO_OUTLINES = [
  [OUTLINES, { type: 'FeatureCollection', features: [] }],
] as const satisfies readonly (readonly [string, OverlayData])[];

/** What a project saves beside its name, its marking and its pack. A feature adds its part here. */
const PARTS: readonly AnyProjectPart[] = [
  MAP_PART,
  GROUPS_PART,
  DRAWINGS_PART,
  KEPT_PART,
  STUDIO_PART,
  PRINT_PART,
  SHEETS_PART,
];

/** What the project of the window works with. */
export interface ProjectDeps {
  readonly api: Api;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly host: Pick<MapHost, 'store'>;
  readonly i18n: I18n;
}

/** The project and what is done with it as a whole. */
export interface WindowProject {
  readonly windows: ProjectWindows;
  /** Its drawings, for and from other map programs. */
  readonly exchange: DrawingExchange;
  /** Its map on paper. */
  readonly print: PrintSession;
  /** Views of its map with a name. */
  readonly views: NamedViews;
  /** The map sheets that it shows over the pack. */
  readonly sheets: MapSheets;
  /** The window that makes one. */
  readonly placing: Placing;
  /** What its marking is now; empty for none. */
  readonly markingOf: () => string;
  /** What another pack than its own changed of its answers. */
  readonly answers: StoreApi<AnswerChanges>;
  readonly pack: PackOfProject;
  /** Pictures of the map as files. */
  readonly pictures: Pictures;
  /** Videos of the map. */
  readonly studio: Studio;
  readonly saving: Saving;
}

/** A kept one as the studio lists it: green where it says what is seen. */
const studioThingOf = ({ kind, ...thing }: KeptThing): StudioThing => ({
  ...thing,
  color: kind === 'profile' ? 'var(--map-drawing)' : 'var(--map-seen)',
  rings: 0,
  hasFill: false,
  hasLabel: false,
  on: null,
});

/** Makes the project for as long as the application runs, and opens the last one. */
export function startProject({ api, packs, terrain, host, i18n }: ProjectDeps): WindowProject {
  const projects = createIpcProjects();
  const project = createMapProject(projects, PARTS);
  const windows = createProjectWindows(projects, project);

  const packOnMap = (): ProjectPack => {
    const { pack, patches } = packs.store.getState();
    return (
      pack && {
        id: pack.manifest.id,
        name: pack.manifest.name,
        contentHash: pack.manifest.contentHash,
        patches: patches.map(({ contentHash }) => contentHash),
      }
    );
  };
  const followPack = (): void => {
    project.setPack(packOnMap());
  };
  packs.store.subscribe(followPack);
  followPack();

  const sheetCalls = createIpcSheets();
  const sheets = createMapSheets({ document: project.document, packs, api: sheetCalls });
  const placing = createPlacing({ api: sheetCalls, packs, sheets });
  const creditsNow = (): readonly string[] => {
    // What was only estimated is said on everything that leaves the application.
    const estimates = estimateNotices(i18n, packs.store.getState());
    return [...new Set([...estimates, ...creditsOf(packs.store.getState()), ...sheets.sources()])];
  };
  /** The marking of what shows the map: that of the project with those of the sheets on it. */
  const markingNow = (): string | null => {
    const own = project.document.get(TITLE).marking.trim();
    return outputMarking([own, ...sheets.markings()].filter((each) => each !== '').join(' · '));
  };

  const answers = createAnswerChanges();
  /** Joins what works on the map to the project, once there is a map. */
  let session: MeasureSession | null = null;
  let tools: TerrainTools | null = null;
  let inVideo: ToolsInVideo | null = null;
  const join = (): void => {
    const { map } = host.store.getState();
    if (session !== null || map === null) return;
    sheets.follow(map);
    // First of all: the drawings of a session that was made without the project would not be saved.
    session = measureSessionOf(map, api.settings, project.document);
    const { drawings } = session;
    const sayPack = (): void => {
      const { pack } = packs.store.getState();
      if (pack !== null) drawings.setPack(pack.manifest.contentHash);
    };
    packs.store.subscribe(sayPack);
    sayPack();
    tools = terrainToolsOf(map, terrain, api.settings);
    inVideo = { store: tools.store, turned: turnedOf(tools, terrain) };
    keepInProject(tools, terrain, project, packOnMap, answers);
    const areas = areasOf(map, terrain, api.settings);
    keepQuestions(areas, tools, drawnLinesOf(terrain), project);
    followTools(map, terrain, api.settings, i18n);
    followLayersOfVideo(map);
    const { packChanged } = keepPresentView(
      map,
      project,
      () => packOnMap()?.id ?? null,
      () => momentOnMapOf(map).getState().moment !== null,
    );
    // The map put the new pack in view before, because it was made before the project joined it.
    packs.store.subscribe(packChanged);
  };
  host.store.subscribe(join);
  join();

  const exchange = createDrawingExchange({
    drawingsOf: () => session?.drawings ?? null,
    keepVersion: async () => {
      const saved = await project.flush();
      if (saved.ok && project.store.getState().uid !== null) await projects.keepVersion(null);
    },
    files: createIpcDrawings(),
    saves: api.export,
    worker: { read: readInWorker, write: writeInWorker },
  });

  const mapSettings = mapSettingsOf(api.settings);
  const region = regionOf({ api, packs });
  const print = createPrintSession({
    document: project.document,
    packs,
    settings: mapSettings,
    print: createIpcPrint(),
    mapNow: () => host.store.getState().map,
    creditsNow,
    markingNow,
    drawings: (i18n, metresPerPx) =>
      session === null
        ? {}
        : Object.fromEntries([
            ...drawingsAt(session, mapSettings, i18n, null, metresPerPx),
            ...NO_OUTLINES,
          ]),
    cover: region.cover,
    leftOut: (view) => region.leftOut(view).map(({ name }) => name),
    analysis: (map) => analysisOnMap(map, terrain, api.settings),
    onOtherProject: (heard) => {
      project.store.subscribe(({ openings }, before) => {
        if (openings !== before.openings) heard();
      });
    },
  });

  const pack = followProject(project, openPackOf(api, packs));
  windows.guardClosing();
  void windows.openLast();
  const views = createNamedViews(project.document, () => host.store.getState().map);
  const mapNow = () => host.store.getState().map;
  const gridFor: Parameters<typeof createPictures>[0]['overlaysFor'] = (pose, size) =>
    gridForPicture(pose, size, mapSettings.store.getState().system);
  /** What is made anew for a picture: the grid for its view, and the drawings in the colours of pictures. */
  const overlaysFor: typeof gridFor = (pose, size) => {
    const metresPerPx = metresPerPixelAt(pose.center.latDeg, pose.zoom);
    const drawn = session && drawingsAt(session, mapSettings, i18n, null, metresPerPx);
    return new Map([...gridFor(pose, size), ...(drawn ?? []), ...NO_OUTLINES]);
  };
  const holdFor: Parameters<typeof createPictures>[0]['hold'] = (viewsOf) => {
    const map = mapNow();
    let found: ReturnType<typeof viewsOf> | null = null;
    const views = () => (found ??= viewsOf());
    const slopes = map && slopeLayerOf(map, terrain).hold(views);
    let isHeld = true;
    let letGoOfPacks: (() => void) | null = null;
    return {
      async ready() {
        // While the heights open, the tools have nothing to work out and would be ready at once.
        await terrainOpened(terrain);
        await tools?.settled();
        await inVideo?.turned.settled();
        await slopes?.ready();
        const letGo = await region.cover(views());
        if (isHeld) letGoOfPacks = letGo;
        else letGo();
      },
      release() {
        isHeld = false;
        letGoOfPacks?.();
        slopes?.release();
      },
    };
  };
  const pictures = createPictures({
    mapNow,
    hold: holdFor,
    overlaysFor,
    creditsNow,
    markingNow,
    saves: api.export,
  });

  /** The things that were listed last: the same until what is shown or the language changes. */
  let listed: { of: readonly unknown[]; things: readonly StudioThing[] } | null = null;
  const things = (): readonly StudioThing[] => {
    const now = session?.store.getState();
    const kept = tools?.store.getState().kept;
    const of = [now?.committed, now?.groups, now?.onlyIds, kept, i18n.language];
    if (listed === null || of.some((each, i) => each !== listed?.of[i])) {
      listed = {
        of,
        things: [
          ...(session === null ? [] : drawnThings(session, i18n)),
          ...(tools === null ? [] : thingsKept(tools, i18n).map(studioThingOf)),
        ],
      };
    }
    return listed.things;
  };
  const scene: Parameters<typeof createStudio>[0]['scene'] = {
    overlaysAt: (moment, metresPerPx) =>
      new Map([
        ...(session === null ? [] : drawingsAt(session, mapSettings, i18n, moment, metresPerPx)),
        ...(inVideo === null
          ? []
          : toolsAt(inVideo, api.settings, i18n, moment, moment.view.is3d).overlays),
      ]),
    restAt: (moment) => ({
      groups: layersAt(moment),
      ...(inVideo === null
        ? { air: [], shareOf: () => ({ opacity: 1, reachMm: null }) }
        : toolsAt(inVideo, api.settings, i18n, moment, moment.view.is3d)),
    }),
    chartAt: (moment) => inVideo && profileBesideAt(inVideo, api.settings, i18n, moment),
    onChart: (heard) => {
      const stops = [tools?.store.subscribe(heard), inVideo?.turned.onAnswer(heard)];
      return () => {
        for (const stop of stops) stop?.();
      };
    },
    ready: async (moment) => {
      if (inVideo !== null) await inVideo.turned.ready(inVideo.store.getState().kept, moment);
    },
    hold: holdFor,
    placeOn: (id, share) => session && placeOnLine(session, id, share),
    gridFor,
  };
  const studio = createStudio({
    document: project.document,
    mapNow,
    scene,
    things,
    layers: () => {
      const { system, hasObjects } = mapSettings.store.getState();
      const onMap = packs.store.getState();
      const { pack: open, beside } = onMap;
      const hasBlocks = hasObjects && haveBlocks(open === null ? [] : [open, ...beside]);
      return videoLayers(
        { manifest: onMap.pack?.manifest, system, hasBlocks, hasSheets: sheets.isAnyShown() },
        i18n,
      );
    },
    paints: FILES.paints,
    marksOf: marksOfVideos(i18n, creditsNow, markingNow),
  });
  const saving = createSaving({ studio, mapNow, scene, saves: api.export });
  const markingOf = (): string => project.document.get(TITLE).marking;
  return {
    windows,
    exchange,
    print,
    views,
    sheets,
    placing,
    markingOf,
    answers,
    pack,
    pictures,
    studio,
    saving,
  };
}
