# Format: build manifest (version 1)

What a build is made of: application version and commit, tool versions, the digests of both lockfiles, the Wasm kernel module and the Electron fuses. The About and diagnostics dialog shows it and the diagnostics export includes it.

| | |
|---|---|
| File | `build-manifest.json`, generated at package time and placed inside the ASAR archive |
| `kind`, `schemaVersion` | `build-manifest`, `1` |
| Schema | [`BuildManifest`](../../packages/domain/src/schemas/build-manifest.ts) |
| Plan | [M0 plan 3.4](../plans/M00-foundations.md) |
| Written by | `pnpm package` (`packages/tools/src/release/build-manifest.ts`) |
| Read by | The About and diagnostics dialog (IMP-21), the diagnostics export, the smoke test |

## Rules

- Strict objects; a `schemaVersion` other than `1` is refused.
- `lockHashes` and `kernels.sha256` are SHA-256 digests as 64 lower-case hexadecimal characters.
- The Linux CI build of `kernels.wasm` is canonical and ships in both installers; `kernels.builtOn` names the system that built the shipped module. The Windows job builds too and reports whether its hash matches (WASM-40 item 7).
- `fuses` maps each Electron fuse name to whether it is on: the table of the flavour, which packaging writes into the executable. The manifest lies inside the archive and is written first, so `pnpm tools release:check-fuses` reads the executable back and fails when the two differ.
- `commit` ends in `-dirty` when the working tree differed from the commit, untracked files included.
- A development build has no manifest; `app:getBuildInfo` then fails with `ipc.handler-failed`.
- Text form: UTF-8 without a byte-order mark, LF line ends, keys in sorted order.

## Fields

See the descriptions in the schema (`z.toJSONSchema(BuildManifest)`).
