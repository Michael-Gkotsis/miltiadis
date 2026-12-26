<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/project.test.ts -u` from packages/domain/src/schemas/project.ts and the test itself. Do not edit. -->

# Format: project file (version 1)

Everything a planner made on a map, in one file: drawings, kept sight lines and views, the studio, and later the tactical plan.

| | |
|---|---|
| File | `<name>.miltiadis`, a zip; its files are the entries below |
| `kind`, `schemaVersion` | `project`, `1`; each entry has a kind and a version of its own |
| Schema | [`ProjectManifestV1` and `ProjectMapV1`](../../packages/domain/src/schemas/project.ts), [`ProjectDrawingsV2`](../../packages/domain/src/schemas/drawings.ts), [`ProjectGroupsV1`](../../packages/domain/src/schemas/project-groups.ts), [`ProjectTerrainV2`](../../packages/domain/src/schemas/kept-terrain.ts), [`ProjectStudioV2`](../../packages/domain/src/schemas/studio.ts), [`ProjectSheetsV1`](../../packages/domain/src/schemas/map-sheet.ts) |
| Reader and writer | [`readProject` and `writeProject`](../../packages/domain/src/formats/project.ts) |
| Plan | [Map projects, section 2](../plans/map-projects.md) |

## Rules

- Every entry that this application writes is canonical JSON: UTF-8, a final newline, keys sorted by UTF-16 code units, whole numbers only, and each element of a list of objects on a line of its own.
- `manifest.json` has at most 262144 bytes and lists every other entry but `meta.json`, once, in the order of the paths, with its size and SHA-256. A file with an entry missing, changed or not listed is refused as `project.invalid`.
- `meta.json` is advisory (application version and time of saving) and under no digest.
- An entry that the application does not know is kept byte for byte and written back.
- A manifest or a known entry with a `schemaVersion` above the known one is refused as `project.newer-schema`.
- `drawings.json` and `terrain.json` of version 1, from before `groups.json`, are upgraded as they are read: there a drawing had the name of its group in `group` and what was kept had no group. The names become groups with the ids 1, 2 and so on, in the order of their first drawings.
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

## `drawings.json`

Of class `map`. Every field is required. A place is on WGS 84 in 10^-8 degree. A drawing whose size, sign or number of points is not that of its kind is refused, and so is an id that is there twice or above the highest.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-drawings` | Entry kind; always project-drawings. |
| `schemaVersion` | `2` | Version of this entry; 1 is upgraded as it is read. |
| `lastId` | integer, 0 to 1000000000 | The highest id that a drawing has had; no id is used again. |
| `drawings` | list of object, at most 100000 entries | The drawings, the lowest on the map first. |
| `drawings[].id` | integer, 1 to 1000000000 | Identifier in this entry; no other drawing ever has it. |
| `drawings[].kind` | `distance` or `bearing` or `area` or `rings` or `text` or `line` or `freehand` or `arrow` or `corridor` or `closed` or `free-area` or `rectangle` or `circle` or `ellipse` or `sector` or `wide-arrow` or `marker` or `note` | What it is. |
| `drawings[].label` | text, at most 20000 characters | What the planner wrote on it; may be empty. |
| `drawings[].labelStyle` | object | How the label is written. |
| `drawings[].labelStyle.sizePx` | integer, 1 to 500 | Height of the letters, in pixels of the screen. |
| `drawings[].labelStyle.isBold` | true or false | Whether it is bold. |
| `drawings[].labelStyle.isItalic` | true or false | Whether it is italic. |
| `drawings[].labelStyle.outline` | `light` or `dark` or `none` | What the letters are edged with. |
| `drawings[].labelStyle.paint` | `blue` or `red` or `green` or `yellow` or `orange` or `violet` or `brown` or `black` or `white` or null | Colour of the letters; null for the one that suits the edge. |
| `drawings[].labelStyle.place` | `end` or `middle` or `along` | Where the label of a line stands; `along` repeats it. |
| `drawings[].labelStyle.turnMilliDeg` | integer, 0 to 359999 | How far a text is turned clockwise, in thousandths of a degree. |
| `drawings[].paint` | `blue` or `red` or `green` or `yellow` or `orange` or `violet` or `brown` or `black` or `white` or null | Colour; null for the one of its kind. |
| `drawings[].look` | object | How it is drawn. |
| `drawings[].look.line` | `solid` or `dashed` or `dotted` or `dash-dot` or `dash-dot-dot` or `double` or `ticks` or `arrows` | How the line or the edge is drawn. |
| `drawings[].look.start` | `none` or `arrow` or `open-arrow` or `dot` or `bar` | What stands where the line begins. |
| `drawings[].look.end` | `none` or `arrow` or `open-arrow` or `dot` or `bar` | What stands where the line ends. |
| `drawings[].look.widthPx` | integer, 1 to 100 | Width of the line, in pixels of the screen. |
| `drawings[].look.fill` | `none` or `even` or `stripes` or `crossed` or `dots` | What an area is filled with. |
| `drawings[].look.strengthPct` | integer, 0 to 100 | How much of the ground the fill covers, in percent. |
| `drawings[].look.hasPoints` | true or false | Whether its points are marked while it is not chosen. |
| `drawings[].hasFigures` | true or false | Whether its figures stand on the map. |
| `drawings[].points` | list of integer, -18000000000 to 18000000000, 2 to 1000000 entries | Its points on WGS 84, in 10^-8 degree: latitude and longitude of the first, then of the next. One with a size has only its middle. |
| `drawings[].branches` | list of list of integer, -18000000000 to 18000000000, 4 to 1000000 entries, at most 10000 entries | Further lines of a line, each as `points`. |
| `drawings[].shape` | `straight` or `curved` or `roads` | How it runs between its points. |
| `drawings[].bends` | list of object, at most 100000 entries | The legs that were bent by hand. |
| `drawings[].bends[].a` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Where the leg begins, as `points`. |
| `drawings[].bends[].b` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Where the leg ends, as `points`. |
| `drawings[].bends[].via` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Where the leg passes halfway, as `points`. |
| `drawings[].ways` | list of object, at most 100000 entries | What was found along the roads, leg by leg. |
| `drawings[].ways[].a` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Where the leg begins, as `points`. |
| `drawings[].ways[].b` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Where the leg ends, as `points`. |
| `drawings[].ways[].found` | `road` or `no-road` or `too-long` | Whether a road leads there, none does, or none was looked for. |
| `drawings[].ways[].points` | list of integer, -18000000000 to 18000000000, 0 to 1000000 entries | Its course, as `points`. |
| `drawings[].waysPack` | text, matching `^[0-9a-f]{64}$` or null | Content hash of the pack whose roads `ways` follow; null for none. |
| `drawings[].box` | object or null | Size of a rectangle, a circle or an ellipse; null for other kinds. |
| `drawings[].box.lengthMm` | integer, 0 to 40100000000 | Length, in millimetres. |
| `drawings[].box.widthMm` | integer, 0 to 40100000000 | Width, in millimetres. |
| `drawings[].box.turnMilliDeg` | integer, 0 to 359999 | True bearing of the length, in thousandths of a degree. |
| `drawings[].sector` | object or null | Size of a sector; null for other kinds. |
| `drawings[].sector.fromMilliDeg` | integer, 0 to 359999 | True bearing of its first edge, in thousandths of a degree. |
| `drawings[].sector.toMilliDeg` | integer, 0 to 359999 | That of its last edge, clockwise. |
| `drawings[].sector.nearMm` | integer, 0 to 40100000000 | Where it begins, in millimetres from its point. |
| `drawings[].sector.farMm` | integer, 0 to 40100000000 | Where it ends, in millimetres from its point. |
| `drawings[].strip` | object or null | Size of a corridor or a wide arrow; null for other kinds. |
| `drawings[].strip.widthMm` | integer, 0 to 40100000000 | Width, in millimetres. |
| `drawings[].strip.headMm` | integer, 0 to 40100000000 or null | Width of the head of an arrow, in millimetres; null for none. |
| `drawings[].marker` | object or null | The sign of a marker; null for other kinds. |
| `drawings[].marker.icon` | `dot` or `ring` or `triangle` or `cross` or `star` or `flag` or `house` or `number` | Its sign. |
| `drawings[].marker.sizePx` | integer, 1 to 500 | Its size, in pixels of the screen. |
| `drawings[].marker.number` | integer, 0 to 1000000000 | The number in the sign `number`. |
| `drawings[].rings` | list of object, at most 100 entries | Range rings; empty for other kinds. |
| `drawings[].rings[].radiusMm` | integer, 0 to 40100000000 | Radius, in millimetres. |
| `drawings[].rings[].paint` | `blue` or `red` or `green` or `yellow` or `orange` or `violet` or `brown` or `black` or `white` or null | What it is filled with; null for nothing. |
| `drawings[].rings[].label` | text, at most 400 characters | What stands before the radius; may be empty. |
| `drawings[].groupId` | integer, 1 to 1000000000 or null | Identifier of its group in `groups.json`; null for none. |
| `drawings[].typeId` | integer, 1 to 1000000000 or null | Identifier of the type in `types` that it is of; null for none. |
| `drawings[].isLocked` | true or false | Whether it is kept from changes. |
| `drawings[].isHidden` | true or false | Whether it is left off the map. |
| `lastTypeId` | integer, 0 to 1000000000 | The highest id that a type has had; no id is used again. |
| `types` | list of object, at most 10000 entries | The planner's own types of drawings. |
| `types[].id` | integer, 1 to 1000000000 | Identifier in this entry; no other type ever has it. |
| `types[].name` | text, at most 400 characters | Name that the planner gave. |
| `types[].meaning` | text, at most 20000 characters | What it means, in the words of the planner. |
| `types[].kind` | `distance` or `bearing` or `area` or `rings` or `text` or `line` or `freehand` or `arrow` or `corridor` or `closed` or `free-area` or `rectangle` or `circle` or `ellipse` or `sector` or `wide-arrow` or `marker` or `note` | What a new drawing of the type is. |
| `types[].look` | object | How it is drawn. |
| `types[].look.line` | `solid` or `dashed` or `dotted` or `dash-dot` or `dash-dot-dot` or `double` or `ticks` or `arrows` | How the line or the edge is drawn. |
| `types[].look.start` | `none` or `arrow` or `open-arrow` or `dot` or `bar` | What stands where the line begins. |
| `types[].look.end` | `none` or `arrow` or `open-arrow` or `dot` or `bar` | What stands where the line ends. |
| `types[].look.widthPx` | integer, 1 to 100 | Width of the line, in pixels of the screen. |
| `types[].look.fill` | `none` or `even` or `stripes` or `crossed` or `dots` | What an area is filled with. |
| `types[].look.strengthPct` | integer, 0 to 100 | How much of the ground the fill covers, in percent. |
| `types[].look.hasPoints` | true or false | Whether its points are marked while it is not chosen. |
| `types[].paint` | `blue` or `red` or `green` or `yellow` or `orange` or `violet` or `brown` or `black` or `white` or null | Colour; null for the one of its kind. |
| `types[].labelStyle` | object | How its label is written. |
| `types[].labelStyle.sizePx` | integer, 1 to 500 | Height of the letters, in pixels of the screen. |
| `types[].labelStyle.isBold` | true or false | Whether it is bold. |
| `types[].labelStyle.isItalic` | true or false | Whether it is italic. |
| `types[].labelStyle.outline` | `light` or `dark` or `none` | What the letters are edged with. |
| `types[].labelStyle.paint` | `blue` or `red` or `green` or `yellow` or `orange` or `violet` or `brown` or `black` or `white` or null | Colour of the letters; null for the one that suits the edge. |
| `types[].labelStyle.place` | `end` or `middle` or `along` | Where the label of a line stands; `along` repeats it. |
| `types[].labelStyle.turnMilliDeg` | integer, 0 to 359999 | How far a text is turned clockwise, in thousandths of a degree. |
| `types[].marker` | object or null | The sign of a marker; null for other kinds. |
| `types[].marker.icon` | `dot` or `ring` or `triangle` or `cross` or `star` or `flag` or `house` or `number` | Its sign. |
| `types[].marker.sizePx` | integer, 1 to 500 | Its size, in pixels of the screen. |

## `groups.json`

Of class `map`. Every field is required. Drawings and what is kept name their group by its id; an id that is not here counts as none. An id that is there twice or above the highest is refused.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-groups` | Entry kind; always project-groups. |
| `schemaVersion` | `1` | Version of this entry; this schema reads only 1. |
| `lastId` | integer, 0 to 1000000000 | The highest id that a group has had; no id is used again. |
| `groups` | list of object, at most 10000 entries | The groups, in the order of their list. |
| `groups[].id` | integer, 1 to 1000000000 | Identifier in this entry; no other group ever has it. |
| `groups[].name` | text, at most 400 characters | Name that the planner gave. |
| `groups[].isHidden` | true or false | Whether its members are left off the map, whatever each of them says. |
| `groups[].isLocked` | true or false | Whether its members are kept from changes, whatever each of them says. |

## `terrain.json`

Of class `map`. Every field is required. The answers are worked out anew at every opening; the saved one only tells what another pack changed.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-terrain` | Entry kind; always project-terrain. |
| `schemaVersion` | `2` | Version of this entry; 1 is upgraded as it is read. |
| `lastId` | integer, 0 to 1000000000 | The highest id that anything kept has had; no id is used again. |
| `kept` | list of object, at most 10000 entries | What was kept, the oldest first. |
| `kept[].id` | integer, 1 to 1000000000 | Identifier in this entry; nothing else ever has it. |
| `kept[].kind` | `sight` or `profile` or `view` | What it is. |
| `kept[].number` | integer, 1 to 1000000000 | Counts within its kind; names it while it has no label. |
| `kept[].label` | text, at most 400 characters | Name that the planner gave; may be empty. |
| `kept[].nameA` | text, at most 400 characters | Name of its first place; may be empty. |
| `kept[].nameB` | text, at most 400 characters | Name of its second place; may be empty. |
| `kept[].a` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Its first place, or the one of a view: latitude and longitude, in 10^-8 degree. |
| `kept[].b` | list of integer, -18000000000 to 18000000000, 2 to 2 entries or null | Its second place, as `a`; null for a view. |
| `kept[].observerMm` | integer, 0 to 100000000 | Height of the eye above the ground, in millimetres. |
| `kept[].targetMm` | integer, 0 to 100000000 | Height of the target above the ground, in millimetres. |
| `kept[].radiusM` | integer, 1 to 1000000 | How far a view looks, in metres. |
| `kept[].groupId` | integer, 1 to 1000000000 or null | Identifier of its group in `groups.json`; null for none. |
| `kept[].isHidden` | true or false | Whether it is left off the map. |
| `kept[].answer` | object or null | The last answer; null for none. |
| `kept[].answer.pack` | text, matching `^[0-9a-f]{64}$` | Content hash of the pack that gave it. |
| `kept[].answer.patches` | list of text, matching `^[0-9a-f]{64}$`, at most 64 entries | Content hashes of the better heights that lay over it, the oldest first. |
| `kept[].answer.blockMode` | `bare` or `surface` or `structures` | What blocked the view beside the ground. |
| `kept[].answer.isCurved` | true or false | Whether the curvature of the earth was reckoned with. |
| `kept[].answer.sees` | `visible` or `marginal-visible` or `marginal-hidden` or `hidden` or `unknown` or null | What a sight line said; null for other kinds. |
| `kept[].answer.lowestMm` | integer, -12000000 to 12000000 or null | Lowest ground of a profile, in millimetres; null for other kinds. |
| `kept[].answer.highestMm` | integer, -12000000 to 12000000 or null | Highest ground of a profile, in millimetres; null for other kinds. |
| `kept[].answer.seenMilli` | integer, 0 to 1000 or null | Share of a view that is seen, in thousandths; null for other kinds. |
| `overview` | object or null | What was asked of several places together; null for nothing. |
| `overview.kind` | `several` | What several kept views see together. |
| `overview.ids` | list of integer, 1 to 1000000000, 1 to 64 entries | Of the kept views. |
| `overview.kind` | `along` | What is seen along a drawn line. |
| `overview.line` | integer, 1 to 1000000000 | Identifier of the drawn line in `drawings.json`. |
| `overview.path` | integer, 0 to 10000 | Which way of the line: 0 for its own, then its branches in their order. |
| `overview.isWhole` | true or false | From the whole line; else from one place of it. |
| `overview.partE6` | integer, 0 to 1000000 | Where that place is, in millionths of the length. |
| `seenFrom` | object or null | Which drawn line was looked at, and from where; null for none. |
| `seenFrom.line` | integer, 1 to 1000000000 | Identifier of the drawn line in `drawings.json`. |
| `seenFrom.path` | integer, 0 to 10000 | Which way of the line: 0 for its own, then its branches in their order. |
| `seenFrom.place` | list of integer, -18000000000 to 18000000000, 2 to 2 entries | Where it is seen from, as `a` of a kept one. |
| `seenFrom.keptId` | integer, 1 to 1000000000 or null | The kept one whose place that is and stays; null for none. |

## `studio.json`

Of class `map`. Every field is required but `targetMm`. Version 2 lets a step change what is kept; without such a step version 1 is written, which an older application reads. A step names a thing by its id; one whose thing is gone is kept, and the studio says so. A step that has not what its thing needs is refused, and so is an id that is there twice or above the highest.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-studio` | Entry kind; always project-studio. |
| `schemaVersion` | `1` or `2` | Version of this entry; 2 where a step changes something kept. |
| `lastId` | integer, 0 to 1000000000 | The highest id that a video, a step or words have had; no id is used again. |
| `videos` | list of object, at most 1000 entries | The videos, in their order. |
| `videos[].id` | integer, 1 to 1000000000 | Identifier in this entry; no other video ever has it. |
| `videos[].name` | text, at most 400 characters | Name that the planner gave; may be empty. |
| `videos[].shape` | `wide` or `four-three` or `square` | 16:9, 4:3 or 1:1. |
| `videos[].lengthMs` | integer, 1 to 3600000 | How long it is, in milliseconds. |
| `videos[].hasTitle` | true or false | Whether its name stands on it. |
| `videos[].hasScale` | true or false | Whether the scale and north stand on it. |
| `videos[].view` | object | Where the map is seen from at the start. |
| `videos[].view.latE8` | integer, -9000000000 to 9000000000 | Latitude of the centre on WGS 84, in 10^-8 degree. |
| `videos[].view.lonE8` | integer, -18000000000 to 18000000000 | Longitude of the centre on WGS 84, in 10^-8 degree. |
| `videos[].view.zoomMilli` | integer, 0 to 30000 | Zoom, in thousandths. |
| `videos[].view.bearingMilliDeg` | integer, 0 to 359999 | True bearing of the top of the map, in thousandths of a degree. |
| `videos[].view.pitchMilliDeg` | integer, 0 to 90000 | Tilt from looking straight down, in thousandths of a degree. |
| `videos[].view.is3d` | true or false | Whether the ground is shown with its heights. |
| `videos[].view.heightScaleMilli` | integer, 1000 to 3000 | How many times higher the ground is shown than it is, in thousandths. |
| `videos[].view.centreHeightMm` | integer, -12000000 to 12000000 or null | Height of the ground at the centre, in millimetres; null when not known. |
| `videos[].words` | list of object, at most 1000 entries | Words of its own. |
| `videos[].words[].id` | integer, 1 to 1000000000 | Identifier in this video. |
| `videos[].words[].text` | text, at most 20000 characters | What they say. |
| `videos[].words[].xMilli` | integer, 0 to 1000 | Where their middle is, in thousandths of the width of the picture. |
| `videos[].words[].yMilli` | integer, 0 to 1000 | That in thousandths of its height, from the top. |
| `videos[].words[].sizeMilli` | integer, 5 to 500 | Height of the letters, in thousandths of the shorter side of the picture. |
| `videos[].steps` | list of object, at most 10000 entries | Its steps, as the list of the studio shows them. |
| `videos[].steps[].id` | integer, 1 to 1000000000 | Identifier in this entry; no other step ever has it. |
| `videos[].steps[].thing` | object | What it is of. |
| `videos[].steps[].thing.of` | `drawing` | A drawing, or a part of it. |
| `videos[].steps[].thing.id` | integer, 1 to 1000000000 | Identifier of the drawing in `drawings.json`. |
| `videos[].steps[].thing.part` | `all` or `line` or `fill` or `label` or `ring` | Which part; `ring` is one of its range rings. |
| `videos[].steps[].thing.ring` | integer, 0 to 99 or null | Which ring, counted from 0; null for another part. |
| `videos[].steps[].thing.of` | `kept` | A kept sight line, height profile or view. |
| `videos[].steps[].thing.id` | integer, 1 to 1000000000 | Identifier in `terrain.json`. |
| `videos[].steps[].thing.of` | `layer` | A layer of the map, such as the grid. |
| `videos[].steps[].thing.layer` | text, matching `^[a-z][a-z0-9-]{0,63}$` | Its name in the application. |
| `videos[].steps[].thing.of` | `view` | Where the map is seen from. |
| `videos[].steps[].thing.of` | `words` | Words that belong to the video alone. |
| `videos[].steps[].thing.id` | integer, 1 to 1000000000 | Identifier in `words` of the video. |
| `videos[].steps[].kind` | `appears` or `changes` or `leaves` | What happens; the view only `changes`. |
| `videos[].steps[].startMs` | integer, 0 to 3600000 | When it begins, in milliseconds from the start of the video. |
| `videos[].steps[].lengthMs` | integer, 0 to 3600000 | How long it takes; 0 for at once. |
| `videos[].steps[].pace` | `even` or `eased` | At one speed, or with a soft start and end. |
| `videos[].steps[].way` | `fade` or `along` or `grow` or `letters` | `fade`: more and more of all of it; `along`: from the start of the line to its end; `grow`: out of its middle; `letters`: one letter after the other. |
| `videos[].steps[].fromShare` | integer, 0 to 65536 | Where a line begins to be there, in 65,536ths of its length. |
| `videos[].steps[].toShare` | integer, 0 to 65536 | Up to where it is there at the end of the step. |
| `videos[].steps[].isBackwards` | true or false | Whether a line runs from its end to its start. |
| `videos[].steps[].hasRest` | true or false | Whether the part of a line that is not there yet is shown faintly. |
| `videos[].steps[].hasLength` | true or false | Whether the length so far stands at the tip of a line while it runs. |
| `videos[].steps[].change` | object or null | What a step that changes a drawing, what is kept or words gives it; else null. |
| `videos[].steps[].change.paint` | `blue` or `red` or `green` or `yellow` or `orange` or `violet` or `brown` or `black` or `white` or null | Colour. |
| `videos[].steps[].change.line` | `solid` or `dashed` or `dotted` or `dash-dot` or `dash-dot-dot` or `double` or `ticks` or `arrows` or null | How the line is drawn. |
| `videos[].steps[].change.widthPx` | integer, 1 to 100 or null | Width of the line, in pixels of the screen. |
| `videos[].steps[].change.fill` | `none` or `even` or `stripes` or `crossed` or `dots` or null | What an area is filled with. |
| `videos[].steps[].change.strengthPct` | integer, 0 to 100 or null | How much of the ground the fill covers, or how strongly what is kept is drawn, in percent. |
| `videos[].steps[].change.text` | text, at most 20000 characters or null | What is written on it. |
| `videos[].steps[].change.sizePx` | integer, 1 to 500 or null | Height of the letters, in pixels of the screen. |
| `videos[].steps[].change.radiusMm` | integer, 1 to 40100000000 or null | Radius of the range ring that the step is of, in millimetres. |
| `videos[].steps[].change.place` | list of integer, -18000000000 to 18000000000, 2 to 2 entries or null | Where a drawing of one point stands or a kept line ends, latitude and longitude, in 10^-8 degree. |
| `videos[].steps[].change.targetMm` | integer, 0 to 100000000 or null | Height of the target of a kept view above the ground, in millimetres; may be left out. |
| `videos[].steps[].view` | object or null | Where the map is seen from at the end of a step of the view; else null. |
| `videos[].steps[].view.latE8` | integer, -9000000000 to 9000000000 | Latitude of the centre on WGS 84, in 10^-8 degree. |
| `videos[].steps[].view.lonE8` | integer, -18000000000 to 18000000000 | Longitude of the centre on WGS 84, in 10^-8 degree. |
| `videos[].steps[].view.zoomMilli` | integer, 0 to 30000 | Zoom, in thousandths. |
| `videos[].steps[].view.bearingMilliDeg` | integer, 0 to 359999 | True bearing of the top of the map, in thousandths of a degree. |
| `videos[].steps[].view.pitchMilliDeg` | integer, 0 to 90000 | Tilt from looking straight down, in thousandths of a degree. |
| `videos[].steps[].view.is3d` | true or false | Whether the ground is shown with its heights. |
| `videos[].steps[].view.heightScaleMilli` | integer, 1000 to 3000 | How many times higher the ground is shown than it is, in thousandths. |
| `videos[].steps[].view.centreHeightMm` | integer, -12000000 to 12000000 or null | Height of the ground at the centre, in millimetres; null when not known. |
| `videos[].steps[].follows` | integer, 1 to 1000000000 or null | The drawn line that a step of the view follows on its way; null for none. |

## `sheets.json`

Of class `map`. Every field is required. The sheets themselves lie beside the pack ([map sheet](map-sheet-v1.md)) and are not in the project. One that is not there, or whose `sha256` is another, stays in the list, and the application says which is missing. A sheet that is there twice is refused.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-sheets` | Entry kind; always project-sheets. |
| `schemaVersion` | `1` | Version of this entry; this schema reads only 1. |
| `isShown` | true or false | Whether the map shows sheets at all. |
| `sheets` | list of object, at most 256 entries | The sheets, the topmost first. |
| `sheets[].sheetId` | text, matching `^s\d{4}$` | Name of the sheet at the pack of the project. |
| `sheets[].sha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the file that it was made from, to know it on another machine. |
| `sheets[].name` | text, at most 120 characters | Its name when it was saved, to say which sheet is missing. |
| `sheets[].isShown` | true or false | Whether the map shows it. |
| `sheets[].strengthPct` | integer, 0 to 100 | How strongly it is shown, in percent. |
| `sheets[].hidesMap` | true or false | Whether the map under it is hidden where it lies. |

## The store of the application

While a project is worked on it lies in the application's folder, not in its file: `projects/<uid>/` holds `objects/<SHA-256>`, every manifest and entry once, and states that name a manifest. `head.json` is the present state, `head.previous.json` the one before it and `versions/<number>.json` a kept version. Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `project-state` | File kind; always project-state. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
| `savedAtMs` | integer, at least 0 | When it was saved, in milliseconds since the Unix epoch. |
| `name` | text, at most 400 characters or null | Name that the planner gave a version; null for none, and for no version. |
| `manifest` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of its manifest. |
