import type { ReactNode } from 'react';
import type { Tool } from '../model/tool-machine.ts';

/** The glyphs of the tools, those of the mock-ups: the rail (`s_main.py`) and the drawing standard. */
export const GLYPHS: Readonly<Record<Tool, ReactNode>> = {
  select: <path d="M5 3l14 8-6 1.5L10 19z" />,
  distance: (
    <>
      <path d="M3 17L17 3l4 4L7 21z" />
      <path d="M7 13l2 2M10 10l2 2M13 7l2 2" />
    </>
  ),
  bearing: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 12l5-6" />
      <path d="M12 3v3" />
    </>
  ),
  area: <path d="M4 7l7-4 9 5-3 11-11 1z" />,
  text: <path d="M5 7V4h14v3M12 4v16M9 20h6" />,
  rings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="10" />
    </>
  ),
  line: <path d="M4 18l6-9 4 5 6-9" />,
  freehand: <path d="M3 14c2-6 4-8 6-4s3 9 6 4 3-7 6-4" />,
  arrow: <path d="M4 20L19 5M10 5h9v9" />,
  corridor: <path d="M4 14L14 4M7 17L17 7M10 20L20 10" />,
  closed: <path d="M12 3.5l8 6-3 10H7l-3-10z" />,
  'free-area': <path d="M7 5c4-2 12 0 13 5s-3 9-8 9-8-3-8-8 1-5 3-6z" />,
  rectangle: <path d="M3.5 6h17v12h-17z" />,
  circle: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 12h8.5" />
    </>
  ),
  ellipse: <ellipse cx="12" cy="12" rx="9" ry="5.5" />,
  sector: <path d="M12 20L4 8c4-4 12-4 16 0z" />,
  'wide-arrow': <path d="M3 17l9-9-2.500-2.500L20 4l-1.500 10.500L16 12l-9 9z" />,
  marker: (
    <>
      <path d="M12 21c-4-5-6-7.500-6-11a6 6 0 0 1 12 0c0 3.500-2 6-6 11z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  note: <path d="M4 4h16v10h-8l-7 6 2-6H4z" />,
};

/** The glyph of `tool` as a picture, for its button. */
export const glyphOf = (tool: Tool): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {GLYPHS[tool]}
  </svg>
);

/** The pencil: drawing as such, in the guide. */
export const PENCIL: ReactNode = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4" />
  </svg>
);
