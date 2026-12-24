/**
 * How a shared memory layout is described: regions, parts of regions and records (M2 plan 3.5; IMP-03).
 *
 * @remarks
 * Owns: the descriptor types, the offsets that follow from a descriptor and the check that nothing in it
 * overlaps or is misaligned.
 * Does not own: a layout (`terrain-regions.layout.ts`); the generated constants
 * (`terrain-regions.generated.ts`, `crates/tk-core/src/layout_gen.rs`) or their writer
 * (`packages/tools/src/layout/gen-layout.ts`).
 * Runs in: Node, while the constants are generated. Nothing that ships imports it.
 *
 * INVARIANT: a record is laid out as C lays it out, each field at a multiple of its size, so the Rust
 * twin is a plain `repr(C)` struct. A gap is never implied: it is a field that says so.
 */

/** The element types, with their size in bytes. */
export const ELEMENT_BYTES = { u8: 1, i16: 2, u16: 2, i32: 4, u32: 4 } as const;
/** The name of an element type. */
export type ElementType = keyof typeof ELEMENT_BYTES;

/** One field of a record; `count` makes it an array. */
export interface FieldSpec {
  readonly name: string;
  readonly type: ElementType;
  readonly count?: number;
  readonly doc: string;
}

/** A record of `bytes` bytes that its fields fill exactly, in this order. */
export interface RecordSpec {
  readonly name: string;
  readonly bytes: number;
  readonly doc: string;
  readonly fields: readonly FieldSpec[];
}

/** A range of the fixed part of the memory. */
export interface RegionSpec {
  readonly name: string;
  readonly bytes: number;
  /** Who may write it. */
  readonly writer: string;
  readonly doc: string;
}

/** An array inside a region: `count` elements or records. */
export interface PartSpec {
  readonly name: string;
  readonly region: string;
  /** Byte offset inside the region. */
  readonly at: number;
  /** An element type or the name of a record. */
  readonly of: string;
  readonly count: number;
  readonly writer: string;
  readonly doc: string;
}

/** A whole layout. The regions follow each other from offset 0 without a gap. */
export interface LayoutSpec {
  readonly name: string;
  readonly version: number;
  /** The first word of the memory's header. */
  readonly magic: number;
  readonly regions: readonly RegionSpec[];
  readonly parts: readonly PartSpec[];
  readonly records: readonly RecordSpec[];
  /** Names of the counter slots, by slot. */
  readonly counters: Readonly<Record<string, number>>;
  /** Other numbers that both languages need. */
  readonly numbers: Readonly<Record<string, { readonly value: number; readonly doc: string }>>;
}

/** The byte offset of each field of `record`, by name. */
export function fieldOffsets(record: RecordSpec): Readonly<Record<string, number>> {
  const offsets: Record<string, number> = {};
  let at = 0;
  for (const field of record.fields) {
    offsets[field.name] = at;
    at += ELEMENT_BYTES[field.type] * (field.count ?? 1);
  }
  return offsets;
}

/** The byte offset of each region, by name. */
export function regionOffsets(layout: LayoutSpec): Readonly<Record<string, number>> {
  const offsets: Record<string, number> = {};
  let at = 0;
  for (const region of layout.regions) {
    offsets[region.name] = at;
    at += region.bytes;
  }
  return offsets;
}

/** Bytes of one element of `part`, or 0 when it names no element type and no record. */
export function elementBytes(layout: LayoutSpec, part: PartSpec): number {
  if (Object.hasOwn(ELEMENT_BYTES, part.of)) return ELEMENT_BYTES[part.of as ElementType]; // SAFETY: hasOwn just checked it
  return layout.records.find((record) => record.name === part.of)?.bytes ?? 0;
}

/** What is wrong with `layout`, one line each; empty when it can be generated from. */
export function layoutFaults(layout: LayoutSpec): string[] {
  const faults: string[] = [];
  for (const record of layout.records) {
    const offsets = fieldOffsets(record);
    let end = 0;
    for (const field of record.fields) {
      const size = ELEMENT_BYTES[field.type];
      end = (offsets[field.name] ?? 0) + size * (field.count ?? 1);
      if ((offsets[field.name] ?? 0) % size !== 0)
        faults.push(`${record.name}.${field.name} is misaligned`);
    }
    if (end !== record.bytes)
      faults.push(`${record.name} has ${String(end)} bytes of fields, not ${String(record.bytes)}`);
  }
  for (const region of layout.regions) {
    let end = 0;
    const inside = layout.parts.filter((part) => part.region === region.name);
    for (const part of inside.toSorted((a, b) => a.at - b.at)) {
      const bytes = elementBytes(layout, part);
      if (bytes === 0) faults.push(`${part.name} is an array of the unknown type ${part.of}`);
      // 64: a cache line, so that no two parts share one.
      if (part.at % 64 !== 0) faults.push(`${part.name} does not start at a multiple of 64`);
      if (part.at < end) faults.push(`${part.name} overlaps the part before it`);
      end = part.at + bytes * part.count;
    }
    if (end > region.bytes) faults.push(`${region.name} is smaller than its parts`);
  }
  for (const part of layout.parts) {
    if (!layout.regions.some((region) => region.name === part.region))
      faults.push(`${part.name} is in the unknown region ${part.region}`);
  }
  return faults;
}
