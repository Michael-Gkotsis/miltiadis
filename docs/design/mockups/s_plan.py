from scen import *
PALETTE=[("Boundary",'<path d="M2 12h20" stroke-dasharray="0"/><path d="M10 8v8M14 8v8"/>'),("Phase line",'<path d="M3 4l18 16"/>'),("Objective",'<path d="M5 7c4-5 12-4 15 1s-2 12-8 11-11-7-7-12z"/>'),("Assembly area",'<ellipse cx="12" cy="12" rx="9" ry="6"/>'),("Axis",'<path d="M3 15h13l-2-4 7 5-7 5 2-4H3z"/>'),("Route",'<path d="M3 18c6 0 4-12 10-12h8" stroke-dasharray="3 2"/>'),("Checkpoint",'<circle cx="12" cy="12" r="7"/>'),("Battle position",'<path d="M4 18V7h16v11"/>'),("Engagement area",'<ellipse cx="12" cy="12" rx="9" ry="7" stroke-dasharray="3 2"/>'),("TRP",'<circle cx="12" cy="12" r="4"/><path d="M4 12h16M12 4v16"/>'),("Sector of fire",'<path d="M12 20L5 5M12 20l7-15"/>'),("Obstacle",'<path d="M2 14l3-4 3 4 3-4 3 4 3-4 3 4 3-4"/>'),("FS target",'<path d="M4 12h16M12 4v16"/><circle cx="12" cy="12" r="2"/>'),("Support by fire",'<path d="M6 5l4 4v6l-4 4M10 9h9M10 15h9"/>'),("Rally point",'<path d="M12 4l8 14H4z"/>'),("Danger area",'<rect x="4" y="6" width="16" height="12" stroke-dasharray="3 2"/>')]
def palette():
    cells="".join(f'<button class="btn" style="flex-direction:column;gap:4px;padding:8px 4px;font-size:10.5px;white-space:normal;line-height:1.15;height:62px;justify-content:center;{"background:#2c3a4d;border-color:#f2b441" if n=="Phase line" else ""}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8cc4ff" stroke-width="1.8" aria-hidden="true">{p}</svg>{n}</button>' for n,p in PALETTE)
    return f'<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:4px 12px 10px">{cells}</div>'
def build():
    svg=friendly_graphics()+enemy()+friendly_units()
    svg+=f'<g transform="translate(560,300)"><path d="M0 -9L9 0L0 9L-9 0Z" fill="#f2b441" stroke="#111" stroke-width="1.2"/><text x="13" y="4" font-size="10.5" font-weight="700" class="mlbl" fill="#111">DP1</text></g>'
    svg+=f'<g transform="translate(790,350)"><path d="M0 -9L9 0L0 9L-9 0Z" fill="#f2b441" stroke="#111" stroke-width="1.2"/><text x="13" y="4" font-size="10.5" font-weight="700" class="mlbl" fill="#111">DP2</text></g>'
    svg+=f'<g transform="translate(860,180)"><path d="M-8 0H8M0 -8V8" stroke="#b3261e" stroke-width="2"/><circle r="3" fill="none" stroke="#b3261e" stroke-width="1.5"/></g>'+lbl(868,172,"AB 1001","#b3261e",9.5,w=700)
    mp=mapview(svg,extra_html=toolrail("draw",[("select","Select"),("draw","Draw graphic"),("route","Route"),("ruler","Measure")])+mapctl()+'<div style="position:absolute;left:60px;top:12px;background:#151b23ee;border:1px solid #f2b441;border-radius:6px;padding:6px 10px;font-size:11.5px;color:#f6d79a">Drawing phase line · click to add points, double-click to finish, Esc to cancel</div>')
    L=f'<div class="ph"><span>Graphics</span><span style="font-size:11px;color:#a3afbf;font-weight:400">G</span></div>{palette()}'
    L+=f'<div class="ph" style="border-top:1px solid #2b3543"><span>Phases</span><button class="btn" style="padding:3px 8px;font-size:11px">{ic("plus",12)}Phase</button></div><div style="overflow:auto;flex:1">'
    for n,t,c,s in [("I","Move to ORP","03:30–04:24","#2a4a7a"),("II","Occupy SBF 1","04:24–04:53","#2c5d6e"),("III","Assault OBJ IRON","04:53–05:36","#6a3d2a"),("IV","Consolidate, reorganise","05:36–06:30","#3f4a2a")]:
        L+=f'<div style="display:flex;gap:10px;align-items:center;padding:7px 14px;border-bottom:1px solid #232c38"><span style="width:24px;height:24px;border-radius:5px;background:{s};display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700">{n}</span><div style="flex:1"><div style="font-size:12.5px">{t}</div><div class="mono" style="font-size:10.5px;color:#7d8a9c">{c}</div></div></div>'
    L+='</div>'
    cols=["I · Move to ORP","II · Occupy SBF","III · Assault","IV · Consolidate"]
    M=[("1st Sqd",["Lead, traveling overwatch via CP1–2","Occupy SBF 1, suppress MG","Shift fire on signal (green star)","Overwatch north, LOA"]),
("2nd Sqd",["Follow 1st, ORP security","Move route B to CP4","Assault, left; clear trench","Secure N of OBJ"]),
("3rd Sqd",["Rear security","Follow 2nd to ASLT PSN","Assault, right; clear bunker","Secure E of OBJ"]),
("Wpns Sqd",["With 1st Sqd","MG 1, 2 in SBF; TRP 01, 02","Lift on 2nd Sqd at PL ZINC","Move to OBJ, cover LOA"]),
("PL HQ",["With 2nd Sqd","At SBF; DP1","With assault; DP2","Report, casualty evacuation"]),
("Fires",["—","AB 1001 on call","AB 1001 lift at PL ZINC","Final protective fires on call"]),
("Enemy (ML)",["Observes from OP","Engages SBF at 570 m","Withdraws if 30% losses","Counterattack possible"])]
    trs="".join(f'<tr><th scope="row" style="color:{"#ffb3b3" if u.startswith("Enemy") else "#e6eaf0"};font-weight:600;white-space:nowrap">{u}</th>'+"".join(f'<td style="font-size:11.5px">{c}</td>' for c in cs)+'</tr>' for u,cs in M)
    ths="".join(f'<th scope="col" style="width:21%">{c}</th>' for c in cols)
    sync=f'''<div style="height:268px;flex-shrink:0;border-top:1px solid #2b3543;background:#151b23;display:flex;flex-direction:column"><div class="ph" style="padding:8px 14px"><span>Synchronisation matrix · COA 1</span><span style="display:flex;gap:6px"><span class="chip" style="border-color:#3a4658;color:#c9d2de">Rows: units</span><span class="chip" style="border-color:#3a4658;color:#c9d2de">Columns: phases</span><button class="btn" style="padding:3px 8px;font-size:11px">{ic("print",12)}Print</button></span></div>
<div style="overflow:auto;flex:1"><table class="t"><thead><tr><th scope="col" style="width:16%"><br></th>{ths}</tr></thead><tbody>{trs}</tbody></table></div></div>'''
    R=f'''<div class="ph"><span style="display:flex;gap:8px;align-items:center"><span style="width:12px;height:12px;background:#f2b441;transform:rotate(45deg);display:inline-block"></span>Decision point DP1</span><button class="ib" aria-label="Close">{ic("x",14)}</button></div><div style="overflow:auto;flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:12px;font-size:12px">
<div><div class="lbl" style="margin-bottom:6px">Course of action</div><button class="btn" style="width:100%;justify-content:space-between">COA 1 · Southern envelopment {ic("down",12)}</button></div>
<div><div class="lbl" style="margin-bottom:6px">Trigger (all must be true)</div>
<div style="background:#0d1117;border:1px solid #344152;border-radius:6px;padding:8px;display:flex;flex-direction:column;gap:6px"><div>1st Sqd <b>established</b> in SBF 1</div><div>EN MG team <b>suppressed</b> for 60 s or more</div><div>Time is before <span class="mono">05:00</span></div></div></div>
<div><div class="lbl" style="margin-bottom:6px">If true</div><div style="background:#1b2a1f;border:1px solid #2f5a3a;border-radius:6px;padding:8px">Continue COA 1: assault from ASLT PSN on route B.</div></div>
<div><div class="lbl" style="margin-bottom:6px">If false at 05:00 · branch B1</div><div style="background:#2a1d1d;border:1px solid #5a2f2f;border-radius:6px;padding:8px">3rd Sqd reinforces SBF; 2nd Sqd assaults alone after mortars on AB 1001.</div></div>
<div><div class="lbl" style="margin-bottom:6px">Information needed</div><div style="color:#c9d2de;line-height:1.5">PIR 2: Is the MG position at TRP 01 occupied? Source: 1st Sqd observation.</div></div>
<div style="display:flex;gap:8px;margin-top:auto"><button class="btn">Edit branch B1</button><button class="btn">Show on timeline</button></div></div>'''
    center=f'<div style="flex:1;min-width:0;display:flex;flex-direction:column">{mp}{sync}</div>'
    body=topbar("Plan")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,284)}{center}{panel(R,296,"right")}</div>'+timebar()+statusbar()
    return page("Plan: graphics, phases, sync matrix",body)
