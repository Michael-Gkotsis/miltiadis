import json,os,sys
P=os.environ.get("OUT_DIR",os.path.join(os.path.dirname(os.path.abspath(__file__)),"build","project"))
pages=[("map","1 · Map and terrain",["Main","Weather","Analysis","Import"]),
("forces","2 · Forces",["Orbat","Capabilities"]),
("plan","3 · Planning and enemy",["Planning","Coas","Enemy"]),
("tlp","4 · Troop leading",["Tlp","TaskOrg","FireControl","Products","Rehearsal"]),
("sim","5 · Simulation",["Simulation","Umpire","Batch"]),
("aar","6 · Review and analysis",["Replay","Analytics","Compare","Library"]),
("dev","7 · Diagnostics (M0)",["Diagnostics","NoGraphics"])]
titles={"Main":"Map workspace","Weather":"Conditions: weather periods (M3)","Analysis":"Terrain analysis and routes","Import":"Import terrain data","Orbat":"Order of battle editor","Capabilities":"Capability data tables","Planning":"Plan: graphics, phases, sync matrix","Coas":"Courses of action side by side","Enemy":"Enemy courses of action","Tlp":"Troop leading procedures and mission analysis","TaskOrg":"Task organisation and movement","FireControl":"Fire control: offence and defence","Products":"Generated products","Rehearsal":"Rehearsal: digital sand table","Simulation":"Simulation: real time","Umpire":"Simulation: manual umpire, turn based","Batch":"Monte Carlo batch","Replay":"Replay and after-action review","Analytics":"Run statistics","Compare":"Compare courses of action","Library":"Tactics library and battle drills","Diagnostics":"Diagnostics dialog and performance overlay","NoGraphics":"Graphics fallbacks"}
boards={};order=[];notes={}
for r,(pid,pname,files) in enumerate(pages):
    for i,f in enumerate(files):
        fn=f+".dc.html"
        if not os.path.exists(f"{P}/{fn}"): continue
        boards[fn]={"x":i*1520,"y":0,"w":1440,"h":900,"title":titles[f],"page":pid,"expand":"fill","is_interactive":True}
        order.append(fn)
    notes[f"t_{pid}"]={"x":0,"y":-260,"text":pname[4:],"kind":"title1","maxW":len(files)*1520-80,"page":pid}
notes["ds_link"]={"x":3*1520,"y":0,"w":380,"text":"Built from the Miltiadis design system: https://claude.ai/artifact/5MR1r6mEp5kzRrKxxSM8FX\n\nColours, type and sizes come from its tokens. Every control is at least 44 px. Change a value in the design system first, then regenerate these screens (docs/design/mockups).","page":"map","fill":"teal","size":"m"}
idx={"v":3,"createdOnFiles":{"v":1,"at":"2026-12-09T16:55:00Z"},"title":"Miltiadis: UI mockups","launch":{"view":"canvas","page":"map"},
"pages":[{"id":p,"name":n} for p,n,_ in pages],"boards":boards,"order":order,"notes":notes,"designSystems":[{"title":"Miltiadis design system","namespace":"miltiadis","artifact":"https://claude.ai/artifact/5MR1r6mEp5kzRrKxxSM8FX","version":None,"copiedAt":"2026-12-10T10:49:00Z"}]}
json.dump(idx,open(f"{P}/canvas.json","w"),indent=1)
print(len(boards))
