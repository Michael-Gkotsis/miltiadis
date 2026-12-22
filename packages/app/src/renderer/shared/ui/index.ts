/**
 * The design system of the renderer: base components and the token values code needs
 * (M0 plan 8; STD-FSD-02, -07).
 *
 * @remarks
 * Owns: the public API of the `ui` segment of `shared`.
 * Does not own: the token values (`tokens.ts`, generated from `docs/design/tokens/tokens.json`).
 * Runs in: Electron renderer.
 */
export { Callout } from './callout/callout.tsx';
export type { CalloutAction, CalloutProps } from './callout/callout.tsx';
export { COLORS } from './tokens.ts';
