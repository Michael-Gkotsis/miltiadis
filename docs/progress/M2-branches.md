# M2: which branch comes in when

Since 25 December 2026 several sessions build parts of M2 at the same time, each on its own branch
(the owner's cards of that day). M2 closes when all of them are in and everything works together, in 2D
and in 3D. This page is the one table of the order, the task numbers and the shared limits.

## Order

Each part comes as one pull request into `milestone/m2`, in this order. A part that is ready early waits
or changes places here first, never by itself.

| Order | Part | Tasks | Decision records | Branch |
| --- | --- | --- | --- | --- |
| 1 | Seven small improvements | T61 | none | `milestone/m2` |
| 2 | Plan rows of the pieces that complete the map tool (documents only) | T62 to T64, T128, T129, T140 to T145, T150, T155 | none | its own |
| 3 | 3D map. *In, 25 December.* It paints half as much while zooming, and is sharp at low angles (PR 30); short stalls at whole zoom steps are next | T39 to T59 | 0073 | `claude/project-thread-j8wb3i` |
| 4 | The standard set of lines, shapes and drawings. *In, 25 December*, and the areas of sharply bent corridors mended (PR 33) | T80 to T99 | 0074 | `claude/project-thread-rmufta` |
| 5 | *In, 25 December.* Map projects: saving with versions, undo, saved views, drawings in and out as GeoJSON, KML and GPX | T120 to T139 | 0075 to 0080, shared with the studio | `claude/project-thread-er5h82` |
| 6 | "Seen from…" on a drawn line, several observers together, what is seen while moving along a line | T62 to T64 | 0081 | `milestone/m2` |
| 7 | *In, 25 December* (PR 39). The studio, first pull request: pictures and videos of what is drawn, flat and in 3D, with its screen, which was ready sooner than planned; part 15 fits itself round it | T100 to T106, T107 in part | 0075 to 0080 | `claude/project-thread-znsetu` |
| 8 | *In, 25 December* (PR 35). Printing to scale | T140 to T149 | 0082, 0083 | `claude/project-thread-qrtzxl` |
| 9 | *In, 25 December.* Night map and day theme: the switch between the looks and every reader of the colours. Their colours come in early, in a pull request of their own, since nothing on the screen changes with them | T150 to T154 | 0084 | `claude/project-thread-wb0rtg` |
| 10 | The studio, second pull request: kept sight lines and map layers in a video, from 2D to 3D as a step. *In, 25 December.* The profile beside the map came with a small third one. *Last one, in on 26 December (PR 59):* slopes and the buildings of the 3D map with steps of their own, and kept sight lines and viewsheds that change their target or strength; left for the close: an MP4 on Windows, the laptop, Greek texts | T105 to T119 | 0075 to 0080 | `claude/project-thread-znsetu` |
| 11 | *In, 26 December* (PR 66; the guide, PR 67). Greek for the map part | T155 to T159 | [0085](../decisions/0085-greek-is-whole-or-does-not-build.md) | `claude/project-thread-wb0rtg` |
| 12 | The guide in the application: first pull request *in, 25 December*; the second, on the side panel, studio and printing, *in, 25 December*; the last pages, on parts 16 to 19, *in, 26 December* (PR 62). Open: Greek (T155) | T160 to T169 | 0086 | `claude/project-thread-91aq0p` |
| 13 | *In, 25 December* (PR 37 is its second half). The upgraded shortcuts; the keys of parts 7, 8 and 10 come with them | T170 to T179 | 0087 | `claude/project-thread-v32g9i` |
| 14 | *In, 25 December* (PR 34: exact packs, photos; PR 40: kept originals, the new window, drone surveys, roofs and trees in 3D; PR 68, *26 December*: land cover maps from the window, a second sample pack); open is the owner's own try of T188. One pack takes 2,000 files instead of 10,000, by the coordinator's choice (T184). Packs without loss, or smaller, and drone output as map files (M2 plan, section 1.9). JPEG 2000 and point clouds are part 16, the splitting of large areas part 17 | T180 to T189 | 0088, 0089 | its own |
| 15 | *In, 25 December* (PR 36). The left side: icon strip, side panel, groups ([left-panel.md](../plans/left-panel.md)). It starts when parts 4 and 5 are in, and comes in before parts 10, 11 and the second half of 12, which name where things stand | T190 to T199 | 0090 | `claude/project-thread-tnputv` |
| 16 | More source files: JPEG 2000, laser point clouds, heights from points and lines ([M18](../plans/M18-more-source-files.md)) | M18-T01 to T09 | 0095, 0096 | `claude/project-thread-husu8z`; *in, 26 December; drone data and packs from 2,000 files (PR 58) too* |
| 17 | Neighbouring packs as one map, joining, splitting ([M16](../plans/M16-neighbouring-packs.md)). *In, 26 December.* A print over more than twelve packs came in with PR 61, 26 December. Open: figures of the reference machine, the guide's page in Greek | M16-T01 to T16 | 0091 to 0093 | `claude/project-thread-pqetv0` |
| 18 | Map sheets ([M15](../plans/M15-map-sheet-import.md)). *In, 26 December.* Open: whether T03 and T09 fall away (the owner), sheets embedded in a project, sheets that a joined pack takes along. Tile folders, PMTiles, cut sheets and the benchmark came in with PR 60, 26 December | M15-T01 to T12 | 0097 to 0099 | `claude/project-thread-pp6jxz` |
| 19 | Buildings and woods as simple estimated blocks ([M17](../plans/M17-buildings-in-towns.md)): the owner chose them on 25 December 2026, 21:38 UTC, after the [measurement](M17-measurement.md), which is *in*; tested with completely free data only; its design was approved at 22:07 UTC. *In, 26 December*, and the packs are built again. Also *in, 26 December* (PR 64): smooth woods and upright measured buildings in 3D ([ADR-0100](../decisions/0100-woods-and-measured-buildings-made-by-the-tile-worker.md)). It owns version 4 of the pack manifest, which holds the new fields of parts 16 and 17 as well | the tasks of M17 | 0094 | `claude/project-thread-emsz4d` |
| 19a | *In, 26 December* (PR 70). Names of the map over what is drawn (the owner's card, 26 December 2026, 15:44 UTC: "Names on top of lines"). To run at the final check, so far read in the code only: a picture of raised ground from above with measured buildings; the number of ground textures in 3D | T200 | none | `claude/project-thread-03cie1` |
| 19b | *In, 26 December* (PR 71). The bar at the top: six words that open cards, in place of the icon strip and the tool rail of part 15 ([top-bar.md](../plans/top-bar.md); the owner's cards, 26 December 2026, 12:57 UTC: "Words that open cards", "Inside M2, before its review"). The two hours of use, the touch run and the final review come after it | T201 to T209 | [0101](../decisions/0101-every-function-under-a-word-in-a-bar-at-the-top.md) | `claude/project-thread-gut5ym` |
| 20 | One performance pass over the whole application (shared decisions 2.23) | Close | none | `milestone/m2` |
| 21 | Close: the plans M3 to M14 adjusted to what M2 became, the accuracy of every figure once more with all parts in (T65), full check with touch, one independent review of everything, the owner's approval | Close | none | `milestone/m2` |

A test version for the owner follows every part that comes in, with a name and a short list of what is new
(the owner, 25 December 2026, 16:30 UTC). Parts that come in close together share one.

## Before a pull request

- `milestone/m2` is merged into the branch, and the branch solves the conflicts.
- `node ci/check.mjs --group static`, `unit` and `gates` are green on its last commit, and so are all
  journeys by mouse, run with nothing beside them.
- What the part adds works in 2D and in 3D once part 3 is in, by mouse, touch and keyboard.
- Its rows are in the M2 plan and the tasks file (`tools/delivery/gen_tasks.py --merge`).

- A reviewer who wrote none of it has read it: behaviour, structure, readability and comments, against
  `docs/standards/` and the rules in [M2-structure.md](M2-structure.md), and for code that another branch
  already has.

**By touch** (the owner, 25 December 2026, 14:42 UTC): the touch run holds up neither a pull request nor a
test version. All journeys run by mouse; a part that changes something for touch runs its own journey by
touch too. All of them run by touch once, in the close of M2. No test is taken away. `ci/installers.sh --name` follows this;
a build without a name has both runs.

**Speed:** a part may not make the application slower without a reason that is written down.

The session that owns `milestone/m2` merges the pull request and says so to the others.

## Shared limits

| Limit | Rule |
| --- | --- |
| Figures | Every figure that a part shows, draws, saves or prints is held against a reference that shares no code with it, and the part adds its row to [M2-accuracy.md](M2-accuracy.md) (T65; the owner, 25 December 2026, 14:21 UTC) |
| Tests and journeys | M2 has 307 new tests and 13 journeys (`docs/plans/test-strategy.md`; the owner's cards, 25 December 2026). At most: studio 30, drawings 20, saving 25 and 14, printing 12, night colours and Greek 6, T62 to T64 5, exact packs 12, left panel 8, the bar at the top 4, map sheets 22 (1 journey), neighbouring packs 16 (2), more source files 16 (1), buildings and woods 8. These are ceilings, not targets. The 3D map, the drawings, their meanings, saving, the studio and printing have one each. A part that needs another one says so before it writes it |
| Time of a journey | 30 s, or what `tests/budget.json` allows by name (last: 60 s for `region.journey`, neighbouring packs, owner, 26 Dec 2026). `measure.journey` and `terrain.journey` are near their 60 s: new steps go elsewhere |
| Marking of an output | One function, `outputMarking` of T140. Part 5 needs it for T128, so T140, which waits for nothing, comes in before part 5 as a pull request of its own |
| Keys | `docs/design/keys.md` and `shared/lib/keys/shortcuts.ts` belong to part 13. A new key is agreed with it first, then a row of that table |
| Project file | One schema, owned by part 5 (saving). Another part that has something to save gives it the fields |
| Settings | New keys only; an existing key keeps its shape |
| Channels to the main process | Only those that the owner approved on a card, named in the pull request |
| Dependencies | None without the owner's card and the supply-chain check |
| English texts | Each part keeps its words in a file of its own, so that part 11 can translate them whole |
| Entries of section 2 of the shared decisions | 18 weather (on `main`), 19 radio check, 20 the map part and the tactical part, 21 the map part completed, 22 3D |
