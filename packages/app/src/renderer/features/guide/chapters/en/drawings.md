# Lines, areas and markers

The measuring tools say how far and how large. The tools on the {{tool:draw}} card are for showing something: a line with an arrow, a shaded area, a marker, a note.

## Draw something {#new}

1. Press {{key:draw}}, or {{top-bar:words.draw}} at the top.
2. In the card, press the kind of drawing. The card closes, and the map is free.
3. Draw on the map as the table says.
4. Finish with {{key:finish}}, where you put point after point.

{{start:draw}}

| Kind | How to draw it |
|---|---|
| {{drawing:tools.line}}, {{drawing:tools.arrow}}, {{drawing:tools.corridor}}, {{drawing:tools.wideArrow}} | Press point by point, or drag once |
| {{drawing:tools.freehand}} | Drag as with a pen. Its key is {{key:freehand}} |
| {{drawing:tools.closed}} | Press its corners |
| {{drawing:tools.freeArea}} | Drag round it. It closes by itself |
| {{drawing:tools.rectangle}} | Drag from corner to corner |
| {{drawing:tools.circle}} | Drag from its centre |
| {{drawing:tools.ellipse}} | Drag from its middle to one end |
| {{drawing:tools.sector}} | Drag from its corner, the way it looks |
| {{drawing:tools.marker}} | Press a place. Its key is {{key:marker}} |
| {{drawing:tools.note}} | Press a place, then where the words go |
| {{drawing:tools.text}} | Press a place and type. [More](#draw/text) |

A corridor and a wide arrow have a width in metres, so they keep their true size on the ground when you zoom. If one says {{measure:figures.noArea}}, make it narrower or its bend wider.

## Change how it looks {#look}

1. Press {{key:select}}, then the drawing.
2. In {{side-panel:drawings}}, its card opens under the list. Set what you want.

| Set | What it changes |
|---|---|
| The colour | One of nine, or none, which is the plain colour of the map's drawings |
| {{drawing:look.line}} | Solid, dashed, dotted, double, with ticks or with arrows along it |
| {{drawing:look.start}}, {{drawing:look.end}} | What stands at the ends: an arrow, a dot, a bar or nothing |
| {{drawing:look.fill}} | Even, stripes, crossed stripes or dots, and how strong. You can see the map through them |
| {{drawing:marker.label}} | Its sign, such as a flag or a number, and its size |
| {{drawing:look.width}} | How thick the line is on the screen |
| {{drawing:label.place}} | The label at the end, in the middle, or along the line |
| {{drawing:label.figures}} | Length or surface beside the name |

To give several drawings the same look, choose the good one and press {{drawing:change.copyLook}}. Then choose another and press {{drawing:change.useLook}}.

## Set its exact size {#size}

Choose a rectangle, a circle, an ellipse, a sector, a corridor or a wide arrow. Under {{drawing:size.label}}, type its size in metres and its directions. A corridor has a width, a wide arrow also a head, and a sector two directions with a near and a far range. Directions count from true north here.

## Make your own types {#types}

A type is a look with a name and a meaning. Make one for each thing that you draw often, and it looks the same every time.

1. Press {{key:draw}}, then {{drawing:types.new}}. Or choose a drawing that looks right, and press {{drawing:types.from}}.
2. Give it a name, and write what it means.
3. Set {{drawing:types.tool}}, its colour and its look.
4. Press {{drawing:types.keep}}.

From then on it stands on the {{tool:draw}} card, under {{drawing:types.title}}. If you change the type, all its drawings change too, except those that are locked. Types belong to the project.

{{drawing:meaning.open}} shows the meaning of the chosen drawing. Press {{drawing:meaning.signs}} there for the signs of the map itself, such as contours and tracks. Official meanings of signs are not in the application yet.

## Put them into groups {#groups}

A group holds drawings and kept sight lines, profiles and viewsheds that belong together, so that you can show, hide or lock them as one.

1. In {{side-panel:drawings}}, press {{side-panel:list.choose}} and tick what belongs together. Or take {{tool:select}}, hold Ctrl and press the drawings on the map.
2. Press {{side-panel:chosen.makeGroup}}, or {{key:group}}.
3. Type a name.

| To do this | How |
|---|---|
| Put another one in, or take one out | Drag its row, or choose {{side-panel:menu.move}} in its menu |
| Hide or show the group | The eye beside its name |
| Protect all of it from a slip | {{side-panel:menu.lock}} in its menu |
| See nothing else | {{side-panel:menu.onlyGroup}} in its menu |
| Draw into it | {{side-panel:menu.next}} in its menu. What you draw next goes into it |
| Fold it | Press its name |
| Give it up and keep the drawings | {{side-panel:menu.apart}} in its menu |

What is in no group stands at the end of the list. Groups are saved with [the project](#projects).

## Work on several at once {#several}

1. Press the first drawing with {{key:select}}.
2. Hold Ctrl and press the others. By touch, press {{side-panel:list.choose}} in {{side-panel:drawings}} and tap one after the other.
3. Change them together: colour, look, place. A drag of one moves them all.

The card has buttons to make a group, to hide, to lock and to remove. For the rest press {{side-panel:chosen.look}}, then {{drawing:change.more}}. With one drawing chosen, {{drawing:change.more}} is there at once.

| To do this | How |
|---|---|
| Make copies | {{key:duplicate}}, or {{drawing:change.duplicate}} |
| Keep them together | [Make a group](#drawings/groups) of them |
| Protect them from a slip | {{drawing:change.lock}} |
| Put one over the others | {{drawing:change.front}} |
| Turn or resize them | {{drawing:change.turn}}, {{drawing:change.size}} |
| Make one line of two | {{drawing:change.connect}} |
| Make an area of a line, or the other way round | {{drawing:change.toArea}}, {{drawing:change.toLine}} |
| Turn an arrow or a way round | {{drawing:change.reverse}} |
| Make a drawn line lighter to work with | {{drawing:change.simplify}} |
| Cut a line in two | Right click a point between its ends: {{drawing:change.split}}. Not for a line with side legs |
| Put markers along a line | {{drawing:change.along}} |

What does not fit the chosen drawing is not shown. To move a drawing far, choose it, right click the place, and use {{drawing:change.moveHere}}.

## What the ground under it is like {#ground}

Choose a line or an area. Its card has a part {{terrain-tools:tells.title}}: lowest and highest height, how steep it is, and what kind of ground it covers; for a line also its climb, for an area its average height. From there you also start what can be seen from it and, for a line, a profile.

## Send drawings to another program {#send}

1. In the bar at the top, open {{top-bar:words.export}}.
2. Choose the format under {{top-bar:export.drawings}}, then where to save the file.

| Format | For |
|---|---|
| {{exchange:export.kml}} | Google Earth and other map viewers |
| {{exchange:export.geojson}} | QGIS and web maps |
| {{exchange:export.gpx}} | Hand-held GPS devices. An area becomes a closed track |

Drawings that you hid with the eye, or whose group is hidden, are left out. Those that are only switched off in {{side-panel:layers}}, or left out by {{side-panel:menu.only}}, are still in the file. Sight lines and viewsheds are never in it: they go into [a picture](#studio/picture) or [a print](#print).

> The file says where you work, and carries your names and notes, the meanings of your types and the [marking](#projects/name) of the project. Think about who gets it.

## Bring drawings in {#bring}

1. Open {{top-bar:words.project}} at the top, and press {{exchange:bringIn}}
2. Choose a KML, KMZ, GeoJSON or GPX file.
3. Look through the list. It says what lies outside the map, and what cannot be drawn.
4. Press the button that brings them in.

They join the open project in one step, so {{key:undo}} takes all of them back. A drawing that was sent out from here comes back as it was, but without its type.

| The window says | What to do |
|---|---|
| {{exchange:refused.system}} | Export it again from the other program with those settings |
| {{exchange:refused.tooLarge}} | Split the file |
| {{exchange:refused.encoding}} | Save it again as UTF-8 |
| {{exchange:refused.empty}} | Look in the other program whether the right layer was exported |

::: Technical details
- A file may have up to 32 MB, 5,000 things and 500,000 points.
- A line or an area with more than 2,000 points loses the least important ones.
- A colour becomes the nearest one that the application has.
- A hole in an area is filled.
- Links inside a KML file are not followed, and pictures and 3D models in it are left out.
:::
