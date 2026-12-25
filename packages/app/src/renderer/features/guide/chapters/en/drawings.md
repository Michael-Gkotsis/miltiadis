# Lines, areas and markers

The measuring tools say how far and how large. The tools on the {{tool:draw}} card are for showing something: a line with an arrow, a shaded area, a marker, a note.

## Draw something {#new}

1. Press {{key:draw}}, or {{tool:draw}} at the left of the map.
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

A corridor and a wide arrow have a width in metres, so they keep their true size on the ground when you zoom.

## Change how it looks {#look}

1. Press {{key:select}}, then the drawing.
2. In the list of {{layers-panel:title}}, its card opens. Set what you want.

| Set | What it changes |
|---|---|
| {{drawing:look.line}} | Solid, dashed, dotted, double, with ticks or with arrows along it |
| {{drawing:look.start}}, {{drawing:look.end}} | What stands at the ends: an arrow, a dot, a bar or nothing |
| {{drawing:look.fill}} | Even, stripes, crossed stripes or dots. You can see the map through them |
| {{drawing:look.width}} | How thick the line is on the screen |
| {{drawing:label.place}} | The label at the end, in the middle, or along the line |
| {{drawing:label.figures}} | Length or surface beside the name |

To give several drawings the same look, choose the good one and press {{drawing:change.copyLook}}. Then choose another and press {{drawing:change.useLook}}.

## Set its exact size {#size}

Choose a rectangle, a circle, an ellipse, a sector, a corridor or a wide arrow. Under {{drawing:size.label}}, type its length, width, radius or direction. Directions count from true north here.

## Make your own types {#types}

A type is a look with a name and a meaning. Make one for each thing that you draw often, and it looks the same every time.

1. Press {{key:draw}}, then {{drawing:types.new}}. Or choose a drawing that looks right, and press {{drawing:types.from}}.
2. Give it a name, and write what it means.
3. Press {{drawing:types.keep}}.

From then on it stands on the {{tool:draw}} card, under {{drawing:types.title}}. If you change the type, all its drawings change too, except those that are locked. Types belong to the project.

{{drawing:meaning.open}} shows the meaning of the chosen drawing. Under it stand the signs of the map itself, such as contours and tracks. Official meanings of signs are not in the application yet.

## Work on several at once {#several}

1. Press the first drawing with {{key:select}}.
2. Hold Ctrl and press the others. By touch, press {{drawing:several.choose}} and tap one after the other.
3. Change them together: colour, look, place. A drag of one moves them all.

| To do this | How |
|---|---|
| Make copies | {{key:duplicate}}, or {{drawing:change.duplicate}} |
| Keep them together | Type the same {{drawing:change.group}} for each |
| Protect them from a slip | {{drawing:change.lock}} |
| Put one over the others | {{drawing:change.front}} |
| Turn or resize them | {{drawing:change.turn}}, {{drawing:change.size}} |
| Make one line of two | {{drawing:change.connect}} |
| Make an area of a line, or the other way round | {{drawing:change.toArea}}, {{drawing:change.toLine}} |
| Put markers along a line | {{drawing:change.along}} |

What does not fit the chosen drawing is not shown. To move a drawing far, choose it, right click the place, and use {{drawing:change.moveHere}}.

## What the ground under it is like {#ground}

Choose a line or an area. Its card has a part {{terrain-tools:tells.title}}: lowest, highest and average height, climb, how steep it is, and what kind of ground it covers. From there you also start a profile, or what can be seen from it.

## Send drawings to another program {#send}

1. In the bar at the top, press {{exchange:export.button}}.
2. Choose the format, then where to save the file.

| Format | For |
|---|---|
| {{exchange:export.kml}} | Google Earth and other map viewers |
| {{exchange:export.geojson}} | QGIS and web maps |
| {{exchange:export.gpx}} | Hand-held GPS devices. An area becomes a closed track |

Hidden drawings are left out. Sight lines and viewsheds are not in these files.

> The file says where you work, and carries your names and notes. Think about who gets it.

## Bring drawings in {#bring}

1. Press the name of the project, then {{exchange:bringIn}}.
2. Choose a KML, KMZ, GeoJSON or GPX file.
3. Look through the list. It says what lies outside the map, and what cannot be drawn.
4. Press the button that brings them in.

They join the open project in one step, so {{key:undo}} takes all of them back. A drawing that was sent out from here comes back as it was.

| The window says | What to do |
|---|---|
| {{exchange:refused.system}} | Export it again from the other program with those settings |
| {{exchange:refused.tooLarge}} | Split the file |
| {{exchange:refused.encoding}} | Save it again as UTF-8 |
| {{exchange:refused.empty}} | Look in the other program whether the right layer was exported |

::: Technical details
- A file may have up to 32 MB and 5,000 things.
- A line with more than 2,000 points loses the least important ones.
- A colour becomes the nearest one that the application has.
- A hole in an area is filled.
- Links inside a KML file are not followed, and pictures and 3D models in it are left out.
:::
