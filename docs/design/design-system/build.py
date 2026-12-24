import json, os, shutil, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from tokens import tokens, tokens_css
from comps import C

OUT = os.environ.get("OUT_DIR", os.path.join(HERE, "out"))
D = os.path.join(OUT, "project")
shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(D)
def w(p, s):
    fp = os.path.join(D, p); os.makedirs(os.path.dirname(fp), exist_ok=True)
    open(fp, "w").write(s)

icons = json.load(open(os.path.join(HERE, "icons.json")))
w("tokens.json", json.dumps(tokens(), indent=1, ensure_ascii=False))
w("tokens.css", tokens_css())
w("README.md", open(os.path.join(HERE, "README.md")).read())
b = open(os.path.join(HERE, "bundle_src.js")).read().replace("__ICONS__", json.dumps(icons))
assert "</script" not in b.lower() and "<!--" not in b
w("components/bundle.js", b)
w("components/bundle.css", open(os.path.join(HERE, "bundle.css")).read())

# icons and logo as files on disk for upload
A = os.path.join(OUT, "assets")
shutil.rmtree(A, ignore_errors=True); os.makedirs(A + "/Icons"); os.makedirs(A + "/Logos")
for n, p in icons.items():
    open(f"{A}/Icons/{n}.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#c9d2de" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{p.replace("currentColor", "#c9d2de")}</svg>\n')
LOGO = os.path.join(HERE, "..", "logo")
for n in ("mark", "mark-small", "mark-mono", "app-icon", "logo-on-dark", "logo-on-light", "logo-greek-on-dark", "logo-greek-on-light"):
    shutil.copy(os.path.join(LOGO, n + ".svg"), f"{A}/Logos/{n}.svg")
w("assets/Icons/README.md", "# Icons\n\nThe product's own stroke icons: 24px grid, 1.8 stroke, round caps and joins. Files are stored in `ink-2` (#c9d2de) for display on dark grounds; in the app they are inlined with `currentColor` (see the Icon component). Names match `Tactical.Icon` names.\n")
w("assets/Logos/README.md", "# Logos\n\nThe mark is a map sheet folded into an M, with a route to a point. Drawn by `docs/design/logo/build.py`; do not redraw it by hand.\n\n- `mark.svg`: the full mark, 32px and larger.\n- `mark-small.svg`: without the route, below 32px. It stands beside the product name in the top bar at 22px.\n- `mark-mono.svg`: one ink, for print.\n- `app-icon.svg`: on its dark tile, for the application icon only.\n- `logo-on-dark.svg`, `logo-on-light.svg`: with the name; `logo-greek-...` adds the Greek name.\n\nKeep clear space of one panel width (a quarter of the mark) on every side. Do not recolour, tilt or outline the mark, and never place it on the map among unit symbols.\n")

# types
dts = ["import type * as React from 'react';",
"export type IconName = string;",
"export interface IconProps { name: IconName; size?: number; color?: string; strokeWidth?: number; className?: string }",
"export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'default' | 'primary' | 'ghost' | 'danger'; size?: 'md' | 'sm'; selected?: boolean; icon?: IconName; block?: boolean }",
"export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { icon: IconName; label: string; selected?: boolean; size?: number }",
"export interface SegmentedControlProps { options: string[]; label: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; size?: 'md' | 'sm' }",
"export interface SwitchProps { label: string; checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void }",
"export interface SettingRowProps { label: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }",
"export interface CheckboxProps { children: React.ReactNode; defaultChecked?: boolean; disabled?: boolean }",
"export interface RadioGroupProps { name: string; label: string; options: Array<string | { value: string; label: string; sub?: string }>; defaultValue?: string }",
"export interface TextFieldProps { label?: string; defaultValue?: string; placeholder?: string; mono?: boolean; size?: 'md' | 'lg'; emphasis?: boolean; unit?: string; hint?: string; invalid?: boolean; multiline?: boolean; rows?: number; inputMode?: string; id?: string }",
"export interface SliderProps { label: string; min?: number; max?: number; step?: number; defaultValue?: number; format?: (v: number) => string }",
"export interface ChipProps { tone?: 'neutral' | 'warning' | 'success' | 'hostile' | 'friendly'; icon?: IconName | null; mono?: boolean; children: React.ReactNode }",
"export interface CalloutProps { tone?: 'warning' | 'info' | 'danger'; title?: string; children: React.ReactNode }",
"export interface MapNoticeProps { icon?: IconName; children: React.ReactNode }",
"export interface ExportBannerProps { children?: React.ReactNode }",
"export interface PanelSection { title: string; actions?: React.ReactNode; content: React.ReactNode }",
"export interface PanelProps { title?: string; actions?: React.ReactNode; children?: React.ReactNode; sections?: PanelSection[]; side?: 'left' | 'right'; width?: string }",
"export interface CardProps { title?: string; subtitle?: string; actions?: React.ReactNode; children?: React.ReactNode }",
"export interface FloatingPanelProps { className?: string; children?: React.ReactNode }",
"export interface DialogProps { title: string; children?: React.ReactNode; footer?: React.ReactNode; onClose?: () => void; width?: string }",
"export interface MenuItem { label: string; shortcut?: string; submenu?: boolean }",
"export interface MenuProps { items: MenuItem[]; label: string; title?: string; footer?: React.ReactNode; width?: string; defaultActive?: number }",
"export interface TableColumn { key: string; label: string; numeric?: boolean; muted?: boolean; width?: string }",
"export interface TableProps { columns: TableColumn[]; rows: Array<Record<string, React.ReactNode>>; selectedIndex?: number; caption?: string }",
"export interface MeterProps { label: string; value: number; tone?: 'success' | 'warning' | 'info' | 'neutral' | 'danger'; valueText?: string }",
"export interface ProgressBarProps { label: string; value: number; valueText?: string }",
"export interface LogEvent { time: string; kind: string; text: React.ReactNode; tone?: 'fire' | 'danger' | 'warning' | 'info' | 'success' | 'key' | 'neutral' }",
"export interface EventLogProps { events: LogEvent[]; label?: string }",
"export interface LegendItem { label: string; color: string; kind?: 'bar' | 'dash' | 'box' | 'hatch' }",
"export interface LegendProps { items: LegendItem[] }",
"export interface TopBarProps { active?: string; product?: string; exercise?: string; modes?: string[]; saveState?: string }",
"export interface StatusItem { text: string; mono?: boolean; strong?: boolean; icon?: IconName; tone?: 'accent' }",
"export interface StatusBarProps { items?: StatusItem[]; end?: StatusItem[] }",
"export interface TimeBarProps { label?: string; clock?: string; phases?: Array<[string, number, number, string]>; decisionPoints?: Array<[number, string]>; cursor?: number; mode?: 'plan' | 'sim' }",
"export interface MapControlsProps { tilt?: boolean }",
"export interface ToolRailProps { tools?: Array<[IconName, string]>; active?: IconName; label?: string }",
]
names = [c["name"] for c in C]
for n in names:
    dts.append(f"export declare function {n}(props: {n}Props): React.ReactElement;")
dts.append("declare global { interface Window { Tactical: { " + "; ".join(f"{n}: typeof {n}" for n in names) + "; ICON_NAMES: string[] } } }")
w("components/index.d.ts", "\n".join(dts) + "\n")

for c in C:
    js = c["js"].strip()
    root = c["root_class"]
    pv = f'''<!-- @dsCard group="{c['group'].split('@')[0]}" height={c['height']}{(' width=' + c['group'].split('@')[1]) if '@' in c['group'] else ''} -->
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>{c['name']} — preview</title></head>
<body>
<div id="root"{(' class="' + root + '"') if root else ''}></div>
<script>
  var T = window.Tactical, h = React.createElement;
  ReactDOM.createRoot(document.getElementById('root')).render({js});
</script>
</body>
</html>
'''
    w(f"components/{c['name']}/preview.html", pv)
    w(f"components/{c['name']}/README.md", c["readme"].strip() + "\n")

cover = '''<!-- @dsCard height=288 -->
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Miltiadis</title>
<style>
  html, body { margin:0; height:100%; }
  body { background:var(--bg); color:var(--ink); font-family:var(--font-sans); overflow:hidden; }
  .cover { position:relative; height:288px; overflow:hidden; }
  .art { position:absolute; top:0; left:480px; width:480px; height:288px; overflow:hidden; }
  .art svg { display:block; width:480px; height:288px; }
  .amber { fill:var(--accent); }
  .deep { fill:var(--map-friendly); }
  .sel { fill:var(--selected); }
  .blue { fill:var(--info); }
  .red { fill:var(--danger); }
  .blk { rx:var(--radius-md); }
  .sm { rx:var(--radius-xs); }
  .plus { stroke:var(--accent); stroke-width:1.8; stroke-linecap:round; fill:none; }
  .plus.cut { stroke:var(--bg); }
  .words { position:absolute; left:var(--space-20); bottom:var(--space-20); max-width:440px; }
  .name { margin:0; font-size:80px; line-height:.92; font-weight:700; letter-spacing:-.02em; color:var(--ink); }
  .tag { margin:var(--space-8) 0 0 3px; font-size:14px; line-height:20px; color:var(--muted); }
</style>
</head>
<body>
<div class="cover">
<div class="art" aria-hidden="true">
<svg viewBox="0 0 480 288" width="480" height="288">
<!--
  blocks      accent 132x232 slab (the one brand hue, largest) · map-friendly 196x300 bleeding off top, bottom and right (the map's friendly ink) · selected 120x120 (chrome on-state) · info 120x56 · danger 24x24 once (a state colour, kept small) — about 38% of 960x288
  arrangement one tall amber slab with a deep-blue field bleeding off the right edge and two chrome satellites between, bottoms on one line 24px above the edge, gutters space-12
  pattern     a plus grid, from "precise, technical, mono, grid" and the MGRS grid every map carries: 1.8-stroke crosses (the icon stroke) at a 24px pitch (2 x space-12) on the deep field, three cut into the slab
  scales      gutters space-12; pitch 2 x space-12; insets space-20 and space-24; corners radius-md, the danger mark radius-xs
-->
<rect class="amber blk" x="24" y="32" width="132" height="232" rx="6"/>
<rect class="sel blk" x="168" y="80" width="120" height="120" rx="6"/>
<rect class="blue blk" x="168" y="208" width="120" height="56" rx="6"/>
<rect class="red sm" x="264" y="44" width="24" height="24" rx="2"/>
<rect class="deep blk" x="300" y="-6" width="196" height="300" rx="6"/>
<g class="plus">
<path d="M324 30h8M328 26v8M348 30h8M352 26v8M372 30h8M376 26v8M396 30h8M400 26v8M420 30h8M424 26v8M444 30h8M448 26v8"/>
<path d="M324 78h8M328 74v8M348 78h8M352 74v8M372 78h8M376 74v8M396 78h8M400 74v8M420 78h8M424 74v8M444 78h8M448 74v8"/>
<path d="M324 126h8M328 122v8M372 126h8M376 122v8M420 126h8M424 122v8M444 126h8M448 122v8"/>
<path d="M348 174h8M352 170v8M396 174h8M400 170v8M444 174h8M448 170v8"/>
<path d="M324 222h8M328 218v8M420 222h8M424 218v8"/>
</g>
<g class="plus cut"><path d="M52 224h8M56 220v8M76 224h8M80 220v8M52 200h8M56 196v8"/></g>
</svg>
</div>
<div class="words">
<h1 class="name">Miltiadis</h1>
<p class="tag">Plan, rehearse, simulate and review. Offline, on one map.</p>
</div>
</div>
</body>
</html>
'''
w("components/Cover/preview.html", cover)
print("ok", len(names))
