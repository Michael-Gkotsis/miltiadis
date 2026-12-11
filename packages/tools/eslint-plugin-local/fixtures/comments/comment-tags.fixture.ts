// @path packages/tools/eslint-plugin-local/fixtures/comments/virtual-tags.ts
// Fixture of local/comment-tags (STD-CMT-06).
// INVARIANT: the list is sorted, and the binary search below relies on it.
// DETERMINISM: integer-only; the parity test in sha256.parity.test.ts proves it.
// PERF: the scratch array is reused so the loop allocates nothing. Bench: fixture.bench.case.
// SAFETY: the index is below the length by the loop bound.
// SECURITY: the path is checked against the root, so a request cannot leave it.
// THREAD: written by the sim worker only.
// UNITS: little-endian u16 pairs, millimetres.
// ASSUMPTION(VIS-RECHECK-1): pairs beyond 2 km are rechecked every fourth tick.
// TODO(#12): replace the linear scan.
// A wrapped tag: the text starts on the next line.
// INVARIANT:
// the text may follow on the next line of the same comment.
/**
 * A block comment may carry a tag too.
 *
 * THREAD: one call per thread.
 */
export const fine = 1;
// Owns: lower-case words before a colon are prose, not tags.
// A line may mention FIXME or TODO in the middle of a sentence.

// @fails local/comment-tags unknownTag
// NOTE: this tag is not in the vocabulary.
// @fails local/comment-tags unknownTag
// IMPORTANT: neither is this one.
// @fails local/comment-tags forbiddenTag
// FIXME: make it faster.
// @fails local/comment-tags forbiddenTag
// XXX hack
// @fails local/comment-tags bareTodo
// TODO: make faster.
// @fails local/comment-tags bareTodo
// TODO later
// @fails local/comment-tags emptyTag
// INVARIANT:
// @fails local/comment-tags badArgument
// TODO(12): the issue id starts with a hash.
// @fails local/comment-tags badArgument
// ASSUMPTION(): an assumption names its id.
// @fails local/comment-tags badArgument
// ASSUMPTION: no id.
// @fails local/comment-tags unexpectedArgument
// SAFETY(cast): the argument is not part of this tag.
// @fails local/comment-tags notFirstLine
// GENERATED: gen-abi.ts from abi.json
// @fails local/comment-tags missingBench
// PERF: hot loop with no benchmark named.
// @fails local/comment-tags unknownBench
// PERF: hot loop. Bench: nothing.here.
// @fails local/comment-tags unknownBench
// PERF: hot loop. Bench: kernel.attach.worker.
export const bad = 2;

// @path packages/tools/eslint-plugin-local/fixtures/comments/virtual-generated.ts
// GENERATED: gen-abi.ts from crates/kernels-wasm/abi.json
export const generated = 1;
