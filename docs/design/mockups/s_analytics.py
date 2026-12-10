from scen import *
def line_chart(w=440,h=130):
    t=np.linspace(0,60,61); fr=np.interp(t,[0,10,20,25,30,35,40,50,60],[3.4,3.4,3.3,2.9,2.6,3.0,4.6,6.5,7.0])
    X=lambda v:v/60*w; Y=lambda v:h-(v/8)*h
    d="M"+" L".join(f"{X(a):.1f},{Y(b):.1f}" for a,b in zip(t,fr))
    s=f'<svg viewBox="-28 -6 {w+40} {h+30}" style="width:100%;height:auto;display:block" role="img" aria-label="Force ratio over time">'
    for v in [0,2,4,6,8]: s+=f'<line x1="0" x2="{w}" y1="{Y(v)}" y2="{Y(v)}" stroke="#2b3543"/><text x="-6" y="{Y(v)+3}" font-size="9.5" fill="#a3afbf" text-anchor="end">{v}:1</text>'
    s+=f'<line x1="0" x2="{w}" y1="{Y(3)}" y2="{Y(3)}" stroke="#a3afbf" stroke-dasharray="4 3"/><text x="{w}" y="{Y(3)-4}" font-size="9.5" fill="#a3afbf" text-anchor="end">3:1 planning ratio</text>'
    s+=f'<path d="{d}" fill="none" stroke="#338ced" stroke-width="2"/><circle cx="{X(30)}" cy="{Y(2.6)}" r="4" fill="#338ced" stroke="#151b23" stroke-width="2"/><text x="{X(30)+6}" y="{Y(2.6)+14}" font-size="9.5" fill="#e6eaf0">2.6:1 at stream crossing</text>'
    for v,l in [(0,"H−30"),(30,"H"),(60,"H+30")]: s+=f'<text x="{X(v)}" y="{h+14}" font-size="9.5" fill="#a3afbf" text-anchor="middle">{l}</text>'
    return s+'</svg>'
def stacked(w=440,h=130):
    cats=[("Direct fire",[0,0,1,1,0,1],"#338ced"),("Indirect fire",[0,0,0,1,1,0],"#e76624")]
    labels=["H−20","H−10","H","H+10","H+20","H+30"]; bw=w/6
    s=f'<svg viewBox="-24 -6 {w+34} {h+30}" style="width:100%;height:auto;display:block" role="img" aria-label="Friendly casualties by cause and time">'
    for v in [0,1,2]: s+=f'<line x1="0" x2="{w}" y1="{h-v*h/2.2}" y2="{h-v*h/2.2}" stroke="#2b3543"/><text x="-6" y="{h-v*h/2.2+3}" font-size="9.5" fill="#a3afbf" text-anchor="end">{v}</text>'
    for i in range(6):
        y=h
        for n,vals,c in cats:
            v=vals[i]
            if v: hh=v*h/2.2; s+=f'<rect x="{i*bw+bw*.25:.0f}" y="{y-hh+1:.0f}" width="{bw*.5:.0f}" height="{hh-2:.0f}" rx="2" fill="{c}"/>'; y-=hh
        s+=f'<text x="{i*bw+bw/2:.0f}" y="{h+14}" font-size="9.5" fill="#a3afbf" text-anchor="middle">{labels[i]}</text>'
    return s+'</svg>'
def build():
    kpi=[("Time LD to OBJ","33 min","Plan: 30 min"),("Casualties","3 F · 5 E","1 F from indirect fire"),("Observed by EN","11 min","2nd Sqd 6 min"),("First detection","Red, by 1:40","EN OP saw SBF 1 first"),("Suppression on EN MG","4 min 10 s","2 periods"),("Command delay","52 s avg","Max 2:05, 3rd Sqd")]
    K='<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px">'+"".join(f'<div style="background:#151b23;border:1px solid #2b3543;border-radius:8px;padding:10px 12px;min-width:0"><div style="font-size:11px;color:#a3afbf">{a}</div><div style="font-size:19px;font-weight:700;margin:3px 0 1px;white-space:nowrap">{b}</div><div style="font-size:10.5px;color:#7d8a9c">{c}</div></div>' for a,b,c in kpi)+'</div>'
    card=lambda t,b,sub="": f'<section style="background:#151b23;border:1px solid #2b3543;border-radius:10px;padding:12px 14px;min-width:0;display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span style="font-weight:700">{t}</span><span style="font-size:11px;color:#a3afbf">{sub}</span></div>{b}</section>'
    leg='<div style="display:flex;gap:14px;font-size:11px"><span style="display:flex;gap:5px;align-items:center"><span style="width:10px;height:10px;border-radius:2px;background:#338ced"></span>Direct fire</span><span style="display:flex;gap:5px;align-items:center"><span style="width:10px;height:10px;border-radius:2px;background:#e76624"></span>Indirect fire</span></div>'
    heat=f'<div style="position:relative;height:190px;border-radius:6px;overflow:hidden"><img src="{BASE}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"><img src="{EXPO}" alt="Exposure heatmap" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></div><div style="display:flex;gap:6px">'+"".join(f'<button class="btn" style="padding:3px 8px;font-size:11px;{"background:#2c3a4d;border-color:#4a6283" if i==1 else ""}">{t}</button>' for i,t in enumerate(["Movement","Exposure","Losses"]))+'</div>'
    ranges='<div style="display:flex;flex-direction:column;gap:5px">'+"".join(f'<div style="display:flex;align-items:center;gap:8px;font-size:11.5px"><span style="width:72px;color:#a3afbf">{a}</span><div style="flex:1;height:12px;background:#1b222c;border-radius:3px"><div style="width:{v/14*100:.0f}%;height:100%;background:#338ced;border-radius:3px"></div></div><span class="mono" style="width:22px;text-align:right">{v}</span></div>' for a,v in [("0–100 m",2),("100–200 m",5),("200–300 m",9),("300–400 m",14),("400–500 m",6),("500–600 m",11),("600 m +",1)])+'</div>'
    ammo='<div style="display:flex;flex-direction:column;gap:5px">'+"".join(f'<div style="display:flex;align-items:center;gap:8px;font-size:11.5px"><span style="width:72px;color:#a3afbf">{a}</span><div style="flex:1;height:12px;background:#1b222c;border-radius:3px"><div style="width:{v}%;height:100%;background:{"#e76624" if v>70 else "#338ced"};border-radius:3px"></div></div><span class="mono" style="width:34px;text-align:right">{v}%</span></div>' for a,v in [("MG 1",74),("MG 2",61),("1st Sqd",32),("2nd Sqd",44),("3rd Sqd",29)])+'<div style="font-size:10.5px;color:#7d8a9c">Orange: above 70% of basic load</div></div>'
    C=f'''<div style="flex:1;min-width:0;overflow:auto;padding:16px 20px;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><div style="font-size:20px;font-weight:700">Run 3 statistics</div><div style="font-size:12px;color:#a3afbf">COA 1 vs EN COA 1 · seed 41872 · automated · illustrative figures</div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn">Run 3 {ic("down",12)}</button><button class="btn">{ic("export",13)}CSV</button><button class="btn">{ic("print",13)}Report</button></div></div>
{K}
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">{card("Force ratio over time",line_chart(),"friendly : enemy, weighted")}{card("Friendly casualties by cause",leg+stacked(),"10 min bins")}{card("Exposure heatmap",heat,"seen by EN observers")}
{card("Engagement ranges",ranges,"48 engagements")}{card("Ammunition used",ammo,"% of basic load")}{card("Who saw whom first",'<table class="t"><thead><tr><th scope="col" style="width:40%">Pair</th><th scope="col" style="width:30%">First</th><th scope="col" style="width:30%;text-align:right">Lead</th></tr></thead><tbody><tr><td>SBF 1 · EN OP</td><td style="color:#ffb3b3">Red</td><td class="mono" style="text-align:right">1:40</td></tr><tr><td>2nd Sqd · EN MG</td><td style="color:#ffb3b3">Red</td><td class="mono" style="text-align:right">0:25</td></tr><tr><td>1st Sqd · EN MG</td><td style="color:#9cc2ff">Blue</td><td class="mono" style="text-align:right">0:50</td></tr><tr><td>3rd Sqd · EN squad</td><td style="color:#9cc2ff">Blue</td><td class="mono" style="text-align:right">0:12</td></tr></tbody></table>',"detection lead")}</div></div>'''
    body=topbar("Analyse")+C+statusbar()
    return page("Run statistics",body)
