---
paths:
  - "packages/app/src/main/**"
  - "packages/app/src/preload/**"
  - "packages/app/electron-builder.*"
---
- The application makes no network request of any kind. Do not add code or dependencies that do.
- `ipcMain.handle` only in `register.ts`, `contextBridge` only in the preload, every channel defined through `define-channel` with a sender check and a schema.
- `node:sqlite` only in `node-sqlite-driver.ts`; `prepare` and `exec` take constant strings.
- A new IPC channel, permission, CSP source or fuse change needs the owner.
