/** The changed-line check of the hot paths (`test-strategy.md` change C3). */
import { expect, test } from 'vitest';
import { changedLines, linesNotRun, type CoverageReport } from './coverage.ts';

const DIFF = `diff --git a/hot/a.ts b/hot/a.ts
--- a/hot/a.ts
+++ b/hot/a.ts
@@ -2 +2,2 @@ export function a() {
-old
+new
+new
@@ -9,2 +10,0 @@
-gone
-gone
diff --git a/hot/gone.ts b/hot/gone.ts
--- a/hot/gone.ts
+++ /dev/null
@@ -1,3 +0,0 @@
`;

const file = (runs: Readonly<Record<number, number>>): CoverageReport[string] => ({
  statementMap: Object.fromEntries(
    Object.keys(runs).map((line) => [line, { start: { line: Number(line) } }]),
  ),
  s: runs,
});

test(
  'a changed line of a hot path that no test runs is named, and no other line is',
  { tags: ['exit:M00-X01'] },
  () => {
    const changed = changedLines(DIFF);
    expect(changed.get('hot/a.ts')).toEqual(new Set([2, 3]));
    const report = { 'hot/a.ts': file({ 2: 4, 3: 0, 10: 0 }), 'cold/b.ts': file({ 2: 0 }) };
    expect(linesNotRun(report, ['hot/'], changed)).toEqual({ lines: 2, notRun: ['hot/a.ts:3'] });
    // Without a merge base every line of the hot path counts.
    expect(linesNotRun(report, ['hot/'], undefined).notRun).toEqual(['hot/a.ts:3', 'hot/a.ts:10']);
  },
);
