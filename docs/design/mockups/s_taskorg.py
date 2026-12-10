from scen import *
def wpn(t): return f'<span class="chip mono" style="border-color:#68788d;color:#c9d2de;font-size:10px">{t}</span>'
def build():
    groups=[("Support element","#5aa7ff","PL SGT",[("1st Squad","9",[("A team","TL R · AR LMG · GRN GL · R"),("B team","TL R · AR LMG · GRN GL · R")]),("MG team 1","3",[("Gunner, AG, ammo","MMG · 1,200 rds")]),("MG team 2","3",[("Gunner, AG, ammo","MMG · 1,200 rds")])]),
("Assault element","#ff9f5a","PL",[("2nd Squad","9",[("A team","TL R · AR LMG · GRN GL · R"),("B team","TL R · AR LMG · GRN GL · R")]),("3rd Squad (−)","5",[("A team","TL R · AR LMG · GRN GL · R")])]),
("Security element","#4cc38a","3/B team",[("3rd Sqd, B team","4",[("ORP security, then CASEVAC","TL R · AR LMG · GRN GL · R")])])]
    L=f'<div class="ph"><span>Task organisation</span><button class="btn" style="padding:3px 8px;font-size:11px">Auto from COA 1</button></div><div style="overflow:auto;flex:1;padding:8px 0">'
    for g,c,lead,units in groups:
        L+=f'<div style="margin:4px 10px 10px;border:1px solid #2b3543;border-radius:8px;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;background:#1b222c;border-bottom:2px solid {c}"><span style="font-weight:700;font-size:12.5px">{g}</span><span style="font-size:10.5px;color:#a3afbf">led by {lead}</span></div>'
        for u,n,teams in units:
            L+=f'<div style="padding:6px 10px;border-bottom:1px solid #232c38"><div style="display:flex;justify-content:space-between;font-size:12.5px"><span>{u}</span><span class="mono" style="color:#a3afbf">{n}</span></div>'
            for t,w in teams: L+=f'<div style="display:flex;gap:6px;align-items:center;margin-top:4px;padding-left:10px;flex-wrap:wrap"><span style="font-size:11px;color:#a3afbf;width:78px">{t}</span>{"".join(wpn(x) for x in w.split(" · "))}</div>'
            L+='</div>'
        L+='</div>'
    L+='</div>'
    svg=friendly_graphics()+enemy(dim=True)
    def form(x,y,t): return f'<g transform="translate({x},{y})"><rect x="-26" y="-11" width="52" height="18" rx="9" fill="#151b23" stroke="#5aa7ff"/><text x="0" y="2" font-size="9.5" fill="#fff" text-anchor="middle" font-weight="600">{t}</text></g>'
    svg+=form(240,520,"Wedge · TO")+form(360,370,"File · BO")+form(560,452,"File · BO")+form(730,470,"Line")
    svg+=f'<path d="M296 455l9 15h-18z" fill="#fff" stroke="{FB}" stroke-width="1.6"/>'+lbl(310,468,"RP 1",FB,9.5,w=700)+f'<path d="M700 470l9 15h-18z" fill="#fff" stroke="{FB}" stroke-width="1.6"/>'+lbl(712,500,"RP 2",FB,9.5,w=700)
    svg+=sym(250,545,'f','plt','inf','',s=0.8)
    mp=mapview(svg,extra_html=mapctl())
    legs=[("1","AA LANTERN → CP 2","Platoon","Wedge","Traveling overwatch","420 m","14 min",""),("2","CP 2 → ORP","Platoon","File","Bounding overwatch","330 m","13 min","RP 1"),("3","ORP → SBF 1","Support","File","Traveling overwatch","240 m","9 min","Quiet approach"),("4","ORP → CP 4","Assault","File","Bounding overwatch","360 m","16 min","Danger area: stream"),("5","CP 4 → ASLT PSN","Assault","Line","Bounding overwatch","200 m","10 min","RP 2")]
    rows="".join(f'<tr><td class="mono">{a}</td><td>{b}</td><td>{c}</td><td>{d}</td><td>{e}</td><td class="mono" style="text-align:right">{f}</td><td class="mono" style="text-align:right">{g}</td><td style="color:{"#f2b441" if "Danger" in h else "#a3afbf"}">{h}</td></tr>' for a,b,c,d,e,f,g,h in legs)
    tbl=f'''<div style="height:250px;flex-shrink:0;border-top:1px solid #2b3543;background:#151b23;display:flex;flex-direction:column"><div class="ph" style="padding:8px 14px"><span>Movement legs</span><span style="display:flex;gap:6px;align-items:center;font-size:11px;color:#a3afbf;font-weight:400">Total 62 min at placeholder night speed <button class="btn" style="padding:3px 8px;font-size:11px">{ic("plus",12)}Leg</button></span></div><div style="overflow:auto;flex:1"><table class="t"><thead><tr><th scope="col" style="width:4%">Leg</th><th scope="col" style="width:18%">From → to</th><th scope="col" style="width:10%">Element</th><th scope="col" style="width:9%">Formation</th><th scope="col" style="width:17%">Technique</th><th scope="col" style="width:9%;text-align:right">Distance</th><th scope="col" style="width:8%;text-align:right">Time</th><th scope="col" style="width:25%">Rally points, danger areas</th></tr></thead><tbody>{rows}</tbody></table></div></div>'''
    body=topbar("Troop leading")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,360)}<div style="flex:1;min-width:0;display:flex;flex-direction:column">{mp}{tbl}</div></div>'+statusbar()
    return page("Task organisation and movement",body)
