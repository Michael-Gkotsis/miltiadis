/**
 * The renderer's reporter and top-level handlers: what it tells main for the log (M0 plan 4.6, 4.10;
 * STD-ERR-02, STD-REACT-09).
 *
 * @remarks
 * Owns: the shape of each report, and the window's `error`, `unhandledrejection` and
 * `securitypolicyviolation` handlers. Errors also go to the console; a worker's fault is only logged.
 * Does not own: the log (main writes it) or React's root callbacks (`../main.tsx` passes them on).
 *
 * SECURITY: an error is reported by its class name, code and place only (`errorFacts`). Its message
 * can hold a path or content.
 */
import { errorFacts, type ErrorFacts, type HardwareProfile } from '@miltiadis/domain';
import type { Api } from '@/shared/api/index.ts';
import type { GraphicsClass } from '@/shared/graphics/index.ts';

/** What the renderer reports. */
export interface Report {
  readonly graphicsChecked: (graphicsClass: GraphicsClass, renderer: string) => void;
  /** Only the status and the reason are logged, not the adapter's names. */
  readonly gpuProbed: (result: HardwareProfile['webgpu']) => void;
  /** `blocked` is the URL or keyword the policy refused; only its scheme is sent. */
  readonly policyViolation: (directive: string, blocked: string) => void;
  readonly error: (source: string, error: unknown) => void;
  /** What a worker reported: the facts, because the error itself stays in the worker. */
  readonly fault: (source: string, facts: ErrorFacts) => void;
}

/** The longest string a diagnostics record takes. */
const MAX_TEXT = 120;
const SCHEME = /^[a-z][a-z0-9+.-]{0,30}$/i;

/** Makes the reporter over the diagnostics channel. */
export function createReport(diagnostics: Api['diagnostics']): Report {
  const fault: Report['fault'] = (source, facts) => {
    void diagnostics.log({
      level: 'error',
      event: 'error.uncaught',
      data: { source, ...facts },
    });
  };
  return {
    fault,
    graphicsChecked(graphicsClass, renderer) {
      void diagnostics.log({
        level: 'info',
        event: 'graphics.checked',
        // A record holds no path separator; some adapter names have one.
        data: { graphicsClass, renderer: renderer.replace(/[\\/]/g, ' ').slice(0, MAX_TEXT) },
      });
    },
    gpuProbed(result) {
      const { status } = result;
      void diagnostics.log({
        level: 'info',
        event: 'gpu.probed',
        data: status === 'available' ? { status } : { status, reason: result.reason },
      });
    },
    policyViolation(directive, blocked) {
      const first = blocked.split(':', 1)[0] ?? '';
      const scheme = SCHEME.test(first) ? first : '';
      console.error(`csp.violation directive=${directive} scheme=${scheme}`);
      void diagnostics.log({
        level: 'error',
        event: 'csp.violation',
        data: { directive: directive.slice(0, MAX_TEXT), scheme },
      });
    },
    error(source, error) {
      console.error(error);
      fault(source, errorFacts(error));
    },
  };
}

/** Installs the window's handlers; call once, before anything is drawn. */
export function installWindowHandlers(window: Window, report: Report): void {
  window.document.addEventListener('securitypolicyviolation', (event) => {
    report.policyViolation(event.effectiveDirective, event.blockedURI);
  });
  window.addEventListener('error', (event) => {
    report.error('window-error', event.error);
  });
  window.addEventListener('unhandledrejection', (event) => {
    report.error('unhandled-rejection', event.reason);
  });
}
