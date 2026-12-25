import { SettingDefaults, type Settings } from '@miltiadis/domain';
import { expect, test, vi } from 'vitest';
import { strengthsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { followStrengths } from './follow-strengths.ts';

test(
  'the map shows each step of a strength at once, and only the one it rests at is stored',
  { tags: ['hot:view'] },
  async () => {
    vi.useFakeTimers();
    const set = vi.fn<Settings['set']>(() => Promise.resolve({ ok: true, value: undefined }));
    const settings: Settings = {
      get: (key) => Promise.resolve({ ok: true, value: SettingDefaults[key] }),
      set,
      subscribe: () => () => undefined,
    } as Settings;
    const drawn = new Map<string, number>();
    const map = {
      analysis: { setStrength: (kind: string, share: number) => drawn.set(kind, share) },
      setImageryStrength: (share: number) => drawn.set('imagery', share),
    };
    // SAFETY: only these two parts of the map are used.
    const stop = followStrengths(map as unknown as MapAdapter, settings);
    // As they were designed.
    expect.soft(Object.fromEntries(drawn)).toEqual({ classes: 1, view: 1, imagery: 1 });
    await vi.advanceTimersByTimeAsync(0);

    const strengths = strengthsOf(settings);
    for (const percent of [55, 40, 30]) strengths.set('slopes', percent);
    strengths.set('imagery', 50);
    expect.soft(Object.fromEntries(drawn)).toEqual({ classes: 0.5, view: 1, imagery: 0.5 });
    expect.soft(set).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    const stored = { slopes: 30, viewshed: 60, imagery: 50 };
    expect.soft(set.mock.calls).toEqual([['map.strengths', stored]]);

    stop();
    strengths.set('slopes', 100);
    expect.soft(drawn.get('classes')).toBe(0.5);
    vi.useRealTimers();
  },
);
