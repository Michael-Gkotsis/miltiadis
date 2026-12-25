/**
 * The colours of each look of the application (ADR-0084).
 *
 * @remarks
 * Owns: laying a theme of the tokens over `dark`, which holds every name, and naming a colour to CSS.
 * Does not own: the values (`tokens.ts`, generated) or which look is in use (`shared/config`).
 * Runs in: Electron renderer.
 *
 * Where a colour is named to CSS (`cssColor`) the page follows the look by itself; what is painted on a
 * canvas or by the map takes the values and is painted again.
 */
import { COLORS, type ColorToken, type ThemeId } from './tokens.ts';

/** The value of every colour, as `#rrggbb` or `#rrggbbaa`. */
export type Colors = Readonly<Record<ColorToken, string>>;

const made = new Map<ThemeId, Colors>();

/** The colours of `theme`; the same object at each call. */
export function colorsOf(theme: ThemeId): Colors {
  let colors = made.get(theme);
  if (colors === undefined) {
    colors = { ...COLORS.dark, ...COLORS[theme] };
    made.set(theme, colors);
  }
  return colors;
}

/** The colour of that name in the look in use, for a style or an attribute of an element. */
export const cssColor = (name: ColorToken): string => `var(--${name})`;
