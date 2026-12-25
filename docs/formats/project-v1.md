<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/project.test.ts -u` from packages/domain/src/schemas/project.ts and the test itself. Do not edit. -->

# Format: project file (version 1)

Everything a planner made on a map, in one file: drawings, kept sight lines and views, the studio, and later the tactical plan.

| | |
|---|---|
| File | `<name>.miltiadis`, a zip; its files are the entries below |
| `kind`, `schemaVersion` | `project`, `1`; each entry has a kind and a version of its own |
| Schema | [`ProjectManifestV1` and `ProjectMapV1`](../../packages/domain/src/schemas/project.ts) |
| Reader and writer | [`readProject` and `writeProject`](../../packages/domain/src/formats/project.ts) |
| Plan | [Map projects, section 2](../plans/map-projects.md) |

## Rules

- Every entry that this application writes is canonical JSON: UTF-8, a final newline, keys sorted by UTF-16 code units, whole numbers only, and each element of a list of objects on a line of its own.
- `manifest.json` has at most 262144 bytes and lists every other entry but `meta.json`, once, in the order of the paths, with its size and SHA-256. A file with an entry missing, changed or not listed is refused as `project.invalid`.
- `meta.json` is advisory (application version and time of saving) and under no digest.
- An entry that the application does not know is kept byte for byte and written back.
- A manifest or a known entry with a `schemaVersion` above the known one is refused as `project.newer-schema`.
- An entry that is left out is one that has nothing in it.

## `manifest.json`

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project` | File kind; always project. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
| `uid` | text, matching `^[0-9a-f]{32}$` | The project, whatever its name: 32 random hexadecimal digits. |
| `name` | text, at most 400 characters | Name that the planner gave; empty before there is one. |
| `marking` | text, at most 400 characters | Marking printed on every output; empty for none. |
| `pack` | object or null | The terrain pack that was open at the last change; null for none. |
| `pack.id` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack. |
| `pack.name` | text, 1 to 120 characters | Name of the pack. |
| `pack.contentHash` | text, matching `^[0-9a-f]{64}$` | Content hash of the pack. |
| `pack.patches` | list of text, matching `^[0-9a-f]{64}$`, at most 64 entries | Content hashes of the better heights that lay over it, the oldest first. |
| `entries` | list of object, at most 256 entries | Every other entry of the file but `meta.json`. |
| `entries[].path` | text, at most 120 characters, matching `^[a-z0-9][a-z0-9_-]*(?:[./][a-z0-9_-]+)*$` | Path in the zip, with forward slashes; each path once, in the order of the text. |
| `entries[].class` | `map` or `content` or `history` | `map`: read by no calculation; `content`: a calculation reads it; `history`: how content came about. |
| `entries[].items` | integer, 0 to 1000000000 or null | How many things it lists, for the list of projects; null for no list. |
| `entries[].bytes` | integer, 0 to 67108864 | Size of the entry, in bytes. |
| `entries[].sha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of the entry. |

## `map.json`

Of class `map`. Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-map` | Entry kind; always project-map. |
| `schemaVersion` | `1` | Version of this entry; this schema reads only 1. |
| `description` | text, at most 20000 characters | What the planner wrote about the project. |
| `view` | object or null | The view at the last save; null for none. |
| `view.latE8` | integer, -9000000000 to 9000000000 | Latitude of the centre on WGS 84, in 10^-8 degree. |
| `view.lonE8` | integer, -18000000000 to 18000000000 | Longitude of the centre on WGS 84, in 10^-8 degree. |
| `view.zoomMilli` | integer, 0 to 30000 | Zoom, in thousandths. |
| `view.bearingMilliDeg` | integer, 0 to 359999 | True bearing of the top of the map, in thousandths of a degree. |
| `view.pitchMilliDeg` | integer, 0 to 90000 | Tilt from looking straight down, in thousandths of a degree. |
| `view.is3d` | true or false | Whether the ground is shown with its heights. |
| `view.heightScaleMilli` | integer, 1000 to 3000 | How many times higher the ground is shown than it is, in thousandths. |
| `view.centreHeightMm` | integer, -12000000 to 12000000 or null | Height of the ground at the centre, in millimetres; null when not known. |
| `lastViewId` | integer, 0 to 1000000000 | The highest id that a named view has had; no id is used again. |
| `views` | list of object, at most 1000 entries | The named views, in the order of their list. |
| `views[].id` | integer, 1 to 1000000000 | Identifier of the view in this entry. |
| `views[].name` | text, at most 400 characters | Name that the planner gave. |
| `views[].view` | object | What it shows. |
| `views[].view.latE8` | integer, -9000000000 to 9000000000 | Latitude of the centre on WGS 84, in 10^-8 degree. |
| `views[].view.lonE8` | integer, -18000000000 to 18000000000 | Longitude of the centre on WGS 84, in 10^-8 degree. |
| `views[].view.zoomMilli` | integer, 0 to 30000 | Zoom, in thousandths. |
| `views[].view.bearingMilliDeg` | integer, 0 to 359999 | True bearing of the top of the map, in thousandths of a degree. |
| `views[].view.pitchMilliDeg` | integer, 0 to 90000 | Tilt from looking straight down, in thousandths of a degree. |
| `views[].view.is3d` | true or false | Whether the ground is shown with its heights. |
| `views[].view.heightScaleMilli` | integer, 1000 to 3000 | How many times higher the ground is shown than it is, in thousandths. |
| `views[].view.centreHeightMm` | integer, -12000000 to 12000000 or null | Height of the ground at the centre, in millimetres; null when not known. |

## The store of the application

While a project is worked on it lies in the application's folder, not in its file: `projects/<uid>/` holds `objects/<SHA-256>`, every manifest and entry once, and states that name a manifest. `head.json` is the present state, `head.previous.json` the one before it and `versions/<number>.json` a kept version. Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-state` | File kind; always project-state. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
| `savedAtMs` | integer, at least 0 | When it was saved, in milliseconds since the Unix epoch. |
| `name` | text, at most 400 characters or null | Name that the planner gave a version; null for none, and for no version. |
| `manifest` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of its manifest. |
