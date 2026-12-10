from scen import *
def fpos(x,y,rot=0):
    return f'<path d="M{x-6},{y-3} L{x-6},{y+3} L{x+6},{y+3} L{x+6},{y-3}" transform="rotate({rot} {x} {y})" fill="none" stroke="{FB}" stroke-width="2"/>'
def build():
    svg=area(blob(OBJ[0],OBJ[1]-10,95,70,1),"OBJ IRON",sz=12,lx=OBJ[0]-40,ly=OBJ[1]-62)
    pos=[(905,215,"1"),(915,265,"2"),(900,315,"3"),(870,240,"W1"),(880,300,"W2")]
    for x,y,n in pos:
        svg+=fpos(x,y,90)
    svg+=sector(905,215,40,95,170,FB,"1st Sqd")+sector(915,265,70,125,170,FB,"2nd Sqd")+sector(900,315,100,150,160,FB,"3rd Sqd")
    svg+=f'<path d="M870,240 L1010,250" stroke="{FB}" stroke-width="3"/>'+lbl(960,244,"FPL MG 1",FB,10,w=800)+f'<path d="M880,300 L995,355" stroke="{FB}" stroke-width="3"/>'+lbl(940,345,"FPL MG 2",FB,10,w=800)
    svg+=area(blob(1060,300,55,70,3),"EA BRONZE",col=FB,dash='stroke-dasharray="6 4"',lx=1060,ly=304)
    svg+=trp(1050,220,"TRP 03")+trp(1060,380,"TRP 04")
    svg+=sym(1045,190,'h','sec','inf','RES',dim=True)
    svg+=wire([(990,200),(1000,260),(985,330)],col=FB)
    mp=mapview(svg,zoom=(890,290,2.1),extra_html=mapctl()+f'<div style="position:absolute;left:12px;top:12px;display:flex;gap:4px;background:#151b23ee;border:1px solid #2b3543;border-radius:8px;padding:4px"><button class="btn" style="padding:4px 10px;font-size:11.5px">Offence</button><button class="btn" style="padding:4px 10px;font-size:11.5px;background:#2c3a4d;border-color:#4a6283">Defence · Phase IV</button></div>')
    trig=[("Shift","2nd Sqd reaches PL ZINC","Green star cluster + radio 'SHIFT'","MG 1, 2 from TRP 01 to TRP 03"),("Lift","Assault 50 m from MG position","Red star cluster + radio 'LIFT'","Cease fire on OBJ; cover LOA"),("Shift mortar","Assault crosses PL ZINC","Radio to FO","AB 1001 shifts 200 m east"),("Cease fire","Any element on OBJ unmarked","IR strobe off","All fires stop")]
    T="".join(f'<div style="background:#0d1117;border:1px solid #344152;border-radius:8px;padding:9px 10px;font-size:12px;line-height:1.45"><div style="display:flex;justify-content:space-between"><span style="font-weight:700;color:#f2b441">{a}</span></div><div><span style="color:#a3afbf">When</span> {b}</div><div><span style="color:#a3afbf">Signal</span> {c}</div><div><span style="color:#a3afbf">Then</span> {d}</div></div>' for a,b,c,d in trig)
    L=f'<div class="ph"><span>Offence: fire control</span></div><div style="overflow:auto;flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:8px"><div class="lbl">Elements</div>'+"".join(f'<div style="display:flex;gap:8px;align-items:center;font-size:12.5px"><span style="width:10px;height:10px;border-radius:2px;background:{c}"></span><span style="flex:1">{a}</span><span style="color:#a3afbf;font-size:11px">{b}</span></div>' for a,b,c in [("Support by fire","SBF 1 · 1st Sqd, MG 1, 2","#5aa7ff"),("Assault","2nd, 3rd Sqd (−)","#ff9f5a"),("Security","3/B team at ORP","#4cc38a")])+f'<div class="lbl" style="margin-top:8px">Triggers to shift and lift fire</div>{T}</div>'
    R=f'''<div class="ph"><span>Defence: positions</span><button class="btn" style="padding:3px 8px;font-size:11px">{ic("eye",12)}Check LOS</button></div><div style="overflow:auto;flex:1">
<table class="t"><thead><tr><th scope="col" style="width:22%">Position</th><th scope="col" style="width:30%">Sector</th><th scope="col" style="width:22%">Dead space</th><th scope="col" style="width:26%">Status</th></tr></thead><tbody>
<tr><td>1st Sqd</td><td class="mono">040°–095°</td><td class="mono">8%</td><td style="color:#4cc38a">✓ Overlaps 2nd</td></tr>
<tr><td>2nd Sqd</td><td class="mono">070°–125°</td><td class="mono">14%</td><td style="color:#4cc38a">✓</td></tr>
<tr><td>3rd Sqd</td><td class="mono">100°–150°</td><td class="mono">31%</td><td style="color:#f2b441">⚠ Gully at TRP 04</td></tr>
<tr><td>MG 1</td><td>FPL 090°</td><td class="mono">0%</td><td style="color:#4cc38a">✓ Grazing 600 m</td></tr>
<tr><td>MG 2</td><td>FPL 115°</td><td class="mono">22%</td><td style="color:#f2b441">⚠ Grazing 140 m</td></tr></tbody></table>
<div style="padding:12px 14px;font-size:12px;color:#c9d2de;line-height:1.5"><div class="lbl" style="margin-bottom:6px">Suggestion</div>Cover the gully at TRP 04 with the 40 mm grenadier of 3rd Sqd, or move MG 2 20 m north for 70% grazing fire. Dead space comes from line of sight on the 1 m DEM.</div>
<div style="padding:0 14px 14px;display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="Products.dc.html" style="text-decoration:none">Generate range cards</a><button class="btn">Final protective fires…</button></div></div>'''
    body=topbar("Troop leading")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,300)}{mp}{panel(R,330,"right")}</div>'+timebar(cursor=.8,label="H+01:12",clock="06:12 · D-day")+statusbar()
    return page("Fire control: offence and defence",body)
