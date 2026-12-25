/**
 * `pnpm tools tokens [--check]`: writes the application's `tokens.css` and `tokens.ts` from the one
 * token source, `docs/design/tokens/tokens.json` (M00-T31; M0 plan section 8).
 *
 * @remarks
 * Owns: reading the source (the parts of the Design Tokens Community Group format 2025.10 that it
 * uses: groups with an inherited `$type`, `{a.b.c}` references, and the types `color` (sRGB),
 * `dimension` (px), `duration` (ms), `fontFamily`, `fontWeight`, `number`, `shadow` and
 * `typography`), the text of the two generated files, and comparing them with the files on disk.
 * Does not own: the values (`tokens.json`), or the design outputs
 * (`docs/design/design-system/tokens.py` reads the same file).
 * Runs in: Node 24 and 26 only.
 *
 * Layers: `primitive` holds raw values and is not written out. `semantic.themes.<id>` holds the
 * colours and shadows of a theme; the first theme is the default, and a theme with no token is a
 * named, empty slot. Every other group of `semantic` is the same in all themes. A token's key is
 * its name in both outputs.
 *
 * The output follows the order of the source and uses no locale, so it is the same on every system,
 * and it is formatted as Prettier would leave it.
 *
 * @see https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/
 *
 * @packageDocumentation
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The token source, relative to the repository root. */
export const SOURCE_PATH = 'docs/design/tokens/tokens.json';
/** The generated custom properties. */
export const CSS_PATH = 'packages/app/src/renderer/app/styles/tokens.css';
/** The generated values for code that cannot read custom properties (map, canvas, print). */
export const TS_PATH = 'packages/app/src/renderer/shared/ui/tokens.ts';

const HEADER = `GENERATED: by \`pnpm tools tokens\` (packages/tools/src/tokens/generate.ts) from ${SOURCE_PATH}. Edit the JSON, not this file.`;
/** A token or theme name: safe as a custom property and as a key. */
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Json = Readonly<Record<string, unknown>>;

/** One text style, resolved. */
interface TypeStyle {
  readonly family: string;
  readonly sizePx: number;
  readonly weight: number;
  readonly lineHeightPx: number;
  readonly letterSpacingPx: number;
}

/** A resolved value: its CSS text (none for a text style) and the value `tokens.ts` holds. */
type Resolved =
  | {
      readonly type: 'color' | 'shadow' | 'fontFamily';
      readonly css: string;
      readonly value: string;
    }
  | {
      readonly type: 'dimension' | 'duration' | 'fontWeight' | 'number';
      readonly css: string;
      readonly value: number;
    }
  | { readonly type: 'typography'; readonly value: TypeStyle };

interface Token {
  readonly name: string;
  readonly resolved: Resolved;
}

/** The tokens to write: each theme's, and each theme-independent group's, in source order. */
interface Model {
  readonly themes: readonly { readonly id: string; readonly tokens: readonly Token[] }[];
  readonly groups: readonly { readonly id: string; readonly tokens: readonly Token[] }[];
}

interface Raw {
  readonly type: string | undefined;
  readonly value: unknown;
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const fail = (path: string, problem: string): never => {
  throw new Error(`${SOURCE_PATH}: ${path}: ${problem}`);
};

const children = (group: Json): [string, unknown][] =>
  Object.entries(group).filter(([key]) => !key.startsWith('$'));

/** Every token below a node, by its dot-separated path; a group's `$type` is its tokens' default. */
function collect(
  node: unknown,
  path: string,
  inherited: string | undefined,
  out: Map<string, Raw>,
) {
  if (!isObject(node)) return fail(path, 'expected a group or a token');
  const type = typeof node['$type'] === 'string' ? node['$type'] : inherited;
  if ('$value' in node) {
    out.set(path, { type, value: node['$value'] });
    return;
  }
  for (const [key, child] of children(node)) {
    collect(child, path === '' ? key : `${path}.${key}`, type, out);
  }
}

const numberAt = (value: unknown, path: string): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fail(path, 'expected a number');

/** `{ value, unit }` in the one unit this project writes. */
function quantity(value: unknown, unit: string, path: string): number {
  if (!isObject(value) || value['unit'] !== unit) return fail(path, `expected a value in ${unit}`);
  return numberAt(value['value'], path);
}

/** `#rrggbb`, or `#rrggbbaa` when not opaque, from the sRGB components; `hex` must agree. */
function color(value: unknown, path: string): string {
  if (!isObject(value) || value['colorSpace'] !== 'srgb') return fail(path, 'expected sRGB');
  const components: unknown = value['components'];
  if (!Array.isArray(components) || components.length !== 3) {
    return fail(path, 'expected three components');
  }
  const byte = (part: unknown): string => {
    const n = numberAt(part, path);
    if (n < 0 || n > 1) return fail(path, 'a component or alpha is outside 0 to 1');
    return Math.round(n * 255)
      .toString(16)
      .padStart(2, '0');
  };
  const rgb = `#${components.map(byte).join('')}`;
  const hex: unknown = value['hex'];
  if (hex !== rgb) {
    return fail(path, `hex is ${String(hex)} but the components give ${rgb}`);
  }
  const alpha = byte(value['alpha'] ?? 1);
  return alpha === 'ff' ? rgb : `${rgb}${alpha}`;
}

const GENERIC_NAME = /^[A-Za-z0-9-]+$/;

/** A CSS font stack; a name with a space is quoted. */
function fontStack(value: unknown, path: string): string {
  const names: unknown[] = Array.isArray(value) ? value : [value];
  return names
    .map((name) => {
      if (typeof name !== 'string' || /['"\\;{}]/.test(name)) return fail(path, 'bad font name');
      return GENERIC_NAME.test(name) ? name : `'${name}'`;
    })
    .join(', ');
}

/** Resolves a value of a given type: a literal, or a `{path}` reference to a token of that type. */
function resolve(
  tokens: ReadonlyMap<string, Raw>,
  type: string,
  value: unknown,
  path: string,
  seen: readonly string[] = [],
): Resolved {
  const target = typeof value === 'string' ? /^\{(.+)\}$/.exec(value)?.[1] : undefined;
  if (target !== undefined) {
    if (seen.includes(target)) return fail(path, `circular reference to ${target}`);
    const next = tokens.get(target);
    if (next === undefined) return fail(path, `unknown reference {${target}}`);
    if (next.type !== type) return fail(path, `{${target}} is not of type ${type}`);
    return resolve(tokens, type, next.value, target, [...seen, target]);
  }

  const dimension = (part: unknown): number => {
    const found = resolve(tokens, 'dimension', part, path, seen);
    return found.type === 'dimension' ? found.value : fail(path, 'expected a dimension');
  };

  switch (type) {
    case 'color': {
      const hex = color(value, path);
      return { type, css: hex, value: hex };
    }
    case 'dimension': {
      const px = quantity(value, 'px', path);
      return { type, css: `${String(px)}px`, value: px };
    }
    case 'duration': {
      const ms = quantity(value, 'ms', path);
      return { type, css: `${String(ms)}ms`, value: ms };
    }
    case 'fontFamily': {
      const stack = fontStack(value, path);
      return { type, css: stack, value: stack };
    }
    case 'fontWeight':
    case 'number': {
      const n = numberAt(value, path);
      return { type, css: String(n), value: n };
    }
    case 'shadow': {
      if (!isObject(value) || value['inset'] === true)
        return fail(path, 'expected one drop shadow');
      const part = (key: string): string => {
        const px = dimension(value[key]);
        return px === 0 ? '0' : `${String(px)}px`;
      };
      const spread = part('spread');
      const paint = resolve(tokens, 'color', value['color'], path, seen);
      if (paint.type !== 'color') return fail(path, 'expected a colour');
      const lengths = [part('offsetX'), part('offsetY'), part('blur')];
      if (spread !== '0') lengths.push(spread);
      const css = `${lengths.join(' ')} ${paint.value}`;
      return { type, css, value: css };
    }
    case 'typography': {
      if (!isObject(value)) return fail(path, 'expected a text style');
      const family = resolve(tokens, 'fontFamily', value['fontFamily'], path, seen);
      const weight = resolve(tokens, 'fontWeight', value['fontWeight'], path, seen);
      const ratio = resolve(tokens, 'number', value['lineHeight'], path, seen);
      if (family.type !== 'fontFamily' || weight.type !== 'fontWeight' || ratio.type !== 'number') {
        return fail(path, 'bad text style');
      }
      const sizePx = dimension(value['fontSize']);
      return {
        type,
        value: {
          family: family.value,
          sizePx,
          weight: weight.value,
          // `lineHeight` is a multiplier; the designs give whole pixels, so round to 1/100 px.
          lineHeightPx: Math.round(sizePx * ratio.value * 100) / 100,
          letterSpacingPx: dimension(value['letterSpacing']),
        },
      };
    }
    default:
      return fail(path, `unsupported $type ${type}`);
  }
}

/** The tokens below one node of `semantic`, resolved, named by their keys. */
function resolveBelow(all: ReadonlyMap<string, Raw>, prefix: string): Token[] {
  return [...all]
    .filter(([path]) => path.startsWith(`${prefix}.`))
    .map(([path, raw]) => {
      const name = path.slice(path.lastIndexOf('.') + 1);
      if (!NAME.test(name)) return fail(path, 'a name is lower-case words joined by hyphens');
      if (raw.type === undefined) return fail(path, 'no $type');
      return { name, resolved: resolve(all, raw.type, raw.value, path, [path]) };
    });
}

const isColourOrShadow = ({ resolved }: Token): boolean =>
  resolved.type === 'color' || resolved.type === 'shadow';

/** The custom properties of one token. */
function properties({ name, resolved }: Token): [string, string][] {
  if (resolved.type !== 'typography') return [[`--${name}`, resolved.css]];
  const style = resolved.value;
  const parts: [string, string][] = [
    ['font-family', style.family],
    ['font-size', `${String(style.sizePx)}px`],
    ['line-height', `${String(style.lineHeightPx)}px`],
    ['font-weight', String(style.weight)],
    ['letter-spacing', `${String(style.letterSpacingPx)}px`],
  ];
  return parts.map(([part, css]) => [`--type-${name}-${part}`, css]);
}

/** Fails when two tokens that are in force together would give one custom property. */
function checkUnique(tokens: readonly Token[], scope: string): void {
  const names = new Set<string>();
  for (const [property] of tokens.flatMap(properties)) {
    if (names.has(property)) fail(scope, `${property} is defined twice`);
    names.add(property);
  }
}

/** The model of the source text. */
function parse(text: string): Model {
  const document: unknown = JSON.parse(text);
  if (!isObject(document) || !isObject(document['semantic'])) {
    return fail('semantic', 'the semantic layer is missing');
  }
  const all = new Map<string, Raw>();
  collect(document, '', undefined, all);

  const semantic = document['semantic'];
  const themeGroups = semantic['themes'];
  if (!isObject(themeGroups)) return fail('semantic.themes', 'the themes are missing');
  const themes = children(themeGroups).map(([id]) => {
    if (!NAME.test(id)) return fail(`semantic.themes.${id}`, 'bad theme name');
    const tokens = resolveBelow(all, `semantic.themes.${id}`);
    if (!tokens.every(isColourOrShadow)) {
      return fail(`semantic.themes.${id}`, 'a theme holds colours and shadows only');
    }
    return { id, tokens };
  });
  const groups = children(semantic)
    .filter(([id]) => id !== 'themes')
    .map(([id]) => {
      if (!NAME.test(id)) return fail(`semantic.${id}`, 'bad group name');
      const tokens = resolveBelow(all, `semantic.${id}`);
      if (tokens.some(isColourOrShadow)) {
        return fail(`semantic.${id}`, 'colours and shadows belong to a theme');
      }
      return { id, tokens };
    });
  const shared = groups.flatMap((group) => group.tokens);
  for (const theme of themes) checkUnique([...theme.tokens, ...shared], theme.id);
  return { themes, groups };
}

/** The text of `tokens.css`. */
function renderCss({ themes, groups }: Model): string {
  const block = (selectors: readonly string[], tokens: readonly Token[]): string => {
    const lines = tokens.flatMap(properties).map(([property, css]) => `  ${property}: ${css};`);
    return `${selectors.join(',\n')} {\n${lines.join('\n')}\n}\n`;
  };
  const blocks = themes.flatMap((theme, index) => {
    if (theme.tokens.length === 0) return [];
    const own = `[data-theme='${theme.id}']`;
    return [block(index === 0 ? [':root', own] : [own], theme.tokens)];
  });
  const shared = block(
    [':root'],
    groups.flatMap((group) => group.tokens),
  );
  return `/* ${HEADER} */\n\n${[...blocks, shared].join('\n')}`;
}

/** A string literal in the quotes Prettier picks here (single, unless that needs more escapes). */
function quote(text: string): string {
  const singles = text.split("'").length - 1;
  const doubles = text.split('"').length - 1;
  const mark = singles > doubles ? '"' : "'";
  return `${mark}${text.replaceAll('\\', '\\\\').replaceAll(mark, `\\${mark}`)}${mark}`;
}

const key = (name: string): string => (/^[a-z][A-Za-z0-9]*$/.test(name) ? name : quote(name));

/** An object literal, one property a line, broken after the colon where the line is too long. */
function literal(entries: readonly (readonly [string, unknown])[], indent: string): string {
  if (entries.length === 0) return '{}';
  const inner = `${indent}  `;
  const lines = entries.map(([name, value]) => {
    let text: string;
    if (typeof value === 'string') text = quote(value);
    else if (typeof value === 'number') text = String(value);
    else text = literal(Object.entries(value as object), inner);
    const line = `${inner}${key(name)}: ${text},`;
    return typeof value === 'string' && line.length > 100
      ? `${inner}${key(name)}:\n${inner}  ${text},`
      : line;
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}

/** The text of `tokens.ts`. */
function renderTs({ themes, groups }: Model): string {
  const values = (tokens: readonly Token[]): [string, unknown][] =>
    tokens.map((token) => [token.name, token.resolved.value]);
  const constant = (doc: string, name: string, entries: [string, unknown][]): string =>
    `/** ${doc} */\nexport const ${name} = ${literal(entries, '')} as const;`;
  const byTheme = (type: 'color' | 'shadow'): [string, unknown][] =>
    themes.map((theme) => [
      theme.id,
      Object.fromEntries(values(theme.tokens.filter((t) => t.resolved.type === type))),
    ]);
  const parts = [
    `// ${HEADER}`,
    '// Numbers are px for lengths and ms for durations; a name is the custom property without `--`.',
    constant(
      'Colours of each theme as CSS hex (`#rrggbb`, or `#rrggbbaa`). `dark` holds every name; the others hold only what differs from it.',
      'COLORS',
      byTheme('color'),
    ),
    constant('Shadows of each theme, as CSS `box-shadow` values.', 'SHADOWS', byTheme('shadow')),
    'export type ThemeId = keyof typeof COLORS;',
    `export type ColorToken = keyof (typeof COLORS)[${quote(themes[0]?.id ?? '')}];`,
    ...groups.map((group) =>
      constant(
        `The \`${group.id}\` group of the source, the same in every theme.`,
        group.id.toUpperCase().replaceAll('-', '_'),
        values(group.tokens),
      ),
    ),
  ];
  return `${parts.join('\n\n')}\n`;
}

/**
 * Writes the two generated files, or with `--check` compares them.
 *
 * @param root - Repository root.
 * @param args - The command-line arguments after the command name.
 * @returns Lines to print and the exit status (1 when `--check` finds a stale file).
 * @throws Error when the source is not valid; the message names the token.
 */
export function runTokens(
  root: string,
  args: readonly string[],
): { output: string[]; status: number } {
  if (args.some((arg) => arg !== '--check')) throw new Error('tokens takes only --check');
  const check = args.includes('--check');
  const model = parse(readFileSync(join(root, SOURCE_PATH), 'utf8'));
  const output: string[] = [];
  let status = 0;
  for (const [file, text] of [
    [CSS_PATH, renderCss(model)],
    [TS_PATH, renderTs(model)],
  ] as const) {
    const path = join(root, file);
    if (existsSync(path) && readFileSync(path, 'utf8') === text) {
      output.push(`tokens: ${file} is current`);
    } else if (check) {
      output.push(`tokens: ${file} is stale; run \`pnpm tools tokens\` and commit it`);
      status = 1;
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      output.push(`tokens: wrote ${file}`);
    }
  }
  return { output, status };
}
