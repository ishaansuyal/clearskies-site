"""RadonEye RD200 exterior as separable parts: BaseAssembly, OuterShell, TopCap, OLEDDisplay, LEDIndicator.
From published dimensions and the maker's photos. The seams, wall thickness and inside faces are assumptions."""
import sys,math,numpy as np
from functools import reduce
from shapely.geometry import Polygon,Point
from shapely.affinity import translate,scale
from matplotlib.textpath import TextPath
from matplotlib.font_manager import FontProperties
from shapes import Kit,arc,rr
K=Kit('RadonEye','Approximate, separable exterior for visualization; not manufacturer CAD',dict(shell=((.90,.885,.86),0,.44),face=((.92,.91,.89),0,.40),inner=((.74,.73,.70),0,.62),dark=((.016,.018,.019),0,.95),slotwall=((.20,.195,.185),0,.85),trim=((.07,.068,.068),.75,.34),ink=((.13,.13,.135),0,.6),bezel=((.20,.205,.215),.6,.42),glass=((.006,.008,.010),0,.12),ledring=((.36,.35,.34),.9,.36),lens=((.20,.19,.18),.3,.16),steel=((.55,.55,.54),1,.4)))
R=39.25;GR=38.85;IR=37.15;S0=5.5;S1=114.6;FZ=119.55
L=lambda g,m,p,seg=88:K.lathe(g,m,p,seg)
# base: 80 mm flange, floor, locating collar, four standoffs for the board
L('BaseAssembly','shell',[(0,0),(39.0,0)]+arc(39.1,.9,.9,-90,0)+arc(39.0,3.1,1,0,42)+[(39.36,4.5),(39.27,5.3)]+arc(39.1,5.3,.12,0,90,3)+[(36.8,5.42)])
L('BaseAssembly','inner',[(36.8,5.42),(36.8,8.6)]+arc(36.5,8.6,.3,0,90,3)+[(35.6,8.9),(35.6,5),(0,5)],80)
for a in(45,135,225,315):
    K.at=(27*math.cos(math.radians(a)),27*math.sin(math.radians(a)),0);L('BaseAssembly','inner',[(3.4,5),(2.9,5.8),(2.9,13.7)]+arc(2.7,13.8,.2,0,90,3)+[(0,14)],20)
K.at=(0,0,0)
# outer shell, open at both ends
q=.25
L('OuterShell','shell',[(IR,S0)]+arc(R-q,S0+q,q,-90,0,4)+[(R,40),(R,75.85)]+arc(R-q,75.85,q,0,90,4)+[(GR-.4,76.1)])
for a,b in((77.9,79.1),(80.9,83.1)):L('OuterShell','shell',[(GR-.4,a),(R-q,a)]+arc(R-q,a+q,q,-90,0,4)+arc(R-q,b-q,q,0,90,4)+[(GR-.4,b)])
L('OuterShell','shell',[(GR-.4,84.9),(R-q,84.9)]+arc(R-q,85.15,q,-90,0,4)+[(R,100),(R,S1-q)]+arc(R-q,S1-q,q,0,90,4)+[(IR,S1)])
L('OuterShell','inner',[(IR,S1),(IR,85.05)],96);L('OuterShell','inner',[(IR,75.95),(IR,S0)],96)
# vents: 3 rows x 12 rounded openings cut through the wall, inside and out
hh=.5;SL=13/GR
def slots(zc,off):
    a=SL/2;e=hh/GR;loc=sorted({*np.linspace(-a,-a+e,5),*np.linspace(-a+e,a-e,9),*np.linspace(a-e,a,5)});gap=np.linspace(a,math.pi/6-a,6)[1:-1]
    def half(t):
        d=a-abs(t);return 0 if d<=1e-9 else hh if d>=e else hh*math.sqrt(max(0,1-(1-d/e)**2))
    th=[];h=[]
    for i in range(12):
        c=off+i*math.pi/6;th+=[c+t for t in loc]+[c+t for t in gap];h+=[half(t) for t in loc]+[0]*len(gap)
    n=len(th);z0,z1={84:(82.0,85.05),80:(78.5,82.0),77:(75.95,78.5)}[zc]
    for r,mt,sg in((GR,'shell',1),(IR,'inner',-1)):
        V=[];N=[];F=[];lo,hi=(zc-1.05,zc+1.05) if sg>0 else(z0,z1)
        for k in range(n):
            for z in(lo,zc-h[k],zc+h[k],hi):V.append((r*math.cos(th[k]),r*math.sin(th[k]),z));N.append((sg*math.cos(th[k]),sg*math.sin(th[k]),0))
        for k in range(n):
            p=(k+1)%n
            for j in(0,2):
                a0,b0,a1,b1=k*4+j,p*4+j,k*4+j+1,p*4+j+1;f=[(a0,b0,b1),(a0,b1,a1)];F+=f if sg>0 else[x[::-1] for x in f]
        K.put('OuterShell',mt,V,F,N)
    V=[];F=[]
    for k in range(n):
        p=(k+1)%n
        if h[k]>0 or h[p]>0:
            for s in(-1,1):
                b=len(V)
                for t,u in((th[k],k),(th[p],p)):
                    for r in(GR,IR):V.append((r*math.cos(t),r*math.sin(t),zc+s*h[u]))
                f=[(b,b+1,b+3),(b,b+3,b+2)];F+=[x[::-1] for x in f] if s<0 else f
    K.put('OuterShell','slotwall',V,np.array(F)[:,::-1])
for z,o in((84,0),(80,math.pi/12),(77,0)):slots(z,o-math.pi/2)
L('ShellShade','dark',[(36.95,74),(36.95,87)],64)   # shades the vents while assembled; fades as the shell lifts
# top cap: shoulder, three stepped rings, lip, face, and a skirt that seats inside the shell
def step(r,z0,z1,q=.42):return[(r,z0),(r,z1-q)]+arc(r-q,z1-q,q,0,90,5)
L('TopCap','inner',[(0,112.4),(34.6,112.4),(34.6,106.4)]+arc(36.6,106.8,.35,-90,0,4)+[(36.95,S1)],96)
L('TopCap','shell',[(36.95,S1),(R-q,S1)]+arc(R-q,S1+q,q,-90,0,4)+[(R,115.6)]+arc(R-2,115.6,2,0,62,7)+[(38.05,117.55)])
L('TopCap','shell',[(38.75,117.35)]+step(38.25,117.5,118.35)+step(36.75,118.3,119.2)+[(35.55,119.15)]+step(35.4,119.15,120,.4)+arc(34.75,119.8,.2,90,180,4)+[(34.55,FZ-.25),(34.35,FZ-.25),(34.35,FZ)])
LED=(0,-19)
K.flat('TopCap','face',Point(0,0).buffer(34.36,quad_segs=28).difference(rr(28,16,.7)).difference(Point(LED).buffer(3,quad_segs=10)),FZ)
tp=TextPath((0,0),'RD200',size=4.6,prop=FontProperties(family='DejaVu Sans',weight='bold'))
T=reduce(lambda a,b:a.symmetric_difference(b),[Polygon(p) for p in tp.to_polygons() if len(p)>3]);T=scale(T,.88,1,origin=(0,0));x0,y0,x1,y1=T.bounds;T=translate(T,-(x0+x1)/2,29.3-(y0+y1)/2).simplify(.02)
K.flat('TopCap','trim',Point(0,0).buffer(30,quad_segs=32).difference(Point(0,0).buffer(28.9,quad_segs=32)).difference(Polygon([(0,0),(-7.4,34),(7.4,34)])),FZ+.03);K.flat('TopCap','ink',T,FZ+.03)
o,i=rr(26.6,14.6,.45),rr(25.8,13.8,.3)
K.flat('OLEDDisplay','bezel',rr(28,16,.7).difference(o),FZ+.06);K.wall('OLEDDisplay','bezel',i,o,FZ-.55,FZ+.06,False);K.flat('OLEDDisplay','glass',i,FZ-.55)
K.at=(*LED,0)
L('LEDIndicator','ledring',[(3.0,FZ-.05),(3.0,FZ+.1)]+arc(2.85,FZ+.1,.15,0,90,3)+[(2.35,FZ+.22),(1.75,FZ-.75),(0,FZ-.75)],32);L('LEDIndicator','lens',arc(0,FZ-1.05,1.35,18,90,7),32)
K.m.save(sys.argv[1])
