/**
 * Command table of the development tools, loaded by `cli.ts`.
 *
 * @remarks
 * Owns: the command table. Each command lives in its own module and is added to the table by the task that
 * writes it (`supply-chain` by the audit of 11 Dec 2026, `compiler-pair` by M00-T03, `lint-fixtures` by
 * M00-T04, `docs:check` and `docs:index` by M00-T05, `kernels:build` by M00-T11, `spike` by M00-T12, `tokens`
 * by M00-T31, `package`, `release:check-fuses` and `release:smoke` by M00-T17, `test:e2e` and `test:spikes` by
 * M00-T18, `probe:report`
 * by M00-T22, `bench`, `bench:gate`, `test-budget`, `fixtures:check` and `mutation` by M00-T25, `offline` by
 * M00-T26, `licences` by M00-T27, `api-report` and `coverage` by M00-T29, `geo:gen-wmm` by M01-T06, `pack` and
 * `golden:update` by M01-T11, `detmath:gen` by M02-T01, `layout:gen` by M02-T02, `kernel:captures`,
 * `kernel:replay` and `kernel:triplets` by M02-T08, `kernel:fuzz` by M02-T17, `kernel:agreement` by M02-T12,
 * `terrain:los`, `terrain:profile` and `terrain:viewshed` by M02-T15).
 * Does not own: what a command does.
 * Runs in: Node 24 and 26 only. Node runs this file as it is (type stripping), so imports of
 * relative files name the `.ts` extension.
 *
 * @packageDocumentation
 */
import { runAccuracyAnswers } from './accuracy/answers.ts';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runCompilerPair } from './ci/compiler-pair.ts';
import { runSupplyChain } from './ci/supply-chain.ts';
import { runDocsCheck, runDocsIndex } from './docs/docs-check.ts';
import { runProbeReport } from './bench/probe-report.ts';
import { runDecodersBuild } from './decoders/build.ts';
import { runKernelFuzz } from './kernels/fuzz.ts';
import { runViewAgreement } from './kernels/view-agreement.ts';
import { runGate } from './bench/gate.ts';
import { runBench } from './bench/harness.ts';
import { runGenTables } from './det-math/gen-tables.ts';
import { runGenWmm } from './geo-data/gen-wmm.ts';
import { runKernelsBuild } from './kernels/build.ts';
import { runKernelCaptures, runKernelReplay } from './kernels/captures.ts';
import { runTripletCheck } from './kernels/triplet-check.ts';
import { runGenLayout } from './layout/gen-layout.ts';
import { runLicences } from './licences/report.ts';
import { runLintFixtures } from './lint/lint-fixtures.ts';
import { runJourneys } from './offline/journeys.ts';
import { runPack } from './pack/cli.ts';
import { runGoldenUpdate } from './pack/golden-update.ts';
import { readStaticInput, staticProblems } from './offline/static-checks.ts';
import { runZeroRequest } from './offline/zero-request.ts';
import { runCheckFuses } from './release/check-fuses.ts';
import type { Flavour } from './release/fuses.ts';
import { packageApplication } from './release/package.ts';
import { runSmoke } from './release/smoke.ts';
import { runS08 } from './spikes/s08.ts';
import { runAndRecord, runSpikeSuite, SPIKES } from './spikes/suite.ts';
import { runFixturesCheck } from './tests/fixtures-lock.ts';
import { runMutation } from './tests/mutation.ts';
import { runCoverage } from './tests/coverage.ts';
import { runTestBudget } from './tests/test-budget.ts';
import {
  runTerrainLos,
  runTerrainProfile,
  runTerrainViewshed,
  TERRAIN_HELP,
} from './terrain/commands.ts';
import { runTokens } from './tokens/generate.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

type Command = (args: readonly string[]) => Promise<number>;

const commands: Readonly<Record<string, { help: string; run: Command }>> = {
  'supply-chain': {
    help: 'the dependency and tool checks of docs/security/supply-chain.md [--online] [--require-online] [--list]',
    run: async (args) => {
      const { output, status } = await runSupplyChain(root, args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'compiler-pair': {
    help: 'TypeScript 7 (tsc) and the TypeScript 6 alias (tsc6) report the same diagnostics on the probe file (ADR-0041, spike S-16)',
    run: (args) => {
      if (args.length > 0) throw new Error('compiler-pair takes no arguments');
      const { output, status } = runCompilerPair(root);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'lint-fixtures': {
    help: 'every local lint rule fails on its fixture as intended, and every rule and restriction has one (STD-TEST-15)',
    run: async (args) => {
      if (args.length > 0) throw new Error('lint-fixtures takes no arguments');
      const { output, status } = await runLintFixtures(root);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'docs:check': {
    help: 'documentation checks: README, AGENTS.md and CLAUDE.md files, decision links, dead links, the index, Rust comment tags (STD-CMT-07, -15, -16, -17)',
    run: async (args) => {
      if (args.length > 0) throw new Error('docs:check takes no arguments');
      const { output, status } = await runDocsCheck(root);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'api-report': {
    help: 'writes etc/<package>.api.md of the engine packages, their export lists, from the built declarations [--check: every report must be current]',
    run: async (args) => {
      // Loaded here only: the TypeScript compiler would slow the start of every other command.
      const { runApiReport } = await import('./docs/api-report.ts');
      const { output, status } = runApiReport(root, args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'docs:index': {
    help: 'writes docs/INDEX.md, the generated list of every document [--check]',
    run: (args) => {
      const { output, status } = runDocsIndex(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'kernels:build': {
    help: 'builds kernels.wasm, checks it against crates/kernels-wasm/abi.json, generates abi.generated.ts and copies the module into packages/terrain/dist/kernels; then builds decoders.wasm into packages/packs/dist/decoders [--check: the generated file must be current, and decoders/ formatted and without lints]',
    run: (args) => {
      for (const build of [runKernelsBuild, runDecodersBuild]) {
        const { output, status } = build(root, args);
        for (const line of output) console.log(line);
        if (status !== 0) return Promise.resolve(status);
      }
      return Promise.resolve(0);
    },
  },
  tokens: {
    help: "writes the application's tokens.css and tokens.ts from docs/design/tokens/tokens.json [--check: both files must be current]",
    run: (args) => {
      const { output, status } = runTokens(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'geo:gen-wmm': {
    help: 'writes the coefficient table of the World Magnetic Model that domain evaluates <WMM.COF>',
    run: (args) => {
      const { output, status } = runGenWmm(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'detmath:gen': {
    help: 'writes the sine and CORDIC tables of det-math, for TypeScript and Rust [--check]',
    run: (args) => Promise.resolve(runGenTables(root, args)),
  },
  'layout:gen': {
    help: 'writes the shared memory layout for TypeScript and Rust and its format page [--check]',
    run: (args) => Promise.resolve(runGenLayout(root, args)),
  },
  'accuracy:answers': {
    help: 'what the application says about random places of a pack, for the check in packages/tools/src/accuracy <pack> --out <file> [--seed 1]',
    run: runAccuracyAnswers,
  },
  'terrain:los': {
    help: `a sight line both ways --a e,n --b e,n ${TERRAIN_HELP}`,
    run: runTerrainLos,
  },
  'terrain:profile': {
    help: `the heights along a line --a e,n --b e,n ${TERRAIN_HELP}`,
    run: runTerrainProfile,
  },
  'terrain:viewshed': {
    help: `what can be seen from a place --at e,n [--radius 800] [--exact] ${TERRAIN_HELP}`,
    run: runTerrainViewshed,
  },
  'kernel:agreement': {
    help: 'compares what can be seen by rays with sight lines to every cell, on the grid folder that pack synth-grid wrote <folder>',
    run: (args) => runViewAgreement(args),
  },
  'kernel:captures': {
    help: 'writes the sample captures in crates/kernels-check/vectors/captures/, after a change of the memory layout or the ABI',
    run: () => Promise.resolve(runKernelCaptures(root)),
  },
  'kernel:fuzz': {
    help: 'makes random calls on random terrain with both kernel sets and compares every byte; a difference is kept as a capture [--minutes 1] [--seed <number>] [--threads 3]',
    run: (args) => runKernelFuzz(args),
  },
  'kernel:replay': {
    help: 'makes the kernel call of a capture again with both kernel sets <file.kcap>',
    run: (args) => runKernelReplay(root, args),
  },
  'kernel:triplets': {
    help: 'a kernel that this branch changes is changed in Rust, in TypeScript and in its vectors',
    run: () => Promise.resolve(runTripletCheck(root)),
  },
  offline: {
    help: 'the release application makes no request: a control, a session under the network log that opens a terrain pack, plays the camera path and rests 60 s, and the start without a network (--netns, Linux, as root) or under a firewall audit (Windows) <release artefact> [--netns] [--pack <folder>]; --static: the source that ships, its dependency tree and the packaging settings',
    run: async (args) => {
      if (args[0] === '--static') {
        if (args.length > 1) throw new Error('offline --static takes no arguments');
        const problems = staticProblems(readStaticInput(root));
        for (const problem of problems) console.log(`offline: ${problem}`);
        console.log(`offline: static checks: ${String(problems.length)} problem(s)`);
        return problems.length === 0 ? 0 : 1;
      }
      const { output, status } = await runZeroRequest(root, args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  spike: {
    help: 'runs one platform canary (a spike of M0) and prints its spike-report record; exit 0 unless it fails; the record is merged into docs/spikes/M0-spike-report.<system>.json [S-08 runs its Node half only and records nothing; S-08 --web runs both halves; S-04, S-08, S-12 and S-17 run a packaged spike build; S-18 is `offline` on the release folder of `pnpm package`, with --netns on Linux]',
    run: async (args) => {
      // On the release package, with rights the other canaries do not need; not part of `test:spikes`.
      if (args.length === 1 && args[0] === 'S-18') {
        const windows = process.platform === 'win32';
        const unpacked = windows ? 'win-unpacked' : 'linux-unpacked';
        const folder = resolve(root, 'packages/app/out/package/release', unpacked);
        const { output, status } = await runZeroRequest(root, [
          folder,
          ...(windows ? [] : ['--netns']),
        ]);
        for (const line of output) console.log(line);
        return status;
      }
      const id = SPIKES.find((spike) => spike === args[0]);
      const web = args[1] === '--web';
      if (id === undefined || args.length > (web && id === 'S-08' ? 2 : 1)) {
        throw new Error(`spike takes one id: ${SPIKES.join(', ')}, S-18; S-08 also takes --web`);
      }
      if (id === 'S-08' && !web) {
        const record = await runS08(root);
        console.log(JSON.stringify(record, null, 2));
        return record.outcome === 'pass' ? 0 : 1;
      }
      const { record, file } = await runAndRecord(root, id);
      console.log(JSON.stringify(record, null, 2));
      console.log(`spike ${id}: ${record.outcome}; record merged into ${file}`);
      return record.outcome === 'fail' ? 1 : 0;
    },
  },
  'test:e2e': {
    help: 'the end-to-end journeys on the packaged end-to-end flavour, under Xvfb when there is no display, then the scan of the network log of every start [Playwright options, such as --project=mouse|touch or --grep=@touch]',
    run: (args) => Promise.resolve(runJourneys(root, args)),
  },
  'test:spikes': {
    help: 'runs every platform canary that Electron runs and merges each record into docs/spikes/M0-spike-report.<system>.json (S-18 is apart: `spike S-18`)',
    run: async (args) => {
      if (args.length > 0) throw new Error('test:spikes takes no arguments');
      const { output, status } = await runSpikeSuite(root);
      for (const line of output) console.log(line);
      return status;
    },
  },
  package: {
    help: 'builds the application and packages it into packages/app/out/package/<flavour>/ [--flavour release|e2e|both, default release] [--installer: also the installer of the release flavour, the Debian package or the NSIS installer] [--portable: also its form without installing, the AppImage or the portable zip] [--system windows: on Linux, a Windows package, into <flavour>-win32/]',
    run: async (args) => {
      const { values } = parseArgs({
        args: [...args],
        options: {
          flavour: { type: 'string', default: 'release' },
          installer: { type: 'boolean', default: false },
          portable: { type: 'boolean', default: false },
          system: { type: 'string' },
        },
      });
      const flavours: Partial<Record<string, readonly Flavour[]>> = {
        release: ['release'],
        e2e: ['e2e'],
        both: ['release', 'e2e'],
      };
      const chosen = flavours[values.flavour];
      if (chosen === undefined) throw new Error('package: --flavour is release, e2e or both');
      if (values.system !== undefined && values.system !== 'windows')
        throw new Error('package: --system is windows, or left out for this system');
      if ((values.installer || values.portable) && !chosen.includes('release'))
        throw new Error('package: only the release flavour has an installer or a portable form');
      await packageApplication(root, {
        flavours: chosen,
        installer: values.installer,
        portable: values.portable,
        ...(values.system === undefined ? {} : { system: 'win32' as const }),
      });
      return 0;
    },
  },
  'release:check-fuses': {
    help: 'reads a release artefact (unpacked folder, AppImage or Debian package) back: fuses, archive content, manifest <artefact> [--e2e <end-to-end artefact>: it differs in one fuse only]',
    run: async (args) => {
      const { output, status } = await runCheckFuses(args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'release:smoke': {
    help: 'starts a release artefact (unpacked folder, AppImage or Debian package) without automation, waits for READY and quits it <artefact>',
    run: async (args) => {
      const { output, status } = await runSmoke(args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  bench: {
    help: 'runs benchmarks and writes bench-results/<runId>.json [filter: a budget id prefix, or m1] [--ref] [--pack <folder>] [--profile <file>] [--cloud <file>...] [--ratio <checkout>]',
    run: async (args) => {
      const { output, status } = await runBench(root, args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'bench:gate': {
    help: 'the verdict on every budget of budgets.json for the newest result file [--ref] [result file]',
    run: (args) => {
      const { output, status } = runGate(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'probe:report': {
    help: 'a hardware profile as Markdown, and docs/performance/budgets-restated-M0.md <profile> [--cloud <profile>...] [--out <folder>]',
    run: (args) => {
      const { output, status } = runProbeReport(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'test-budget': {
    help: 'the number of tests and their total seconds per layer against tests/budget.json, from the last Vitest report [--slowest: also the 20 slowest tests] [--journeys <report>...: the total seconds of journey runs]',
    run: (args) => {
      const { output, status } = runTestBudget(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  coverage: {
    help: 'the changed lines of the hot paths that no test runs, from the coverage of the last `pnpm check --group unit`',
    run: (args) => {
      if (args.length > 0) throw new Error('coverage takes no arguments');
      const { output, status } = runCoverage(root);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  mutation: {
    help: 'mutation testing of domain with Stryker, about 2 minutes: the score per file, the gate on the hot paths and the tests that look redundant',
    run: (args) => {
      if (args.length > 0) throw new Error('mutation takes no arguments');
      const { output, status } = runMutation(root);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  pack: {
    help: 'the terrain pack builder: build --config <file> --out <folder> [--work <dir>] [--keep-work] [--gdal-bin <dir>] | grid, with the options of build | verify <pack> | dump-grid <grid file> [--tile L/x/y] | info <pack> | area, which packs/make.sh runs | synth-inputs --seed <n>|--analytic --out <dir> | synth-grid --seed <n> --cells <n> --out <dir>',
    run: async (args) => {
      const { output, status } = await runPack(args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'golden:update': {
    help: 'builds the fixture pack again with GDAL and updates its entries in tests/fixtures.lock.json',
    run: async (args) => {
      if (args.length > 0) throw new Error('golden:update takes no arguments');
      const { output, status } = await runGoldenUpdate(root);
      for (const line of output) console.log(line);
      return status;
    },
  },
  licences: {
    help: 'every package and crate has an allowed licence; writes packages/app/THIRD-PARTY-NOTICES.txt [--check: it must be current]',
    run: (args) => {
      const { output, status } = runLicences(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'fixtures:check': {
    help: 'every committed test fixture is listed in tests/fixtures.lock.json with its hash',
    run: (args) => {
      if (args.length > 0) throw new Error('fixtures:check takes no arguments');
      const { output, status } = runFixturesCheck(root);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
};

const [name, ...rest] = process.argv.slice(2);
const command = name === undefined ? undefined : commands[name];
if (command === undefined) {
  console.error('usage: pnpm tools <command> [options]\n');
  for (const [key, value] of Object.entries(commands))
    console.error(`  ${key.padEnd(20)} ${value.help}`);
  process.exitCode = 2;
} else {
  let status = 1;
  // `async-exit-hook`, inside electron-builder, ends the process with status 0 once Node has nothing left
  // to do, whatever `process.exitCode` says. A value set in an `exit` listener is the last word.
  process.on('exit', () => {
    process.exitCode = status;
  });
  try {
    status = await command.run(rest);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
  }
}
