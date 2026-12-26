---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's words and card with a picture, 25 December 2026, 11:13 UTC; M2 plan, T38
---
# Say the kind of ground from the map first and from a satellite's land cover where the map is silent

## Context and Problem Statement
The owner wants to see what the pointer passes over: wood, fields, a town and its name, a building, hills. It has to be right where the data says it, and must not pretend where it does not. OpenStreetMap leaves much ground without a kind: 57 % in one test area of open country, 37 % in mountains, 23 % round a city.

## Considered Options
- (a) Only what the map holds.
- (b) The map, and ESA WorldCover 2021 (cells of 10 m, CC BY 4.0) where the map says nothing.
- (c) WorldCover alone.

## Decision Outcome
Option (b), by the owner's card. People drew the map, and it knows a lake from a river; the satellite fills the gaps. In the area of open country WorldCover agreed with 95 % of the mapped woods and 82 % of the mapped fields, and about half of the ground without a kind was tree cover.

- **Order:** a building, then water, then the land cover that the map draws on top, then WorldCover, then "not known".
- **Where it is kept:** in the `landcover` layer of the analysis grid, which the format has had from the start, in the cells of the heights. A cell takes the commonest code in it. No format changes. A pack without the layer says what its map knows.
- **Shape of the land:** the difference between the highest and the lowest of some 200 heights within 1 km: under 50 m flat, under 300 m hilly, else mountains. Nothing where fewer than half of the heights are known, and nothing at sea.
- **Place:** the nearest city, town, village or hamlet within about 7 km, with distance and direction from it. On built-up ground near its point (5 km for a city, 2 km for a town, 1 km for a village, 500 m for a hamlet) only its name. The data has no borders of places.
- **Buildings:** it says that there is one. Its height is not known until the buildings step (M17).

### Consequences
- Good, because nearly all ground gets a kind, and the words say when it has none.
- Bad, because the satellite can be wrong at edges and shows 2021. Nothing that is calculated reads it before M5, which decides for itself.
- The notice of WorldCover stands in the pack's credits and licence files. "New pack from files" adds no such layer by itself: it takes the planner's files alone.
- A planner's own land cover file goes into the same layer (T186). Four published maps are known by name: ESA WorldCover, the yearly map of Impact Observatory and Esri, CORINE and CLCplus Backbone. Their numbers become one set of codes (`from-files/land-cover.ts`), of which the application has the words. A file of another kind is not guessed at.

### Confirmation
`terrain-tools/model/ground.test.ts` (order, clearing in a wood, shape, nearest place), `terrain-service.test.ts` (the codes of a tile), and the terrain journey (the text in the status bar).
