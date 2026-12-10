from scen import *
def build():
    svg=friendly_graphics()+enemy(dim=True)
    # trails and moved units
    svg+=f'<path d="M420,405 L520,440 L622,432 L690,462 L740,446" stroke="#f2b441" stroke-width="5" stroke-opacity=".55" fill="none"/>'
    svg+=sym(740,446,'f','sqd','inf','2',sel=True)+sym(760,470,'f','sqd','inf','3')+sym(468,240,'f','sqd','inf','1')+sym(478,276,'f','team','wpn','W1')+sym(452,212,'f','team','wpn','W2')+sym(700,480,'f','plt','hq','PL')
    svg+=f'<path d="M478,276 L840,232" stroke="#ff9f1a" stroke-width="2" stroke-dasharray="2 5"/><path d="M452,212 L840,232" stroke="#ff9f1a" stroke-width="2" stroke-dasharray="2 5"/>'
    mp=mapview(svg,tilt=True,extra_html=mapctl(tilt=True)+f'''<div style="position:absolute;left:16px;top:16px;max-width:420px;background:#151b23f2;border:1px solid #2b3543;border-radius:10px;padding:12px 14px"><div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span class="chip" style="background:#6a3d2a;border-color:#6a3d2a;color:#fff">Phase III · Assault</span><span class="mono" style="font-size:12px">04:58</span></div><div style="font-size:13.5px;line-height:1.5">2nd Sqd reaches PL ZINC. PL fires the green star: MG 1 and MG 2 shift from TRP 01 to TRP 03.</div><div style="font-size:11px;color:#a3afbf;margin-top:6px">Each leader says their action aloud before the next step plays.</div></div>
<div style="position:absolute;right:62px;bottom:14px;background:#2a2312;border:1px solid #5a4a20;border-radius:6px;padding:6px 10px;font-size:11px;color:#f6d79a">Sand table: units follow the plan exactly. No enemy reactions.</div>''')
    steps=[("Phase I","Move to ORP, wedge and file",True),("Phase II","Support element occupies SBF 1",True),("DP1","Confirm MG suppressed, commit assault",True),("Phase III","Stream crossing at CP 4",True),("Shift fire","Green star at PL ZINC",None),("Lift fire","Red star, 50 m from MG",False),("DP2","Clear trench, bunker",False),("Phase IV","Consolidate, FPL, CASEVAC",False),("Branch B1","If DP1 fails at 05:00",False)]
    R=f'<div class="ph"><span>Rehearsal script</span><span class="mono" style="font-size:11px;color:#a3afbf;font-weight:400">4 / 9</span></div><div style="overflow:auto;flex:1">'
    for a,b,st in steps:
        mk={True:f'<span style="color:#4cc38a">{ic("check",14)}</span>',None:f'<span style="color:#f2b441">{ic("play",13)}</span>',False:'<span style="width:14px;height:14px;border:1.5px solid #4a5566;border-radius:50%;display:inline-block"></span>'}[st]
        R+=f'<div style="display:flex;gap:10px;align-items:center;padding:8px 14px;border-bottom:1px solid #232c38;{"background:#2a2312" if st is None else ""}">{mk}<div><div style="font-size:12.5px;font-weight:{600 if st is None else 400}">{a}</div><div style="font-size:10.5px;color:{"#a3afbf" if st is None else "#7d8a9c"}">{b}</div></div></div>'
    R+=f'</div><div style="padding:12px 14px;border-top:1px solid #2b3543;display:flex;flex-direction:column;gap:8px"><div class="lbl">Notes from this rehearsal</div><div style="font-size:12px;color:#c9d2de;background:#0d1117;border:1px solid #68788d;border-radius:6px;padding:8px;line-height:1.45">3rd Sqd leader unsure of RP 2 location. Add a chemlight marker.</div><a class="btn pri" href="Simulation.dc.html" style="justify-content:center;text-decoration:none">Simulate against enemy COA 1</a></div>'
    tb=timebar(cursor=.6,label="H−00:02",clock="04:58 · 10× speed")
    body=topbar("Rehearse")+f'<div style="flex:1;display:flex;min-height:0">{mp}{panel(R,300,"right")}</div>'+tb+statusbar()
    return page("Rehearsal: digital sand table",body)
