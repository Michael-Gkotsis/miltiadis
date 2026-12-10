import numpy as np, json, os
GEN=os.environ.get("GEN_DIR",os.path.join(os.path.dirname(os.path.abspath(__file__)),"build","gen")); ASSETS=os.environ.get("ASSET_DIR",os.path.join(os.path.dirname(os.path.abspath(__file__)),"build","assets")); os.makedirs(GEN,exist_ok=True); os.makedirs(ASSETS,exist_ok=True)
from PIL import Image
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
W,H=1200,760; S=2  # render scale
rng=np.random.default_rng(7)
y,x=np.mgrid[0:H,0:W].astype(float)
def g(cx,cy,sx,sy,a,rot=0):
    c,s=np.cos(rot),np.sin(rot); dx=x-cx; dy=y-cy
    u=c*dx+s*dy; v=-s*dx+c*dy
    return a*np.exp(-(u**2/(2*sx**2)+v**2/(2*sy**2)))
h=240+0*x
h+=g(880,250,150,120,95)          # OBJ IRON
h+=g(1020,170,90,80,40)           # east knoll
h+=g(260,320,90,260,62,rot=-0.5)  # west ridge
h+=g(450,260,70,60,30)            # SBF spur
h+=g(980,560,160,90,28)
h+=g(180,650,200,90,-12)
# noise
for k in range(14):
    fx,fy=rng.uniform(0.004,0.02,2); ph=rng.uniform(0,6.3,2); a=rng.uniform(1.5,5)
    h+=a*np.sin(fx*x+ph[0])*np.cos(fy*y+ph[1])
# stream polyline
stream=np.array([[560,0],[585,110],[575,220],[610,330],[640,420],[630,520],[650,600],[690,690],[700,760]],float)
def dist_poly(P):
    d=np.full(x.shape,1e9)
    for a,b in zip(P[:-1],P[1:]):
        ab=b-a; t=((x-a[0])*ab[0]+(y-a[1])*ab[1])/(ab@ab); t=np.clip(t,0,1)
        px=a[0]+t*ab[0]; py=a[1]+t*ab[1]; d=np.minimum(d,np.hypot(x-px,y-py))
    return d
ds=dist_poly(stream)
h-=32*np.exp(-(ds/70)**2)
hmin=h.min(); 
np.save(GEN+"/h.npy",h)
# hillshade
gy,gx=np.gradient(h)
gx/=1.5; gy/=1.5   # 1 unit = 1.5 m
slope=np.arctan(np.hypot(gx,gy)); aspect=np.arctan2(-gx,gy)
az=np.radians(315); alt=np.radians(45)
hs=np.sin(alt)*np.cos(slope)+np.cos(alt)*np.sin(slope)*np.cos(az-aspect)
hs=np.clip(hs,0,1)
t=(h-h.min())/(h.max()-h.min())
low=np.array([0.91,0.90,0.84]); high=np.array([0.86,0.82,0.70])
col=low[None,None,:]*(1-t[...,None])+high[None,None,:]*t[...,None]
# woods mask
n=np.zeros_like(x)
for k in range(20):
    fx,fy=rng.uniform(0.01,0.05,2); ph=rng.uniform(0,6.3,2)
    n+=np.sin(fx*x+ph[0])*np.sin(fy*y+ph[1])/ (k+1)**0.3
woods=(g(350,540,110,70,1)+g(760,430,90,60,1,rot=0.6)+g(700,140,80,60,1)+g(1060,460,90,80,1)+g(120,160,90,80,1)+g(430,120,60,45,1))
woodsm=(woods+0.12*n)>0.55
woodcol=np.array([0.70,0.80,0.60])
col=np.where(woodsm[...,None],col*0.25+woodcol*0.75,col)
# fields near village
fields=(g(470,680,120,50,1)+g(850,690,140,45,1))>0.5
col=np.where((fields&~woodsm)[...,None],col*0.6+np.array([0.93,0.91,0.78])*0.4,col)
shade=0.62+0.45*hs
img=np.clip(col*shade[...,None],0,1)
# water: stream + pond
water=(ds<4.5)|(((x-1010)/45)**2+((y-660)/24)**2<1)
img[water]=[0.58,0.75,0.86]
np.save(GEN+"/woods.npy",woodsm)
fig=plt.figure(figsize=(W*S/100,H*S/100),dpi=100)
ax=fig.add_axes([0,0,1,1]); ax.set_axis_off()
ax.imshow(img,extent=(0,W,H,0),interpolation="bilinear")
levels=np.arange(200,360,5)
cs=ax.contour(x,y,h,levels=levels,colors=["#9c7a4e"],linewidths=0.45,alpha=0.55)
csi=ax.contour(x,y,h,levels=np.arange(200,360,25),colors=["#8a6238"],linewidths=1.0,alpha=0.8)
lab=ax.clabel(csi,fontsize=7,fmt="%d",inline=True,colors="#7a5530")
# roads
road=np.array([[0,640],[160,636],[330,612],[480,618],[600,615],[700,600],[860,585],[1000,600],[1200,560]])
track=np.array([[700,600],[720,520],[780,470],[850,420],[900,330],[930,250],[960,150],[990,0]])
track2=np.array([[160,636],[200,560],[260,470],[330,420],[420,390]])
for P,w,c in [(road,5.5,"#a58a5a"),(road,3.6,"#fbf6e8"),(track,2.2,"#8b7552"),(track2,2.0,"#8b7552")]:
    kw={} if P is road else {"dashes":(4,2)}
    ax.plot(P[:,0],P[:,1],color=c,lw=w,solid_capstyle="round",solid_joinstyle="round",**kw)
# bridge
ax.plot([636,664],[612,606],color="#333",lw=1.4)
# buildings village VALTOS (fictional)
r2=np.random.default_rng(3)
for i in range(46):
    bx=r2.uniform(540,720); by=r2.uniform(560,665)
    if abs(by-(615-(bx-600)*0.12))<9: by+=14
    if ds[int(np.clip(by,0,H-1)),int(np.clip(bx,0,W-1))]<9: continue
    w_,h_=r2.uniform(7,13),r2.uniform(6,10)
    ax.add_patch(plt.Rectangle((bx,by),w_,h_,angle=r2.uniform(-12,12),color="#7d746a",lw=0))
for (bx,by) in [(1050,175),(1062,186),(240,660),(252,651)]:
    ax.add_patch(plt.Rectangle((bx,by),9,8,color="#7d746a",lw=0))
ax.text(630,690,"VALTOS",fontsize=9,color="#3b3a36",fontweight="bold",ha="center",family="DejaVu Sans")
ax.text(905,205,"IRON HILL 335",fontsize=7.5,color="#4a3a22",ha="left",style="italic")
ax.text(600,90,"Kria stream",fontsize=7,color="#3a6a90",rotation=-75,style="italic")
ax.set_xlim(0,W); ax.set_ylim(H,0)
fig.savefig(ASSETS+"/base.png",dpi=100)
plt.close(fig)
im=Image.open(ASSETS+"/base.png").convert("RGB"); im.save(ASSETS+"/base.jpg",quality=86)
# viewshed from enemy OBJ position
def viewshed(ox,oy,oh=2.0,th=1.8,step=3):
    hs_=h[::step,::step]; Hh,Ww=hs_.shape
    ox_,oy_=ox/step,oy/step; z0=h[int(oy),int(ox)]+oh
    vis=np.zeros((Hh,Ww),bool)
    yy,xx=np.mgrid[0:Hh,0:Ww]
    dx=xx-ox_; dy=yy-oy_; L=np.hypot(dx,dy); N=int(L.max())+1
    maxang=np.full((Hh,Ww),-1e9)
    zt=hs_+th
    ang_t=(zt-z0)/np.maximum(L*step*1.5,1e-6)
    for i in range(1,N):
        f=i/np.maximum(L,1e-6); m=f<1
        sx=np.clip((ox_+dx*f).round().astype(int),0,Ww-1); sy=np.clip((oy_+dy*f).round().astype(int),0,Hh-1)
        a=(hs_[sy,sx]-z0)/np.maximum(i*step*1.5,1e-6)
        maxang=np.where(m,np.maximum(maxang,a),maxang)
    vis=ang_t>=maxang-1e-9
    vis[L>  800/1.5/step]=False  # 800 m max
    return np.kron(vis,np.ones((step,step),bool))[:H,:W]
v=viewshed(800,285)
np.save(GEN+"/vis.npy",v)
def overlay(mask,rgba,hatch=None,path=""):
    o=np.zeros((H,W,4),np.uint8)
    o[mask]=rgba
    if hatch is not None:
        hm=mask&(((x+y)%10)<2.2); o[hm]=hatch
    Image.fromarray(o).resize((W*2,H*2),Image.NEAREST if False else Image.BILINEAR).save(path)
overlay(v,(230,70,60,70),None,ASSETS+"/viewshed.png")
rng_m=np.hypot(x-800,y-285)<533
overlay((~v)&rng_m,(20,30,70,22),(30,50,120,70),ASSETS+"/deadground.png")
# slope layer
sd=np.degrees(slope)
o=np.zeros((H,W,4),np.uint8)
for lo,hi,c in [(6,13,(240,200,60,90)),(13,24,(235,130,40,120)),(24,90,(200,40,40,150))]:
    o[(sd>=lo)&(sd<hi)]=c
Image.fromarray(o).resize((W*2,H*2),Image.BILINEAR).save(ASSETS+"/slope.png")
# mobility tracked: go / slow-go / no-go
o=np.zeros((H,W,4),np.uint8)
nogo=(sd>24)|water|(ds<9); slow=(~nogo)&((sd>13)|woodsm)
o[slow]=(240,170,40,95); o[nogo]=(190,30,40,140)
hm=nogo&(((x-y)%9)<2); o[hm]=(150,20,30,210)
Image.fromarray(o).resize((W*2,H*2),Image.BILINEAR).save(ASSETS+"/mobility.png")
# exposure heatmap (count of seen-by from 3 enemy positions)
v2=viewshed(845,245); v3=viewshed(760,335,oh=1.0)
cnt=v.astype(int)+v2+v3
o=np.zeros((H,W,4),np.uint8)
cols={1:(255,190,80,70),2:(245,120,40,110),3:(200,30,40,150)}
for k,c in cols.items(): o[cnt==k]=c
Image.fromarray(o).resize((W*2,H*2),Image.BILINEAR).save(ASSETS+"/exposure.png")
np.save(GEN+"/cnt.npy",cnt)
print("ok", h.min(),h.max(), v.mean())
