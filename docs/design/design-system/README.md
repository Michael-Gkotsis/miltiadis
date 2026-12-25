A dark, dense interface for planning, rehearsing, simulating and reviewing platoon operations offline. The map is the work surface; everything else is quiet chrome around it, with one amber accent for what needs a decision. Every value here is copied from the approved mockups (20 screens), except where a note says a project rule changed it.

## How to build with this system

- Behaviour comes from **React Aria Components** (Adobe, headless). Look comes from these tokens through **CSS Modules**. Components are our own source in `src/renderer/shared/ui/`, one folder each, copied and owned the way shadcn/ui works, not installed as a styled library.
- Tokens are kept in one source file in the Design Tokens Community Group format and generated to `app/styles/tokens.css` (STD-REACT-11). `project/tokens.json` here is that source in list form; names are the same, so `--surface` here is `--surface` in the app.
- Cascade layers in this order: reset, tokens, base, components. Hover styles only inside `@media (hover: hover)`. No inline styles and no run-time CSS-in-JS: the content security policy is `style-src 'self'`.
- The components in this page (`window.Tactical`) are a **reference rendering** for review and for agents. They show the exact look and states. The app re-implements each one on the React Aria part named in its guidelines.
- Unit symbols and tactical graphics are drawn by **mil-sym-ts** to MIL-STD-2525E. This system styles everything around them, never the symbols.

## Content fundamentals

- This is a real military planning tool. Use planning and wargaming language: course of action (COA), red cell, opposing force (OPFOR), rehearsal, run, adjudication, after-action review. Never "player", "game", "level", "score", "hot seat", "win".
- Sentence case everywhere: "Import terrain data", "Selected unit". Uppercase only for the `label` style and the export banner, applied by CSS so the source text keeps Greek accents.
- Address the planner directly and briefly: "Paused · give orders, they start when you resume (Space)". Lead with what happens, then the key or condition.
- Be honest about data. Any screen or product that uses placeholder or model values says so: "38 placeholder values in use", "Model output, not a prediction", "113 of 115 values are placeholders." Use the `warning` Chip or Callout for it.
- Military abbreviations as written in orders, unexpanded where planners expect them: SBF, ORP, OBJ, PL, DP1, LD, MG, EN, COA, H-hour. Unit names short: "2nd Sqd", "1st Sqd · EN MG".
- Two languages, English and Greek, from the same strings. Labels must fit in Greek (about 30% longer); tabs and buttons truncate never, wrap or scroll instead.
- Numbers (shared decisions 2.10): ranges, distances, grid references, mils, bearings and scales never use a group separator (`1500 m`, `6400 mils`, `1:25000`); the decimal mark follows the language (Greek `0,35`, English `0.35`); other counts follow `Intl` for the language. Dates DD/MM/YYYY, 24-hour time, ranges in metres, grids in MGRS. Times relative to H-hour are written `H−00:08` with a true minus sign.
- The product name is Miltiadis (the mockups show `[PROJECT NAME]`). Other placeholders stay in brackets: `[BANNER TEXT]`. Scenario names and terrain in samples are fictional (Exercise IRON LANTERN, hill IRON, Kria stream, village VALTOS).

## Visual foundations

**Color.** The dark theme is the base; Day (light panels, the same map) and Night (dimmed panels and map) lie over it and hold only what differs. Grounds step up in lightness: `bg` (app) → `chrome` (top and status bars) → `surface` (panels, menus, dialogs) → `surface-raised` (insets) → `control` (buttons) → `selected` (on states). Text is `ink`, then `ink-2`, `muted`, `faint`. `accent` (amber) is the only brand hue: primary action, active tab, focus, decision points, warnings. Blue (`info`, `info-ink`) speaks for the friendly side and for "on" toggles of views; red (`danger`, `hostile-ink`) for the hostile side and errors; `success` for saved and validated; `fire` for direct fire. Charts use `chart-1` and `chart-2`.

**The map is a different world.** Map colours are not chrome colours: friendly control measures `map-friendly`, hostile `map-hostile` with labels in `map-hostile-ink`, grid `map-grid`, key terrain `map-key-terrain`, avenues `map-avenue`, dead ground `map-dead-ground`, visible area `map-viewshed`, danger areas `map-hazard`, every label with a 3px halo (`map-halo`, white, near black in Night). Frame fills follow MIL-STD-2525 (`frame-friend`, `frame-hostile`, `frame-neutral`, `frame-unknown`) and come from mil-sym-ts.

**Paper.** Exported and printed products are on `paper` with `paper-ink`, with the ExportBanner top and bottom. The dark theme is never printed.

**Type.** Inter for the interface, JetBrains Mono for every number a planner compares or copies: times, grids, ranges, seeds, model versions, table figures. Base size 13px; controls 12px; chips and status 11px; the smallest text is 10px and only for ticks and captions. Bold (700) only for titles and a value under edit. Both families are bundled as local WOFF2 files in the app (the policy allows `font-src 'self'` only); both cover the Greek block.

**Spacing and size.** Spacing tokens are named by their pixel value (`space-8` is 8px) because the mockups use exact values (3, 5, 6, 10, 14 among them). Panels pad `space-14` at the sides; map overlays sit `space-12` from the map edge. **Every interactive element is at least 44 by 44px (`size-target-min`), for mouse and touch alike.** Compared with the mockups, icon buttons, menu rows, segmented items, inputs and panel headers grow from about 30 to 36px to 44px, and the top bar from 44 to 48px. Visual details inside (icon size, text size, track size) stay as drawn.

**Shape.** `radius-md` (6px) for controls, `radius-lg` (8px) for floating map cards and menus, `radius-xl` (10px) for workspace cards, `radius-2xl` (12px) for dialogs, `radius-pill` for chips and switches. Borders, not shadows, separate things on the dark ground; shadows only under menus, dialogs and paper previews.

**States.** Selected = `selected` fill with `line-selected` border and `ink-strong` content. Toggled view = `info-soft` fill with `info` border and a check. Disabled = 45% opacity plus a reason. Focus = a solid 2px `accent` outline, offset 2px, on every focusable element (9.4:1 on `surface`).

**Motion.** Short and functional: 120 ms for switches and menus, map easing for pan and zoom. Everything respects `prefers-reduced-motion`. Nothing blinks or pulses except the recording dot.

**Input.** Mouse and touch are equal. Right-click and long-press open the same menu; every drag has a tap or click alternative; every multi-finger gesture has a button; nothing appears on hover only. Keyboard reaches everything; shortcuts are shown in labels ("Undo (Ctrl+Z)").

## Mockups

The 20 approved screens live on the [Miltiadis UI mockups canvas](https://claude.ai/artifact/4PqenDbutb5ZbXDPwpqFfJ). They are generated from this system: the generator reads `tokens.py`, every screen is checked so that it uses only colours from `tokens.json`, and every control is drawn at 44px. Change a value here first, then regenerate the mockups; never edit a colour or size in a mockup alone.

## Layout

- Shell, top to bottom: TopBar (48px) · optional run bar (46px, Simulate) · workspace (side Panel 300 to 320px + map) · TimeBar (58px, where time matters) · StatusBar (28px). Designed at 1440 by 900; works down to 1280 by 800.
- On the map: ToolRail top-left, MapControls top-right, MapNotice top-centre, Legend bottom-left, context Menu at the pointer.
- Workspace pages without a map (Analyse, Library, Products, Troop leading) use Cards on `bg` with 16 to 20px padding.

## Iconography

- One stroke icon set drawn for this product, on a 24px grid at 1.8 stroke with round caps and joins (`project/assets/Icons/`, 48 glyphs; also the `Icon` component). Shown at 11 to 18px in `currentColor`. The SVG files are stored in `ink-2` (#c9d2de) because an `<img>` cannot inherit colour; inline them to recolour.
- No emoji. Status uses icon plus word (warn + "Placeholder 44", check + "Saved").
- Military symbols are not icons: use mil-sym-ts.
- The product is **Miltiadis**. The mark is a map sheet folded into an M, with a route to a point (owner's choice, 24 Dec 2026; `project/assets/Logos/`). In the top bar it stands at 22px beside the name as `mark-small.svg`, without the route: `accent` panels, the shaded ones at 72% opacity.

## Accessibility

- Target WCAG 2.2 AA, plus the stricter 44px target size. Text pairs in the token notes meet 4.5:1; `accent`, `info`, `success` and `danger` meet 3:1 as marks on every surface.
- Contrast fixes (owner decision, 10 Dec 2026): `faint` is used only on grounds where it meets 4.5:1 (bg, chrome, surface, surface-raised); on `control`, `selected`, `row-selected` and tinted fills use `muted`. `line-control` is #68788d (3.2:1 or better on every ground it borders). The off switch uses `switch-off` (#68788d, 3.8:1 on surface) with a `switch-off-thumb` thumb.
- `mockups/contrast-check.js` renders every screen and fails any text below 4.5:1 (3:1 for large text) against its ground. Keep it at zero findings.
- `success` and `danger` differ mainly in hue; they always come with an icon or a word.
