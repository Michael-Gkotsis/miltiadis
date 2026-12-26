# M18 demo: more kinds of source files

For the owner. About 15 minutes, with the installed application and the network off. Every step starts
with **New pack from files** in the menu of packs.

Ask the agent for `M18-demo-files.zip` and unzip it. All of it is public or made up.

| File | What it is |
|---|---|
| `village.dxf` | A made-up village as a CAD drawing, in WGS 84 / UTM zone 34N (EPSG:32634) |
| `contours.gpkg` | Contour lines of a made-up hill |
| `town.laz` | Laser points of a town that their maker sorted (USGS, public domain) |
| `town-unsorted.laz` | The same points without what their maker said of them |

## 1. A drawing

1. Drop `village.dxf` on the window. It asks for the coordinate system: choose EPSG:32634.
2. Its layers appear. Roads, buildings and contours are recognised by their names, frames are not used.
3. Change a layer, look at the list, and change it back.
4. Build the pack and open it. The buildings lie beside the roads, and the contours follow the hill.

## 2. Contour lines

1. Drop `contours.gpkg`. The list says that heights come from lines, and how far off the ground is between them.

## 3. Laser points

1. Drop `town.laz`. One file gives the heights of the ground, and the trees and buildings.
2. Build the pack, open it, and draw a sight line across a street. A house stops it.
3. Drop `town-unsorted.laz` into a new pack. The list says that its ground is an estimate.

## 4. A satellite picture

1. Drop a Sentinel-2 picture (`.jp2`) with any height file of the same area. It becomes the picture of the ground.

## What to know

- An estimated ground can be metres off in single places: ramps, bridges and very large roofs.
- A `.dwg` drawing, ECW and MrSID cannot be read. The guide says what to do instead.
