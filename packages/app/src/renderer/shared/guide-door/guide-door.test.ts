import { expect, test, vi } from 'vitest';
import { createGuideDoor } from './guide-door.ts';

test(
  'the guide over a window leaves the window and what was read alone, and an offer ends with its slice',
  { tags: ['hot:view'] },
  () => {
    const door = createGuideDoor();
    const run = vi.fn();
    const stop = door.offer({ sight: { run } });
    const read = { chapter: 'draw', section: null } as const;
    door.goTo(read);
    door.start('sight');
    expect(run).toHaveBeenCalledTimes(1);

    door.openOver({ chapter: 'pack-files', section: null });
    door.goTo({ chapter: 'refused', section: null });
    // It would act behind the window.
    door.start('sight');
    expect(run).toHaveBeenCalledTimes(1);
    expect(door.store.getState()).toMatchObject({ over: { chapter: 'refused' }, place: read });
    door.close();
    expect(door.store.getState()).toMatchObject({ mode: 'side', over: null, place: read });

    const later = vi.fn();
    door.offer({ sight: { run: later } });
    stop();
    door.start('sight');
    expect(later).toHaveBeenCalledTimes(1);
    door.close();
    expect(door.store.getState()).toMatchObject({ mode: 'closed', place: read });
  },
);
