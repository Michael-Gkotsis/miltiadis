import { packFrameOf, type SavedStep } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { momentOf, type Moment } from '@/entities/moment/index.ts';
import { placeOf } from '@/shared/lib/index.ts';
import type { Service } from './answers.ts';
import type { Kept } from './kept.ts';
import type { TerrainTools } from './terrain-tools.ts';
import { changedAt, turnedOf } from './turned.ts';

const frame = packFrameOf({
  frame: {
    utmZone: 35,
    hemisphere: 'N',
    originEastingM: 500_000,
    originNorthingM: 4_200_000,
    widthM: 4000,
    heightM: 4000,
  },
});
const place = (eastM: number) => {
  const found = placeOf(frame, { xMm: eastM * 1000, yMm: 1_000_000 });
  if (found === null) throw new Error('not on the grid');
  return found;
};

test(
  'a line that turns to another target has the answer of the place that it points at, and in the window stands at the last one until that comes',
  { tags: ['hot:view'] },
  async () => {
    const [a, b, other] = [place(100), place(1100), place(3100)];
    const line = { id: 1, kind: 'profile', a, b, observerMm: 2000, targetMm: 0 } as Kept;
    const change = {
      paint: null,
      line: null,
      widthPx: null,
      fill: null,
      strengthPct: null,
      text: null,
      sizePx: null,
      radiusMm: null,
      place: [Math.round(other.latDeg * 1e8), Math.round(other.lonDeg * 1e8)],
    };
    const step = {
      id: 1,
      thing: { of: 'kept', id: 1 },
      kind: 'changes',
      startMs: 0,
      lengthMs: 1000,
      pace: 'even',
      way: 'fade',
      change,
    } as unknown as SavedStep;
    const at = (ms: number): Moment => momentOf({ view: {} as Moment['view'], steps: [step] }, ms);

    const asked: number[] = [];
    let refusal: string | null = null;
    // SAFETY: a profile uses only this part of the service, and the tools only their settings.
    const terrain = {
      store: createStore(() => ({ status: 'ready', frame, manifest: { layers: [] } })),
      profile: (question: { readonly b: { readonly xMm: number } }) => {
        asked.push(Math.round(question.b.xMm / 1000));
        if (refusal !== null) return Promise.resolve({ ok: false, error: { code: refusal } });
        return Promise.resolve({ ok: true, value: { cellMm: 1000, groundMm: asked.slice(-1) } });
      },
    } as unknown as Service;
    const settings = { store: createStore(() => ({ blockMode: 'bare', isCurved: false })) };
    const turned = turnedOf({ settings } as unknown as TerrainTools, terrain);
    const groundAt = (ms: number) => {
      const end = changedAt(line, at(ms)).b;
      return end && turned.lineTo(line, end).answer?.section.groundMm;
    };

    // Where it stands from the start, its own answer holds.
    await turned.ready([line], at(0));
    expect(asked).toEqual([]);
    await turned.ready([line], at(500));
    expect(groundAt(500)).toEqual([2100]);
    // A frame waits for its own place; the window has the one before until then.
    expect(groundAt(1000)).toEqual([2100]);
    let heard = 0;
    turned.onAnswer(() => (heard += 1));
    turned.ask([line], at(1000));
    await turned.settled();
    expect([groundAt(1000), groundAt(500), heard]).toEqual([[3100], [2100], 1]);
    // What is known is not asked again.
    turned.ask([line], at(500));
    await turned.settled();
    expect([asked, heard]).toEqual([[2100, 3100], 1]);

    // A failure stops a file and is asked again; a line that can have no answer is drawn without one.
    refusal = 'terrain.pool-full';
    await expect(turned.ready([line], at(250))).rejects.toThrow('no answer');
    refusal = 'terrain.request';
    await turned.ready([line], at(250));
    await turned.ready([line], at(250));
    expect([asked.slice(2), groundAt(250)]).toEqual([[1600, 1600], undefined]);
  },
);
