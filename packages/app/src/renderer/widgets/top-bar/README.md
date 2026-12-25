# widgets/top-bar

The 48 px bar across the top: the mark and the name of the application, the open project with its menu, undo,
redo, whether the last change is saved, the button of the studio, the guide, and the "Export" menu for whatever
leaves the application as a file: today a picture of the map (`features/studio`) and the drawings for other map
programs. A feature adds its entries as items (`useExportItems`). The tactical switch takes its place in the bar
when it comes.

`Ctrl`+`Z` takes back the last point while something is being drawn (`features/measure`), else the last change
of the project.

## Public interface
`TopBar({ windows, exchange, pictures, studio, packs, api })`.

## Must not import
`pages`, `app`, another widget.
