import { expect, test } from 'vitest';
import { describeProcesses, mainProcessOf, type ProcessFacts } from './processes.ts';

const process = (pid: number, program: string, commandLine: string, group = 40): ProcessFacts => ({
  pid,
  parent: group,
  group,
  state: 'S',
  program,
  commandLine,
});

test(
  'the main process is found when its arguments were written over, and a diagnosis names no folder',
  { tags: ['exit:M01-X06'] },
  () => {
    const table = [
      process(41, 'zygote', '/opt/x/miltiadis\0--type=zygote\0'),
      process(42, 'miltiadis', '/opt/x/miltiadis --type=gpu-process --a=/home/someone'),
      // Another launch's main process, then ours: its exe link unreadable, its arguments one string.
      process(50, 'miltiadis', '/opt/x/miltiadis\0', 50),
      process(43, '', '/opt/x/miltiadis --enable-logging --user-data-dir=/home/someone/data'),
    ];
    expect(mainProcessOf(table, 40, 'miltiadis')).toBe(43);
    expect(mainProcessOf(table.slice(0, 3), 40, 'miltiadis')).toBeUndefined();
    const said = describeProcesses(table, 40, 'miltiadis').join('\n');
    expect(said).toContain('process 50, parent 50, group 50');
    expect(said).toContain('program miltiadis, gpu-process');
    expect(said).not.toMatch(/someone|\/opt/);
  },
);
