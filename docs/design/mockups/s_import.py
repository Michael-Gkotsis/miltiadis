from scen import *
def field(a,b,w="100%"):
    return f'<label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#a3afbf;width:{w}">{a}<input value="{b}" style="font:inherit;font-size:12px;color:#e6eaf0;background:#0d1117;border:1px solid #68788d;border-radius:5px;padding:6px 8px;width:100%;box-sizing:border-box"></label>'
def build():
    svg=f'<rect x="250" y="70" width="840" height="610" fill="#f2b441" fill-opacity="0.08" stroke="#f2b441" stroke-width="3" stroke-dasharray="10 6"/>'+lbl(260,92,"TA NORTH · DEM 1 m footprint","#7a5200",13,w=700)
    mp=mapview(svg,extra_html='<div style="position:absolute;inset:0;background:#0d1117;opacity:.45"></div>')
    steps="".join(f'<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:{"#fff" if i<=1 else "#7d8a9c"}"><span style="width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;background:{"#4cc38a" if i==0 else ("#f2b441" if i==1 else "#2b3543")};color:{"#0d1117" if i<=1 else "#a3afbf"}">{"✓" if i==0 else i+1}</span>{t}</div>' for i,t in enumerate(["Choose files","Check and describe","Process tiles"]))
    fmts="".join(f'<span class="chip" style="border-color:#3a4658;color:#c9d2de">{f}</span>' for f in ["GeoTIFF / COG","PMTiles","MBTiles","GeoJSON","KML","GPX","GeoPackage","Shapefile"])
    dlg=f'''<div role="dialog" aria-label="Import terrain data" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:860px;max-width:calc(100% - 40px);background:#151b23;border:1px solid #68788d;border-radius:12px;box-shadow:0 20px 60px #0009;display:flex;flex-direction:column">
<div class="ph" style="padding:14px 18px"><span style="font-size:15px">Import terrain data</span><button class="ib" aria-label="Close">{ic("x")}</button></div>
<div style="display:flex;gap:28px;padding:14px 18px;border-bottom:1px solid #2b3543">{steps}</div>
<div style="display:flex;gap:18px;padding:16px 18px;flex-wrap:wrap">
<div style="flex:1 1 360px;display:flex;flex-direction:column;gap:12px;min-width:0">
<div style="border:1.5px dashed #3a4658;border-radius:8px;padding:14px;display:flex;gap:12px;align-items:center"><span style="color:#a3afbf">{ic("upload",22)}</span><div style="font-size:12px;color:#c9d2de">Drop files here or <a href="#">browse</a>. Files are read on this computer only.<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px">{fmts}</div></div></div>
<table class="t"><thead><tr><th scope="col" style="width:52%">File</th><th scope="col" style="width:22%">Type</th><th scope="col" style="width:26%">Status</th></tr></thead><tbody>
<tr><td class="mono">ta_north_dem_1m.tif</td><td>Elevation</td><td style="color:#4cc38a">✓ Read, 84 MB</td></tr>
<tr><td class="mono">ta_north_boundary.geojson</td><td>Overlay</td><td style="color:#4cc38a">✓ 1 polygon</td></tr>
<tr><td class="mono">ranges_fictional.kml</td><td>Overlay</td><td style="color:#f2b441">⚠ No CRS, WGS84 assumed</td></tr></tbody></table>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">{field("Name","TA NORTH · DEM 1 m")}{field("Source","[PUBLIC DATA SOURCE]")}{field("Licence","[LICENCE]")}{field("Acquired","[DATE]")}</div>
</div>
<div style="flex:1 1 300px;display:flex;flex-direction:column;gap:10px;min-width:0">
<div style="position:relative;height:150px;border-radius:8px;overflow:hidden;border:1px solid #2b3543"><img src="{BASE}" alt="Preview of imported elevation" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:grayscale(1) contrast(1.2)"><img src="{SLOPE}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.6"><span class="chip" style="position:absolute;left:8px;top:8px;background:#151b23;color:#fff;border-color:#68788d">Hillshade + slope preview</span></div>
<table class="t"><thead><tr><th scope="col" style="width:45%">Detected</th><th scope="col" style="width:55%"><br></th></tr></thead><tbody>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Projection</th><td class="mono">UTM 34N (EPSG:32634)</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Resolution</th><td class="mono">1.0 m</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Extent</th><td class="mono">1.80 × 1.14 km</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Elevation range</th><td class="mono">209 – 352 m</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">Vertical datum</th><td style="color:#f2b441">⚠ Not stated. Choose…</td></tr>
<tr><th scope="row" style="font-weight:400;color:#a3afbf">No-data cells</th><td class="mono">0.3%</td></tr></tbody></table>
<div style="font-size:11.5px;color:#c9d2de;background:#1b222c;border-radius:6px;padding:9px 10px;line-height:1.45">Where both exist, the 1 m model replaces the public 30 m model for line of sight, slope and mobility. Outside the footprint the 30 m model is used and marked.</div>
</div></div>
<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 18px;border-top:1px solid #2b3543"><span style="font-size:11px;color:#a3afbf">Tiles will be built into the scenario package (about 140 MB).</span><span style="display:flex;gap:8px"><button class="btn">Back</button><button class="btn pri">Build tiles</button></span></div></div>'''
    body=topbar("Terrain")+f'<div style="flex:1;display:flex;min-height:0;position:relative">{mp}{dlg}</div>'+statusbar()
    return page("Import terrain data",body)
