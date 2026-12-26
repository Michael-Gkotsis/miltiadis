# Measure on the map

These tools say how far, how large and in which direction. To show something, such as an arrow or a shaded area, use [the drawing tools](#drawings).

One tool is in your hand at a time. Its button is lit. {{key:select}} puts it down and lets you change what is drawn.

## Draw a way and read its length {#distance}

1. Press {{key:distance}}, or {{tool:distance}}.
2. Press at the start, then at each turn. Each press adds a leg.
3. Finish with {{key:finish}} or {{press:doubleClick}}.

The label shows the whole length and about how much the way goes up and down. While you draw, the box at the bottom left shows the length so far and the bearing of the last leg.

One drag from start to end draws a way with a single leg.

{{start:distance}}

::: Which length is it?
The length runs along the round earth, at sea level. When the distance on the grid of a map sheet differs by 0.5 m or more, both are shown. The climb is said with ≈, because small errors of the heights add up along a line.
:::

## Measure a direction {#bearing}

1. Press {{key:bearing}}, or {{tool:bearing}}.
2. Press where you stand, then where you look.

You read degrees and mils, and the north that they count from. [Choose another north](#move/north) in the status bar.

{{start:bearing}}

## Measure an area {#area}

1. Press {{key:area}}, or {{tool:area}}.
2. Press at each corner, three or more.
3. Press the first corner again, or {{key:finish}}.

The label shows the surface and the perimeter. If it says {{measure:crossing}}, drag a corner until no edge crosses another: the surface of a crossed shape means nothing.

{{start:area}}

## Draw range rings {#rings}

1. Press {{key:rings}}, or {{tool:rings}}.
2. In the card, type the distances in whole metres, such as `300, 600`, and press {{measure:radii.set}}. Up to 8 rings.
3. Press the centre on the map.

To change a ring later, choose the rings with {{key:select}} and turn the wheel over one of them. Each ring can have its own colour.

{{start:rings}}

## Write on the map {#text}

1. Press {{key:text}}, or {{tool:text}}.
2. Press the place and type.
3. Press {{key:finish}}.

Choose the text in the list to change its size, colour, outline and turn.

{{start:text}}

## Place points exactly {#exact}

| To do this | How |
|---|---|
| Join a point that is there | Come close to it. A ring shows that it will join |
| Not join | {{press:altHeld}}, or {{measure:chip.noJoining}} |
| Keep to steps of 15° | {{press:ctrlHeld}}, or {{measure:chip.angles}} |
| Take the last point back | {{key:undoPoint}} |
| Type a leg as bearing and length | {{measure:chip.byNumbers}} |

To type a leg, such as 60 degrees and 1200 m:

1. Draw at least one point, or choose a way that is finished.
2. Press {{measure:chip.byNumbers}} at the bottom left.
3. Type the bearing and the length, and press {{measure:numbers.add}}.

The bearing counts from the north in the status bar.

## Curves, roads and bends {#shape}

Choose a finished way. The first two also work while you draw.

| Shape | Key | What it does |
|---|---|---|
| {{measure:shape.curved}} | {{key:curved}} | A smooth line through your points. The length is that of the curve |
| {{measure:shape.roads}} | {{key:roads}} | The way follows the roads of the pack between your points |
| {{measure:shape.bend}} | {{key:bend}} | Pull one leg to the side |

If a leg does not follow a road, the pack has no road there or your points lie too far apart. Add a point on the road between them.

> The road on the map can lie metres from the real one. Whether it can be driven is not in the pack.

## Change a drawing {#change}

1. Press {{key:select}}, then the drawing on the map or in {{side-panel:drawings}}.
2. Drag a point to move it.
3. For more, right click a point or a leg, or hold a finger on it.

| To do this | How |
|---|---|
| Add a point on a line | {{key:addPoint}} with the pointer on the line |
| Start a side leg | {{key:addLeg}}: it starts at the nearest point |
| Take a point out of a line, not one of its ends | {{measure:menu.takeOut}} in the menu |
| Name it, colour it | Choose it in the list |
| Remove a leg or the drawing | {{key:remove}} |

## Hide, remove, bring back {#list}

Every drawing stands in {{side-panel:drawings}}, at the left edge.

- The eye hides one drawing. It stays in the list, faded.
- {{side-panel:menu.only}} in its menu hides all others, until you press {{side-panel:list.showAll}}.
- {{side-panel:list.find}} finds one by its name.
- {{side-panel:menu.remove}} in its menu takes it away.
- {{key:undo}} brings back what you removed or changed, step by step.

The switches {{toggle-layers:measure.label}} and {{toggle-layers:rangeRings.label}} in {{side-panel:layers}} hide all of them at once. [Groups](#drawings/groups) keep a long list in order.

Drawings are saved with [the project](#projects) as you work.
