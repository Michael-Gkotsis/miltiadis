# M2: how the parts meet

The structure that the parallel parts of M2 keep to, agreed before they are merged. It comes from an
independent review of the code of 25 December 2026, asked for by the owner ("good architecture and
separation of concerns ... so that it is able to be scalable"). The order of the parts and their numbers
are in [M2-branches.md](M2-branches.md); the coding rules are in `docs/standards/`.

## Who owns what

| # | Decision | Reason | Part |
| --- | --- | --- | --- |
| 1 | **The document.** `entities/map-project` holds the open project: drawings, own types, kept sight lines, profiles and views, named views, the entries of the studio and of printing, and the counters of ids. Schemas and canonical writing are in `@miltiadis/domain` | One owner; every feature may read an entity | Saving makes it; the split of `features/measure` prepares it |
| 2 | **One way to change it.** A change is a command: plain data and a pure recipe, one step for one gesture (STD-PAT-02). Selection, a drawing under way, the camera and folded cards are never commands. `Ctrl`+`Z` goes to the tool while something is being drawn, else to the project | Undo and autosave need one door | Saving; later parts add commands |
| 3 | **Sessions are made once.** `app/` makes the measure session, the terrain tools and the project for a map and hands them down, and each can be destroyed. `xxxOf(map)` stays only until then | STD-PAT-15; opening another project resets them | Saving |
| 4 | **`features/measure` is split.** `model/drawings.ts`: the list, the counter and pure changes, each through one `apply(change)`. `model/pick.ts`: what lies under the pointer. The session keeps what a person is doing. `model/follow-drawings.ts` puts the drawings on the map | The first can then move into the entity as it is | The drawings, in their pull request: their branch changes the same file already |
| 5 | **One look of a drawing.** `lookOf(drawing, palette)` gives stroke, width, dash, fill and label as plain data. The map, pictures, print, GeoJSON and KML all take it; 3D lays the same layers over the ground | What is drawn and what is written cannot drift apart | The drawings write it; saving moves it beside the document |
| 6 | **Colours.** The file keeps the planner's choice, never a resolved value. The colours of the map are a parameter that comes from the adapter's look | A constant cannot be switched while the application runs | 3D and the drawings add no new use of `COLORS.dark`; the night map converts the rest |
| 7 | **The camera.** The map adapter alone owns the pose and the relief. One type, `CameraPose` with the relief factor or `null`, is what named views, the studio and print frames keep | Three parts would otherwise make three | 3D adds the reader; saving the schema |
| 8 | **One tool at a time.** A small switch in `widgets/map-canvas/model`: each set of tools registers how it is left, and taking one up leaves the others | Wiring each pair does not scale to a third set | The first part that adds a third set |
| 9 | **One render off the screen.** A method of the one map adapter gives a picture of a pose at a size. Pictures, print and video frames call it. No second adapter: the `pmtiles` protocol is global, and destroying a second map would break the first. All that stays on the map is painted by map layers, never by elements of the page | One result everywhere | The studio's first pull request; printing uses it |
| 10 | **Files out.** Through `export:saveFile` with new kinds; one variant in pieces for what is larger than 16 MiB. No path crosses to the renderer | One pattern | Saving, the studio |
| 11 | **The rest.** The time line belongs to the studio feature and the page layout to the print feature; each hands its fields to the project's schema and changes them by commands. Which layers are visible stays a setting | One schema | The studio, printing |
| 12 | **What is kept.** The project holds what was asked (places, heights, range, names); the answers stay in `features/terrain-tools` and are worked out again on opening | What can be worked out is not saved | Saving |

## Five rules for every part

1. No state of the document outside the project, and no change to it except by a command: no private
   undo, counter of ids or "last removed". Until saving is in, that is `model/drawings.ts`.
2. Nothing new reaches MapLibre, the bridge or a second map except through the doors that exist. No new
   channel without the owner's card.
3. What stays on the map is painted from the model by map layers, works in 2D and 3D, and does not need a
   toolbar to be on the page.
4. No module takes a second job. A store over about 250 lines, or a slice with a part that uses nothing of
   the rest, is split in the same pull request. No new constant from `COLORS.dark`.
5. Headers, READMEs and comments are true after the merge (STD-CMT-11), also in files that the part made
   untrue without changing them. They say why, not what.

Before it comes in, each part is read against these rules and `docs/standards/` by a reviewer who wrote
none of it. Before M2 closes, all parts are read once more together.

## Found in the code of M2, and who mends it

| Finding | Before |
| --- | --- |
| `features/measure/model/measure-session.ts` is one closure of some 460 lines that holds the document and what a person is doing | The drawings: decision 4 |
| `features/terrain-tools/ui/terrain-toolbar.tsx` and `features/measure/ui/use-overlays.ts` paint what is kept from React effects, so it needs the toolbar on the page. Mended; the toolbar itself went with the bar at the top (ADR-0101) | The studio: decision 4 for the drawings, the same for what is kept |
| `features/terrain-tools/model/kept.ts` hides a view to save memory with the field that a person sets, so it would be saved as hidden | Saving: a flag of its own that is not saved |
| "Not saved" and "the same in every theme" in headers and READMEs become untrue | Saving; the night map |
| `features/terrain-tools` held the kind of ground with the search for places, and the height origin, which use nothing of its store. *Mended 25 December: `entities/ground` and `entities/height-origin`, since cards and status bar both read them* | The close |
| `features/terrain-tools/model/terrain-tools.ts` is a second closure of some 460 lines, and `Kept` mixes what was asked with the answer | Saving: decision 12 |
| `MeasureKind` is defined in the tool, and the data takes it from there | The drawings: decision 4 |
| The radius of the earth and the size of the world in pixels are written twice in the map adapter | 3D |
| `...{ a, b }` to keep lines short hides the shape of an object. *Mended 25 December in some 250 places* | None is added |
| Few headers name their pattern (STD-PAT-00) | Each part, for the files it changes |

## Settled by saving

An id is never used again, also after an undo. An undo restores everything but the counters of ids, because
a video of the studio or an exported file may name one (`map-projects.md` sections 2 and 6).
