# Comment and documentation standard

How comments and documents are written in this repository, for people and for coding agents. It restates STD-CMT-01 to STD-CMT-21 of `docs/plans/research/R1-engineering-standards.md` as the project's rule and adds nothing to them. The plan is `docs/plans/M00-foundations.md` sections 9.1 to 9.4. A comment is read by agents as an instruction, so a wrong comment is worse than none.

## The two channels (STD-CMT-01)

- `/** ... */` is TSDoc. It states the contract for callers: what the symbol does, its units and ranges, who owns a buffer, what it throws.
- `//` is for the maintainer: why the code is shaped this way.
- `/* ... */` blocks and decorated boxes are not used.

## What must be documented (STD-CMT-02, -03, -04, -08)

- Every symbol exported from a package entry point or a slice `index.ts` has a TSDoc summary of one sentence. Detail goes under `@remarks`. Internal symbols are documented only when the name and type do not make the behaviour clear.
- A comment adds information: why, a constraint, a unit, a range, a coordinate frame, who owns a buffer, which thread runs it, its cost, or a decision link. It never restates the name or the type.
- `@param` and `@returns` are written only when they add something. Types are never repeated in tags.
- A unit goes in a branded type first, in the name second (`timeoutMs`), in a comment third. A comment is required where a type cannot carry it: typed-array layouts, packed fields, file offsets.
- `@throws` names each error class thrown. A function that returns a `Result` documents the error union in the type. `@example` is used on public engine APIs, and an example must compile. `@privateRemarks` holds notes that must not reach generated documentation.

## Module header (STD-CMT-05)

Every file in `domain`, `terrain`, `sim` and `symbology`, every slice `index.ts`, and every worker, preload and main entry starts with a TSDoc block that gives a one-sentence purpose, then `Owns:`, `Does not own:` and `Runs in:`, each with text. Package entry files (`packages/<name>/src/index.ts`) also carry `@packageDocumentation`. Invariants and the governing decision record go in the same block. Ordinary UI component files, tests and `.d.ts` files need no header. A file whose first comment starts with `GENERATED:` is exempt.

```ts
/**
 * Kernel module loader: attaches one WebAssembly instance to the shared memory.
 *
 * @remarks
 * Owns: instantiation, the layout check, the worker slot claim.
 * Does not own: compiling the module; choosing a fallback (the caller).
 * Runs in: Web Worker, Node worker thread, utility process. No DOM and no Node imports.
 *
 * INVARIANT: the memory has initial = maximum, so a view made here never detaches.
 */
```

## Anchor tags (STD-CMT-06)

A line of a comment that starts with an upper-case word and a colon is a tag, and it must be one of these. The list is the data file `packages/tools/eslint-plugin-local/tags.json`; this table and that file change together.

| Tag | Must be followed by |
|---|---|
| `INVARIANT:` | The condition, and what relies on it |
| `DETERMINISM:` | The rule kept, and the test that proves it |
| `PERF:` | The reason for the shape, and `Bench: <budget id>`; the id must exist in `packages/tools/src/bench/budgets.json` |
| `SAFETY:` | Why the cast, assertion, suppression, `unsafe` block or shared-memory access is sound |
| `SECURITY:` | The threat and the control |
| `THREAD:` | The runtime that owns or may write the data |
| `UNITS:` | Layout and units of packed data |
| `ASSUMPTION(<id>):` | An id from the assumption table |
| `TODO(#<issue>):` | An issue id |
| `GENERATED:` | First line of a generated file: the generator and the source |

A tag's text may continue on the following lines of the same comment. `PERF:` takes its `Bench:` on the same line or a following line of that comment.

Refused: any other upper-case word and colon at the start of a comment line, a bare `TODO`, `FIXME` and `XXX`, a tag with no text, a tag with the wrong argument, `GENERATED:` that is not the first line of the file, and a `PERF:` whose benchmark id is not in `budgets.json` (until that file exists, every `PERF:` is refused). A new tag needs a decision record and the owner's agreement; it is added to `tags.json` and to the table above in one change. The decision behind this standard is ADR-0029.

## Decision links (STD-CMT-07)

Code links to a decision as `@see ADR-nnnn` in TSDoc or `// ADR-nnnn` in a line comment. `pnpm tools docs:check` fails when `docs/decisions/nnnn-*.md` does not exist. Links to chats, outside tickets and people are not used: they do not exist offline.

## Other rules

- No history in comments (STD-CMT-09): present tense about the current code. "Previously", "fixed", "new", names and dates belong in the commit message.
- No commented-out code (STD-CMT-10). Delete it; version control keeps it. No rule enforces this yet; review does.
- A stale comment is a defect (STD-CMT-11). A change that alters behaviour updates every comment, header, README and example it touches in the same commit.
- Comments are statements, not commands to a tool (STD-CMT-12): "Callers must hold the tile lock", not "AI: never edit this". The one directive is the `GENERATED:` header. Text from imported files, dependencies or user data is never pasted into a comment.
- A suppression carries a reason (STD-CMT-13): `// eslint-disable-next-line <rule> -- SAFETY: <why it is safe>`. `@ts-expect-error` needs a description of at least ten characters; `@ts-ignore` is banned. A file-wide `eslint-disable` is banned outside generated files. Unused suppressions are errors.
- English, full sentences, plain words (STD-CMT-14). Identifiers use the web platform's spelling (`color`, `normalize`). Domain terms come from `docs/glossary.md`.
- A test name is a sentence about behaviour; a test comment is only for the source of an expected value (STD-CMT-20).
- Density by layer (STD-CMT-21): engines have a header on every file and units, cost and determinism notes on every kernel function; schema fields that reach a file format have a description; UI code is sparse.

## Instruction and documentation files (STD-CMT-15, -16, -17)

- `AGENTS.md` is the source: one at the root and one short file in each package and in `crates/`. The nearest file wins. Beside each sits a `CLAUDE.md` that holds only the line `@AGENTS.md`. Each stays under 200 lines and holds only what changes behaviour: exact commands, boundaries, generated and restricted files, what done means, and what needs the owner. It does not hold what a linter enforces, generic advice, copies of other documents, or secrets.
- Each package has a `README.md` of at most 60 lines with the sections `Runs in`, `Public interface`, `Depends on / must not import`, `Invariants`, `Test` and `Decisions`, in that order. A slice gets a README only when its `index.ts` header cannot hold the contract. A README does not restate code.
- `docs/INDEX.md` lists every document with a one-line description. It is generated: run `pnpm tools docs:index` and commit the result.

## What enforces it

| Rule | Enforced by | Scope |
|---|---|---|
| Tag vocabulary, tag text, `PERF:` benchmark id | ESLint `local/comment-tags`; Rust comments by `pnpm tools docs:check` | All TypeScript and JavaScript; `crates/**.rs` |
| Module header | ESLint `local/module-header` | The files named above |
| Suppressions with `-- SAFETY:`, no file-wide disable | ESLint `local/suppression-reason` | All source files |
| `@ts-ignore` banned, `@ts-expect-error` described | typescript-eslint `ban-ts-comment` | `packages/*/src/**/*.ts` |
| Valid TSDoc | ESLint `local/tsdoc-syntax` (Microsoft's TSDoc parser, `tsdoc.json` at the root) | `packages/*/src/**/*.ts` |
| JSDoc form: no types in tags, informative text, tag names, tag contents | ESLint `jsdoc/*` (`eslint-plugin-jsdoc`, its `recommended-tsdoc-error` set, `informative-docs`, `no-types`) | `packages/*/src/**/*.ts` |
| Summary on every export | ESLint `jsdoc/require-jsdoc`, exports only | Engines and `symbology`, and every `index.ts` |
| `@throws` on a function that throws | ESLint `jsdoc/require-throws` | `domain`, `terrain`, `sim` |
| Decision links, README and instruction files, dead links, the index | `pnpm tools docs:check` | The whole repository |

`jsdoc/require-param`, `require-returns` and `require-yields` are off on purpose: a tag is written only when it adds something. When a tag is written it needs a name and a description. Each ESLint rule has a fixture that must fail (`pnpm tools lint-fixtures`), and `docs:check` runs a failing tree for each of its rules.

The rule names above are the ones M00-T05 settled. Two deviations from the research text: the TSDoc syntax check is the local rule `local/tsdoc-syntax`, not `tsdoc/syntax` from `eslint-plugin-tsdoc`, because that plugin pulls in `minimatch` 10 with open advisories (`docs/security/audit-2026-12-11.md`, addendum M00-T05); `tsdoc.json` defines the tags it needs itself and is extended with TypeDoc's set when TypeDoc is admitted. `sonarjs/no-commented-code` (STD-CMT-10) is not installed; it needs the owner's decision.
