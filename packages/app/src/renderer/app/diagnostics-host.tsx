import { useSyncExternalStore } from 'react';
import type { Api } from '@/shared/api/index.ts';
import { DiagnosticsPanel, type Diagnostics } from '@/widgets/diagnostics-panel/index.ts';
import type { MapHost as Host } from './map-host/host-store.ts';
import type { Report } from './report.ts';

interface DiagnosticsHostProps {
  readonly host: Host;
  readonly api: Api;
  readonly report: Report;
  readonly diagnostics: Diagnostics;
}

/** The diagnostics dialog, given the one map and the reporter. */
export function DiagnosticsHost({ host, api, report, diagnostics }: DiagnosticsHostProps) {
  const { graphics, map } = useSyncExternalStore(host.store.subscribe, host.store.getState);
  return (
    <DiagnosticsPanel
      diagnostics={diagnostics}
      api={api}
      map={graphics.kind === 'blocked' ? null : map}
      isBlocked={graphics.kind === 'blocked'}
      onError={report.error}
      onFault={report.fault}
    />
  );
}
