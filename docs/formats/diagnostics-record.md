# Format: diagnostics record (version 1)

One line of the application's own log: a time, a level, the part of the application, one event from a closed list, and a few small facts about it. The log is local; nothing is sent anywhere.

| | |
|---|---|
| File | `<userData>/diagnostics/app-<n>.jsonl`, JSON Lines, one record per line |
| Rotation | At 2 MiB, five files kept, so at most 10 MiB |
| Schema | [`DiagnosticRecord`](../../packages/domain/src/schemas/diagnostics.ts) with `DiagnosticEvent` |
| Plan | [M0 plan 3.5](../plans/M00-foundations.md) |
| Written by | The logger (M00-T20) in every runtime |
| Read by | The diagnostics panel and the export bundle; the end-to-end suite asserts zero `csp.violation` records |

## Rules

- A record is a strict object with `ts` (wall-clock milliseconds), `level` (`error`, `warn`, `info`, `debug`), `pkg` (`main`, `renderer`, `worker`, `utility`, `storage`), `event` and `data`.
- `event` is a closed set: `app.start`, `app.ready`, `app.exit`, `window.created`, `protocol.rejected`, `ipc.rejected`, `csp.violation`, `net.blocked`, `storage.opened`, `storage.migrated`, `storage.rebuilt`, `kernel.selftest`, `graphics.checked`, `gpu.probed`, `probe.completed`, `error.uncaught`. A new event is a code change in the schema file, which a reviewer sees.
- `data` keys are camelCase (`^[a-z][a-zA-Z0-9]*$`); values are a number, a boolean or a string of at most 120 characters. No nesting. This is how scenario content, paths and host names stay out of the log (STD-LOG-02).
- A record has no `kind` or `schemaVersion`: the plan gives the shape without them because the file is a stream of lines. STD-SCHEMA-01 asks for both on every persisted file, so this is an open point for the owner.
- The export bundle is a zip written by main after a save dialog: the diagnostics files, `hardware-profile.json` if present, `build-manifest.json`, and a `README.txt` listing the contents so the person can inspect them before the file leaves the machine.

## Fields

See the descriptions in the schema (`z.toJSONSchema(DiagnosticRecord)`).
