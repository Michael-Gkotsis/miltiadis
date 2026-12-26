/**
 * The channels that lay out pages, save them as a PDF and print them (ADR-0083; `docs/plans/map-print.md`).
 *
 * @remarks
 * Owns: the five `print:` channels, their limits, and how a page names its pictures.
 * Does not own: composing a page (the renderer) or laying it out (`../main/print/`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * The order is: begin a job, hand over its pages one by one, then save or print it as often as wanted,
 * then cancel. A new job takes the place of the last one.
 *
 * SECURITY: a page is text that the renderer made, and it is shown only in a window that runs no script and
 * reads nothing but its own job. No path crosses IPC: main asks the person where to save.
 */
import { MOST_SHEETS, PRINT_PAPERS, PRINT_TURNS } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** The most pages of a job: all sheets of a map and their overview. */
export const MAX_PRINT_PAGES = MOST_SHEETS * MOST_SHEETS + 1;
/** The most pictures of a page: the pieces of its map, and the paper behind each note and the patterns. */
export const MAX_PAGE_PICTURES = 1024;
/** UNITS: UTF-16 code units. */
export const MAX_PAGE_LENGTH = 16 * 1024 * 1024;
/**
 * UNITS: bytes, all pictures of a page together. An A3 sheet with 300 dots per inch has about five million, and
 * in a dense town about three more for its names.
 */
const MAX_PAGE_PICTURE_BYTES = 32 * 1024 * 1024;

/** The address by which page `page` refers to its picture `index`; both count from 1. */
export const pictureName = (page: number, index: number): string =>
  `${String(page)}-${String(index)}`;

const Job = z.string().check(z.regex(/^[0-9a-f]{32}$/));

/** `print:begin`: starts a job for pages of one paper; a job that was there is given up. */
export const printBegin = defineChannel({
  name: CHANNEL_NAMES.printBegin,
  request: z.strictObject({
    paper: z.enum(PRINT_PAPERS),
    turn: z.enum(PRINT_TURNS),
    title: z.string().check(z.maxLength(200)),
    language: z.enum(['en', 'el']),
  }),
  response: z.strictObject({ job: Job }),
});

/** `print:page`: hands over the next page, an SVG element of the size of the paper, with its pictures (JPEG or PNG). */
export const printPage = defineChannel({
  name: CHANNEL_NAMES.printPage,
  request: z.strictObject({
    job: Job,
    /** The number of the page, one more than that of the page before. */
    page: z.number().check(z.int(), z.gte(1), z.lte(MAX_PRINT_PAGES)),
    svg: z.string().check(z.startsWith('<svg '), z.maxLength(MAX_PAGE_LENGTH)),
    pictures: z.array(z.instanceof(Uint8Array)).check(
      z.maxLength(MAX_PAGE_PICTURES),
      z.refine(
        (all) => all.reduce((sum, { byteLength }) => sum + byteLength, 0) <= MAX_PAGE_PICTURE_BYTES,
      ),
    ),
  }),
  response: z.strictObject({}),
});

/** `print:savePdf`: asks where to save and writes the PDF there; `saved` is false after "Cancel". */
export const printSavePdf = defineChannel({
  name: CHANNEL_NAMES.printSavePdf,
  request: z.strictObject({
    job: Job,
    /** The proposed name, without an extension. */
    name: z.string().check(z.minLength(1), z.maxLength(200)),
  }),
  response: z.strictObject({ saved: z.boolean() }),
});

/** `print:send`: opens the print dialog of the system; `sent` is false after "Cancel". */
export const printSend = defineChannel({
  name: CHANNEL_NAMES.printSend,
  request: z.strictObject({ job: Job }),
  response: z.strictObject({ sent: z.boolean() }),
});

/** `print:cancel`: gives the job up, also while it is laid out; a job that is gone is no error. */
export const printCancel = defineChannel({
  name: CHANNEL_NAMES.printCancel,
  request: z.strictObject({ job: Job }),
  response: z.strictObject({}),
});
