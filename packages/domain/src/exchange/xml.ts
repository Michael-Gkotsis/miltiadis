/**
 * XML from another person's machine, as calls in the order of the text (M4 plan 4.8).
 *
 * @remarks
 * Owns: decoding, tags, attributes, text, entities, and the limits.
 * Does not own: what the elements mean (`kml.ts`, `gpx.ts`). An element and an attribute are told
 * by their name without its prefix: files in the wild carry many namespaces for the same elements.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: there is no support for a document type or for entities of one's own that could be switched on:
 * either is refused wherever it stands. No tree is built, and depth and number of elements are limited
 * (STD-SEC-09).
 */
import { err, ok, type Result } from '../core/result.ts';
import { EXCHANGE_MAX_BYTES, type ExchangeFault } from './features.ts';

declare const TextDecoder: new (
  label: 'utf-8',
  options: { readonly fatal: true },
) => { decode(bytes: Uint8Array): string };

/** What hears of the elements. */
export interface XmlHandler {
  readonly open: (name: string, attributes: ReadonlyMap<string, string>) => void;
  /** The whole text directly before a tag; also when it is only white space. */
  readonly text: (text: string) => void;
  readonly close: (name: string) => void;
}

const MAX_DEPTH = 64;
const MAX_ELEMENTS = 2_000_000;
const MAX_ATTRIBUTES = 64;
/** UNITS: UTF-16 code units. The longest tag with its attributes. */
const MAX_TAG = 65_536;

const NAME =
  /^[A-Za-z_\u0080-\uffff][\w.\-\u0080-\uffff]*(?::[A-Za-z_\u0080-\uffff][\w.\-\u0080-\uffff]*)?/;
const ATTRIBUTE =
  /[ \t\r\n]+([A-Za-z_\u0080-\uffff][\w.:\-\u0080-\uffff]*)[ \t\r\n]*=[ \t\r\n]*(?:"([^"<]*)"|'([^'<]*)')/y;
const ENTITY = /&([^;&]{0,12});?/g;
const NAMED: ReadonlyMap<string, string> = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
]);

const localOf = (name: string): string => name.slice(name.indexOf(':') + 1);

/** Ends the reading; caught by `readXml` alone. */
class Refused extends Error {
  readonly fault: ExchangeFault;
  constructor(fault: ExchangeFault) {
    super(fault);
    this.fault = fault;
  }
}

function characterOf(reference: string): string {
  const named = NAMED.get(reference);
  if (named !== undefined) return named;
  const [, hex, decimal] = /^#(?:x([0-9a-fA-F]{1,6})|(\d{1,7}))$/.exec(reference) ?? [];
  const code = hex === undefined ? Number(decimal ?? Number.NaN) : Number.parseInt(hex, 16);
  const isScalar = code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
  if (!isScalar) throw new Refused('damaged');
  return String.fromCodePoint(code);
}

const decoded = (text: string): string =>
  text.includes('&')
    ? text.replace(ENTITY, (whole, reference: string) => {
        if (!whole.endsWith(';')) throw new Refused('damaged');
        return characterOf(reference);
      })
    : text;

function attributesOf(tag: string, from: number): ReadonlyMap<string, string> {
  const attributes = new Map<string, string>();
  let at = from;
  for (;;) {
    ATTRIBUTE.lastIndex = at;
    const match = ATTRIBUTE.exec(tag);
    if (match === null) break;
    const [all, name = '', double, single] = match;
    if (attributes.size >= MAX_ATTRIBUTES) throw new Refused('too-large');
    attributes.set(localOf(name), decoded(double ?? single ?? ''));
    at += all.length;
  }
  if (tag.slice(at).trim() !== '') throw new Refused('damaged');
  return attributes;
}

/**
 * The end of the tag that starts at `from`: a `>` may stand in an attribute.
 *
 * @throws Refused for a tag that is too long or does not end.
 */
function endOfTag(text: string, from: number): number {
  let quote = '';
  for (let i = from; i < text.length && i - from <= MAX_TAG; i += 1) {
    const c = text.charAt(i);
    if (quote !== '') quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return i;
  }
  throw new Refused(text.length - from > MAX_TAG ? 'too-large' : 'damaged');
}

function walk(text: string, handler: XmlHandler): void {
  const open: string[] = [];
  let elements = 0;
  let at = 0;
  /** Text of an element may come in pieces, round a comment or a CDATA section. */
  let gathered = '';
  const past = (end: string, from: number): number => {
    const found = text.indexOf(end, from);
    if (found === -1) throw new Refused('damaged');
    return found;
  };
  const say = (): void => {
    if (gathered !== '' && open.length > 0) handler.text(gathered);
    else if (gathered.trim() !== '') throw new Refused('damaged');
    gathered = '';
  };
  while (at < text.length) {
    const next = text.indexOf('<', at);
    gathered += decoded(text.slice(at, next === -1 ? text.length : next));
    if (next === -1) break;
    if (text.startsWith('<!--', next)) {
      at = past('-->', next + 4) + 3;
    } else if (text.startsWith('<![CDATA[', next)) {
      const end = past(']]>', next + 9);
      gathered += text.slice(next + 9, end);
      at = end + 3;
    } else if (text.startsWith('<!', next)) {
      throw new Refused('doctype');
    } else if (text.startsWith('<?', next)) {
      const end = past('?>', next + 2);
      const [, encoding] =
        /^<\?xml[^>]*encoding\s*=\s*["']([^"']*)/.exec(text.slice(next, end)) ?? [];
      if (encoding !== undefined && !/^(utf-8|us-ascii)$/i.test(encoding)) {
        throw new Refused('encoding');
      }
      at = end + 2;
    } else {
      say();
      const end = endOfTag(text, next + 1);
      const isEnd = text.charAt(next + 1) === '/';
      const isEmpty = text.charAt(end - 1) === '/';
      const tag = text.slice(next + (isEnd ? 2 : 1), isEmpty && !isEnd ? end - 1 : end);
      const [name] = NAME.exec(tag) ?? [];
      if (name === undefined) throw new Refused('damaged');
      if (isEnd) {
        if (open.pop() !== name || tag.slice(name.length).trim() !== '')
          throw new Refused('damaged');
        handler.close(localOf(name));
      } else {
        elements += 1;
        // A second root is no XML.
        if (open.length === 0 && elements > 1) throw new Refused('damaged');
        if (elements > MAX_ELEMENTS || open.length >= MAX_DEPTH) throw new Refused('too-large');
        handler.open(localOf(name), attributesOf(tag, name.length));
        if (isEmpty) handler.close(localOf(name));
        else open.push(name);
      }
      at = end + 1;
    }
  }
  say();
  if (open.length > 0 || elements === 0) throw new Refused('damaged');
}

/**
 * Tells `handler` of every element of the XML in `bytes`. It may have heard a part when this fails.
 *
 * @throws whatever `handler` throws.
 */
export function readXml(bytes: Uint8Array, handler: XmlHandler): Result<null, ExchangeFault> {
  if (bytes.length > EXCHANGE_MAX_BYTES) return err('too-large');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return err('encoding');
  }
  try {
    walk(text, handler);
  } catch (error) {
    if (error instanceof Refused) return err(error.fault);
    throw error;
  }
  return ok(null);
}
