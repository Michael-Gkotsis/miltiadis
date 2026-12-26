import { expect, test } from 'vitest';
import { archiveProblems, type ArchiveEntry } from './archive.ts';
import { withNsisChecksum } from './cross-windows.ts';
import { debVersion } from './deb.ts';
import { fuseTable } from './fuses.ts';

test(
  'the release fuses are the nine of M0 plan 11.2 and the end-to-end build changes one',
  { tags: ['security'] },
  () => {
    // Expected values: M0 plan section 11.2 (STD-SEC-10), written out by hand.
    const plan = {
      RunAsNode: false,
      EnableCookieEncryption: true,
      EnableNodeOptionsEnvironmentVariable: false,
      EnableNodeCliInspectArguments: false,
      EnableEmbeddedAsarIntegrityValidation: true,
      OnlyLoadAppFromAsar: true,
      LoadBrowserProcessSpecificV8Snapshot: false,
      GrantFileProtocolExtraPrivileges: false,
      WasmTrapHandlers: true,
    };
    expect(fuseTable('release')).toEqual(plan);
    expect(fuseTable('e2e')).toEqual({ ...plan, EnableNodeCliInspectArguments: true });
  },
);

const file = (path: string): ArchiveEntry => ({ path, kind: 'file', unpacked: false });

const BUILT = [
  'package.json',
  'build-manifest.json',
  'gdal-files.json',
  'out/main/index.js',
  'out/main/utility-entry.js',
  'out/main/pack-builder-entry.js',
  'out/main/egm96-15.tif',
  'out/main/decoders.wasm',
  'out/main/pdf-data/iccs/CGATS001Compat-v2-micro.icc',
  'out/renderer/assets/pdf-page.js',
  'out/main/worker-BUdpvp2l.js',
  'out/preload/index.cjs',
  'out/renderer/index.html',
  'out/renderer/kernels.wasm',
  'out/renderer/assets/index-C38vejX3.js',
  'out/renderer/assets/index-hVK1g7Nz.css',
].map(file);

test(
  'an archive with anything but our build, or with a part of it missing, is refused',
  { tags: ['security'] },
  () => {
    expect(archiveProblems(BUILT)).toEqual([]);
    const strays: readonly ArchiveEntry[] = [
      file('node_modules/react/index.js'),
      file('out/renderer/assets/index-C38vejX3.js.map'),
      file('out/renderer/spikes/s01.html'),
      file('out/renderer/assets/s11-Dk2x.js'),
      file('out/main/s12-entry.js'),
      file('.env'),
      { path: 'out/main/link.js', kind: 'link', unpacked: false },
      { path: 'out/main/native.js', kind: 'file', unpacked: true },
    ];
    for (const stray of strays) {
      expect(archiveProblems([...BUILT, stray]), stray.path).toHaveLength(1);
    }
    expect(archiveProblems(BUILT.filter((e) => !e.path.endsWith('kernels.wasm')))).toHaveLength(1);
  },
);

test(
  'an uninstaller carries the checksum that its own integrity check expects',
  { tags: ['format'] },
  () => {
    // The published CRC-32 check value: 0xcbf43926 for "123456789". NSIS leaves out the first 512 bytes.
    const program = Buffer.concat([
      Buffer.alloc(512, 7),
      Buffer.from('123456789'),
      Buffer.alloc(4),
    ]);
    const out = Buffer.from(withNsisChecksum(program));
    expect(out.subarray(-4).toString('hex')).toBe('2639f4cb');
    expect(out.subarray(0, -4)).toEqual(program.subarray(0, -4));
  },
);

test('a Debian version sorts after that of an earlier commit', { tags: ['format'] }, () => {
  const of = (appVersion: string, commitSeconds: number): string =>
    debVersion({ appVersion, commit: '9afb164a6d661c', commitSeconds });
  // 1,000,000,000 s after 1970 is 01:46:40 UTC on 9 September 2001.
  expect(of('0.1.0', 1_000_000_000)).toBe('0.1.0+200109090146.9afb164');
  // Debian compares the runs of digits as numbers, so a time of fixed length sorts by time.
  expect(of('0.1.0', 1_000_000_060) > of('0.1.0', 1_000_000_000)).toBe(true);
  // The application's version counts first.
  expect(of('0.1.1', 0) > of('0.1.0', 1_000_000_000)).toBe(true);
});
