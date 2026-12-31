"""Shared modelling helpers. mm, Z up; converted to glTF's Y up on output."""
import math,numpy as np
from shapely.geometry import box
import mapbox_earcut as ec
from glb import GLB,normals
class Kit:
    def __init__(s,name,note,mats):
        s.m=GLB(name,dict(note=note));s.at=(0,0,0)
        for k,v in mats.items():s.m.mat(k,*v)
    def put(s,g,mt,v,f,n=None,uv=None):
        v=np.asarray(v,float)+s.at;f=np.asarray(f);n=normals(v,f) if n is None else np.asarray(n)
        s.m.add(g,mt,np.c_[v[:,0],v[:,2],-v[:,1]],f,np.c_[n[:,0],n[:,2],-n[:,1]],uv)
    def lathe(s,g,mt,prof,seg=96,crease=35,uv=False):
        """Revolve (r,z), listed so the outside is on the right of travel; hard corners get split normals."""
        p=[prof[0]]
        for q in prof[1:]:
            if math.dist(q,p[-1])>1e-4:p.append(q)
        p=np.array(p,float);t=np.diff(p,axis=0);t/=np.linalg.norm(t,axis=1)[:,None];sn=np.c_[t[:,1],-t[:,0]];R=[];pairs=[]
        for i in range(len(t)):
            pairs.append(len(R))
            for j,o in((i,i-1),(i+1,i+1)):
                n=sn[i].copy()
                if 0<=o<len(t) and np.dot(sn[i],sn[o])>math.cos(math.radians(crease)):n=n+sn[o];n/=np.linalg.norm(n)
                R.append((p[j],n))
        th=np.linspace(0,2*math.pi,seg+1);c,q_=np.cos(th),np.sin(th);V=[];N=[];U=[];z0,z1=p[:,1].min(),p[:,1].max()
        for q,n in R:
            V.append(np.c_[q[0]*c,q[0]*q_,np.full(seg+1,q[1])]);N.append(np.c_[n[0]*c,n[0]*q_,np.full(seg+1,n[1])]);U.append(np.c_[th/(2*math.pi),np.full(seg+1,1-(q[1]-z0)/(z1-z0+1e-9))])
        F=[]
        for i in pairs:
            a,b=i*(seg+1),(i+1)*(seg+1);r0,r1=R[i][0][0],R[i+1][0][0]
            for k in range(seg):
                if r0>1e-6:F.append((a+k,a+k+1,b+k+1))
                if r1>1e-6:F.append((a+k,b+k+1,b+k))
        s.put(g,mt,np.vstack(V),F,np.vstack(N),np.vstack(U) if uv else None)
    def flat(s,g,mt,geom,z,up=1,uv=None):
        V=[];F=[]
        for p in(geom.geoms if hasattr(geom,'geoms') else[geom]):
            rings=[np.array(r.coords)[:-1] for r in(p.exterior,*p.interiors)];v=np.vstack(rings);t=ec.triangulate_float64(v,np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1,3).astype(int)
            a=v[t];cr=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0]);t[cr*up<0]=t[cr*up<0][:,::-1];F+=[tuple(x+len(V) for x in q) for q in t];V+=[(x,y,z) for x,y in v]
        s.put(g,mt,V,F,np.tile([0,0,float(up)],(len(V),1)),uv(np.array(V)) if uv else None)
    def wall(s,g,mt,A,B,za,zb,out=True):   # wall between two outlines with equal vertex counts
        for ra,rb,o in[(A.exterior,B.exterior,out)]+[(x,y,not out) for x,y in zip(A.interiors,B.interiors)]:
            a,b=[np.array(r.coords)[:-1] for r in(ra,rb)];area=np.sum(a[:,0]*np.roll(a[:,1],-1)-np.roll(a[:,0],-1)*a[:,1])
            if (area>0)!=o:a,b=a[::-1],b[::-1]
            V=[];F=[]
            for i in range(len(a)):
                j=(i+1)%len(a);k=len(V);V+=[(*a[i],za),(*a[j],za),(*b[j],zb),(*b[i],zb)];F+=[(k,k+1,k+2),(k,k+2,k+3)]
            s.put(g,mt,V,F)
def arc(cx,cz,r,a0,a1,k=5):return[(cx+r*math.cos(math.radians(a)),cz+r*math.sin(math.radians(a))) for a in np.linspace(a0,a1,k)]
def rr(w,h,r,q=6):return box(-w/2+r,-h/2+r,w/2-r,h/2-r).buffer(r,quad_segs=q)
