"""ESP32 DevKit GLB from the MIT-licensed BrijModi STEP + KiCad board. Usage: esp32.py board.kicad_pcb out.glb (parts.pkl from step.py)"""
import sys,re,io,pickle,math,numpy as np
from PIL import Image,ImageDraw
from glb import GLB,normals
parts=pickle.load(open('parts.pkl','rb'))
X0,X1,Y0,Y1=126.65,173.65,-120.65,-91.47
# --- KiCad board -> front/back textures
tok=re.findall(r'"(?:[^"\\]|\\.)*"|[()]|[^\s()]+',open(sys.argv[1],encoding='utf-8').read())
def parse(i):
    o=[]
    while True:
        t=tok[i]
        if t=='(':c,i=parse(i+1);o.append(c)
        elif t==')':return o,i+1
        else:o.append(t.strip('"'));i+=1
pcb=parse(1)[0];ch=lambda n,k:[c for c in n if isinstance(c,list) and c and c[0]==k];g=lambda n,k:(ch(n,k) or [None])[0];num=lambda n,k:[float(x) for x in g(n,k)[1:3]]
K=44;SS=2;W,H=round((X1-X0)*K),round((Y1-Y0)*K);S=K*SS
P=lambda x,y:((x-X0)*S,(y+Y1)*S)   # kicad y is down: y_step=-y
def bake(side):
    cu=Image.new('L',(W*SS,H*SS));d=ImageDraw.Draw(cu);pad=Image.new('L',cu.size);dp=ImageDraw.Draw(pad);hole=Image.new('L',cu.size);dh=ImageDraw.Draw(hole)
    L=side+'.Cu'
    for z in ch(pcb,'zone'):
        for f in ch(z,'filled_polygon'):
            if g(f,'layer')[1]==L:d.polygon([P(float(p[1]),float(p[2])) for p in ch(g(f,'pts'),'xy')],fill=120)
    def line(a,b,w,v,dr=d):
        w=w*S;dr.line([a,b],fill=v,width=max(1,round(w)))
        for x,y in(a,b):dr.ellipse([x-w/2,y-w/2,x+w/2,y+w/2],fill=v)
    for s in ch(pcb,'segment'):
        if g(s,'layer')[1]==L:line(P(*num(s,'start')),P(*num(s,'end')),float(g(s,'width')[1]),255)
    def disc(dr,x,y,r,v):
        x,y=P(x,y);dr.ellipse([x-r*S,y-r*S,x+r*S,y+r*S],fill=v)
    for v in ch(pcb,'via'):
        a=num(v,'at');disc(d,*a,float(g(v,'size')[1])/2,255);disc(dh,*a,float(g(v,'drill')[1])/2,255)
    for fp in ch(pcb,'footprint'):
        at=[float(q) for q in g(fp,'at')[1:]]+[0];r=math.radians(at[2])
        for p in ch(fp,'pad'):
            ly=g(p,'layers')[1:]
            if not(L in ly or '*.Cu' in ly) or not any('.Mask' in q for q in ly):continue
            pa=[float(q) for q in g(p,'at')[1:]]+[0];x=at[0]+pa[0]*math.cos(r)+pa[1]*math.sin(r);y=at[1]-pa[0]*math.sin(r)+pa[1]*math.cos(r);w,h=num(p,'size');a=math.radians(pa[2])
            if p[3] in('circle',):disc(dp,x,y,w/2,255)
            elif p[3]=='oval':
                m=min(w,h);dx,dy=(w-m)/2,(h-m)/2;q=[(x+sx*(dx*math.cos(a)+dy*math.sin(a)),y+sx*(-dx*math.sin(a)+dy*math.cos(a))) for sx in(-1,1)];line(P(*q[0]),P(*q[1]),m,255,dp)
            else:dp.polygon([P(x+u*math.cos(a)+v*math.sin(a),y-u*math.sin(a)+v*math.cos(a)) for u,v in((-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2))],fill=255)
    silk=Image.new('L',cu.size)
    if side=='F':   # front labels only; every rear label, logo and name is left out
        ds=ImageDraw.Draw(silk)
        for o in parts:
            if 'silkscreen' in o['path'][-1]:
                for t in o['v'][o['f']]:
                    if t[:,2].min()>1.5:ds.polygon([((x-X0)*S,(Y1-y)*S) for x,y,_ in t],fill=255)
    A=[np.asarray(i.resize((W,H),Image.LANCZOS),float)[...,None]/255 for i in(cu,pad,hole,silk)]
    mask=np.array([30,62,58.]);trace=np.array([58,100,92.]);gold=np.array([214,176,104.]);c=mask+(trace-mask)*A[0]
    c=c+(np.array([214,222,216.])-c)*A[3]*.9;c=c+(gold-c)*A[1];c=c+(np.array([12,20,20.])-c)*A[2]
    mr=np.zeros((H,W,3));mr[...,1]=255*(.52-.12*A[1][...,0]);mr[...,2]=255*A[1][...,0]
    out=[]
    for a,sz,q in((c,(W,H),88),(mr,(W//2,H//2),80)):
        b=io.BytesIO();Image.fromarray(np.clip(a,0,255).astype('uint8')).resize(sz).save(b,'WEBP',quality=q,method=6);out.append(b.getvalue())
    Image.fromarray(np.clip(c,0,255).astype('uint8')).save(f'pcb_{side}.png');return out
m=GLB('ESP32Group',dict(source='https://github.com/BrijModi/ESP32-Dev-Kit-Clone',license='MIT, Brij Modi; modified, see LICENSES.md'))
for s in'FB':
    a,b=bake(s);m.mat('PCB_'+s,(1,1,1),1,1,base=m.tex(a),mr=m.tex(b))
M=dict(edge=((.05,.085,.07),0,.7),solder=((.72,.72,.70),1,.34),gold=((.80,.56,.22),1,.32),black=((.014,.015,.016),0,.5),shield=((.52,.53,.54),1,.42),modpcb=((.010,.014,.018),0,.5),trace=((.09,.10,.10),.3,.5),castell=((.72,.48,.19),1,.38),usb=((.68,.69,.70),1,.28),cap=((.17,.095,.055),0,.55),cream=((.72,.70,.58),0,.5),white=((.8,.8,.8),0,.6),btn=((.62,.63,.63),1,.4),btnbody=((.58,.57,.50),0,.6),led=((.75,.80,.70),0,.25),mark=((.3,.27,.2),0,.6))
for k,v in M.items():m.mat(k,*v)
def pick(n,c):
    lum=sum(c)/3
    if n.startswith('PinH'):return('Headers','gold' if c[0]>.5 else 'black')
    if n.startswith('ESP32-WROOM'):return('Module',{.645:'shield',.019:'trace',.453:'castell',.006:'modpcb'}[c[0]])
    if n.startswith('USB'):return('USB','gold' if c[2]<.3 and c[0]>.5 else 'usb' if lum>.3 else 'black')
    if n.startswith('SW'):return('Buttons','black' if lum<.1 else 'btn' if c[2]>.5 else 'btnbody')
    if n.startswith('C_'):return('Passives','solder' if lum>.3 else 'cap')
    if n.startswith('R_'):return('Passives','solder' if c[2]<.6 else 'cream' if lum>.3 else 'black')
    if n.startswith('D_'):return('Passives','black' if lum<.1 else 'mark' if c[2]<.4 else 'solder')
    if n.startswith('LED'):return('Passives','led' if c[2]>.5 else 'solder')
    return('Semiconductors','black' if lum<.1 else 'white' if lum>.95 else 'solder')
G={}
for o in parts:
    n=o['path'][-1];v,f=o['v'],o['f']
    if 'silkscreen' in n or 'soldermask' in n:continue
    nn=normals(v,f)
    if n.endswith('_PCB'):
        fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
        for k,s in(('PCB_F',fn[:,2]>.9),('PCB_B',fn[:,2]<-.9),('edge',abs(fn[:,2])<=.9)):G.setdefault(('Board',k),[]).append((v,f[s],nn))
    else:G.setdefault(pick(n,o['color']),[]).append((v,f,nn))
C=np.array([(X0+X1)/2,(Y0+Y1)/2,0.75])
for(k,mt),L in sorted(G.items()):
    V=[];F=[];N=[];b=0
    for v,f,n in L:
        u,i=np.unique(f,return_inverse=True);V.append(v[u]);N.append(n[u]);F.append(i.reshape(-1,3)+b);b+=len(u)
    V=np.vstack(V);N=np.vstack(N);F=np.vstack(F);uv=np.c_[(V[:,0]-X0)/(X1-X0),(Y1-V[:,1])/(Y1-Y0)] if mt.startswith('PCB') else None
    q=V-C;m.add(k,mt,np.c_[q[:,0],q[:,2],-q[:,1]],F,np.c_[N[:,0],N[:,2],-N[:,1]],uv)
m.save(sys.argv[2])
