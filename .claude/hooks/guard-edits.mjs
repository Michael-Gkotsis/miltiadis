// PreToolUse guard for Edit, Write, MultiEdit.
// Blocks (exit 2): edits to files whose first line carries `GENERATED:`, and edits to
//   docs/progress/milestones/*.tasks.json that remove, rename, reword or reorder items.
// Asks the owner: budgets.json, golden files, accepted decision records, lockfiles.
// Everything else passes. Reasons go to stderr (block) or JSON (ask), and reach Claude.
import { readFileSync, existsSync } from 'node:fs';
import { relative, isAbsolute, join } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const ti = input.tool_input ?? {};
const file = ti.file_path ?? ti.notebook_path;
if (!file) process.exit(0);
const abs = isAbsolute(file) ? file : join(root, file);
const rel = relative(root, abs).replaceAll('\\', '/');
const old = existsSync(abs) ? readFileSync(abs, 'utf8') : null;

const block = (why) => { process.stderr.write(why + '\n'); process.exit(2); };
const ask = (why) => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: {
    hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: why } }));
  process.exit(0);
};

if (old !== null && /GENERATED:/.test(old.split('\n', 1)[0])) {
  block(`${rel} is generated (its first line names the generator). Change the source and run the generator instead.`);
}

if (/^docs\/progress\/milestones\/M\d\d\.tasks\.json$/.test(rel) && old !== null) {
  let next = old;
  if (input.tool_name === 'Write') next = ti.content ?? '';
  else for (const e of ti.edits ?? [{ old_string: ti.old_string, new_string: ti.new_string, replace_all: ti.replace_all }]) {
    next = e.replace_all ? next.split(e.old_string).join(e.new_string) : next.replace(e.old_string, e.new_string);
  }
  let a, b;
  try { a = JSON.parse(old); b = JSON.parse(next); } catch { block(`${rel} must stay valid JSON.`); }
  const sig = (m) => JSON.stringify([...m.tasks.map((t) => [t.id, t.title, t.needs, t.kind]), ...m.exit.map((x) => [x.id, x.text])]);
  const keep = (m) => JSON.stringify([m.milestone, m.plan, m.branch, m.rules]);
  if (sig(a) !== sig(b) || keep(a) !== keep(b)) {
    block(`${rel}: only status, passes, evidence, approvedBy and notes may change. Items are never removed, reworded or reordered; a scope change needs an owner decision recorded in docs/decisions/.`);
  }
  const fake = b.exit.find((x, i) => x.passes && !a.exit[i].passes && (!x.evidence || x.evidence.length === 0));
  if (fake) block(`${fake.id} set to passes without evidence. Record the command run and its result first.`);
  const stop = b.tasks.find((t, i) => t.kind === 'owner-review' && t.status === 'done' && a.tasks[i].status !== 'done' && !t.approvedBy);
  if (stop) block(`${stop.id} is an owner review stop. It is done only with approvedBy naming the owner's approval (message link or PR review).`);
  process.exit(0);
}

if (/(^|\/)budgets\.json$/.test(rel)) ask('budgets.json holds the performance gates; changing a budget needs the owner.');
if (/(^|\/)(goldens?|__golden__)\//.test(rel) || /\.golden\./.test(rel)) ask('Golden files change only through `pnpm golden:update`, with the reason in the PR.');
if (/^docs\/decisions\/\d{4}-.*\.md$/.test(rel) && old && /^status:\s*accepted/m.test(old)) ask('Accepted decision records are never edited; write a new record that supersedes it.');
if (/(^|\/)(pnpm-lock\.yaml|Cargo\.lock)$/.test(rel)) ask('Lockfiles change only with a dependency change the owner approved.');
process.exit(0);
