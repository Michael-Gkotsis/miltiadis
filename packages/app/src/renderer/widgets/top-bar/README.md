# widgets/top-bar

The 48 px bar across the top: the mark and the name of the application, the open project with its menu, undo,
redo, whether the last change is saved, the button of the studio, the "Export" menu for whatever leaves the application as a file or on
paper: today the map on paper (`features/print-map`), a picture of the map (`features/studio`) and the drawings for
other map programs, the "Display" menu with the look: Day, Dark or Night
([ADR-0084](../../../../../../docs/decisions/0084-three-looks-from-one-set-of-colour-names.md)), and the guide. A
feature adds its entries as items (`useExportItems`). The tactical switch takes its place in the bar when it
comes.

`Ctrl`+`Z` takes back the last point while something is being drawn (`features/measure`), else the last change
of the project.

## Public interface
`TopBar({ windows, exchange, pictures, studio, packs, api })`.

## Must not import
`pages`, `app`, another widget.
