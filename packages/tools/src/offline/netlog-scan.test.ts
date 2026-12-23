/**
 * The scan of Chromium's network log: what counts as the application reaching out (M0 plan 10.6).
 *
 * @remarks
 * The logs are planted here in the shape that Electron 45 writes (`--log-net-log`): the names of the
 * event types in `constants`, the events with their numbers. The addresses are documentation ranges.
 */
import { expect, test } from 'vitest';
import { RELIED_EVENTS, scanNetLog } from './netlog-scan.ts';

/** Types of events, numbered as the log itself says; `extra` are ones the scan does not rely on. */
const NAMES = [
  ...RELIED_EVENTS,
  'DNS_CONFIG_CHANGED',
  'COOKIE_STORE_ALIVE',
  'REQUEST_ALIVE',
  'SOCKET_CONNECT',
];

type Event = readonly [type: string, params?: Readonly<Record<string, unknown>>, source?: string];

const log = (events: readonly Event[], names: readonly string[] = NAMES): string =>
  JSON.stringify({
    constants: {
      logEventTypes: Object.fromEntries(names.map((name, i) => [name, i])),
      logSourceType: { NONE: 0, URL_REQUEST: 1, SOCKET: 2 },
    },
    events: events.map(([type, params, source = 'NONE']) => ({
      type: names.indexOf(type),
      source: { type: ['NONE', 'URL_REQUEST', 'SOCKET'].indexOf(source), id: 1 },
      params,
    })),
  });

/** What a quiet start of the release build logs, and what a local page and a local socket add. */
const QUIET: readonly Event[] = [
  ['DNS_CONFIG_CHANGED', { nameservers: ['203.0.113.53:53'] }],
  ['COOKIE_STORE_ALIVE', { persistent_store: false }],
  ['REQUEST_ALIVE', { url: 'app://bundle/index.html' }, 'URL_REQUEST'],
  ['URL_REQUEST_START_JOB', { url: 'blob:app://bundle/1' }, 'URL_REQUEST'],
  ['TCP_CONNECT_ATTEMPT', { address: '127.0.0.1:45269' }],
  ['UDP_CONNECT', { address: '[::1]:53' }],
  // The local side of a socket is not a connection.
  ['UDP_LOCAL_ADDRESS', { address: '192.0.2.2:40377' }],
];

test(
  'the network log scan finds every way out of the machine and passes what stays on it',
  { tags: ['security'] },
  () => {
    expect(scanNetLog(log(QUIET))).toEqual({ events: QUIET.length, findings: [] });

    const ways: readonly (readonly [string, Event])[] = [
      ['a name asked of the resolver', ['HOST_RESOLVER_MANAGER_REQUEST', { host: 'a.invalid' }]],
      ['a DNS query', ['DNS_TRANSACTION', { hostname: 'a.invalid' }]],
      ['a datagram without a connect', ['UDP_BYTES_SENT', { address: '192.0.2.1:3478' }]],
      ['a TCP connection', ['TCP_CONNECT', { remote_address: '[2001:db8::1]:443' }]],
      ['a list of addresses', ['TCP_CONNECT', { address_list: ['127.0.0.1:1', '192.0.2.1:80'] }]],
      ['a web request', ['URL_REQUEST_START_JOB', { url: 'https://a.invalid/x' }, 'URL_REQUEST']],
      ['a file request', ['REQUEST_ALIVE', { url: 'file:///etc/hosts' }, 'URL_REQUEST']],
      [
        'a request through a proxy on this machine',
        ['HTTP_TRANSACTION_SEND_TUNNEL_HEADERS', { line: 'CONNECT a.invalid:443 HTTP/1.1\r\n' }],
      ],
    ];
    for (const [way, event] of ways) {
      expect.soft(scanNetLog(log([...QUIET, event])).findings, way).toHaveLength(1);
    }

    // Both are findings; only a socket that sent something may say so.
    const connect: Event = ['UDP_CONNECT', { address: '[2001:db8::1]:443' }];
    // The layer above the socket logs the same connect; without the socket's own event it counts.
    const layer: Event = ['SOCKET_CONNECT', { address: '[2001:db8::1]:443', net_error: -109 }];
    expect(scanNetLog(log([layer])).findings).toHaveLength(1);
    expect(scanNetLog(log([connect, layer])).findings).toEqual([
      'a UDP socket to [2001:db8::1]:443, nothing sent',
    ]);
    expect(
      scanNetLog(log([connect, layer, ['UDP_BYTES_SENT', { byte_count: 20 }]])).findings,
    ).toEqual(['a socket to [2001:db8::1]:443 (UDP_CONNECT)']);

    // A log that cannot be read in full, or whose names have changed, must not pass.
    const whole = log(QUIET);
    const unusable: readonly (readonly [string, string])[] = [
      ['empty', ''],
      ['cut off by a kill', whole.slice(0, -10)],
      ['without an event', log([])],
      ['without its constants', JSON.stringify({ events: [] })],
      [
        'with a renamed event type',
        log(
          QUIET,
          NAMES.map((name) => (name === 'UDP_CONNECT' ? 'UDP_JOIN' : name)),
        ),
      ],
    ];
    for (const [kind, text] of unusable) {
      expect.soft(scanNetLog(text).findings.length, kind).toBeGreaterThan(0);
    }
  },
);
