# widgets/top-bar

The 48 px bar across the top ([plan](../../../../../../docs/plans/top-bar.md),
[ADR-0101](../../../../../../docs/decisions/0101-every-function-under-a-word-in-a-bar-at-the-top.md)): the button of the
lists, six words that open cards, the tool in hand, and at the right the project's name, whether the last change is
saved, undo, redo, find and the guide. The tactical switch and its words take their place here when they come.

- `ui/top-bar.tsx`: the bar, the commands of the project and the exports, and the windows that they open.
- `ui/cards/`: what stands under each word. A tile or a row does what its command does (`useCommandOf`), or comes whole
  from a feature (`DrawTiles`, `MeasureTiles`, `TerrainTiles`, `LayerTiles`, `ProjectRows`, `useExportItems`).
- `ui/tool-chip.tsx`: the tool in hand or the one before; a press puts it down or takes it up.
- `ui/display-choices.tsx`: the look, Day, Dark or Night
  ([ADR-0084](../../../../../../docs/decisions/0084-three-looks-from-one-set-of-colour-names.md)), and the language.

The words, the card and how they are gone through by keys are `shared/ui/word-bar`; which card is open is
`shared/lib/open-card.ts`.

`Ctrl`+`Z` takes back the last point while something is being drawn (`features/measure`), else the last change
of the project.

## A new function
Offer a command, add its tile or row to the card of its category, and name it in the guide.

## Public interface
`TopBar({ windows, exchange, print, pictures, studio, map, packs, terrain, api, onAbout })`.

## Must not import
`pages`, `app`, another widget.
