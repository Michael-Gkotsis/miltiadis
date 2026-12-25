# Design

The Miltiadis look lives in two linked places. The design system is the source of every colour, type style, size and component; the mockups are drawn from it.

| What | Where | Source here |
|---|---|---|
| Design system: tokens, 29 components with guidelines, icons | [Miltiadis design system](https://claude.ai/artifact/5MR1r6mEp5kzRrKxxSM8FX) | `design-system/` |
| Logo and application icons (folded map, chosen by the owner on 24 Dec 2026) | `logo/*.svg`; `packages/app/build/` for the packages | `logo/build.py` |
| Every key of the product, with those that later milestones take | [keys.md](keys.md) | `packages/app/src/renderer/shared/lib/keys/shortcuts.ts` |
| 20 approved screens on 6 pages, plus 2 M0 screens approved 10 Dec 2026 on page 7 | [Miltiadis: UI mockups](https://claude.ai/artifact/4PqenDbutb5ZbXDPwpqFfJ) | `mockups/` |

## Rules

- Change a value in `tokens/tokens.json` first (the one token source, Design Tokens Community Group format 2025.10), then run `pnpm tools tokens` for the application's `tokens.css` and `tokens.ts` and regenerate the mockups. `design-system/tokens.py` only loads that file. Never change a colour or size in a mockup alone.
- The `component-size`, `motion` and `opacity` tokens are values that `design-system/bundle.css` holds as literals (`opacity-scrim` and `size-dialog-wide`: `mockups/s_diag.py`); only the application reads them, so change both together.
- `mockups/build_all.py` prints, per screen, any colour that is not a design-system token. Keep it at "all colours are tokens".
- Every interactive element is at least 44 by 44 px (`size-target-min`), for mouse and touch alike.
- The app implements each component on React Aria Components with CSS Modules, reading the same custom properties (`--surface`, `--accent`, ...). `Slider` and `Tooltip` are the exceptions: the browser's own, with the same tokens (ADR-0056). The `window.Tactical` bundle in the design system is a reference rendering for review, not app code.
- Text, including SVG text such as map labels and chart axes, meets WCAG 2.2 AA contrast on its ground: run `mockups/contrast-check.js` after a build and keep it at zero findings (see `design-system/README.md`, Accessibility).
  The two findings from when the check first covered SVG text (dimmed course-of-action labels, Library "A2") were fixed on 10 Dec 2026: dimmed symbols keep full-contrast labels, and anchors use the paper-ink token.
- Where a mockup is older than the plan of the milestone that builds it, the plan wins. Regenerate such screens at the start of that milestone (review U12).
- Number format (shared decisions 2.10): ranges, distances, grid references, mils, bearings and scales never use a group separator, in either language (`1500 m`, `1:12500`). The decimal mark follows the language: Greek comma (`0,35`), English point (`0.35`). Other counts follow `Intl` for the language. This replaces the number line in `design-system/README.md`.

## Mockup debt

Surfaces the plans promise that have no approved mockup yet (review U5). "Mockup needed" means the owner approves a mockup before the milestone starts (the `milestone-start` skill checks this table). "Compose from components" means the surface is built from design-system components with no new layout; the owner may still ask for a mockup. When a mockup is approved, change its status to "approved" with the date.

| Surface | Milestone | Status |
|---|---|---|
| Measuring chip (approved beside the leg in `s_main.py`) | M1 | moved to the bottom left corner of the map at the owner's request of 24 Dec 2026: it covered the ground being drawn on. The mockup still shows the old place |
| Whole map button, shortcut list, icon tooltips | M1 | asked for by the owner on 24 Dec 2026 and built without a mockup, from components; the owner judges them in the application |
| Open terrain pack: count, search field, larger dialog | M1 | the same |
| Editor of a drawing in the list, legs, ring sliders, text field on the map, highlight | M1 | the same |
| Diagnostics dialog | M0 | approved 10 Dec 2026 (`s_diag.py`) |
| Performance overlay | M0 | approved 10 Dec 2026 (`s_diag.py`) |
| No-graphics message | M0 | approved 10 Dec 2026, with the software-graphics warning (`s_nogfx.py`) |
| Open-pack dialog at first start | M1 | compose from components |
| Top bar, projects, versions, a changed pack | M2 | approved by the owner on 25 Dec 2026 from a picture that is not in the repository (it shows a terrain pack of the owner). Built beside it: the menu under the name of the project, naming and deleting a version, deleting a project. Not built: the note "recovered after a crash", because every project is saved after each change and none needs recovering |
| "New pack from files" | M2 | mockup needed |
| Neighbouring packs as one map, with an overview of a region | M2 | mockup needed, for the decision at M02 Stop B |
| Tool keys in `s_main.py` and `s_diag.py` (Bearing `B`, Range rings `R`) | M1 | old since 24 Dec 2026: `keys.md` holds the keys; changed when the mockups are next generated |
| Map sheet import wizard | M15 (after M2) | mockup needed |
| Georeference workspace (blocks M15 T07, question A1-6) | M15 (after M2) | mockup needed |
| Settings | M3 | compose from components |
| Scenario new, open, save as and recover dialogs | M3 | compose from components |
| Capability CSV import | M3 | mockup needed |
| History drawer | M3 | mockup needed |
| "Place at grid reference" | M3 | compose from components |
| Graphics import preview | M4 | mockup needed |
| Graphics export dialog | M4 | compose from components |
| GPU setting states | M5 | compose from components |
| Print package dialog | M6 | mockup needed |
| Override editor | M10 | mockup needed |
| Assumptions panel | M10 | mockup needed |
| Two stacked banners | M10 | compose from components |
| Rule editor sheet | M11 | mockup needed |
| Template binding | M11 | mockup needed |
| Red cell handover page | M11 | mockup needed |
| Branch dialog with compatibility report | M12 | mockup needed |
| Clip and report export | M12 | compose from components |
| Sensitivity panel: Morris and scatter views | M13 | mockup needed |
| Record and Apply tactic, with its report | M14 | mockup needed |

## Regenerate

Python 3 with numpy, Pillow and matplotlib.

```sh
# logo: the .svg drawings, and packages/app/build/ (icon.ico, icons/) that the packages take (Playwright)
NODE_PATH=$(npm root -g) python3 docs/design/logo/build.py

# design system: writes design-system/out/project (tokens.json, tokens.css, components, previews)
python3 docs/design/design-system/build.py

# previews: screenshot each one into the folder given, fail on a page error or a control under 44 px
# (Playwright; React 18 UMD files in $REACT_DIR; DS_OUT overrides the design-system output folder)
NODE_PATH=$(npm root -g) node docs/design/design-system/render-check.js /tmp/ds-shots

# mockups: terrain data first, then the 22 screens and the canvas index, into mockups/build/
python3 docs/design/mockups/terrain.py
python3 docs/design/mockups/build_all.py
python3 docs/design/mockups/index.py

# contrast: every text element, SVG text included, against its ground; exits 1 on any finding (Playwright)
NODE_PATH=$(npm root -g) node docs/design/mockups/contrast-check.js $PWD/docs/design/mockups/build/project
```

The map pictures are uploads on the mockup canvas; `mockups/common.py` refers to them by id. `terrain.py` makes the fictional terrain and the real viewshed used in the screens. Publishing to the two pages is done from a Claude session.
