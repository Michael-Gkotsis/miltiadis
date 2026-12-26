# Videos and pictures

The studio makes a video of what you drew: a route fills along its way, rings grow, names appear in their turn. For one still picture of the map you do not need the studio.

## Save a picture of the map {#picture}

1. Move the map until it shows what you want.
2. Open {{top-bar:words.export}} at the top and press {{studio:picture.item}}
3. Choose the size and the kind of file.
4. Press {{studio:picture.save}}, and choose where to put it.

{{start:picture}}

| File | What is in it |
|---|---|
| {{studio:picture.png}} | The map with everything that you see on it, also sight lines and viewsheds |
| {{studio:picture.clear}} | The drawings and sight lines on a clear ground, without the map, slopes and viewsheds, to lay over something else. The grid is in it while it is switched on |
| {{studio:picture.svg}} | The map as a picture, with the drawings as shapes that a drawing program can change |

If {{studio:picture.svg}} is grey, the map is tilted: put it flat, as an SVG is only made from straight above.

The names of the map's sources always stand on the picture, because their licences ask for it. If the project has a [marking](#projects/name), it stands at the top. Pictures and videos have the usual colours, also when you work in the {{top-bar:display.looks.night.name}} look.

## Make your first video {#first}

1. Draw on the map what the video should show.
2. Press {{key:studio}}, or open {{top-bar:words.export}} at the top and press {{tool:studio}}.
3. Press {{studio:start.all}}. Every drawing that is shown on the map gets its turn, in the order in which you drew them, and after them the sight lines, profiles and viewsheds that you kept. A marker on a line comes when the line reaches it.
4. Press {{studio:time.play}} and watch.
5. Press {{studio:bar.film}}, choose the size, and press {{studio:save.go}}.

{{start:studio}}

{{studio:bar.back}} at the top left brings you back to the map. The video is saved with the project, and a project can have several: {{studio:bar.newEmpty}} in the bar at the top begins another, and the list in the same bar changes between them.

> A sight line, a profile or a viewshed can have steps of its own once it is kept in the project. One that is only open in its tool is not in the video. Slopes that are switched on stay in the whole video, unless you give them steps under {{studio:list.layers}}.

## What is where {#parts}

| Part | What it is for |
|---|---|
| The bar at the top | The video that is open, its settings under {{studio:bar.more}}, undo, and saving |
| {{studio:list.label}}, at the left | Everything that you drew, the sight lines, profiles and viewsheds that you kept, and {{studio:list.layers}}. What is faded has no step in this video: press the plus to give it one. Until then a drawing is not seen, and a layer stays as it is on the map |
| The map, in the middle | The video at the moment that is chosen. What you see is what is saved |
| {{studio:step.label}}, at the right | What the chosen thing does, when, and for how long |
| {{studio:time.label}}, at the foot | One row for each thing, one bar for each step |

A **step** is one thing that happens: a line appears, a name changes, the view moves.

## Choose when something happens {#time}

1. Press its bar in the time line.
2. Drag the bar to move it. Drag one of its ends to let it begin or end elsewhere.

A bar catches at the ends of other bars and at the moment that is shown. Hold Alt to put one anywhere. Hold Shift while you move a bar, and every step that begins after its end comes along.

For exact times, type them in the card: {{studio:step.begins}} and {{studio:step.takes}}. {{studio:step.pace}} says whether it runs evenly or starts and ends softly.

To see another moment, press on the scale over the bars, or drag along it.

**To let several things appear together**, give them the same moment:

1. Choose the moment on the scale over the bars.
2. In {{studio:list.label}}, press the plus beside each thing. All of them begin there.

Things that have steps already begin together when you type the same number under {{studio:step.begins}} for each. If a drawing has several steps, such as its line and its name, set each of them.

> {{studio:start.all}} gives every drawing and every kept result a turn of its own, a line three seconds. With many of them the video gets long: 300 lines make a quarter of an hour. Then begin with {{studio:start.empty}} instead, or press {{studio:bar.newEmpty}} if there is a video already, and add them a few at a time.

## Choose how it appears {#how}

Choose the step, then {{studio:kinds.appears}} in the card.

| {{studio:ways.label}} | What you see |
|---|---|
| {{studio:ways.along}} | A line runs from one end to the other |
| {{studio:ways.grow}} | It starts small, such as a ring from its centre |
| {{studio:ways.fade}} | It becomes visible slowly |
| {{studio:ways.letters}} | Words are written one letter after the other |
| {{studio:ways.once}} | It is there from one moment to the next |

A line that fills along its way can do more:

| Set | What it does |
|---|---|
| {{studio:step.from}}, {{studio:step.to}} | Fills only a part of the line |
| {{studio:step.direction}} | Runs from the other end |
| {{studio:step.follow}} | The map moves along with the tip of a line that you drew |
| {{studio:step.rest}} | Shows the whole line faintly before it fills |
| {{studio:step.tip}} | Writes at the tip how long the line is up to there |

{{studio:parts.label}} lets the line, the fill, the label or each ring have a step of its own. So a name can come after its area.

A profile that you kept also stands beside the map, at the upper right of the picture. The ground there fills as its line runs, with the lowest and the highest height of the whole line. If several are there at one moment, the one that you kept last is shown.

## Let it change or leave {#change}

1. Go to the moment when it should happen.
2. Choose the thing.
3. In the card, press {{studio:kinds.changes}} or {{studio:kinds.leaves}}.
4. If {{studio:parts.label}} is there, choose {{studio:parts.all}} to let the whole drawing change or leave. Else only the line, the fill or the label does.
5. For a change, set what becomes different: colour, kind of line, width, fill, words, size, radius or place. What you leave alone stays as it is. The card shows only what this part can change. For the radius, choose one ring under {{studio:parts.label}}; to move the rings, choose {{studio:parts.all}}.

This changes only the video. The drawing on the map stays as it was.

For one more change of the same thing, go to a later moment and press {{studio:step.again}}.

## Move the map in the video {#view}

1. Go to the start, move the map to where the video should begin, and press {{studio:list.view}}.
2. Go to a later moment.
3. Move, zoom, turn or tilt the map, and press {{studio:list.view}} again.

The map now glides to the second view and is there at that moment. Take as many views as you want. To correct one, choose its bar, move the map, and press {{studio:step.here}}.

To rise from the flat map into 3D, choose the bar of a view. In its card, set {{studio:step.ground}} to how much the heights are raised, and {{studio:step.tilt}} to how far the map leans.

## Show a sight line, a viewshed or a layer {#kept}

1. On the map, open the sight line or the viewshed and press {{terrain-tools:kept.keep}}. A layer of the map needs nothing.
2. In the studio, go to the moment when it should come.
3. In {{studio:list.label}}, press the plus beside it. The layers stand under {{studio:list.layers}}.
4. To let it go again, go to a later moment, choose it, and press {{studio:kinds.leaves}}.

A sight line runs out from the eye, a viewshed spreads from it, and a layer fades. {{terrain-tools:slope.label}} can be in a video also while its switch on the map is off. It is there for the pack that you work in, not for the packs beside it. The packs beside it are drawn, up to twelve in one video. If you have more, a view from far out shows those that the video comes close to, and then those nearest to the middle of the picture. {{toggle-layers:objects.label}} fade only while the map is in 3D.

A sight line or a viewshed can also change on the way:

1. Choose it, go to the moment, and press {{studio:kinds.changes}}.
2. For a sight line, move the map so that the new target is in the middle, and switch on {{studio:change.target}}. The line turns there, and at each moment shows what is really in the way.
3. For a viewshed, switch on {{studio:change.targetHeight}} and type how tall the target is from then on.
4. {{studio:change.keptStrength}} makes either fainter.

## Write on the video {#words}

1. Press {{studio:list.words}} under the list.
2. In the card, type the words, and set where they stand and how large they are.

These words stand on the picture, not on the ground: they stay in place when the map moves. For a word that belongs to a place, [write it on the map](#draw/text).

{{studio:bar.more}} at the top has the name of the video with a switch to show it, {{studio:bar.scale}}, the shape of the picture and the length. A video can be up to an hour long, and is never shorter than its last step: if {{studio:bar.length}} jumps back to a larger number, make the last steps earlier or shorter first.

## Save the video {#save}

1. Press {{studio:bar.film}}.
2. Choose what to save, the size and the kind of file.
3. Press {{studio:save.go}}, choose the place, and wait. {{studio:save.stop}} gives it up. A long save says how much is done and about how long the rest takes.

| Save | For |
|---|---|
| {{studio:save.film}} | The whole video, with 30 pictures a second |
| {{studio:save.moment}} | One picture, as PNG or SVG |
| {{studio:save.steps}} | Numbered pictures in one ZIP file, for slides |

| File | For |
|---|---|
| {{studio:save.mp4}} | Opens almost everywhere |
| {{studio:save.webm}} | Browsers, VLC and PowerPoint |

If one of the two is grey, this computer cannot make it at that size. Take the other, or a smaller size.

A slow computer needs longer, but the video is just as smooth. Try the smallest size first, and save the large one when all is right.

## If something is wrong {#wrong}

| What you see | What to do |
|---|---|
| A drawing is not in the list | It is hidden on the map. Go back and show it |
| A new drawing is not in the video | Press the plus beside it in the list |
| A line appears all at once | Its step takes 0 seconds. Choose another way under {{studio:ways.label}} |
| The view jumps | Its step is very short. Pull its bar longer |
| It was not saved | Free some space, or take a smaller size |
| It shows too many packs | [Join the packs](#several-packs/join), or make a video for each part |

## Every key of the studio {#keys}

In the studio the letters have work of their own. {{studio-key:help}} shows this list there. These keys cannot be changed, but the switch {{map-canvas:ownKeys.letters}} in [the list of keys](#keys/own) turns their letters off too. {{key:undo}}, {{key:redo}} and {{key:saveFile}} work as on the map, and {{key:studio}} goes back to it.

### Playing

| Key | What it does |
|---|---|
| {{studio-key:play}} | {{studio:keys.play}} |
| {{studio-key:back}} | {{studio:keys.back}} |
| {{studio-key:halt}} | {{studio:keys.halt}} |
| {{studio-key:on}} | {{studio:keys.on}} |
| {{studio-key:slower}} | {{studio:keys.slower}} |
| {{studio-key:faster}} | {{studio:keys.faster}} |
| {{studio-key:repeat}} | {{studio:keys.repeat}} |
| {{studio-key:frameBack}} | {{studio:keys.frameBack}} |
| {{studio-key:frameOn}} | {{studio:keys.frameOn}} |
| {{studio-key:secondBack}} | {{studio:keys.secondBack}} |
| {{studio-key:secondOn}} | {{studio:keys.secondOn}} |
| {{studio-key:edgeBack}} | {{studio:keys.edgeBack}} |
| {{studio-key:edgeOn}} | {{studio:keys.edgeOn}} |
| {{studio-key:start}} | {{studio:keys.start}} |
| {{studio-key:end}} | {{studio:keys.end}} |

### The chosen step

| Key | What it does |
|---|---|
| {{studio-key:thingBefore}} | {{studio:keys.thingBefore}} |
| {{studio-key:thingAfter}} | {{studio:keys.thingAfter}} |
| {{studio-key:appears}} | {{studio:keys.appears}} |
| {{studio-key:changes}} | {{studio:keys.changes}} |
| {{studio-key:leaves}} | {{studio:keys.leaves}} |
| {{studio-key:changeHere}} | {{studio:keys.changeHere}} |
| {{studio-key:beginHere}} | {{studio:keys.beginHere}} |
| {{studio-key:endHere}} | {{studio:keys.endHere}} |
| {{studio-key:earlierFrame}} | {{studio:keys.earlierFrame}} |
| {{studio-key:laterFrame}} | {{studio:keys.laterFrame}} |
| {{studio-key:earlierSecond}} | {{studio:keys.earlierSecond}} |
| {{studio-key:laterSecond}} | {{studio:keys.laterSecond}} |
| {{studio-key:follow}} | {{studio:keys.follow}} |
| {{studio-key:duplicate}} | {{studio:keys.duplicate}} |
| {{studio-key:copyWay}} | {{studio:keys.copyWay}} |
| {{studio-key:useWay}} | {{studio:keys.useWay}} |
| {{studio-key:remove}} | {{studio:keys.remove}} |
| {{studio-key:removeClosing}} | {{studio:keys.removeClosing}} |
| {{studio-key:letGo}} | {{studio:keys.letGo}} |

### Adding and saving

| Key | What it does |
|---|---|
| {{studio-key:thing}} | {{studio:keys.thing}} |
| {{studio-key:words}} | {{studio:keys.words}} |
| {{studio-key:takeView}} | {{studio:keys.takeView}} |
| {{studio-key:film}} | {{studio:keys.film}} |
| {{studio-key:picture}} | {{studio:keys.picture}} |

### Map and time line

{{studio-key:whole}}, {{studio-key:closer}} and {{studio-key:farther}} act on whichever you used last.

| Key | What it does |
|---|---|
| {{studio-key:whole}} | {{studio:keys.whole}} |
| {{studio-key:closer}} | {{studio:keys.closer}} |
| {{studio-key:farther}} | {{studio:keys.farther}} |
| {{studio-key:mapWest}} | {{studio:keys.mapWest}} |
| {{studio-key:mapEast}} | {{studio:keys.mapEast}} |
| {{studio-key:mapNorth}} | {{studio:keys.mapNorth}} |
| {{studio-key:mapSouth}} | {{studio:keys.mapSouth}} |
