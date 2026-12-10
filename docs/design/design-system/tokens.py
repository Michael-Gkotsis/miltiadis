"""Token source for the Tactical design system. Values are copied from the mockup generator (common.py and s_*.py)."""
import json

C = [
 # name, value, usage
 ("bg", "#0d1117", "App ground behind everything; also the fill of text inputs and the export preview ground."),
 ("chrome", "#10151c", "Top bar and status bar."),
 ("timebar", "#121820", "Time bar and run bar strips under the map."),
 ("surface", "#151b23", "Panels, cards, menus, dialogs. The main surface for text."),
 ("surface-overlay", "#151b23ee", "Floating cards over the map (tool rail, map controls, legend, view switch). 93% opaque so the map reads through the edge."),
 ("surface-raised", "#1b222c", "Insets inside a panel: quoted guidance, progress tracks, small swatch beds."),
 ("control", "#222b37", "Default button fill."),
 ("selected", "#2c3a4d", "Selected state: active icon button, active segment, highlighted menu row, active language."),
 ("row-selected", "#1f2a38", "Selected table row background."),
 ("track", "#2f3a48", "Slider and meter tracks (the fill carries the value)."),
 ("switch-off", "#68788d", "Track of a switch in the off state: 3.8:1 on surface, so the control boundary meets 3:1. The off thumb is ink (3.7:1 on this track)."),
 ("line", "#2b3543", "Panel, bar and card borders; panel header divider. Decorative only (1.4:1 on surface)."),
 ("line-subtle", "#232c38", "Row dividers inside tables and lists."),
 ("line-control", "#68788d", "Button, input, segmented control, menu and dialog borders. Meets the 3:1 control-boundary floor on bg, chrome, surface, surface-raised and control (3.2:1 or better)."),
 ("line-chip", "#3a4658", "Neutral chip border."),
 ("line-selected", "#4a6283", "Border of a selected icon button."),
 ("ink", "#e6eaf0", "Primary text on bg, chrome, surface, surface-raised, control and selected (9.6:1 or better)."),
 ("ink-strong", "#ffffff", "Emphasised values: current time, active tab, seed and model numbers in the run bar."),
 ("ink-2", "#c9d2de", "Secondary text and icon colour on every surface (7.5:1 or better): icon buttons, legend text, project path."),
 ("muted", "#a3afbf", "Labels, table headers, inactive tabs and segments, metadata, on every surface (5.2:1 or better)."),
 ("faint", "#7d8a9c", "Timestamps, keyboard shortcuts, separators, axis ticks. Only on bg, chrome, surface, surface-raised and hostile-soft-2 (4.5:1 or better). On control, selected, row-selected and tinted fills (info-soft, hostile-soft, accent-soft) use muted instead."),
 ("accent", "#f2b441", "The one brand hue: primary button, active tab underline, focus ring, decision points, switch on, logo, warnings. 9.4:1 on surface."),
 ("on-accent", "#14110a", "Text and icons on an accent fill (10.2:1)."),
 ("accent-soft", "#2a2312", "Ground of warning callouts, the paused notice and placeholder chips."),
 ("accent-line", "#5a4a20", "Border of warning callouts and placeholder chips."),
 ("accent-ink", "#f6d79a", "Text on accent-soft (11.2:1)."),
 ("info", "#5aa7ff", "Friendly-side information: selected view toggle border, morale meter, order events. 6.9:1 on surface."),
 ("info-soft", "#1f3556", "Ground of a selected view toggle (Blue picture, Plan overlay)."),
 ("info-ink", "#9cc2ff", "Blue-side text: COA 1 column heads, THEN in rules, Blue lead times. 9.5:1 on surface."),
 ("link", "#8cc4ff", "Links on any surface."),
 ("link-hover", "#b9dcff", "Link hover, inside @media (hover: hover)."),
 ("success", "#4cc38a", "Saved, validated, strength meter, comms restored. Always with a check icon or a word."),
 ("success-line", "#245a40", "Border of a validated chip."),
 ("success-soft", "#1b2a1f", "Ground of an 'if true' branch card."),
 ("success-line-2", "#2f5a3a", "Border of an 'if true' branch card."),
 ("danger", "#ff7474", "Hostile detections and errors as text or dots. 6.6:1 on surface. Always with an icon or a word."),
 ("hostile-ink", "#ff8f8f", "Red-side text: WHEN in rules, enemy COA labels, OPFOR chips. 7.9:1 on surface."),
 ("hostile-ink-2", "#ffb3b3", "Red-side column heads and enemy template chips."),
 ("hostile-soft", "#3a1f22", "Ground of a selected enemy COA button."),
 ("hostile-soft-2", "#2a1d1f", "Ground of a selected enemy row; also branch cards."),
 ("hostile-line", "#5a2f2f", "Border of OPFOR chips and branch cards."),
 ("hostile-soft-3", "#2a1d1d", "Ground of an 'if false' branch card."),
 ("hostile-line-2", "#7a3a3a", "Border of enemy template chips."),
 ("hostile-icon", "#ff5c5c", "Icons inside OPFOR chips."),
 ("pending", "#4a5566", "Ring of a step not done yet in checklists (troop leading, products)."),
 ("surface-sunken", "#0f141b", "Detail pane beside a list (umpire adjudication pane)."),
 ("workspace", "#2a2f36", "Backdrop behind paper previews of products."),
 ("fire", "#ff9f1a", "Direct fire lines on the map and fire events in the log."),
 ("key-event", "#c084fc", "Key moments on the review timeline (first contact). 6.6:1 on surface."),
 ("chart-1", "#338ced", "First data series: direct fire, values under the threshold."),
 ("chart-2", "#e76624", "Second data series: indirect fire, values over the threshold."),
 ("chart-1-light", "#86b6f0", "Lighter step of chart-1 in stacked bars (seized late)."),
 ("chart-neutral", "#8a96a8", "Neutral series in stacked bars (not seized)."),
 ("chart-relief", "#6b5a3e", "Ground fill of terrain profiles (55% opacity)."),
 ("chart-relief-line", "#c9a878", "Ground line of terrain profiles."),
 ("task-assault", "#ff9f5a", "Assault element in task organisation and fire plans."),
 ("phase-1", "#2a4a7a", "Time bar phase I (move). Text on it is ink."),
 ("phase-2", "#2c5d6e", "Time bar phase II (occupy)."),
 ("phase-3", "#6a3d2a", "Time bar phase III (assault)."),
 ("phase-4", "#3f4a2a", "Time bar phase IV (consolidate)."),
 ("map-ground", "#d8d4c2", "Placeholder ground before tiles load."),
 ("map-grid", "#20324a", "MGRS grid lines and labels on the map (8.7:1 on map-ground)."),
 ("map-friendly", "#1a3f9a", "Friendly control measures on the map: phase lines, objectives, routes, axes."),
 ("map-hostile", "#c0182a", "Hostile control measures and fires on the map (4.2:1 on map-ground: graphics only)."),
 ("map-hostile-ink", "#7a1020", "Hostile labels on the map (7.3:1 on map-ground)."),
 ("map-alert", "#b3261e", "Fire support targets and the alert tag on the map."),
 ("map-key-terrain", "#7a2fb0", "Key terrain outlines and range circles on the map."),
 ("map-key-terrain-ink", "#5d1f8a", "Key terrain labels (K1, K2) on the map."),
 ("map-avenue", "#2f6b2f", "Avenues of approach on the map."),
 ("map-dead-ground", "#3c5a9a", "Dead ground hatching on the map and in legends."),
 ("map-viewshed", "#e6463c", "Visible area overlay (60% opacity) and its legend swatch."),
 ("map-hazard", "#e07a00", "Danger areas and hazards on the map."),
 ("map-hazard-ink", "#b35f00", "Danger area labels on the map."),
 ("map-planning-ink", "#7a5200", "Amber labels on the map: terrain footprints, rehearsal markers."),
 ("map-actual-ink", "#9a5200", "Labels of actual tracks in review, beside planned ones."),
 ("map-note", "#fff8d6", "Sticky notes placed on the map in rehearsal (text paper-ink)."),
 ("map-chip", "#e9e6d8", "Light chips drawn on the map (symbol previews in forces)."),
 ("map-halo", "#ffffff", "Halo stroke (3px) behind every map label."),
 ("frame-friend", "#80e0ff", "MIL-STD-2525 friend frame fill. Drawn by mil-sym-ts; listed for legends."),
 ("frame-hostile", "#ff8080", "MIL-STD-2525 hostile frame fill."),
 ("frame-neutral", "#aaffaa", "MIL-STD-2525 neutral frame fill."),
 ("frame-unknown", "#ffff80", "MIL-STD-2525 unknown frame fill."),
 ("paper", "#fbfaf6", "Ground of exported and printed products (range card, OPORD)."),
 ("paper-ink", "#111111", "Text on paper (18:1)."),
]

TYPE = {
 "fonts": [],
 "families": {
   "sans": "Inter, system-ui, \"Segoe UI\", sans-serif",
   "mono": "\"JetBrains Mono\", ui-monospace, Consolas, monospace",
 },
 "groups": [
  {"name": "Interface", "family": "sans", "styles": [
    {"name": "heading", "fontSize": "20px", "lineHeight": "26px", "fontWeight": 700, "sample": "Mission analysis", "usage": "Page and product titles inside a workspace (TLP step, tactic name)."},
    {"name": "title", "fontSize": "13px", "lineHeight": "18px", "fontWeight": 600, "sample": "Selected unit", "usage": "Panel headers, card titles, dialog titles, run bar scenario name."},
    {"name": "body", "fontSize": "13px", "lineHeight": "18px", "fontWeight": 400, "sample": "Order: move to ASLT PSN, route B", "usage": "Default text of the app."},
    {"name": "tab", "fontSize": "12.5px", "lineHeight": "16px", "fontWeight": 500, "sample": "Simulate", "usage": "Mode tabs in the top bar; menu items; setting row labels."},
    {"name": "control", "fontSize": "12px", "lineHeight": "16px", "fontWeight": 400, "sample": "Export", "usage": "Buttons, inputs, table cells, event log text."},
    {"name": "small", "fontSize": "11.5px", "lineHeight": "16px", "fontWeight": 400, "sample": "Moving · crouched", "usage": "Segmented controls, meter labels, compact buttons, run bar metadata."},
    {"name": "caption", "fontSize": "11px", "lineHeight": "14px", "fontWeight": 400, "sample": "Attack · platoon · v3", "usage": "Chips, status bar, table headers, breadcrumbs and secondary lines."},
    {"name": "label", "fontSize": "10.5px", "lineHeight": "14px", "fontWeight": 600, "letterSpacing": "0.08em", "sample": "BANNER ON EVERY EXPORT", "usage": "Uppercase section labels (.lbl). Set text-transform: uppercase in CSS; write the string in sentence case so Greek keeps its accents in the source."},
    {"name": "micro", "fontSize": "10px", "lineHeight": "12px", "fontWeight": 400, "sample": "Plan time", "usage": "Time bar ticks and phase captions. Never for sentences."},
    {"name": "banner", "fontSize": "10px", "lineHeight": "14px", "fontWeight": 800, "letterSpacing": "0.12em", "sample": "[BANNER TEXT] · EXERCISE", "usage": "The export and print banner only."},
  ]},
  {"name": "Data", "family": "mono", "styles": [
    {"name": "mono-value", "fontSize": "20px", "lineHeight": "26px", "fontWeight": 700, "sample": "800", "usage": "A single value being edited (capability value, weight)."},
    {"name": "mono-time", "fontSize": "13px", "lineHeight": "16px", "fontWeight": 500, "sample": "H−00:08", "usage": "The current time in the time bar."},
    {"name": "mono", "fontSize": "12px", "lineHeight": "16px", "fontWeight": 400, "sample": "34T FL 48213 73562", "usage": "Numbers in tables, MGRS, seeds, model versions, ranges."},
    {"name": "mono-small", "fontSize": "11px", "lineHeight": "14px", "fontWeight": 400, "sample": "Elev 287 m", "usage": "Status bar readouts."},
    {"name": "mono-tick", "fontSize": "10.5px", "lineHeight": "14px", "fontWeight": 400, "sample": "04:56:40", "usage": "Event log timestamps; map grid labels at 9.5px."},
  ]},
 ],
}

SPACE = [
 ("space-2", "2px", "Hairline gaps: icon button stacks, chip insets."),
 ("space-3", "3px", "Tool rail padding, gaps inside segmented groups."),
 ("space-4", "4px", "Menu padding, icon-to-label in dense rows."),
 ("space-5", "5px", "Chip icon gap, legend swatch gap."),
 ("space-6", "6px", "Button icon gap, stacked map controls, small row gaps."),
 ("space-8", "8px", "The common gap between controls and list items."),
 ("space-10", "10px", "Button horizontal padding, menu row padding, callout gap."),
 ("space-12", "12px", "Map overlay inset from the map edge; card grid gap; status bar side padding."),
 ("space-14", "14px", "Panel side padding and top bar gaps."),
 ("space-16", "16px", "Workspace content padding (top)."),
 ("space-18", "18px", "Status bar item gap."),
 ("space-20", "20px", "Workspace content padding (sides), dialog body padding."),
]

RADIUS = [
 ("radius-xs", "2px", "Legend swatches, progress fills, small marks."),
 ("radius-sm", "3px", "Meters and tracks."),
 ("radius-menu-item", "5px", "Menu rows and compact inputs."),
 ("radius-md", "6px", "Buttons, icon buttons, inputs, segmented controls, the paused notice."),
 ("radius-lg", "8px", "Floating map cards, menus, callouts."),
 ("radius-xl", "10px", "Cards in workspace pages."),
 ("radius-2xl", "12px", "Dialogs."),
 ("radius-pill", "999px", "Chips, switch track and thumb."),
]

SIZE = [
 ("size-target-min", "44px", "Minimum width and height of every interactive element, for mouse and touch alike (STD-A11Y-02; Michael, 10/12/2026). A component test measures it."),
 ("size-control", "44px", "Height of icon buttons, menu rows, segmented items and toolbar controls. Equal to size-target-min; never set lower."),
 ("size-topbar", "48px", "Top bar height: 44px controls plus borders (the mockups drew 44px)."),
 ("size-runbar", "46px", "Run bar height (simulation controls)."),
 ("size-timebar", "58px", "Time bar height."),
 ("size-statusbar", "28px", "Status bar height."),
 ("size-panel", "300px", "Default side panel width (320px for the simulation panel)."),
 ("size-menu", "220px", "Context menu width."),
 ("size-focus-ring", "2px", "Focus ring width; offset 2px."),
]

SHADOW = [
 ("shadow-menu", "0 10px 30px #00000088", "Context menus and popovers."),
 ("shadow-dialog", "0 20px 60px #00000099", "Dialogs."),
 ("shadow-paper", "0 8px 30px #00000088", "Paper previews of exported products."),
]

MOTION_NOTE = None

def tokens():
    return {
      "name": "Miltiadis", "version": 1,
      "color": {"themes": [{"id": "dark", "name": "Dark"}],
                "tokens": [{"name": n, "value": v, "usage": u} for n, v, u in C]},
      "type": TYPE,
      "spacing": {"tokens": [{"name": n, "value": v, "usage": u} for n, v, u in SPACE]},
      "radius": {"tokens": [{"name": n, "value": v, "usage": u} for n, v, u in RADIUS]},
      "shadow": {"tokens": [{"name": n, "value": v, "usage": u} for n, v, u in SHADOW]},
      "size": {"note": "Fixed layout sizes from the mockups.", "tokens": [{"name": n, "value": v, "usage": u} for n, v, u in SIZE]},
    }

def tokens_css():
    o = ["/* Miltiadis — generated from tokens.json */", ':root, [data-theme="dark"] {']
    o += [f"  --{n}: {v};" for n, v, _ in C]
    o += [f"  --{n}: {v};" for n, v, _ in SHADOW]
    o.append("}")
    o.append(":root {")
    o += [f"  --{n}: {v};" for n, v, _ in SPACE + RADIUS + SIZE]
    for k, v in TYPE["families"].items():
        o.append(f"  --font-{k}: {v};")
    o.append("}")
    for g in TYPE["groups"]:
        fam = g["family"]
        for s in g["styles"]:
            ls = f" letter-spacing: {s['letterSpacing']};" if "letterSpacing" in s else ""
            o.append(f".{s['name']} {{ font-family: var(--font-{fam}); font-size: {s['fontSize']}; line-height: {s['lineHeight']}; font-weight: {s['fontWeight']};{ls} }}")
    return "\n".join(o) + "\n"
