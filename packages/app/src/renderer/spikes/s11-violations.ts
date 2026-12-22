/**
 * The policy violations of the S-11 page. The page imports this module first.
 *
 * @remarks
 * Owns: the record of every violation of the document, those from before this module ran included
 * (`ReportingObserver` with `buffered`).
 * Runs in: Electron renderer.
 */
const violations: string[] = [];

function add(reports: ReportList): void {
  for (const report of reports) {
    // The DOM types do not describe the body of a `csp-violation` report.
    const body = report.body as { effectiveDirective?: string; blockedURL?: string } | null;
    violations.push(`${body?.effectiveDirective ?? 'unknown'} ${body?.blockedURL ?? ''}`);
  }
}

const observer = new ReportingObserver(add, { types: ['csp-violation'], buffered: true });
observer.observe();

/** Every violation so far, as `directive blocked`. */
export function takeViolations(): readonly string[] {
  add(observer.takeRecords());
  return violations;
}
