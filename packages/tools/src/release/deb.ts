/**
 * The Debian package of the application, for Ubuntu 22.04 and later (M14 plan 4.12, risk R-1).
 *
 * @remarks
 * Owns: the tree that is installed, the control file, the call of `dpkg-deb` and the check that the
 * sandbox helper is setuid root.
 * Does not own: the application folder (`package.ts`), its check (`check-fuses.ts`).
 * Runs in: Node 24 and 26 on Linux only. Needs `dpkg-deb`, which every Debian and Ubuntu has.
 *
 * electron-builder has a deb target too, but it downloads `fpm`, a further tool to trust, and its
 * packages run scripts as root. This one holds files only. Debian's own triggers refresh the menu and
 * the icons.
 *
 * `chrome-sandbox` is installed setuid root, as Chromium documents. With it the application keeps its
 * sandbox where the system forbids unprivileged user namespaces (Ubuntu 24.04), and there the AppImage
 * goes without one.
 *
 * The same folder and commit give the same bytes: owners, modes, times and the compression are fixed.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Where the application lies on the user's system, from the root and without the first slash. */
export const DEB_APP_DIR = 'opt/Miltiadis';

/**
 * The libraries that `ldd` names for the executable, as packages of Ubuntu 22.04
 * (`ci/apt-packages.txt`). Ubuntu 24.04 renamed those with an alternative.
 */
const DEPENDS = [
  // The highest version that the runtime asks for is 2.25; 2.35 is that of Ubuntu 22.04.
  'libc6 (>= 2.35)',
  'libasound2t64 | libasound2',
  'libatk-bridge2.0-0t64 | libatk-bridge2.0-0',
  'libatk1.0-0t64 | libatk1.0-0',
  'libatspi2.0-0t64 | libatspi2.0-0',
  'libcairo2',
  'libcups2t64 | libcups2',
  'libdbus-1-3',
  'libdrm2',
  'libexpat1',
  'libgbm1',
  'libglib2.0-0t64 | libglib2.0-0',
  'libgtk-3-0t64 | libgtk-3-0',
  'libnspr4',
  'libnss3',
  'libpango-1.0-0',
  'libx11-6',
  'libx11-xcb1',
  'libxcb1',
  'libxcomposite1',
  'libxdamage1',
  'libxext6',
  'libxfixes3',
  'libxkbcommon0',
  'libxrandr2',
];

const SUMMARY = 'Offline, map-based tactical planning, simulation and after-action review tool';

const DESKTOP_ENTRY = `[Desktop Entry]
Name=Miltiadis
Exec=/${DEB_APP_DIR}/miltiadis
Terminal=false
Type=Application
Icon=miltiadis
StartupWMClass=gr.miltiadis.app
Comment=${SUMMARY}.
Categories=Office;
`;

const COPYRIGHT = `Miltiadis: all rights reserved by its owner.

The licences of the software it contains are in /${DEB_APP_DIR}: THIRD-PARTY-NOTICES.txt,
LICENSE.electron.txt and LICENSES.chromium.html.
`;

/** What a package is made from. */
export interface DebRequest {
  /** The unpacked application folder. */
  readonly folder: string;
  /** The file to write. */
  readonly file: string;
  readonly appVersion: string;
  readonly commit: string;
  /** When the commit was made, in seconds since 1970; no file in the package is younger. */
  readonly commitSeconds: number;
}

/**
 * The version that Debian compares. It carries the commit's time, so that a later build of the same
 * application version is installed over an earlier one.
 */
export function debVersion(request: Omit<DebRequest, 'folder' | 'file'>): string {
  const time = new Date(request.commitSeconds * 1000).toISOString().replace(/\D/g, '').slice(0, 12);
  return `${request.appVersion}+${time}.${request.commit.slice(0, 7)}`;
}

/** Gives everything under `path` the modes 755 and 644, and returns its size in KiB as Debian counts. */
function settle(path: string): number {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) return 1;
  if (!stat.isDirectory()) {
    chmodSync(path, (stat.mode & 0o100) === 0 ? 0o644 : 0o755);
    return Math.ceil(stat.size / 1024);
  }
  chmodSync(path, 0o755);
  return readdirSync(path).reduce((sum, name) => sum + settle(join(path, name)), 1);
}

/** The icons that electron-builder puts into the AppImage, a folder of `<size>x<size>.png`. */
function iconFolder(): string {
  const require = createRequire(createRequire(import.meta.url).resolve('electron-builder'));
  const library = dirname(require.resolve('app-builder-lib/package.json'));
  return join(library, 'templates', 'icons', 'electron-linux');
}

/** Writes the Debian package; throws when `dpkg-deb` is missing or refuses. */
export function writeDeb(request: DebRequest): void {
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-deb-'));
  try {
    const tree = join(temporary, 'tree');
    const write = (path: string, text: string): void => {
      mkdirSync(dirname(join(tree, path)), { recursive: true });
      writeFileSync(join(tree, path), text);
    };
    const app = join(tree, DEB_APP_DIR);
    cpSync(request.folder, app, { recursive: true });
    write('usr/share/applications/gr.miltiadis.app.desktop', DESKTOP_ENTRY);
    write('usr/share/doc/miltiadis/copyright', COPYRIGHT);
    for (const name of readdirSync(iconFolder())) {
      const size = name.replace(/\.png$/, '');
      const icon = join(tree, 'usr/share/icons/hicolor', size, 'apps', 'miltiadis.png');
      cpSync(join(iconFolder(), name), icon);
    }
    mkdirSync(join(tree, 'usr/bin'));
    symlinkSync(`/${DEB_APP_DIR}/miltiadis`, join(tree, 'usr/bin/miltiadis'));
    const size = settle(tree);
    chmodSync(join(app, 'chrome-sandbox'), 0o4755);
    const control = [
      'Package: miltiadis',
      `Version: ${debVersion(request)}`,
      'Architecture: amd64',
      'Maintainer: Miltiadis project <miltiadis@example.invalid>',
      `Installed-Size: ${String(size)}`,
      `Depends: ${DEPENDS.join(', ')}`,
      'Section: misc',
      'Priority: optional',
      `Description: ${SUMMARY}`,
      ' It needs no network and makes no request of any kind.',
    ];
    write('DEBIAN/control', `${control.join('\n')}\n`);
    chmodSync(join(tree, 'DEBIAN'), 0o755);
    chmodSync(join(tree, 'DEBIAN/control'), 0o644);
    // xz, not Ubuntu's default zstd, which the dpkg of older Debian systems cannot read.
    const built = spawnSync(
      'dpkg-deb',
      ['--root-owner-group', '-Zxz', '--build', tree, request.file],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          SOURCE_DATE_EPOCH: String(request.commitSeconds),
          // As a variable: the dpkg of Ubuntu 22.04 does not know the option, and passes this over.
          DPKG_DEB_THREADS_MAX: '4',
        },
        timeout: 600_000,
      },
    );
    if (built.status !== 0) {
      throw new Error(`package: dpkg-deb failed: ${built.error?.message ?? built.stderr}`);
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

/** What is wrong with a package as a package; its application folder is checked by `check-fuses.ts`. */
export function debProblems(file: string): string[] {
  const listed = spawnSync('dpkg-deb', ['--contents', file], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    timeout: 120_000,
  });
  if (listed.status !== 0) return [`${file}: dpkg-deb cannot list it`];
  const helper = listed.stdout.split('\n').find((line) => line.endsWith('/chrome-sandbox'));
  return helper?.startsWith('-rwsr-xr-x root/root ') === true
    ? []
    : [`chrome-sandbox: not setuid root, so the application would not start on Ubuntu 24.04`];
}
