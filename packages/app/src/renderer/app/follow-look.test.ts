import type { Settings } from '@miltiadis/domain';
import { expect, test, vi } from 'vitest';
import { lookSettingOf } from '@/shared/config/index.ts';
import { followLook } from './follow-look.ts';

test(
  'the page takes the stored look and each later choice, once main has kept it',
  { tags: ['hot:view'] },
  async () => {
    let stored = 'night';
    let hasRoom = true;
    let changed: (key: string) => void = () => undefined;
    // SAFETY: only `ui.look` is asked for.
    const settings = {
      get: () => Promise.resolve({ ok: true, value: stored }),
      set: (key: string, value: string) => {
        if (hasRoom) {
          stored = value;
          changed(key);
        }
        return Promise.resolve({ ok: hasRoom });
      },
      subscribe: (listener: (key: string) => void) => {
        changed = listener;
        return () => undefined;
      },
    } as unknown as Settings;
    const root = { dataset: {} as DOMStringMap };
    const look = lookSettingOf(settings);
    followLook(look, root);
    expect.soft(root.dataset['theme']).toBe('dark');
    await vi.waitFor(() => {
      expect(root.dataset['theme']).toBe('night');
    });

    look.set('day');
    await vi.waitFor(() => {
      expect(root.dataset['theme']).toBe('day');
    });
    // What could not be kept is not shown as if it were.
    hasRoom = false;
    look.set('dark');
    await Promise.resolve();
    expect.soft(root.dataset['theme']).toBe('day');
    expect.soft(lookSettingOf(settings)).toBe(look);
  },
);
