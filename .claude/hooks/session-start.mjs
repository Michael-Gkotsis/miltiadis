// Prints the delivery state into a new session's context: current milestone,
// open tasks, uncommitted changes. Output on stdout is added to Claude's context.
// Runs on Windows and Linux (Node only, no shell features).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const out = [];
const status = join(root, 'docs/progress/STATUS.md');
if (existsSync(status)) {
  const text = readFileSync(status, 'utf8');
  out.push('## docs/progress/STATUS.md (first 60 lines)', text.split('\n').slice(0, 60).join('\n'));
}
const dir = join(root, 'docs/progress/milestones');
if (existsSync(dir)) {
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.tasks.json')).sort()) {
    const m = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (m.status !== 'in-progress') continue;
    const open = m.tasks.filter((t) => t.status !== 'done');
    const exitsOpen = m.exit.filter((x) => !x.passes).length;
    out.push(`## Active milestone ${m.milestone}: ${m.title}`,
      `Plan: ${m.plan}  Branch: ${m.branch}`,
      `Open tasks (${open.length}): ` + open.slice(0, 8).map((t) => `${t.id} [${t.status}]`).join(', '),
      `Exit items not yet passing: ${exitsOpen} of ${m.exit.length}`);
  }
}
try {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  out.push('## git', `branch: ${git('branch', '--show-current')}`, git('log', '--oneline', '-8'),
    'uncommitted:', git('status', '--short') || '(clean)');
} catch { /* not a git checkout yet */ }
out.push('Routine: run `pnpm check` before new work; if it is red, fixing it is the first task.');
process.stdout.write(out.join('\n') + '\n');
