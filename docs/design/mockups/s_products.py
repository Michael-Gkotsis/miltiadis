from scen import *
BANNER='<div style="background:#f2b441;color:#14110a;text-align:center;font-size:10px;font-weight:800;letter-spacing:.12em;padding:3px">[BANNER TEXT] · EXERCISE · FICTIONAL DATA</div>'
def rangecard():
    # range card sketch: MG 1 at bottom centre, sector, TRPs, dead space
    cx,cy,R=260,300,250
    s=f'<svg viewBox="0 0 520 330" style="width:100%;height:auto;display:block" role="img" aria-label="Range card sketch for MG team 1">'
    for r,t in [(83,"200"),(166,"400"),(250,"600")]:
        s+=f'<path d="M{cx-r},{cy} A{r},{r} 0 0 1 {cx+r},{cy}" fill="none" stroke="#999" stroke-width="0.8" stroke-dasharray="3 3"/><text x="{cx+r-4}" y="{cy-4}" font-size="9" fill="#666" text-anchor="end">{t} m</text>'
    def P(a,r): return cx+r*math.sin(math.radians(a)),cy-r*math.cos(math.radians(a))
    a1,a2=-35,40
    p1,p2=P(a1,R),P(a2,R)
    s+=f'<path d="M{cx},{cy} L{p1[0]:.0f},{p1[1]:.0f} A{R},{R} 0 0 1 {p2[0]:.0f},{p2[1]:.0f}Z" fill="#1a3f9a" fill-opacity=".06" stroke="#1a3f9a" stroke-width="1.6"/>'
    d1,d2=P(5,150),P(22,205)
    s+=f'<path d="M{P(2,140)[0]:.0f},{P(2,140)[1]:.0f} L{P(24,190)[0]:.0f},{P(24,190)[1]:.0f} L{P(26,225)[0]:.0f},{P(26,225)[1]:.0f} L{P(0,175)[0]:.0f},{P(0,175)[1]:.0f}Z" fill="url(#hatch)" stroke="#555" stroke-width="0.8"/><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V6" stroke="#555" stroke-width="1.2"/></pattern></defs>'
    s+=f'<text x="{P(14,180)[0]+20:.0f}" y="{P(14,180)[1]:.0f}" font-size="9" fill="#333">DEAD SPACE</text>'
    fp=P(10,R); s+=f'<path d="M{cx},{cy} L{fp[0]:.0f},{fp[1]:.0f}" stroke="#1a3f9a" stroke-width="3"/><text x="{fp[0]+6:.0f}" y="{fp[1]+10:.0f}" font-size="10" font-weight="700" fill="#1a3f9a">FPL 090°</text>'
    for a,r,n in [(-20,190,"TRP 03"),(30,140,"TRP 04")]:
        x,y=P(a,r); s+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="4" fill="none" stroke="#111"/><path d="M{x-7:.0f} {y:.0f}h14M{x:.0f} {y-7:.0f}v14" stroke="#111"/><text x="{x+8:.0f}" y="{y-6:.0f}" font-size="9.5" fill="#111">{n}</text>'
    s+=f'<path d="M{cx-8},{cy} L{cx-8},{cy+8} L{cx+8},{cy+8} L{cx+8},{cy}" fill="none" stroke="#111" stroke-width="2"/><text x="{cx}" y="{cy+22}" font-size="10" text-anchor="middle" fill="#111" font-weight="700">MG 1 · 34T FL 4891 7342</text>'
    s+=f'<path d="M20 30 v-20 M14 16 l6 -8 6 8" stroke="#111" fill="none" stroke-width="1.4"/><text x="17" y="44" font-size="10" fill="#111">N</text></svg>'
    return s
def build():
    prods=[("Range cards","5 positions · from line of sight","ok",True),("Squad sector sketches","3 squads","ok",False),("Platoon sector sketch","Merged from squad sketches","warn",False),("Fire plan and target list","6 targets, 1 priority","ok",False),("CASEVAC plan","CCP at ORP, route to AA","ok",False),("Communications plan","Nets, call signs, signals","ok",False),("Five-paragraph order","OPORD, 9 pages","ok",False),("Map overlay for print","A3, 1:10 000","ok",False)]
    L=f'<div class="ph"><span>Generated products</span><button class="btn" style="padding:3px 8px;font-size:11px">Regenerate all</button></div><div style="overflow:auto;flex:1">'
    for n,s,st,sel in prods:
        mark=f'<span style="color:#4cc38a">{ic("check",13)}</span>' if st=="ok" else f'<span style="color:#f2b441">{ic("warn",13,"#f2b441")}</span>'
        L+=f'<div style="display:flex;gap:10px;align-items:center;padding:9px 14px;border-bottom:1px solid #232c38;{"background:#2c3a4d;border-left:2px solid #f2b441" if sel else "border-left:2px solid transparent"}">{ic("file",15)}<div style="flex:1;min-width:0"><div style="font-size:12.5px">{n}</div><div style="font-size:10.5px;color:{"#f2b441" if st=="warn" else ("#a3afbf" if sel else "#7d8a9c")}">{"Out of date: 3rd Sqd moved 20 m" if st=="warn" else s}</div></div>{mark}</div>'
    L+=f'</div><div style="padding:12px 14px;border-top:1px solid #2b3543;display:flex;flex-direction:column;gap:8px"><div class="lbl">Banner on every export and print</div><input value="[BANNER TEXT] · EXERCISE · FICTIONAL DATA" aria-label="Banner text" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:5px;padding:6px 8px"><div style="display:flex;gap:6px;align-items:center;font-size:11.5px;color:#a3afbf">Language of products <button class="btn" style="padding:3px 8px;font-size:11px;background:#2c3a4d">EN</button><button class="btn" style="padding:3px 8px;font-size:11px">ΕΛ</button></div></div>'
    rc=f'''<div style="background:#fbfaf6;color:#111;border-radius:4px;box-shadow:0 8px 30px #0008;width:560px;max-width:100%;font-family:Inter,sans-serif;overflow:hidden">{BANNER}<div style="padding:14px 18px">
<div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #111;padding-bottom:6px"><span style="font-weight:800;font-size:15px">RANGE CARD</span><span style="font-size:11px">MG team 1 · 2nd Plt · Phase IV defence</span></div>
{rangecard()}
<table style="width:100%;border-collapse:separate;border-spacing:0;font-size:10.5px;margin-top:6px"><thead><tr><th scope="col" style="width:12%;text-align:left;border-bottom:1px solid #111;padding:3px">No.</th><th scope="col" style="width:30%;text-align:left;border-bottom:1px solid #111;padding:3px">Target</th><th scope="col" style="width:18%;text-align:left;border-bottom:1px solid #111;padding:3px">Direction</th><th scope="col" style="width:16%;text-align:left;border-bottom:1px solid #111;padding:3px">Range</th><th scope="col" style="width:24%;text-align:left;border-bottom:1px solid #111;padding:3px">Ammo</th></tr></thead><tbody>
<tr><td style="padding:3px">FPL</td><td style="padding:3px">Grazing fire east</td><td style="padding:3px">090°</td><td style="padding:3px">600 m</td><td style="padding:3px">Rapid</td></tr>
<tr><td style="padding:3px">1</td><td style="padding:3px">TRP 03, track junction</td><td style="padding:3px">070°</td><td style="padding:3px">470 m</td><td style="padding:3px">Sustained</td></tr>
<tr><td style="padding:3px">2</td><td style="padding:3px">TRP 04, gully mouth</td><td style="padding:3px">120°</td><td style="padding:3px">340 m</td><td style="padding:3px">Sustained</td></tr></tbody></table>
<div style="font-size:9.5px;color:#555;margin-top:8px">Generated 09/12/2026 16:58 from position, sector and line of sight on DEM 1 m. Values marked placeholder in data tables.</div></div>{BANNER}</div>'''
    C=f'<div style="flex:1;min-width:0;overflow:auto;background:#2a2f36;padding:22px;display:flex;flex-direction:column;align-items:center;gap:12px"><div style="display:flex;gap:8px;align-self:stretch;justify-content:space-between;flex-wrap:wrap"><div style="display:flex;gap:6px">'+"".join(f'<button class="btn" style="padding:4px 9px;font-size:11.5px;{"background:#2c3a4d;border-color:#4a6283" if i==0 else ""}">{t}</button>' for i,t in enumerate(["MG 1","MG 2","1st Sqd","2nd Sqd","3rd Sqd"]))+f'</div><div style="display:flex;gap:6px"><button class="btn">{ic("print",13)}Print</button><button class="btn">{ic("export",13)}PDF</button></div></div>{rc}</div>'
    op=f'''<div style="background:#fbfaf6;color:#111;border-radius:4px;overflow:hidden;font-size:10.5px;line-height:1.45">{BANNER}<div style="padding:12px 14px"><div style="font-weight:800;font-size:12px;margin-bottom:6px">ΔΙΑΤΑΓΗ ΕΠΙΧΕΙΡΗΣΕΩΝ · 2ος Ουλαμός</div>
<div><b>1. Κατάσταση.</b> α. Εχθρός: ομάδα (−) με πολυβόλο σε πρόχειρη άμυνα στο ύψωμα IRON…</div>
<div style="margin-top:4px"><b>2. Αποστολή.</b> Ο 2ος Ουλαμός επιτίθεται στις 05:00 για να καταλάβει τον ΑΝΚ IRON…</div>
<div style="margin-top:4px"><b>3. Εκτέλεση.</b> α. Ιδέα ενέργειας…</div>
<div style="margin-top:4px"><b>4. Υποστήριξη.</b> …</div><div style="margin-top:4px"><b>5. Διοίκηση και επικοινωνίες.</b> …</div>
<div style="font-size:9px;color:#666;margin-top:6px">Greek preview. Terms come from the glossary in docs/ and need your review.</div></div></div>'''
    R=f'<div class="ph"><span>Five-paragraph order</span><button class="btn" style="padding:3px 8px;font-size:11px">{ic("export",12)}DOCX</button></div><div style="overflow:auto;flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:10px">{op}<div style="font-size:11.5px;color:#a3afbf;line-height:1.5">Paragraphs fill from mission analysis, the task organisation, the sync matrix and the fire plan. Text you edit here is kept when the plan changes.</div></div>'
    body=topbar("Troop leading")+f'<div style="flex:1;display:flex;min-height:0">{panel(L,290)}{C}{panel(R,320,"right")}</div>'+statusbar()
    return page("Generated products",body)
