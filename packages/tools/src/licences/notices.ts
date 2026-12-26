/**
 * The text of `THIRD-PARTY-NOTICES.txt`: every shipped package, the bundled fonts, the Rust code in
 * the kernel module and the decoders, the routines ported by hand and what the installers add, each with its licence and
 * copyright.
 *
 * @remarks
 * Owns: finding the licence files, what stands in for a missing one (`supplied.json`, `texts/`) and the
 * layout of the file.
 * Does not own: which packages ship (`shipped.ts`), whether their licences are allowed (`report.ts`) or
 * Electron's and Chromium's own notices, which Electron's download brings.
 * Runs in: Node 24 and 26 only.
 *
 * INVARIANT: the same input gives the same bytes on both systems: sorted by code units, LF, no date and
 * no path.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Installed, Lists } from './report.ts';

/** The file's name beside the application, and its place in the repository. */
export const NOTICES_NAME = 'THIRD-PARTY-NOTICES.txt';
export const NOTICES_PATH = `packages/app/${NOTICES_NAME}`;

/** The files of Electron's download that stay beside the program; the notices point to them. */
export const ELECTRON_NOTICES = ['LICENSE.electron.txt', 'LICENSES.chromium.html'] as const;

const FONTS = 'packages/app/src/renderer/app/styles/fonts';

/** One thing that the notices name, with the texts that belong to it. */
interface Component {
  readonly title: string;
  readonly licence: string;
  readonly texts: readonly string[];
}

const normalise = (text: string): string =>
  text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/^\n+|\n+$/g, '');

const read = (...path: string[]): string => normalise(readFileSync(join(...path), 'utf8'));

/** The licences whose standard text may stand in for a licence file that a package lacks. */
const SUPPLIABLE: readonly string[] = ['BSD-3-Clause', 'MIT'];

const standardText = (name: string): string =>
  normalise(readFileSync(new URL(`texts/${name}.txt`, import.meta.url), 'utf8'));

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Folders of a package that ship as they are and have licence files of their own. */
const SHIPPED_FOLDERS: Readonly<Record<string, readonly string[]>> = {
  'pdfjs-dist': ['cmaps', 'iccs', 'standard_fonts', 'wasm'],
};

/** The licence files of a package folder, and its `NOTICE` files. */
function licenceFiles(folder: string): string[] {
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isFile() && /^((un)?licen[cs]e|copying|copyright|notice)/i.test(e.name))
    .map((e) => e.name)
    .filter((name) => !/\.([cm]?[jt]s|json)$/.test(name))
    .sort(compare);
  return files.some((name) => !/^notice/i.test(name)) ? files : [];
}

function packageComponent(
  found: Installed,
  supplied: Readonly<Record<string, { readonly copyright?: string }>>,
  problems: string[],
): Component {
  const { name, version, licence, path } = found;
  let texts = licenceFiles(path).map((file) => read(path, file));
  // Vite's file goes on to the licences of what Vite itself bundles, none of which is its helper.
  if (name === 'vite') {
    texts = texts.map((text) =>
      normalise(text.split('\n# Licenses of bundled dependencies')[0] ?? ''),
    );
  }
  for (const folder of SHIPPED_FOLDERS[name] ?? []) {
    texts.push(...licenceFiles(join(path, folder)).map((file) => read(path, folder, file)));
  }
  if (texts.length === 0) {
    const copyright = supplied[`${name}@${version}`]?.copyright;
    if (copyright === undefined || !SUPPLIABLE.includes(licence)) {
      problems.push(
        `${name}@${version}: no licence file; supplied.json needs its copyright line (and texts/ the text of ${licence})`,
      );
    } else texts = [`${copyright}\n\n${standardText(licence)}`];
  }
  return { title: `${name} ${version}`, licence, texts };
}

function fontComponents(root: string, lists: Lists, problems: string[]): Component[] {
  const { fonts } = JSON.parse(read(root, FONTS, 'fonts.json')) as {
    fonts: readonly { family: string; version: string; licence: string }[];
  };
  const families = new Map(fonts.map((font) => [`${font.family} ${font.version}`, font.licence]));
  return [...families].map(([title, file]) => {
    const text = read(root, FONTS, file);
    const licence = 'OFL-1.1';
    if (!text.includes('SIL OPEN FONT LICENSE Version 1.1') || !lists.fonts.includes(licence)) {
      problems.push(`${title}: ${file} is not the ${licence} text that a bundled font needs`);
    }
    return { title: `${title} (font)`, licence, texts: [text] };
  });
}

/** The crates in `decoders.wasm`, by its lockfile, with their licence files from `vendor/cargo`. */
function crateComponents(root: string, problems: string[]): Component[] {
  const lock = read(root, 'decoders/Cargo.lock');
  const all = [...lock.matchAll(/^name = "([^"]+)"\nversion = "([^"]+)"\nsource = /gm)];
  return all.flatMap(([, name = '', version = '']) => {
    // It asks the compiler for its version while num-traits is built, and is no part of the module.
    if (name === 'autocfg') return [];
    const folder = join(root, 'vendor/cargo', name);
    const licence = /^license = "([^"]+)"/m.exec(read(folder, 'Cargo.toml'))?.[1] ?? '';
    const texts = licenceFiles(folder).map((file) => read(folder, file));
    if (licence === '' || texts.length === 0) problems.push(`${name}@${version}: no licence file`);
    return [{ title: `${name} ${version} (compiled into decoders.wasm)`, licence, texts }];
  });
}

/** The Rust standard library, which the compiler puts into the modules. */
function rustComponent(root: string): Component {
  const channel = /^channel\s*=\s*"([^"]+)"/m.exec(read(root, 'rust-toolchain.toml'))?.[1];
  if (channel === undefined) throw new Error('licences: rust-toolchain.toml has no channel');
  const holder = 'Copyright: The Rust Project Developers (see https://thanks.rust-lang.org)';
  return {
    title: `Rust core library ${channel} (compiled into kernels.wasm), and with the rest of its standard library and the parts of that, hashbrown and dlmalloc, into decoders.wasm`,
    licence: 'MIT OR Apache-2.0',
    texts: [`${holder}\n\n${standardText('MIT')}`, standardText('Apache-2.0')],
  };
}

/** The fdlibm routines that `@miltiadis/domain/det-math` ports, which ask to keep their notice. */
function portedComponent(): Component {
  return {
    title:
      'fdlibm, from FreeBSD msun (ported to TypeScript in the application), source: https://github.com/freebsd/freebsd-src/tree/main/lib/msun',
    licence: 'SunPro',
    texts: [standardText('SunPro')],
  };
}

/** What electron-builder puts around the application: `installer-parts.json`. */
function installerComponents(): Component[] {
  const { parts } = JSON.parse(
    readFileSync(new URL('installer-parts.json', import.meta.url), 'utf8'),
  ) as {
    parts: readonly { title: string; licence: string; text: string; source: string }[];
  };
  return parts.map(({ title, licence, text, source }) => ({
    title: `${title}, source: ${source}`,
    licence,
    texts: [standardText(text)],
  }));
}

function render(components: readonly Component[]): string {
  const blocks = new Map<string, string[]>();
  for (const { title, texts } of components) {
    for (const text of texts) blocks.set(text, [...(blocks.get(text) ?? []), title]);
  }
  const rule = (mark: string): string => mark.repeat(80);
  const lines = [
    'GENERATED: by `pnpm tools licences` from pnpm-lock.yaml and the installed packages. Do not edit.',
    '',
    'THIRD-PARTY NOTICES',
    '',
    'Miltiadis holds software and fonts of other authors. They are listed here, and their licence',
    'texts and copyright notices follow. Electron and Chromium, which run the application, have their',
    `notices in ${ELECTRON_NOTICES.join(' and ')} beside this file.`,
    '',
    'New packs are built by GDAL and the libraries it uses, which run as programs of their own from the',
    'folder resources/gdal. Their notices and licence texts are in resources/gdal/licences. One of them,',
    'GEOS, is under the GNU Lesser General Public License 2.1: you may put your own build of it in place',
    'of the file libgeos_c. Its exact source is handed over beside each download of the application.',
    '',
    'New packs use the geoid EGM96 for heights that count from the ellipsoid. The National',
    'Geospatial-Intelligence Agency (NGA) of the United States published it as public domain. The file is',
    'us_nga_egm96_15.tif of PROJ-data (https://github.com/OSGeo/PROJ-data).',
    '',
    ...components.map(({ title, licence }) => `- ${title}: ${licence}`),
  ];
  for (const [text, titles] of blocks) {
    lines.push('', rule('='), ...titles, rule('-'), '', text);
  }
  return `${lines.join('\n')}\n`;
}

/** The notices for the shipped packages among `installed`, and what could not be written. */
export function noticesOf(
  root: string,
  shipped: ReadonlySet<string>,
  installed: readonly Installed[],
  lists: Lists,
): { text: string; problems: string[] } {
  const supplied = JSON.parse(
    readFileSync(new URL('supplied.json', import.meta.url), 'utf8'),
  ) as Record<string, { copyright?: string }>;
  const problems: string[] = [];
  const byKey = new Map(installed.map((p) => [`${p.name}@${p.version}`, p]));
  const packages = [...shipped].sort(compare).flatMap((key) => {
    const found = byKey.get(key);
    if (found === undefined) {
      problems.push(`${key}: ships and is not installed`);
      return [];
    }
    return [packageComponent(found, supplied, problems)];
  });
  const components = [
    ...packages,
    ...fontComponents(root, lists, problems),
    rustComponent(root),
    ...crateComponents(root, problems),
    portedComponent(),
    ...installerComponents(),
  ];
  return { text: render(components), problems };
}
