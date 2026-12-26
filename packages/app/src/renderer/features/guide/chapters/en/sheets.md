# Your own map sheets

A map that you drew, scanned or photographed can lie over the map of the pack, on its right place. You show the application a few places that you know, and it does the rest.

It is a picture over the map: distances, heights and sight lines still come from the pack.

## Save your drawing as PDF {#save}

A drawing of CorelDRAW (`.cdr`) or LibreOffice (`.odg`) cannot be opened itself. Save it as PDF first.

Keep the drawing at its true size, and leave its grid with the numbers visible: you place the sheet by the crossings of that grid. At least five crossings, or five places that you can find on the map, should be on the page, far apart.

**LibreOffice Draw**

1. Hide the layers that you do not want. The PDF has no layers to choose among later.
2. Choose **File**, **Export As**, then **Export as PDF**.
3. If a scan or a photograph is in the drawing, choose **Lossless compression** and switch **Reduce image resolution** off.
4. Press **Export**.

**CorelDRAW**

1. Choose **File**, then **Publish to PDF**.
2. Press **Settings**, and under **Export range** choose **Current page**.
3. On the page **Objects**, switch on **Export all text as curves**, so that letters keep their shape.
4. There, choose **ZIP** or **LZW** as the compression, and switch off the three boxes for downsampling. JPEG makes thin lines blurred.
5. Press **OK**, then **Save**.

> The steps for CorelDRAW follow its help pages. No PDF made by it has been tried here yet. If its PDF does not look right, export a TIFF with 300 dots per inch or more and import that.

## Import the sheet {#import}

1. Open the [map pack](#pack) of the area.
2. Open {{side-panel:layers}} at the left. Under {{map-sheets:title}}, press {{map-sheets:import}}
3. Press {{map-sheets:file.choose}}, or drop the file on the window.
4. For a PDF, turn to the right page. If the file has layers, switch off those that you do not want.
5. Give it a {{map-sheets:words.name}}, and say who made it and who may see it.
6. Press {{map-sheets:file.go}}

{{start:map-sheet}}

| Set | When |
|---|---|
| {{map-sheets:file.sharpness}}, for a PDF | 300 is right for most sheets. Take more for very small print, less if it is too slow. To change it later, press {{map-sheets:menu.points}}, then {{map-sheets:place.back}}; the points move along |
| {{map-sheets:file.white}} | For a drawing without a background, so that only its lines lie on the map |

What you write under {{map-sheets:words.source}} and {{map-sheets:words.marking}} goes onto every print, picture and video that shows the sheet.

## Put it on its place {#place}

Your sheet is at the left, the map beside it.

1. Under {{map-sheets:place.grid}}, choose the grid of your sheet. Its margin mostly names it.
2. Make the sheet larger with the wheel or with two fingers, and press exactly on a crossing of its grid.
3. Type its place: east, then north, in full metres, such as `758000 4270000`. For a grid in degrees, type latitude, then longitude, such as `38.5400, 23.9600`.
4. Do the same for a second crossing, far from the first. The sheet now lies over the map.
5. Press three or more further crossings, near the other corners and in the middle. The application mostly suggests which ones they are. Check that each is what is printed, and type it where nothing is suggested. For a grid in degrees nothing is suggested: type each one.
6. Move {{map-sheets:place.over}} to and fro, and see whether roads and rivers of the sheet lie on those of the map.
7. Press {{map-sheets:place.build}}.

> For a photograph of a sheet, first choose {{map-sheets:place.angled}} under {{map-sheets:place.paper}}. It then takes four points until the sheet lies over the map, and six are better.

A point that is a little off can be dragged. Or choose it and move it with the arrow keys, with Shift for larger steps. {{map-sheets:place.undo}} takes the last change of the points or the margin back.

> The numbers printed along a grid are often short: `58` can stand for 758000. The full number is mostly printed once, at a corner.

### If no grid is printed, or you do not know which

1. Under {{map-sheets:place.grid}}, choose {{map-sheets:place.unknown}}.
2. Press a place on the sheet that you can also find on the map, such as a crossroads or a church.
3. Press the same place on the map.
4. Do this for five or more places, spread over the sheet.

You can also press a place on the map in the other grids, instead of typing.

## Is it on the right place? {#check}

{{map-sheets:place.off}} says for each point how many metres lie between where you said it is and where the sheet has it. The line below the points gives the largest of them.

| You read | What it means |
|---|---|
| {{map-sheets:place.untested}} | There are only enough points to place the sheet, so a mistake cannot be seen. Add points until it can be checked, see the next table |
| One or two pixels of the sheet | As good as it can be pressed |
| All points are off by much | Mostly one wrong number, which the others share while there are too few points. Look at each number, or add a point: with enough of them the window names the wrong one. Change the paper only if the sheet is really creased or photographed |
| One point does not fit | A wrong number or a wrong crossing. The window names it and says what the others suggest: take that, or leave the point out |

| {{map-sheets:place.paper}} | For | Points it needs | To be checked | To name a wrong one |
|---|---|---|---|---|
| {{map-sheets:place.flat}} | A drawing, a scan | 2 | 4 | 5 |
| {{map-sheets:place.angled}} | A photograph of a sheet | 4 | 5 | 6 |
| {{map-sheets:place.bent}} | Creased or wavy paper | 6 | 7 | 8 |

Points on one line cannot place a sheet. Between and near the points it is most exact, so put them round the part that you need.

> The figure says how well the points agree with each other. It cannot see that all of them are in the wrong grid or zone. So look also whether the sheet lies on the map.

For {{map-sheets:system.ed50}} and the {{map-sheets:system.greek}} one more error comes on top, which no point can show: where the system itself lies on this map is known to about 10 m and 1 m. The window names it.

## Cut away the margin {#margin}

1. Under {{map-sheets:place.margin}}, press {{map-sheets:place.cut}}
2. Drag the four corners to the edge of the map on your sheet.
3. Press {{map-sheets:place.cutDone}}.

Neighbouring sheets then join without white strips between them. {{map-sheets:place.keepAll}} brings the margin back.

## Show, order and fade {#show}

Your sheets stand in {{side-panel:layers}}, under {{map-sheets:title}}.

- The switch beside a sheet shows or hides it. The one beside {{map-sheets:title}} does it for all.
- Drag a sheet by the dots at its left. The upper one lies over the lower. With the keyboard, choose the dots and press the up or down arrow.
- {{map-sheets:row.strength}} makes a sheet fainter.
- The dots at its right have the rest: {{map-sheets:menu.hideMap}}, {{map-sheets:menu.words}}, {{map-sheets:menu.points}}, {{map-sheets:menu.margin}} and {{map-sheets:menu.remove}}

A new sheet hides the map under it, with its names, so that nothing is seen twice. Only one whose white is see-through does not. {{map-sheets:menu.showMap}} lets both be seen, once the sheet is fainter. Grid, drawings and results of the terrain tools always lie over the sheets, and in [3D](#relief) the sheets lie on the hills.

## What is kept, and where {#kept}

| What | Where |
|---|---|
| The sheet itself, its points, name, source and marking | Beside the map pack, for every project on it |
| Whether it is shown, its place in the order and its strength | In the project |

- **Another project** on the same pack has the sheet in its list, not shown. Switch it on.
- **Another computer:** the [project file](#projects/file) does not have the sheets in it. There the list says {{map-sheets:row.missing}}. Import the same file there and place it again. Its order and strength you set anew.
- **With the whole pack:** if you copy the folder of the pack and open that folder, the sheets come along, with their points. If the pack lies where nothing can be written, they do not: its sheets are then in the folder of the application. A zip of the pack always leaves them out.
- **With several packs on the map:** a sheet belongs to the pack in which you worked when you imported it. When you go on in a neighbouring pack, it stays on the map for as long as its own pack is drawn there. When that is not drawn, the list calls the sheet missing, but it is not lost. To move its points or its margin, work in its own pack.
- **In a pack that you joined from others** there are no sheets yet. Import the file again there. The old packs keep theirs.
- **Removing** a sheet removes it for every project on this pack, and cannot be undone. Your own file stays where it is.

### Use the points again

{{map-sheets:menu.savePoints}} writes the points of a sheet into a file, and {{map-sheets:place.open}} reads one, also one that QGIS made. Open them on the same page of the same file.

A file of this application also says its grid and how large the sheet was. The grid is then chosen for you, and for a PDF the {{map-sheets:file.sharpness}} may be another one: the points are moved to fit.

A file of QGIS says less, and one saved here before this was added does too. The window then tells you what it could not check. Choose the grid under {{map-sheets:place.grid}}, and for a PDF take the sharpness with which the points were made. If you change it, open the file again.

> Points in the wrong grid, or made on a drawing of another size, still fit each other. So look whether roads and rivers lie on those of the map.

## What files can I use? {#files}

| File | What to know |
|---|---|
| PDF, `.pdf` | From a drawing program or a scanner. One page becomes one sheet. The place that some PDF maps carry in them is not read: use points |
| Pictures, `.png`, `.jpg`, `.tif`, `.bmp`, `.webp` | Scan at 300 dots per inch or more. `.png` and `.tif` keep thin lines cleaner than `.jpg` |
| GeoTIFF, `.tif` | It says itself where it lies, so it needs no points. Look at the map to check it |
| A picture with a world file, such as `.pgw` | Its corners are filled in as points. Choose the grid, as the file does not name it |
| Ready-made map tiles, `.mbtiles` or `.pmtiles` | They need no points |
| A folder of map tiles, as QGIS and GDAL write it: `zoom/column/row.png` | Choose any one tile, or drop the folder on the window. It needs no points |
| A sheet cut into pieces, with row and column in the names, such as `map_r02_c05.png` | Choose any one piece, or drop the folder. The pieces are put together, then you set points as for one picture |
| Pieces that say themselves where they lie, such as GeoTIFF | Drop their folder, with nothing else in it. They need no points |

::: Limits
- A sheet that is placed by points can have up to 400 million pixels, such as an A0 scan at 400 dots per inch, and up to 65,536 on one side. One that says itself where it lies can be larger, but not one that is put together from pieces.
- Map tiles show the ground that their deepest zoom covers. A set can have up to 250,000 tiles and 8 GB, a cut sheet up to 1,000 pieces.
- Some programs count the rows of map tiles from the south (TMS). The application sees that by the place of your pack. Only for a pack on the equator it cannot, so export the tiles as XYZ there.
- One pack can have 256 sheets, and one sheet 200 points.
- A file over 512 MB is not copied beside the pack, and map tiles never are. To move the points or the margin of such a sheet, import it again.
- A PDF with a large aerial picture can need 2 to 3 GB of memory for some seconds. If that is not there, the picture in it is made less sharp, and the window says so.
:::

## If something is wrong {#wrong}

| What you see | What to do |
|---|---|
| {{map-sheets:import}} is grey | Open a map pack first |
| {{map-sheets:fault.locked}} | Save the PDF again without a password for opening |
| {{map-sheets:place.unread}} | Type east first, then north, in full metres and with the right number of digits. For degrees, latitude comes first |
| {{map-sheets:place.outside}} | The degrees lie too far from the zone of the sheet. Look at the numbers |
| {{map-sheets:place.mirrored}} | The numbers of two points are mixed up. In degrees, longitude was perhaps typed first |
| The sheet lies far away, or is much too large or small | A digit is missing in a number, or the zone is the wrong one. No message says so |
| {{map-sheets:place.inLine}} | Press a place to the side of the others |
| The sheet lies about 200 m off everywhere | The grid is probably {{map-sheets:system.ed50}}, not WGS 84, or the other way round |
| Thin lines are pale or broken | For a PDF, import it again with more {{map-sheets:file.sharpness}} and place it again. A scan has to be made again with more dots per inch |
| The sheet is there but not seen | Its switch, the switch of the group, or its strength |
