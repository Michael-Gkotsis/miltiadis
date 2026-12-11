/**
 * `pnpm kernels:build`: builds the kernel module, checks it and hands it to the `terrain` package
 * (M0 plan 7.9; R4 WASM-40 item 3).
 *
 * @remarks
 * Owns: the order of the build: generate (or with `--check`, compare) the TypeScript side of the ABI;
 * `cargo build --release --locked --offline --target wasm32-unknown-unknown`; the module checks of
 * `check-module.ts`; an instantiation on a shared memory that compares `abi_version()`,
 * `layout_hash()` and `__heap_base` with `abi.json`; a scan for machine paths; the copy into
 * `packages/terrain/dist/kernels/` with `kernels.json` (SHA-256, size, ABI version, layout hash, the
 * system that built it), which the build manifest reads later (plan 3.4; IMP-21).
 * Does not own: the checks themselves (`check-module.ts`); the target flags (`.cargo/config.toml`).
 * Runs in: Node 24 and 26 only. Needs the toolchain of `rust-toolchain.toml`; no network.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { layoutHash, layoutNumber, readAbi, type KernelAbi } from './abi.ts';
import { checkModule } from './check-module.ts';
import { generateAbi } from './gen-abi.ts';

/** Where the module goes, relative to the repository root. */
export const OUTPUT_DIR = 'packages/terrain/dist/kernels';

/** What `instantiateAndCompare` reads from a module. */
interface InstanceFacts {
  readonly abiVersion: number;
  readonly layoutHash: number;
  readonly heapBase: number;
}

/** Instantiates the module on a fresh shared memory of the ABI's size and reads its identity. */
function readInstance(bytes: Uint8Array, abi: KernelAbi): InstanceFacts {
  const pages = abi.memory.maximumPages;
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env: { memory } });
  // SAFETY: checkModule has already compared every export's kind and type with abi.json.
  const exports = instance.exports as unknown as {
    abi_version(): number;
    layout_hash(): number;
    __heap_base: { value: number };
  };
  return {
    abiVersion: exports.abi_version() >>> 0,
    layoutHash: exports.layout_hash() >>> 0,
    heapBase: exports.__heap_base.value >>> 0,
  };
}

/** Compares the instance with `abi.json`; returns the lines that differ. */
function compareInstance(facts: InstanceFacts, abi: KernelAbi): string[] {
  const problems: string[] = [];
  const hash = layoutHash(abi);
  const linkerEnd = layoutNumber(abi.layout['linkerEnd'], 'linkerEnd');
  if (facts.abiVersion !== abi.abiVersion) {
    problems.push(
      `abi_version() is ${String(facts.abiVersion)}; abi.json says ${String(abi.abiVersion)}`,
    );
  }
  if (facts.layoutHash !== hash) {
    const want = `0x${hash.toString(16).toUpperCase().padStart(8, '0')}`;
    problems.push(
      `layout_hash() is 0x${facts.layoutHash.toString(16).toUpperCase().padStart(8, '0')}; abi.json gives ${want}: set LAYOUT_HASH in crates/kernels-wasm/src/exports.rs`,
    );
  }
  if (facts.heapBase > linkerEnd) {
    problems.push(`__heap_base is 0x${facts.heapBase.toString(16)}, above the linker region's end`);
  }
  return problems;
}

/** Paths of this machine that must not appear in the module (WASM-40 item 7). */
function machinePaths(root: string): string[] {
  const forms = [root, root.replaceAll('\\', '/'), homedir(), homedir().replaceAll('\\', '/')];
  return [...new Set(forms)].filter((p) => p.length > 3);
}

/** Whether `needle` occurs in `haystack`. */
function containsBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

function run(
  program: string,
  args: readonly string[],
  root: string,
): { status: number; stdout: string } {
  const result = spawnSync(program, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return { status: result.status ?? 1, stdout: result.stdout };
}

/**
 * Runs the build.
 *
 * @param root - The repository root.
 * @param args - `--check`: the generated ABI file must already be current (CI and `pnpm check`).
 * @returns Lines to print and the exit status.
 */
export function runKernelsBuild(
  root: string,
  args: readonly string[],
): { output: string[]; status: number } {
  const unknown = args.filter((a) => a !== '--check');
  if (unknown.length > 0) throw new Error(`kernels:build: unknown argument ${unknown.join(' ')}`);
  const output: string[] = [];
  const fail = (line: string): { output: string[]; status: number } => {
    output.push(line);
    return { output, status: 1 };
  };

  const abi = readAbi(root);
  const gen = generateAbi(root, abi, args.includes('--check'));
  output.push(...gen.output);
  if (gen.status !== 0) return { output, status: gen.status };

  const cargo = run(
    'cargo',
    [
      'build',
      '--release',
      '--locked',
      '--offline',
      '--target',
      'wasm32-unknown-unknown',
      '--package',
      'kernels-wasm',
    ],
    root,
  );
  if (cargo.status !== 0) return fail('kernels:build: cargo build failed');
  const targetDir = process.env['CARGO_TARGET_DIR'] ?? join(root, 'target');
  const built = join(targetDir, 'wasm32-unknown-unknown', 'release', 'kernels_wasm.wasm');
  const bytes = new Uint8Array(readFileSync(built));

  const findings = checkModule(bytes, abi);
  if (findings.length > 0) {
    for (const f of findings) output.push(`check-module: ${f.code}: ${f.message}`);
    return fail(
      `kernels:build: the module fails ${String(findings.length)} check(s) against abi.json`,
    );
  }
  const problems = compareInstance(readInstance(bytes, abi), abi);
  if (problems.length > 0) {
    for (const p of problems) output.push(`check-module: instance: ${p}`);
    return fail('kernels:build: the module does not match abi.json');
  }
  const leaked = machinePaths(root).filter((p) =>
    containsBytes(bytes, new TextEncoder().encode(p)),
  );
  if (leaked.length > 0)
    return fail(`kernels:build: the module holds a machine path (${leaked.join(', ')})`);

  const rustc = run('rustc', ['--version'], root).stdout.trim();
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const outDir = join(root, OUTPUT_DIR);
  mkdirSync(outDir, { recursive: true });
  copyFileSync(built, join(outDir, abi.module.file));
  const record = {
    kind: 'kernel-build',
    schemaVersion: 1,
    file: abi.module.file,
    sha256,
    bytes: bytes.length,
    abiVersion: abi.abiVersion,
    layoutHash: layoutHash(abi),
    builtOn: process.platform,
    rustc,
  };
  writeFileSync(join(outDir, 'kernels.json'), `${JSON.stringify(record, null, 2)}\n`);
  output.push(
    `kernels:build: ok, ${OUTPUT_DIR}/${abi.module.file}: ${String(bytes.length)} bytes, sha256 ${sha256}, ABI ${String(abi.abiVersion)}, ${rustc}`,
  );
  return { output, status: 0 };
}
