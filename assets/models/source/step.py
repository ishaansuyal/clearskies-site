# STEP -> tessellated parts with names and colours (OpenCascade XDE)
import sys,pickle,numpy as np
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool,XCAFDoc_ColorType as CT,XCAFDoc_ShapeTool as ST
from OCP.TDF import TDF_LabelSequence,TDF_Label
from OCP.TDataStd import TDataStd_Name
from OCP.Quantity import Quantity_Color
from OCP.TopLoc import TopLoc_Location
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE,TopAbs_SOLID,TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
LIN,ANG=float(sys.argv[2]),float(sys.argv[3])
d=TDocStd_Document(TCollection_ExtendedString('x'));r=STEPCAFControl_Reader();r.SetColorMode(True);r.SetNameMode(True)
r.ReadFile(sys.argv[1]);r.Transfer(d)
st=XCAFDoc_DocumentTool.ShapeTool_s(d.Main());ct=XCAFDoc_DocumentTool.ColorTool_s(d.Main())
def name(l):
    n=TDataStd_Name(); return n.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(),n) else ''
def col(s):
    q=Quantity_Color()
    for t in(CT.XCAFDoc_ColorSurf,CT.XCAFDoc_ColorGen,CT.XCAFDoc_ColorCurv):
        if ct.GetColor(s,t,q): return tuple(round(v,3) for v in(q.Red(),q.Green(),q.Blue()))
out=[]
def lcol(l):
    q=Quantity_Color()
    for t in(CT.XCAFDoc_ColorSurf,CT.XCAFDoc_ColorGen):
        if ct.GetColor_s(l,t,q): return tuple(round(v,3) for v in(q.Red(),q.Green(),q.Blue()))
def leaf(l,loc,path):
    s=ST.GetShape_s(l);BRepMesh_IncrementalMesh(s,LIN,False,ANG,True);base=lcol(l)
    k=TopExp_Explorer(s,TopAbs_SOLID);sol=[]
    while k.More(): sol.append(k.Current());k.Next()
    for i,so in enumerate(sol or [s]):
        sc=col(so) or base;e=TopExp_Explorer(so,TopAbs_FACE);by={}
        while e.More():
            f=TopoDS.Face_s(e.Current()) if hasattr(TopoDS,'Face_s') else e.Current();e.Next();L=TopLoc_Location();T=BRep_Tool.Triangulation_s(f,L)
            if T is None: continue
            tr=loc.Multiplied(L).Transformation();P=[]
            for a in range(1,T.NbNodes()+1):
                p=T.Node(a).Transformed(tr);P.append((p.X(),p.Y(),p.Z()))
            F=[T.Triangle(a).Get() for a in range(1,T.NbTriangles()+1)]
            if f.Orientation()==TopAbs_REVERSED: F=[(a,c,b) for a,b,c in F]
            c=col(f) or sc;V,G,n=by.setdefault(c,([],[],[0]));G+= [(a-1+n[0],b-1+n[0],c2-1+n[0]) for a,b,c2 in F];V+=P;n[0]+=len(P)
        for c,(V,G,_) in by.items(): out.append(dict(path=path,solid=i,color=c,v=np.array(V),f=np.array(G)))
def walk(l,loc,path):
    ref=TDF_Label()
    if ST.IsReference_s(l):
        loc=loc.Multiplied(ST.GetLocation_s(l));ST.GetReferredShape_s(l,ref);path=path+(name(l),);l=ref
    if ST.IsAssembly_s(l):
        q=TDF_LabelSequence();ST.GetComponents_s(l,q)
        for i in range(1,q.Length()+1): walk(q.Value(i),loc,path+(name(l),))
    else: leaf(l,loc,path+(name(l),))
q=TDF_LabelSequence();st.GetFreeShapes(q)
for i in range(1,q.Length()+1): walk(q.Value(i),TopLoc_Location(),())
pickle.dump(out,open('parts.pkl','wb'))
import collections;S=collections.OrderedDict()
for o in out:
    k=(o['path'][-1],o['color']);a=S.setdefault(k,[0,0,np.full(3,1e9),np.full(3,-1e9)]);a[0]+=1;a[1]+=len(o['f']);a[2]=np.minimum(a[2],o['v'].min(0));a[3]=np.maximum(a[3],o['v'].max(0))
for k,a in S.items(): print(k,'n',a[0],'tris',a[1],a[2].round(2),a[3].round(2))
print(sum(len(o['f']) for o in out)); print(sorted({o['path'][-2] for o in out}))
