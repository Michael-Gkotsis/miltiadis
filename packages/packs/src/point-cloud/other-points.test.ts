/** Points of drones in other formats than LAS: each gives the same points, and a damaged file gives none or an error. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { openDecoders } from '../decoders.ts';
import { withFile } from '../open-file.ts';
import { openLas, pointsOf } from './las.ts';
import { isCloud, lasCopyOf, pointFormatOf } from './other-points.ts';

/** Written once by pye57 with libE57Format: the points below in a scan that is turned and moved, with whole numbers. */
const SCAN = resolve(import.meta.dirname, '../../fixtures/slope.e57');
const [WEST, SOUTH] = [600_000, 4_400_000] as const;

const steps = Array.from({ length: 20 }, (_, i) => i / 2 + 0.25);
const points = steps.flatMap((y) =>
  steps.map((x) => [WEST + x, SOUTH + y, 300 + x / 10 + y / 20] as const),
);
const count = points.length;

/** Records of three doubles and a class. */
function records(isLittle: boolean): Buffer {
  const bytes = Buffer.alloc(count * 25);
  for (const [i, point] of points.entries()) {
    for (const [axis, value] of point.entries()) {
      if (isLittle) bytes.writeDoubleLE(value, i * 25 + axis * 8);
      else bytes.writeDoubleBE(value, i * 25 + axis * 8);
    }
    bytes[i * 25 + 24] = 2;
  }
  return bytes;
}
const lines = (separator: string, change = (text: string) => text): string =>
  points.map((point) => change(point.map((value) => value.toFixed(4)).join(separator))).join('\n');
const ply = (format: string, faces = 0): string =>
  `ply\nformat ${format} 1.0\ncomment made here\nelement vertex ${String(count)}\nproperty double x\n` +
  `property double y\nproperty double z\nproperty uchar class\nelement face ${String(faces)}\n` +
  'property list uchar int vertex_indices\nend_header\n';
const pcd = (kind: string): string =>
  '# .PCD v0.7\nVERSION 0.7\nFIELDS x y z classification\nSIZE 8 8 8 1\nTYPE F F F U\nCOUNT 1 1 1 1\n' +
  `WIDTH ${String(count)}\nHEIGHT 1\nPOINTS ${String(count)}\nDATA ${kind}\n`;

/** Points with all values of a field together, packed by LZF as plain bytes and, for the classes, as a repeat. */
function packed(): Buffer {
  const own = records(true);
  const fields = [0, 1, 2].map((axis) =>
    Buffer.concat(points.map((_, i) => own.subarray(i * 25 + axis * 8, i * 25 + axis * 8 + 8))),
  );
  const plain = Buffer.concat(fields);
  const runs: Buffer[] = [];
  for (let at = 0; at < plain.length; at += 32) {
    const run = plain.subarray(at, at + 32);
    runs.push(Buffer.from([run.length - 1]), run);
  }
  // One class, and then the byte before again and again: 264 at most in one go.
  runs.push(Buffer.from([0, 2, 0xe0, 255, 0, 0xe0, count - 1 - 264 - 9, 0]));
  const lengths = Buffer.alloc(8);
  const body = Buffer.concat(runs);
  lengths.writeUInt32LE(body.length, 0);
  lengths.writeUInt32LE(count * 25, 4);
  return Buffer.concat([Buffer.from(pcd('binary_compressed')), lengths, body]);
}

const FILES: Readonly<Record<string, Buffer | string>> = {
  'little.ply': Buffer.concat([Buffer.from(ply('binary_little_endian')), records(true)]),
  'big.ply': Buffer.concat([Buffer.from(ply('binary_big_endian')), records(false)]),
  'written.ply': ply('ascii') + lines(' ', (line) => `${line} 2`),
  'plain.pcd': Buffer.concat([Buffer.from(pcd('binary')), records(true)]),
  'packed.pcd': packed(),
  'scan.e57': readFileSync(SCAN),
  'pix4d.xyz': lines(' ', (line) => `${line} 90 80 70`),
  'comma.txt': `X;Y;Z\n${lines(';', (line) => line.replaceAll('.', ','))}`,
  'pdal.csv': `"X","Y","Z","Red"\n${lines(',', (line) => `${line},90`)}`,
};

test(
  'points of every format are the same ones, and a damaged file ends in words',
  {
    tags: ['format', 'slow'],
  },
  async () => {
    const folder = mkdtempSync(join(tmpdir(), 'other-points-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const workDir = join(folder, 'work');
    mkdirSync(workDir);
    const write = (name: string, bytes: Buffer | string): string => {
      const path = join(folder, name);
      writeFileSync(path, bytes);
      return path;
    };
    const copyOf = (path: string) => lasCopyOf(path, pointFormatOf(path) ?? 'text', workDir);
    const decoders = await openDecoders();
    for (const [name, bytes] of Object.entries(FILES)) {
      const copy = await copyOf(write(name, bytes));
      if (typeof copy === 'string') throw new Error(`${name}: ${copy}`);
      await withFile(copy.path, (file) => {
        const las = openLas(file);
        const run = las && pointsOf(file, las, decoders).next();
        expect(run?.count, name).toBe(count);
        const off = points.flatMap((point, i) =>
          ([0, 1, 2] as const).map((axis) =>
            Math.abs((run?.coordinate(i, axis) ?? 0) - point[axis]),
          ),
        );
        expect(Math.max(...off), name).toBeLessThan(0.0011);
        expect(run?.classOf(5), name).toBe(/ply|pcd/.test(name) ? 2 : 1);
      });
    }
    // Measured points without colours are heights that somebody chose, and no cloud.
    expect(await isCloud(join(folder, 'pdal.csv'))).toBe(true);
    expect(await isCloud(write('measured.csv', `x,y,z\n${lines(',')}`))).toBe(false);
    const cloudOf = async (name: string, header: string, change: (cells: string[]) => string[]) => {
      const rows = lines(',').split('\n');
      const text = rows.map((row, i) => change([...row.split(','), String(i % 9)]).join(','));
      const copy = await copyOf(write(name, [header, ...text].join('\n')));
      if (typeof copy === 'string') return copy;
      return withFile(copy.path, (file) => {
        const { count: read, min, max } = openLas(file) ?? {};
        return { count: read, minZ: min?.[2], maxZ: max?.[2], west: min?.[0] };
      });
    };
    // An empty cell keeps its place, and what lies in a column is what its name says.
    const right = { minZ: 300.0375, maxZ: 301.4625, west: WEST + 0.25 };
    const names = 'X,Y,Z,Red';
    const gaps = await cloudOf('gaps.csv', names, ([x = '', y = '', z = '', red = '']) =>
      red === '4' ? [x, y, '', red] : red === '5' ? ['', y, z, red] : [x, y, z, red],
    );
    expect(gaps).toMatchObject({ ...right, count: 312 });
    const time = await cloudOf('time.csv', '//X [m],Y [m],GPS Time,Z [m],Red', (cells) => [
      ...cells.slice(0, 2),
      '5',
      ...cells.slice(2),
    ]);
    expect(time).toMatchObject({ ...right, count });
    const numbered = await cloudOf('number.csv', 'n,x,y,z,red', (cells) => ['7', ...cells]);
    expect(numbered).toMatchObject({ ...right, count });
    // Names that say nothing, or more names than numbers, leave open which column is the height.
    const same = (cells: string[]) => cells;
    expect(await cloudOf('unknown.csv', 'Nr,Rechtswert,Hochwert,Hoehe', same)).toBe('unreadable');
    expect(await cloudOf('more.csv', 'X,Y,Time,Z,Red', same)).toBe('unreadable');
    // Greek names in both encodings, a code between the coordinates, and a mark at the start.
    const codes = ([x = '', y = '', z = '']: string[]) => [x, y, '101', z];
    expect(await cloudOf('greek.txt', '\uFEFFΧ,Υ,ΚΩΔ,Υψόμετρο', codes)).toMatchObject({
      ...right,
      count,
    });
    expect(await cloudOf('kod.txt', 'Rechtswert Hochwert Punkt Art Hoehe', codes)).toBe(
      'unreadable',
    );
    const windows = Buffer.from([0xd7, 0x2c, 0xd5, 0x2c, 0xca, 0xd9, 0xc4, 0x2c, 0xc6, 0x0a]);
    const coded = lines(',')
      .split('\n')
      .map((row) => row.replace(/,([^,]+)$/, ',101,$1'));
    const old = await copyOf(
      write('windows.txt', Buffer.concat([windows, Buffer.from(coded.join('\n'))])),
    );
    if (typeof old === 'string') throw new Error(old);
    await withFile(old.path, (file) => {
      expect(openLas(file)).toMatchObject({ count, min: [right.west, SOUTH + 0.25, right.minZ] });
    });
    // Heights in feet, and the places of a camera, are no ground in metres.
    expect(await cloudOf('feet.txt', 'X,Y,Z (ft),Red', same)).toBe('unreadable');
    expect(await cloudOf('survey.txt', 'X,Y,Z(ftUS),Red', same)).toBe('unreadable');
    expect(await cloudOf('blanks.txt', 'N E Z', same)).toBe('unreadable');
    expect(await cloudOf('twice.txt', 'E,N,h,H', same)).toBe('unreadable');
    expect(await cloudOf('split.txt', 'Easting Northing Elev_ft', same)).toBe('unreadable');
    expect(await cloudOf('cameras.txt', 'X,Y,Z,Omega', same)).toBe('unreadable');
    expect(await isCloud(write('classes.csv', `x,y,z,class\n${lines(',')}`))).toBe(false);
    expect(await copyOf(write('mesh.ply', ply('ascii', 1)))).toBe('no-map');
    expect(await copyOf(write('letter.txt', 'Dear survey,\nno points\n'))).toBe('unreadable');

    const outcomes = new Map<string, number>();
    for (const [name, bytes] of Object.entries(FILES)) {
      const whole = Buffer.from(bytes);
      const cuts = [0.3, 0.7].map((share) => whole.subarray(0, Math.floor(whole.length * share)));
      const changed = Array.from({ length: 25 }, (_, i) => {
        const copy = Buffer.from(whole);
        copy[(i * 97) % Math.min(copy.length, 1500)] = (i * 101 + 255) % 256;
        return copy;
      });
      for (const [i, damaged] of [...cuts, ...changed].entries()) {
        const found = await copyOf(write(`${String(i)}-${name}`, damaged));
        const outcome = typeof found === 'string' ? found : 'read';
        outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
      }
    }
    expect(outcomes.get('unreadable')).toBeGreaterThan(20);
    expect(outcomes.get('read')).toBeGreaterThan(20);
  },
);
