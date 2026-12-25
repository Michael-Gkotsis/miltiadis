/**
 * Writing SVG as text, for pages and pictures that leave the application.
 *
 * @remarks
 * Owns: `svg`, which makes a node, and the escaping of every text and attribute.
 * Does not own: what is drawn (the callers).
 * Runs in: every runtime. No DOM.
 *
 * SECURITY: names and labels come from planners and from projects of other people. A node is made by `svg`
 * alone, which escapes, so no text of theirs can become markup. No `style` attribute is ever needed: the
 * content policy of the printed page refuses it.
 */

declare const isNode: unique symbol;
/** Finished markup. Only `svg` makes it. */
export type SvgNode = string & { readonly [isNode]: true };

type Attributes = Readonly<Record<string, string | number | undefined>>;
/** What stands inside a node: text is `{ text }`, so that it cannot be taken for markup. */
type Child = SvgNode | { readonly text: string } | null | readonly Child[];

/** A thousandth of the unit is enough on paper and on a screen; the zeros behind it say nothing. */
const numberText = (value: number): string => String(Math.round(value * 1000) / 1000);

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
const escaped = (text: string): string =>
  // A control character is not allowed in XML in any form.
  text.replaceAll(/[\p{Cc}&<>"]/gu, (c) => ESCAPES[c] ?? ' ');

function inside(child: Child): string {
  if (child === null) return '';
  if (typeof child === 'string') return child;
  return 'text' in child ? escaped(child.text) : child.map(inside).join('');
}

/** The node `name`; an attribute that is undefined is left out. */
export function svg(name: string, attributes: Attributes, ...children: readonly Child[]): SvgNode {
  const written = Object.entries(attributes).map(([key, value]) =>
    value === undefined
      ? ''
      : ` ${key}="${typeof value === 'number' ? numberText(value) : escaped(value)}"`,
  );
  // SAFETY: names are literals of the callers, and all else is escaped or is a node already.
  return `<${name}${written.join('')}>${inside(children)}</${name}>` as SvgNode;
}
