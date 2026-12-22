/**
 * The renderer's reporter: the events it may tell main (M0 plan 4.6, 4.10; STD-REACT-09).
 *
 * @remarks
 * Owns: the shape of each report. Errors also go to the console.
 * Does not own: the log (M00-T20). Until it answers `diagnostics:log`, main refuses the call and the
 * report is lost there.
 *
 * SECURITY: an error is reported by its class name only. Its message can hold a path or content.
 */
import type { Api } from '@/shared/api/index.ts';
import type { GraphicsClass } from './map-host/graphics.ts';

/** What the renderer reports. */
export interface Report {
  readonly graphicsChecked: (graphicsClass: GraphicsClass, renderer: string) => void;
  /** `blocked` is the URL or keyword the policy refused; only its scheme is sent. */
  readonly policyViolation: (directive: string, blocked: string) => void;
  readonly error: (source: string, error: unknown) => void;
}

/** The longest string a diagnostics record takes. */
const MAX_TEXT = 120;

/** Makes the reporter over the diagnostics channel. */
export function createReport(diagnostics: Api['diagnostics']): Report {
  return {
    graphicsChecked(graphicsClass, renderer) {
      void diagnostics.log({
        level: 'info',
        event: 'graphics.checked',
        data: { graphicsClass, renderer: renderer.slice(0, MAX_TEXT) },
      });
    },
    policyViolation(directive, blocked) {
      const scheme = blocked.split(':', 1)[0] ?? '';
      console.error(`csp.violation directive=${directive} scheme=${scheme}`);
      void diagnostics.log({
        level: 'error',
        event: 'csp.violation',
        data: { directive: directive.slice(0, MAX_TEXT), scheme: scheme.slice(0, MAX_TEXT) },
      });
    },
    error(source, error) {
      console.error(error);
      void diagnostics.log({
        level: 'error',
        event: 'error.uncaught',
        data: {
          source,
          name: (error instanceof Error ? error.name : typeof error).slice(0, MAX_TEXT),
        },
      });
    },
  };
}
