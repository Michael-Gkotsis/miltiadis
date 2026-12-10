from scen import *
def build():
    crit=[("Time to OBJ before BMNT",30,"4","3"),("Friendly casualties",25,"4","2"),("Exposure to EN observation",20,"4","2"),("Simplicity",15,"3","4"),("Flexibility for branch B1",10,"3","3")]
    tot1=sum(w*int(a) for _,w,a,_ in crit)/100; tot2=sum(w*int(b) for _,w,_,b in crit)/100
    rows="".join(f'<tr><td>{n}</td><td style="text-align:right"><input value="{w}" aria-label="Weight for {n}" class="mono" style="width:44px;font:inherit;font-size:12px;text-align:right;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:4px;padding:3px 5px"> %</td><td class="mono" style="text-align:right">{a}</td><td class="mono" style="text-align:right">{b}</td></tr>' for n,w,a,b in crit)
    mat=f'''<table class="t"><thead><tr><th scope="col" style="width:46%">Criterion (your own)</th><th scope="col" style="width:20%;text-align:right">Weight</th><th scope="col" style="width:17%;text-align:right;color:#9cc2ff">COA 1</th><th scope="col" style="width:17%;text-align:right;color:#9cc2ff">COA 2</th></tr></thead><tbody>{rows}</tbody><tfoot><tr><td style="font-weight:700;border-top:1px solid #2b3543;padding:6px 8px">Weighted score (1–5)</td><td style="border-top:1px solid #2b3543;padding:6px 8px;text-align:right" class="mono">100 %</td><td class="mono" style="text-align:right;font-weight:700;border-top:1px solid #2b3543;padding:6px 8px">{tot1:.2f}</td><td class="mono" style="text-align:right;font-weight:700;border-top:1px solid #2b3543;padding:6px 8px">{tot2:.2f}</td></tr></tfoot></table>
<div style="font-size:11px;color:#a3afbf">Scores are yours. Batch results are shown beside them as evidence, not filled in for you.</div>'''
    # box plots
    data=[("COA 1 vs EN 1",(24,29,33,40,52)),("COA 1 vs EN 2",(28,35,41,50,66)),("COA 2 vs EN 1",(20,25,29,36,49)),("COA 2 vs EN 2",(25,32,38,47,63))]
    W=400; X=lambda v:(v-15)/(70-15)*W
    bp=f'<svg viewBox="-110 -4 {W+120} {len(data)*34+28}" style="width:100%;height:auto;display:block" role="img" aria-label="Time to objective, distribution per pairing">'
    for v in [20,30,40,50,60,70]: bp+=f'<line x1="{X(v):.0f}" x2="{X(v):.0f}" y1="0" y2="{len(data)*34}" stroke="#2b3543"/><text x="{X(v):.0f}" y="{len(data)*34+14}" font-size="9.5" fill="#a3afbf" text-anchor="middle">{v}</text>'
    for i,(n,(a,b,c,d,e)) in enumerate(data):
        y=i*34+16
        bp+=f'<text x="-8" y="{y+4}" font-size="10.5" fill="#e6eaf0" text-anchor="end">{n}</text><line x1="{X(a):.0f}" x2="{X(e):.0f}" y1="{y}" y2="{y}" stroke="#7d8a9c" stroke-width="1.5"/><rect x="{X(b):.0f}" y="{y-9}" width="{X(d)-X(b):.0f}" height="18" rx="3" fill="#338ced" fill-opacity=".35" stroke="#338ced" stroke-width="1.5"/><line x1="{X(c):.0f}" x2="{X(c):.0f}" y1="{y-9}" y2="{y+9}" stroke="#fff" stroke-width="2"/>'
    bp+=f'<text x="{W/2}" y="{len(data)*34+27}" font-size="10" fill="#c9d2de" text-anchor="middle">minutes from LD to OBJ · box P25–P75, line median, whiskers P5–P95</text></svg>'
    # tornado
    tor=[("Suppression, MMG",-7,9),("Night speed, dismounted",-6,6),("Detection, NVG",-4,5),("Command delay",-2,4),("Morale break point",-1,2)]
    T=f'<svg viewBox="-150 -4 470 {len(tor)*28+30}" style="width:100%;height:auto;display:block" role="img" aria-label="Sensitivity of time to objective to placeholder values">'
    c0=150; k=12
    T+=f'<line x1="{c0}" x2="{c0}" y1="0" y2="{len(tor)*28}" stroke="#a3afbf"/>'
    for i,(n,lo,hi) in enumerate(tor):
        y=i*28+6
        T+=f'<text x="-8" y="{y+12}" font-size="10.5" fill="#e6eaf0" text-anchor="end">{n}</text><rect x="{c0+lo*k}" y="{y}" width="{-lo*k-1}" height="16" rx="2" fill="#338ced"/><rect x="{c0+1}" y="{y}" width="{hi*k}" height="16" rx="2" fill="#e76624"/><text x="{c0+lo*k-4}" y="{y+12}" font-size="9.5" fill="#a3afbf" text-anchor="end">{lo}</text><text x="{c0+hi*k+4}" y="{y+12}" font-size="9.5" fill="#a3afbf">+{hi}</text>'
    T+=f'<text x="{c0}" y="{len(tor)*28+18}" font-size="10" fill="#c9d2de" text-anchor="middle">change in median minutes · blue: value −25%, orange: value +25%</text></svg>'
    card=lambda t,b,sub="": f'<section style="background:#151b23;border:1px solid #2b3543;border-radius:10px;padding:12px 14px;min-width:0;display:flex;flex-direction:column;gap:8px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span style="font-weight:700">{t}</span><span style="font-size:11px;color:#a3afbf">{sub}</span></div>{b}</section>'
    C=f'''<div style="flex:1;min-width:0;overflow:auto;padding:16px 20px;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><div style="font-size:20px;font-weight:700">Compare courses of action</div><div style="font-size:12px;color:#a3afbf">COA 1 and COA 2 against both enemy COAs · batches 7–10 · 2,000 runs · illustrative figures</div></div><div style="display:flex;gap:8px"><button class="btn">{ic("plus",13)}Criterion</button><button class="btn">{ic("print",13)}Decision brief</button></div></div>
<div role="note" style="display:flex;gap:10px;align-items:center;background:#2a2312;border:1px solid #5a4a20;border-radius:8px;padding:9px 12px;font-size:12px;color:#f6d79a">{ic("warn",15,"#f2b441")}The two placeholder values at the top of the sensitivity chart move the result most. Validate them before relying on this comparison.</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">{card("Weighted comparison matrix",mat,"edit weights and scores")}{card("Outcome distributions",bp,"500 runs per pairing")}</div>
{card("Sensitivity to placeholder values",T,"COA 1 vs EN COA 1 · time to OBJ")}</div>'''
    body=topbar("Analyse")+C+statusbar()
    return page("Compare courses of action",body)
