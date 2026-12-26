# Neighbouring packs as one map: the ways and their cost

The design of M02-T29 for the owner's decision at Stop B. Nothing of it is built. What is chosen gets tasks of its own.

The question came from the owner on 24 December 2026: how to open all the packs of a large region together. Rules that hold for every way: detail follows the screen (shared decisions 2.17), and a calculation never depends on the screen.

## What was measured

Read from three packs of public data, about 90 by 90 km each, with heights every 30 m:

| | Value |
|---|---|
| Size of a pack | 61 to 112 MB, about half of it in the deepest two zooms |
| One zoom 8 tile that is full | about 0.3 MB of heights, about 0.3 MB of roads, water and names |
| Zoom 8 tiles over a region of 1,100 by 1,100 km | about 90 |

An overview of such a region down to zoom 8, about 230 m of ground for each pixel, is therefore about 60 MB. Zoom 9 would make it about 200 MB. These two are estimates from the measured tiles, not a built file.

Work is given in tasks of the size of those of M2. No time of the reference machine is in it.

## The ways

| | (a) Neighbours drawn, work in one | (b) Packs joined into a new one | (c) Calculation across packs | (d) Overview of a region |
|---|---|---|---|---|
| What the planner gets | All packs lie on the map; one is the working pack, and choosing another switches | One pack over the ground they need, up to 100 by 100 km | Sight lines, viewsheds, routes and runs cross the borders | A coarse map between and under the packs, each pack outlined |
| A whole region at once | Yes, blank between the packs | No: 100 km is the limit | Yes in one zone; no across zones without more work | Yes, without blanks |
| Work | about 5 tasks | about 4 tasks | about 25 tasks, in M2 and again in M3 to M9 and M13 | about 3 tasks |
| Memory | None for each pack beyond its directories, with one set of map sources (below) | As one pack | Same cap for the heights, more pages turned over | One more set of coarse tiles |
| Disk | None | The new pack: at most the sum of its parts | None | About 60 MB for a large region |
| Changed formats | None | None | Scenario, run log, batch record, analysis key: each names several packs | A pack kind without a frame limit and without calculation heights: manifest version 3 |
| Risk | Tiles that two packs share | A height is resampled once more when cells differ | A run that depends on which packs were there | Small |

### (a) How the map draws many packs

- **One set of sources.** Today each pack brings sources of its own, each with a cache of its own, so memory would grow with the packs. Instead a tile address names the layer alone, and our tile protocol asks the pack that covers the tile. The limits of T30 then hold for all packs together.
- **Open only what is near.** Packs in view and in the margin are open; distant ones are closed. `MAX_MOUNTS` rises from 2 to what one screen can show, with a cap; past the cap only outlines are drawn.
- **Overlaps.** The working pack is drawn first; elsewhere the pack with the finer heights, then the later build date. One pack is chosen for each tile that lies whole in a frame. A tile that a frame edge crosses is put together: pixels by pack for heights and pictures, features cut at the edge for roads and names. So nothing is drawn twice.
- **Zones.** The map is drawn in Web Mercator, so packs of several UTM zones lie side by side. The coordinate read-out follows the place under the pointer.
- **Calculations** stop at the edge of the working pack, and the result says so. Picking a place in another pack offers to switch.

### (b) How packs are joined

The area screen of "New pack from files" takes packs as its files. The builder reads the heights for calculation, not the display heights. Packs of one zone with cells of the same size and the same lines are copied without a change of any height; others are resampled into the zone of the new pack, and its stated error says so. Tiles are put together by the rule of (a). Ground that neither pack covers stays blank and is shown before building. Added heights are taken in. Estimated buildings and woods come along as estimates, in the calculation and as blocks in 3D; a measured surface of another pack comes before them, and no block is drawn where it has heights, because the ground in 3D already has its houses.

It answers the common case of (c): a place near a border.

### (c) Why it costs so much

"One pack, one frame, one working zone" is assumed in shared memory, scenarios, routes, runs and batches (M2 plan 1.6). Two zones have no common grid, so positions in millimetres would need a second conversion in the simulation core, where every run must replay to the same bytes. A platoon plan covers about 20 km, so (b) gives the same answer for nearly all of it.

### (d) What the overview is

Heights, borders of water, main roads and town names from the same public sources as the packs, made by `packs/make.sh`. It is chosen like a pack and never used for a calculation. Without it, (a) shows outlines on a blank ground.

## How a large area is split

Asked for by the owner on 25 December 2026, after the choice below. 100 km stays the limit of one pack, because the terrain memory, the height grid and the accuracy of one zone are built and tested for it.

1. **One pack when it fits.** An area with sides of up to 100 km is one pack in the zone of its centre, as today, even if it reaches over a zone border.
2. **By zone first.** A larger area is cut along the borders of the UTM zones, with the exceptions of Norway and Svalbard. Each part is worked out in its own zone.
3. **Then by the grid.** Within a zone the cuts run along whole multiples of 512 m of that zone's grid, in columns and rows of nearly equal size. The largest side is 99,840 m (195 times 512 m). Neighbours share an edge exactly and their cells lie on the same lines, so joining two of them later copies heights bit for bit when their cells are of one size.
4. **Smaller where the data is finer.** The height grid holds 1 m cells in a pack of about 50 km and 2 m cells in one of 100 km. Where the files are finer than a pack of 100 km can hold, the packs are made smaller instead of averaging the heights, down to the size that keeps the file's own cells. The planner sees the number of packs and may choose fewer, coarser ones.
5. **Empty parts are left out.** A part without heights is not built, and shows as blank before building.

### Where the area crosses a zone border

In Greece the border between zones 34 and 35 is the meridian of 24° east. A frame is a rectangle of its zone's grid, and the meridian runs at an angle to that grid, about 2° at this latitude. So the packs along the border reach over it by a few kilometres and overlap those of the other zone. Nothing is left blank, and the map draws the overlap once, by the rule of (a).

- The map looks whole, and the coordinate under the pointer is given in its own zone.
- The two sides have no common grid, so a calculation stops at the edge of the working pack.
- To work across the border, join the packs around the place into one of up to 100 km. It gets the zone of its centre. Heights from the other zone are resampled once, and the stated error says so.
- Areas across the meridian of 180° and beyond the ends of UTM (80° south, 84° north) are refused, as today.

### Building

The files are read once, then the packs are built one after another into a folder of their own, which the library shows. Each is a whole pack: it can be opened, copied or removed alone. Its manifest names the area and which part of how many it is (`area`), and a joined pack names the packs it was made of (`joinedFrom`): the owner chose on 25 December 2026 to record both, in manifest version 4. Whoever is given a pack can read those names. A build that is stopped keeps the finished packs and goes on later. Heights are taken from the files beyond the cut, and contours from a strip beyond it, so that both meet at the edge. The overview (d) is made from the same files.

Work: 4 tasks, more than a small addition, because of stopping, going on and the screen.

## Proposal

(a), (b) and (d) together, about 12 tasks, after M2 is approved and before M3 fixes that a scenario names one pack. (c) is not built. Order: (a), then (d), then (b); each is of use alone.

The first task of (a) measures memory with 1, 3 and 8 packs before anything else is built. If memory grows with the packs, the design comes back to the owner.

New requests between the window and the core, the manifest version and the raised mount limit each need the owner's yes when they are built.
