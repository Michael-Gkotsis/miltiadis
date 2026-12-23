// @path packages/domain/src/sample.test.ts
// Fixture of local/guard-tag in a Vitest file (test-strategy.md Rule 1).
test('a format is round-trippable', { tags: ['format'] }, () => {});
test('a hot path', { tags: ['hot:los', 'slow'] }, () => {});
test('a single string tag', { tags: 'determinism' }, () => {});
test('an exit item', { tags: ['exit:M06-X03'] }, () => {});
test('a regression', { tags: ['regression:42'] }, () => {});
test.each([1, 2])('a table %s', { tags: ['format'] }, () => {});
describe('a tagged suite', { tags: ['security'] }, () => {
  test('inherits the tag', () => {});
  // @fails local/guard-tag manyGuards
  test('adds a second guard tag', { tags: ['format'] }, () => {});
});
describe('an untagged suite', () => {
  // @fails local/guard-tag noGuard
  test('has no tag', () => {});
});
// @fails local/guard-tag noGuard
it.skip('a skipped test needs its tag too', () => {});
// @fails local/guard-tag noGuard
test.each([1, 2])('an untagged table %s', () => {});
// @fails local/guard-tag manyGuards
test('two guard tags', { tags: ['format', 'security'] }, () => {});
// @fails local/guard-tag noGuard
test('a modifier is not a guard', { tags: ['slow'] }, () => {});
// @fails local/guard-tag unknownTag
// @fails local/guard-tag noGuard
test('a misspelt tag', { tags: ['fromat'] }, () => {});
// @fails local/guard-tag unknownTag
// @fails local/guard-tag noGuard
test('an unknown hot path', { tags: ['hot:nothing'] }, () => {});
// An exit item is named as the tasks file names it.
// @fails local/guard-tag unknownTag
// @fails local/guard-tag noGuard
test('an exit item without its X', { tags: ['exit:M06-3'] }, () => {});
// @fails local/guard-tag dynamicTags
test('a tag that is not a literal', { tags: [kind] }, () => {});
// @fails local/guard-tag moduleTag
/** @module-tag format */
beforeEach(() => {});
expect(1).toBe(1);

// @path packages/app/e2e/specs/startup.spec.ts
// Playwright files carry the tag in the title, or in the `tag` option.
test('starts the shell @journey', async () => {});
test('drags a handle @journey @touch', async () => {});
test('uses the option', { tag: ['@journey'] }, async () => {});
// @fails local/guard-tag noGuard
test('has no tag', async () => {});
test.describe('a group', () => {
  // @fails local/guard-tag manyGuards
  test('two tags @format @journey', async () => {});
});
test.step('a step is not a test', async () => {});
test.beforeEach(async () => {});

// @path packages/domain/src/not-a-test-file.ts
// The rule guards test files only.
test('no tag, not a test file', () => {});
