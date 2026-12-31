"""Illustrative RD200 internals: dual-probe pulsed ionization chamber (arrangement after US10132936B2, sizes after the
RD200M module: 60.5 mm chamber, 64 mm cap, 76.1 mm long) and a generic 62 mm signal board. The board is NOT FTLab's design.
R/C/IC/diode shapes are reused from the MIT-licensed ESP32 STEP (parts.pkl from step.py)."""
import sys,io,math,pickle,random,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from shapely.geometry import Point,box
from shapely.ops import unary_union
from shapes import Kit,arc,rr
from glb import normals
rnd=random.Random(7)
K=Kit('Internals','Illustrative internals; not the manufacturer\'s actual assembly',dict(cap=((.72,.72,.70),1,.33),rod=((.72,.70,.66),1,.24),aux=((.78,.62,.40),1,.30),guard=((.70,.64,.52),1,.32),ptfe=((.86,.86,.83),0,.55),edge=((.05,.10,.07),0,.7),solder=((.72,.72,.70),1,.34),gold=((.80,.56,.22),1,.32),black=((.016,.017,.018),0,.52),capb=((.17,.095,.055),0,.55),cream=((.72,.70,.58),0,.5),conn=((.80,.78,.70),0,.55),mark=((.30,.30,.29),0,.6),can=((.60,.61,.62),1,.32)))
L=K.lathe
# ---------- chamber
CB,CT=22.5,98.6
def webp(a,mode,q):
    b=io.BytesIO();Image.fromarray(a.astype('uint8'),mode).save(b,'WEBP',quality=q,method=6);return K.m.tex(b.getvalue())
def perforated(w,h,wmm,hmm,lo,hi,pitch,r,disc=False):
    """Brushed steel with a staggered hole pattern in alpha."""
    S=3;A=Image.new('L',(w*S,h*S),255);d=ImageDraw.Draw(A);sx,sy=w*S/wmm,h*S/hmm
    if not disc:
        n=round(wmm/pitch);n-=n%1;px=wmm/n;py=pitch*.866;rows=int((hmm-lo-hi)/py)
        for j in range(rows+1):
            y=lo+j*py
            for i in range(-1,n+1):
                x=(i+.5*(j%2))*px+px/4;d.ellipse([x*sx-r*sx,y*sy-r*sy,x*sx+r*sx,y*sy+r*sy],fill=0)
    else:
        for j in range(-20,21):
            for i in range(-20,21):
                x,y=(i+.5*(j%2))*pitch,j*pitch*.866
                if math.hypot(x,y)<wmm/2-lo:x+=wmm/2;y+=hmm/2;d.ellipse([(x-r)*sx,(y-r)*sy,(x+r)*sx,(y+r)*sy],fill=0)
    A=np.asarray(A.resize((w,h),Image.LANCZOS));g=np.random.default_rng(3).normal(0,1,(h,1 if not disc else w))
    n=np.asarray(Image.fromarray((128+22*np.tile(g,(1,w)) if not disc else 128+10*g).clip(0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)),float)-128
    c=np.array([182,182,178.])[None,None]+n[...,None]*.42;return np.dstack([c.clip(0,255),A])
side=webp(perforated(2048,832,2*math.pi*30.25,CT-24,7,5.5,4.3,1.08),'RGBA',84);top=webp(perforated(640,640,60.5,60.5,5,5,4.3,1.08,True),'RGBA',84)
for nme,t in(('side',side),('mesh',top)):
    K.m.mat(nme,(1,1,.98),1,.36,base=t,double=nme=='mesh');K.m.j['materials'][-1].update(alphaMode='MASK',alphaCutoff=.5)
G='MetallicCylinder'
L(G,'side',[(30.25,24),(30.25,CT)],112,uv=True);L(G,'side',[(29.45,CT),(29.45,24)],112,uv=True)
L(G,'cap',[(29.45,24)]+arc(29.85,24.1,.42,-90,0,4)+[(30.27,25.2)],96);L(G,'cap',[(29.3,25.4),(29.45,24)],96)
L(G,'cap',arc(29.7,CT-.1,.85,-60,200,12),96)  # rolled rim
K.flat(G,'mesh',Point(0,0).buffer(29.6,quad_segs=24),CT-.7,1,lambda v:np.c_[v[:,0]/60.5+.5,.5-v[:,1]/60.5])
K.at=(0,0,0)
# welded side seam
V=[];F=[];N=[]
for i,a in enumerate(np.linspace(-.022,.022,5)):
    r=30.27+.28*math.cos(a/.022*math.pi/2);b=a+math.pi/2
    for z in(25,CT-1):V.append((r*math.cos(b),r*math.sin(b),z));N.append((math.cos(b+a*18),math.sin(b+a*18),0))
for i in range(4):F+=[(2*i,2*i+2,2*i+3),(2*i,2*i+3,2*i+1)]
K.put(G,'cap',V,F,N)
G='EndCap'   # 64 mm metal cap; centre bore carries insulator and guard ring
L(G,'cap',[(9.6,CB),(31.4,CB)]+arc(31.3,CB+.7,.7,-90,0,4)+[(32,28.4)]+arc(31.75,28.4,.25,0,180,6)+[(31.5,24.0),(9.6,24.0),(9.6,CB)],112)
for a in(90,210,330):   # insulating supports down to the board
    K.at=(22*math.cos(math.radians(a)),22*math.sin(math.radians(a)),0);L(G,'ptfe',[(0,15.7),(2.0,15.7),(2.2,15.9),(2.2,CB)],20)
K.at=(0,0,0)
L('GuardRing','ptfe',[(7.6,21.3),(9.4,21.3),(9.6,21.5),(9.6,25.0)]+arc(9.3,25.0,.3,0,90,3)+[(7.6,25.3)],56)
L('GuardRing','guard',[(6.1,20.2),(7.3,20.2)]+arc(7.35,20.45,.25,-90,0,3)+[(7.6,30.6)]+arc(7.3,30.6,.3,0,90,4)+[(6.1,30.9)],56)
L('GuardRing','ptfe',[(0,20.5),(6.1,20.5)],40);L('GuardRing','ptfe',[(6.1,30.6),(0,30.6)],40);L('GuardRing','guard',[(6.1,30.9),(6.1,30.6)],56)
L('MainElectrode','rod',[(0,18.2),(.9,18.2),(1.25,18.6),(1.25,89)]+arc(0,89,1.25,0,90,6),20)
K.at=(4.0,0,0);L('AuxiliaryProbe','aux',[(0,18.2),(.6,18.2),(.8,18.5),(.8,50.4)]+arc(0,50.4,.8,0,90,5),16);K.at=(0,0,0)
# ---------- board
G='SignalProcessingPCB';RB=31;Z0,Z1=14.0,15.6;KEEP=[(27*math.cos(math.radians(a)),27*math.sin(math.radians(a)),4.2) for a in(45,135,225,315)]+[(22*math.cos(math.radians(a)),22*math.sin(math.radians(a)),3.2) for a in(90,210,330)]+[(0,0,2.4),(4,0,2.2)]
lib={}
for o in pickle.load(open('parts.pkl','rb')):
    n,ref=o['path'][-1],o['path'][-2]
    if n[:3] in('R_0','C_0','SOT','D_S','CP2'):
        lib.setdefault(n,{}).setdefault(ref,[]).append(o)
def shape(key,rot=0):
    n=[k for k in lib if k.startswith(key)][0];parts=lib[n][sorted(lib[n])[0]];A=np.vstack([p['v'] for p in parts]);c=(A.min(0)+A.max(0))/2;c[2]=A.min(0)[2];out=[]
    w=A.max(0)-A.min(0)
    for p in parts:
        lum=sum(p['color'])/3;q=p['color']
        mt=('capb' if lum<=.3 else 'solder') if key[0]=='C' and key[1]=='_' else('solder' if key[0]=='R' and q[2]<.6 and lum>.3 else 'cream' if key[0]=='R' and lum>.3 else 'black' if lum<.1 else 'mark' if key[0]=='D' and q[2]<.4 else 'solder')
        out.append((mt,p['v']-c,p['f'],normals(p['v'],p['f'])))
    return out,w[:2]
def bx(w,d,h,z=0,ch=.0):
    a=np.array([[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]);b=a*(1-2*ch/np.array([w,d]));V=[];F=[]
    for i in range(4):
        j=(i+1)%4;k=len(V);V+=[(*a[i],z),(*a[j],z),(*b[j],z+h),(*b[i],z+h)];F+=[(k,k+1,k+2),(k,k+2,k+3)]
    k=len(V);V+=[(*p,z+h) for p in b];F+=[(k,k+1,k+2),(k,k+2,k+3)];return np.array(V,float),np.array(F)
def rotz(v,a):c,s=math.cos(a),math.sin(a);return np.asarray(v)@np.array([[c,s,0],[-s,c,0],[0,0,1]])
def gull(w,d,h,npins,pitch,sides=2):
    """Generic IC with gull-wing leads."""
    out=[];v,f=bx(w,d,h-.12,.12,.09);out.append(('black',v,f,None));v,f=bx(.45,.45,.012,h,0);out.append(('mark',v+[-w/2+.8,-d/2+.8,0],f,None));pads=[]
    for s in range(sides):
        a=s*2*math.pi/sides;e=(w if s%2 and sides==4 else d)/2
        for i in range(npins):
            x=(i-(npins-1)/2)*pitch;v1,f1=bx(pitch*.42,.75,.13,.0);v2,f2=bx(pitch*.42,.42,.13,.36);v3,f3=bx(pitch*.42,.14,.45,.02)
            for vv,ff in((v1+[x,-e-.75,0],f1),(v2+[x,-e-.15,0],f2),(v3+[x,-e-.38,0],f3)):out.append(('solder',rotz(vv,a),ff,None))
            pads.append((*rotz([[x,-e-.75,0]],a)[0][:2],pitch*.55,1.25,a))
    return out,pads
placed=[];PADS=[];PARTS=[]
def rect(x,y,w,h,a):
    from shapely.affinity import rotate,translate
    return translate(rotate(box(-w/2,-h/2,w/2,h/2),a,origin=(0,0),use_radians=True),x,y)
def fits(R):
    c=R.buffer(.35);return Point(0,0).buffer(RB-1.6).contains(R) and all(Point(x,y).buffer(r).disjoint(R) for x,y,r in KEEP) and all(c.disjoint(p) for p in placed)
def place(kind,x,y,a,net=None,force=False):
    if kind in('SO8','TQFP','MSOP'):
        geo,pads=gull(*dict(SO8=(4.9,3.9,1.5,4,1.27),MSOP=(3,3,1.0,4,.65),TQFP=(7,7,1.1,8,.8,4))[kind]);sz=dict(SO8=(5.2,6.4),MSOP=(3.2,5.2),TQFP=(9.4,9.4))[kind]
    elif kind=='XTAL':v,f=bx(5,3.2,1.1,0,.12);geo=[('can',v,f,None)];sz=(5,3.2);pads=[(-2,0,1.4,2.4,0),(2,0,1.4,2.4,0)]
    elif kind=='CONN':
        v,f=bx(12.4,4.6,5.2,0,.05);geo=[('conn',v,f,None)];v,f=bx(10.4,.3,3.2,1.2);geo.append(('black',v+[0,-2.3,0],f,None));pads=[]
        for i in range(4):v,f=bx(.6,1.7,.55,.0);geo.append(('solder',v+[(i-1.5)*2.5,2.9,0],f,None));pads.append(((i-1.5)*2.5,3.0,1.1,1.9,0))
        sz=(12.6,7.6)
    else:
        geo,w=shape({'R':'R_0805','C':'C_0805','S':'SOT-23','T':'SOT-223','D':'D_SOD','Q':'CP2102'}[kind]);sz=(w[0]+.3,w[1]+.3);long=0 if w[0]>=w[1] else 1
        if kind in'RCD':
            o=max(w)/2-.25;pads=[((-o,0) if not long else(0,-o))+((1.0,1.35) if not long else(1.35,1.0))+(0,),((o,0) if not long else(0,o))+((1.0,1.35) if not long else(1.35,1.0))+(0,)]
        elif kind=='S':pads=[(-1.05,-.95,1.1,.7,0),(-1.05,.95,1.1,.7,0),(1.05,0,1.1,.7,0)]
        elif kind=='T':pads=[(-3.1,y,1.6,1.1,0) for y in(-2.3,0,2.3)]+[(3.1,0,1.6,3.4,0)]
        else:pads=[(s*2.45*math.cos(t)-u*math.sin(t),s*2.45*math.sin(t)+u*math.cos(t),.8,.28,t) for t in(0,math.pi/2) for s in(-1,1) for u in np.arange(-1.5,1.51,.5)]
    r=rect(x,y,*sz,a)
    if not(force or fits(r)):return False
    placed.append(r);idx=len(PARTS);PARTS.append((geo,x,y,a))
    for p in pads:
        q=rotz([[p[0],p[1],0]],a)[0];PADS.append((x+q[0],y+q[1],p[2],p[3],a+p[4],idx))
    return True
# symmetrical front end around the two probe contacts (preamp, preamp, differential amp), then controller, supply, connector
H=math.pi/2
for args in(('SO8',-9.5,7,H),('SO8',-9.5,-7,H),('MSOP',-17.5,0,H),('TQFP',14.5,1.5,0),('XTAL',14.5,10.6,0),('T',-6,17,H),('CONN',0,-23.4,0),('S',-3.2,6.3,0),('S',-3.2,-6.3,0),('Q',5,12.5,0),('D',11,-14,0),('D',9,19.5,0)):
    if not place(*args):print('did not fit',args)
for x,y,a,k in((-4.5,2.4,0,'R'),(-4.5,-2.4,0,'R'),(-14,3.6,0,'C'),(-14,-3.6,0,'C'),(-22,3,H,'C'),(-22,-3,H,'C')):place(k,x,y,a)
for _ in range(9000):   # fill with passives on a 0.5 mm grid, biased towards neat rows
    r=rnd.uniform(4,28);t=rnd.uniform(0,2*math.pi);x,y=round(r*math.cos(t)/2.9)*2.9,round(r*math.sin(t)/1.75)*1.75
    if len(PARTS)>74:break
    place(rnd.choice('RRRCCCS' if rnd.random()<.25 else 'RRC'),x,y,rnd.choice((0,0,0,H)))
print('board parts',len(PARTS),'pads',len(PADS))
B={}
for geo,x,y,a in PARTS:
    for mt,v,f,n in geo:
        n=normals(v,f) if n is None else n;B.setdefault(mt,[]).append((rotz(v,a)+[x,y,Z1],f,rotz(n,a)))
for x,y in((0,0),(4,0)):   # spring contacts that meet the two probes
    B.setdefault('gold',[])
for mt,LL in B.items():
    if not LL:continue
    V=np.vstack([v for v,_,_ in LL]);o=np.cumsum([0]+[len(v) for v,_,_ in LL]);K.put(G,mt,V,np.vstack([np.asarray(f)+o[i] for i,(_,f,_) in enumerate(LL)]),np.vstack([n for _,_,n in LL]))
for x,r in((0,1.7),(4,1.3)):K.at=(x,0,0);L(G,'gold',[(r+.35,Z1),(r+.35,Z1+.35),(r,Z1+.6),(r,18.0),(r-.35,18.1),(r-.45,17.2),(0,17.2)],20)
K.at=(0,0,0)
# solder fillets on every pad edge
V=[];F=[]
for x,y,w,h,a,_ in PADS:
    v,f=bx(w,h,.10,0,.16);F+=[tuple(q+len(V) for q in t) for t in f];V+=list(rotz(v,a)+[x,y,Z1])
K.put(G,'solder',V,F)
# copper artwork
PX=30;W=int(2*RB*PX);P=lambda x,y:((x+RB)*PX,(RB-y)*PX)
def grid(img,x,y,r,v,d):q=P(x,y);d.ellipse([q[0]-r*PX,q[1]-r*PX,q[0]+r*PX,q[1]+r*PX],fill=v)
def art(front):
    pour=Image.new('L',(W,W));dp=ImageDraw.Draw(pour);grid(pour,0,0,RB-.6,110,dp);tr=Image.new('L',(W,W));dt=ImageDraw.Draw(tr);clear=Image.new('L',(W,W));dc=ImageDraw.Draw(clear);pad=Image.new('L',(W,W));dd=ImageDraw.Draw(pad);hole=Image.new('L',(W,W));dh=ImageDraw.Draw(hole)
    occ=[]
    def poly(d,x,y,w,h,a,g,v):d.polygon([P(*p) for p in list(rect(x,y,w+2*g,h+2*g,a).exterior.coords)[:-1]],fill=v)
    if front:
        for x,y,w,h,a,i in PADS:poly(dc,x,y,w,h,a,.22,255);poly(dd,x,y,w,h,a,.08,255)
    from shapely.geometry import LineString
    pr=[(rect(p[0],p[1],p[2]+.3,p[3]+.3,p[4]),k) for k,p in enumerate(PADS)] if front else[]
    ro=random.Random(5 if front else 9);vias=[];N=len(PADS);done=0
    for k in sorted(range(N),key=lambda q:ro.random()):
        x,y,*_,i=PADS[k];c=sorted((math.hypot(PADS[q][0]-x,PADS[q][1]-y),q) for q in range(N) if PADS[q][5]!=i)[:14 if front else 60]
        if not front:ro.shuffle(c)
        for _,q in c:
            u,v=PADS[q][:2];dx,dy=u-x,v-y;m=min(abs(dx),abs(dy));sx,sy=np.sign(dx),np.sign(dy)
            ok=False
            for pts in([(x,y),(x+sx*m,y+sy*m),(u,v)],[(x,y),(u-sx*m,v-sy*m),(u,v)]):
                l=LineString(pts)
                if l.length<.8:continue
                if all(l.distance(o)>.34 for o in occ) and all(j in(k,q) or l.disjoint(r) for r,j in pr) and all(l.distance(Point(a,b))>g for a,b,g in KEEP):ok=True;break
            if ok:
                occ.append(l);w=ro.choice((.2,.2,.24,.45));pp=[P(*t) for t in pts];dc.line(pp,fill=255,width=int((w+.44)*PX),joint='curve');dt.line(pp,fill=255,width=int(w*PX),joint='curve');done+=1;break
        if done>(150 if front else 90):break
    for _ in range(400):
        a,r=ro.uniform(0,2*math.pi),ro.uniform(3,29.6);x,y=r*math.cos(a),r*math.sin(a);p=Point(x,y)
        if len(vias)<90 and all(p.distance(o)>.6 for o in occ) and (not front or all(p.distance(q)>.5 for q in placed)) and all(math.hypot(x-a_,y-b_)>g for a_,b_,g in KEEP) and all(math.hypot(x-c,y-d_)>1 for c,d_ in vias):
            vias.append((x,y));grid(pad,x,y,.3,150,dd);grid(hole,x,y,.13,255,dh)
    for x,y,_ in KEEP[:4]:grid(pad,x,y,3.0,255,dd)
    for x,y,_ in KEEP[7:]:grid(pad,x,y,1.9,255,dd)
    a=[np.asarray(z,float)[...,None]/255 for z in(pour,clear,tr,pad,hole)];cu=np.maximum(a[0]*(1-a[1]),a[2]*.95)
    c=np.array([17,56,42.])+np.array([26,46,32.])*cu;c=c+(np.array([206,184,140.])-c)*a[3];c=c+(np.array([10,16,14.])-c)*a[4]
    mr=np.zeros((W,W,3));mr[...,1]=255*(.50-.14*a[3][...,0]);mr[...,2]=255*a[3][...,0]*.9
    Image.fromarray(c.clip(0,255).astype('uint8')).save(f'sig_{"F" if front else "B"}.png')
    return webp(np.asarray(Image.fromarray(c.clip(0,255).astype('uint8')).resize((1240,1240),Image.LANCZOS)),'RGB',84),webp(np.asarray(Image.fromarray(mr.clip(0,255).astype('uint8')).resize((620,620))),'RGB',76)
disc=Point(0,0).buffer(RB,quad_segs=28).difference(unary_union([Point(x,y).buffer(1.75,quad_segs=6) for x,y,_ in KEEP[:4]]))
for nm,z,u in(('sigF',Z1,1),('sigB',Z0,-1)):
    b,r=art(u>0);K.m.mat(nm,(1,1,1),1,1,base=b,mr=r);K.flat(G,nm,disc,z,u,lambda v:np.c_[(v[:,0]+RB)/(2*RB),(RB-v[:,1])/(2*RB)])
K.wall(G,'edge',disc,disc,Z0,Z1)
for x,y,_ in KEEP[:4]:K.at=(x,y,0);L(G,'cap',[(2.7,Z1),(2.7,Z1+.7)]+arc(1.9,Z1+.7,.8,0,90,4)+[(1.0,Z1+1.5),(1.0,Z1+.8),(0,Z1+.8)],16)
K.m.save(sys.argv[1])
