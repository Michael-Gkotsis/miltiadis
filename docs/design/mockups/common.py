import numpy as np, math, json, os, sys
# Values come from the Miltiadis design system (design-system/tokens.py). Set DS_DIR if it is not a sibling folder.
DS_DIR=os.environ.get("DS_DIR") or next((d for d in [os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","design-system"),"/mnt/project-files/design-system"] if os.path.exists(os.path.join(d,"tokens.py"))),None)
sys.path.insert(0,DS_DIR); import tokens as _ds
TOK={n:v for n,v,_ in _ds.C}
SIZE={n:v for n,v,_ in _ds.SIZE}
TARGET=SIZE["size-target-min"]; TOPBAR=SIZE["size-topbar"]
GEN=os.environ.get("GEN_DIR",os.path.join(os.path.dirname(os.path.abspath(__file__)),"build","gen"))
H_=np.load(os.path.join(GEN,'h.npy'))
BASE="/_blob/a51e347e408ecb80a26629469a235c93"
VIEW="/_blob/73c64f4506ae7fe974162dd7fdb14685"
DEAD="/_blob/b5312ec15a0dcd7868b6f67c4b9a9ef7"
SLOPE="/_blob/0d45666b3d9cebbe98c06a75bd973dde"
MOB="/_blob/5fd858691101c591618a07d29d25f683"
EXPO="/_blob/3aa9334c2039251599f1010852973c34"
FB=TOK["map-friendly"]; EN=TOK["map-hostile"]
C=dict(bg=TOK["bg"],p=TOK["surface"],p2=TOK["surface-raised"],p3=TOK["control"],bd=TOK["line"],tx=TOK["ink"],dim=TOK["muted"],fa=TOK["faint"],acc=TOK["accent"],blue=TOK["info"],red=TOK["danger"],grn=TOK["success"])

HELMET='''<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=JetBrains+Mono:wght@400;500;600&amp;display=swap" rel="stylesheet">
<style>
body{margin:0;background:#0d1117}
a{color:#8cc4ff}a:hover{color:#b9dcff}
.mono{font-family:'JetBrains Mono',ui-monospace,monospace}
.btn{font:inherit;font-size:12px;color:#e6eaf0;background:#222b37;border:1px solid #68788d;border-radius:6px;padding:6px 10px;min-height:44px;min-width:44px;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}
.btn.pri{background:#f2b441;color:#14110a;border-color:#f2b441;font-weight:600}
.ib{font:inherit;color:#c9d2de;background:transparent;border:1px solid transparent;border-radius:6px;width:44px;height:44px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.ib.on{background:#2c3a4d;border-color:#4a6283;color:#fff}
.lbl{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#a3afbf;font-weight:600}
.chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;padding:2px 7px;border-radius:99px;border:1px solid #3a4658;white-space:nowrap}
.ph{display:flex;align-items:center;justify-content:space-between;padding:0 14px;min-height:44px;box-sizing:border-box;border-bottom:1px solid #2b3543;font-weight:600;font-size:13px}
.ph .ib{margin-right:-10px}
input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select{min-height:44px;box-sizing:border-box}
label:has(> input[type=checkbox]),label:has(> input[type=radio]){min-height:44px;align-items:center}
.t{border-collapse:separate;border-spacing:0;overflow:clip;width:100%;font-size:12px}
.t th{font-weight:600;color:#a3afbf;text-align:left;padding:6px 8px;border-bottom:1px solid #2b3543;font-size:11px}
.t td{padding:6px 8px;border-bottom:1px solid #232c38;color:#e6eaf0}
.t tbody tr:last-child td{border-bottom:0}
.tabs a{color:#a3afbf;text-decoration:none;padding:0 9px;white-space:nowrap;height:48px;box-sizing:border-box;display:inline-flex;align-items:center;font-size:12.5px;font-weight:500;border-bottom:2px solid transparent}
.tabs a:hover{color:#fff}
.tabs a.on{color:#fff;border-bottom-color:#f2b441}
.mlbl{font-family:Inter,sans-serif;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}
</style>
</helmet>'''.replace("#3a4processing","#3a4658")

ICON={
'select':'<path d="M5 3l14 8-6 1.5L10 19z"/>',
'ruler':'<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
'bearing':'<circle cx="12" cy="12" r="9"/><path d="M12 12l5-6"/><path d="M12 3v3"/>',
'area':'<path d="M4 7l7-4 9 5-3 11-11 1z"/>',
'profile':'<path d="M2 19l6-9 4 5 3-3 7 7z"/>',
'rings':'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/>',
'eye':'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
'viewshed':'<path d="M12 12L3 5v14z"/><circle cx="12" cy="12" r="2"/><path d="M12 12l9-7v14z"/>',
'layers':'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
'undo':'<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
'redo':'<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
'play':'<path d="M7 4l13 8-13 8z"/>',
'pause':'<path d="M7 4v16M17 4v16"/>',
'step':'<path d="M5 4l10 8-10 8z"/><path d="M19 4v16"/>',
'plus':'<path d="M12 5v14M5 12h14"/>',
'minus':'<path d="M5 12h14"/>',
'compass':'<circle cx="12" cy="12" r="9"/><path d="M12 5l3 7h-6z" fill="currentColor"/>',
'export':'<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M4 15v5h16v-5"/>',
'search':'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
'flag':'<path d="M5 21V4h12l-2 4 2 4H5"/>',
'bookmark':'<path d="M6 3h12v18l-6-4-6 4z"/>',
'branch':'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 5-12 3-12 7"/>',
'rec':'<circle cx="12" cy="12" r="6" fill="currentColor"/>',
'gear':'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
'check':'<path d="M4 12l5 5L20 6"/>',
'warn':'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
'chev':'<path d="M9 6l6 6-6 6"/>',
'down':'<path d="M6 9l6 6 6-6"/>',
'tilt':'<path d="M3 18l6-12h6l6 12z"/><path d="M6 12h12"/>',
'route':'<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h6a3 3 0 000-6h-2a3 3 0 010-6h6"/>',
'draw':'<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
'print':'<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8"/><path d="M6 14h12v7H6z"/>',
'clock':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
'sun':'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
'moon':'<path d="M20 14A8 8 0 1110 4a7 7 0 0010 10z"/>',
'cloud':'<path d="M7 18a5 5 0 01-.5-10A6 6 0 0118 9a4.5 4.5 0 01-1 9z"/>',
'users':'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.5.6 4 2.5 4 6"/>',
'file':'<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/>',
'grid':'<path d="M3 9h18M3 15h18M9 3v18M15 3v18"/><rect x="3" y="3" width="18" height="18"/>',
'dice':'<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>',
'lock':'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
'upload':'<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>',
'x':'<path d="M6 6l12 12M18 6L6 18"/>',
'speed':'<path d="M4 18a8 8 0 1116 0"/><path d="M12 18l4-6"/>',
'tag':'<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
'anchor':'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 13a7 7 0 0014 0M8 11h8"/>',
'umpire':'<path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0z"/>',
'cog':'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/>',
}
def ic(n,s=16,col="currentColor",sw=1.8):
    return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="{col}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICON[n]}</svg>'

TABS=[("Terrain","Main"),("Analysis","Analysis"),("Forces","Orbat"),("Plan","Planning"),("Troop leading","Tlp"),("Rehearse","Rehearsal"),("Simulate","Simulation"),("Review","Replay"),("Analyse","Analytics"),("Library","Library")]
def topbar(active,extra=""):
    tabs="".join(f'<a href="{f}.dc.html" class="{"on" if n==active else ""}">{n}</a>' for n,f in TABS)
    return f'''<header style="height:48px;display:flex;align-items:center;gap:14px;padding:0 10px 0 14px;background:#10151c;border-bottom:1px solid #2b3543;flex-shrink:0">
<div style="display:flex;align-items:center;gap:9px;min-width:0"><svg width="22" height="22" viewBox="0 0 24 24" fill="#f2b441" aria-hidden="true"><path d="M2 7.75L7 3.75V16.25L2 20.25Z"/><path d="M7 3.75L12 7.75V20.25L7 16.25Z" fill-opacity=".72"/><path d="M12 7.75L17 3.75V16.25L12 20.25Z"/><path d="M17 3.75L22 7.75V20.25L17 16.25Z" fill-opacity=".72"/></svg><span style="font-weight:700;font-size:13px;letter-spacing:.02em">Miltiadis</span><span style="color:#7d8a9c">/</span><span style="font-size:12.5px;color:#c9d2de;white-space:nowrap">Exercise IRON LANTERN</span></div>
<nav class="tabs" aria-label="Modes" style="display:flex;flex:1;min-width:0;overflow:hidden">{tabs}</nav>
<div style="display:flex;align-items:center;gap:2px">{extra}<div role="group" aria-label="Interface language" style="display:flex;border:1px solid #68788d;border-radius:6px;overflow:hidden;margin-right:6px"><button class="btn" style="border:0;border-radius:0;padding:4px 8px;font-size:11px;background:#2c3a4d">EN</button><button class="btn" style="border:0;border-radius:0;padding:4px 8px;font-size:11px;background:transparent;color:#a3afbf">ΕΛ</button></div><button class="ib" aria-label="Undo (Ctrl+Z)">{ic("undo")}</button><button class="ib" aria-label="Redo (Ctrl+Shift+Z)">{ic("redo")}</button><span style="width:1px;height:20px;background:#2b3543;margin:0 6px"></span><span style="font-size:11px;color:#a3afbf;display:inline-flex;align-items:center;gap:5px;margin-right:8px">{ic("check",13,"#4cc38a")}Saved</span><button class="btn">{ic("export",14)}Export</button></div>
</header>'''

def statusbar(extra=""):
    return f'''<footer style="height:28px;display:flex;align-items:center;gap:18px;padding:0 12px;background:#10151c;border-top:1px solid #2b3543;font-size:11px;color:#a3afbf;flex-shrink:0;white-space:nowrap;overflow:hidden">
<span class="mono" style="color:#e6eaf0">MGRS 34T FL 48213 73562</span><span class="mono">Elev 287 m</span><span class="mono">Slope 6°</span><span>Scale <span class="mono">1:12500</span></span><span style="display:inline-flex;align-items:center;gap:4px">{ic("lock",12)}Offline · no network</span><span style="color:#f2b441">Fictional scenario and terrain</span>{extra}<span style="flex:1"></span><span style="display:inline-flex;align-items:center;gap:5px;color:#f2b441">{ic("warn",12,"#f2b441")}38 placeholder values in use</span><span>Terrain: DEM 1 m (imported) + public 30 m</span></footer>'''

def timebar(cursor=0.456,label="H−00:08",mode="plan",clock="04:52 · D-day"):
    phases=[("I · Move to ORP",0,.30,"#2a4a7a"),("II · Occupy SBF",.30,.46,"#2c5d6e"),("III · Assault",.46,.70,"#6a3d2a"),("IV · Consolidate",.70,1,"#3f4a2a")]
    segs="".join(f'<div style="position:absolute;left:{a*100}%;width:{(b-a)*100}%;top:0;bottom:0;background:{c};border-right:1px solid #0d1117;display:flex;align-items:center;padding-left:6px;font-size:10.5px;color:#e6eaf0;overflow:hidden;white-space:nowrap">{n}</div>' for n,a,b,c in phases)
    dps="".join(f'<div style="position:absolute;left:{p*100}%;top:-5px;width:10px;height:10px;margin-left:-5px;transform:rotate(45deg);background:#f2b441;border:1px solid #0d1117" title="{t}"></div>' for p,t in [(.41,"DP1"),(.58,"DP2")])
    ticks="".join(f'<span class="mono" style="position:absolute;left:{i*10}%;font-size:10px;color:#7d8a9c;transform:translateX(-50%)">{t}</span>' for i,t in enumerate(["03:30","03:48","04:06","04:24","04:42","05:00","05:18","05:36","05:54","06:12","06:30"]))
    return f'''<div style="height:58px;display:flex;align-items:center;gap:10px;padding:0 12px;background:#121820;border-top:1px solid #2b3543;flex-shrink:0">
<button class="ib" aria-label="Play">{ic("play",15)}</button><button class="ib" aria-label="Step forward">{ic("step",15)}</button>
<div style="display:flex;flex-direction:column;width:128px;flex-shrink:0;white-space:nowrap"><span class="mono" style="font-size:13px;color:#fff">{label}</span><span style="font-size:10px;color:#a3afbf">{clock}</span></div>
<div style="flex:1;position:relative;height:40px;min-width:200px">
<div style="position:absolute;left:0;right:0;top:4px;height:18px;border-radius:4px;overflow:hidden">{segs}</div>{dps.replace("top:-5px","top:8px")}
<div style="position:absolute;left:0;right:0;top:26px;height:12px">{ticks}</div>
<div style="position:absolute;left:{cursor*100}%;top:0;bottom:12px;width:2px;background:#fff;box-shadow:0 0 0 1px #0d1117"><div style="position:absolute;top:-3px;left:-5px;width:12px;height:6px;background:#fff;border-radius:2px"></div></div>
</div>
<span class="lbl" style="font-size:10px">{"Plan time" if mode=="plan" else "Sim time"}</span></div>'''

# ---------- map overlay SVG helpers ----------
FILL={'f':'#80e0ff','h':'#ff8080','n':'#aaffaa','u':'#ffff80'}
def sym(x,y,aff='f',ech='',mod='inf',lab='',s=1.0,sel=False,dim=False):
    o=[]; op=' opacity="0.45"' if dim else ''
    o.append(f'<g transform="translate({x},{y}) scale({s})"{op}>')
    if sel: o.append('<rect x="-21" y="-17" width="42" height="34" rx="3" fill="none" stroke="#f2b441" stroke-width="2.2" stroke-dasharray="4 2"/>')
    if aff=='f':
        o.append(f'<rect x="-15" y="-10" width="30" height="20" fill="{FILL[aff]}" stroke="#000" stroke-width="1.3"/>'); bx,by=15,10
    elif aff=='h':
        o.append(f'<path d="M0 -15L15 0L0 15L-15 0Z" fill="{FILL[aff]}" stroke="#000" stroke-width="1.3"/>'); bx,by=8,8
    elif aff=='n':
        o.append(f'<rect x="-12" y="-12" width="24" height="24" fill="{FILL[aff]}" stroke="#000" stroke-width="1.3"/>'); bx,by=12,12
    else:
        o.append(f'<path d="M-6 -12a6 6 0 0112 0a6 6 0 016 6v0a6 6 0 010 12a6 6 0 01-6 6a6 6 0 01-12 0a6 6 0 01-6-6a6 6 0 010-12a6 6 0 016-6z" transform="translate(0 0) scale(.8)" fill="{FILL[aff]}" stroke="#000" stroke-width="1.5"/>'); bx,by=9,9
    if mod in('inf','wpn','hq'):
        o.append(f'<path d="M{-bx} {-by}L{bx} {by}M{-bx} {by}L{bx} {-by}" stroke="#000" stroke-width="1.1"/>')
    if mod=='wpn': o.append(f'<path d="M0 {by-1}V{-by+2}M-3 {-by+5}L0 {-by+2}L3 {-by+5}" stroke="#000" stroke-width="1.3" fill="none"/>')
    if mod=='at': o.append(f'<path d="M{-bx} {by}L0 {-by}L{bx} {by}" stroke="#000" stroke-width="1.2" fill="none"/>')
    if mod=='recon': o.append(f'<path d="M{-bx} {by}L{bx} {-by}" stroke="#000" stroke-width="1.2"/>')
    if mod=='hq': o.append(f'<path d="M{-bx} {by}V{by+10}" stroke="#000" stroke-width="1.4"/>')
    if mod=='veh': o.append(f'<ellipse cx="0" cy="0" rx="{bx-4}" ry="{by-5}" fill="none" stroke="#000" stroke-width="1.2"/>')
    top=-by-4
    if ech=='team': o.append(f'<g transform="translate(0 {top-3})"><circle r="3.2" fill="none" stroke="#000" stroke-width="1.1"/><path d="M-4 3L4 -3" stroke="#000" stroke-width="1.1"/></g>')
    else:
        n={'sqd':1,'sec':2,'plt':3}.get(ech,0)
        for i in range(n): o.append(f'<circle cx="{(i-(n-1)/2)*6}" cy="{top-2}" r="2.1" fill="#000"/>')
    # A dimmed symbol keeps a full-strength label outside the dimmed group, so the label still meets 4.5:1 on its halo (review U8).
    lbl_svg=f'<text x="{bx+4}" y="4" font-size="10.5" font-weight="600" class="mlbl" fill="#111">{lab}</text>' if lab else ''
    if dim and lab: o.append(f'</g><g transform="translate({x},{y}) scale({s})">{lbl_svg}')
    elif lab: o.append(lbl_svg)
    o.append('</g>'); return ''.join(o)

def pl(points,name,col=FB,dash=""):
    d="M"+" L".join(f"{a},{b}" for a,b in points)
    (x0,y0),(x1,y1)=points[0],points[-1]
    return f'<path d="{d}" fill="none" stroke="{col}" stroke-width="2" {dash}/><text x="{x0+4}" y="{y0+14}" font-size="10.5" font-weight="700" class="mlbl" fill="{col}">{name}</text><text x="{x1+4}" y="{y1-6}" font-size="10.5" font-weight="700" class="mlbl" fill="{col}">{name}</text>'
def area(d,name,col=FB,dash="",fill="none",sz=12,lx=None,ly=None):
    t=f'<text x="{lx}" y="{ly}" font-size="{sz}" font-weight="700" text-anchor="middle" class="mlbl" fill="{col}">{name}</text>' if lx is not None else ''
    return f'<path d="{d}" fill="{fill}" stroke="{col}" stroke-width="2" {dash}/>'+t
def blob(cx,cy,rx,ry,k=0):
    pts=[]
    for i in range(14):
        a=i/14*2*math.pi; r=1+0.09*math.sin(3*a+k)+0.05*math.cos(5*a+k)
        pts.append((cx+rx*r*math.cos(a),cy+ry*r*math.sin(a)))
    d=f"M{pts[0][0]:.0f},{pts[0][1]:.0f}"
    for i in range(1,15):
        p=pts[i%14]; q=pts[(i-1)%14]; d+=f" Q{q[0]:.0f},{q[1]:.0f} {(p[0]+q[0])/2:.0f},{(p[1]+q[1])/2:.0f}"
    return d+"Z"
def route(points,col=FB,w=2.4,dash='',arrow=True):
    d="M"+" L".join(f"{a},{b}" for a,b in points)
    s=f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linejoin="round" {dash}/>'
    if arrow:
        (a,b),(c,e)=points[-2],points[-1]; ang=math.atan2(e-b,c-a)
        p1=(c-11*math.cos(ang-0.45),e-11*math.sin(ang-0.45)); p2=(c-11*math.cos(ang+0.45),e-11*math.sin(ang+0.45))
        s+=f'<path d="M{p1[0]:.1f},{p1[1]:.1f} L{c},{e} L{p2[0]:.1f},{p2[1]:.1f}" fill="none" stroke="{col}" stroke-width="{w}"/>'
    return s
def axis(points,name,col=FB,w=16):
    # double-line axis of advance
    import math
    L=[];R=[]
    for i,(x,y) in enumerate(points):
        a=points[max(i-1,0)]; b=points[min(i+1,len(points)-1)]
        ang=math.atan2(b[1]-a[1],b[0]-a[0]); nx,ny=-math.sin(ang),math.cos(ang)
        L.append((x+nx*w/2,y+ny*w/2)); R.append((x-nx*w/2,y-ny*w/2))
    (x,y)=points[-1]; a=points[-2]; ang=math.atan2(y-a[1],x-a[0]); nx,ny=-math.sin(ang),math.cos(ang)
    tip=(x+math.cos(ang)*22,y+math.sin(ang)*22)
    d="M"+" L".join(f"{p[0]:.0f},{p[1]:.0f}" for p in L)+f" L{x+nx*w:.0f},{y+ny*w:.0f} L{tip[0]:.0f},{tip[1]:.0f} L{x-nx*w:.0f},{y-ny*w:.0f} L"+" L".join(f"{p[0]:.0f},{p[1]:.0f}" for p in R[::-1])+"Z"
    m=points[len(points)//2]
    return f'<path d="{d}" fill="{col}" fill-opacity="0.08" stroke="{col}" stroke-width="1.8"/><text x="{m[0]}" y="{m[1]+4}" font-size="11" font-weight="700" text-anchor="middle" class="mlbl" fill="{col}">{name}</text>'
def cp(x,y,n,col=FB,shape='c'):
    if shape=='c': g=f'<circle cx="{x}" cy="{y}" r="9" fill="#fff" stroke="{col}" stroke-width="1.8"/>'
    else: g=f'<path d="M{x} {y-10}L{x+9} {y+6}L{x-9} {y+6}Z" fill="#fff" stroke="{col}" stroke-width="1.8"/>'
    return g+f'<text x="{x}" y="{y+3.5 if shape=="c" else y+4}" font-size="9" font-weight="700" text-anchor="middle" fill="{col}">{n}</text>'
def lbl(x,y,t,col="#111",sz=10.5,anchor="start",w=600):
    return f'<text x="{x}" y="{y}" font-size="{sz}" font-weight="{w}" text-anchor="{anchor}" class="mlbl" fill="{col}">{t}</text>'
def trp(x,y,n,col=FB):
    return f'<circle cx="{x}" cy="{y}" r="5" fill="none" stroke="{col}" stroke-width="1.6"/><path d="M{x-8} {y}H{x+8}M{x} {y-8}V{y+8}" stroke="{col}" stroke-width="1.4"/>'+lbl(x+9,y-6,n,col,9.5)
def wire(points,col=EN):
    s='';
    for (a,b),(c,d) in zip(points[:-1],points[1:]):
        n=int(math.hypot(c-a,d-b)/8)
        for i in range(n):
            t0=i/n; t1=(i+1)/n; x0=a+(c-a)*t0; y0=b+(d-b)*t0; x1=a+(c-a)*t1; y1=b+(d-b)*t1
            s+=f'<path d="M{x0:.1f},{y0:.1f} L{(x0+x1)/2-3:.1f},{(y0+y1)/2-3:.1f} L{x1:.1f},{y1:.1f}" fill="none" stroke="{col}" stroke-width="1.5"/>'
    s+=f'<path d="M{points[0][0]},{points[0][1]} L'+" L".join(f"{p[0]},{p[1]}" for p in points[1:])+f'" stroke="{col}" stroke-width="1" fill="none"/>'
    return s
def sector(x,y,a1,a2,r,col=FB,lab=''):
    def pt(a): return (x+r*math.sin(math.radians(a)),y-r*math.cos(math.radians(a)))
    p1,p2=pt(a1),pt(a2)
    s=f'<path d="M{x},{y} L{p1[0]:.0f},{p1[1]:.0f} M{x},{y} L{p2[0]:.0f},{p2[1]:.0f}" stroke="{col}" stroke-width="1.6" fill="none"/><path d="M{p1[0]:.0f},{p1[1]:.0f} A{r},{r} 0 0 1 {p2[0]:.0f},{p2[1]:.0f}" stroke="{col}" stroke-width="1.2" stroke-dasharray="3 3" fill="{col}" fill-opacity="0.06"/>'
    if lab: s+=lbl(p2[0]+4,p2[1],lab,col,9.5)
    return s
def grid():
    s=''
    for gx in range(0,1201,67):  # 100 m ~ 66.7 units
        major=(gx//67)%10==0
    for i in range(0,19):
        X=i*66.67
        s+=f'<line x1="{X:.1f}" y1="0" x2="{X:.1f}" y2="760" stroke="#20324a" stroke-opacity="{0.38 if i%5==0 else 0.12}" stroke-width="{1.2 if i%5==0 else 0.8}"/>'
        if i%5==0: s+=f'<text x="{X+3:.0f}" y="12" font-size="9.5" class="mlbl mono" fill="#20324a">{482+i//5*5//5 if False else 48+i//5}</text>'
    for j in range(0,12):
        Y=760-j*66.67
        s+=f'<line x1="0" y1="{Y:.1f}" x2="1200" y2="{Y:.1f}" stroke="#20324a" stroke-opacity="{0.38 if j%5==0 else 0.12}" stroke-width="{1.2 if j%5==0 else 0.8}"/>'
        if j%5==0: s+=f'<text x="3" y="{Y-3:.0f}" font-size="9.5" class="mlbl mono" fill="#20324a">{73+j//5}</text>'
    return s

def mapview(svg, layers=(), extra_html="", style="flex:1", grid_on=True, base=True, zoom=None, tilt=False):
    imgs=''
    if base: imgs+=f'<img src="{BASE}" alt="Fictional terrain: hill IRON, Kria stream, village VALTOS" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">'
    for L,op in layers:
        imgs+=f'<img src="{L}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:{op}">'
    g=grid() if grid_on else ''
    inner_style="position:absolute;inset:0"
    fitimg="object-fit:cover"
    if zoom:
        fx,fy,k=zoom; wv=k*100
        inner_style=f"position:absolute;width:{wv:.0f}cqw;aspect-ratio:1200/760;left:calc(50cqw - {fx/1200*wv:.1f}cqw);top:calc(50cqh - {fy/760*wv*760/1200:.1f}cqw)"
        fitimg="object-fit:fill"
        imgs=imgs.replace("object-fit:cover",fitimg)
    if tilt: inner_style+=";transform-origin:50% 60%;transform:perspective(900px) rotateX(48deg) scale(1.25)"
    par="none" if zoom else "xMidYMid slice"
    return f'''<div style="position:relative;overflow:hidden;container-type:size;background:{"#0d1117" if tilt else "#d8d4c2"};{style}"><div style="{inner_style}">{imgs}<svg viewBox="0 0 1200 760" preserveAspectRatio="{par}" style="position:absolute;inset:0;width:100%;height:100%" role="img" aria-label="Map overlay with units and graphics">{g}{svg}</svg></div>{extra_html}</div>'''

def mapctl(tilt=False):
    return f'''<div style="position:absolute;right:12px;top:12px;display:flex;flex-direction:column;gap:6px">
<div style="background:#151b23ee;border:1px solid #2b3543;border-radius:8px;display:flex;flex-direction:column;padding:2px"><button class="ib" aria-label="Zoom in">{ic("plus")}</button><button class="ib" aria-label="Zoom out">{ic("minus")}</button></div>
<div style="background:#151b23ee;border:1px solid #2b3543;border-radius:8px;display:flex;flex-direction:column;padding:2px"><button class="ib" aria-label="Reset north, drag to rotate">{ic("compass")}</button><button class="ib {"on" if tilt else ""}" aria-label="Tilt to see relief">{ic("tilt")}</button></div></div>'''

def page(title,body,props=None):
    props=props or {"$preview":{"width":1440,"height":900}}
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
{HELMET}
<div style="width:100%;height:900px;display:flex;flex-direction:column;background:#0d1117;color:#e6eaf0;font-family:Inter,system-ui,sans-serif;font-size:13px;overflow:hidden">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{json.dumps(props)}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>'''

def panel(content,w=300,side="left",style=""):
    b="border-right" if side=="left" else "border-left"
    return f'<aside style="width:{w}px;flex-shrink:0;background:#151b23;{b}:1px solid #2b3543;display:flex;flex-direction:column;overflow:hidden;{style}">{content}</aside>'
def toggle(on):
    return f'<span style="width:28px;height:16px;border-radius:99px;background:{"#f2b441" if on else "#68788d"};position:relative;flex-shrink:0;display:inline-block"><span style="position:absolute;top:2px;left:{14 if on else 2}px;width:12px;height:12px;border-radius:50%;background:{"#14110a" if on else "#e6eaf0"}"></span></span>'
def row(label,right,sub=""):
    s=f'<div style="font-size:10.5px;color:#7d8a9c">{sub}</div>' if sub else ''
    return f'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 14px;min-height:44px;box-sizing:border-box"><div style="min-width:0"><div style="font-size:12.5px">{label}</div>{s}</div>{right}</div>'
def heights_along(p0,p1,n=120):
    xs=np.linspace(p0[0],p1[0],n); ys=np.linspace(p0[1],p1[1],n)
    return np.array([H_[int(y),int(x)] for x,y in zip(xs,ys)])
def toolrail(active,tools):
    b="".join(f'<button class="ib {"on" if t==active else ""}" aria-label="{lab}" title="{lab}">{ic(t,17)}</button>' for t,lab in tools)
    return f'<div style="position:absolute;left:12px;top:12px;background:#151b23ee;border:1px solid #2b3543;border-radius:8px;padding:3px;display:flex;flex-direction:column;gap:2px">{b}</div>'

def token_audit(html):
    """Return the colours in a generated screen that are not design-system tokens (map art and charts excepted by the caller)."""
    import re
    vals={v.lower()[:7] for v in TOK.values()}
    return sorted({c.lower() for c in re.findall(r'#[0-9a-fA-F]{6}\b',html)}-vals)
