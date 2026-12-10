from scen import *
from s_sim import runbar
def build():
    svg=friendly_graphics(full=False)+route(ASSAULT)+enemy()
    for x,y,e,m,l in [(468,240,'sqd','inf','1'),(478,276,'team','wpn','W1'),(452,212,'team','wpn','W2'),(660,445,'sqd','inf','2'),(690,470,'sqd','inf','3')]: svg+=sym(x,y,'f',e,m,l,sel=(l=='W1'))
    svg+=f'<path d="M478,276 L800,285" stroke="#f2b441" stroke-width="3"/>'+lbl(600,272,"Action: 570 m","#7a5200",10,w=700)
    mp=mapview(svg,extra_html=mapctl())
    def stage(n,t,who,body,state):
        col={"now":"#f2b441","next":"#3a4658","done":"#4cc38a"}[state]
        return f'<div style="border:1px solid {col if state!="next" else "#2b3543"};border-radius:10px;background:#151b23;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#1b222c"><span style="font-weight:700">{n} · {t}</span><span style="font-size:11px;color:#a3afbf">{who}</span></div><div style="padding:10px 12px;font-size:12px;line-height:1.5">{body}</div></div>'
    fac="".join(f'<tr><td>{a}</td><td class="mono" style="text-align:right">{b}</td><td style="color:{"#f2b441" if c else "#4cc38a"}">{"⚠ placeholder" if c else "✓ validated"}</td></tr>' for a,b,c in [("Base suppression, MMG at 500–600 m","0.70",True),("Night, NVG","× 0.80",True),("Target in prepared position","× 0.75",True),("Two guns firing","× 1.40",True),("Rounds fired, 60 per gun","× 1.05",True)])
    a=f'''MG 1 and MG 2 fire on the EN MG position at TRP 01, range 570 m, observed through NVG.
<div style="margin:8px 0;border:1px solid #2b3543;border-radius:6px;overflow:hidden"><table class="t"><thead><tr><th scope="col" style="width:58%">Model factor</th><th scope="col" style="width:16%;text-align:right">Value</th><th scope="col" style="width:26%">Source</th></tr></thead><tbody>{fac}</tbody></table></div>
<div style="display:flex;justify-content:space-between;align-items:center;background:#0d1117;border-radius:6px;padding:8px 10px"><span>Model probability that the EN MG is suppressed</span><span class="mono" style="font-size:16px;font-weight:700">0.62</span></div>
<div class="lbl" style="margin:10px 0 6px">Umpire ruling</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn pri">Suppressed</button><button class="btn">Not suppressed</button><button class="btn">{ic("dice",13)}Roll with model</button><button class="btn">Other effect…</button></div>
<label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#a3afbf;margin-top:10px">Reason (kept in the log)<textarea rows="2" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:6px;padding:6px 8px;resize:none">Both guns have the position in view; enemy has no overhead cover.</textarea></label>'''
    R=f'''<div style="flex:0 0 560px;max-width:52%;min-width:0;display:flex;flex-direction:column;background:#0f141b;border-left:1px solid #2b3543">
<div class="ph"><span>Turn 7 · 04:58:00 – 05:00:00</span><span style="display:flex;gap:6px;align-items:center;font-size:11px;color:#a3afbf;font-weight:400">{ic("umpire",14)}Umpire: you · Red cell: script</span></div>
<div style="overflow:auto;flex:1;padding:12px;display:flex;flex-direction:column;gap:10px">
{stage("1","Action","Blue · Wpns Sqd",a,"now")}
{stage("2","Reaction","Red · EN MG team","Rule 1 applies if suppressed for 60 s: move to alternate position along RTE RED 1. Otherwise return fire on SBF 1.","next")}
{stage("3","Counteraction","Blue · PL","Planned: on DP2, 2nd Sqd assaults from ASLT PSN; mortars shift from AB 1001.","next")}
</div><div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-top:1px solid #2b3543"><span style="font-size:11px;color:#a3afbf">3 actions left this turn</span><span style="display:flex;gap:8px"><button class="btn">Undo ruling</button><button class="btn pri">Next: reaction</button></span></div></div>'''
    body=topbar("Simulate")+runbar("Turn-based")+f'<div style="flex:1;display:flex;min-height:0">{mp}{R}</div>'+timebar(cursor=.6,label="Turn 7",mode="sim",clock="04:58 · 2 min turns")+statusbar()
    return page("Simulation: manual umpire, turn based",body)
