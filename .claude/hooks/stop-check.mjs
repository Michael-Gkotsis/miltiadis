// Stop hook: Claude may not end a turn with a red tree in packages it touched.
// Runs the fast part of the check on changed packages only; the full `pnpm check`
// is run by the milestone-task skill before each commit and by CI on both systems.
// Exit 2 sends the failure output back to Claude. Docs-only changes skip the check.
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
let changed = [];
try {
  changed = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean).map((l) => l.slice(3));
} catch { process.exit(0); }
const code = changed.filter((f) => /\.(ts|tsx|mts|js|mjs|rs|json|toml|sql|css)$/.test(f) && !f.startsWith('docs/'));
if (code.length === 0) process.exit(0);
try {
  const pkg = JSON.parse(readFileSync(`${root}/package.json`, 'utf8'));
  if (!pkg.scripts?.['check:changed']) process.exit(0); // before M0 T01 there is nothing to run
} catch { process.exit(0); }
// `check:changed` is defined at M0 task T01: typecheck + lint + unit tests for "...[HEAD]".
const r = spawnSync('pnpm', ['run', '--silent', 'check:changed'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
if (r.status === 0) process.exit(0);
const tail = ((r.stdout ?? '') + (r.stderr ?? '')).split('\n').slice(-60).join('\n');
process.stderr.write(`check:changed failed${input.stop_hook_active ? ' again' : ''}. Fix it before finishing, or record the blocker in docs/progress/STATUS.md and say so.\n${tail}\n`);
process.exit(2);
