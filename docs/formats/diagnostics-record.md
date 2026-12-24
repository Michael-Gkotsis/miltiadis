# Format: diagnostics record (version 1)

One line of the application's own log: a time, a level, the part of the application, one event from a closed list, and a few small facts about it. The log is local; nothing is sent anywhere.

| | |
|---|---|
| File | `<userData>/diagnostics/app-<n>.jsonl`, JSON Lines, one record per line |
| Rotation | At 2 MiB, five files kept, so at most 10 MiB. `n` only counts up: the highest is the file being written, and a new file removes the one five before it |
| Schema | [`DiagnosticRecord`](../../packages/domain/src/schemas/diagnostics.ts) with `DiagnosticEvent` |
| Plan | [M0 plan 3.5](../plans/M00-foundations.md) |
| Written by | One writer, in main ([`log.ts`](../../packages/app/src/main/diagnostics/log.ts)); a renderer sends its records over `diagnostics:log` |
| Read by | The export bundle, and later the diagnostics panel; the startup journey holds every line to the schema and expects no warning or error |

## Rules

- A record is a strict object with `ts` (wall-clock milliseconds), `level` (`error`, `warn`, `info`, `debug`), `pkg` (`main`, `renderer`, `worker`, `utility`, `storage`), `event` and `data`.
- `event` is a closed set: `app.start`, `app.ready`, `app.exit`, `window.created`, `protocol.rejected`, `ipc.rejected`, `csp.violation`, `net.blocked`, `storage.opened`, `storage.migrated`, `storage.rebuilt`, `kernel.selftest`, `graphics.checked`, `gpu.probed`, `probe.completed`, `library.scanned`, `pack.indexed`, `pack.hash-mismatch`, `pack.opened`, `pack.open-failed`, `pack.closed`, `error.uncaught`. A new event is a code change in the schema file, which a reviewer sees.
- `data` keys are camelCase (`^[a-z][a-zA-Z0-9]*$`); values are a number, a boolean or a string of at most 120 characters. No nesting.
- Each event takes the keys of the table below and no others (`DiagnosticData`, held by type and at run time). A code or name is letters, digits and `. _ : + -`; a hardware name has no path separator. This is how scenario content, messages and paths stay out of the log (STD-LOG-02). A record that breaks its event's data is not written.
- An error is recorded as a class name, a code and a place (`file.js:line:column`), never its message (`errorFacts`).
- A record has no `kind` or `schemaVersion`: the plan gives the shape without them because the file is a stream of lines. STD-SCHEMA-01 asks for both on every persisted file, so this is an open point for the owner.
- The export bundle is a zip in store mode, written by main after a save dialog: `diagnostics/app-<n>.jsonl`, `hardware-profile.json` if present, `build-manifest.json` if the build has one, and a `README.txt` (English) listing the contents so the person can inspect them before the file leaves the machine.

## Data of each event

| Event | `data` keys (`?`: optional) |
|---|---|
| `app.start` | `appVersion`, `electron`, `platform` |
| `app.ready` | `ms` (from process creation to the first map frame) |
| `app.exit` | `code` |
| `window.created` | none |
| `protocol.rejected` | `status`, `reason` |
| `ipc.rejected` | `channel`, `code` |
| `csp.violation` | `directive`, `scheme?` |
| `net.blocked` | `scheme` |
| `storage.opened` | `ok`, `version?`, `ms?`, `code?` |
| `storage.migrated` | `from`, `to` |
| `storage.rebuilt` | `reason?`, `key?` |
| `kernel.selftest` | `ok`, `code?` (nothing writes it yet) |
| `graphics.checked` | `graphicsClass`, `renderer` |
| `gpu.probed` | `status`, `reason?` |
| `probe.completed` | `ms` |
| `library.scanned` | `roots`, `scanned`, `indexed`, `problems`, `ms` |
| `pack.indexed` | `status`, `layers`, `bytes` |
| `pack.hash-mismatch` | `code` (`size`, `hash` or `file`) |
| `pack.opened` | `layers`, `ms` |
| `pack.open-failed` | `code` |
| `pack.closed` | none |
| `error.uncaught` | `source`, `name?`, `code?`, `place?`, `exitCode?` |

`source` names the handler: `uncaught-exception`, `unhandled-rejection`, `main-start`, `window-load`, `render-process-gone`, `child-process-gone` (main); `storage-thread`; `window-error`, `unhandled-rejection`, `react-caught`, `react-uncaught`, `react-recoverable`, `map-load`, `map-pack-read` (renderer).

## Fields

See the descriptions in the schema (`z.toJSONSchema(DiagnosticRecord)`).
