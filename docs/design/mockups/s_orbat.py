from scen import *
def mini(aff,ech,mod,w=34,h=26):
    return f'<svg width="{w}" height="{h}" viewBox="-20 -22 40 34" aria-hidden="true">{sym(0,0,aff,ech,mod)}</svg>'
def node(depth,aff,ech,mod,name,n,sel=False,open_=None,note=""):
    car=ic("down" if open_ else "chev",12) if open_ is not None else '<span style="width:12px;display:inline-block"></span>'
    return f'<div style="display:flex;align-items:center;gap:6px;padding:3px 10px 3px {10+depth*16}px;{"background:#2c3a4d;border-left:2px solid #f2b441" if sel else "border-left:2px solid transparent"}"><span style="color:#7d8a9c">{car}</span>{mini(aff,ech,mod)}<span style="flex:1;font-size:12.5px;{"font-weight:600" if sel else ""}">{name}</span><span style="font-size:10.5px;color:#7d8a9c">{note}</span><span class="mono" style="font-size:11px;color:#a3afbf">{n}</span></div>'
def build():
    tabs="".join(f'<button class="btn" style="padding:4px 9px;font-size:11.5px;{"background:#2c3a4d;border-color:#4a6283" if i==0 else ""}"><span style="width:9px;height:9px;border-radius:2px;background:{c}"></span>{t}</button>' for i,(t,c) in enumerate([("Friendly","#80e0ff"),("Enemy","#ff8080"),("Neutral","#aaffaa"),("Unknown","#ffff80")]))
    T=f'<div class="ph"><span>Order of battle</span><button class="btn" style="padding:3px 8px;font-size:11px">{ic("plus",12)}Add unit</button></div><div style="display:flex;gap:4px;padding:10px;flex-wrap:wrap">{tabs}</div><div style="overflow:auto;flex:1;padding-bottom:10px">'
    T+=node(0,'f','plt','inf','2nd Platoon, B Coy',"34",open_=True)
    T+=node(1,'f','','hq','Platoon HQ',"4",open_=False)
    T+=node(1,'f','sqd','inf','1st Squad',"9",open_=True)
    T+=node(2,'f','team','inf','Alpha team',"4",sel=True)
    T+=node(2,'f','team','inf','Bravo team',"4")
    T+=node(1,'f','sqd','inf','2nd Squad',"9",open_=False)
    T+=node(1,'f','sqd','inf','3rd Squad',"9",open_=False)
    T+=node(1,'f','sqd','wpn','Weapons Squad',"7",open_=True)
    T+=node(2,'f','team','wpn','MG team 1',"3")
    T+=node(2,'f','team','wpn','MG team 2',"3")
    T+=f'<div class="lbl" style="padding:12px 14px 4px">Attached</div>'
    T+=node(1,'f','team','recon','Forward observer team',"2",note="from Coy")
    T+=node(1,'f','team','hq','Medic',"1",note="from Coy")
    T+='</div><div style="padding:10px 14px;border-top:1px solid #2b3543;font-size:11px;color:#a3afbf">Drag to re-parent. Ctrl+D duplicates. The same tree scales to company and battalion.</div>'
    big=f'<svg width="120" height="92" viewBox="-30 -30 60 46" role="img" aria-label="Friendly infantry team symbol">{sym(0,0,"f","team","inf")}</svg>'
    pers=[("Team leader","Rifle (generic)","210 rds","NVG"),("Automatic rifleman","Light MG (generic)","600 rds","NVG"),("Grenadier","Rifle + 40 mm GL (generic)","210 rds, 12 HE","NVG"),("Rifleman","Rifle (generic)","210 rds","NVG")]
    rows="".join(f'<tr><td>{a}</td><td>{b} <span class="chip" style="color:#f2b441;border-color:#5a4a20;font-size:10px">PH</span></td><td class="mono">{c}</td><td>{d}</td><td style="color:#4cc38a">Fit</td></tr>' for a,b,c,d in pers)
    C=f'''<div style="flex:1;min-width:0;overflow:auto;padding:20px 24px;display:flex;flex-direction:column;gap:18px">
<div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><div style="background:#e9e6d8;border-radius:8px;padding:6px 10px">{big}</div>
<div style="flex:1;min-width:240px"><div style="font-size:11px;color:#a3afbf">2nd Platoon › 1st Squad</div><div style="font-size:22px;font-weight:700;margin:2px 0 6px">Alpha team</div>
<div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip" style="border-color:#3a4658;color:#c9d2de">Friendly</span><span class="chip" style="border-color:#3a4658;color:#c9d2de">Team</span><span class="chip" style="border-color:#3a4658;color:#c9d2de">Template: Rifle team (4) v3</span><span class="chip" style="border-color:#3a4658;color:#c9d2de">Designator 1A</span><span class="chip mono" style="border-color:#3a4658;color:#c9d2de">MIL-STD-2525E · SIDC 10031000141211000000</span></div></div>
<div style="display:flex;gap:8px"><button class="btn">Save as template</button><button class="btn">Place on map</button></div></div>
<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">'''+"".join(f'<div style="background:#151b23;border:1px solid #2b3543;border-radius:8px;padding:10px 12px"><div style="font-size:11px;color:#a3afbf">{a}</div><div style="font-size:18px;font-weight:700;margin-top:2px" class="mono">{b}</div><div style="font-size:10.5px;color:#7d8a9c">{c}</div></div>' for a,b,c in [("Personnel","4 / 4","Fit for duty"),("Load per person","24 kg","Fighting load"),("Water","3 L","per person"),("Batteries","36 h","NVG and radio")])+f'''</div>
<section><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-weight:600">Personnel and weapons</span><a href="Capabilities.dc.html" style="font-size:11.5px">Open data tables</a></div>
<div style="background:#151b23;border:1px solid #2b3543;border-radius:8px;overflow-x:auto"><table class="t"><thead><tr><th scope="col" style="width:22%">Role</th><th scope="col" style="width:34%">Weapon</th><th scope="col" style="width:18%">Basic load</th><th scope="col" style="width:12%">Sensor</th><th scope="col" style="width:14%">Status</th></tr></thead><tbody>{rows}</tbody></table></div></section>
<section style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
<div style="background:#151b23;border:1px solid #2b3543;border-radius:8px;padding:12px"><div style="font-weight:600;margin-bottom:8px">Behaviour defaults</div>'''+"".join(f'<div style="display:flex;justify-content:space-between;font-size:12px;padding:4px 0"><span style="color:#a3afbf">{a}</span><span>{b}</span></div>' for a,b in [("Posture","Crouched in movement"),("Rules of engagement","Return fire, then report"),("Battle drill on contact","React to contact v2"),("Command delay","from Data tables · PH")])+f'''</div>
<div style="background:#151b23;border:1px solid #2b3543;border-radius:8px;padding:12px"><div style="font-weight:600;margin-bottom:8px">Echelon aggregation</div><div style="display:flex;align-items:center;gap:10px;font-size:12px;color:#c9d2de">{mini("f","team","inf")}<span>›</span>{mini("f","sqd","inf")}<span>›</span>{mini("f","plt","inf")}</div><div style="font-size:11px;color:#7d8a9c;margin-top:8px">Shown as its squad below 1:15 000 and as the platoon below 1:30 000. Strength and ammunition are summed upward.</div></div></section></div>'''
    tpl=[("f","sqd","inf","Rifle squad (9)","v4 · used 12×"),("f","team","inf","Rifle team (4)","v3 · used 31×"),("f","team","wpn","MG team (3)","v2 · used 8×"),("f","sqd","wpn","Weapons squad (7)","v2"),("f","","hq","Platoon HQ (4)","v1"),("h","sqd","inf","OPFOR motorised rifle squad","fictional doctrine"),("h","team","wpn","OPFOR MG team","fictional doctrine"),("u","team","recon","Unknown observer","")]
    R=f'<div class="ph"><span>Unit templates</span><button class="ib" aria-label="Search templates">{ic("search",14)}</button></div><div style="overflow:auto;flex:1">'+"".join(f'<div style="display:flex;gap:10px;align-items:center;padding:7px 14px;border-bottom:1px solid #232c38">{mini(a,e,m)}<div style="flex:1;min-width:0"><div style="font-size:12.5px">{n}</div><div style="font-size:10.5px;color:#7d8a9c">{s}</div></div><span style="color:#7d8a9c">{ic("chev",12)}</span></div>' for a,e,m,n,s in tpl)+'<div style="padding:12px 14px;font-size:11px;color:#a3afbf">Drag a template onto the tree or the map. Templates reference data tables, so a value changed there updates every unit.</div></div>'
    body=topbar("Forces")+f'<div style="flex:1;display:flex;min-height:0">{panel(T,320)}{C}{panel(R,280,"right")}</div>'+statusbar()
    return page("Order of battle editor",body)
