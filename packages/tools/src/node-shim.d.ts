/**
 * Minimal declarations of the Node APIs the tools package uses until `@types/node` is admitted.
 *
 * The M0 plan (section 9.1) gives `tools` the `node` types, but no task before M00-T02 pins
 * `@types/node`, and M00-T02 may add only the formatter and commitlint. This file declares exactly
 * the members that `src/cli.ts` and the command modules call, so `tsc --build` checks them honestly.
 * `WebAssembly`, `TextEncoder` and `TextDecoder` are globals of Node that the `es2024` library does not
 * declare; the kernel build and its tests (M00-T11) use the members below. `node:worker_threads` and
 * `performance` are for the kernel thread tests and spike S-08 (M00-T12); `rmSync` and `userInfo` are for
 * the Electron spike launcher, `cpSync` and `renameSync` for the unpacked-app assembly (M00-T13);
 * `mkdtempSync` and `tmpdir` are for the throw-away user-data folder of spike S-12 (M00-T15).
 *
 * REMOVE THIS FILE when `@types/node` is added (it would declare the same modules twice): put
 * `"types": ["node"]` into `packages/tools/tsconfig.json` in the same change.
 */

declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readFileSync(path: string): Uint8Array;
  export function copyFileSync(from: string, to: string): void;
  export function mkdirSync(path: string, options?: { recursive: true }): void;
  export function mkdtempSync(prefix: string): string;
  export function readdirSync(path: string, options?: { recursive: true }): string[];
  export function existsSync(path: string): boolean;
  export function appendFileSync(path: string, data: string): void;
  export function writeFileSync(path: string, data: string): void;
  export function cpSync(from: string, to: string, options?: { recursive?: boolean }): void;
  export function renameSync(from: string, to: string): void;
  export function rmSync(path: string, options?: { force?: boolean; recursive?: boolean }): void;
}

declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
  export function dirname(path: string): string;
  export function basename(path: string, suffix?: string): string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
  export function pathToFileURL(path: string): URL;
}

declare module 'node:child_process' {
  export interface SpawnSyncResult {
    status: number | null;
    stdout: string;
    stderr: string;
    error?: Error;
  }
  export function spawnSync(
    command: string,
    args: readonly string[],
    options: {
      cwd?: string;
      encoding: 'utf8';
      maxBuffer?: number;
      timeout?: number;
      env?: Record<string, string | undefined>;
      stdio?: readonly ('ignore' | 'pipe' | 'inherit')[];
    },
  ): SpawnSyncResult;
}

declare module 'node:worker_threads' {
  export class Worker {
    constructor(url: URL, options?: { workerData?: unknown });
    on(event: 'message', listener: (value: unknown) => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
    on(event: 'exit', listener: (code: number) => void): this;
    terminate(): Promise<number>;
  }
  export const parentPort: { postMessage(value: unknown): void } | null;
  export const workerData: unknown;
}

declare module 'node:os' {
  export function homedir(): string;
  export function userInfo(): { uid: number };
  export function tmpdir(): string;
}

declare module 'node:crypto' {
  export interface Hash {
    update(data: string | Uint8Array): Hash;
    digest(): Uint8Array;
    digest(encoding: 'hex'): string;
  }
  export function createHash(algorithm: 'sha256'): Hash;
  export function createVerify(algorithm: string): {
    update(data: string): void;
    verify(publicKeyPem: string, signature: string, encoding: 'base64'): boolean;
  };
}

declare const process: {
  readonly argv: readonly string[];
  readonly execPath: string;
  readonly platform: string;
  readonly version: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  exitCode: number | undefined;
  cwd(): string;
};

declare const performance: {
  now(): number;
};

declare const console: {
  log(...args: unknown[]): void;
  error(...args: unknown[]): void;
};

declare function fetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

interface AbortSignal {
  readonly aborted: boolean;
}

declare const AbortSignal: {
  timeout(milliseconds: number): AbortSignal;
};

interface ImportMeta {
  readonly url: string;
}

declare class URL {
  constructor(url: string, base?: string);
  readonly href: string;
}

declare class URLSearchParams {
  constructor(init?: Record<string, string>);
  toString(): string;
}

declare class TextEncoder {
  encode(text: string): Uint8Array;
}

declare class TextDecoder {
  constructor(label?: 'utf-8', options?: { fatal?: boolean });
  decode(bytes: Uint8Array): string;
}

declare namespace WebAssembly {
  function validate(bytes: Uint8Array): boolean;
  interface Module {
    readonly [Symbol.toStringTag]: string;
  }
  const Module: {
    new (bytes: Uint8Array): Module;
    imports(module: Module): { module: string; name: string; kind: string }[];
  };
  class Memory {
    constructor(descriptor: { initial: number; maximum?: number; shared?: boolean });
    readonly buffer: ArrayBuffer | SharedArrayBuffer;
  }
  class Instance {
    constructor(module: Module, imports?: Record<string, Record<string, unknown>>);
    readonly exports: Record<string, unknown>;
  }
}
