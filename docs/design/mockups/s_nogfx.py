from scen import *
# M0 graphics fallbacks (M0 plan section 8; review U5): the software-graphics warning (dismissible)
# and the blocking no-graphics message, both as Callouts, shown side by side for review.

def callout(tone,title,text,actions,role):
    col={"warning":("#f2b441","#2a2312"),"danger":("#ff7474","#2a1d1f")}[tone]
    return f'''<div role="{role}" style="background:{col[1]};border:1px solid {col[0]};border-left:4px solid {col[0]};border-radius:8px;padding:12px 14px;display:flex;gap:12px;align-items:flex-start">
<span style="margin-top:2px">{ic("warn",18,col[0])}</span><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:13.5px;color:#fff">{title}</div><div style="font-size:12.5px;color:#e6eaf0;margin-top:4px;line-height:1.5">{text}</div><div style="display:flex;gap:8px;margin-top:10px">{actions}</div></div></div>'''

def build():
    svg=friendly_graphics(full=False)+enemy()+friendly_units()
    warn=callout("warning","The map runs without graphics acceleration","This computer gives the map a software renderer, so panning and large scenarios will be slow. Planning, analysis and simulation results are not affected.",
        '<button class="btn">Show details</button><button class="btn">Dismiss</button>',"status")
    left=mapview(svg,extra_html=f'<div style="position:absolute;left:14px;right:14px;top:14px">{warn}</div>',style="flex:1")
    block=callout("danger","The map cannot start on this computer","Miltiadis needs hardware WebGL2 to draw the map. This computer reports none. Update the graphics driver or enable hardware acceleration, then restart. Your scenarios are safe and can still be opened on another computer.",
        f'<button class="btn">{ic("export",14)}Export diagnostics</button><button class="btn">Retry</button>',"alert")
    right=f'<div style="flex:1;background:#0d1117;display:flex;align-items:center;justify-content:center;padding:40px"><div style="max-width:520px;width:100%">{block}<div class="mono" style="font-size:11px;color:#a3afbf;margin-top:10px">Graphics class: none · WebGL2 not available</div></div></div>'
    lab=lambda t: f'<div class="lbl" style="padding:8px 14px;background:#151b23;border-bottom:1px solid #2b3543">{t}</div>'
    body=topbar("Terrain")+f'<div style="flex:1;display:flex;min-height:0;gap:1px;background:#2b3543"><div style="flex:1;display:flex;flex-direction:column;background:#0d1117">{lab("Software graphics: dismissible warning")}{left}</div><div style="flex:1;display:flex;flex-direction:column">{lab("No graphics: blocking message")}{right}</div></div>'+statusbar()
    return page("Graphics fallbacks",body)
