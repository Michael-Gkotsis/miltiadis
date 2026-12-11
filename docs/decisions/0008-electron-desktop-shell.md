---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-8
---
# Use Electron as the desktop shell, with every non-local request blocked and a strict content security policy

## Context and Problem Statement
The tool is an offline desktop application for Windows and Linux with a map-heavy interface. MapLibre v6 requires WebGL2. Which shell gives the same graphics on every system and can be locked against network access?

## Decision Drivers
- The same Chromium WebGL2 on every system.
- A hard offline rule: no network request of any kind.
- No Windows 7 constraint.

## Considered Options
- Electron, with every non-local request blocked at the session level and a strict content security policy.
- Tauri 2.
- A plain local web server.

## Decision Outcome
Chosen option: "Electron", because it gives the same Chromium WebGL2 on every system, which MapLibre v6 requires.

### Consequences
- Target the current supported Electron line (45, with Chromium 156 and Node 24 as of December 2026) and upgrade within the three supported majors.
- Security baseline: context isolation and sandbox on, Node integration off, a typed preload bridge exposing only named functions, a strict content security policy, fuses set for production, every outbound request refused in the session.
- Amendment PA-2 adds an isolated `app://` origin and `SharedArrayBuffer` (ADR-0018). The concrete shell is ADR-0030.
- A plain local web server stays as the development mode and as a fallback for machines that forbid installs.

### Confirmation
Planned for M0 (plan section 11.1): `window-options.test.ts` and `lockdown.test.ts` (M00-T13), the fuse read-back and smoke tests (M00-T17), and the offline zero-request test (M00-T26). None exists yet. The `local/no-unsafe-apis` and single-door lint rules exist (M00-T04).

## Pros and Cons of the Options
### Electron
- Good, because it has the same Chromium WebGL2 on every system.
- Bad, because installers are larger than Tauri's (the source says Tauri's are much smaller).

### Tauri 2
- Good, because installers are much smaller.
- Bad, because on Linux its WebKitGTK view can fall back to slow WebGL silently; Tauri documents the risk.

### Plain local web server
- Kept as a development mode and a fallback, not chosen as the shell.

## More Information
Source: DR-8 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Refined by ADR-0018 (PA-2); made concrete by ADR-0030. The source gives no separate decision drivers or consulted and informed parties.
