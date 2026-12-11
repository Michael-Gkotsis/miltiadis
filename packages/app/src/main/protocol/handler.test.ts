import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { seededInts } from '@miltiadis/domain/testing';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { nodeFilePort, type FilePort } from './files.ts';
import { createAppHandler, type AppRequest, type Rejection } from './handler.ts';
import { createRootRegistry } from './roots.ts';

let dir = '';
let bundleDir = '';
let probeDir = '';
const PROBE = Uint8Array.from({ length: 256 }, (_, i) => (i * 7 + 3) & 0xff);

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'miltiadis-handler-'));
  bundleDir = join(dir, 'bundle');
  probeDir = join(dir, 'probe');
  const outside = join(dir, 'outside');
  for (const d of [bundleDir, probeDir, outside]) mkdirSync(d);
  writeFileSync(join(bundleDir, 'index.html'), '<!doctype html><title>x</title>');
  writeFileSync(join(bundleDir, 'kernels.wasm'), new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
  writeFileSync(join(probeDir, 'probe.bin'), PROBE);
  writeFileSync(join(outside, 'secret.bin'), 'secret');
  // A directory link inside the mounted root that leaves it. A junction needs no privilege on Windows.
  symlinkSync(outside, join(probeDir, 'escape'), 'junction');
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A file port that counts its calls and records every path it was asked about. */
function recordingFiles(): FilePort & { calls: number; paths: string[]; opened: string[] } {
  const seen = { calls: 0, paths: [] as string[], opened: [] as string[] };
  const note = (path: string): void => {
    seen.calls += 1;
    seen.paths.push(path);
  };
  return Object.assign(seen, {
    size: (path: string) => {
      note(path);
      return nodeFilePort.size(path);
    },
    realPath: (path: string) => {
      note(path);
      return nodeFilePort.realPath(path);
    },
    open: (path: string, start?: number, end?: number) => {
      note(path);
      seen.opened.push(path);
      return nodeFilePort.open(path, start, end);
    },
  });
}

function setup(): {
  handle: (request: AppRequest) => Promise<Response>;
  files: ReturnType<typeof recordingFiles>;
  rejected: Rejection[];
} {
  const files = recordingFiles();
  const roots = createRootRegistry();
  roots.mount('~probe', probeDir);
  const rejected: Rejection[] = [];
  const handle = createAppHandler({ bundleDir, roots, files, report: (r) => rejected.push(r) });
  return { handle, files, rejected };
}

function get(url: string, method = 'GET', range?: string): AppRequest {
  const headers = new Headers(range === undefined ? {} : { Range: range });
  return { method, url, headers };
}

/** The policy of M0 plan 4.6, written out here so that a change to `headers.ts` shows as a failing test. */
const EXPECTED_POLICY =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; " +
  "img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; " +
  "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The headers every response must carry, errors included (M0 plan 4.6). */
function expectIsolationHeaders(response: Response, label: string): void {
  const expected: Readonly<Record<string, string>> = {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': EXPECTED_POLICY,
  };
  for (const [name, value] of Object.entries(expected)) {
    expect.soft(response.headers.get(name), `${label}: ${name}`).toBe(value);
  }
}

test(
  'a request that is malformed, traverses, names a device or an unknown mount or type is refused before any file is touched, with the isolation headers and the policy',
  { tags: ['security'] },
  async () => {
    const { handle, files, rejected } = setup();
    const cases: readonly [url: string, method: string, status: number, reason: string][] = [
      ['app://bundle/../x.js', 'GET', 400, 'dot-segment'],
      ['app://bundle/%2e%2e/x.js', 'GET', 400, 'dot-segment'],
      ['app://bundle/a/%2E%2E/x.js', 'GET', 400, 'dot-segment'],
      ['app://bundle/a%5c..%5cb.js', 'GET', 400, 'backslash'],
      ['app://bundle/a%2f..%2fb.js', 'GET', 400, 'dot-segment'],
      ['app://bundle/a%00.js', 'GET', 400, 'nul'],
      ['app://bundle/a%0a.js', 'GET', 400, 'control'],
      ['app://bundle/CON', 'GET', 400, 'device-name'],
      ['app://bundle/com1.txt', 'GET', 400, 'device-name'],
      ['app://bundle/x.js::$DATA', 'GET', 400, 'colon'],
      ['app://bundle/dir./x.js', 'GET', 400, 'trailing-dot-space'],
      ['app://bundle/a%ZZ.js', 'GET', 400, 'decode'],
      ['app://bundle//x.js', 'GET', 400, 'empty-segment'],
      ['app://bundle/x.js?y=1', 'GET', 400, 'query'],
      ['app://other/x.js', 'GET', 400, 'host'],
      ['app://bundle:8080/x.js', 'GET', 400, 'port'],
      ['app://user@bundle/x.js', 'GET', 400, 'userinfo'],
      ['https://bundle/x.js', 'GET', 400, 'scheme'],
      ['app://bundle/~nope/x.bin', 'GET', 404, 'unknown-mount'],
      ['app://bundle/x.exe', 'GET', 404, 'extension'],
      ['app://bundle/noextension', 'GET', 404, 'extension'],
      ['app://bundle/~probe', 'GET', 404, 'not-found'],
      ['app://bundle/index.html', 'POST', 405, 'method'],
    ];
    for (const [url, method, status, reason] of cases) {
      const response = await handle(get(url, method));
      expect.soft(response.status, `${method} ${url}`).toBe(status);
      expectIsolationHeaders(response, `${method} ${url}`);
      expect.soft(rejected.at(-1)?.reason, `${method} ${url}`).toBe(reason);
    }
    expect.soft(rejected.length).toBe(cases.length);
    expect.soft(files.calls, 'a refused request touches no file').toBe(0);
  },
);

test(
  'the bundle root serves a file with its content type, .wasm as application/wasm, answers HEAD without a body and ignores Range',
  { tags: ['security'] },
  async () => {
    const { handle } = setup();
    const page = await handle(get('app://bundle/index.html'));
    expect.soft(page.status).toBe(200);
    expect.soft(page.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect.soft(await page.text()).toBe('<!doctype html><title>x</title>');
    expectIsolationHeaders(page, 'index.html');
    expect.soft(page.headers.get('Accept-Ranges'), 'ranges are for mounted roots').toBeNull();

    const wasm = await handle(get('app://bundle/kernels.wasm'));
    expect.soft(wasm.headers.get('Content-Type')).toBe('application/wasm');
    expect.soft((await wasm.arrayBuffer()).byteLength).toBe(8);

    const head = await handle(get('app://bundle/index.html', 'HEAD'));
    expect.soft(head.status).toBe(200);
    expect.soft(head.headers.get('Content-Length')).toBe('31');
    expect.soft((await head.arrayBuffer()).byteLength).toBe(0);

    const ranged = await handle(get('app://bundle/index.html', 'GET', 'bytes=0-3'));
    expect.soft(ranged.status).toBe(200);
    expect.soft((await ranged.text()).length).toBe(31);
    expectIsolationHeaders(ranged, 'bundle with Range');
  },
);

test(
  'a mounted root answers 206 with the right bytes and Content-Range, 416 with */size, and the whole file for several ranges',
  { tags: ['security'] },
  async () => {
    const { handle } = setup();
    const url = 'app://bundle/~probe/probe.bin';
    const part = await handle(get(url, 'GET', 'bytes=10-19'));
    expect.soft(part.status).toBe(206);
    expect.soft(part.headers.get('Content-Range')).toBe('bytes 10-19/256');
    expect.soft(part.headers.get('Content-Length')).toBe('10');
    expect.soft(part.headers.get('Accept-Ranges')).toBe('bytes');
    expect.soft(new Uint8Array(await part.arrayBuffer())).toEqual(PROBE.subarray(10, 20));
    expectIsolationHeaders(part, '206');

    const tail = await handle(get(url, 'GET', 'bytes=-4'));
    expect.soft(tail.headers.get('Content-Range')).toBe('bytes 252-255/256');
    expect.soft(new Uint8Array(await tail.arrayBuffer())).toEqual(PROBE.subarray(252));

    const beyond = await handle(get(url, 'GET', 'bytes=256-'));
    expect.soft(beyond.status).toBe(416);
    expect.soft(beyond.headers.get('Content-Range')).toBe('bytes */256');
    expectIsolationHeaders(beyond, '416');

    const several = await handle(get(url, 'GET', 'bytes=0-1,4-5'));
    expect.soft(several.status).toBe(200);
    expect.soft(new Uint8Array(await several.arrayBuffer())).toEqual(PROBE);
  },
);

test(
  'a symbolic link that leaves a mounted root is refused with 403, and no byte of the outside file is read',
  { tags: ['security'] },
  async () => {
    const { handle, files, rejected } = setup();
    const response = await handle(get('app://bundle/~probe/escape/secret.bin'));
    expect.soft(response.status).toBe(403);
    expect.soft(await response.text()).toBe('');
    expect.soft(rejected.at(-1)?.reason).toBe('outside-root');
    expectIsolationHeaders(response, 'escape');
    expect.soft(files.opened, 'the outside file was never opened').toEqual([]);
  },
);

test(
  'for random segment strings every path the handler touches lies inside its root, or the request is refused',
  { tags: ['security'] },
  async () => {
    const random = seededInts(0x48414e44);
    const pieces = [
      'a',
      'b.js',
      '.',
      '..',
      '%2e%2e',
      '%2f',
      '%5c',
      '~probe',
      '~',
      ':',
      ' ',
      'CON',
      'x.bin',
      '%00',
      '.js',
      'é',
    ];
    for (let run = 0; run < 100; run += 1) {
      const files = recordingFiles();
      const roots = createRootRegistry();
      roots.mount('~probe', probeDir);
      const handle = createAppHandler({ bundleDir, roots, files, report: () => undefined });
      const count = 1 + random.below(5);
      const path = Array.from(
        { length: count },
        () => pieces[random.below(pieces.length)] ?? 'a',
      ).join('/');
      const response = await handle(get(`app://bundle/${path}`));
      await response.arrayBuffer();
      for (const touched of files.paths) {
        // The bundle root is used as given, a mounted root as its real path; on Windows the runner's
        // temp folder is spelled with 8.3 short names, so both spellings of each root are accepted.
        const roots = [bundleDir, probeDir].flatMap((root) => [root, realpathSync.native(root)]);
        const inside = roots.some((root) => {
          const rel = relative(root, touched);
          return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
        });
        expect.soft(inside, `run ${String(run)}: /${path} touched ${touched}`).toBe(true);
      }
    }
  },
);
