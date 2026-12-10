from scen import *
def build():
    # measurement + range rings + profile
    svg=friendly_graphics(full=False)+enemy()+friendly_units(sel='1')
    svg+=f'<circle cx="{SBF[0]}" cy="{SBF[1]}" r="200" fill="none" stroke="#7a2fb0" stroke-width="1.5" stroke-dasharray="5 4"/><circle cx="{SBF[0]}" cy="{SBF[1]}" r="400" fill="none" stroke="#7a2fb0" stroke-width="1.5" stroke-dasharray="5 4"/>'
    svg+=lbl(SBF[0]+142,SBF[1]-140,"300 m","#5d1f8a",10,w=700)+lbl(SBF[0]+284,SBF[1]-282,"600 m","#5d1f8a",10,w=700)
    svg+=f'<path d="M{SBF[0]},{SBF[1]} L{OBJ[0]},{OBJ[1]}" stroke="#111" stroke-width="2.4"/><path d="M{SBF[0]},{SBF[1]} L{OBJ[0]},{OBJ[1]}" stroke="#f2b441" stroke-width="1.4" stroke-dasharray="6 4"/><circle cx="{OBJ[0]}" cy="{OBJ[1]}" r="4" fill="#f2b441" stroke="#111"/>'
    svg+=f'<g transform="translate(640,232)"><rect x="-4" y="-15" width="136" height="36" rx="5" fill="#151b23" stroke="#f2b441"/><text x="4" y="-1" font-size="11" fill="#fff" font-weight="600">570 m · 088° grid</text><text x="4" y="13" font-size="10" fill="#c9d2de">1564 mils · Δh +41 m</text></g>'
    # profile
    hs=heights_along(SBF,OBJ,140); d=570.0; n=len(hs)
    z0=hs[0]+1.8; z1=hs[-1]+1.8
    line=z0+(z1-z0)*np.linspace(0,1,n)
    blocked=hs>line; 
    W,Hh=460,96; lo,hi=hs.min()-8,max(hs.max(),z0,z1)+6
    X=lambda i:i/(n-1)*W; Y=lambda z:Hh-(z-lo)/(hi-lo)*Hh
    tp="M0,"+f"{Hh}"+"".join(f" L{X(i):.1f},{Y(z):.1f}" for i,z in enumerate(hs))+f" L{W},{Hh}Z"
    bl="".join(f'<rect x="{X(i):.1f}" y="0" width="{W/(n-1)+0.5:.1f}" height="{Hh}" fill="#ff7474" fill-opacity="0.18"/>' for i in range(n) if blocked[i])
    vis="Clear line of sight" if not blocked.any() else f"Masked over {blocked.mean()*100:.0f}% of the line"
    prof=f'''<div style="position:absolute;left:62px;bottom:12px;width:520px;background:#151b23f2;border:1px solid #2b3543;border-radius:8px;padding:10px 12px;box-sizing:border-box">
<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-weight:600;font-size:12px">Elevation profile · SBF 1 → OBJ IRON</span><span style="display:flex;gap:6px;align-items:center"><span class="chip" style="color:#c9d2de;border-color:#3a4658">Observer 1.8 m</span><span class="chip" style="color:#c9d2de;border-color:#3a4658">Target 1.8 m</span><button class="ib" aria-label="Close profile">{ic("x",14)}</button></span></div>
<svg viewBox="-30 -4 {W+40} {Hh+22}" style="width:100%;height:auto;display:block" role="img" aria-label="Terrain profile with line of sight">
{bl}<path d="{tp}" fill="#6b5a3e" fill-opacity="0.55" stroke="#c9a878" stroke-width="1.5"/>
<path d="M0,{Y(z0):.1f} L{W},{Y(z1):.1f}" stroke="#f2b441" stroke-width="1.5" stroke-dasharray="5 3"/>
<text x="-6" y="{Y(hs.max()):.0f}" font-size="9" fill="#a3afbf" text-anchor="end">{hs.max():.0f}</text><text x="-6" y="{Hh}" font-size="9" fill="#a3afbf" text-anchor="end">{hs.min():.0f} m</text>
<text x="0" y="{Hh+14}" font-size="9" fill="#a3afbf">0</text><text x="{W/2}" y="{Hh+14}" font-size="9" fill="#a3afbf" text-anchor="middle">285 m</text><text x="{W}" y="{Hh+14}" font-size="9" fill="#a3afbf" text-anchor="end">570 m</text></svg>
<div style="font-size:11px;color:#c9d2de;margin-top:4px;display:flex;gap:6px;align-items:center">{ic("eye",13,"#ff7474")}{vis} (shaded). Stream valley floor at 228 m.</div></div>'''
    tools=[("select","Select (V)"),("ruler","Distance (D)"),("bearing","Bearing (B)"),("area","Area (A)"),("profile","Elevation profile (P)"),("rings","Range rings (R)"),("eye","Line of sight (L)"),("viewshed","Viewshed (S)")]
    mp=mapview(svg,extra_html=toolrail("profile",tools)+mapctl()+prof+f'<div style="position:absolute;right:62px;bottom:14px;background:#151b23ee;border:1px solid #2b3543;border-radius:6px;padding:5px 9px;font-size:10.5px;display:flex;align-items:center;gap:8px"><span style="display:inline-block;width:67px;height:5px;border:1px solid #e6eaf0;border-top:0"></span>100 m</div>')
    sec=lambda t,btn="": f'<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px 4px"><span class="lbl">{t}</span>{btn}</div>'
    L=f'<div class="ph"><span style="display:flex;gap:8px;align-items:center">{ic("layers",15)}Layers</span><span style="font-size:11px;color:#a3afbf;font-weight:400">Ctrl+L</span></div><div style="overflow:auto;flex:1">'
    L+=sec("Base terrain")+"".join(row(a,toggle(b),c) for a,b,c in [("Hillshade",True,"Sun 315° / 45°"),("Contours",True,"5 m, index 25 m"),("Land cover",True,"Woods, fields, open"),("Roads and tracks",True,""),("Water",True,""),("Buildings",True,"46 in VALTOS"),("MGRS grid",True,"100 m, labels every km")])
    L+=sec("Elevation source",'<button class="btn" style="padding:3px 8px;font-size:11px">Import…</button>')
    L+=row("DEM 1 m · TA NORTH",toggle(True),"Imported GeoTIFF · covers 92% of view")+row("Public DEM 30 m",toggle(True),"Fallback outside training area")
    L+=sec("Analysis")+"".join(row(a,toggle(False),c) for a,c in [("Slope","Degrees, 3 classes"),("Viewshed","From selected unit"),("Mobility · dismounted","Go / slow-go / no-go"),("Cover and concealment","")])
    L+=sec("Overlays")+row("Plan graphics · COA 1",toggle(True))+row("Enemy situation · most likely",toggle(True))+row("Range rings",toggle(True))
    L+='</div>'
    L+=f'<div style="border-top:1px solid #2b3543;padding:10px 14px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px"><span>Symbol declutter</span><span style="color:#a3afbf">Auto</span></div><div style="height:4px;background:#2f3a48;border-radius:2px;position:relative"><div style="width:58%;height:100%;background:#f2b441;border-radius:2px"></div></div><div style="font-size:10.5px;color:#7d8a9c;margin-top:6px">Teams merge into squads below 1:15 000, squads into the platoon below 1:30 000.</div></div>'
    def cond(icon,title,val,sub,ph=False):
        chip=f'<span class="chip" style="color:#f2b441;border-color:#5a4a20">placeholder</span>' if ph else ''
        return f'<div style="padding:10px 14px;border-bottom:1px solid #232c38;display:flex;gap:10px"><span style="color:#a3afbf;margin-top:1px">{ic(icon,16)}</span><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:11px;color:#a3afbf">{title}</span>{chip}</div><div style="font-size:13px;font-weight:600;margin-top:2px">{val}</div><div style="font-size:11px;color:#a3afbf;margin-top:1px">{sub}</div></div></div>'
    R=f'<div class="ph"><span>Scenario conditions</span><button class="btn" style="padding:3px 8px;font-size:11px">Edit</button></div><div style="overflow:auto;flex:1">'
    R+=cond("clock","Time","D-day 04:52","BMNT 05:41 · Sunrise 06:12 · EENT 18:07")
    R+=cond("moon","Illumination","Night · 9% lux equivalent","Moon 23%, set 02:10. NVG required.")
    R+=cond("cloud","Weather","Overcast, light rain","7 °C · Wind 270° at 12 km/h")
    R+=cond("eye","Visibility","1,200 m","Mist in the Kria valley below 235 m")
    R+=cond("route","Ground state","Wet, soft","Fields slow-go for wheeled vehicles")
    R+=f'<div style="padding:12px 14px"><div class="lbl" style="margin-bottom:8px">Effects on the model</div>'
    for a,b in [("Detection range, unaided","× 0.35"),("Detection range, with NVG","× 0.70"),("Dismounted speed, cross-country","× 0.85"),("Wheeled speed, fields","× 0.60")]:
        R+=f'<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:5px 0;border-bottom:1px dashed #2b3543"><span style="color:#c9d2de">{a}</span><span style="display:flex;gap:6px;align-items:center"><span class="mono">{b}</span><span class="chip" style="color:#f2b441;border-color:#5a4a20">placeholder</span></span></div>'
    R+='<div style="font-size:11px;color:#7d8a9c;margin-top:8px">Every factor is editable in Data tables. Simulated results are not predictions.</div></div></div>'
    body=topbar("Terrain")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,272)}{mp}{panel(R,286,"right")}</div>'+timebar()+statusbar()
    return page("Map workspace",body)
