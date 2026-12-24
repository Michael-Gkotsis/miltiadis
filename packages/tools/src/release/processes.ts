/**
 * The processes of a started application as `/proc` shows them, to find its main process and to say
 * what there was when it could not be asked to quit (Linux).
 *
 * @remarks
 * Owns: reading the process table, telling the main process of an application from its other
 * processes, and the lines of the diagnosis.
 * Does not own: starting or ending a process (`smoke.ts`).
 * Runs in: Node 24 and 26 only. `processTable` is empty where there is no `/proc`.
 *
 * SECURITY: a line of the diagnosis holds numbers and program names, no argument and no folder.
 */
import { readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { basename } from 'node:path';

/** One process. */
export interface ProcessFacts {
  readonly pid: number;
  readonly parent: number;
  readonly group: number;
  /** The kernel's letter for the state, such as `S` or `Z`. */
  readonly state: string;
  /** The name of the executable file; empty where it cannot be read, as of a process that ended. */
  readonly program: string;
  /** The arguments, with what Chromium writes over them: separated by NUL or by spaces. */
  readonly commandLine: string;
}

/** Every process whose entry could be read. */
export function processTable(): ProcessFacts[] {
  let entries: string[];
  try {
    entries = readdirSync('/proc').filter((entry) => /^\d+$/.test(entry));
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, 'utf8');
      // Fields after the name in parentheses: state, parent, process group.
      const [state = '', parent, group] = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      const commandLine = readFileSync(`/proc/${entry}/cmdline`, 'utf8');
      let program = '';
      try {
        // A replaced file keeps its name with this mark after it.
        program = basename(readlinkSync(`/proc/${entry}/exe`).replace(/ \(deleted\)$/, ''));
      } catch {
        // another user's process, or one that ended
      }
      const numbers = { pid: Number(entry), parent: Number(parent), group: Number(group) };
      return [{ ...numbers, state, program, commandLine }];
    } catch {
      return []; // the process ended while the folder was read
    }
  });
}

/** Chromium starts its other processes with `--type`; the main process has none. */
const typeOf = ({ commandLine }: ProcessFacts): string | undefined =>
  /--type=([\w-]+)/.exec(commandLine)?.[1];

/** Whether the process runs the file `executable`, by the file itself or by its first argument. */
function runs(process: ProcessFacts, executable: string): boolean {
  if (process.program === executable) return true;
  // The first argument ends at a NUL, or at a space where the arguments were written over.
  const [first = ''] = process.commandLine.split('\0');
  return basename(first) === executable || basename(first.split(' ')[0] ?? '') === executable;
}

/** The application's main process among the processes of the group that its launch made. */
export function mainProcessOf(
  table: readonly ProcessFacts[],
  group: number,
  executable: string,
): number | undefined {
  return table.find(
    (each) => each.group === group && runs(each, executable) && typeOf(each) === undefined,
  )?.pid;
}

/** The most processes a diagnosis lists. */
const LISTED = 20;

/** The processes of the group and every other one of the executable, one line each. */
export function describeProcesses(
  table: readonly ProcessFacts[],
  group: number,
  executable: string,
): string[] {
  const related = table.filter((each) => each.group === group || runs(each, executable));
  const lines = related.slice(0, LISTED).map((each) => {
    const { pid, parent, state, program } = each;
    const kind = typeOf(each) ?? 'no type';
    return `process ${String(pid)}, parent ${String(parent)}, group ${String(each.group)}, state ${state}, program ${program || 'unreadable'}, ${kind}`;
  });
  if (related.length > LISTED) lines.push(`and ${String(related.length - LISTED)} more`);
  return lines.length > 0 ? lines : [`no process of group ${String(group)} or of ${executable}`];
}
