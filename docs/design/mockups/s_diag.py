from scen import *
# M0 developer surfaces (M0 plan section 8; review U5): the performance overlay (Ctrl+Alt+P)
# (drawn above the modal dimmer, as a developer surface stays readable) and the "About and diagnostics" dialog (Ctrl+Alt+D, or a tap on the version label) with the hardware probe running.

def ov_row(k,v,col="#e6eaf0",sub=""):
    s=f'<span style="color:#a3afbf;font-size:10.5px">{sub}</span>' if sub else ''
    return f'<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;padding:2px 0"><span style="color:#c9d2de">{k}</span><span style="display:flex;gap:6px;align-items:baseline">{s}<span class="mono" style="color:{col}">{v}</span></span></div>'

def overlay():
    spark="".join(f'<rect x="{i*4}" y="{28-h}" width="3" height="{h}" fill="{"#ff7474" if h>20 else "#4cc38a"}"/>' for i,h in enumerate([9,10,9,11,10,9,12,10,9,10,22,10,9,11,10,9,9,10,11,9,10,9,10,9,25,10,9,10,11,9,10,9,10,9,10,11,9,10,9,10]))
    return f'''<section aria-label="Performance overlay" style="position:absolute;right:66px;top:12px;width:300px;background:#10151cf2;border:1px solid #68788d;border-radius:8px;padding:8px 12px;font-size:11.5px;box-shadow:0 8px 24px #0008">
<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><span class="lbl">Performance</span><span style="display:flex;align-items:center;gap:4px"><span class="mono" style="font-size:10.5px;color:#a3afbf">Ctrl+Alt+P</span><button class="ib" aria-label="Hide performance overlay">{ic("x",14)}</button></span></div>
<svg viewBox="0 0 160 30" style="width:100%;height:30px;display:block" role="img" aria-label="Frame times, last 40 frames; two frames over 16.7 ms"><line x1="0" y1="11" x2="160" y2="11" stroke="#a3afbf" stroke-dasharray="2 2" stroke-width=".6"/>{spark}</svg>
<div style="font-size:10.5px;color:#a3afbf;margin:2px 0 6px">Frame time, last 40 frames · dashed line 16.7 ms</div>
{ov_row("Frame p50 / p95 / p99","6.1 / 9.8 / 14.2 ms")}
{ov_row("Frames over 16.7 ms","2 of 1200","#f2b441")}
{ov_row("Cross-origin isolated","yes","#4cc38a")}
{ov_row("Graphics","hardware","#4cc38a","Radeon Vega 10")}
{ov_row("WebGPU","off","#a3afbf","not offered on Linux AMD")}
{ov_row("Kernels","wasm · self-test pass","#4cc38a")}
<div style="border-top:1px solid #2b3543;margin-top:6px;padding-top:6px">
{ov_row("Tiles drawn","412")}{ov_row("Symbols","1000")}{ov_row("Worker tasks queued","0")}</div>
<div style="font-size:10.5px;color:#a3afbf;margin-top:6px">Later milestones add rows here. Values update four times a second.</div>
</section>'''

def step(t,state,detail=""):
    col={"done":"#4cc38a","run":"#f2b441","todo":"#7d8a9c"}[state]
    mark={"done":ic("check",13,"#4cc38a"),"run":ic("clock",13,"#f2b441"),"todo":'<span style="display:inline-block;width:13px"></span>'}[state]
    return f'<div style="display:flex;align-items:center;gap:8px;min-height:26px;font-size:12px"><span style="display:inline-flex">{mark}</span><span style="flex:1;color:{"#e6eaf0" if state!="todo" else "#a3afbf"}">{t}</span><span class="mono" style="font-size:11px;color:{col}">{detail}</span></div>'

def dialog():
    info="".join(f'<tr><th scope="row" style="font-weight:400;color:#a3afbf;width:42%">{a}</th><td class="mono">{b}</td></tr>' for a,b in [
        ("Version","0.1.0 · build 7c41e2a"),("Electron · Chromium · Node","45.7.0 · 156 · 24.23"),("Kernels","wasm, hash 3f9a…b21 · self-test pass"),
        ("Database","catalogue v1 · SQLite 3.54.1"),("Data folder","~/.config/Miltiadis"),("Machine","8 logical cores · 8 GB budget")])
    steps="".join([step("Cross-origin isolation","done","yes"),step("Shared memory ceiling","done","2.0 GiB"),step("Worker scaling","done","knee at 4"),
        step("Ranged reads","done","p95 1.9 ms"),step("Graphics and WebGPU","done","hardware"),step("Kernel probe loops","done","4 of 4"),
        step("Sustained run, 3 workers","run","2:40 of 5:00"),step("Single-worker baseline","todo","")])
    return f'''<div style="position:absolute;inset:0;background:#0d1117;opacity:.55"></div>
<div role="dialog" aria-modal="true" aria-labelledby="dlg-t" style="position:absolute;left:calc(50% - 170px);top:50%;transform:translate(-50%,-50%);width:720px;max-width:calc(100% - 40px);background:#151b23;border:1px solid #68788d;border-radius:12px;box-shadow:0 20px 60px #0009;display:flex;flex-direction:column">
<div class="ph" style="padding:6px 18px"><span id="dlg-t" style="font-size:15px">About and diagnostics</span><span style="display:flex;align-items:center;gap:6px"><span class="mono" style="font-size:10.5px;color:#a3afbf">Ctrl+Alt+D</span><button class="ib" aria-label="Close">{ic("x")}</button></span></div>
<div style="display:flex;gap:18px;padding:14px 18px">
<div style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:10px">
<table class="t"><tbody>{info}</tbody></table>
<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px"><div><div style="font-size:12.5px">Performance overlay</div><div style="font-size:10.5px;color:#a3afbf">Also Ctrl+Alt+P</div></div>{toggle(True)}</div>
<div style="font-size:11.5px;color:#c9d2de;background:#1b222c;border-radius:6px;padding:9px 10px;line-height:1.45">{ic("lock",12)} Diagnostics stay on this computer. The export holds no scenario content: versions, settings, the probe report and the last log lines only.</div>
</div>
<div style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:8px">
<div style="display:flex;justify-content:space-between;align-items:center"><span class="lbl">Hardware probe · full</span><span class="chip" style="color:#4cc38a;border-color:#245a40">On mains power</span></div>
<div role="progressbar" aria-label="Hardware probe" aria-valuenow="71" aria-valuemin="0" aria-valuemax="100" style="height:6px;background:#2f3a48;border-radius:3px"><div style="width:71%;height:100%;background:#f2b441;border-radius:3px"></div></div>
<div class="mono" style="font-size:11px;color:#a3afbf">About 2:20 left · keep the laptop plugged in</div>
<div>{steps}</div>
</div></div>
<div style="display:flex;justify-content:space-between;gap:8px;padding:10px 18px 14px;border-top:1px solid #2b3543">
<button class="btn">{ic("x",14)}Cancel probe</button>
<span style="display:flex;gap:8px"><button class="btn">Run quick probe</button><button class="btn">{ic("export",14)}Export diagnostics</button></span></div>
</div>'''

def build():
    svg=friendly_graphics(full=False)+enemy()+friendly_units()
    tools=[("select","Select (V)"),("ruler","Distance (D)"),("bearing","Bearing (B)"),("profile","Elevation profile (P)"),("eye","Line of sight (L)")]
    mp=mapview(svg,extra_html=toolrail("select",tools)+mapctl()+dialog()+overlay())
    body=topbar("Terrain")+f'<div style="flex:1;display:flex;min-height:0">{mp}</div>'+statusbar('<span class="mono" style="color:#a3afbf">v0.1.0</span>')
    return page("Diagnostics and performance overlay",body)
