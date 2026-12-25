import {
  gridFromGeodetic,
  outputMarking,
  sheetFormat,
  sheetGrid,
  sheetsOf,
  type LayerGroupId,
  type Sheet,
  type UtmZone,
} from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { addWorkspaceMessages, createI18n } from '@/shared/i18n/index.ts';
import { COLORS } from '@/shared/ui/tokens.ts';
import type { PrintedMap } from './printed-map.ts';
import { overviewPage, overviewRect, sheetPage } from './sheet-page.ts';

const MIDDLE = new Float64Array(2);
const GRID = sheetGrid('wgs84-utm', 35 as UtmZone);
gridFromGeodetic(GRID, 41, 26.3, MIDDLE);
const NOTHING = [] as const;

/** A map of two by two sheets; every text of a person tries to be markup. */
function printed(locale: string, paper: 'a4' | 'a3' = 'a4', turn: 'wide' | 'tall' = 'wide') {
  const i18n = createI18n();
  addWorkspaceMessages(i18n);
  const map: PrintedMap = {
    t: i18n.getFixedT(locale, 'print-map'),
    locale,
    date: new Date(2026, 11, 25),
    title: 'Ridge </text><image href="x"/>',
    marking: outputMarking('ΑΣΚΗΣΗ\n<EXERCISE>'),
    system: 'wgs84-mgrs',
    grid: GRID,
    format: sheetFormat(paper, turn),
    scale: 25_000,
    count: 4,
    pack: { name: 'North', builtOn: '2026-12-25', heights: 'EGM2008', credits: 'Data © A & B' },
    groups: new Set<LayerGroupId>(['roads', 'water', 'contours', 'landcover']),
    colors: COLORS.dark,
    contourM: 20,
    hasSigns: true,
    analysis: [],
  };
  const plan = { format: map.format, scale: map.scale, across: 2, down: 2 };
  const sheets = sheetsOf(plan, (MIDDLE[0] ?? 0) * 1000, (MIDDLE[1] ?? 0) * 1000);
  const [first, , , last] = sheets as [Sheet, Sheet, Sheet, Sheet];
  const ground = { ...first.ground, eastMm: last.ground.eastMm, southMm: last.ground.southMm };
  const overview = { ground, sheets, rect: overviewRect(map, ground), sharedM: 500 };
  return { map, sheets, overview };
}

test(
  'the marking stands on the overview and on every sheet, in English and Greek, and no text becomes markup',
  { tags: ['security'] },
  () => {
    for (const locale of ['en', 'el']) {
      const { map, sheets, overview } = printed(locale);
      const pages = [
        overviewPage(map, overview, NOTHING),
        ...sheets.map((sheet) => sheetPage(map, sheet, NOTHING)),
      ];
      expect(pages).toHaveLength(5);
      for (const page of pages) {
        expect.soft(page).toContain('>ΑΣΚΗΣΗ &lt;EXERCISE&gt;</text>');
        expect.soft(page).toContain('>Ridge &lt;/text&gt;&lt;image href=&quot;x&quot;/&gt;</text>');
        expect.soft(page).toContain('Data © A &amp; B');
        expect.soft(page, 'the policy of the page refuses it').not.toContain('style=');
        expect.soft(page).not.toMatch(/NaN|undefined|<image/);
      }
      for (const sheet of sheets) {
        const unmarked = sheetPage({ ...map, marking: null }, sheet, NOTHING);
        expect.soft(unmarked).not.toContain('EXERCISE');
      }
    }
  },
);
