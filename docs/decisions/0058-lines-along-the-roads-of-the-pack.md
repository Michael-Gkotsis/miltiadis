---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: the owner's requests of 24 December 2026 (12:47 to 12:50 UTC) and their answer "Build it into M1" on the card with the mockup; shared decisions section 2 item 11 (no DR or PA id)
---
# Take the way of a line along roads from the basemap tiles of the open pack

## Context and Problem Statement
The owner wants a drawn distance to follow the streets and paths of the map exactly, for a whole line of many legs, as a choice for each line. A pack of format 1 has no road network: it has the drawn roads, cut at the edges of tiles and simplified at low zoom. Where does the way come from?

## Considered Options
- The basemap tiles at their highest zoom, read by our own small reader, with the roads joined where they meet.
- What MapLibre has on the screen (`querySourceFeatures`). It depends on the camera, so the same line would come out differently at another zoom.
- A road network in the pack. It changes the pack format, and every pack must be built again.
- A library for vector tiles. A new dependency for one layer of lines.

## Decision Outcome
The basemap tiles at their highest zoom. `features/measure/lib/roads` reads the layer `road` of the tiles round the line, joins ends that meet, keeps a bridge apart from what it crosses, and finds the most likely way by map matching: near the drawn points, and not much longer than between them. The module is loaded when it is first needed. It works on the interface thread, a part of the line at a time, and gives the thread back between the parts; a new or moved point asks only for the legs next to it and for those that no longer meet, and a newer question ends the one before.

The drawn points are kept. The shape (straight, curved, along roads) and the bends of legs are kept beside them, so a change of shape loses nothing. A length, a bearing or a leg belongs to the shape that is shown, and says so.

### Consequences
- Good, because it works with every pack that exists, needs no dependency, and gives the same way at every zoom.
- Good, because a leg with no road near it stays straight, and the line says how many legs do. A pack without roads does not offer the choice.
- Bad, because the line lies on the road of the map and not on the real one, which can be metres away. The application says this beside the choice, and never gives a length along roads as more than "along the map's roads".
- Bad, because points far apart leave the way open: in a test on real packs, points every 60 m met 96 to 99 % of the road driven, points every kilometre 90 % in open country and 30 % in Athens. More points settle it.
- Bad, because the work takes time from the interface: on the build machine in the densest part of Athens about 70 ms for a new point, and 0.1 to 0.2 s at a stretch for a leg of 5 km. A leg over about 9 km stays straight, and its readout says that it needs a point in between.
- Bad, because a road shown only in part (a crossing without a shared point in the source) does not connect.
- The routes of M5 are another thing: a cost over terrain cells. M4's snapping of graphics may use this module.

### Confirmation
Tests of `follow.ts` hold the joining at tile edges and at junctions, the same length in both directions, all at once or point by point, and a leg without a road. That of `road-follower.ts` holds that nothing is said to follow a road before one is found, nor after another pack is opened. The measure journey follows two roads of the fixture over their junction and compares the length with PROJ.
