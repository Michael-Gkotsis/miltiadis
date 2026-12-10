from common import *
# key positions (map units, 1 unit = 1.5 m)
SBF=(470,250); OBJ=(850,262); ORP=(420,405); AA=(170,612)
ASSAULT=[(420,405),(520,440),(622,432),(690,462),(752,440),(800,382),(842,300)]
SUPPORT=[(170,612),(230,520),(300,440),(380,330),(470,262)]
MOVE1=[(170,612),(215,560),(280,470),(340,420),(410,405)]
def friendly_graphics(full=True):
    s=''
    s+=pl([(330,20),(300,740)],"PL TIN (LD)")
    s+=pl([(585,20),(640,740)],"PL COPPER")
    s+=pl([(770,20),(735,740)],"PL ZINC")
    s+=pl([(990,20),(1010,740)],"PL GOLD (LOA)")
    s+=area(blob(AA[0],AA[1],62,36),"AA LANTERN",lx=AA[0],ly=AA[1]+4)
    s+=area(blob(OBJ[0],OBJ[1]-10,95,70,1),"OBJ IRON",sz=14,lx=OBJ[0]+10,ly=OBJ[1]-62)
    s+=f'<circle cx="{ORP[0]}" cy="{ORP[1]}" r="13" fill="none" stroke="{FB}" stroke-width="2"/>'+lbl(ORP[0]-11,ORP[1]+4,"ORP",FB,9.5,w=700)
    # SBF graphic
    s+=f'<path d="M455,226 L470,240 L470,276 L455,290" fill="none" stroke="{FB}" stroke-width="2.2"/><path d="M470,246 L505,246 M470,270 L505,270" stroke="{FB}" stroke-width="1.8"/><path d="M499,241 L506,246 L499,251 M499,265 L506,270 L499,275" fill="none" stroke="{FB}" stroke-width="1.8"/>'+lbl(426,222,"SBF 1",FB,10.5,w=700)
    if full:
        s+=route(MOVE1,dash='stroke-dasharray="7 4"')
        s+=route([(410,405),(470,300)],dash='stroke-dasharray="7 4"')
        s+=route(ASSAULT)
        for (x,y),n in zip([(215,560),(280,470),(520,440),(690,462),(800,382)],["1","2","3","4","5"]): s+=cp(x,y,n)
        s+=trp(840,232,"TRP 01")+trp(780,330,"TRP 02")
        s+=f'<path d="M800,382 L842,300" stroke="{FB}" stroke-width="0"/>'
        s+=lbl(808,392,"ASLT PSN",FB,9.5,w=700)
        # danger area crossing
        s+=f'<rect x="600" y="418" width="44" height="28" fill="none" stroke="#e07a00" stroke-width="2" stroke-dasharray="4 3"/>'+lbl(598,412,"DANGER AREA",'#b35f00',9,w=700)
    return s
def enemy(ml=True,dim=False):
    s=''
    s+=sym(800,285,'h','team','wpn','MG',dim=dim)+sym(848,246,'h','sqd','inf','',dim=dim)+sym(760,335,'h','team','recon','OP',dim=dim)
    s+=sym(1045,190,'h','sec','inf','RES',dim=dim)
    s+=wire([(750,250),(758,300),(770,335)])
    s+=area(blob(745,410,60,36,2),"EA",col=EN,dash='stroke-dasharray="6 4"',lx=745,ly=414)
    return s
def friendly_units(sel=None,dim=False):
    s=''
    s+=sym(468,240,'f','sqd','inf','1',sel=(sel=='1'),dim=dim)+sym(478,276,'f','team','wpn','W1',sel=(sel=='w1'),dim=dim)+sym(452,212,'f','team','wpn','W2',dim=dim)
    s+=sym(432,316,'f','plt','hq','PL',sel=(sel=='hq'),dim=dim)
    s+=sym(405,438,'f','sqd','inf','2',sel=(sel=='2'),dim=dim)+sym(445,452,'f','sqd','inf','3',sel=(sel=='3'),dim=dim)
    return s
