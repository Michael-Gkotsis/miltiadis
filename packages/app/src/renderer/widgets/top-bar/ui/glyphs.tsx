import type { ReactNode } from 'react';

const glyph = (path: string): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** The glyphs of the bar and of the rows of its cards, those of the mock-ups of 26 December 2026. */
export const GLYPHS = {
  undo: glyph('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'),
  redo: glyph('M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'),
  lists: glyph('M3 5h18v14H3zM9 5v14'),
  find: glyph('M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13M15.5 15.5L21 21'),
  bringIn: glyph('M12 3v12M7 10l5 5 5-5M4 14v6h16v-6'),
  keys: glyph('M3 6h18v12H3zM7 10v.01M11 10v.01M15 10v.01M8 14h8'),
  about: glyph('M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 11v6M12 7v.01'),
  tilt: glyph('M3 18l6-12h6l6 12zM6 12h12'),
  whole: glyph('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z'),
  layers: glyph('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'),
  drawings: glyph('M4 4.5h5v5H4zM4 14.5h5v5H4zM13 7h7M13 17h7'),
  keepView: glyph('M7 4h10v16l-5-4-5 4zM12 7v5M9.5 9.5h5'),
  views: glyph('M7 4h10v16l-5-4-5 4z'),
  pack: glyph('M9 5L3.5 7v12L9 17l6 2 5.5-2V5L15 7 9 5zM9 5v12M15 7v12'),
  openPack: glyph('M3 19V5h6l2 3h9v3M3 19l3-8h16l-3 8z'),
  newPack: glyph('M6 3h8l5 5v13H6zM14 3v5h5M12 11v7M8.5 14.5h7'),
  heights: glyph('M3 19l6-10 4 6 2-2 5 6zM18 3v7M15 6l3-3 3 3'),
  join: glyph('M3 6h7v12H3zM14 6h7v12h-7zM10 12h4'),
  sheet: glyph('M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2zM8 9h8M8 13h5'),
  print: glyph('M6 9V3h12v6M3 9h18v8H3zM6 14h12v7H6z'),
  picture: glyph('M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5'),
  film: glyph('M4 5h16v14H4zM8 5v14M16 5v14M4 12h4M16 12h4'),
  send: glyph('M12 15V4M7 8l5-5 5 5M4 14v6h16v-6'),
} as const;
