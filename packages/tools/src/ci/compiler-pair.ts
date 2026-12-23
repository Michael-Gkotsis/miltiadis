/**
 * `pnpm tools compiler-pair`: the two compilers of STD-TS-02 see the same diagnostics.
 *
 * @remarks
 * Owns: the S-16 compiler check of the M0 plan (sections 9.1 and 10.4). `tsc` is TypeScript 7 and
 * builds; the package named `typescript` is the TypeScript 6 alias that typescript-eslint loads, and
 * `tsc6` is its command. The check runs both on one probe file with deliberate errors and fails when
 * a version is not the expected major, a diagnostic the probe must raise is missing, or the two lists
 * differ.
 * Does not own: the build (`tsc --build` is its own step of `pnpm check`) or the lint configuration.
 * Runs in: Node 24 and 26 only.
 *
 * Both commands are Node scripts, so they are started with the running Node and no shell, which
 * makes the check identical on Windows and Linux.
 *
 * @see docs/plans/M00-foundations.md sections 9.1 and 10.4 (S-16)
 *
 * @packageDocumentation
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const PROBE_PROJECT = 'packages/tools/src/ci/fixtures/compiler-pair/tsconfig.json';

/** The diagnostics the probe raises on purpose; one per flag of `tsconfig.base.json` it exercises. */
export const EXPECTED_CODES: readonly string[] = [
  'TS1294', // erasableSyntaxOnly
  'TS2307', // an import that does not resolve
  'TS2322', // noUncheckedIndexedAccess, and a plain mismatch
  'TS2366', // a path without a return
  'TS2375', // exactOptionalPropertyTypes
  'TS4111', // noPropertyAccessFromIndexSignature
  'TS7006', // an implicit any
  'TS7029', // noFallthroughCasesInSwitch
];

interface Compiler {
  readonly label: string;
  readonly script: string;
  readonly major: string;
}

const COMPILERS: readonly Compiler[] = [
  { label: 'tsc (TypeScript 7, builds)', script: 'node_modules/typescript-7/bin/tsc', major: '7' },
  { label: 'tsc6 (TypeScript 6, lint)', script: 'node_modules/typescript/bin/tsc6', major: '6' },
];

function run(root: string, script: string, args: readonly string[]): string {
  const result = spawnSync(process.execPath, [join(root, script), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.error !== undefined) throw result.error;
  return `${result.stdout}${result.stderr}`.replaceAll('\r\n', '\n').replaceAll('\\', '/');
}

/** The diagnostic lines of a compiler's plain output (continuation lines start with a space). */
export function diagnosticLines(output: string): string[] {
  return output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .sort();
}

/** Compares the two compilers on the probe. Returns the report lines and the exit status. */
export function runCompilerPair(root: string): { output: string[]; status: number } {
  const output: string[] = [];
  let status = 0;
  const fail = (message: string): void => {
    output.push(`FAIL  ${message}`);
    status = 1;
  };

  const lists: string[][] = [];
  for (const compiler of COMPILERS) {
    const version = run(root, compiler.script, ['--version']).trim();
    if (!version.startsWith(`Version ${compiler.major}.`))
      fail(`${compiler.label}: expected a ${compiler.major}.x compiler, got "${version}"`);
    else output.push(`ok    ${compiler.label}: ${version}`);
    const lines = diagnosticLines(
      run(root, compiler.script, ['-p', PROBE_PROJECT, '--pretty', 'false']),
    );
    for (const code of EXPECTED_CODES)
      if (!lines.some((line) => line.includes(`error ${code}:`)))
        fail(`${compiler.label}: the probe no longer raises ${code}`);
    lists.push(lines);
  }

  const [seven = [], six = []] = lists;
  for (const line of seven) if (!six.includes(line)) fail(`only TypeScript 7 reports: ${line}`);
  for (const line of six) if (!seven.includes(line)) fail(`only TypeScript 6 reports: ${line}`);
  if (status === 0)
    output.push(
      `compiler-pair: ok (${String(seven.length)} diagnostic lines, identical in TypeScript 7 and 6)`,
    );
  else output.push('compiler-pair: FAILED');
  return { output, status };
}
