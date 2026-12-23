/**
 * The scan of Chromium's network log (`--log-net-log`): the offline test's view from outside the
 * application's own filter (M0 plan 10.6, layer 2; STD-SEC-04).
 *
 * @remarks
 * Owns: what a finding is. Every host resolution (a resolver request or job, a DNS transaction), every
 * socket whose remote address is not loopback, every request whose scheme is not `app`, `blob`, `data`
 * or `devtools`, and every HTTP request written on a connection, whatever its address: a proxy on this
 * machine carries it away through a loopback socket. Also every reason why a log cannot be trusted.
 * Does not own: starting the application or the control that shows the log records a request
 * (`zero-request.ts`, `journeys.ts`). Node's own sockets never appear in this log; the static checks
 * keep the shipped code away from them (`static-checks.ts`).
 * Runs in: Node 24 and 26 only; no file or network access.
 *
 * SECURITY: the scan fails closed. A log that is empty, cut off (the application was killed) or
 * without the names of `RELIED_EVENTS` is a finding, so a renamed event type of a later Chromium
 * cannot pass unseen. The numbers of the types differ between versions and are read from the log.
 */

/** The request headers of a connection, which only a real HTTP request writes. */
const HTTP_SENT = [
  'HTTP_TRANSACTION_SEND_REQUEST_HEADERS',
  'HTTP_TRANSACTION_SEND_TUNNEL_HEADERS',
  'HTTP_TRANSACTION_HTTP2_SEND_REQUEST_HEADERS',
  'HTTP_TRANSACTION_QUIC_SEND_REQUEST_HEADERS',
];

/** The event types that the findings rest on; a log that does not name one of them is refused. */
export const RELIED_EVENTS: readonly string[] = [
  'HOST_RESOLVER_MANAGER_REQUEST',
  'HOST_RESOLVER_MANAGER_JOB',
  'DNS_TRANSACTION',
  'TCP_CONNECT',
  'TCP_CONNECT_ATTEMPT',
  'UDP_CONNECT',
  'UDP_BYTES_SENT',
  'UDP_LOCAL_ADDRESS',
  'URL_REQUEST_START_JOB',
  ...HTTP_SENT,
];

/** Schemes that the application serves to itself. */
const LOCAL_SCHEMES: ReadonlySet<string> = new Set(['app', 'blob', 'data', 'devtools']);

/** The parameters of an event that name the other end of a socket. */
const REMOTE_PARAMS = ['address', 'remote_address', 'peer_address', 'address_list'];

/** What a scan saw. */
export interface NetLogScan {
  /** The number of events in the log. */
  readonly events: number;
  /** What must not be there, each once; empty for a log of a session that stayed on the machine. */
  readonly findings: readonly string[];
}

interface LogEvent {
  readonly type: number;
  readonly source?: { readonly type?: number; readonly id?: number };
  readonly params?: Readonly<Record<string, unknown>>;
}

interface Log {
  readonly constants?: {
    readonly logEventTypes?: Readonly<Record<string, number>>;
    readonly logSourceType?: Readonly<Record<string, number>>;
  };
  readonly events?: readonly LogEvent[];
}

/** True for `127.x`, `::1` and their mapped form, with or without a port. */
function isLoopback(address: string): boolean {
  const bracketed = /^\[(.*)\](?::\d+)?$/.exec(address)?.[1];
  const parts = address.split(':');
  const host = bracketed ?? (parts.length === 2 ? (parts[0] ?? '') : address);
  return host === '::1' || /^(::ffff:)?127\.\d+\.\d+\.\d+$/.test(host);
}

const refused = (reason: string): NetLogScan => ({ events: 0, findings: [reason] });

/** Reads the text of a network log and returns what in it shows the application reaching out. */
export function scanNetLog(text: string): NetLogScan {
  if (text.trim() === '') return refused('the network log is empty');
  let log: Log;
  try {
    log = JSON.parse(text) as Log;
  } catch {
    return refused('the network log is not complete: the application did not quit cleanly');
  }
  const types = log.constants?.logEventTypes ?? {};
  const urlRequest = log.constants?.logSourceType?.['URL_REQUEST'];
  const missing = RELIED_EVENTS.filter((name) => types[name] === undefined);
  if (urlRequest === undefined) missing.push('URL_REQUEST (source type)');
  if (missing.length > 0) {
    return refused(`the network log does not name ${missing.join(', ')}: it cannot be scanned`);
  }
  const events = log.events ?? [];
  if (events.length === 0) return refused('the network log holds no event');

  const names = new Map(Object.entries(types).map(([name, number]) => [number, name]));
  // Connecting a UDP socket sends nothing by itself; still a finding, but one that says so.
  const senders = new Set(
    events
      .filter((event) => names.get(event.type) === 'UDP_BYTES_SENT')
      .map((event) => event.source?.id),
  );
  // The layer above a UDP socket logs the same connect as SOCKET_CONNECT; the socket's own event
  // decides, so an address that has one is not reported twice.
  const udpConnects = new Set(
    events
      .filter((event) => names.get(event.type) === 'UDP_CONNECT')
      .map((event) => event.params?.['address']),
  );
  const findings = new Set<string>();
  const hosts = new Set<string>();
  let resolution: string | undefined;
  for (const event of events) {
    const name = names.get(event.type);
    if (name === undefined) {
      findings.add(`an event of type ${String(event.type)}, which the log does not name`);
      continue;
    }
    const params = event.params ?? {};
    if (name.startsWith('HOST_RESOLVER_') || name.startsWith('DNS_TRANSACTION')) {
      resolution ??= name;
      const host = params['host'] ?? params['hostname'];
      if (typeof host === 'string') hosts.add(host.replace(/\.$/, ''));
    }
    // The address of this one is the local end.
    if (name !== 'UDP_LOCAL_ADDRESS') {
      for (const address of REMOTE_PARAMS.flatMap((key) => params[key] ?? [])) {
        if (name === 'SOCKET_CONNECT' && udpConnects.has(address)) continue;
        if (typeof address === 'string' && !isLoopback(address)) {
          const silent = name === 'UDP_CONNECT' && !senders.has(event.source?.id);
          findings.add(
            silent
              ? `a UDP socket to ${address}, nothing sent`
              : `a socket to ${address} (${name})`,
          );
        }
      }
    }
    const url = params['url'];
    if (event.source?.type === urlRequest && typeof url === 'string') {
      const scheme = url.slice(0, url.indexOf(':'));
      if (!LOCAL_SCHEMES.has(scheme)) findings.add(`a request for ${url}`);
    }
    if (HTTP_SENT.includes(name)) {
      const line = params['line'];
      findings.add(
        `an HTTP request on a connection: ${typeof line === 'string' ? line.trim() : name}`,
      );
    }
  }
  for (const host of hosts) findings.add(`a resolution of the host ${host}`);
  if (resolution !== undefined && hosts.size === 0) {
    findings.add(`a host resolution (${resolution})`);
  }
  return { events: events.length, findings: [...findings] };
}

/**
 * The events of every source that names one of `words`, one line each, to read a finding by.
 *
 * @param text - A complete network log.
 * @param words - Parts of addresses or names, as a finding gives them.
 */
export function traceNetLog(text: string, words: readonly string[]): string[] {
  const { constants, events = [] } = JSON.parse(text) as Log;
  const names = new Map(
    Object.entries(constants?.logEventTypes ?? {}).map(([name, number]) => [number, name]),
  );
  const named = events.filter((event) => {
    const params = JSON.stringify(event.params ?? {});
    return words.some((word) => params.includes(word));
  });
  const sources = new Set(named.map((event) => event.source?.id));
  return events
    .filter((event) => sources.has(event.source?.id))
    .map(
      (event) =>
        `${String(event.source?.id)} ${names.get(event.type) ?? String(event.type)} ${JSON.stringify(event.params ?? {})}`,
    );
}
