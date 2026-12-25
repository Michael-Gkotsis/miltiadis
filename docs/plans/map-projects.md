# Map projects: what the map part saves, and how it stands apart from the tactical part

Written 25 December 2026. Binding on M2 to M14, as `weather-and-conditions.md` is for the weather. Where it and an earlier plan differ, this page wins.

**The owner's words, 25 December 2026.** "The whole app can be used for exactly supporting map drawings and outputting and doing stuff and studio recording maps ... And then we can have the tactical mode" (12:29 UTC). "We can leave it with one switch" (12:30 UTC). Card, 12:32 UTC: saving is built **inside M2**; with it, one project file for both parts, the switch arriving with M3, and a check that map code never depends on tactical code. "We can have for different packs, different saves, versions, etc. We need to handle that perfectly well, so to avoid losing any job, any work, the undo, all of this should be part of it" (12:34 UTC).

**Decided on a second card**, 12:45 UTC: versions are kept outside the project file, in the application's folder; with it the windows as drawn, the ending `.miltiadis`, the channels to open, save, autosave, keep versions and list or delete projects, and the move of one journey and 25 tests from M3 to M2.

## 1. Two parts, one application

| Map part, always there | Tactical part, with the switch on |
|---|---|
| Packs, map sheets, neighbouring packs, buildings in towns (M1, M2, M15 to M17) | Units, order of battle, capability tables (M3) |
| 2D and 3D, terrain tools, measuring, drawings and the planner's own types | Weather and its effects (M3 on) |
| The studio: pictures and videos | Tactical graphics, phases, courses of action (M4) |
| Which parts of a drawn line can be seen from a place, several observers, moving along a line (M2, `map-finish.md`) | Movement, time estimates, routes of units (M5) |
| Radio link check (M6): it needs only heights and typed values | Planning steps, orders, plan products (M6) |
| Drawings in and out as GeoJSON, KML and GPX, named views, the printed map (M2, `map-finish.md`); ready-made map tiles (M15) | Rehearsal, simulation, opposing force, review, batch runs, tactics library (M7 to M14) |
| Projects, undo, language, themes, settings | |

The milestone of a map feature is the one its plan names, until the owner moves it.

**In the code.** The tactical part may import the map part; the map part never imports the tactical part. The lint rule `local/map-part` names the slices, folders and packages of the tactical part and has a failing fixture; what it does not name is map, so a new tactical slice is added to its list. The tactical part joins in one module, `app/tactical/`, which registers its pages, tools, layers and file entries, and which is loaded only when the switch is on. The full check builds the application without that module and opens a map project in it. The rule comes with M2 (T127), the module and the switch with M3.

**The switch** (M3): at the right end of the top bar, off at the first start, remembered as a setting.
- Off hides the tactical pages, panels, layers and keys and deletes nothing. A line says that the project also holds a tactical plan.
- Undo stops at a tactical change while the switch is off, and says so: it never changes what cannot be seen.
- A running simulation is paused after a question. While a red cell planner has the screen the switch is locked.
- A key keeps one meaning; a tactical key does nothing while the switch is off.
- The marking of the project is printed on pictures and videos in both cases.

## 2. The project file

A zip of canonical JSON files (M3 plan 3.1: sorted keys, integers only, one element per line), ending in `.miltiadis`. It takes the place of the scenario bundle (`.tacscn` in ADR-0010, `.scn` and `.scnz` in the M3 plan). A map project is the same file without the tactical entries.

| Entry | Class | Content |
|---|---|---|
| `manifest.json` | | Kind, version, uid, name, marking, the pack, the list of the other entries with class, size, SHA-256 and how many things each lists |
| `map.json` | map | Description; the view (centre, zoom, bearing, pitch, 2D or 3D, heights times 1 to 3, height of the centre); a list of named views, empty until something makes them (T141) |
| `drawings.json` | map | Drawings in list order with their look, and the planner's own types with their meanings |
| `terrain.json` | map | Kept sight lines, profiles, views, sets of observers and answers along a line (`map-finish.md` section 2): places, heights, range, names, hidden or not; and the last answer with the pack it came from |
| `studio.json` | map | Written by the studio (`schemas/studio.ts`); absent until there is a video |
| `print.json` | map | The settings of the printed map; absent until something is printed |
| the entries of M3 plan 3.2 but `drawings.json` | content, history | As that plan says |
| `meta.json` | advisory | Application version and time of saving; under no hash |

- **Each entry has a `schemaVersion` of its own.** A change of the tactical part never makes a map project unreadable.
- **An entry that the application does not know is carried** byte for byte and written back. Map sheets (M15) and the studio can so add an entry without a new version of the file.
- **An entry of a later version than the application knows** stops the opening with "made with a newer version". Nothing is written over it.
- **Entries of class `map` are outside the content hash.** No computation reads them, so a drawing or a video never invalidates a run.
- **Integers:** places in 10^-8 degree, lengths in millimetres, times in milliseconds, zoom in thousandths, angles in thousandths of a degree.
- **Ids** of drawings and of kept items count up in their own entry and are never used again. An undo gives everything back but the counter, so an id that a video or a file names never means another drawing. The ids of tactical content follow M3 plan 3.3, whose counter an undo rolls back.
- "Save a copy without the tactical part" (M3) leaves out every entry of class content and history.

SECURITY: a project comes from another person's machine. The zip is read by the guarded reader (`main/storage/zip.ts`); every known entry goes through a strict schema with a byte limit; a path in the manifest is ASCII, relative and has no `..`; sizes and digests must agree.

## 3. Packs

- The manifest names the pack by id, name and content hash. Many projects may name one pack.
- Every place is on WGS 84, so a project opens on any pack that covers it.
- With another pack than the one named, or the same one with other heights, the application says so. Kept sight lines and views are worked out again; those whose answer differs from the saved one are listed. The new pack is recorded with the next change, not by looking.
- A line along roads keeps its points and follows the roads of the pack that is on the map; the message says so. On the first pack it runs as before.
- Drawings outside the pack stay in the project and are named in the list as outside the map.
- With the pack missing the project opens without a map and asks for one.
- An answer counts as changed when it reads otherwise: another word, a metre of height, one per cent of a view.

## 4. No work is lost

A project lives in the application's folder from its first change, named or not:

```
<userData>/projects/<uid>/
  objects/<sha256>        entries, each written once
  head.json               the present state: manifest with the digests of its entries
  head.previous.json      the state before it
  versions/<n>.json       the same shape, with a name or "automatic", and the time
```

- At most one second after a change the changed entries are written as objects and flushed to the disk; then `head.json` is replaced by a rename. A cut at any moment leaves the state before or after, never a mixture. A damaged head falls back to the one before it, and the application says so.
- Entries are saved whole. The command journal of M3 plan 3.8 is added in M3 for the tactical part if its size asks for it.
- **The file.** "Save" writes the `.miltiadis` file and asks for its place the first time; after that it is also written when the project is closed. It is written beside and renamed. If the file on disk is not the one that was read or written last, the application asks before it replaces it.
- **Undo and redo** cover every change to drawings, own types, kept items, names, order and the studio: at least 200 steps, while the project is open. One gesture is one step. The view and what is chosen are not steps.
- Deleting a project moves its folder, packed as a project file, to the recycle bin of the system.

## 5. Versions

- Automatic: every 30 minutes of work with changes, on closing, and before anything large, such as bringing in drawings or going back to a version. The last 50 are kept, and the last one of each of the past 60 days.
- Named by the planner: kept until deleted.
- Going back first keeps the present state as a version. A version can also be opened as a new project.
- Objects that nothing names any more are removed when a project is closed.

## 6. Tests

- Domain (`hot:formats`): same project, same bytes; read after write gives the same project; each entry refuses a broken field; an unknown entry survives; a later version is refused.
- Main (`format`, `security`): a cut after each step of a save leaves the old or the new state; a damaged head falls back; the rules on which versions stay; a hostile zip.
- Undo: a random series of changes followed by its undos restores the first state but for the counters of ids, and the redos restore the end.
- One journey, by mouse and by touch: draw, keep a sight line, end the process, start, find it, name a version, change, go back, save a file, open it with another pack.
