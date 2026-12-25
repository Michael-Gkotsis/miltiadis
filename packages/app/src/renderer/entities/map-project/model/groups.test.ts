import { expect, test } from 'vitest';
import { createProjectDocument } from './document.ts';
import { createGroups, GROUPS_PART } from './groups.ts';

test(
  'a group comes back with its id, is moved among the others, and is read as it was written',
  { tags: ['hot:formats'] },
  () => {
    const document = createProjectDocument();
    const groups = createGroups(document);
    const names = () => groups.list().map(({ name }) => name);
    expect.soft(GROUPS_PART.write(document.get(GROUPS_PART))).toBeNull();
    const [north, south, east] = [groups.add(' North '), groups.add('South'), groups.add('East')];

    groups.move(east, north);
    expect.soft(names()).toEqual(['East', 'North', 'South']);
    groups.move(east, null);
    expect.soft(names()).toEqual(['North', 'South', 'East']);
    groups.move(south, south);
    groups.rename(south, '   ');
    expect.soft(names()).toEqual(['North', 'South', 'East']);

    // Taken away and brought back it is the same group; the next one never takes its id.
    groups.setLocked(south, true);
    groups.remove(south);
    const next = groups.add('West');
    expect.soft(next).toBeGreaterThan(east);
    document.undo();
    document.undo();
    expect.soft(groups.list()[1]).toEqual({
      id: south,
      name: 'South',
      isHidden: false,
      isLocked: true,
    });
    expect.soft(groups.add('Later')).toBeGreaterThan(next);

    const entry = GROUPS_PART.write(document.get(GROUPS_PART));
    const read = entry === null ? null : GROUPS_PART.read(entry.data);
    expect.soft(read).toEqual({ ok: true, value: document.get(GROUPS_PART) });
  },
);
