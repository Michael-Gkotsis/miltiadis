import type { ReactNode } from 'react';

/** The glyphs of the studio: 24 units, drawn by the stroke of the button round them. */
const glyph = (path: string): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const BACK = glyph('M19 12H5M11 6l-6 6 6 6');
export const PLAY = glyph('M8 5v14l11-7z');
export const STOP = glyph('M7 5v14M17 5v14');
export const TO_START = glyph('M6 5v14M18 5L9 12l9 7z');
export const TO_END = glyph('M18 5v14M6 5l9 7-9 7z');
export const REPEAT = glyph(
  'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5',
);
export const FILM = glyph('M4 5h16v14H4zM8 5v14M16 5v14M4 12h4M16 12h4');
export const PICTURE = glyph('M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h.01');
export const HELP = glyph(
  'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.5',
);
export const ADD = glyph('M12 5v14M5 12h14');
export const UNDO = glyph('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3');
export const REDO = glyph('M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3');
export const WIDER = glyph('M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 15l5 5M10 7v6M7 10h6');
export const NARROWER = glyph('M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 15l5 5M7 10h6');

const THINGS = {
  line: glyph('M4 18c4 0 3-8 8-8s3-5 8-5'),
  area: glyph('M5 9l8-5 7 6-3 9H7z'),
  rings: glyph('M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'),
  place: glyph('M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z'),
  view: glyph('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4'),
  layer: glyph('M12 4l9 5-9 5-9-5zM3 14l9 5 9-5'),
  words: glyph('M5 6V4h14v2M12 4v16M9 20h6'),
} as const;

export type ThingSort = keyof typeof THINGS;
export const thingGlyph = (sort: ThingSort): ReactNode => THINGS[sort];
