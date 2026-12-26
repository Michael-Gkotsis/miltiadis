/**
 * The `PackCatalogue` port: the terrain packs that the library knows (M1 plan 2.4, 7.1; DB-46).
 *
 * @remarks
 * Owns: the port, the rows it returns and the cursor of its pages.
 * Does not own: any adapter. The SQL adapter lives in `app` main, the IPC adapter in the renderer
 * (`shared/api`) and the in-memory adapter in `../testing/memory-pack-catalogue.ts`. Nor opening a
 * pack: a catalogue row says what is on disk, and main opens it by its id.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Ports and adapters (STD-PAT-06). Every adapter must pass the one port suite
 * (`checkPackCatalogueContract`).
 *
 * No row holds a path: a pack is named by the id that the catalogue issued. An id is good for this
 * catalogue only, and a rebuilt catalogue numbers anew, so what is remembered across sessions is the
 * pack's `uid` and content hash.
 */
import type { DataError } from '../core/errors.ts';
import type { Result } from '../core/result.ts';
import type { PackManifest } from '../schemas/pack-manifest-v4.ts';
import type { PackManifestAsV1 } from '../schemas/pack-manifest.ts';

/** A catalogue item: a positive whole number that says nothing else. */
export type ItemId = number;

/**
 * What the last look at a pack's files found: `ok`; `missing` (not where it was); `invalid` (a file
 * is absent, or not what the manifest says); `newer_schema` (made for a later application).
 */
export type PackStatus = 'ok' | 'missing' | 'invalid' | 'newer_schema';

/** A WGS 84 box in degrees times 10^7, rounded outward. It does not cross the antimeridian. */
export interface ExtentE7 {
  readonly minLonE7: number;
  readonly minLatE7: number;
  readonly maxLonE7: number;
  readonly maxLatE7: number;
}

/**
 * One row of the pack list. Everything that is read from the manifest is `null` for a pack of
 * status `newer_schema`, whose manifest this application cannot read.
 */
export interface PackSummary {
  readonly item: ItemId;
  /** The manifest's `id`, stable across rebuilds; copies of one pack share it. */
  readonly uid: string | null;
  /** The pack's name; the folder's name when the manifest cannot be read. */
  readonly name: string;
  /** 64 hexadecimal digits. */
  readonly contentHash: string | null;
  readonly utmZone: number | null;
  readonly finestCellMm: number | null;
  readonly verticalDatum: string | null;
  readonly licence: string | null;
  /** The size of the pack's archives, in bytes. */
  readonly bytes: number;
  readonly extent: ExtentE7 | null;
  /** A coarse map of a region, drawn under the packs: nobody works in it, and it has no zone, cell or datum. */
  readonly isOverview: boolean;
  readonly status: PackStatus;
  /** When the manifest was last written, wall clock, Unix epoch milliseconds. */
  readonly modifiedAtMs: number;
}

/** One layer of a pack as the catalogue holds it. */
export interface PackDetailLayer {
  /** `basemap`, `contours`, `elevation` or `imagery`; `grid.<layer>` for a file of the analysis grid. */
  readonly key: string;
  readonly format: 'pmtiles' | 'gridstore';
  /** The finest source cell behind a raster layer, in millimetres. */
  readonly cellMm: number | null;
  /** The file's path inside the pack folder, with `/`. */
  readonly path: string;
  readonly bytes: number;
  /** 64 hexadecimal digits. */
  readonly contentHash: string;
}

/** A row with the layers, in order of their key, and the sources of the manifest. */
export interface PackDetail extends PackSummary {
  readonly layers: readonly PackDetailLayer[];
  readonly sources: PackManifestAsV1['sources'];
}

/** `recent`: the latest written first. `name`: by folded name. Ties end in the item id. */
export type PackSort = 'recent' | 'name';

/** Where a page ended: the sort key of its last row (folded name, or time) and its id. */
export interface PackCursor {
  readonly key: string | number;
  readonly item: ItemId;
}

/** A call that fails: `pack.missing` for an id the catalogue does not hold, or `catalogue.failed`. */
export type CatalogueError = DataError;

/** The terrain packs of the library. */
export interface PackCatalogue {
  /** At most `limit` (1 to 200) rows after `after`; `next` is null when there are no more. */
  list(query: {
    readonly sort: PackSort;
    readonly after?: PackCursor | undefined;
    readonly limit: number;
  }): Promise<
    Result<
      { readonly rows: readonly PackSummary[]; readonly next: PackCursor | null },
      CatalogueError
    >
  >;
  get(item: ItemId): Promise<Result<PackDetail, CatalogueError>>;
  /** Every pack whose box meets `extent`, edges included, in the order of `name`. */
  intersecting(extent: ExtentE7): Promise<Result<readonly PackSummary[], CatalogueError>>;
}

/**
 * The sources of a manifest as the catalogue keeps them, which `get` reads back: what version 1 of the
 * manifest says of a source. The errors and cells of version 2 stay in the manifest.
 */
export const catalogueSources = (sources: PackManifest['sources']): PackDetail['sources'] =>
  sources.map(({ id, title, role, licence, attribution, acquiredOn, fileSha256 }) => ({
    id,
    title,
    role,
    licence,
    attribution,
    acquiredOn,
    fileSha256,
  }));
