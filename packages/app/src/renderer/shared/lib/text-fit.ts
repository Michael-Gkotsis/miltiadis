/**
 * How well a name fits what was typed: 0 for the whole name, 1 for its start, 2 for the start of a word in
 * it, 3 for a part of one, null where it does not. Both are folded (`foldText`).
 */
export function textFit(name: string, wanted: string): number | null {
  if (name === wanted) return 0;
  const at = name.indexOf(wanted);
  if (at < 0) return null;
  if (at === 0) return 1;
  return name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted)) ? 2 : 3;
}
