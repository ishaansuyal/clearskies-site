"""Minimal GLB writer: named nodes, PBR materials, WebP textures, KHR_mesh_quantization. Input in mm (Y up), output in metres."""
import json,struct,numpy as np
class GLB:
    def __init__(s,root,extras=None):
        s.bin=bytearray();s.j=dict(asset=dict(version='2.0',generator='ClearSkies model builder',extras=extras or {}),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name=root,children=[])],meshes=[],materials=[],accessors=[],bufferViews=[],buffers=[],extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization']);s.groups={};s.mats={};s.tris=0
    def view(s,b,target=None,stride=None):
        while len(s.bin)%4: s.bin.append(0)
        v=dict(buffer=0,byteOffset=len(s.bin),byteLength=len(b))
        if target: v['target']=target
        if stride: v['byteStride']=stride
        s.bin+=b;s.j['bufferViews'].append(v);return len(s.j['bufferViews'])-1
    def acc(s,a,ct,ty,norm=False,target=34962,stride=None,mm=False):
        d=dict(bufferView=s.view(a.tobytes(),target,stride),componentType=ct,count=len(a),type=ty)
        if norm:d['normalized']=True
        if mm:d['min'],d['max']=[int(x) for x in a[:,:3].min(0)],[int(x) for x in a[:,:3].max(0)]
        s.j['accessors'].append(d);return len(s.j['accessors'])-1
    def tex(s,b):
        s.j.setdefault('images',[]).append(dict(bufferView=s.view(b),mimeType='image/webp'));s.j.setdefault('samplers',[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)])
        s.j.setdefault('textures',[]).append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=len(s.j['images'])-1))))
        for k in('extensionsUsed','extensionsRequired'):
            if 'EXT_texture_webp' not in s.j[k]: s.j[k].append('EXT_texture_webp')
        return len(s.j['textures'])-1
    def mat(s,name,rgb,metal,rough,alpha=None,base=None,mr=None,double=False):
        p=dict(baseColorFactor=[*rgb,alpha or 1],metallicFactor=metal,roughnessFactor=rough)
        if base is not None:p['baseColorTexture']=dict(index=base)
        if mr is not None:p['metallicRoughnessTexture']=dict(index=mr)
        m=dict(name=name,pbrMetallicRoughness=p)
        if alpha:m['alphaMode']='BLEND'
        if double:m['doubleSided']=True
        s.mats[name]=len(s.j['materials']);s.j['materials'].append(m)
    def add(s,group,mat,v,f,n,uv=None):
        if group not in s.groups:
            s.j['nodes'].append(dict(name=group,children=[]));s.groups[group]=len(s.j['nodes'])-1;s.j['nodes'][0]['children'].append(s.groups[group])
        v=np.asarray(v,float)/1000;c=(v.min(0)+v.max(0))/2;k=max(abs(v-c).max(),1e-9)
        q=np.zeros((len(v),4),'<i2');q[:,:3]=np.round((v-c)/k*32767);nn=np.zeros((len(v),4),'i1');nn[:,:3]=np.round(np.asarray(n)*127)
        at=dict(POSITION=s.acc(q,5122,'VEC3',True,stride=8,mm=True),NORMAL=s.acc(nn,5120,'VEC3',True,stride=4))
        if uv is not None: at['TEXCOORD_0']=s.acc(np.round(np.clip(uv,0,1)*65535).astype('<u2'),5123,'VEC2',True,stride=4)
        f=np.asarray(f);big=len(v)>65535;ix=s.acc(f.reshape(-1).astype('<u4' if big else '<u2'),5125 if big else 5123,'SCALAR',target=34963);s.tris+=len(f)
        s.j['meshes'].append(dict(name=f'{group}.{mat}',primitives=[dict(attributes=at,indices=ix,material=s.mats[mat])]))
        s.j['nodes'].append(dict(name=f'{group}.{mat}',mesh=len(s.j['meshes'])-1,translation=[float(x) for x in c],scale=[float(k)]*3));s.j['nodes'][s.groups[group]]['children'].append(len(s.j['nodes'])-1)
    def save(s,p):
        while len(s.bin)%4:s.bin.append(0)
        s.j['buffers']=[dict(byteLength=len(s.bin))];j=json.dumps(s.j,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
        open(p,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(s.bin))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.bin),0x004E4942)+s.bin);print(p,28+len(j)+len(s.bin),'bytes',s.tris,'triangles')
def normals(v,f):
    v=np.asarray(v,float);n=np.zeros_like(v);t=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    for i in range(3):np.add.at(n,f[:,i],t)
    l=np.linalg.norm(n,axis=1,keepdims=True);return n/np.where(l<1e-12,1,l)
