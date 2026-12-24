/**
 * The `PackCatalogue` port suite (M1 plan 10.4; `test-strategy.md` Rule 3: one contract suite per
 * port, run against every adapter).
 *
 * @remarks
 * Owns: `checkPackCatalogueContract`. Like the `Settings` suite it returns findings instead of
 * asserting, so it runs in any runtime.
 * Does not own: the adapters (in memory here; over SQL in `app`'s main; over IPC in `app`'s
 * renderer).
 * Runs in: every runtime (tests and tools). No DOM, no Node imports.
 */
import type {
  ExtentE7,
  PackCatalogue,
  PackCursor,
  PackDetail,
  PackSort,
  PackSummary,
} from '../ports/pack-catalogue.ts';
import { createMemoryPackCatalogue, toPackSummary } from './memory-pack-catalogue.ts';
import { same } from './same.ts';

/** A box that no terrain pack of a test is in. */
const NOWHERE: ExtentE7 = {
  minLonE7: -1_800_000_000,
  minLatE7: -900_000_000,
  maxLonE7: -1_799_000_000,
  maxLatE7: -899_000_000,
};

/**
 * Checks a catalogue that holds exactly `held`. Returns one line per failure; an empty list means
 * the adapter meets the contract. `sortName` is the fold by which the adapter orders names.
 *
 * The contract: (1) pages of any size give every row once, in the order of the sort, and the last
 * has no cursor; (2) an id gives its detail, and an id that is not held is `pack.missing`; (3) a box
 * gives the packs that meet it, edges included, in the order of name.
 */
export async function checkPackCatalogueContract(
  catalogue: PackCatalogue,
  held: readonly PackDetail[],
  sortName: (name: string) => string,
): Promise<string[]> {
  const findings: string[] = [];
  // The expected answers come from the plain in-memory rules over the same packs.
  const model = createMemoryPackCatalogue(held, sortName);
  const check = (got: unknown, expected: unknown, what: string): void => {
    if (!same(got, expected)) findings.push(`${what}: got ${JSON.stringify(got)}`);
  };

  const everyRow = async (source: PackCatalogue, sort: PackSort, limit: number) => {
    const rows: PackSummary[] = [];
    let after: PackCursor | undefined;
    // One page more than the rows there are: a cursor that does not move would never end.
    for (let page = 0; page <= held.length; page += 1) {
      const got = await source.list({ sort, after, limit });
      if (!got.ok) return got.error.code;
      if (got.value.rows.length > limit) return 'a page over its limit';
      rows.push(...got.value.rows);
      if (got.value.next === null) return rows;
      after = got.value.next;
    }
    return 'pages without end';
  };
  for (const sort of ['name', 'recent'] as const) {
    for (const limit of [1, 2, 200]) {
      check(
        await everyRow(catalogue, sort, limit),
        await everyRow(model, sort, limit),
        `list by ${sort} in pages of ${String(limit)}`,
      );
    }
  }

  for (const pack of held) {
    const got = await catalogue.get(pack.item);
    check(got.ok ? got.value : got.error.code, pack, `get ${String(pack.item)}`);
  }
  const last = held.reduce((highest, pack) => (pack.item > highest ? pack.item : highest), 0);
  const unknown = await catalogue.get(last + 1);
  check(unknown.ok ? 'a pack' : unknown.error.code, 'pack.missing', 'get of an unknown id');

  const boxes = [NOWHERE, ...held.map((pack) => toPackSummary(pack).extent)];
  for (const box of boxes) {
    if (box === null) continue;
    // The box itself, and one that touches only its north-east corner.
    const corner = { ...box, minLonE7: box.maxLonE7, minLatE7: box.maxLatE7 };
    for (const extent of [box, corner]) {
      const got = await catalogue.intersecting(extent);
      const expected = await model.intersecting(extent);
      check(
        got.ok ? got.value : got.error.code,
        expected.ok && expected.value,
        `intersecting ${JSON.stringify(extent)}`,
      );
    }
  }
  return findings;
}
