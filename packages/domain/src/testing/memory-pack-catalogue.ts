/**
 * The in-memory `PackCatalogue` adapter for tests and development tools (M1 plan 2.4).
 *
 * @remarks
 * Owns: `createMemoryPackCatalogue`, over a fixed set of packs.
 * Does not own: the port (`../ports/pack-catalogue.ts`), the SQL and IPC adapters (`app`) or the fold
 * of a name, which the caller gives: it is locale work, which an engine does not do.
 * Runs in: every runtime. No DOM, no Node imports. Never used in production code.
 *
 * Pattern: Ports and adapters (STD-PAT-06).
 */
import { DataError } from '../core/errors.ts';
import { err, ok } from '../core/result.ts';
import type { ExtentE7, PackCatalogue, PackDetail, PackSummary } from '../ports/pack-catalogue.ts';

/** The row of a detail: the detail without its layers and sources. */
export function toPackSummary(pack: PackDetail): PackSummary {
  return {
    item: pack.item,
    uid: pack.uid,
    name: pack.name,
    contentHash: pack.contentHash,
    utmZone: pack.utmZone,
    finestCellMm: pack.finestCellMm,
    verticalDatum: pack.verticalDatum,
    licence: pack.licence,
    bytes: pack.bytes,
    extent: pack.extent,
    isOverview: pack.isOverview,
    status: pack.status,
    modifiedAtMs: pack.modifiedAtMs,
  };
}

/** Whether two boxes meet, edges included. */
function meets(a: ExtentE7, b: ExtentE7): boolean {
  return (
    a.minLonE7 <= b.maxLonE7 &&
    a.maxLonE7 >= b.minLonE7 &&
    a.minLatE7 <= b.maxLatE7 &&
    a.maxLatE7 >= b.minLatE7
  );
}

/** The order of two sort keys of one kind. */
function order(a: string | number, b: string | number): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** A catalogue that holds `packs`; `sortName` folds a name as `item.sort_name` holds it. */
export function createMemoryPackCatalogue(
  packs: readonly PackDetail[],
  sortName: (name: string) => string,
): PackCatalogue {
  const byName = (a: PackSummary, b: PackSummary): number =>
    order(sortName(a.name), sortName(b.name)) || a.item - b.item;
  const byRecent = (a: PackSummary, b: PackSummary): number =>
    b.modifiedAtMs - a.modifiedAtMs || b.item - a.item;
  const rows = packs.map(toPackSummary);

  return {
    list({ sort, after, limit }) {
      const compare = sort === 'name' ? byName : byRecent;
      const keyOf = (row: PackSummary): string | number =>
        sort === 'name' ? sortName(row.name) : row.modifiedAtMs;
      const past = (row: PackSummary): boolean => {
        if (after === undefined) return true;
        const byKey = order(keyOf(row), after.key) || row.item - after.item;
        return sort === 'name' ? byKey > 0 : byKey < 0;
      };
      const rest = rows.toSorted(compare).filter(past);
      const page = rest.slice(0, limit);
      const last = page.at(-1);
      const next =
        rest.length > page.length && last !== undefined
          ? { key: keyOf(last), item: last.item }
          : null;
      return Promise.resolve(ok({ rows: page, next }));
    },
    get(item) {
      const found = packs.find((pack) => pack.item === item);
      return Promise.resolve(
        found === undefined ? err(new DataError('pack.missing')) : ok(structuredCopy(found)),
      );
    },
    intersecting(extent) {
      const found = rows.filter((row) => row.extent !== null && meets(row.extent, extent));
      return Promise.resolve(ok(found.toSorted(byName)));
    },
  };
}

/** A copy that a caller cannot use to change what is held; the values are JSON. */
function structuredCopy(pack: PackDetail): PackDetail {
  // SAFETY: a pack detail holds JSON values only, so the round trip keeps its type.
  return JSON.parse(JSON.stringify(pack)) as PackDetail;
}
