// PreToolUse guard for Edit, Write, MultiEdit, NotebookEdit.
// Blocks (exit 2):
//   - edits to files whose first line carries `GENERATED:`;
//   - edits to docs/progress/milestones/*.tasks.json that remove, rename, reword or reorder items
//     (only status, passes, evidence, approvedBy and notes may change), and a new tasks file by hand;
//   - a row set to `done`, or an exit item set to pass, with empty evidence;
//   - an owner stop (`kind: owner-review`) set to `done` without `approvedBy`;
//   - `skipped` on a row that is not a conditional or optional owner stop;
//   - a tasks file set to `approved` without `approvedBy`, or before its `Mxx-Close` row is done;
//   - any internal error of this hook (it fails closed, never open).
// Asks the owner: budgets (`budgets.json`, `tests/budget.json`), golden files, accepted decision
//   records, lockfiles, and changes to existing gate-defining files: lint and format configs,
//   `ci/check.mjs`, `ci/full-check.sh`, `deny.toml`, licence lists under `packages/tools/src/licences/` (and `tools/licences/`), the hooks, settings and the tasks generator.
// Everything else passes. Reasons go to stderr (block) or JSON (ask), and reach Claude.
//
// Limit: Bash commands (sed, a script, git checkout) can change any file without passing here.
// The real guarantee is in `pnpm check`: `python3 tools/delivery/gen_tasks.py --check` fails when a
// tasks file's structure differs from the plans, and `pnpm check:full` runs before every merge.
import { readFileSync, existsSync } from 'node:fs';
import { relative, isAbsolute, join } from 'node:path';

const block = (why) => { process.stderr.write(why + '\n'); process.exit(2); };
const ask = (why) => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: {
    hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: why } }));
  process.exit(0);
};

const ROW_STATUS = new Set(['todo', 'doing', 'done', 'skipped']);
const FILE_STATUS = new Set(['not-started', 'in-progress', 'review', 'approved']);
const empty = (v) => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');

function guardTasksFile(rel, old, next) {
  let a, b;
  try { a = JSON.parse(old); b = JSON.parse(next); } catch { block(`${rel} must stay valid JSON.`); }
  for (const m of [a, b]) {
    if (!Array.isArray(m?.tasks) || !Array.isArray(m?.exit)) block(`${rel} must keep its "tasks" and "exit" arrays.`);
  }
  const sig = (m) => JSON.stringify([
    ...m.tasks.map((t) => [t.id, t.title, t.needs, t.needsNote, t.kind, t.optional, t.condition]),
    ...m.exit.map((x) => [x.id, x.text])]);
  const keep = (m) => JSON.stringify([m.milestone, m.title, m.plan, m.branch, m.rules]);
  if (sig(a) !== sig(b) || keep(a) !== keep(b)) {
    block(`${rel}: only status, passes, evidence, approvedBy and notes may change. Items are never removed, reworded or reordered; a scope change needs an owner decision recorded in docs/decisions/, then a plan change and \`python3 tools/delivery/gen_tasks.py --merge\`.`);
  }
  if (!FILE_STATUS.has(b.status)) block(`${rel}: file status must be one of ${[...FILE_STATUS].join(', ')}.`);
  b.tasks.forEach((t, i) => {
    const was = a.tasks[i];
    if (!ROW_STATUS.has(t.status)) block(`${t.id}: status must be one of ${[...ROW_STATUS].join(', ')}.`);
    if (t.status === was.status) return;
    if (t.status === 'done' && empty(t.evidence)) {
      block(`${t.id} set to done with empty evidence. Record the commands run, their result lines and the commit hash first.`);
    }
    if (t.status === 'done' && t.kind === 'owner-review' && empty(t.approvedBy)) {
      block(`${t.id} is an owner stop. It is done only with approvedBy naming the owner's approval (message link or PR review).`);
    }
    if (t.status === 'skipped') {
      if (t.kind !== 'owner-review' || !(t.condition || t.optional)) block(`${t.id}: only a conditional or optional owner stop can be skipped.`);
      if (t.condition && !t.optional && empty(t.evidence)) block(`${t.id}: record the evidence that "${t.condition}" did not happen before skipping it.`);
      if (t.optional && empty(t.approvedBy)) block(`${t.id} is optional for the owner, not for the agent: skip it only with approvedBy naming the owner's word.`);
    }
  });
  b.exit.forEach((x, i) => {
    if (x.passes && !a.exit[i].passes && empty(x.evidence)) block(`${x.id} set to passes without evidence. Record the command run and its result first.`);
  });
  if (b.status === 'approved' && a.status !== 'approved') {
    if (empty(b.approvedBy)) block(`${rel}: status approved needs approvedBy naming the owner's approval (message link or PR review).`);
    const close = b.tasks.find((t) => t.id === `${b.milestone}-Close`);
    if (close && (close.status !== 'done' || empty(close.approvedBy))) block(`${rel}: ${close.id} must be done with approvedBy before the file is approved.`);
  }
  process.exit(0);
}

function applyEdits(input, ti, old) {
  if (input.tool_name === 'Write') return ti.content ?? '';
  let next = old;
  const edits = Array.isArray(ti.edits) ? ti.edits : [{ old_string: ti.old_string, new_string: ti.new_string, replace_all: ti.replace_all }];
  for (const e of edits) {
    if (typeof e.old_string !== 'string' || typeof e.new_string !== 'string') throw new Error('edit without old_string or new_string');
    // A function replacer keeps `$'`, `$&` and `$1` in the new text literal.
    next = e.replace_all ? next.split(e.old_string).join(e.new_string) : next.replace(e.old_string, () => e.new_string);
  }
  return next;
}

const GATE_FILES = [
  /(^|\/)eslint\.config\.[cm]?[jt]s$/, /(^|\/)\.eslintrc(\.[a-z]+)?$/, /(^|\/)steiger\.config\.[cm]?[jt]s$/,
  /(^|\/)(commitlint\.config\.[cm]?[jt]s|\.commitlintrc(\.[a-z]+)?)$/, /(^|\/)(prettier\.config\.[cm]?[jt]s|\.prettierrc(\.[a-z]+)?)$/,
  /(^|\/)(dprint|biome)\.jsonc?$/, /(^|\/)\.markdownlint[^/]*$/, /(^|\/)\.?(clippy|rustfmt)\.toml$/,
  /^ci\/(check\.mjs|full-check\.sh)$/, /(^|\/)deny\.toml$/, /^tools\/licences\//, /^packages\/tools\/src\/licences\//, /^\.claude\/hooks\//, /^\.claude\/settings\.json$/,
  /^tools\/delivery\/gen_tasks\.py$/,
];

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const ti = input.tool_input ?? {};
  const file = ti.file_path ?? ti.notebook_path;
  if (!file) process.exit(0);
  const abs = isAbsolute(file) ? file : join(root, file);
  const rel = relative(root, abs).replaceAll('\\', '/');
  const old = existsSync(abs) ? readFileSync(abs, 'utf8') : null;

  if (old !== null && /GENERATED:/.test(old.split('\n', 1)[0])) {
    block(`${rel} is generated (its first line names the generator). Change the source and run the generator instead.`);
  }
  if (/^docs\/progress\/milestones\/M\d\d\.tasks\.json$/.test(rel)) {
    if (old === null) block(`${rel} does not exist. Tasks files come only from \`python3 tools/delivery/gen_tasks.py\`.`);
    guardTasksFile(rel, old, applyEdits(input, ti, old));
  }
  if (/(^|\/)budgets\.json$/.test(rel) || rel === 'tests/budget.json') ask(`${rel} holds gates (performance or test budget); changing a budget needs the owner.`);
  if (/(^|\/)(goldens?|__golden__)\//.test(rel) || /\.golden\./.test(rel)) ask('Golden files change only through `pnpm golden:update`, with the reason in the PR.');
  if (/^docs\/decisions\/\d{4}-.*\.md$/.test(rel) && old && /^status:\s*accepted/m.test(old)) ask('Accepted decision records are never edited; write a new record that supersedes it.');
  if (/(^|\/)(pnpm-lock\.yaml|Cargo\.lock)$/.test(rel)) ask('Lockfiles change only with a dependency change the owner approved.');
  if (old !== null && GATE_FILES.some((re) => re.test(rel))) ask(`${rel} defines a gate (lint, checks, licences or the agent hooks). Changing it needs the owner; never weaken a gate to get green.`);
  process.exit(0);
} catch (e) {
  block(`guard-edits failed (${e?.message ?? e}); the edit is blocked rather than let through. Fix the input or the hook.`);
}
