# Move, layers, positions

## Move the map {#move}

| To do this | Mouse | Keys |
|---|---|---|
| Move | {{press:drag}}. While a tool is chosen: {{press:spaceHeld}}, or {{press:wheelHeld}} | {{press:arrows}} |
| Zoom | {{press:wheel}} | {{press:plusMinus}} |
| Turn | {{press:rightDrag}} sideways | {{press:shiftSideways}} |
| Tilt | {{press:rightDrag}} up or down | {{press:shiftUpDown}}, or {{key:tilt}} for the next step |
| See the whole map | {{map-canvas:controls.wholeMap}} | {{key:wholeMap}} |
| Put north up | {{map-canvas:controls.resetNorth}} | {{key:northUp}} |

The arrows and the plus and minus keys work once you have pressed on the map. By touch, drag the compass sideways to turn the map with one finger.

## Choose what the map shows {#layers}

Under {{top-bar:words.view}} at the top, each layer has a button that shows or hides it. {{top-bar:view.allLayers}} opens {{side-panel:layers}} at the left, with every switch and how strong a layer is. Your choice is remembered.

- {{toggle-layers:hillshade.label}} gives the ground its shape, with light from the north-west.
- {{toggle-layers:contours.label}} are the lines of equal height. Every fifth one is heavier and says its height. They lie 1 m apart in a pack whose heights are all finer than 1 m, as those of a drone survey, and 5, 10 or 20 m apart in others. A pack joined from others can show the lines of each of them.
- {{toggle-layers:mgrsGrid.label}} draws the grid of the coordinate system that you chose; for TM87 it is called {{toggle-layers:greekGrid.label}}. Its lines stand 100 m to 100 km apart, by zoom.
- {{toggle-layers:imagery.label}} is there only when the pack has a picture of the ground. It lies over land cover, shading and buildings, and the contours go off with it; switch them on again to see both. {{toggle-layers:imagery.strength}} makes it fainter.
- {{toggle-layers:objects.label}} is there when the pack knows them, and changes only the map in 3D. See [buildings and trees](#relief/objects).
- {{terrain-tools:slope.label}} colours the steep ground. See [slopes](#terrain/slopes).

> A switch that changes nothing means that the pack does not hold that thing. A pack made from heights alone has hills and contours, and no roads or names.

## Read and copy a position {#read}

The status bar reads the position under the pointer. With the pointer off the map it reads the middle of the map.

1. Right click a place, or hold a finger on it.
2. Choose {{map-canvas:menu.copy}} or {{map-canvas:menu.copyDegrees}}. In [another coordinate system](#move/system) the first one names that system.

Paste it wherever you need it.

## Go to a place or a position {#go}

1. Press the position at the bottom left.
2. Type a part of a place's name, a grid reference, or latitude and longitude.
3. Press {{status-bar:goTo.go}}, or {{key:finish}}.

Names are those in the pack. Accents and capitals do not matter. If nothing is found, type fewer letters: the pack may spell the name in another way.

## Choose the coordinate system {#system}

Press the name of the system in the status bar, beside the position.

| System | When to use it |
|---|---|
| {{status-bar:systems.wgs84.name}} | The usual choice. It is what GPS units and phones give |
| {{status-bar:systems.ed50.name}} | For older military sheets printed in ED50. The same digits lie about 190 m away from WGS 84 in Greece |
| {{status-bar:systems.tm87.name}} | For Greek survey and engineering maps. Greece only |

The grid on the map, the positions you read and the ones you type all follow the choice. Latitude and longitude are always WGS 84.

> Say the system whenever you pass on a position. A reference read in the wrong system looks right and is 190 m off.

## Choose north {#north}

Bearings can count from grid, true or magnetic north. Press {{status-bar:bearings.button}} in the status bar and choose.

- {{status-bar:bearings.grid}} agrees with the lines of the grid on the map.
- {{status-bar:bearings.magnetic}} agrees with a compass. The application works out the difference for the place and today's date.
- {{status-bar:bearings.true}} points to the pole.

## Count heights from another place {#origin}

Heights read from sea level. To read how far above or below a spot everything lies:

1. Right click the spot, or hold a finger on it.
2. Choose {{terrain-tools:menu.origin}}.

The status bar now says the height from that spot, with the elevation beside it. Press the height to name the spot, to type a height that reads as 0, or to go back to {{height-origin:sea}}. This changes only how heights read, never a result. It lasts until you close the application.

## Keep a view of the map {#views}

A view is a place, a scale and a tilt with a name, so that one press brings you back.

1. Move the map until it shows what you want.
2. Open {{top-bar:words.view}} at the top, and press {{top-bar:view.keep}}
3. Type a name, and press {{named-views:save}}.

Press a view in the list to go there. The menu at the end of its row renames it, puts the present view in its place, moves it in the list or deletes it. Views are saved with the project.
