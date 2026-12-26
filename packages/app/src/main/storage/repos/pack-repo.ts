/**
 * The `PackCatalogue` port over the catalogue database (M1 plan 2.4; DB-46).
 *
 * @remarks
 * Owns: `createSqlPackCatalogue`: the pages of the pack list, a pack's detail, the box query, and
 * where the pack of an item lies, which only main may know.
 * Does not own: writing the rows (`../indexers/`), the statements (`../queries/packs.ts`) or the port
 * (`@miltiadis/domain`).
 * Runs in: the database thread.
 *
 * SECURITY: `place` gives a path of the file system; it goes to main and never to the renderer.
 */
import { join } from 'node:path';
import {
  DataError,
  err,
  ok,
  PackManifestV1,
  toHex,
  type ItemId,
  type PackCatalogue,
  type PackDetail,
  type PackStatus,
  type PackSummary,
  type Result,
} from '@miltiadis/domain';
import * as z from 'zod/mini';
import type { SqlDriver } from '../driver.ts';
import { bindQuery } from '../queries/define-query.ts';
import {
  selectLayers,
  selectPack,
  selectPackPlace,
  selectPacksByName,
  selectPacksByRecent,
  selectPacksByUid,
  selectPacksMeeting,
  selectSources,
  type PackListRow,
} from '../queries/packs.ts';

/** The `rel_path` of a pack that is the library folder itself, as an `external` one is. */
export const AT_ROOT = '.';

/** The sources as `terrain_pack.sources_json` holds them. */
const Sources = z.array(PackManifestV1.shape.sources.def.element);

/** Where the pack of an item lies and what the catalogue says of it. */
export interface PackPlace {
  readonly rootId: number;
  /** `AT_ROOT` when the library folder is itself the pack. */
  readonly relPath: string;
  /** SECURITY: the absolute path of the pack folder; never sent or logged. */
  readonly folder: string;
  readonly status: PackStatus;
  /** An archive's digest was found wrong, which only reading every byte shows. */
  readonly damaged: boolean;
  readonly uid: string | null;
  readonly name: string;
}

/** The port, and what main needs besides it. */
export interface SqlPackCatalogue extends PackCatalogue {
  /** The pack of `item`, or `null` when the catalogue has no such item. */
  place(item: ItemId): PackPlace | null;
  /** Every item of the pack with this `uid`. */
  copiesOf(uid: string): PackSummary[];
}

function toSummary(row: PackListRow): PackSummary {
  const { min_lon_e7, min_lat_e7, max_lon_e7, max_lat_e7 } = row;
  // The table holds the four edges together or none of them.
  const extent =
    min_lon_e7 === null || min_lat_e7 === null || max_lon_e7 === null || max_lat_e7 === null
      ? null
      : {
          minLonE7: min_lon_e7,
          minLatE7: min_lat_e7,
          maxLonE7: max_lon_e7,
          maxLatE7: max_lat_e7,
        };
  return {
    item: row.item_pk,
    uid: row.uid,
    name: row.name,
    contentHash: row.content_hash === null ? null : toHex(row.content_hash),
    utmZone: row.utm_zone,
    finestCellMm: row.finest_cell_mm,
    verticalDatum: row.vertical_datum,
    licence: row.licence,
    bytes: row.bytes,
    extent,
    // Its manifest was read, or there would be no hash, and yet it has no zone.
    isOverview: row.content_hash !== null && row.utm_zone === null,
    status: row.status,
    modifiedAtMs: row.modified_at_ms,
  };
}

/** The answer of `read`, or `catalogue.failed` when the database refuses it. */
function answer<T>(read: () => Result<T, DataError>): Promise<Result<T, DataError>> {
  try {
    return Promise.resolve(read());
  } catch (cause) {
    return Promise.resolve(err(new DataError('catalogue.failed', {}, { cause })));
  }
}

/** The pack catalogue over `driver`. */
export function createSqlPackCatalogue(
  driver: SqlDriver,
  options: { readonly validateRows: boolean },
): SqlPackCatalogue {
  const { validateRows } = options;
  const byName = bindQuery(selectPacksByName, driver.prepare(selectPacksByName.sql), validateRows);
  const byRecent = bindQuery(
    selectPacksByRecent,
    driver.prepare(selectPacksByRecent.sql),
    validateRows,
  );
  const one = bindQuery(selectPack, driver.prepare(selectPack.sql), validateRows);
  const byUid = bindQuery(selectPacksByUid, driver.prepare(selectPacksByUid.sql), validateRows);
  const meeting = bindQuery(
    selectPacksMeeting,
    driver.prepare(selectPacksMeeting.sql),
    validateRows,
  );
  const layers = bindQuery(selectLayers, driver.prepare(selectLayers.sql), validateRows);
  const sources = bindQuery(selectSources, driver.prepare(selectSources.sql), validateRows);
  const places = bindQuery(selectPackPlace, driver.prepare(selectPackPlace.sql), validateRows);

  const detail = (row: PackListRow): PackDetail => {
    const stored = sources.get(row.item_pk);
    return {
      ...toSummary(row),
      layers: layers.all(row.item_pk).map((layer) => ({
        key: layer.layer_key,
        format: layer.format,
        cellMm: layer.cell_mm,
        path: layer.rel_path,
        bytes: layer.bytes,
        contentHash: toHex(layer.content_hash),
      })),
      sources: stored === undefined ? [] : Sources.parse(JSON.parse(stored.sources_json)),
    };
  };

  return {
    list: ({ sort, after, limit }) =>
      answer(() => {
        // One row more than asked says whether there is a next page.
        const rows =
          sort === 'name'
            ? byName.all(String(after?.key ?? ''), after?.item ?? 0, limit + 1)
            : byRecent.all(
                Number(after?.key ?? Number.MAX_SAFE_INTEGER),
                after?.item ?? Number.MAX_SAFE_INTEGER,
                limit + 1,
              );
        const page = rows.slice(0, limit);
        const last = page.at(-1);
        const next =
          rows.length > limit && last !== undefined
            ? {
                key: sort === 'name' ? last.sort_name : last.modified_at_ms,
                item: last.item_pk,
              }
            : null;
        return ok({ rows: page.map(toSummary), next });
      }),
    get: (item) =>
      answer(() => {
        const row = one.get(item);
        return row === undefined ? err(new DataError('pack.missing')) : ok(detail(row));
      }),
    intersecting: (extent) =>
      answer(() =>
        ok(
          meeting
            .all(extent.maxLonE7, extent.minLonE7, extent.maxLatE7, extent.minLatE7)
            .map(toSummary),
        ),
      ),
    place(item) {
      const row = places.get(item);
      if (row === undefined) return null;
      const { root_id, abs_path, rel_path, status, uid, name, problem } = row;
      const folder = rel_path === AT_ROOT ? abs_path : join(abs_path, rel_path);
      const damaged = status === 'invalid' && problem === 'hash';
      return { rootId: root_id, relPath: rel_path, folder, status, damaged, uid, name };
    },
    copiesOf: (uid) => byUid.all(uid).map(toSummary),
  };
}
