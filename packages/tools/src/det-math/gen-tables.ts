/**
 * `pnpm tools detmath:gen [--check]`: the integer tables of `det-math` for TypeScript and for Rust, computed
 * with 200-bit fixed-point integers (M2 plan 4.2; SIM-DET-05, SIM-DET-06; IMP-03).
 *
 * @remarks
 * Owns: the quarter wave of the sine, the CORDIC angles and the text of both generated files.
 * Does not own: what reads them (`packages/domain/src/det-math/{bam,atan2-bam}.ts`; the kernels from M8).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: `BigInt` only, so every machine writes the same bytes. Test: `gen-tables.test.ts` writes both
 * texts again and compares them with the committed files.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BITS = 200n;
const ONE = 1n << BITS;

/** Entries of the quarter wave, without the last: one every 4 of the 65,536 parts of a turn. */
const QUARTER_STEPS = 4096;
/** Rotations of `atan2Bam32`. */
const CORDIC_STEPS = 16;

/** arctan(1 / `inverse`) with 200 fraction bits. */
function arctanOfInverse(inverse: bigint): bigint {
  let power = ONE / inverse;
  let sum = power;
  for (let n = 3n, sign = -1n; power !== 0n; n += 2n, sign = -sign) {
    power /= inverse * inverse;
    sum += (sign * power) / n;
  }
  return sum;
}

/** Pi by Machin's formula. */
const PI = 4n * (4n * arctanOfInverse(5n) - arctanOfInverse(239n));

/** The sine of `x`, both with 200 fraction bits, for `x` from 0 to 2. */
function sine(x: bigint): bigint {
  const square = (x * x) >> BITS;
  let term = x;
  let sum = x;
  for (let n = 1n; term !== 0n; n += 1n) {
    term = -((term * square) >> BITS) / (2n * n * (2n * n + 1n));
    sum += term;
  }
  return sum;
}

/** `x / divisor` to the nearest integer. No value of these tables is near a half. */
const nearest = (x: bigint, divisor: bigint): number => Number((2n * x + divisor) / (2n * divisor));

/** round(2^15 sin(k / 4096 of a quarter turn)), k from 0 to 4,096. */
export const sineQuarter = (): number[] =>
  Array.from({ length: QUARTER_STEPS + 1 }, (_, k) =>
    nearest(sine((PI * BigInt(k)) / BigInt(2 * QUARTER_STEPS)) << 15n, ONE),
  );

/** round(2^32 arctan(2^-i) / (2 pi)), i from 0 to 15. */
export const cordicAngles = (): number[] =>
  Array.from({ length: CORDIC_STEPS }, (_, i) =>
    // Machin's series does not converge for 1, whose arctangent is an eighth of a turn.
    i === 0 ? 0x2000_0000 : nearest(arctanOfInverse(1n << BigInt(i)) << 32n, 2n * PI),
  );

/** `values` as lines of at most 16 numbers. */
function lines(values: readonly number[]): string {
  const rows: string[] = [];
  for (let i = 0; i < values.length; i += 16) {
    rows.push(`  ${values.slice(i, i + 16).join(', ')},`);
  }
  return rows.join('\n');
}

const GENERATED =
  '// GENERATED: by `pnpm tools detmath:gen` (packages/tools/src/det-math/gen-tables.ts).';

/** The generated files, by path from the root of the repository. */
export function tableFiles(): Readonly<Record<string, string>> {
  const quarter = sineQuarter();
  const angles = cordicAngles();
  return {
    'packages/domain/src/det-math/trig-table.generated.ts': `${GENERATED}

/** round(2^15 sin(k pi / 8192)), k from 0 to 4,096: a quarter turn in steps of 4 units of a \`Bam16\`. */
// prettier-ignore
export const SIN_Q15_QUARTER: Uint16Array = Uint16Array.of(
${lines(quarter)}
);

/** round(2^32 arctan(2^-i) / (2 pi)), i from 0 to 15: the turn of each CORDIC step. */
// prettier-ignore
export const CORDIC_ANGLES: Int32Array = Int32Array.of(
${lines(angles)}
);
`,
    'crates/tk-core/src/trig_gen.rs': `${GENERATED}
//! The integer tables of \`packages/domain/src/det-math\`: read by the kernels from M8.

/// round(2^15 sin(k pi / 8192)), k from 0 to 4,096: a quarter turn in steps of 4 units of 2^-16 turns.
#[rustfmt::skip]
pub const SIN_Q15_QUARTER: [u16; ${String(quarter.length)}] = [
${lines(quarter)}
];

/// round(2^32 arctan(2^-i) / (2 pi)), i from 0 to 15: the turn of each CORDIC step.
#[rustfmt::skip]
pub const CORDIC_ANGLES: [i32; ${String(angles.length)}] = [
${lines(angles)}
];
`,
  };
}

/** The generated files that differ from what the generator writes. */
export const staleTables = (root: string): string[] =>
  Object.entries(tableFiles())
    .filter(([path, text]) => {
      try {
        return readFileSync(join(root, path), 'utf8') !== text;
      } catch {
        return true;
      }
    })
    .map(([path]) => path);

/** Writes the tables, or with `--check` names those that are out of date; the exit status. */
export function runGenTables(root: string, args: readonly string[]): number {
  if (args.includes('--check')) {
    const stale = staleTables(root);
    for (const path of stale) console.error(`detmath:gen: ${path} is out of date`);
    return stale.length === 0 ? 0 : 1;
  }
  for (const [path, text] of Object.entries(tableFiles())) writeFileSync(join(root, path), text);
  return 0;
}
