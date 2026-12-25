import { createMemorySettings } from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import { createPanelStore, LEAST_WIDTH_PX } from './panel-store.ts';

test(
  'a drag to the strip closes the panel and back opens it, and both the width and the panel are kept',
  { tags: ['hot:view'] },
  async () => {
    const settings = createMemorySettings({});
    const panels = createPanelStore(settings);
    const now = () => panels.store.getState().state;
    // Nothing is changed, and so nothing written over, before the stored choice is known.
    panels.press('views');
    expect.soft(now()).toBeNull();
    await vi.waitFor(() => {
      expect(now()).not.toBeNull();
    });

    panels.show('layers');
    panels.drag(500, 640);
    expect.soft(now()).toMatchObject({ isOpen: true, widthPx: 500 });
    panels.drag(900, 640);
    expect.soft(now()?.widthPx).toBe(640);
    panels.drag(LEAST_WIDTH_PX - 40, 640);
    expect.soft(now()?.widthPx).toBe(LEAST_WIDTH_PX);
    panels.drag(480, 640);
    // Near the strip it closes and keeps its width, for the next press on an icon.
    panels.drag(60, 640);
    expect.soft(now()).toMatchObject({ isOpen: false, panel: 'layers', widthPx: 480 });
    panels.press('layers');
    expect.soft(now()?.isOpen).toBe(true);
    panels.press('views');
    expect.soft(now()).toMatchObject({ isOpen: true, panel: 'views' });
    panels.press('views');
    expect.soft(now()?.isOpen).toBe(false);

    const later = createPanelStore(settings);
    await vi.waitFor(async () => {
      expect(await settings.get('ui.sidePanel')).toMatchObject({ value: { widthPx: 480 } });
    });
    await vi.waitFor(() => {
      expect(later.store.getState().state).not.toBeNull();
    });
    expect
      .soft(await settings.get('ui.sidePanel'))
      .toMatchObject({ value: { isOpen: false, panel: 'views', widthPx: 480 } });
  },
);
