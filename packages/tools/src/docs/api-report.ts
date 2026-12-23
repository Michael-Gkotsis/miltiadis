/**
 * `pnpm tools api-report [--check]`: the export list of each engine package, `etc/<package>.api.md`
 * (STD-CMT-18). It stands in for API Extractor, which is not admitted (spike S-16; ADR-0035).
 *
 * @remarks
 * Owns: for each code entry of a package's `exports` map, the exported names in code-unit order with
 * their declarations, read from the emitted `.d.ts` files through the TypeScript 6 alias, without
 * comments; writing the reports and comparing them with the files on disk.
 * Does not own: the build (`tsc --build` must have run), or the API report of the preload bridge
 * (`packages/app/src/preload/bridge.test.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The declarations are printed again from the syntax tree, so neither a changed comment nor a changed
 * line break in the source changes a report, and both systems write the same bytes.
 *
 * A declaration that a report cannot show (no declaration found, or one outside an emitted `.d.ts`,
 * as with a re-export from another workspace package) is an error, so no name drops out silently. A
 * type that a declaration names but the package does not export (a base class, a `typeof` of a local
 * constant) is not listed, so a change inside it does not show.
 *
 * @see docs/plans/M00-foundations.md sections 9.6 and 10.4 (S-16)
 *
 * @packageDocumentation
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';

/** The packages with a report; `app` lists its preload bridge by a test instead. */
const PACKAGES = ['domain', 'terrain', 'sim', 'symbology'] as const;

/** One entry of an `exports` map: the name a person imports, and its emitted declaration file. */
interface Entry {
  readonly specifier: string;
  readonly file: string;
}

/** The code entries of a package, in the order of its `exports` map. */
function entries(root: string, name: string): Entry[] {
  const folder = join(root, 'packages', name);
  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
    readonly exports: Readonly<Record<string, string | { readonly types: string }>>;
  };
  return Object.entries(manifest.exports).flatMap(([key, target]) => {
    if (typeof target === 'string') return []; // `./package.json`
    // `rootDir` is `src` and `outDir` is `dist` in every engine package.
    const emitted = target.types.replace(/^\.\/src\//, 'dist/').replace(/\.ts$/, '.d.ts');
    const file = join(folder, emitted);
    if (!existsSync(file)) {
      throw new Error(
        `api-report: ${emitted} of ${name} is not built; run \`pnpm exec tsc --build\``,
      );
    }
    return [{ specifier: `@miltiadis/${name}${key.slice(1)}`, file }];
  });
}

/** The declarations of one exported name, as printed text. */
function declarations(
  checker: ts.TypeChecker,
  printer: ts.Printer,
  symbol: ts.Symbol,
  entry: Entry,
): string[] {
  const name = symbol.getName();
  const target =
    (symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : checker.getAliasedSymbol(symbol);
  const found = (target.getDeclarations() ?? []).map((declaration) => {
    const source = declaration.getSourceFile();
    if (!source.isDeclarationFile || ts.isSourceFile(declaration)) {
      throw new Error(`api-report: cannot list ${name} of ${entry.specifier} (${source.fileName})`);
    }
    // A variable's `declare const` belongs to its statement, not to the declaration itself.
    const node = ts.isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
    return printer.printNode(ts.EmitHint.Unspecified, node, source);
  });
  if (found.length === 0) {
    throw new Error(`api-report: no declaration of ${name} of ${entry.specifier}`);
  }
  if (target.getName() !== name) found.unshift(`// exported as \`${name}\``);
  return found;
}

/** The text of one package's report. */
function render(root: string, name: string): string {
  const list = entries(root, name);
  const program = ts.createProgram(
    list.map((entry) => entry.file),
    {
      allowImportingTsExtensions: true,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      noEmit: true,
      noLib: true,
      types: [],
    },
  );
  const checker = program.getTypeChecker();
  const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed, removeComments: true });
  const sections = list.map((entry) => {
    const source = program.getSourceFile(entry.file);
    const module = source === undefined ? undefined : checker.getSymbolAtLocation(source);
    if (module === undefined) throw new Error(`api-report: ${entry.specifier} is not a module`);
    const exported = checker
      .getExportsOfModule(module)
      .sort((a, b) => (a.getName() < b.getName() ? -1 : 1));
    const body =
      exported.length === 0
        ? 'No exports.'
        : [
            '```ts',
            ...exported.flatMap((symbol) => declarations(checker, printer, symbol, entry)),
            '```',
          ].join('\n');
    return `## \`${entry.specifier}\`\n\n${body}`;
  });
  return `<!-- GENERATED: by \`pnpm tools api-report\` (packages/tools/src/docs/api-report.ts) from the built declarations. Do not edit. -->

# API report: \`@miltiadis/${name}\`

Every name that \`@miltiadis/${name}\` exports, with its declaration (STD-CMT-18). A change here is a change of the public interface.

${sections.join('\n\n')}
`;
}

/**
 * Writes the reports, or with `--check` compares them.
 *
 * @param root - Repository root.
 * @param args - The command-line arguments after the command name.
 * @returns Lines to print and the exit status (1 when `--check` finds a stale report).
 * @throws Error when a package is not built or an export cannot be listed.
 */
export function runApiReport(
  root: string,
  args: readonly string[],
): { output: string[]; status: number } {
  if (args.some((arg) => arg !== '--check')) throw new Error('api-report takes only --check');
  const check = args.includes('--check');
  const output: string[] = [];
  let status = 0;
  for (const name of PACKAGES) {
    const file = `packages/${name}/etc/${name}.api.md`;
    const path = join(root, file);
    const text = render(root, name);
    if (existsSync(path) && readFileSync(path, 'utf8') === text) {
      output.push(`api-report: ${file} is current`);
    } else if (check) {
      output.push(`api-report: ${file} is stale; run \`pnpm tools api-report\` and commit it`);
      status = 1;
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      output.push(`api-report: wrote ${file}`);
    }
  }
  return { output, status };
}
