from scen import *
N_ROUTE=[(420,405),(380,260),(520,165),(700,165),(820,215)]
def card(title,side,svg,facts,badge,bcol):
    col="#9cc2ff" if side=="f" else "#ffb3b3"
    mp=mapview(svg,style="height:236px;flex-shrink:0",grid_on=False)
    fs="".join(f'<div style="display:flex;justify-content:space-between;gap:10px;font-size:11.5px;padding:3px 0"><span style="color:#a3afbf">{a}</span><span style="text-align:right">{b}</span></div>' for a,b in facts)
    return f'<article style="background:#151b23;border:1px solid #2b3543;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;min-width:0"><div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px"><span style="font-weight:700;color:{col}">{title}</span><span class="chip" style="border-color:{bcol};color:{bcol}">{badge}</span></div>{mp}<div style="padding:8px 12px">{fs}</div></article>'
def build():
    c1=friendly_graphics()+friendly_units(dim=True)+enemy(dim=True)
    c2=pl([(330,20),(300,740)],"LD")+area(blob(OBJ[0],OBJ[1]-10,95,70,1),"OBJ IRON",sz=14,lx=OBJ[0]+10,ly=OBJ[1]-62)
    c2+=f'<path d="M730,420 L745,434 L745,470 L730,484" fill="none" stroke="{FB}" stroke-width="2.2"/>'+lbl(690,505,"SBF 2",FB,11,w=700)
    c2+=axis(N_ROUTE,"AXIS STEEL")+friendly_units(dim=True)+enemy(dim=True)
    e1=enemy()+axis([(880,250),(980,230),(1110,250)],"WITHDRAW",col=EN,w=14)+area(blob(1080,240,50,32),"ALT POS",col=EN,dash='stroke-dasharray="6 4"',lx=1080,ly=244)
    e2=enemy()+axis([(1045,205),(1000,330),(900,400),(800,420)],"CATK",col=EN,w=18)+lbl(950,470,"Reserve counterattacks into EA once assault crosses PL ZINC",EN,10,"middle",700)
    grid_=f'''<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
{card("COA 1 · Southern envelopment","f",c1,[("Main effort","2nd and 3rd Sqd, route B, gully and woods"),("Support","1st Sqd + MGs at SBF 1, 570 m"),("Risk","Stream crossing observed for 2 min")],"Selected","#f2b441")}
{card("COA 2 · Northern attack","f",c2,[("Main effort","Platoon along AXIS STEEL, open slope"),("Support","MGs at SBF 2 in southern woods"),("Risk","640 m in view of K1")],"Draft","#a3afbf")}
{card("EN COA 1 · Most likely","h",e1,[("Concept","Defend IRON with squad and MG; withdraw east"),("Trigger","30% casualties or flanked"),("Source","Template: hasty defence, squad")],"Most likely","#ff8f8f")}
{card("EN COA 2 · Most dangerous","h",e2,[("Concept","Hold, then counterattack with reserve section"),("Trigger","Friendly crosses PL ZINC"),("Source","Template: counterattack, section")],"Most dangerous","#ff8f8f")}
</div>'''
    mat=f'''<div style="background:#151b23;border:1px solid #2b3543;border-radius:10px;padding:12px 14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span style="font-weight:700">Wargame pairs</span><span style="font-size:11px;color:#a3afbf">Median of 500 runs each · spread in brackets</span></div>
<table class="t"><thead><tr><th scope="col" style="width:28%"><br></th><th scope="col" style="width:36%">vs EN COA 1 · most likely</th><th scope="col" style="width:36%">vs EN COA 2 · most dangerous</th></tr></thead><tbody>
<tr><th scope="row" style="color:#9cc2ff">COA 1</th><td><span class="mono">OBJ 05:31</span> <span style="color:#a3afbf">(05:12–06:04)</span><br><span class="mono">3 casualties</span> <span style="color:#a3afbf">(1–6)</span></td><td><span class="mono">OBJ 05:48</span> <span style="color:#a3afbf">(05:20–n/a)</span><br><span class="mono">6 casualties</span> <span style="color:#a3afbf">(2–11)</span></td></tr>
<tr><th scope="row" style="color:#9cc2ff">COA 2</th><td><span class="mono">OBJ 05:19</span> <span style="color:#a3afbf">(05:02–05:55)</span><br><span class="mono">5 casualties</span> <span style="color:#a3afbf">(2–9)</span></td><td><span class="mono">OBJ 05:40</span> <span style="color:#a3afbf">(05:10–n/a)</span><br><span class="mono">8 casualties</span> <span style="color:#a3afbf">(3–14)</span></td></tr></tbody></table>
<div style="font-size:11px;color:#f6d79a;margin-top:8px;display:flex;gap:6px;align-items:center">{ic("warn",13,"#f2b441")}Model results with placeholder values. Use them to ask questions, not as predictions.</div></div>'''
    body=topbar("Plan")+f'''<div style="flex:1;overflow:auto;padding:16px 20px;display:flex;flex-direction:column;gap:14px">
<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><div><div style="font-size:20px;font-weight:700">Courses of action</div><div style="font-size:12px;color:#a3afbf">Two friendly and two enemy courses of action for this scenario, side by side.</div></div><div style="display:flex;gap:8px"><button class="btn">{ic("plus",13)}New COA</button><button class="btn">Duplicate COA 1</button><a class="btn pri" href="Compare.dc.html" style="text-decoration:none">Compare with criteria</a></div></div>
{grid_}{mat}</div>'''+statusbar()
    return page("Courses of action side by side",body)
