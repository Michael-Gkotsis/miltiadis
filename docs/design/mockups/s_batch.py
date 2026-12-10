from scen import *
rng=np.random.default_rng(11)
def hist(vals,bins,col,xlab,w=420,h=150,fmt=lambda v:f"{v:.0f}",marker=None):
    c,e=np.histogram(vals,bins=bins); mx=c.max()
    bw=w/len(c); s=f'<svg viewBox="-34 -8 {w+44} {h+34}" style="width:100%;height:auto;display:block" role="img" aria-label="Histogram of {xlab}">'
    for t in [0,.5,1]:
        y=h-t*h; s+=f'<line x1="0" x2="{w}" y1="{y}" y2="{y}" stroke="#2b3543" stroke-width="1"/><text x="-6" y="{y+3}" font-size="9.5" fill="#a3afbf" text-anchor="end">{int(t*mx)}</text>'
    for i,v in enumerate(c):
        bh=v/mx*h
        s+=f'<rect x="{i*bw+1:.1f}" y="{h-bh:.1f}" width="{bw-2:.1f}" height="{bh:.1f}" rx="2" fill="{col}"><title>{fmt(e[i])}–{fmt(e[i+1])}: {v} runs</title></rect>'
    for i in range(0,len(e),max(1,len(e)//5)):
        s+=f'<text x="{i*bw:.1f}" y="{h+14}" font-size="9.5" fill="#a3afbf" text-anchor="middle">{fmt(e[i])}</text>'
    if marker is not None:
        mxp=(marker-e[0])/(e[-1]-e[0])*w; s+=f'<line x1="{mxp:.1f}" x2="{mxp:.1f}" y1="-4" y2="{h}" stroke="#e6eaf0" stroke-width="1.5" stroke-dasharray="3 3"/><text x="{mxp+4:.1f}" y="4" font-size="9.5" fill="#e6eaf0">median</text>'
    s+=f'<text x="{w/2}" y="{h+29}" font-size="10" fill="#c9d2de" text-anchor="middle">{xlab}</text></svg>'
    return s
def build():
    t=np.concatenate([rng.normal(31,7,360),rng.normal(48,8,92)]); t=t[(t>12)&(t<75)]
    cas=np.clip(rng.poisson(3.2,452)+rng.integers(0,2,452),0,14)
    ph=lambda a,b,on=True: f'<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 14px;font-size:12px"><span>{a}</span><span style="display:flex;gap:8px;align-items:center"><span class="mono" style="color:#a3afbf">{b}</span>{toggle(on)}</span></div>'
    L=f'''<div class="ph"><span>Batch setup</span></div><div style="overflow:auto;flex:1"><div style="padding:12px 14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">'''+"".join(f'<label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#a3afbf">{a}<input value="{b}" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:5px;padding:6px 8px;width:100%;box-sizing:border-box"></label>' for a,b in [("Friendly COA","COA 1"),("Enemy COA","EN COA 1"),("Runs","500"),("First seed","41000"),("Stop at","06:30"),("Workers","6 of 8 cores")])+f'''</div><div class="lbl" style="padding:8px 14px 4px">Vary placeholder values</div>{ph("Suppression, MMG","± 25%")}{ph("Detection, NVG","± 30%")}{ph("Night speed, dismounted","± 20%")}{ph("Command delay","± 50%")}{ph("Morale break point","± 15%",False)}
<div style="padding:8px 14px;font-size:11px;color:#7d8a9c">Each run draws these from uniform ranges. The draws are saved with the run, so any run replays exactly.</div></div>
<div style="padding:12px 14px;border-top:1px solid #2b3543;display:flex;gap:8px"><button class="btn">Cancel</button><button class="btn pri" style="flex:1;justify-content:center">Run 500</button></div>'''
    card=lambda title,body,sub="": f'<section style="background:#151b23;border:1px solid #2b3543;border-radius:10px;padding:12px 14px;min-width:0"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px"><span style="font-weight:700">{title}</span><span style="font-size:11px;color:#a3afbf">{sub}</span></div>{body}</section>'
    oc=[("OBJ seized by 05:30","61%",61,"#5aa7ff"),("OBJ seized after 05:30","27%",27,"#86b6f0"),("Not seized by 06:30","12%",12,"#8a96a8")]
    ocb='<div style="display:flex;height:22px;border-radius:5px;overflow:hidden;gap:2px">'+"".join(f'<div style="width:{v}%;background:{c}"></div>' for a,b,v,c in oc)+'</div><div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:11.5px">'+"".join(f'<span style="display:flex;gap:6px;align-items:center"><span style="width:10px;height:10px;border-radius:2px;background:{c}"></span>{a} <b class="mono">{b}</b></span>' for a,b,v,c in oc)+'</div>'
    pct=f'''<table class="t"><thead><tr><th scope="col" style="width:40%">Measure</th><th scope="col" style="width:15%;text-align:right">P10</th><th scope="col" style="width:15%;text-align:right">Median</th><th scope="col" style="width:15%;text-align:right">P90</th><th scope="col" style="width:15%;text-align:right">Runs</th></tr></thead><tbody>'''+"".join(f'<tr><td>{a}</td><td class="mono" style="text-align:right">{b}</td><td class="mono" style="text-align:right">{c}</td><td class="mono" style="text-align:right">{d}</td><td class="mono" style="text-align:right">{e}</td></tr>' for a,b,c,d,e in [("Time from LD to OBJ","24 min","33 min","52 min","452"),("Friendly casualties","1","3","6","500"),("Enemy casualties","2","5","7","500"),("Time observed by EN","6 min","11 min","19 min","500"),("MG ammunition used","38%","55%","81%","500")])+'</tbody></table>'
    C=f'''<div style="flex:1;min-width:0;overflow:auto;padding:16px 20px;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><div style="font-size:20px;font-weight:700">Batch 7 · COA 1 vs EN COA 1</div><div style="font-size:12px;color:#a3afbf">500 of 500 runs done in 3 min 12 s · model v0.3 · seeds 41000–41499</div></div><div style="display:flex;gap:8px"><a class="btn" href="Compare.dc.html" style="text-decoration:none">Sensitivity</a><a class="btn" href="Replay.dc.html" style="text-decoration:none">Open median run</a></div></div>
<div role="note" style="display:flex;gap:10px;align-items:center;background:#2a2312;border:1px solid #5a4a20;border-radius:8px;padding:9px 12px;font-size:12px;color:#f6d79a">{ic("warn",15,"#f2b441")}This is the spread of the model's outcomes under placeholder values. It shows which assumptions matter, not what will happen. Figures on this mockup are illustrative.</div>
{card("Outcome",ocb,"500 runs")}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">{card("Time from LD to OBJ IRON",hist(t,16,"#338ced","minutes",marker=float(np.median(t))),"452 runs that reached OBJ")}{card("Friendly casualties",hist(cas,np.arange(-0.5,13.5,1),"#338ced","casualties per run",fmt=lambda v:f"{v+0.5:.0f}",marker=float(np.median(cas))),"500 runs")}</div>
{card("Percentiles",pct)}</div>'''
    body=topbar("Simulate")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,300)}{C}</div>'+statusbar()
    return page("Monte Carlo batch",body)
