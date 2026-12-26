# The chapters of the guide

One Markdown file for each chapter, in a folder for each language. Every chapter is in English and in
Greek, with the same sections: `guide.test.ts` fails when one is missing, so change both together. The chapters and their order are in
`shared/guide-door/guide-door.ts`, the groups in `../config/contents.ts`.

## How to write one

- Begin with doing. A section answers one question or does one task; its title says which.
- Steps are numbered, one action each, with the place before the action: "In the card, set …".
- Say what is seen when it worked, and how to get out when it did not.
- What only some readers need goes into a fold.
- Never write the name of a button or a key by hand: use a mark. Then the guide says what the application says,
  in every language, also after a change.
- In Greek: the words of `docs/glossary/el-terms.csv`, and no sentence that leans on the gender or number of
  a mark: «Πατήστε {{…}}», «το κουμπί {{…}}».
- Describe only what the application does today. No real place, unit or capability value: the repository is public.

## The marks

They do not nest: a mark in double braces cannot stand inside `**…**`. A slip is refused by the test.

| Written | Shown |
|---|---|
| `# Title` | The title, on the first line |
| `## Title {#id}` | A section. The id is the same in every language |
| `### Title` | A heading inside a section |
| `1. ` and `- ` | Steps and lists |
| a table with a line of dashes | A table |
| `> text` | A note |
| `::: Title` … `:::` | A fold |
| `**text**`, `` `text` `` | Strong; what is typed, or a file |
| `[text](#chapter/section)` | A link to a chapter or a section |
| `{{tool:sight}}` | The label of a tool or an action, with its glyph |
| `{{namespace:key}}` | Any label of the application, from `shared/i18n/locales` |
| `{{key:sight}}` | The key of a shortcut, as the planner has set it |
| `{{studio-key:play}}` | A key of the studio |
| `{{press:drag}}` | Another key or a movement of the mouse, from `press` in `map-canvas.json` |
| `{{start:sight}}`, alone on a line | A button that starts it |
| `{{figure:screen}}`, alone on a line | A picture of `../ui/figures.tsx` |

`../guide.test.ts` reads every chapter and fails on a mark, a link or a picture that leads nowhere.
