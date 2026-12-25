# widgets/top-bar

The 48 px bar across the top: the mark and the name of the application, the open project with its menu, undo
and redo, and whether the last change is saved, and the guide. The studio, the export menu and the tactical switch take
their places in it when they come.

`Ctrl`+`Z` takes back the last point while something is being drawn (`features/measure`), else the last change
of the project.

## Public interface
`TopBar({ windows })`.

## Must not import
`pages`, `app`, another widget.
