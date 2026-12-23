// Stop hook: Claude may not end a turn with a red tree in packages it touched.
// Runs the fast part of the check on changed packages only; the full `pnpm check`
// is run by the milestone-task skill before each commit and by `pnpm check:full` before a merge.
// Exit 2 sends the failure output back to Claude. Docs-only changes skip the check.
// When the hook already fired once this turn (`stop_hook_active`), the failure is printed as a
// warning and the hook exits 0, so Claude can stop and ask the owner instead of looping.
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { /* no input: treat as first stop */ }
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
let changed = [];
try {
  // --untracked-files=all lists every file in a new folder, not just the folder name.
  changed = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''));
} catch { process.exit(0); }
const code = changed.filter((f) => /\.(ts|tsx|mts|cts|js|mjs|cjs|rs|json|toml|sql|css)$/.test(f) && !f.startsWith('docs/'));
if (code.length === 0) process.exit(0);
try {
  const pkg = JSON.parse(readFileSync(`${root}/package.json`, 'utf8'));
  if (!pkg.scripts?.['check:changed']) process.exit(0); // before M0 T01 there is nothing to run
} catch { process.exit(0); }
// `check:changed` is defined at M0 task T01: typecheck + lint + unit tests for "...[HEAD]".
const r = spawnSync('pnpm', ['run', '--silent', 'check:changed'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
if (r.status === 0) process.exit(0);
const tail = ((r.stdout ?? '') + (r.stderr ?? '')).split('\n').slice(-60).join('\n');
if (input.stop_hook_active) {
  const warning = `WARNING: check:changed is still red. Stopping is allowed so you can ask the owner: say what fails and record the blocker in docs/progress/STATUS.md.\n${tail}`;
  process.stderr.write(warning + '\n');
  process.stdout.write(JSON.stringify({ systemMessage: warning }) + '\n');
  process.exit(0);
}
process.stderr.write(`check:changed failed. Fix it before finishing, or record the blocker in docs/progress/STATUS.md and say so.\n${tail}\n`);
process.exit(2);
