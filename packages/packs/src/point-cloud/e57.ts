/**
 * Points in E57 files (ASTM E2807), as Metashape, Pix4D and scanners write them.
 *
 * @remarks
 * Owns: the pages of the file, its description in XML, and the packets with the points of each scan.
 * Does not own: pictures and colours in it, which a pack takes from a map picture.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Every page of the file ends with a check sum, which is not looked at: numbers that are damaged show as points
 * outside the box, and lengths are checked at every step.
 */
import { setImmediate as afterMessages } from 'node:timers/promises';
import type { Bytes } from '../open-file.ts';
import { UNSORTED, type AddPoint } from './las-writer.ts';
import { damaged } from './records.ts';

const SIGNATURE = 'ASTM-E57';
const MOST_XML_BYTES = 16 * 1024 * 1024;
const CHECK_BYTES = 4;

/** The bytes between the check sums. */
class Pages {
  readonly #file: Bytes;
  readonly #page: number;

  constructor(file: Bytes, page: number) {
    if (page < 64 || page > 1024 * 1024) throw damaged();
    this.#file = file;
    this.#page = page;
  }

  get length(): number {
    return this.#file.length;
  }

  /** The place among the bytes without check sums of the byte `at` of the file. */
  plain(at: number): number {
    return at - Math.floor(at / this.#page) * CHECK_BYTES;
  }

  /** `length` bytes from the place `at` among the bytes without check sums. */
  read(at: number, length: number): Buffer {
    const inside = this.#page - CHECK_BYTES;
    const [first, last] = [Math.floor(at / inside), Math.floor((at + length - 1) / inside)];
    const start = first * this.#page;
    const end = Math.min(this.#file.length, (last + 1) * this.#page);
    const raw = this.#file.read(start, end - start);
    const out = Buffer.alloc(length);
    let done = 0;
    for (let page = first; page <= last; page += 1) {
      const from = page === first ? at - first * inside : 0;
      const count = Math.min(inside - from, length - done);
      const place = (page - first) * this.#page + from;
      if (place + count > raw.length) throw damaged();
      raw.copy(out, done, place, place + count);
      done += count;
    }
    return out;
  }
}

/** An element of the description. */
interface Node {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: Node[];
  text: string;
}

const LETTERS: Readonly<Record<string, string>> = {
  ...{ '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&apos;': "'" },
};
const unescaped = (text: string): string =>
  text.replace(/&(?:lt|gt|amp|quot|apos);/g, (letter) => LETTERS[letter] ?? letter);

/** The longest tag: a description has names and a few numbers in them. */
const MOST_TAG = 64 * 1024;

/** The elements of `xml`; E57 uses no entities of its own, and none is followed. */
function parsed(xml: string): Node {
  const root: Node = { name: '', attributes: new Map(), children: [], text: '' };
  const open = [root];
  const upTo = (end: string, from: number): number => {
    const at = xml.indexOf(end, from);
    if (at < 0) throw damaged();
    return at;
  };
  let at = 0;
  while (at < xml.length) {
    const top = open.at(-1) ?? root;
    if (xml[at] !== '<') {
      const next = xml.indexOf('<', at);
      const end = next < 0 ? xml.length : next;
      top.text += unescaped(xml.slice(at, end));
      at = end;
    } else if (xml.startsWith('<![CDATA[', at)) {
      const end = upTo(']]>', at);
      top.text += xml.slice(at + 9, end);
      at = end + 3;
    } else if (xml.startsWith('<!--', at)) {
      at = upTo('-->', at) + 3;
    } else {
      const end = upTo('>', at);
      const tag = xml.slice(at + 1, end);
      at = end + 1;
      if (tag.startsWith('?') || tag.startsWith('!')) continue;
      if (tag.startsWith('/')) {
        if (open.length > 1) open.pop();
        continue;
      }
      if (tag.length > MOST_TAG) throw damaged();
      const attributes = new Map(
        [...tag.matchAll(/(?<![\w:.-])([\w:.-]+)\s{0,9}=\s{0,9}(?:"([^"]*)"|'([^']*)')/g)].map(
          ([, key = '', one, other]) => [key, unescaped(one ?? other ?? '')],
        ),
      );
      const [name = ''] = tag.split(/[\s/]/, 1);
      const node: Node = { name, attributes, children: [], text: '' };
      top.children.push(node);
      if (!tag.endsWith('/')) open.push(node);
      if (open.length > 100) throw damaged();
    }
  }
  return root;
}

const childOf = (node: Node | undefined, name: string): Node | undefined =>
  node?.children.find((child) => child.name === name);

/** The number that an element holds; one that is left out is 0. */
function numberIn(node: Node | undefined): number {
  const text = node?.text.trim() ?? '';
  return text === '' ? 0 : Number(text);
}

/** The values of one field, which come in pieces. */
interface Field {
  readonly name: string;
  /** Bits of one value. */
  readonly bits: number;
  /** Values that wait to be read whole. */
  readonly waiting: () => number;
  readonly push: (bytes: Buffer) => void;
  readonly next: () => number;
}

/** A field of the points, by its description. */
function fieldOf({ name, attributes }: Node): Field {
  const type = attributes.get('type');
  let bytes = Buffer.alloc(0);
  let bit = 0;
  const push = (more: Buffer): void => {
    const used = Math.floor(bit / 8);
    bytes = Buffer.concat([bytes.subarray(used), more]);
    bit -= used * 8;
  };
  if (type === 'Float') {
    const size = attributes.get('precision') === 'single' ? 4 : 8;
    return {
      ...{ name, push, bits: size * 8 },
      waiting: () => Math.floor((bytes.length * 8 - bit) / (size * 8)),
      next: () => {
        const at = bit / 8;
        bit += size * 8;
        return size === 4 ? bytes.readFloatLE(at) : bytes.readDoubleLE(at);
      },
    };
  }
  if (type !== 'Integer' && type !== 'ScaledInteger')
    throw damaged(`a field of the type ${type ?? ''}`);
  const whole = (key: string, otherwise: bigint): bigint => {
    const text = attributes.get(key);
    if (text === undefined) return otherwise;
    if (!/^[-+]?\d{1,20}$/.test(text)) throw damaged();
    return BigInt(text.replace('+', ''));
  };
  const least = whole('minimum', -(2n ** 63n));
  const range = whole('maximum', 2n ** 63n - 1n) - least;
  if (range < 0n) throw damaged();
  const bits = range === 0n ? 0 : range.toString(2).length;
  if (bits > 64) throw damaged();
  const isScaled = type === 'ScaledInteger';
  const scale = isScaled ? Number(attributes.get('scale') ?? 1) : 1;
  const offset = isScaled ? Number(attributes.get('offset') ?? 0) : 0;
  const first = Number(least);
  return {
    ...{ name, push, bits },
    waiting: () => (bits === 0 ? Infinity : Math.floor((bytes.length * 8 - bit) / bits)),
    next: () => {
      let [value, done] = [0, 0];
      while (done < bits) {
        const from = bit & 7;
        const taken = Math.min(8 - from, bits - done);
        value += (((bytes[bit >> 3] ?? 0) >> from) & ((1 << taken) - 1)) * 2 ** done;
        done += taken;
        bit += taken;
      }
      return (first + value) * scale + offset;
    },
  };
}

/** Turns and moves a point of one scan to where all of them lie. */
type Pose = (x: number, y: number, z: number) => [number, number, number];

function poseOf(node: Node | undefined): Pose {
  const turn = childOf(node, 'rotation');
  const [w, a, b, c] =
    turn === undefined
      ? [1, 0, 0, 0]
      : (['w', 'x', 'y', 'z'] as const).map((name) => numberIn(childOf(turn, name)));
  const [w0 = 1, a0 = 0, b0 = 0, c0 = 0] = [w, a, b, c];
  const move = childOf(node, 'translation');
  const [dx = 0, dy = 0, dz = 0] = ['x', 'y', 'z'].map((name) => numberIn(childOf(move, name)));
  return (x, y, z) => [
    (1 - 2 * (b0 * b0 + c0 * c0)) * x +
      2 * (a0 * b0 - c0 * w0) * y +
      2 * (a0 * c0 + b0 * w0) * z +
      dx,
    2 * (a0 * b0 + c0 * w0) * x +
      (1 - 2 * (a0 * a0 + c0 * c0)) * y +
      2 * (b0 * c0 - a0 * w0) * z +
      dy,
    2 * (a0 * c0 - b0 * w0) * x +
      2 * (b0 * c0 + a0 * w0) * y +
      (1 - 2 * (a0 * a0 + b0 * b0)) * z +
      dz,
  ];
}

/** Reads one scan. */
async function readScan(pages: Pages, scan: Node, add: AddPoint): Promise<void> {
  const points = childOf(scan, 'points');
  const count = Number(points?.attributes.get('recordCount') ?? 0);
  const section = pages.plain(Number(points?.attributes.get('fileOffset') ?? NaN));
  if (points === undefined || !Number.isSafeInteger(count) || !Number.isSafeInteger(section)) {
    throw damaged();
  }
  if (count === 0) return;
  // Each field has a stream of its own in every packet; fields inside a field come one after another.
  const flat = (node: Node): Node[] =>
    node.attributes.get('type') === 'Structure' ? node.children.flatMap(flat) : [node];
  const fields = (childOf(points, 'prototype')?.children ?? []).flatMap(flat).map(fieldOf);
  // Fields with one value take no room: a small file could name any number of points.
  const bits = fields.reduce((sum, field) => sum + field.bits, 0);
  if (bits < 8 || (count * bits) / 8 > pages.length) throw damaged();
  const at = (name: string): number => fields.findIndex((field) => field.name === name);
  const [x, y, z] = [at('cartesianX'), at('cartesianY'), at('cartesianZ')];
  const [range, azimuth, elevation] = ['Range', 'Azimuth', 'Elevation'].map((name) =>
    at(`spherical${name}`),
  ) as [number, number, number];
  const isRound = x < 0;
  if (isRound ? Math.min(range, azimuth, elevation) < 0 : Math.min(y, z) < 0) throw damaged();
  const invalid = at(isRound ? 'sphericalInvalidState' : 'cartesianInvalidState');
  const kind = fields.findIndex(({ name }) => /(?:^|:)classification$/i.test(name));
  const pose = poseOf(childOf(scan, 'pose'));

  const head = pages.read(section, 32);
  if (head[0] !== 1) throw damaged();
  const end = section + Number(head.readBigUInt64LE(8));
  let place = pages.plain(Number(head.readBigUInt64LE(16)));
  let left = count;
  const values = new Float64Array(fields.length);
  for (let packets = 1; left > 0; packets += 1) {
    if (place + 4 > end) throw damaged('the file ends too early');
    const start = pages.read(place, 6);
    const length = start.readUInt16LE(2) + 1;
    // Packets of an index and empty ones lie between those with points.
    if (start[0] === 1) {
      const packet = pages.read(place, length);
      const streams = packet.readUInt16LE(4);
      if (streams !== fields.length || length < 6 + 2 * streams) throw damaged();
      let from = 6 + 2 * streams;
      for (const [i, field] of fields.entries()) {
        const bytes = packet.readUInt16LE(6 + 2 * i);
        if (from + bytes > length) throw damaged();
        field.push(packet.subarray(from, from + bytes));
        from += bytes;
      }
      const ready = Math.min(left, ...fields.map((field) => field.waiting()));
      for (let i = 0; i < ready; i += 1) {
        for (const [column, field] of fields.entries()) values[column] = field.next();
        const value = (column: number): number => values[column] ?? NaN;
        if (invalid >= 0 && value(invalid) !== 0) continue;
        let point = [value(x), value(y), value(z)];
        if (isRound) {
          const flatRange = value(range) * Math.cos(value(elevation));
          point = [
            flatRange * Math.cos(value(azimuth)),
            flatRange * Math.sin(value(azimuth)),
            value(range) * Math.sin(value(elevation)),
          ];
        }
        add(
          ...pose(point[0] ?? NaN, point[1] ?? NaN, point[2] ?? NaN),
          kind < 0 ? UNSORTED : value(kind),
        );
      }
      left -= ready;
    } else if (start[0] !== 0 && start[0] !== 2) throw damaged();
    place += length;
    if (packets % 200 === 0) await afterMessages();
  }
}

/** Reads the points of all scans in an E57 file, and gives the coordinate system that it states. */
export async function readE57(file: Bytes, add: AddPoint): Promise<string | null> {
  const head = file.read(0, 48);
  if (head.toString('latin1', 0, 8) !== SIGNATURE) throw damaged();
  const [xmlAt, xmlBytes, page] = [24, 32, 40].map((at) => Number(head.readBigUInt64LE(at)));
  if (xmlAt === undefined || xmlBytes === undefined || page === undefined) throw damaged();
  if (xmlBytes > MOST_XML_BYTES) throw damaged();
  const pages = new Pages(file, page);
  const root = childOf(
    parsed(pages.read(pages.plain(xmlAt), xmlBytes).toString('utf8')),
    'e57Root',
  );
  const scans = childOf(root, 'data3D')?.children ?? [];
  for (const scan of scans) await readScan(pages, scan, add);
  const wkt = childOf(root, 'coordinateMetadata')?.text.trim() ?? '';
  return wkt === '' ? null : wkt;
}
