/**
 * Minimal declarations of the Node APIs the tools package uses until `@types/node` is admitted.
 *
 * The M0 plan (section 9.1) gives `tools` the `node` types, but no task before M00-T02 pins
 * `@types/node`, and M00-T02 may add only the formatter and commitlint. This file declares exactly
 * the members that `src/cli.ts` and `src/ci/*.ts` call, so `tsc --build` checks them honestly.
 *
 * REMOVE THIS FILE when `@types/node` is added (it would declare the same modules twice): put
 * `"types": ["node"]` into `packages/tools/tsconfig.json` in the same change.
 */

declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readdirSync(path: string, options?: { recursive: true }): string[];
  export function existsSync(path: string): boolean;
  export function appendFileSync(path: string, data: string): void;
  export function writeFileSync(path: string, data: string): void;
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
    },
  ): SpawnSyncResult;
}

declare module 'node:crypto' {
  export function createVerify(algorithm: string): {
    update(data: string): void;
    verify(publicKeyPem: string, signature: string, encoding: 'base64'): boolean;
  };
}

declare const process: {
  readonly argv: readonly string[];
  readonly execPath: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  exitCode: number | undefined;
  cwd(): string;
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
