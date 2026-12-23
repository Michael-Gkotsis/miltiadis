/**
 * Command table of the development tools, loaded by `cli.ts`.
 *
 * @remarks
 * Owns: the command table. Each command lives in its own module and is added to the table by the
 * task that writes it (`workflow-lint` and `ci-times` by M00-T02, `supply-chain` by the audit of 11 Dec 2026,
 * `compiler-pair` by M00-T03, `lint-fixtures` by M00-T04, `docs:check` and `docs:index` by M00-T05, `kernels:build` by M00-T11, `spike` by M00-T12, S-01 and S-03 by M00-T13, S-12 by M00-T15, S-02 and S-11 by M00-T16,
 * `tokens` by M00-T31, `package`, `release:check-fuses`, `release:smoke` and S-17 by M00-T17,
 * `test:e2e`, `test:spikes`, S-06 and S-15 by M00-T18, the spikes of the workers by M00-T21, `probe:report`
 * by M00-T22, `bench`, `bench:gate`, `test-budget`, `fixtures:check`, `mutation` and S-21 by M00-T25,
 * `offline` and S-18 by M00-T26, `licences` by M00-T27, S-13 by M00-T28, `api-report` and `coverage` by M00-T29).
 * Does not own: what a command does.
 * Runs in: Node 24 and 26 only. Node runs this file as it is (type stripping), so imports of
 * relative files name the `.ts` extension.
 *
 * @packageDocumentation
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, defaultFetcher, detectDefaults, parseArgs, render } from './ci/ci-times.ts';
import { runCompilerPair } from './ci/compiler-pair.ts';
import { runSupplyChain } from './ci/supply-chain.ts';
import { runDocsCheck, runDocsIndex } from './docs/docs-check.ts';
import { runProbeReport } from './bench/probe-report.ts';
import { runGate } from './bench/gate.ts';
import { runBench } from './bench/harness.ts';
import { runKernelsBuild } from './kernels/build.ts';
import { runLicences } from './licences/report.ts';
import { runLintFixtures } from './lint/lint-fixtures.ts';
import { runJourneys } from './offline/journeys.ts';
import { readStaticInput, staticProblems } from './offline/static-checks.ts';
import { runZeroRequest } from './offline/zero-request.ts';
import { runCheckFuses } from './release/check-fuses.ts';
import type { Flavour } from './release/fuses.ts';
import { packageApplication } from './release/package.ts';
import { runSmoke } from './release/smoke.ts';
import { writeSpikeRecord } from './spikes/electron-spike.ts';
import { runS08 } from './spikes/s08.ts';
import { runS13 } from './spikes/s13.ts';
import { runS21 } from './spikes/s21.ts';
import { runAndRecord, runSpikeSuite, SPIKES } from './spikes/suite.ts';
import { runFixturesCheck } from './tests/fixtures-lock.ts';
import { runMutation } from './tests/mutation.ts';
import { runCoverage } from './tests/coverage.ts';
import { readTestBudget, runTestBudget } from './tests/test-budget.ts';
import { runTokens } from './tokens/generate.ts';
import { runWorkflowLint } from './ci/workflow-lint.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

type Command = (args: readonly string[]) => Promise<number>;

const commands: Readonly<Record<string, { help: string; run: Command }>> = {
  'workflow-lint': {
    help: 'the public-repository rules for .github/workflows (read-all, pinned actions, runners, no secrets on pull requests)',
    run: (args) => {
      if (args.length > 0) throw new Error('workflow-lint takes no arguments');
      const { output, status } = runWorkflowLint(root);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
    },
  },
  'supply-chain': {
    help: 'the dependency, action, image and tool checks of docs/security/supply-chain.md [--online] [--require-online] [--list]',
    run: async (args) => {
      const { output, status } = await runSupplyChain(root, args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'compiler-pair': {
    help: 'TypeScript 7 (tsc) and the TypeScript 6 alias (tsc6) report the same diagnostics on the probe file (spike S-16, compiler part)',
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
    help: 'builds kernels.wasm, checks it against crates/kernels-wasm/abi.json, generates abi.generated.ts and copies the module into packages/terrain/dist/kernels [--check: the generated file must be current]',
    run: (args) => {
      const { output, status } = runKernelsBuild(root, args);
      for (const line of output) console.log(line);
      return Promise.resolve(status);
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
  offline: {
    help: 'the release application makes no request: a control, a 60 s session under the network log, and the start without a network (--netns, Linux, as root) or under a firewall audit (Windows) <release artefact> [--netns]; --static: the source that ships, its dependency tree and the packaging settings',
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
    help: 'runs one spike and prints its spike-report record; exit 0 unless it fails; the record is merged into docs/spikes/M0-spike-report.<system>.json [S-08 runs its Node half only and records nothing; S-08 --web runs both halves; S-06, S-12 and S-17 run a packaged spike build; S-15 needs `pnpm package:e2e` first; S-13 starts the release folder of `pnpm package`; S-18 is `offline` on the release folder of `pnpm package`, with --netns on Linux]',
    run: async (args) => {
      // In Node, on its own and not part of `test:spikes` (M0 plan 10.4).
      if (args.length === 1 && args[0] === 'S-21') {
        const record = runS21(root);
        console.log(JSON.stringify(record, null, 2));
        console.log(`spike S-21: ${record.outcome}; ${writeSpikeRecord(root, record, {})}`);
        return record.outcome === 'pass' ? 0 : 1;
      }
      // On the release package, like S-18; not part of `test:spikes`.
      if (args.length === 1 && args[0] === 'S-13') {
        const record = await runS13(root);
        console.log(JSON.stringify(record, null, 2));
        console.log(`spike S-13: ${record.outcome}; ${writeSpikeRecord(root, record, {})}`);
        return record.outcome === 'fail' ? 1 : 0;
      }
      // On the release package, with rights the other spikes do not need; not part of `test:spikes`.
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
        throw new Error(
          `spike takes one id: ${SPIKES.join(', ')}, S-13, S-18, S-21; S-08 also takes --web`,
        );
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
    help: 'runs every spike and merges each record into docs/spikes/M0-spike-report.<system>.json (needs `pnpm package:e2e` for S-15)',
    run: async (args) => {
      if (args.length > 0) throw new Error('test:spikes takes no arguments');
      const { output, status } = await runSpikeSuite(root);
      for (const line of output) console.log(line);
      return status;
    },
  },
  package: {
    help: 'builds the application and packages it into packages/app/out/package/<flavour>/ [--flavour release|e2e|both, default release] [--installer: also the AppImage or NSIS installer of the release flavour]',
    run: async (args) => {
      const rest = args.filter((arg) => arg !== '--installer');
      const installer = rest.length !== args.length;
      const flavour = rest.length === 0 ? 'release' : rest[0] === '--flavour' ? rest[1] : undefined;
      const flavours: Partial<Record<string, readonly Flavour[]>> = {
        release: ['release'],
        e2e: ['e2e'],
        both: ['release', 'e2e'],
      };
      const chosen = rest.length > 2 ? undefined : flavours[flavour ?? ''];
      if (chosen === undefined)
        throw new Error('package takes [--flavour release|e2e|both] [--installer]');
      if (installer && !chosen.includes('release'))
        throw new Error('package: only the release flavour has an installer');
      await packageApplication(root, { flavours: chosen, installer });
      return 0;
    },
  },
  'release:check-fuses': {
    help: 'reads a release artefact (unpacked folder or AppImage) back: fuses, archive content, manifest <artefact> [--e2e <end-to-end artefact>: it differs in one fuse only]',
    run: async (args) => {
      const { output, status } = await runCheckFuses(args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  'release:smoke': {
    help: 'starts a release artefact (unpacked folder or AppImage) without automation, waits for READY and quits it <artefact>',
    run: async (args) => {
      const { output, status } = await runSmoke(args);
      for (const line of output) console.log(line);
      return status;
    },
  },
  bench: {
    help: 'runs benchmarks and writes bench-results/<runId>.json [filter: a budget id prefix] [--ref] [--profile <file>] [--cloud <file>...] [--ratio <checkout>]',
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
  'ci-times': {
    help: 'p50 and p95 wall time per tier and per job over the last runs [--runs 10 --branch B --workflow pr.yml --repo O/R --budget <seconds, default the pull-request tier of tests/budget.json>]',
    run: async (args) => {
      const options = parseArgs(args, {
        ...detectDefaults(),
        budgetSeconds: readTestBudget(root).tiers['pullRequest'] ?? NaN,
      });
      const { samples, completed } = await collect(defaultFetcher(), options);
      for (const line of render(samples, completed, options)) console.log(line);
      return 0;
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
