# Design

The Miltiadis look lives in two linked places. The design system is the source of every colour, type style, size and component; the mockups are drawn from it.

| What | Where | Source here |
|---|---|---|
| Design system: tokens, 28 components with guidelines, icons | [Miltiadis design system](https://claude.ai/artifact/5MR1r6mEp5kzRrKxxSM8FX) | `design-system/` |
| 20 approved screens on 6 pages | [Miltiadis: UI mockups](https://claude.ai/artifact/4PqenDbutb5ZbXDPwpqFfJ) | `mockups/` |

## Rules

- Change a value in `design-system/tokens.py` first, then regenerate the mockups. Never change a colour or size in a mockup alone.
- `mockups/build_all.py` prints, per screen, any colour that is not a design-system token. Keep it at "all colours are tokens".
- Every interactive element is at least 44 by 44 px (`size-target-min`), for mouse and touch alike.
- The app implements each component on React Aria Components with CSS Modules, reading the same custom properties (`--surface`, `--accent`, ...). The `window.Tactical` bundle in the design system is a reference rendering for review, not app code.
- Text meets WCAG 2.2 AA contrast on its ground: run `mockups/contrast-check.js` after a build and keep it at zero findings (see `design-system/README.md`, Accessibility).

## Regenerate

Python 3 with numpy, Pillow and matplotlib.

```sh
# design system: writes design-system/out/project (tokens.json, tokens.css, components, previews)
python3 docs/design/design-system/build.py

# optional: screenshot every preview and check the 44 px rule (Playwright; React 18 UMD files in $REACT_DIR)
NODE_PATH=$(npm root -g) node docs/design/design-system/render-check.js

# mockups: terrain data first, then the 20 screens and the canvas index, into mockups/build/
python3 docs/design/mockups/terrain.py
python3 docs/design/mockups/build_all.py
python3 docs/design/mockups/index.py

# contrast: every text element against its ground, zero findings expected (Playwright)
NODE_PATH=$(npm root -g) node docs/design/mockups/contrast-check.js $PWD/docs/design/mockups/build/project
```

The map pictures are uploads on the mockup canvas; `mockups/common.py` refers to them by id. `terrain.py` makes the fictional terrain and the real viewshed used in the screens. Publishing to the two pages is done from a Claude session.
