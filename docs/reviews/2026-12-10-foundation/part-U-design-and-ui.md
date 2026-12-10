# Part U: design system, mockups and their fit to the plans

Scope: `docs/design/`, heading 8 of M00 to M14, `docs/build-plan/01-milestones.md`. Method: read the sources; built the 20 screens and 28 component previews into `/tmp/u-review` (repository untouched); ran `contrast-check.js`, `render-check.js` and my own 44 px, Greek and font-coverage probes in Chromium; checked React Aria's current documentation.

## 1. What we have

- **A coherent, approved look.** 20 screens and 28 components share one palette, one type scale and one icon set (48 glyphs). All 20 screens build cleanly from source and report "all colours are tokens".
- **Contrast holds.** `contrast-check.js` on my build: zero failing text pairs across the 20 screens. The three fixes in shared decision 2.9 are in `tokens.py`.
- **Design-system previews pass 44 px.** `render-check.js`: 28 of 28 render without error; the only small elements are native 16 px inputs inside 44 px labels.
- **Token names already match the app's intent.** `--surface`, `--accent`, `--size-target-min` are the names M0 uses. `tokens_css()` already emits `[data-theme="dark"]`, so a second theme has a slot.
- **Honesty is designed in.** Placeholder chips, "Model output, not a prediction", the fictional-data status item and the export banner appear on every relevant screen.
- **Plans specify input per milestone.** Each heading 8 has a mouse, touch and keyboard table, a drag-free alternative, live regions and state tiers. M1 fixes long press at 500 ms and slop at 8 px (touch, pen) and 3 px (mouse).
- **Greek upper case works as planned.** Verified in Chromium: `text-transform: uppercase` under `lang="el"` gives "ΔΙΑΤΑΓΗ ΕΠΙΧΕΙΡΗΣΕΩΝ · ΜΑΪΟΥ" (tonos dropped, dialytika kept).
- **Inter covers Greek.** Inter 4.0: 105 of 144 code points in the Greek block (all modern letters) and 233 of 256 in Greek Extended.

## 2. Gaps

### U1. React Aria is in the design system only, not in any plan (Critical)
- **Evidence.** `docs/design/README.md` and all component guidelines in `comps.py` say the app builds on React Aria Components. A search of `docs/plans/` (all plans, shared decisions, R1 to R6), `docs/build-plan/`, `.claude/` and `M00.tasks.json` finds no mention. It is not in the versions table. The plans hand-build instead: M1 8 "switches are native checkboxes with the `switch` role" and its own gesture recognizer plus `shared/ui/context-menu`; M3 8.5 `role="tree"` on TanStack Virtual; M4 8.5 `role="grid"` with `aria-activedescendant`.
- **Gap.** The agent doing M00-T16 ("base components") must guess. A new dependency needs the owner, so the default is hand-built ARIA, against the design system.
- **Current facts to weigh.** react-aria-components is at v1.20.0 (31 July 2026), which adds `MenuTrigger trigger="contextMenu"` for mouse, keyboard and touch, so the guideline "`MenuTrigger` with `useLongPress`" is out of date. `usePress` injects a global `<style>` element (adobe/react-spectrum pull request 8200); the app's `style-src 'self'` would block it. Its docs state "Tooltips are not shown on touch screen interactions".
- **Fix.** One decision card before T16: adopt (pin the version, add to the versions table and licence list, add a spike "React Aria under our CSP, React Compiler and touch injection") or drop it from `docs/design`. Then one table: each of the 28 components, built on which React Aria part or hand-built (tree and grid stay on TanStack Virtual).
- **By.** M0, before T16. **Owner decision:** yes.

### U2. No single token source and no build path to CSS and TypeScript (High)
- **Evidence.** STD-REACT-11 requires one Design Tokens Community Group file generated to CSS. M0 8 names `app/styles/tokens.css` but no M0 task creates it and M0 never cites `docs/design`. `tokens.py` is Python tuples; its `tokens.json` is a custom list format written to an ignored `out/` folder. The mockups hold 781 literal hex colours against 14 token lookups, so "change a value in `tokens.py`, then regenerate" does not change them. Type styles are emitted as global classes (`.title`, `.label`, `.tab`), which CSS Modules cannot use; `bundle.css` has 43 raw font sizes. No motion, layer-order, opacity or breakpoint tokens (`MOTION_NOTE = None`). No plan says how MapLibre styles (M4 `styles.ts`), canvas charts (M13 `shared/charts`) or print trees (M6) get colours; none can read CSS custom properties.
- **Fix.** One committed `tokens.json` in the standard format. One small generator in `tools` writes `tokens.css` (type styles as custom properties) and a typed `tokens.ts` for map, canvas and print. `tokens.py` becomes a loader of the same file. CI fails when generated files are stale. Split primitive and semantic colour names now (see U7).
- **By.** M0 (new task beside T16). **Owner decision:** no.

### U3. Nobody owns the top bar and the navigation map (High)
- **Evidence.** The mockup top bar has ten mode tabs, language switch, undo and redo, save state and Export (`common.py` `TABS`). No plan lists a top-bar widget or a route table. M0 ships a map-only Plan page; M3 8.1 says screens "sit under the Forces entry of the top bar" as if it exists. Plans use nine pages (`plan`, `rehearse`, `simulate`, `review`, `analyse`, `capability-tables`, `courses-of-action`, `handover`, `tactics-library`) that do not match the ten tabs. Batch is drawn under "Simulate" but routed `analyse/batch/:id` (M13 8.1). Six of the 20 screens (Courses of action, Batch, Umpire, Task organisation, Fire control, Import) are linked from no other screen, so the second navigation level is undesigned. There is no entry for Settings, new, open and save-as scenario, or About; Capability tables is reached by a 14 px link.
- **Fix.** A one-page navigation map (tab, page, route, milestone that adds it) in shared decisions, with a revised top-bar mockup. M1 owns `widgets/top-bar`; a tab appears when its page exists.
- **By.** Decide at M0 close, build at M1. **Owner decision:** yes (mockup approval).

### U4. The top bar fails Greek and the stated minimum width; the fit test comes at M14 (High)
- **Evidence (measured on the built Main screen).** With provisional Greek tab labels: 2 of 10 tabs clipped at 1440 px, 3 at 1366, 4 at 1280. English loses "Library" at 1280. The tab row is `overflow:hidden; white-space:nowrap`, against the README rule "tabs and buttons truncate never". No screen has a Greek build. Minimum size is inconsistent: design README "works down to 1280 by 800"; M14's clipped-text check runs at 1366 by 768 and 1920 by 1080; every mockup is fixed at 900 px high. Greek ships at M3, the clipped-text check at M14; M9 8.4 cites "the M3 fit test", which M3 does not define.
- **Fix.** Decide the minimum window (suggest 1280 by 720 CSS pixels, which covers a 1080p laptop at 150 % scaling). Redesign the top bar (overflow menu or two levels). Add language and size arguments to `build_all.py` so each screen is also built in Greek. Move the clipped-text walker to M3.
- **By.** Mockup at M1; walker at M3. **Owner decision:** yes (minimum size).

### U5. Promised screens with no mockup (High)
- **Evidence.** No approved mockup exists for: M0 diagnostics dialog, performance overlay, no-graphics message; M1 open-pack dialog shown at first start, map sheet import wizard and georeference workspace (M1 8.1 says so itself and blocks T35 on question A1-6); M3 Settings, scenario new, open, save as and recover, capability CSV import, history drawer, "Place at grid reference"; M4 graphics import preview and export dialog; M5 GPU setting states; M6 print package dialog; M10 override editor, assumptions panel, two stacked banners; M11 rule editor sheet, template binding, red cell handover page; M12 branch dialog with compatibility report, clip and report export; M13 Morris and scatter views of the sensitivity panel; M14 Record and Apply tactic with its report.
- **Gap.** `renderer-fsd.md` says a change to the look needs the owner, shown as a mockup. About 25 surfaces would be designed by the implementing agent from prose.
- **Fix.** Add a "mockup debt" table to `docs/design/README.md` (surface, milestone, mockup or "compose from components"). Make "mockups for this milestone approved" an entry check in the milestone-start skill.
- **By.** Table at M0; each mockup one milestone ahead. **Owner decision:** yes, per screen.

### U6. No empty, loading, error or disabled states; component set is short (High)
- **Evidence.** A search of the 20 screen sources finds no empty, loading, failed, retry, progress or disabled state. The design system has none of: progress bar, empty state, toast or status message, tooltip, select or combo box, in-page tabs, tree, popover, disclosure, number field, search field, alert dialog, file drop zone, stepper, sheet or drawer, splitter. Names differ: M0 8 lists `Banner` and `ProgressBar` (the system has `Callout`, `MapNotice`, `Meter`); M10 8.4 names `shared/ui/placeholder-banner` (the system has `ExportBanner`).
- **Fix.** One "states" board per screen family (no pack, empty scenario, job running, job failed, stale result, long list). Add the missing components with guidelines. Reconcile the names in M0 and M10.
- **By.** Names at M0; base states and components at M1; rest with U5. **Owner decision:** no.

### U7. One dark theme only; day and night use are undecided (High)
- **Evidence.** `tokens.py` lists one theme. No plan mentions a day theme, night mode, dimming or red-light use (searched all plans and the build plan). The map ground is light (`map-ground` #d8d4c2) inside dark chrome, so the largest area of the screen is bright at night; dark chrome reads poorly in sunlight.
- **Gap.** For a field planning aid this is a credibility question, and retrofitting themes is costly once 84 colour tokens, several named by value (`hostile-soft-2`, `hostile-soft-3`, `success-line-2`), are in use across 14 milestones.
- **Fix.** Owner decision now, with three options: dark only (record it); dark plus a day theme at M3; plus a night map style (dimmed basemap, low-luminance or red palette) at M1 or M2. Whatever the answer, split primitive and semantic tokens at M0 and take map colours from `tokens.ts`, so a later theme is a data change.
- **By.** Decision at M0. **Owner decision:** yes.

### U8. The mockups break the 44 px rule in 19 places, and the audits have blind spots (Medium)
- **Evidence (my run).** Capability tables: 6 table tabs 37 px high and a 15 px link. Troop leading: 9 link chips 20 px high and a 14 px link. Import: "browse" 42 by 15. Order of battle: "Open data tables" 92 by 14. There is no 44 px check for mockups. `render-check.js` never exits non-zero and writes to a fixed `/tmp/shots`. `contrast-check.js` skips all SVG text (map labels and chart axes at 9 to 9.5 px), elements under 50 % opacity and non-text contrast. `token_audit` matches only 6-digit hex: it misses `#555`, `#666`, `#999`, `#333` (14 uses) and `#151b23f2` (3 uses, not a token). Font sizes outside the scale are in use (9, 9.5, 13.5, 15, 16, 18, 19, 22 px; the README says 10 px is the smallest). Side panels use 14 widths (270 to 360 px) against one `size-panel` token, and plans copy them (M1 272, M11 270 and 340).
- **Fix.** One `check.js` that fails on target size, off-token colour of any notation, off-scale type and contrast including SVG text. Fix the 19 controls. Reduce panel widths to two or three tokens.
- **By.** M0 (design debt, before M1 copies it). **Owner decision:** no.

### U9. Number format: three rules in three places (Medium)
- **Evidence.** Design README: "decimal comma and space for thousands (`1 500 m`, `0,35`)". STD-I18N-04 and M0 section 10: Greek "1.234,5" from `Intl`. Mockups mix "1,200 m", "1:12 500" and "0.35" on one screen (Main). JetBrains Mono 2.304 lacks U+2009 and U+202F (measured), so narrow-space grouping in tables falls back to another font.
- **Gap.** "1,200 m" reads as 1.2 m to a Greek planner. In a range and distance tool this is a safety matter, not polish.
- **Fix.** One owner rule for technical quantities (suggest: ranges, grids, mils and scales never use a locale group separator; decimal mark by language). Write it into STD-I18N-04 and the README, fix the mockups, add one formatter test.
- **By.** M0 T19. **Owner decision:** yes.

### U10. Greek typography is half specified (Medium)
- **Evidence.** No font file, version, weight list or licence entry in the repository or in any M0 or M1 task; `tokens.py` has `"fonts": []`; mockups load Google Fonts at 400 to 700 while the `banner` style is 800. M1 8 says the bundled font covers Greek Extended: true for Inter, false for JetBrains Mono (0 of 256; 79 of 144 in the Greek block). Under `lang="en"`, CSS upper case keeps the tonos ("ΔΙΑΤΑΓΉ", verified), so Greek user data in an English interface, and the Greek order preview on the Products screen, need their own `lang="el"`; the mockup types that heading in capitals instead.
- **Fix.** M0 task: bundle Inter (variable) and JetBrains Mono as WOFF2 with pinned versions and OFL notices; a unit test that every character in the Greek locale files and glossary has a glyph in each font; a rule that `Localised` text carries a `lang` attribute; the map uses Inter.
- **By.** M0 (fonts, test), M3 (rule). **Owner decision:** no.

### U11. Touch is specified per screen but not as one system contract (Medium)
- **Evidence.** Icon-only tool rails rely on tooltips (`IconButton` guideline: `TooltipTrigger`; mockups: `title`, 10 on Main, including decision-point markers with no other label). React Aria tooltips do not show on touch, which breaks "nothing appears on hover only". No plan sets `touch-action`, page pinch-zoom limits, Chromium's own long-press menu and text selection, the on-screen keyboard over bottom drawers (only M12 mentions it), or hybrid laptops where `hover: hover` is true with a touch screen. M0 spike S-06 proves drag and pinch, not long press.
- **Fix.** One "input contract" section in shared decisions: global CSS per region, visual zoom locked, a labelled mode for tool rails on touch, keyboard-inset handling, long press added to S-06.
- **By.** M0 (S-06), M1. **Owner decision:** no.

### U12. Some approved mockups already disagree with later plans (Medium)
- **Evidence.** Batch mockup: no intervals, spread chip, hatching, assumption hash or convergence chart, all required by M13 8.1. Umpire mockup: fixed factor rows and "Model probability 0.62", "Roll with model"; M10 8.1 renders only declared inputs and says "Resolve with module". Time bar: `aria-label="Play"`, and M7, M9, M12 say "Play or pause", while the Button guideline bans "Play".
- **Fix.** State in `docs/design/README.md` that the plan wins where newer; regenerate these screens at milestone start; settle the transport wording once.
- **By.** M10, M13; wording at M0. **Owner decision:** wording only.

### U13. Paths and copies drift (Low)
- **Evidence.** `.claude/rules/renderer-fsd.md` and plans M3, M4, M7, M9, M11, M12 cite `mockups-generator/` in the project folder; the repository has `docs/design/mockups/`. The project-folder `comps.py` is older than the repository's (switch and menu contrast notes). The rule file does not mention tokens, 44 px or the design system. Local builds show no map art, because pictures are canvas upload ids.
- **Fix.** Point everything at `docs/design/`; add three lines to the rule file; commit the six map images or a fallback.
- **By.** M0. **Owner decision:** no.

## 3. No-regret improvements

- **One UI walker test** (half a day at M1). Port the contrast and 44 px probes into one end-to-end test over the `screens.ts` fixture, in both languages and at the minimum window. It fits test-strategy rule 3 (one walker, not one test per screen) and gives STD-A11Y-02 its missing measurement.
- **Gallery page from M0** (STD-REACT-12 allows it). Reuse the 28 preview definitions, so design system and app components are compared side by side.
- **Greek build of the mockups** (one day). A label dictionary in `common.py`; catches U4-type faults before code exists.
- **Add `color-scheme: dark` and motion tokens** (one hour) when the token file is created.
- **Icon gaps** (two hours): delete, copy, more, drag handle, hidden, information, sort, folder, save, stop, step back, help are needed by M3 to M12 and are not in the 48.
- **Make the checks real gates** (one hour): non-zero exit in `render-check.js`, output folder as an argument, one command in `docs/design/README.md` that runs all checks.

Sources checked online: React Aria releases page and v1.20.0 notes (react-aria.adobe.com/releases), React Aria Tooltip documentation (react-aria.adobe.com/Tooltip), adobe/react-spectrum pull request 8200.
