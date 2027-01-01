"""Radon science scene geometry: Kenney "City Kit (Suburban)" building-type-h (CC0), recoloured and stripped of solar panels,
on a custom basement, foundation and soil block. Metres, Y up, viewer towards +Z, ridge along Z.
Usage: house.py building-type-h.glb colormap-free out.glb"""
import sys,math,json,random,numpy as np,trimesh
from shapely.geometry import Polygon,box,Point,LineString
from shapely.ops import unary_union
from shapes import Kit,rr
from glb import normals
S=9.0
D=dict(wx=3.6,hz=5.4,wt=.25,floor0=.05,floor1=.35,ceil0=3.32,ceil1=3.46,slab1=-2.45,slab0=-2.65,sx=6.0,sz=6.2,soil=-4.35,cut=1.2,lin=.2,
  crack=-1.25,crackw=.10,joint=.11,pipe=1.55,pipeR=.10,holeR=.23,stairX0=2.6,stairX1=-.6,stairZ0=-5.0,stairZ1=-4.1,openX0=-.9,openX1=2.3)
g=type('o',(),D)
def srgb(h):
    c=np.array([int(h[i:i+2],16) for i in(0,2,4)])/255;return tuple(np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4).round(4))
K=Kit('RadonHouse','House: Kenney City Kit (Suburban) building-type-h, CC0, modified. Foundation, basement and soil: original, illustrative.',{k:(srgb(c),0,r) for k,c,r in(
 ('wall','E6E0D5',.85),('roof','52777B',.75),('trim','8A9C9B',.8),('door','3F5E63',.75),('window','91B4B7',.35),('inner','7C9496',.9),('innerfloor','B7AA97',.85),('woodcut','CDBFA9',.85),
 ('concrete','A6B0AE',.9),('concreteIn','76827F',.95),('slabTop','8B9693',.92),('concreteCut','BAC3C1',.9),('ground','74857A',.95),('soil1','786D5C',.97),('soil2','62584B',.97),('soil3','524A42',.97),('stone','60574A',.97),('void','2A2521',1),('pipe','C4CBC9',.6),('table','A89A86',.8))})
def put(grp,mt,v,f,n=None):
    v=np.asarray(v,float);n=normals(v,np.asarray(f)) if n is None else np.asarray(n,float)
    K.put(grp,mt,np.c_[v[:,0],-v[:,2],v[:,1]]*1000,f,np.c_[n[:,0],-n[:,2],n[:,1]])
def cube(grp,mt,x0,x1,y0,y1,z0,z1,skip=''):
    V=[];F=[]
    for nme,q in(('-x',((x0,y0,z0),(x0,y0,z1),(x0,y1,z1),(x0,y1,z0))),('+x',((x1,y0,z1),(x1,y0,z0),(x1,y1,z0),(x1,y1,z1))),('-y',((x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1))),('+y',((x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0))),('-z',((x1,y0,z0),(x0,y0,z0),(x0,y1,z0),(x1,y1,z0))),('+z',((x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)))):
        if nme in skip.split():continue
        k=len(V);V+=q;F+=[(k,k+1,k+2),(k,k+2,k+3)]
    put(grp,mt,V,F)
import mapbox_earcut as ec
def tri(geom):
    for p in(geom.geoms if hasattr(geom,'geoms') else[geom]):
        if p.is_empty:continue
        rings=[np.array(r.coords)[:-1] for r in(p.exterior,*p.interiors)];v=np.vstack(rings);t=ec.triangulate_float64(v,np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1,3).astype(int)
        a=v[t];cr=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0]);t[cr<0]=t[cr<0][:,::-1];yield v,t,rings
def face_xy(grp,mt,geom,z=0):      # section faces, looking at +z
    for v,t,_ in tri(geom):put(grp,mt,np.c_[v,np.full(len(v),z)],t,np.tile([0,0,1.],(len(v),1)))
def plate_xz(grp,mt,geom,y,up=1):  # geom in (x,z)
    for v,t,_ in tri(geom):put(grp,mt,np.c_[v[:,0],np.full(len(v),y),v[:,1]],t[:,::-1] if up>0 else t,np.tile([0,float(up),0],(len(v),1)))
def side_xz(grp,mt,geom,y0,y1,geom1=None):
    for p in(geom.geoms if hasattr(geom,'geoms') else[geom]):
        q=geom1 or p
        for r0,r1,sg in[(p.exterior,q.exterior,1)]+[(a,a,-1) for a in p.interiors]:
            a,b=np.array(r0.coords)[:-1],np.array(r1.coords)[:-1];ar=np.sum(a[:,0]*np.roll(a[:,1],-1)-np.roll(a[:,0],-1)*a[:,1])
            if ar*sg<0:a,b=a[::-1],b[::-1]
            V=[];F=[]
            for i in range(len(a)):
                j=(i+1)%len(a);k=len(V);V+=[(a[i,0],y0,a[i,1]),(b[i,0],y1,b[i,1]),(b[j,0],y1,b[j,1]),(a[j,0],y0,a[j,1])];F+=[(k,k+1,k+2),(k,k+2,k+3)]
            put(grp,mt,V,F)
# ───── Kenney house
s=trimesh.load(sys.argv[1],process=False);m=list(s.geometry.values())[0];uv=m.visual.uv[m.faces].mean(1);cell=np.c_[(uv[:,0]*16).astype(int),(uv[:,1]*4).astype(int)]
o=np.asarray(m.vertices);V=np.c_[o[:,2],o[:,1],-o[:,0]]*S;N0=np.asarray(m.vertex_normals);N=np.c_[N0[:,2],N0[:,1],-N0[:,0]];cy=V[m.faces][:,:,1].mean(1)
is_=lambda a,b:(cell==[a,b]).all(1);panel=(is_(1,1)|is_(3,1))&(cy>3.5);print('solar panel faces removed',panel.sum())
for grp,mt,mask in(('Roof','roof',is_(1,2)),('ExteriorWalls','wall',is_(7,1)),('WindowsAndDoors','trim',is_(1,1)&~panel),('WindowsAndDoors','door',is_(3,1)&~panel),('WindowsAndDoors','window',is_(11,2))):
    f=m.faces[mask];u,i=np.unique(f,return_inverse=True);put(grp,mt,V[u],i.reshape(-1,3),N[u])
# outline read off the model's own cross-section; the underside between the walls is open in the original, so close it parallel to the slope
roofcap=Polygon([(3.6,3.6),(3.96,3.33),(4.122,3.546),(0,6.637),(-4.122,3.546),(-3.96,3.33),(-3.6,3.6),(0,6.3)])
# ───── interior
w,h=g.wx,g.hz;iw=w-.03
for sg in(-1,1):
    a,b=sorted((sg*(iw-g.lin),sg*iw));cube('InteriorFloor','inner',a,b,g.floor1,g.ceil0,-h+.03,h-.03)
cube('InteriorFloor','inner',-iw+g.lin,iw-g.lin,g.floor1,g.ceil0,-h+.03,-h+.03+g.lin);cube('CutawayWall','inner',-iw+g.lin,iw-g.lin,g.floor1,g.ceil0,h-.23,h-.03)
cube('InteriorFloor','inner',-iw,iw,g.ceil0,g.ceil1,-h+.03,h-.03)
fl=box(-iw,-h+.03,iw,h-.03).difference(box(g.openX0,g.stairZ0,g.openX1,g.stairZ1))
plate_xz('InteriorFloor','innerfloor',fl,g.floor1);plate_xz('InteriorFloor','inner',fl,g.floor0,-1);side_xz('InteriorFloor','woodcut',fl,g.floor0,g.floor1)
for sg in(-1,1):   # attic side of the roof
    v=[(sg*3.55,3.6,-h+.05),(0,6.24,-h+.05),(0,6.24,h-.05),(sg*3.55,3.6,h-.05)];put('Roof','woodcut',v,[(0,1,2),(0,2,3)] if sg>0 else [(0,2,1),(0,3,2)])
xi=-iw+g.lin   # one window seen from inside, matching the outside one
cube('WindowsAndDoors','trim',xi,xi+.05,1.05,2.75,-4.65,-3.45);cube('WindowsAndDoors','window',xi+.05,xi+.06,1.2,2.6,-4.5,-3.6)
# ───── foundation
bx=w-g.wt
outer=box(-w,-h,w,h);inn=box(-bx,-h+g.wt,bx,h-g.wt);ring=outer.difference(inn)
side_xz('BasementWalls','concrete',outer,g.slab0,g.floor0)
for q,m_ in(((-bx,-h+g.wt,bx,-h+g.wt),0),((-bx,h-g.wt,-bx,-h+g.wt),0),((bx,-h+g.wt,bx,h-g.wt),0),((bx,h-g.wt,-bx,h-g.wt),0)):
    x0,z0,x1,z1=q;put('BasementWalls','concreteIn',[(x0,g.slab1,z0),(x1,g.slab1,z1),(x1,g.floor0,z1),(x0,g.floor0,z0)],[(0,1,2),(0,2,3)]);plate_xz('BasementWalls','concrete',ring,g.floor0)
rnd=random.Random(4);zs=np.linspace(-3.4,h-g.wt+.1,26);c=[(g.crack+(0 if abs(z-g.cut)<.22 else rnd.uniform(-.13,.13)),z) for z in zs]
wd=[max(.012,g.crackw/2*min(1,(z+3.4)/2.2)) for z in zs]
crack=Polygon([(x-q,z) for (x,z),q in zip(c,wd)]+[(x+q,z) for (x,z),q in list(zip(c,wd))[::-1]]).buffer(0)
joint=box(bx-g.joint,-h+g.wt+.6,bx+.02,h);hole=Point(g.pipe,g.cut).buffer(g.holeR,quad_segs=10)
slab=inn.difference(unary_union([crack,joint,hole]));plate_xz('ConcreteSlab','slabTop',slab,g.slab1);side_xz('ConcreteSlab','concreteIn',slab,g.slab0,g.slab1)
plate_xz('ConcreteSlab','void',inn,g.slab0+.01)
pc=Point(g.pipe,g.cut).buffer(g.pipeR,quad_segs=8);side_xz('EntryPathways','pipe',pc,-3.25,g.floor0)
# stairs: a plain, legible way up to the living area
n=12;run=(g.stairX0-g.stairX1)/n;rise=(g.floor1-g.slab1)/n
for i in range(n):cube('InteriorFloor','woodcut',g.stairX0-(i+1)*run,g.stairX0-i*run+.02,g.slab1 if i<1 else g.slab1+(i-.55)*rise,g.slab1+(i+1)*rise,g.stairZ0,g.stairZ1)
# small table for the detector
tx,tz,th=-2.45,.25,.72
cube('DetectorTable','table',tx-.42,tx+.42,g.slab1+th-.06,g.slab1+th,tz-.32,tz+.32)
for a in(-.36,.36):
    for b in(-.26,.26):cube('DetectorTable','table',tx+a-.03,tx+a+.03,g.slab1,g.slab1+th-.06,tz+b-.03,tz+b+.03)
# ───── soil block: rounded corners, soft top bevel, three strata
sx,sz=g.sx,g.sz
def plan(d=0):return rr(2*(sx-d),2*(sz-d),.45-d,7)
wave=lambda x,k:(.10*math.sin(x*.9+k)+.05*math.sin(x*2.1+k*2))
L1,L2=-1.35,-3.15
def boundary(base,k):return [(x,base+wave(x,k)) for x in np.linspace(-sx,sx,49)]
e1,e2=(L1+wave(sx,1)),(L2+wave(sx,2.4));f1,f2=(L1+wave(-sx,1)),(L2+wave(-sx,2.4))
def strata(mt,top,bot):
    p=np.array(plan().exterior.coords)[:-1]
    if np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1])<0:p=p[::-1]
    q=[]
    for i in range(len(p)):   # subdivide long edges so the strata line undulates on the front too
        a,b=p[i],p[(i+1)%len(p)];m_=24 if np.hypot(*(b-a))>3 else 1;q+=[a+(b-a)*t/m_ for t in range(m_)]
    q=np.array(q);n=len(q);nr=np.array([(q[(i+1)%n]-q[i-1]) for i in range(n)]);nr/=np.linalg.norm(nr,axis=1)[:,None];nm=np.c_[nr[:,1],np.zeros(n),-nr[:,0]]
    v=[(x,top(x),z) for x,z in q]+[(x,bot(x),z) for x,z in q];put('SoilBlock',mt,v,[t for i in range(n) for t in((n+i,i,(i+1)%n),(n+i,(i+1)%n,n+(i+1)%n))],np.vstack([nm,nm]))
bv=.14
t1=lambda x:L1+wave(x,1);t2=lambda x:L2+wave(x,2.4)
strata('soil1',lambda x:-bv,t1);strata('soil2',t1,t2);strata('soil3',t2,lambda x:g.soil)
side_xz('SoilBlock','ground',plan(),-bv,0,plan(bv));plate_xz('SoilBlock','ground',plan(bv).difference(outer),0);plate_xz('SoilBlock','soil3',plan(),g.soil,-1)
cube('SoilBlock','concrete',w+.18,w+1.35,-.01,.09,-.75,.75)     # doorstep
cube('SoilBlock','concrete',w+1.35,sx-.14,-.01,.025,-.5,.5)
# ───── section faces: these ride on the cutting plane. Everything here is constant along Z.
full=Polygon([(-sx,-bv),(-sx+bv,0),(sx-bv,0),(sx,-bv),(sx,g.soil),(-sx,g.soil)])
up=lambda base,k:Polygon(boundary(base,k)+[(sx,9),(-sx,9)])
b1,b2=up(L1,1),up(L2,2.4)
def soil(grp,shape):
    face_xy(grp,'soil1',shape.intersection(b1));face_xy(grp,'soil2',shape.intersection(b2).difference(b1));face_xy(grp,'soil3',shape.difference(b2))
    r=random.Random(11);k=0
    while k<34:
        x,y=r.uniform(-sx+.4,sx-.4),r.uniform(g.soil+.25,-1.7);a=r.uniform(.05,.13);st=Polygon([(x+a*(1.4 if c_%2 else 1.25)*math.cos(q),y+a*.7*math.sin(q)) for c_,q in enumerate(np.linspace(0,2*math.pi,9)[:-1])])
        if shape.buffer(-.12).contains(st):face_xy(grp,'stone',st,.004);k+=1
soil('SectionFront',full);face_xy('SectionFront','ground',Polygon([(-sx,-bv),(-sx+bv,0),(sx-bv,0),(sx,-bv),(sx-.05,-bv-.03),(-sx+.05,-bv-.03)]),.003)
hollow=full.difference(box(-w,g.slab0,w,5));soil('Section',hollow)
face_xy('Section','ground',Polygon([(-sx,-bv),(-sx+bv,0),(-w,0),(-w,-.07),(-sx+.05,-bv-.03)]),.003);face_xy('Section','ground',Polygon([(sx,-bv),(sx-bv,0),(w,0),(w,-.07),(sx-.05,-bv-.03)]),.003)
for sg in(-1,1):a,b=sorted((sg*bx,sg*w));face_xy('Section','concreteCut',box(a,g.slab0,b,g.floor0),.002)
gaps=[(g.crack-g.crackw/2,g.crack+g.crackw/2),(bx-g.joint,bx),(g.pipe-g.holeR,g.pipe+g.holeR)]
face_xy('Section','concreteCut',box(-bx,g.slab0,bx,g.slab1).difference(unary_union([box(a,-9,b,9) for a,b in gaps])),.002)
face_xy('Section','void',unary_union([box(a,g.slab0-.02,b,g.slab1-.012) for a,b in gaps]),-.02)
face_xy('Section','woodcut',box(-iw,g.floor0,iw,g.floor1),.002);face_xy('Section','wall',unary_union([box(-iw,g.floor1,-iw+g.lin,g.ceil0),box(iw-g.lin,g.floor1,iw,g.ceil0),box(-iw,g.ceil0,iw,g.ceil1)]),.002)
face_xy('Section','trim',roofcap,.002)
K.m.j['asset']['extras']['dimensions']=D;K.m.save(sys.argv[2])
