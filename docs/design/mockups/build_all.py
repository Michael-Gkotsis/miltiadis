import sys,os,importlib
GEN=os.environ.get("GEN_DIR",os.path.join(os.path.dirname(os.path.abspath(__file__)),"build","gen")); OUT=os.environ.get("OUT_DIR",os.path.join(os.path.dirname(os.path.abspath(__file__)),"build","project"))
sys.path.insert(0,GEN); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
M={'Main':'s_main','Weather':'s_weather','Analysis':'s_analysis','Import':'s_import','Orbat':'s_orbat','Capabilities':'s_caps','Planning':'s_plan','Coas':'s_coas','Enemy':'s_enemy','Tlp':'s_tlp','TaskOrg':'s_taskorg','FireControl':'s_fire','Products':'s_products','Rehearsal':'s_rehearsal','Simulation':'s_sim','Umpire':'s_umpire','Batch':'s_batch','Replay':'s_replay','Analytics':'s_analytics','Compare':'s_compare','Library':'s_library','Diagnostics':'s_diag','NoGraphics':'s_nogfx'}
only=sys.argv[1:] or list(M)
from common import token_audit
os.makedirs(OUT,exist_ok=True)
for f in only:
    m=importlib.import_module(M[f]); html=m.build()
    open(f'{OUT}/{f}.dc.html','w').write(html)
    off=token_audit(html)
    print('built',f,('· colours outside the tokens: '+' '.join(off)) if off else '· all colours are tokens')
