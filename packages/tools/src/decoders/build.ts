/**
 * The second half of `pnpm kernels:build`: builds the module of the decoders and hands it to the `packs`
 * package (M18-T02, ADR-0095).
 *
 * @remarks
 * Owns: format and lints of `decoders/`, its release build with flags of its own, the check of its imports, exports
 * and memory, the scan for machine paths, and the copy into `packages/packs/dist/decoders/`.
 * Does not own: the kernels (`../kernels/build.ts`), whose flags in `.cargo/config.toml` do not count here.
 * Runs in: Node 24 and 26 only. Needs the toolchain of `rust-toolchain.toml`; no network.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { machinePathsIn } from '../kernels/machine-paths.ts';

/** The module, relative to the repository root. */
export const DECODERS_MODULE = 'packages/packs/dist/decoders/decoders.wasm';

/** The most memory that the module may ask for: enough for a tile of about 50 million pixels in colour. */
const MOST_MEMORY_BYTES = 2 * 1024 * 1024 * 1024;

/** What the host gives and gets (`decoders/src/exports.rs`); anything else in the module is a mistake. */
const IMPORTS = ['env.read_file'];
const EXPORTS = [
  'decode_tile',
  'memory',
  'open_points',
  'read_points',
  'release',
  'reserve',
  'seek_points',
];

/** The lines that say how the interface of `module` differs from what the host expects. */
function interfaceProblems(module: WebAssembly.Module): string[] {
  const own = {
    imports: WebAssembly.Module.imports(module).map(({ module: from, name }) => `${from}.${name}`),
    exports: WebAssembly.Module.exports(module).map(({ name }) => name),
  };
  return [
    ...own.imports.filter((name) => !IMPORTS.includes(name)).map((name) => `imports ${name}`),
    ...own.exports.filter((name) => !EXPORTS.includes(name)).map((name) => `exports ${name}`),
    ...EXPORTS.filter((name) => !own.exports.includes(name)).map((name) => `lacks ${name}`),
  ];
}

/**
 * Runs the build.
 *
 * @param root - The repository root.
 * @param args - `--check`: the sources must be formatted and without a lint too (`pnpm check`).
 * @returns Lines to print and the exit status.
 */
export function runDecodersBuild(
  root: string,
  args: readonly string[],
): { output: string[]; status: number } {
  const targetDir = join(process.env['CARGO_TARGET_DIR'] ?? join(root, 'target'), 'decoders');
  // These flags stand instead of those of the kernels: no shared memory from outside, and a limit.
  const flags = [
    '-Ctarget-feature=+simd128',
    `-Clink-arg=--max-memory=${String(MOST_MEMORY_BYTES)}`,
    // Panics name their source file; the crates in `vendor/` do so with the whole path.
    `--remap-path-prefix=${root}=.`,
  ];
  const cargo = (...words: string[]): boolean =>
    spawnSync('cargo', words, {
      cwd: join(root, 'decoders'),
      env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join('\u001f') },
      stdio: 'inherit',
    }).status === 0;
  const fail = (line: string): { output: string[]; status: number } => ({
    output: [`decoders: ${line}`],
    status: 1,
  });
  const common = ['--release', '--locked', '--offline', '--quiet'];
  const target = ['--target', 'wasm32-unknown-unknown', '--target-dir', targetDir];

  if (args.includes('--check')) {
    if (!cargo('fmt', '--check')) return fail('not formatted: run `cargo fmt` in decoders/');
    if (!cargo('clippy', ...common, ...target, '--', '-D', 'warnings'))
      return fail('Clippy failed');
  }
  if (!cargo('build', ...common, ...target)) return fail('cargo build failed');
  const built = join(targetDir, 'wasm32-unknown-unknown', 'release', 'decoders.wasm');
  const bytes = new Uint8Array(readFileSync(built));
  const problems = interfaceProblems(new WebAssembly.Module(bytes));
  if (problems.length > 0) return fail(`the module ${problems.join(', ')}`);
  const leaked = machinePathsIn(bytes, root);
  if (leaked.length > 0) return fail(`the module holds a machine path (${leaked.join(', ')})`);
  mkdirSync(join(root, DECODERS_MODULE, '..'), { recursive: true });
  copyFileSync(built, join(root, DECODERS_MODULE));
  return { output: [`decoders: ok, ${DECODERS_MODULE}: ${String(bytes.length)} bytes`], status: 0 };
}
