# Component previews and guidelines. Each entry: name, group, height, preview body JS (rendered into #root), README text.
C = []
def comp(name, group, height, js, readme, root_class="tx-demo", wrap=None):
    C.append(dict(name=name, group=group, height=height, js=js, readme=readme, root_class=root_class))

comp("Icon", "Foundations", 120, """
h('div',{className:'tx-demo',style:{color:'var(--ink-2)',gap:'14px'}}, T.ICON_NAMES.map(function(n){return h('span',{key:n,title:n,style:{display:'inline-flex',flexDirection:'column',alignItems:'center',gap:'4px',width:'56px',fontSize:'9.5px',color:'var(--faint)'}},h(T.Icon,{name:n,size:18}),n)}))
""", """# Icon
The mockups' own 24px stroke icon set (48 glyphs), drawn at 1.8 stroke with round caps and joins in `currentColor`.

**Provide:** `name` (one of the set), optional `size` (default 16) and `color` (a CSS colour; default inherits).

- Sizes in use: 11 to 12 in chips and the status bar, 13 to 15 in buttons and bars, 16 in icon buttons, 17 in the map tool rail, 18 in tables of tools.
- Icons inherit `ink-2` from icon buttons and turn `ink-strong` when the button is on.
- Every icon is `aria-hidden`; the label lives on the button (`IconButton label`).
- Do not mix in another icon family. A missing glyph is drawn in the same grid and stroke and added to the set.
- Military symbols are NOT icons: units and control measures come from mil-sym-ts (MIL-STD-2525E).
""", root_class="")

comp("Button", "Actions", 150, """
h(React.Fragment,null,
 h('div',{className:'tx-demo'}, h(T.Button,{variant:'primary',icon:'play'},'Run 500 times'), h(T.Button,{icon:'export'},'Export'), h(T.Button,{variant:'ghost',icon:'plus'},'Add phase'), h(T.Button,{variant:'danger',size:'sm'},'Delete branch'), h(T.Button,{disabled:true},'Compare (needs 2 COAs)')),
 h('div',{className:'tx-demo',style:{paddingTop:0}}, h(T.Button,{size:'sm'},'Ground truth'), h(T.Button,{size:'sm',selected:true,icon:'check'},'Blue picture'), h(T.Button,{size:'sm'},'Red picture'), h('span',{style:{width:'200px'}},h(T.Button,{variant:'primary',block:true},'Issue order'))))
""", """# Button
A labelled action. `primary` (accent fill, `on-accent` text) at most once per panel or dialog, for the step that moves the plan forward: Run, Issue order, Accept, Import.

**Provide:** children (a verb first, sentence case: "Export", "Run 500 times"), optional `icon` (a name from Icon), `variant` (`default` | `primary` | `ghost` | `danger`), `size` (`md` | `sm`), `selected` (makes it a toggle: `info-soft` fill, `info` border, `aria-pressed`), `block`, `disabled`.

- `md`: 12px text, 6px 10px padding, `radius-md`, `control` fill, `line-control` border. `sm`: 11px, 3px 8px; used in panel headers, view switches and dense rows.
- Every button is at least `size-target-min` (44 by 44px), for mouse and touch alike. `sm` changes text and padding, not height.
- A selected toggle shows a check icon or another non-colour cue as well as the blue fill.
- Disabled buttons say why in the label or a hint ("Compare (needs 2 COAs)"). Never hide a needed action behind hover.
- Wording: planning language. "Run", "Rehearse", "Issue order", never "Play", "Start game", "Level".
- React Aria: build on `Button` / `ToggleButton`; `onPress` covers mouse, touch, pen and keyboard.
""")

comp("IconButton", "Actions", 90, """
h('div',{className:'tx-demo'}, h(T.IconButton,{icon:'undo',label:'Undo (Ctrl+Z)'}), h(T.IconButton,{icon:'redo',label:'Redo (Ctrl+Shift+Z)'}), h(T.IconButton,{icon:'layers',label:'Layers',selected:true}), h(T.IconButton,{icon:'search',label:'Filter',size:14}), h(T.IconButton,{icon:'bookmark',label:'Bookmark',size:14}), h(T.IconButton,{icon:'x',label:'Close',size:14}))
""", """# IconButton
A square, icon-only button for toolbars, panel headers and map controls.

**Provide:** `icon`, `label` (required: it becomes `aria-label` and the tooltip, and names the shortcut, e.g. "Undo (Ctrl+Z)"), optional `selected` and `size` (icon px, default 16).

- Size is `size-control` (44 by 44px) everywhere, panel headers included.
- Off: transparent, `ink-2` icon. On: `selected` fill, `line-selected` border, `ink-strong` icon.
- The label must never be only in a hover tooltip: long-press on touch shows the same tooltip, and the action is also in a menu or a keyboard shortcut.
- React Aria: `Button` or `ToggleButton` with `aria-label`, wrapped in `TooltipTrigger`.
""")

comp("SegmentedControl", "Actions", 100, """
h('div',{className:'tx-demo'}, h(T.SegmentedControl,{label:'Clock',options:['Real time','Turn-based']}), h(T.SegmentedControl,{label:'Adjudication',options:['Manual umpire','Automated','Monte Carlo'],defaultValue:'Automated'}), h(T.SegmentedControl,{label:'Product language',size:'sm',options:['English','Ελληνικά','Both']}))
""", """# SegmentedControl
Two to four mutually exclusive modes shown side by side: clock mode, adjudication mode, product language.

**Provide:** `options` (short strings), `label` (for assistive tech), optional `value` / `defaultValue`, `onChange`, `size`.

- 11.5px text, 44px tall segments (at least 44px wide), 9px side padding, `line-control` border and dividers, `radius-md` outside corners.
- Active segment: `selected` fill, `ink` text. Inactive: transparent, `muted` text.
- More than four options or long labels: use a select instead.
- React Aria: `ToggleButtonGroup` with `selectionMode="single"` and `disallowEmptySelection`, or `RadioGroup`.
""")

comp("Switch", "Inputs", 140, """
h('div',{className:'tx-demo tx-demo--col',style:{width:'300px',padding:'8px 0',background:'var(--surface)'}}, h(T.SettingRow,{label:'Dead ground',sub:'From OP 1 at 1.8 m eye height'},h(T.Switch,{label:'Dead ground',defaultChecked:true})), h(T.SettingRow,{label:'Slope over 30%'},h(T.Switch,{label:'Slope over 30%'})), h(T.SettingRow,{label:'Grid (MGRS)'},h(T.Switch,{label:'Grid (MGRS)',defaultChecked:true})))
""", """# Switch
An on/off setting that takes effect at once: map layers, overlays, analysis options.

**Provide:** `label` (for assistive tech; the visible label sits beside it in a SettingRow), optional `checked` / `defaultChecked`, `onChange`.

- Track 28 by 16px, `radius-pill`. Off: `switch-off` (3.8:1 on surface) with an `ink` thumb on the left. On: `accent` with an `on-accent` thumb on the right. The thumb position, not only the colour, shows the state.
- The visible track is small; its hit area is 44 by 44px and extends to the whole SettingRow.
- If the change needs a confirm or a run, use a Checkbox and a button instead.
- React Aria: `Switch`.
""")

comp("SettingRow", "Inputs", 110, """
h('div',{style:{width:'300px',background:'var(--surface)',padding:'6px 0'}}, h(T.SettingRow,{label:'Viewshed from OP 1',sub:'Radius 1 500 m · DEM 1 m'},h(T.Switch,{label:'Viewshed from OP 1',defaultChecked:true})), h(T.SettingRow,{label:'Opacity'},h('span',{className:'tx-mono',style:{fontSize:'12px'}},'60%')))
""", """# SettingRow
A label, an optional sub-line and one control on the right, used down a side panel.

**Provide:** `label`, optional `sub` (10.5px `faint`: source, unit, scope), and the control as children (Switch, value, small button).

- At least 44px tall, `space-14` side padding; label 12.5px `ink`. The whole row is the hit target for the control.
- Keep sub-lines factual: what the layer is computed from.
""", root_class="")

comp("Checkbox", "Inputs", 130, """
h('div',{className:'tx-demo tx-demo--col',style:{width:'300px'}}, h(T.Checkbox,{defaultChecked:true},'Record steps (map actions and orders)'), h(T.Checkbox,{defaultChecked:true},'Record screen video'), h(T.Checkbox,null,'Narration from microphone'), h(T.Checkbox,{disabled:true},'Rendered video from replay (after run)'))
""", """# Checkbox
Independent options that are applied together by a button: record options, export contents, filters.

**Provide:** children (the label), optional `defaultChecked`, `disabled`.

- 16px box in `accent`, 8px gap, 12px label; the label is part of the hit target, and the row is at least 44px tall.
- React Aria: `Checkbox` and `CheckboxGroup`.
""")

comp("RadioGroup", "Inputs", 150, """
h('div',{className:'tx-demo',style:{width:'340px'}}, h(T.RadioGroup,{name:'opfor',label:'Opposing force',options:[{value:'red',label:'Red cell on this machine',sub:'A second planner gives enemy orders'},{value:'script',label:'Scripted enemy',sub:'Doctrinal template with reactive rules'}]}))
""", """# RadioGroup
One choice from a short list where each option needs a sentence: opposing force mode, import method.

**Provide:** `name`, `label`, `options` (`{value, label, sub}`), optional `defaultValue`.

- Stack vertically; each option has a 12px label and an 11px `muted` sub-line.
- Two to three options with one-word labels: use SegmentedControl.
- React Aria: `RadioGroup` and `Radio`.
""")

comp("TextField", "Inputs", 240, """
h('div',{className:'tx-demo',style:{alignItems:'flex-start',gap:'20px'}},
 h('div',{style:{width:'280px',display:'flex',flexDirection:'column',gap:'12px'}}, h(T.TextField,{label:'Banner text',defaultValue:'[BANNER TEXT] · EXERCISE · FICTIONAL DATA'}), h(T.TextField,{label:'Source',placeholder:'Document, page, date'}), h(T.TextField,{label:'Umpire note',multiline:true,rows:2,defaultValue:'Mortar effect reduced: target in defilade.'})),
 h('div',{style:{width:'260px',display:'flex',flexDirection:'column',gap:'12px'}}, h(T.TextField,{label:'Effective range, area',size:'lg',mono:true,emphasis:true,defaultValue:'800',unit:'m',hint:'Placeholder until a source is named'}), h(T.TextField,{label:'Grid',mono:true,defaultValue:'34T FL 4821 7356'}), h(T.TextField,{label:'Weight for exposure',mono:true,defaultValue:'1,5',invalid:true,hint:'Use a value from 0 to 1'})))
""", """# TextField
Single-line or multi-line text and number entry.

**Provide:** `label` (always visible, 11px `muted` above the field), optional `defaultValue`, `placeholder`, `mono` (numbers, grids, seeds), `size="lg"` (one value being edited: 20px bold mono), `emphasis` (accent border for the value under edit), `unit`, `hint`, `invalid`, `multiline` and `rows`.

- Field: `bg` fill, `line-control` border, `radius-menu-item`, at least 44px tall, 10px side padding, 12px text.
- Numbers follow the interface language: decimal comma and space or dot for thousands in Greek and in European English (`1 500`, `0,35`). Parse what the user types in either form.
- Grid references are MGRS on WGS 84, in mono, with spaces between zone, square and digits.
- An error says what to type, in `danger`, under the field, and the field border turns `danger`.
- React Aria: `TextField`, `NumberField` (locale-aware), `Label`, `FieldError`, `Text slot="description"`.
""")

comp("Slider", "Inputs", 100, """
h('div',{className:'tx-demo',style:{gap:'28px'}}, h(T.Slider,{label:'Exposure weight',defaultValue:70,format:function(v){return (v/100).toFixed(2).replace('.',',')}}), h(T.Slider,{label:'Layer opacity',defaultValue:60,format:function(v){return v+'%'}}))
""", """# Slider
A continuous value where the relative position matters more than the exact number: weights, opacity.

**Provide:** `label`, optional `min`, `max`, `step`, `defaultValue`, `format` (shows the value right of the label).

- Track 4px `track`, filled part `accent`, thumb `ink` with an `accent` ring. The value is always printed: never position only.
- Pair with a NumberField when an exact value is needed. Keyboard arrows change by one step.
- React Aria: `Slider` with `SliderTrack`, `SliderThumb` and `SliderOutput`.
""")

comp("Chip", "Status", 90, """
h('div',{className:'tx-demo'}, h(T.Chip,null,'Moving · crouched'), h(T.Chip,{tone:'warning'},'Placeholder 44'), h(T.Chip,{tone:'success'},'Validated 2'), h(T.Chip,{tone:'hostile'},'OPFOR, fictional'), h(T.Chip,{tone:'friendly'},'COA 1'), h(T.Chip,{mono:true},'v0.3'), h(T.Chip,{tone:'warning'},'Model output, not a prediction'))
""", """# Chip
A short status or tag beside a title or value. Not clickable unless it is inside a Button.

**Provide:** children (one to five words), optional `tone` (`neutral` | `warning` | `success` | `hostile` | `friendly`), `icon` (override; `warning` gets warn and `success` gets check by default), `mono`.

- 11px, 2px 7px padding, `radius-pill`, 1px border in the tone's line colour; no fill.
- `warning` is the data-honesty chip: placeholder values, model output. Show it wherever such values reach a screen or product.
- `hostile` and `friendly` mark sides; text, not colour alone, says which.
""")

comp("Callout", "Status", 170, """
h('div',{className:'tx-demo tx-demo--col',style:{maxWidth:'640px'}}, h(T.Callout,{title:'113 of 115 values are placeholders.'},'Results show how the plan behaves under these assumptions, not what will happen.'), h(T.Callout,{tone:'info'},'Orders given while paused start when you resume.'), h(T.Callout,{tone:'danger'},'Run stopped: the terrain file changed after the run started. The log is marked incomplete.'))
""", """# Callout
A sentence of context placed in the content: data honesty, how a mode works, a stopped run.

**Provide:** children, optional `title` (bold lead), `tone` (`warning` | `info` | `danger`).

- `warning`: `accent-soft` ground, `accent-line` border, `accent-ink` text, warn icon in `accent`. Used for placeholder values and model limits.
- `radius-lg`, 9px 12px padding, 12px text, icon 16px.
- One callout per view. Say what it means for the planner, then what to do.
- Use `role="note"`; a callout that appears after an action uses `role="status"`.
""")

comp("MapNotice", "Status", 80, """
h('div',{className:'tx-demo tx-demo-map',style:{justifyContent:'center',height:'64px'}}, h(T.MapNotice,null,'Paused · give orders, they start when you resume (Space)'))
""", """# MapNotice
A one-line state notice pinned top-centre over the map: paused, rehearsal recording, red cell turn.

**Provide:** children, optional `icon` (default pause).

- `accent-soft` ground, solid `accent` border, `accent-ink` text, `radius-md`, 6px 12px padding.
- Announced through `role="status"`. Never covers the map tool rail or map controls.
""", root_class="")

comp("ExportBanner", "Status", 120, """
h('div',{style:{padding:'14px',background:'var(--bg)'}}, h('div',{style:{background:'var(--paper)',color:'var(--paper-ink)',borderRadius:'4px',overflow:'hidden',boxShadow:'var(--shadow-paper)',maxWidth:'520px'}}, h(T.ExportBanner,null,'[Banner text] · Exercise · Fictional data'), h('div',{style:{padding:'12px 14px',fontSize:'10.5px',lineHeight:'1.45'}}, h('div',{style:{fontWeight:800,fontSize:'12px',marginBottom:'6px'}},'ΔΙΑΤΑΓΗ ΕΠΙΧΕΙΡΗΣΕΩΝ · 2ος Ουλαμός'),'1. Κατάσταση. α. Εχθρός: ομάδα πολυβόλου στο ύψωμα IRON 335.'), h(T.ExportBanner,null,'[Banner text] · Exercise · Fictional data')))
""", """# ExportBanner
The configurable marking at the top and bottom of every exported or printed product (range card, OPORD, overlay, report).

**Provide:** children: the banner text the user set in Products (default "[BANNER TEXT] · EXERCISE · FICTIONAL DATA").

- `accent` fill, `on-accent` text, 10px weight 800, letter spacing 0.12em, uppercase, centred, 3px padding.
- Always both top and bottom, on every page; it cannot be turned off, only its text changed.
- Products are on `paper` with `paper-ink`; never print the dark theme.
""", root_class="")

comp("Panel", "Layout", 330, """
h('div',{style:{display:'flex',height:'320px',background:'var(--bg)'}}, h(T.Panel,{side:'left',width:'300px',sections:[
 {title:'Selected unit',actions:h(T.IconButton,{icon:'x',label:'Close',size:14}),content:h('div',{style:{padding:'12px 14px',display:'flex',flexDirection:'column',gap:'8px'}}, h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center'}},h('b',null,'2nd Squad'),h(T.Chip,null,'Moving · crouched')), h(T.Meter,{label:'Strength',value:89,tone:'success',valueText:'8 / 9'}), h(T.Meter,{label:'Suppression',value:35,tone:'warning',valueText:'35%'}))},
 {title:'Event log',actions:h(React.Fragment,null,h(T.IconButton,{icon:'search',label:'Filter',size:14}),h(T.IconButton,{icon:'bookmark',label:'Bookmark',size:14})),content:h(T.EventLog,{events:[{time:'04:56:40',kind:'Fire',text:'MG 1 fires on EN MG, 570 m · 60 rds',tone:'fire'},{time:'04:57:06',kind:'Effect',text:'2nd Sqd suppressed 35%, 1 wounded',tone:'warning'}]})}]}))
""", """# Panel
A side panel docked left or right of the map, holding one or more titled sections.

**Provide:** `title` and children, or `sections` (`{title, actions, content}`), optional `side` (`left` | `right`), `width`.

- `surface` ground, 1px `line` border on the map side, default width `size-panel` (300px; 320px in Simulate).
- Section header (`.tx-ph`): 44px tall, 13px weight 600, `space-14` left padding, `line` divider below, actions (IconButtons) on the right.
- Scroll the section body, never the header. Every fact shown on the map for a task is also reachable in a panel, table or tree (STD-A11Y-01).
- Panels can be collapsed and resized; widths are remembered per mode.
""", root_class="")

comp("Card", "Layout", 190, """
h('div',{className:'tx-demo',style:{alignItems:'stretch'}}, h('div',{style:{width:'360px'}},h(T.Card,{title:'Time from LD to OBJ IRON',subtitle:'452 runs that reach the objective',actions:h(T.Button,{size:'sm'},'Details')}, h('div',{style:{display:'flex',alignItems:'flex-end',gap:'3px',height:'60px'}},[3,7,12,20,26,22,15,9,5,2].map(function(v,i){return h('span',{key:i,style:{flex:1,height:v*2+'px',background:'var(--chart-1)',borderRadius:'2px 2px 0 0'}})})))), h('div',{style:{width:'240px'}},h(T.Card,{title:'Record options'},h(T.Checkbox,{defaultChecked:true},'Record steps'),h(T.Checkbox,null,'Record screen video'))))
""", """# Card
A bordered block in a workspace page (Analyse, Library, Products, Troop leading): one chart, one form group, one record.

**Provide:** children, optional `title`, `subtitle`, `actions`.

- `surface` ground, `line` border, `radius-xl` (10px), 12px `space-14` padding; title 13px weight 600; subtitle 11px `muted`.
- Grids of cards use a `space-12` gap. No coloured side borders, no shadows on the dark ground.
""")

comp("FloatingPanel", "Layout", 110, """
h('div',{className:'tx-demo tx-demo-map',style:{height:'90px'}}, h(T.FloatingPanel,{className:'tx-demo',children:[h(T.Button,{key:1,size:'sm'},'Ground truth'),h(T.Button,{key:2,size:'sm',selected:true},'Blue picture'),h(T.Button,{key:3,size:'sm'},'Red picture')]}))
""", """# FloatingPanel
The container for anything that floats over the map: tool rail, map controls, view switch, legend.

**Provide:** children, optional `className` for padding and layout.

- `surface-overlay` (93% opaque `surface`), `line` border, `radius-lg`.
- Insets: `space-12` from the map edge. Top-left: tool rail or view switch; top-right: map controls; top-centre: MapNotice; bottom-left: legend.
- Never place floating panels over the area a context menu or a selected unit needs; move them aside, do not stack them.
""", root_class="")

comp("Dialog", "Layout", 300, """
h('div',{style:{padding:'14px',background:'var(--bg)',display:'flex',justifyContent:'center'}}, h(T.Dialog,{title:'Import terrain data',width:'520px',footer:h(React.Fragment,null,h(T.Button,null,'Cancel'),h(T.Button,{variant:'primary'},'Import 2 files'))}, h(T.Table,{columns:[{key:'f',label:'File'},{key:'t',label:'Type'},{key:'r',label:'Resolution',numeric:true}],rows:[{f:'iron_dtm.tif',t:'DTM · GeoTIFF',r:'1 m'},{f:'iron_dsm.tif',t:'DSM · GeoTIFF',r:'1 m'}]}), h(T.Callout,{tone:'info'},'Files stay on this computer. Nothing is uploaded.')))
""", """# Dialog
A modal task that must finish or be cancelled before work continues: import, export, confirm a destructive step.

**Provide:** `title`, children, `footer` (buttons, primary last on the right), `onClose`.

- `surface` ground, `line-control` border, `radius-2xl` (12px), `shadow-dialog`; header like a panel header with a Close IconButton; body padding 16px 20px.
- Focus moves into the dialog, is trapped, and returns to the trigger on close. Escape closes unless work would be lost.
- Not for messages: use Callout, MapNotice or a status line.
- React Aria: `Modal` + `Dialog` + `Heading slot="title"`.
""", root_class="")

comp("Menu", "Actions", 430, """
h('div',{className:'tx-demo tx-demo-map',style:{alignItems:'flex-start',height:'410px'}}, h(T.Menu,{label:'Orders for 2nd Squad',title:'2nd Squad · right-click or long-press',defaultActive:3,items:[{label:'Move to…',shortcut:'M'},{label:'Attack by fire',shortcut:'F'},{label:'Assault',shortcut:'A'},{label:'Battle drill',submenu:true},{label:'Change formation',submenu:true},{label:'Change posture',submenu:true},{label:'Halt',shortcut:'H'}],footer:'Takes effect after a command delay of about 45 s (placeholder)'}), h('div',{style:{marginTop:'120px'}},h(T.Menu,{label:'Battle drill',width:'190px',defaultActive:0,items:[{label:'React to contact'},{label:'Break contact'},{label:'Squad attack'},{label:'Knock out bunker'}]})))
""", """# Menu
The context menu for a unit, graphic or map point: orders, edits, measurements.

**Provide:** `items` (`{label, shortcut, submenu}`), `label`, optional `title` (who it is for and how it was opened), `footer` (a consequence, such as command delay), `width`.

- Opened by right-click OR long-press (500 ms) OR the Menu key / Shift+F10. Same menu for all three.
- `surface`, `line-control` border, `radius-lg`, `shadow-menu`, 4px padding, width `size-menu` (220px).
- Rows are `size-control` (44px) tall, 12.5px text, `radius-menu-item`; highlighted row `selected`. Shortcuts and submenu chevrons in `faint`, `muted` on the highlighted row.
- Submenus open to the side on hover, tap or Right arrow; never hover-only.
- React Aria: `MenuTrigger` with `useLongPress`, `Menu`, `MenuItem`, `SubmenuTrigger`, `Keyboard`.
""", root_class="")

comp("Table", "Data", 200, """
h('div',{style:{padding:'14px',background:'var(--surface)'}}, h(T.Table,{caption:'Synchronisation',selectedIndex:1,columns:[{key:'w',label:'Who'},{key:'s',label:'Side'},{key:'lead',label:'Lead',numeric:true},{key:'u',label:'Source',muted:true}],rows:[{w:'SBF 1 · EN OP',s:h('span',{style:{color:'var(--hostile-ink-2)'}},'Red'),lead:'1:40',u:'Run 41872'},{w:'1st Sqd · EN MG',s:h('span',{style:{color:'var(--info-ink)'}},'Blue'),lead:'0:50',u:'Run 41872'},{w:'Mortar AB 1001',s:h('span',{style:{color:'var(--info-ink)'}},'Blue'),lead:'0:25',u:'Placeholder'}]}))
""", """# Table
Rows of comparable records: capabilities, synchronisation matrix, COA comparison, run results.

**Provide:** `columns` (`{key, label, numeric, muted, width}`), `rows`, optional `selectedIndex`, `caption`.

- 12px cells, 6px 8px padding; headers 11px weight 600 `muted` over a `line` rule; row dividers `line-subtle`.
- Numbers in mono, right-aligned, with units in the header ("Range (m)"). Selected row: `row-selected`.
- Side columns name the side in words (Blue, Red) in `info-ink` / `hostile-ink-2`.
- Over 100 rows: virtualise. Sorting and column resizing come from the library, not hand-written.
- React Aria: `Table`, `TableHeader`, `Column`, `Row`, `Cell`, `ResizableTableContainer`, `Virtualizer`.
""", root_class="")

comp("Meter", "Data", 150, """
h('div',{className:'tx-demo tx-demo--col',style:{width:'300px'}}, h(T.Meter,{label:'Strength',value:89,tone:'success',valueText:'8 / 9'}), h(T.Meter,{label:'Suppression',value:35,tone:'warning',valueText:'35%'}), h(T.Meter,{label:'Morale',value:70,tone:'info',valueText:'Steady'}), h(T.Meter,{label:'Ammunition',value:82,tone:'neutral',valueText:'82%'}))
""", """# Meter
A labelled bar for a unit's state: strength, suppression, morale, ammunition, fuel.

**Provide:** `label`, `value` (0 to 100), `tone` (`success` strength, `warning` suppression, `info` morale, `neutral` supply), `valueText` (what to read out: "8 / 9", "Steady").

- Label 84px `muted`; track 6px `track`, `radius-sm`; value 44px mono right-aligned. The value is always written, so colour is never the only signal.
- On the map the same state is two 4px bars under the symbol (strength `success`, suppression `accent`).
- React Aria: `Meter`.
""")

comp("ProgressBar", "Data", 150, """
h('div',{className:'tx-demo tx-demo--col',style:{width:'340px',background:'var(--surface)'}}, h(T.ProgressBar,{label:'Hardware probe',value:0,valueText:'About 8:00 left · keep the laptop plugged in'}), h(T.ProgressBar,{label:'Hardware probe',value:71,valueText:'About 2:20 left · keep the laptop plugged in'}), h(T.ProgressBar,{label:'Export',value:100}))
""", """# ProgressBar
How far an operation that takes a while has come: the hardware probe, an import, a batch of runs.

**Provide:** `label` (names it for assistive tech; the surface shows its own heading), `value` (0 to 100), optional `valueText` (written under the bar and read out in place of the percentage: "About 2:20 left").

- Track `size-progress-track` (6px) `track`, `radius-sm`; fill `accent`. 8px to the text under it: 11px mono `muted`.
- Say under the bar what is left or what the planner must do, so the bar is never the only signal.
- A value in a range that is not progress (strength, suppression) is a Meter.
- Not focusable. No animation that runs on its own.
- React Aria: `ProgressBar`.
""")

comp("EventLog", "Data", 240, """
h('div',{style:{width:'340px',background:'var(--surface)'}}, h(T.EventLog,{events:[{time:'04:56:40',kind:'Fire',text:'MG 1 fires on EN MG, 570 m · 60 rds',tone:'fire'},{time:'04:56:52',kind:'Detect',text:'2nd Sqd detected by EN MG (Blue does not know)',tone:'danger'},{time:'04:57:06',kind:'Effect',text:'2nd Sqd suppressed 35%, 1 wounded',tone:'warning'},{time:'04:57:20',kind:'Order',text:'PL: mortars on AB 1001 · delay 1:30',tone:'info'},{time:'04:58:00',kind:'Key',text:'Decision point DP2 reached',tone:'warning'}]}))
""", """# EventLog
The time-ordered list of what happened in a run, rehearsal or replay.

**Provide:** `events` (`{time, kind, text, tone}`), optional `label`.

- Row: time (10.5px mono `faint`, 54px), 6px dot in the event's tone, kind (10.5px `muted`) then the text (12px).
- Tones: `fire` fires, `danger` hostile detections, `warning` effects and decision points, `info` friendly orders and detections, `key` key moments.
- The kind word carries the meaning; the dot only helps scanning. New events are announced politely, at most once a second.
- Virtualised; selecting a row moves the time cursor.
""", root_class="")

comp("Legend", "Map", 90, """
h('div',{className:'tx-demo tx-demo-map',style:{height:'64px'}}, h(T.Legend,{items:[{label:'Strength',color:'var(--success)'},{label:'Suppression',color:'var(--accent)'},{label:'Fire',kind:'dash',color:'var(--fire)'},{label:'Dead ground',kind:'hatch',color:'#3c5a9a'},{label:'Direct fire',kind:'box',color:'var(--chart-1)'}]}))
""", """# Legend
A key for what the colours and patterns on the map or a chart mean.

**Provide:** `items` (`{label, color, kind}`; kind `bar` | `dash` | `box` | `hatch`).

- Floating card, 10.5px `ink-2` text, 12px gap. Bottom-left of the map; under the title of a chart.
- Every overlay that uses colour has a legend entry while it is visible.
""", root_class="")

comp("TopBar", "Shell@1440", 70, """
h(T.TopBar,{active:'Simulate'})
""", """# TopBar
The app header: identity and exercise, the ten mode tabs, language, undo and redo, save state and Export.

**Provide:** optional `active` (mode), `product` (default "Miltiadis"), `exercise`, `modes`, `saveState`.

- `size-topbar` (48px, to hold 44px controls; the mockups drew 44px), `chrome` ground, `line` divider. Tabs 12.5px weight 500 `muted`; active tab `ink-strong` with a 2px `accent` underline.
- Modes in order: Terrain, Analysis, Forces, Plan, Troop leading, Rehearse, Simulate, Review, Analyse, Library. Greek labels must fit; tabs scroll, never wrap.
- EN / ΕΛ switch is always visible. Save state: "Saved" with a check, "Saving…", or "Not saved" with a warn icon.
- React Aria: `Tabs` with `TabList` (links), `ToggleButtonGroup` for language.
""", root_class="")

comp("StatusBar", "Shell@1440", 60, """
h(T.StatusBar,null)
""", """# StatusBar
The bottom line of the shell: cursor position, terrain readouts, scale, offline state, data honesty.

**Provide:** optional `items` and `end` (`{text, mono, strong, icon, tone}`).

- `size-statusbar` (28px), `chrome`, 11px `muted`, 18px gaps. MGRS at the cursor in mono `ink`.
- Always shows "Offline · no network" and, when any are in use, the count of placeholder values in `accent` with a warn icon.
""", root_class="")

comp("TimeBar", "Shell@1440", 80, """
h(T.TimeBar,null)
""", """# TimeBar
The plan or simulation clock under the map: play, step, current time, phases, decision points and a draggable cursor.

**Provide:** optional `label` (H-hour relative time), `clock` (absolute time and speed), `phases` (`[name, start, end, token]` as fractions), `decisionPoints` (`[at, name]`), `cursor`, `mode` (`plan` | `sim`).

- `size-timebar` (58px), `timebar` ground. Phases are `phase-1` to `phase-4` bands with 10.5px `ink` names; decision points are `accent` diamonds; the cursor is a 2px `ink-strong` line with a handle.
- Space plays or pauses; arrow keys step; the cursor is dragged, tapped or set from the event log. Ticks in 10px mono `faint`.
- The right-hand label says "Plan time" or "Sim time" so the two are never confused.
- React Aria: `Slider` for the cursor, `Button` for play and step.
""", root_class="")

comp("MapControls", "Map", 130, """
h('div',{className:'tx-demo tx-demo-map',style:{justifyContent:'flex-end',height:'110px'}}, h(T.MapControls,null))
""", """# MapControls
Zoom, north and tilt, stacked top-right on the map.

**Provide:** optional `tilt` (initial state).

- Two FloatingPanels of IconButtons, `space-6` apart, 2px padding. Tilt is a toggle (on: `selected`).
- Every gesture has a button: pinch = zoom buttons, two-finger rotate = drag the compass, two-finger tilt = tilt toggle (SC 2.5.1).
""", root_class="")

comp("ToolRail", "Map", 300, """
h('div',{className:'tx-demo tx-demo-map',style:{alignItems:'flex-start',height:'290px'}}, h(T.ToolRail,{active:'viewshed'}))
""", """# ToolRail
The vertical tool palette top-left on the map for the current mode: select, measure, bearing, area, profile, range rings, line of sight; drawing tools in Plan.

**Provide:** optional `tools` (`[icon, label]`), `active`, `label`.

- FloatingPanel, 3px padding, 2px gaps, 17px icons; the active tool is `selected`.
- Escape returns to Select. Each tool has a single-letter shortcut shown in its label.
- React Aria: `Toolbar` with `ToggleButtonGroup` (single selection).
""", root_class="")
