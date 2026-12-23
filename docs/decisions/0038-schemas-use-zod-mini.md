---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 5.1; STD-SCHEMA-01; PERF-BLD-01 (no DR or PA id)
---
# Write every schema with `zod/mini`, because classic Zod breaks the entry chunk budget

## Context and Problem Statement
The renderer's entry chunk has a budget of 450,000 bytes. With the language libraries in, it was 478,142 bytes (M00-T19): the classic `zod` entry is not tree-shaken. How do the schemas stay inside the budget?

## Decision Drivers
- The budget is not raised by an agent.
- One schema library in every runtime.

## Considered Options
- Classic Zod, with a higher budget or a split chunk.
- `zod/mini` everywhere.

## Decision Outcome
Chosen option: "`zod/mini` everywhere", as `import * as z from 'zod/mini'`. The lint rule `local/single-door` refuses the classic `zod` entry.

### Consequences
- Good, because the entry chunk fell from 478,142 to 416,194 bytes, and the JSON Schema output of the 58 schemas is byte for byte the same.
- Bad, because a parse error says "Invalid input" with the code, path and limits of each issue, not a sentence.
- Bad, because the schema sketches in later plans use the classic form; their tasks translate them.

### Confirmation
`pnpm tools lint-fixtures` (the fixture of the classic import); the `app.bundle.entry-chunk` counter gate.

## Pros and Cons of the Options
### Classic Zod
- Good, because its form reads more easily and its messages say more.
- Bad, because it was 28 KB over the budget.

## More Information
Task M00-T19 (commit 44ebb6f). ADR-0031 fixes the toolchain; it names no Zod entry.
