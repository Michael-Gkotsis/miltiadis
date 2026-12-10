import re, json, sys, pathlib
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
def section(text, n):
    m = re.search(rf'^## {n}\..*?$(.*?)(?=^## {n+1}\.|\Z)', text, re.M|re.S)
    return m.group(1) if m else ''
summary=[]
for f in sorted(src.glob('M[0-9][0-9]-*.md')):
    t = f.read_text(encoding='utf-8'); mid = f.name[:3]
    title = re.search(r'^# (.*)$', t, re.M).group(1)
    tasks=[]; stops=[]
    for line in section(t,12).splitlines():
        if not line.startswith('|'): continue
        cells=[c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells)<2 or set(cells[0])<=set('-: ') or cells[0] in ('#','Task'): continue
        idc=cells[0].replace('**','').strip(); body=cells[1].replace('**','').strip()
        needs=cells[2].replace('**','').strip() if len(cells)>2 else ''
        low=idc.lower()
        if low.startswith('stop') or low.startswith('review stop') or re.fullmatch(r'rs\d+',low):
            idc=re.sub(r'(?i)review stop','Stop',idc)
            stops.append({"id":f"{mid}-{idc.replace(' ','').replace('(optional)','')}","text":body,"after":needs,"status":"todo","approvedBy":None})
            tasks.append({"id":f"{mid}-{idc.replace(' ','').replace('(optional)','')}","title":"REVIEW STOP: "+body,"needs":needs,"status":"todo","kind":"owner-review","evidence":[]})
            continue
        tid = idc if idc.startswith('T') else f"T{int(idc):02d}" if idc.isdigit() else idc
        tasks.append({"id":f"{mid}-{tid}","title":body,"needs":needs,"status":"todo","kind":"task","evidence":[]})
    exits=[]
    sec14=re.split(r'\*\*Demo script', section(t,14))[0]
    for i,m in enumerate(re.finditer(r'^(?:- \[ \]|\d+\.) (.*)$', sec14, re.M),1):
        exits.append({"id":f"{mid}-X{i:02d}","text":m.group(1).strip(),"passes":False,"evidence":[]})
    doc={"milestone":mid,"title":title,"plan":f"docs/plans/{f.name}","branch":f"milestone/m{int(mid[1:])}",
         "status":"not-started","rules":"Agents may change only status, passes, evidence, approvedBy and notes. Never delete, reword or reorder items; add new items only with an owner decision.",
         "tasks":tasks,"exit":exits,"notes":[]}
    (out/f"{mid}.tasks.json").write_text(json.dumps(doc,ensure_ascii=False,indent=2)+"\n",encoding='utf-8')
    summary.append((mid,len(tasks),len(stops),len(exits)))
for s in summary: print(*s)
