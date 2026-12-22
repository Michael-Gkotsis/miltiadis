/**
 * Command line of the development tools: `pnpm tools <command> [options]`.
 *
 * @remarks
 * Owns: the command table. Each command lives in its own module and is added to the table by the
 * task that writes it (`workflow-lint` and `ci-times` by M00-T02, `supply-chain` by the audit of 11 Dec 2026,
 * `compiler-pair` by M00-T03, `lint-fixtures` by M00-T04, `docs:check` and `docs:index` by M00-T05, `kernels:build` by M00-T11, `spike` by M00-T12, S-01 and S-03 and `app:unpacked` by M00-T13, S-12 by M00-T15, S-02 and S-11 by M00-T16,
 * `tokens` by M00-T31).
 * Does not own: what a command does.
 * Runs in: Node 24 and 26 only. Node runs this file as it is (type stripping), so imports of
 * relative files name the `.ts` extension.
 *
 * @packageDocumentation
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, defaultFetcher, detectDefaults, parseArgs, render } from './ci/ci-times.ts';
import { assembleUnpacked } from './app/unpacked.ts';
import { runCompilerPair } from './ci/compiler-pair.ts';
import { runSupplyChain } from './ci/supply-chain.ts';
import { runDocsCheck, runDocsIndex } from './docs/docs-check.ts';
import { runKernelsBuild } from './kernels/build.ts';
import { runLintFixtures } from './lint/lint-fixtures.ts';
import { ELECTRON_SPIKES, runElectronSpike, writeSpikeRecord } from './spikes/electron-spike.ts';
import { runS08 } from './spikes/s08.ts';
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
  spike: {
    help: 'runs one spike and prints its spike-report record; exit 1 unless it passes [S-08: private stacks on Node worker threads; S-01, S-02, S-03, S-11, S-12: Electron, merged into docs/spikes/M0-spike-report.<system>.json]',
    run: async (args) => {
      const id = args[0];
      if (args.length !== 1 || id === undefined)
        throw new Error('spike takes one id: S-01, S-02, S-03, S-08, S-11 or S-12');
      if (id === 'S-08') {
        const record = await runS08(root);
        console.log(JSON.stringify(record, null, 2));
        return record.outcome === 'pass' ? 0 : 1;
      }
      const known = ELECTRON_SPIKES.find((spike) => spike === id);
      if (known === undefined)
        throw new Error('spike takes one id: S-01, S-02, S-03, S-08, S-11 or S-12');
      const { record, versions } = runElectronSpike(root, known);
      const file = writeSpikeRecord(root, record, versions);
      console.log(JSON.stringify(record, null, 2));
      console.log(`spike ${known}: ${record.outcome}; record merged into ${file}`);
      return record.outcome === 'pass' ? 0 : 1;
    },
  },
  'app:unpacked': {
    help: 'assembles the built application and the Electron runtime into a runnable folder miltiadis-<system>-x64/ [--out <dir>, default packages/app/out/unpacked]; run `pnpm build` first',
    run: (args) => {
      const flag = args.indexOf('--out');
      if (args.length !== 0 && !(args.length === 2 && flag === 0)) {
        throw new Error('app:unpacked takes only --out <dir>');
      }
      const out =
        flag === 0 ? (args[1] ?? '') : resolve(root, 'packages', 'app', 'out', 'unpacked');
      const { folder, executable } = assembleUnpacked(root, out);
      console.log(`app:unpacked: ${folder} (run ${executable})`);
      return Promise.resolve(0);
    },
  },
  'ci-times': {
    help: 'p50 and p95 wall time per tier and per job over the last runs [--runs 10 --branch B --workflow pr.yml --repo O/R --budget 600]',
    run: async (args) => {
      const options = parseArgs(args, detectDefaults());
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
    console.error(`  ${key.padEnd(14)} ${value.help}`);
  process.exitCode = 2;
} else {
  try {
    process.exitCode = await command.run(rest);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
