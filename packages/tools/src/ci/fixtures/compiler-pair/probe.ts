// Probe for `pnpm tools compiler-pair`: every line below is a deliberate error under the flags of
// tsconfig.base.json. TypeScript 7 (`tsc`) and TypeScript 6 (`tsc6`, the version typescript-eslint
// reads) must report the same diagnostics. It is excluded from the `tools` project.
import { type Missing } from './nowhere.ts';

const list: number[] = [1, 2];
export const first: number = list[0];

interface Options {
  readonly name?: string;
}
export const options: Options = { name: undefined };

export const record: Record<string, number> = {};
export const value = record.key;

export enum Mode {
  Fast,
}

export function missing(flag: boolean): number {
  if (flag) return 1;
}

export function untyped(x) {
  return x;
}

export function fallthrough(n: number): string {
  let out = '';
  switch (n) {
    case 1:
      out = 'one';
    case 2:
      out = 'two';
  }
  return out;
}

export const text: string = 1;
export type Unused = Missing;
