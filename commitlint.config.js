/**
 * commitlint configuration (M00-T02; M0 plan sections 9.1 and 11.6, STD-REPO-01).
 *
 * Conventional Commits, with the rules of `@commitlint/config-conventional` written out here so
 * the repository needs only the one pinned package (`@commitlint/cli`). The commit-msg hook that
 * `ci/setup.sh` installs and the `pnpm check` step (`ci/commitlint-range.mjs`) both read this file.
 *
 * Types are the Conventional Commits set; the scope is free. By project rule the subject names the
 * task id (for example `feat(workspace): M00-T01 ...`); that rule is in the milestone-task skill and
 * is for the author and the reviewer, because a task id is not a pattern commitlint can require for
 * every commit (milestone start and close commits carry none). Differences from config-conventional:
 * `subject-case` is off, for the reason given at the rule.
 */
export default {
  // The one exception, allowed by the owner on 25 December 2026: the merge commit f2a1d84, which was
  // pushed before its message was checked. No other message is passed over beside the default ones.
  ignores: [
    (message) => message.split('\n')[0] === 'Merge the drawing standard (PR 31, M02-T80 to T84)',
  ],
  rules: {
    'body-leading-blank': [1, 'always'],
    'body-max-line-length': [2, 'always', 100],
    'footer-leading-blank': [1, 'always'],
    'footer-max-line-length': [2, 'always', 100],
    'header-max-length': [2, 'always', 100],
    'header-trim': [2, 'always'],
    // Off: subjects start with a task id (`M00-T01 ...`), which every case rule of
    // config-conventional rejects as sentence or start case.
    'subject-case': [0],
    'subject-empty': [2, 'never'],
    'subject-full-stop': [2, 'never', '.'],
    'type-case': [2, 'always', 'lowercase'],
    'type-empty': [2, 'never'],
    'type-enum': [
      2,
      'always',
      [
        'build',
        'chore',
        'ci',
        'docs',
        'feat',
        'fix',
        'perf',
        'refactor',
        'revert',
        'style',
        'test',
      ],
    ],
  },
};
