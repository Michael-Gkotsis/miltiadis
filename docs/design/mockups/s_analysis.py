from scen import *
V=np.load(os.path.join(GEN,'vis.npy')); CNT=np.load(os.path.join(GEN,'cnt.npy'))
def rstats(pts,speed_kmh=1.8):
    d=0; exp=0; tot=0
    for (a,b),(c,e) in zip(pts[:-1],pts[1:]):
        L=math.hypot(c-a,e-b)
        for t in np.linspace(0,1,int(L)+1)[:-1]:
            x=int(a+(c-a)*t); y=int(b+(e-b)*t); tot+=1
            if CNT[y,x]>0: exp+=1
        d+=L*1.5
    tmin=d/1000/speed_kmh*60
    return d,tmin,tmin*exp/tot,exp/tot
FAST=[(420,405),(560,385),(700,345),(842,300)]
def build():
    dA,tA,eA,fA=rstats(FAST); dB,tB,eB,fB=rstats(ASSAULT)
    svg=''
    # avenues of approach
    svg+=axis([(180,600),(330,520),(560,470),(760,420),(830,330)],"AA 2",col="#2f6b2f",w=26)
    svg+=axis([(300,120),(450,160),(620,190),(760,230)],"AA 1",col="#2f6b2f",w=26)
    svg+=f'<circle cx="880" cy="235" r="22" fill="none" stroke="#7a2fb0" stroke-width="2.4"/>'+lbl(880,240,"K1","#5d1f8a",13,"middle",800)
    svg+=f'<circle cx="455" cy="250" r="20" fill="none" stroke="#7a2fb0" stroke-width="2.4"/>'+lbl(455,255,"K2","#5d1f8a",13,"middle",800)
    svg+=route(FAST,col="#b3261e",w=3,dash='stroke-dasharray="8 5"')+route(ASSAULT,col="#1a3f9a",w=3.4)
    svg+=f'<g transform="translate(520,350)"><rect x="0" y="-14" width="118" height="20" rx="4" fill="#b3261e"/><text x="6" y="0" font-size="10.5" fill="#fff" font-weight="600">A · Fastest {tA:.0f} min</text></g>'
    svg+=f'<g transform="translate(650,488)"><rect x="0" y="-14" width="152" height="20" rx="4" fill="#1a3f9a"/><text x="6" y="0" font-size="10.5" fill="#fff" font-weight="600">B · Least exposed {tB:.0f} min</text></g>'
    svg+=enemy(); 
    svg+=f'<circle cx="800" cy="285" r="7" fill="none" stroke="#f2b441" stroke-width="3"/>'
    svg+=sym(420,405,'f','plt','inf','2 PLT',s=0.9)
    legend=f'''<div style="position:absolute;left:12px;bottom:12px;background:#151b23f2;border:1px solid #2b3543;border-radius:8px;padding:10px 12px;font-size:11px;display:flex;flex-direction:column;gap:6px;width:250px">
<div style="font-weight:600;font-size:12px">Viewshed from EN MG team</div>
<div style="display:flex;gap:8px;align-items:center"><span style="width:16px;height:12px;background:#e6463c;opacity:.6;border-radius:2px"></span>Visible to observer</div>
<div style="display:flex;gap:8px;align-items:center"><span style="width:16px;height:12px;border-radius:2px;background:repeating-linear-gradient(45deg,#3c5a9a 0 2px,transparent 2px 6px);border:1px solid #3c5a9a"></span>Dead ground within 800 m</div>
<div style="color:#a3afbf">Observer 2.0 m · target 1.0 m (crouched) · DEM 1 m. Vegetation height not modelled yet.</div></div>'''
    mp=mapview(svg,layers=[(VIEW,1),(DEAD,1)],extra_html=toolrail("viewshed",[("select","Select"),("eye","Line of sight"),("viewshed","Viewshed"),("route","Plan route"),("draw","Draw obstacle overlay")])+mapctl()+legend)
    def thumb(img,name,sub,on=False):
        return f'<div style="display:flex;gap:10px;align-items:center;padding:6px 14px"><div style="width:64px;height:40px;border-radius:4px;overflow:hidden;position:relative;border:1px solid {"#f2b441" if on else "#2b3543"};flex-shrink:0"><img src="{BASE}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"><img src="{img}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></div><div style="flex:1;min-width:0"><div style="font-size:12.5px">{name}</div><div style="font-size:10.5px;color:#7d8a9c">{sub}</div></div>{toggle(on)}</div>'
    L=f'<div class="ph"><span>Terrain analysis</span><span class="chip" style="color:#a3afbf;border-color:#3a4658">OAKOC</span></div><div style="overflow:auto;flex:1">'
    L+=f'<div style="padding:12px 14px 4px" class="lbl">Viewshed</div>'
    L+=f'<div style="padding:4px 14px 10px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">'
    for a,b in [("Observer","EN MG team"),("Max range","800 m"),("Observer height","2.0 m"),("Target height","1.0 m")]:
        L+=f'<label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#a3afbf">{a}<input value="{b}" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:5px;padding:5px 7px;width:100%;box-sizing:border-box"></label>'
    L+='</div>'+row("Show dead ground",toggle(True))+row("Combine all EN observers",toggle(False),"Shows exposure count 0–3")
    L+=f'<div style="padding:12px 14px 4px" class="lbl">Analysis layers</div>'
    L+=thumb(SLOPE,"Slope","< 6°, 6–13°, 13–24°, > 24°")+thumb(MOB,"Mobility","Go / slow-go / no-go")+thumb(EXPO,"Exposure to EN","Count of observers")
    L+=f'<div style="display:flex;gap:4px;padding:4px 14px 8px">'+"".join(f'<button class="btn" style="padding:3px 8px;font-size:11px;{"background:#2c3a4d;border-color:#4a6283" if i==0 else ""}">{t}</button>' for i,t in enumerate(["Dismounted","Wheeled","Tracked"]))+'</div>'
    L+=f'<div style="padding:12px 14px 4px;display:flex;justify-content:space-between" class="lbl"><span>Obstacle overlay</span><span style="text-transform:none;letter-spacing:0;color:#8cc4ff;font-weight:500">Draw…</span></div>'
    for k,a,b in [("#2f6b2f","AA 1 · northern, open slope","Exposed to K1 for 640 m"),("#2f6b2f","AA 2 · southern, woods and gully","Covered; stream is a danger area"),("#7a2fb0","K1 · Iron Hill 335","Dominates both approaches"),("#7a2fb0","K2 · western spur","Observes OBJ at 570 m"),("#c0182a","Kria stream","Restricted for vehicles, ford at bridge")]:
        L+=f'<div style="display:flex;gap:10px;padding:6px 14px;align-items:flex-start"><span style="width:10px;height:10px;border-radius:2px;background:{k};margin-top:4px;flex-shrink:0"></span><div><div style="font-size:12.5px">{a}</div><div style="font-size:10.5px;color:#7d8a9c">{b}</div></div></div>'
    L+='</div>'
    R=f'<div class="ph"><span style="display:flex;gap:8px;align-items:center">{ic("route",15)}Route planner</span><button class="ib" aria-label="Close">{ic("x",14)}</button></div><div style="overflow:auto;flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:12px">'
    R+=f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">'
    for a,b in [("From","ORP"),("To","ASLT PSN"),("Movement type","Dismounted, 25 kg"),("Speed basis","1.8 km/h night")]:
        R+=f'<label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#a3afbf">{a}<input value="{b}" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:5px;padding:5px 7px;width:100%;box-sizing:border-box"></label>'
    R+='</div>'
    R+=f'<div><div style="font-size:11px;color:#a3afbf;margin-bottom:6px">Minimise exposure to</div><div style="display:flex;flex-wrap:wrap;gap:6px">'+"".join(f'<span class="chip" style="border-color:#7a3a3a;color:#ffb3b3">{ic("check",11)}{t}</span>' for t in ["EN MG team","EN squad","EN OP"])+'<span class="chip" style="border-color:#3a4658;color:#a3afbf">+ Add</span></div></div>'
    R+=f'<div><div style="font-size:11px;color:#a3afbf;margin-bottom:6px">Exposure weight</div><div style="height:4px;background:#2f3a48;border-radius:2px"><div style="width:70%;height:100%;background:#f2b441;border-radius:2px"></div></div><div style="display:flex;justify-content:space-between;font-size:10.5px;color:#7d8a9c;margin-top:4px"><span>Fastest</span><span>Hidden</span></div></div>'
    R+=f'''<table class="t"><thead><tr><th scope="col" style="width:40%"><br></th><th scope="col" style="width:30%;color:#ffb3b3">A · Fastest</th><th scope="col" style="width:30%;color:#9cc2ff">B · Least exposed</th></tr></thead><tbody>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Distance</th><td class="mono">{dA:.0f} m</td><td class="mono">{dB:.0f} m</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Time estimate</th><td class="mono">{tA:.0f} min</td><td class="mono">{tB:.0f} min</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Time observed</th><td class="mono">{eA:.0f} min ({fA*100:.0f}%)</td><td class="mono">{eB:.0f} min ({fB*100:.0f}%)</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Danger areas</th><td class="mono">1</td><td class="mono">1</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Max slope</th><td class="mono">18°</td><td class="mono">14°</td></tr></tbody></table>'''
    R+=f'<div style="background:#1b222c;border:1px solid #2b3543;border-radius:6px;padding:10px;font-size:11.5px;color:#c9d2de;line-height:1.45">Route B follows the stream gully and the woods south of IRON. It takes {tB-tA:.0f} min longer and is observed for {eA-eB:.0f} min less. Times use placeholder speeds.</div>'
    R+=f'<div style="display:flex;gap:8px"><button class="btn pri">Use route B for 2nd and 3rd Sqd</button><button class="btn">Variants…</button></div></div>'
    body=topbar("Analysis")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,286)}{mp}{panel(R,330,"right")}</div>'+timebar()+statusbar()
    return page("Terrain analysis and routes",body)
