---
paths:
  - "packages/app/src/renderer/**"
---
- Feature-Sliced Design v2.1 applies here only; Steiger enforces layers and public APIs. Import a slice only through its `index.ts`.
- One door each: `maplibre-gl` only in `shared/map-adapter`, `new Worker` only in `shared/worker-client`, `window.bridge` only in `shared/api`.
- Mouse and touch are equal inputs: no hover-only behaviour; long-press opens what right-click opens; end-to-end specs run in both the `mouse` and `touch` projects.
- Every user-visible string is a translation key with English and Greek entries. Words: planning, course of action, opposing force, red cell; never game, player, level or win.
- The visual language is the approved mockups (`/mnt/project-files/mockups-generator/` and the mockup canvas); a change to the look needs the owner, shown as a mockup.
