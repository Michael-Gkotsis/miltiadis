from scen import *
# M3 conditions panel with weather periods and versions (docs/plans/weather-and-conditions.md, sections 2.1 and 8).
def build():
    svg=friendly_graphics(full=False)+enemy()+friendly_units(sel='1')
    tools=[("select","Select (V)"),("ruler","Distance (D)"),("bearing","Bearing (N)"),("area","Area (A)"),("rings","Range rings (C)"),("eye","Line of sight (L)")]
    mp=mapview(svg,extra_html=toolrail("select",tools)+mapctl())
    seg=lambda items,on,label: f'<div role="radiogroup" aria-label="{label}" style="display:flex;border:1px solid #68788d;border-radius:6px;overflow:hidden">'+"".join(f'<button role="radio" aria-checked="{"true" if i==on else "false"}" class="btn" style="flex:1;justify-content:center;border:0;border-radius:0;padding:6px 4px;{"background:#f2b441;color:#14110a;font-weight:600" if i==on else ""}">{t}</button>' for i,t in enumerate(items))+'</div>'
    R=f'<div class="ph"><span>Conditions</span><button class="ib" aria-label="Close conditions">{ic("x")}</button></div><div style="overflow:auto;flex:1">'
    # version
    R+=f'<div style="display:flex;gap:8px;align-items:center;padding:12px 14px 8px"><div style="flex:1">{seg(["Expected","Worst case"],0,"Weather version")}</div><button class="btn" aria-label="Add a weather version">{ic("plus",15)}</button></div>'
    R+='<div style="padding:0 14px 10px;font-size:11.5px;color:#a3afbf">Starts 14 Mar 2027, 22:00. Source: brigade weather brief.</div>'
    # periods
    rows=[("22:00","moon","Dry ground","6000 m","No rain or snow · 9 °C · from 270°, 12 km/h",False),("01:00","cloud","Wet ground","3000 m","Light rain · 7 °C · from 270°, 20 km/h",True),("04:30","cloud","Mud","1200 m","No rain or snow · 6 °C · calm",False)]
    R+='<div style="display:flex;justify-content:space-between;align-items:center;padding:0 14px 6px"><span class="lbl">Periods</span><button class="btn">'+ic("plus",14)+'Add period</button></div>'
    R+='<div role="listbox" aria-label="Weather periods" style="border-top:1px solid #232c38">'
    for t,i,g,v,s,on in rows:
        R+=f'<div role="option" aria-selected="{"true" if on else "false"}" tabindex="0" style="display:flex;gap:12px;align-items:center;min-height:56px;padding:0 14px;border-bottom:1px solid #232c38;box-shadow:inset 3px 0 0 {"#f2b441" if on else "transparent"};background:{"#2c3a4d" if on else "#151b23"}"><span class="mono" style="font-size:13px;color:#e6eaf0">{t}</span><span style="color:#c9d2de;display:inline-flex">{ic(i,18)}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:13px;font-weight:600;color:#e6eaf0">{v} · {g}</span><span style="display:block;font-size:11px;color:#c9d2de;margin-top:2px">{s}</span></span></div>'
    R+='</div>'
    # editor
    inp=lambda l,v,u="",w="1 1 0": f'<label style="flex:{w};min-width:0;display:flex;flex-direction:column;gap:4px;font-size:11px;color:#a3afbf">{l}<span style="position:relative;display:block"><input value="{v}" style="width:100%;font:inherit;font-size:13px;color:#e6eaf0;background:#1b222c;border:1px solid #68788d;border-radius:6px;padding:0 10px"><span style="position:absolute;right:10px;top:14px;font-size:12px;color:#a3afbf">{u}</span></span></label>'
    sel=lambda l,o,w="1 1 0": f'<label style="flex:{w};min-width:0;display:flex;flex-direction:column;gap:4px;font-size:11px;color:#a3afbf">{l}<select style="width:100%;font:inherit;font-size:13px;color:#e6eaf0;background:#1b222c;border:1px solid #68788d;border-radius:6px;padding:0 8px"><option>{o}</option></select></label>'
    line=lambda *c: '<div style="display:flex;gap:10px">'+"".join(c)+'</div>'
    R+=f'<div style="padding:12px 14px 4px;display:flex;justify-content:space-between;align-items:center"><span class="lbl">Period from 01:00</span><button class="btn">Fill from…{ic("down",13)}</button></div><div style="padding:4px 14px 12px;display:flex;flex-direction:column;gap:10px">'
    R+=line(inp("Starts","01:00"),inp("Visibility","3000","m"),inp("Temperature","7","°C"))
    R+=line(sel("Rain or snow","Light rain"),sel("Cloud","8 of 8, overcast"))
    R+=line(inp("Wind from (true)","270","°"),inp("Wind speed","20","km/h"),inp("Humidity","","not given"))
    R+='<div style="display:flex;flex-direction:column;gap:4px"><span style="font-size:11px;color:#a3afbf">Ground</span>'+seg(["Dry","Wet","Mud","Snow","Frozen"],1,"Ground state")+'</div>'
    R+='<div style="display:flex;justify-content:space-between"><button class="btn">More values'+ic("down",13)+'</button><button class="btn">Delete period</button></div></div></div>'
    body=topbar("Terrain")+f'<div style="flex:1;display:flex;min-height:0">{mp}{panel(R,392,"right")}</div>'+timebar()+statusbar()
    return page("Conditions: weather periods and versions",body)
