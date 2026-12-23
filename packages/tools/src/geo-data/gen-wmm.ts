/**
 * `pnpm tools geo:gen-wmm <WMM.COF>`: writes the coefficient table of the World Magnetic Model that
 * `domain` evaluates (M1 plan 3.9, 7.5; task M01-T06).
 *
 * @remarks
 * Owns: reading and checking the coefficient file, and the text of `wmm<year>.generated.ts`.
 * Does not own: the evaluation (`packages/domain/src/geo/magnetic/wmm.ts`), or fetching the file: no
 * check runs this command, and the file is not kept in the repository.
 * Runs in: Node 24 and 26 only.
 *
 * The file is `WMM.COF` of https://www.ncei.noaa.gov/sites/default/files/2024-12/WMM2025COF.zip (NOAA
 * NCEI and the British Geological Survey; a work of the US Government, public domain), with the SHA-256
 * dfa8597825af4e0b87ff4198a5b4fb661b3c49f4cd090cd0164e0259b075582f. Read on 23 December 2026 from
 * copies, because the NOAA server was out of reach: pygeomag 1.1.0 (PyPI) and the GitHub repository
 * ALLFATHER-BV/wadamesh carry those bytes. `wmm-calculator` 1.4.4 (PyPI, by the model's authors at NOAA
 * and CIRES) differs in the blanks of the first line only, and geomagnetism 0.2.0 (npm) has the same
 * 360 numbers.
 *
 * The high-resolution model WMMHR (degree 133) has the same layout and is refused by its name.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const FOLDER = 'packages/domain/src/geo/magnetic';
const DEGREE = 12;
/** First line: epoch, model and release date. */
const HEADER = /^\s*(\d{4})\.0\s+WMM-(\d{4})\s+\d{2}\/\d{2}\/\d{4}\s*$/;
/** The line of nines after the last coefficient. */
const END = /^9{48}$/;
/** A coefficient: nT, or nT per year, with one decimal. */
const TENTHS = /^-?\d+\.\d$/;

interface Model {
  readonly year: string;
  /** One entry a term: `[n, m, g, h, change of g, change of h]`, the last four in 0.1 nT. */
  readonly rows: readonly (readonly number[])[];
}

/** The file's terms, in its own order: n ascending, then m from 0 to n. */
function parse(text: string): Model {
  const [first = '', ...lines] = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const [, epoch, year] = HEADER.exec(first) ?? [];
  if (year === undefined || epoch !== year) {
    throw new Error('the first line is not the epoch and name of a World Magnetic Model');
  }
  const expected = Array.from({ length: DEGREE }, (_, i) =>
    Array.from({ length: i + 2 }, (__, m) => [i + 1, m] as const),
  ).flat();
  const end = lines.slice(expected.length);
  if (end.length === 0 || !end.every((line) => END.test(line.trim()))) {
    throw new Error(`expected ${String(expected.length)} terms and then lines of nines`);
  }
  const rows = expected.map(([n, m], i) => {
    const [degree, order, ...values] = (lines[i] ?? '').trim().split(/\s+/);
    const isTerm =
      degree === String(n) &&
      order === String(m) &&
      values.length === 4 &&
      values.every((value) => TENTHS.test(value));
    if (!isTerm) throw new Error(`line ${String(i + 2)} is not the term ${String([n, m])}`);
    // Dropping the point keeps the value exact; adding 0 turns -0 into 0.
    return [n, m, ...values.map((value) => Number(value.replace('.', '')) + 0)];
  });
  return { year, rows };
}

function render({ year, rows }: Model, sha256: string): string {
  const table = rows.map(
    ([n, m, ...values]) => `  ${values.join(', ')}, // ${String(n)}, ${String(m)}`,
  );
  return `// GENERATED: by \`pnpm tools geo:gen-wmm <WMM.COF>\` (packages/tools/src/geo-data/gen-wmm.ts) from the coefficient file of WMM${year}.
// Source: WMM.COF of NOAA NCEI and the British Geological Survey, public domain, SHA-256
// ${sha256}.

/** The date of the main coefficients, as a decimal year. */
export const WMM_EPOCH = ${year};

/** The highest degree and order of the model. */
export const WMM_DEGREE = ${String(DEGREE)};

/**
 * Four integers a term: g and h in 0.1 nT, then their yearly changes in 0.1 nT per year. The terms
 * follow n from 1, and m from 0 to n within it, so term (n, m) starts at 4 (n (n + 1) / 2 + m - 1).
 */
// prettier-ignore
export const WMM_COEFFICIENTS: readonly number[] = [
${table.join('\n')}
];
`;
}

/**
 * Writes the generated table from one coefficient file.
 *
 * @param root - Repository root.
 * @param args - The command-line arguments after the command name: the path of the file.
 * @returns Lines to print and the exit status: 1 when the file is not a degree-12 model.
 * @throws Error when the arguments are not one path, or the file cannot be read.
 */
export function runGenWmm(
  root: string,
  args: readonly string[],
): { readonly output: readonly string[]; readonly status: number } {
  const [source] = args;
  if (source === undefined || args.length > 1) {
    throw new Error('geo:gen-wmm takes the path of a WMM.COF file');
  }
  const bytes = readFileSync(resolve(source));
  let model: Model;
  try {
    model = parse(bytes.toString('latin1'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { output: [`geo:gen-wmm: unexpected file: ${reason}`], status: 1 };
  }
  const file = `${FOLDER}/wmm${model.year}.generated.ts`;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(root, file), render(model, sha256));
  return { output: [`geo:gen-wmm: ${file} written from ${sha256}`], status: 0 };
}
