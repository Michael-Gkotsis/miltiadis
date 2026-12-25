/**
 * The document that the hidden window lays out: one page after the other, each one SVG (ADR-0083).
 *
 * @remarks
 * Owns: the document around the pages, its style sheet with the size of the paper, and its content policy.
 * Does not own: the pages, which the renderer composes, or serving the document (`print-files.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the title is the planner's or comes from another person's project, so it is escaped. The pages are
 * put in as they come: the window runs no script, and the policy lets a page draw nothing but the pictures
 * of its own job. It has no `'unsafe-inline'`, so a page sets its look by SVG attributes.
 */
import { sheetFormat, type PaperId, type PaperTurn } from '@miltiadis/domain';

/** What the pages of a job have in common. */
export interface PageSetup {
  readonly paper: PaperId;
  readonly turn: PaperTurn;
  readonly title: string;
  readonly language: 'en' | 'el';
}

/** The content policy of the document and of each of its files. */
export const PRINT_POLICY = [
  "default-src 'none'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** The fonts of a page: the family that its style names, and the file. */
export const PRINT_FONTS = [
  { family: 'Inter', file: 'InterVariable.woff2', weights: '100 900', style: 'normal' },
  { family: 'Inter', file: 'InterVariable-Italic.woff2', weights: '100 900', style: 'italic' },
  {
    family: 'JetBrains Mono',
    file: 'JetBrainsMono-Regular.woff2',
    weights: '400',
    style: 'normal',
  },
] as const;

/** The name of the style sheet beside the document. */
export const STYLE_FILE = 'print.css';

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
const escapeText = (text: string): string => text.replaceAll(/[&<>"]/g, (c) => ESCAPES[c] ?? c);

/** The document of a job. The fonts are named in its head, so that it has not loaded before they have. */
export function printDocument({ title, language }: PageSetup, pages: readonly string[]): string {
  const fonts = PRINT_FONTS.map(
    ({ file }) => `<link rel="preload" as="font" type="font/woff2" href="${file}" crossorigin>`,
  );
  return [
    `<!doctype html><html lang="${language}"><head><meta charset="utf-8">`,
    `<title>${escapeText(title)}</title><link rel="stylesheet" href="${STYLE_FILE}">`,
    ...fonts,
    '</head><body>',
    ...pages.map((page) => `<section>${page}</section>`),
    '</body></html>',
  ].join('');
}

/** The style sheet of a job: one sheet of paper for each page, without a margin of the browser's own. */
export function printStyle({ paper, turn }: PageSetup): string {
  const { widthUm, heightUm } = sheetFormat(paper, turn);
  const [width, height] = [`${String(widthUm / 1000)}mm`, `${String(heightUm / 1000)}mm`];
  const fonts = PRINT_FONTS.map(
    ({ family, file, weights, style }) =>
      `@font-face{font-family:"${family}";src:url("${file}");font-weight:${weights};font-style:${style}}`,
  );
  return [
    `@page{size:${width} ${height};margin:0}`,
    ...fonts,
    'body{margin:0}',
    `section{width:${width};height:${height};overflow:hidden;break-after:page}`,
    'section:last-child{break-after:auto}',
    'section>svg{display:block;width:100%;height:100%}',
  ].join('\n');
}
