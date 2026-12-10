from scen import *
def build():
    data=[("Rifle (generic)","Effective range, point","300","m","Placeholder","—","[YOUR SOURCE]"),
("Rifle (generic)","Rate of fire, sustained","12","rds/min","Placeholder","—",""),
("Light MG (generic)","Effective range, area","600","m","Placeholder","—",""),
("Light MG (generic)","Rate of fire, sustained","85","rds/min","Placeholder","—",""),
("Medium MG (generic)","Effective range, area","800","m","Placeholder","—",""),
("Medium MG (generic)","Suppression radius","15","m","Placeholder","—",""),
("40 mm GL (generic)","Max effective range, area","350","m","Validated","Unit SOP 2026-03","M. G."),
("40 mm GL (generic)","Lethal radius","5","m","Placeholder","—",""),
("Short-range AT (generic)","Effective range, moving","200","m","Placeholder","—",""),
("60 mm mortar (generic)","Time of flight + call delay","90","s","Placeholder","—",""),
("Hand grenade (generic)","Lethal radius","5","m","Validated","Training manual (public)","M. G."),
("Night vision, gen. (generic)","Detection range, standing man","300","m","Placeholder","—","")]
    rows=""
    for i,(a,b,c,u,st,src,by) in enumerate(data):
        ph=st=="Placeholder"
        chip=f'<span class="chip" style="color:{"#f2b441" if ph else "#4cc38a"};border-color:{"#5a4a20" if ph else "#245a40"}">{"⚠" if ph else "✓"} {st}</span>'
        sel=i==4
        rows+=f'<tr><td style="{"background:#1f2a38" if sel else ""}">{a}</td><td style="{"background:#1f2a38" if sel else ""}">{b}</td><td class="mono" style="text-align:right;{"background:#1f2a38;outline:1px solid #f2b441" if sel else ""}">{c}</td><td style="color:#a3afbf;{"background:#1f2a38" if sel else ""}">{u}</td><td style="{"background:#1f2a38" if sel else ""}">{chip}</td><td style="color:{("#a3afbf" if sel else "#7d8a9c") if src=="—" else "#e6eaf0"};{"background:#1f2a38" if sel else ""}">{src}</td></tr>'
    tabs="".join(f'<a href="#" style="text-decoration:none;color:{"#fff" if i==0 else "#a3afbf"};padding:10px 2px;border-bottom:2px solid {"#f2b441" if i==0 else "transparent"};font-size:12.5px">{t}</a>' for i,t in enumerate(["Weapons 46","Sensors 14","Movement 22","Vehicles 9","Effects and morale 18","Command and comms 6"]))
    C=f'''<div style="flex:1;min-width:0;display:flex;flex-direction:column">
<div style="padding:16px 22px 0"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><div style="font-size:20px;font-weight:700">Capability data tables</div><div style="font-size:12px;color:#a3afbf;margin-top:2px">Every number the model uses lives here, with its source and status.</div></div>
<div style="display:flex;gap:8px"><button class="btn">{ic("upload",13)}Import CSV</button><button class="btn">{ic("export",13)}Export CSV</button><button class="btn pri">{ic("plus",13)}Add row</button></div></div>
<div role="status" style="margin-top:14px;display:flex;gap:10px;align-items:center;background:#2a2312;border:1px solid #5a4a20;border-radius:8px;padding:10px 12px;font-size:12px;color:#f6d79a">{ic("warn",16,"#f2b441")}<span><b>113 of 115 values are placeholders.</b> They are invented to make the model run. Replace them with validated values from your own sources; the app never ships real capability data.</span></div>
<div style="display:flex;gap:18px;margin-top:10px;border-bottom:1px solid #2b3543">{tabs}</div>
<div style="display:flex;gap:8px;align-items:center;padding:10px 0;flex-wrap:wrap"><div style="display:flex;align-items:center;gap:6px;background:#0d1117;border:1px solid #68788d;border-radius:6px;padding:5px 8px;width:240px;color:#7d8a9c">{ic("search",13)}<span style="font-size:12px">Filter items or parameters</span></div>
<span class="chip" style="border-color:#4a6283;background:#2c3a4d;color:#fff">All</span><span class="chip" style="border-color:#5a4a20;color:#f2b441">⚠ Placeholder 44</span><span class="chip" style="border-color:#245a40;color:#4cc38a">✓ Validated 2</span><span class="chip" style="border-color:#3a4658;color:#c9d2de">Used in this scenario</span></div></div>
<div style="flex:1;overflow:auto;padding:0 22px 16px"><div style="background:#151b23;border:1px solid #2b3543;border-radius:8px;overflow-x:auto">
<table class="t"><thead><tr><th scope="col" style="width:22%">Item</th><th scope="col" style="width:26%">Parameter</th><th scope="col" style="width:9%;text-align:right">Value</th><th scope="col" style="width:9%">Unit</th><th scope="col" style="width:15%">Status</th><th scope="col" style="width:19%">Source</th></tr></thead><tbody>{rows}</tbody></table></div></div></div>'''
    R=f'''<div class="ph"><span>Medium MG (generic)</span><button class="ib" aria-label="Close">{ic("x",14)}</button></div><div style="overflow:auto;flex:1;padding:14px;display:flex;flex-direction:column;gap:12px">
<div><div style="font-size:11px;color:#a3afbf">Effective range, area</div><div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><input value="800" aria-label="Value" class="mono" style="font:inherit;font-size:20px;font-weight:700;width:110px;color:#fff;background:#0d1117;border:1px solid #f2b441;border-radius:6px;padding:4px 8px"><span style="color:#a3afbf">m</span></div></div>
<label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#a3afbf">Source<input value="" placeholder="Document, page, date" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:5px;padding:6px 8px"></label>
<div style="display:flex;gap:6px"><button class="btn" style="background:#2a2312;border-color:#5a4a20;color:#f2b441">⚠ Placeholder</button><button class="btn">✓ Mark validated</button></div>
<div style="font-size:11px;color:#7d8a9c">Marking a value validated needs a source.</div>
<div style="border-top:1px solid #2b3543;padding-top:12px"><div class="lbl" style="margin-bottom:6px">Used by</div><div style="font-size:12px;line-height:1.7">MG team 1, MG team 2 (friendly)<br>OPFOR MG team (enemy)<br>Range cards: 2 · Fire plan: 1</div></div>
<div style="border-top:1px solid #2b3543;padding-top:12px"><div class="lbl" style="margin-bottom:6px">Sensitivity</div><div style="font-size:12px;color:#c9d2de;line-height:1.5">Ranks <b>2nd of 38</b> for time to objective in COA 1 (batch 7, 500 runs). <a href="Compare.dc.html">See sensitivity</a></div></div>
<div style="border-top:1px solid #2b3543;padding-top:12px"><div class="lbl" style="margin-bottom:6px">History</div><div style="font-size:11.5px;color:#a3afbf;line-height:1.7"><span class="mono">09/12 16:20</span> 900 → 800 m<br><span class="mono">02/12 10:05</span> created from template</div></div></div>'''
    body=topbar("Forces")+f'<div style="flex:1;display:flex;min-height:0">{C}{panel(R,300,"right")}</div>'+statusbar()
    return page("Capability data tables",body)
