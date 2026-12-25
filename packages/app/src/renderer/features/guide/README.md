# features/guide

The guide inside the application: how it is used, and how map packs are made (ADR-0086). It opens beside the
map, one section at a time, or over the whole window with its contents, a search and the sections of the page.

- `chapters/`: the texts, one Markdown file for each chapter and language. [How to write one](chapters/README.md).
- `config/`: the groups of the contents, and reading the files.
- `lib/parse.ts`: the few marks that the chapters use. `lib/marks.ts`: the application's own labels and keys that
  they stand for. `lib/search.ts`: finding a section by words.
- `ui/`: the button of the top bar, the two shapes, the blocks and the pictures.

Everything but the button is a chunk of its own, loaded when the guide is first opened.

Windows and cards open the guide through `GuideLink`, and slices offer what the buttons in its chapters start
through `useGuideOffers`, both of `shared/guide-door`: two features may not import each other.

## Public interface
`GuideButton`, `Guide`. Both take the door from its provider (`app/workspace-messages.tsx`). The texts of the frame are the namespace `guide`.

## Must not import
`widgets`, `pages`, `app`, another feature.
