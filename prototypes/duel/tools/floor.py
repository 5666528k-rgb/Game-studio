# PROTOTYPE - NOT FOR PRODUCTION
# Sharpens the map's painted floor: takes the painted shadows and painted objects out (the game has real ones), then redraws the
# site four times finer with Real-ESRGAN (realesr-general-x4v3, BSD-3-Clause), run here on the CPU.
# Usage: python3 tools/floor.py <floor_tex.jpg> <realesr-general-x4v3.pth>   (writes assets/floor.js; needs numpy, opencv, onnx, onnxruntime)
import base64, collections, json, os, pickle, sys, zipfile
import cv2, numpy as np, onnx, onnxruntime as ort
from onnx import helper as h, numpy_helper as nh, TensorProto as T
SRC, WEIGHTS = sys.argv[1:3]; D = 1.344                     # the person's grid picture to source pixels
SITE = (440, 40, 1440, 800)                                 # source pixels: the site, its two ledges and the head of Long
def load(p):
    z=zipfile.ZipFile(p); root=[n for n in z.namelist() if n.endswith('data.pkl')][0]; base=root[:-8]
    def reb(st,off,size,stride,*a):
        arr=np.frombuffer(z.read(base+'data/'+st[1]),st[0]); n=int(np.prod(size)); return arr[off:off+n].reshape(size).astype(np.float32)
    class U(pickle.Unpickler):
        def find_class(s,m,n):
            if n=='OrderedDict': return collections.OrderedDict
            if n=='_rebuild_tensor_v2': return reb
            if n in('FloatStorage','HalfStorage'): return np.float32 if n[0]=='F' else np.float16
            raise pickle.UnpicklingError(m+'.'+n)
        def persistent_load(s,p): return (p[1],p[2])
    return U(z.open(root)).load()
d=load(WEIGHTS); d=d.get('params',d.get('params_ema',d)); ks=sorted({int(k.split('.')[1]) for k in d})
init=[];nodes=[];cur='x'
for i in ks:
    w=d[f'body.{i}.weight']
    if w.ndim==4:
        init+= [nh.from_array(w,f'w{i}'),nh.from_array(d[f'body.{i}.bias'],f'b{i}')]; nodes.append(h.make_node('Conv',[cur,f'w{i}',f'b{i}'],[f'o{i}'],pads=[1]*4))
    else:
        init.append(nh.from_array(w.reshape(-1,1,1),f'p{i}')); nodes.append(h.make_node('PRelu',[cur,f'p{i}'],[f'o{i}']))
    cur=f'o{i}'
init.append(nh.from_array(np.array([1,1,4,4],np.float32),'sc'))
nodes+=[h.make_node('DepthToSpace',[cur],['ps'],blocksize=4,mode='CRD'),h.make_node('Resize',['x','','sc'],['up'],mode='nearest',coordinate_transformation_mode='asymmetric',nearest_mode='floor'),h.make_node('Add',['ps','up'],['y'])]
g=h.make_graph(nodes,'g',[h.make_tensor_value_info('x',T.FLOAT,[1,3,None,None])],[h.make_tensor_value_info('y',T.FLOAT,None)],init)
m=h.make_model(g,opset_imports=[h.make_opsetid('',17)],ir_version=9); s=ort.InferenceSession(m.SerializeToString())
def upscale(im,t=200,p=12):
    H,W=im.shape[:2]; out=np.zeros((H*4,W*4,3),np.uint8); a=np.pad(im,[(p,p),(p,p),(0,0)],'reflect').astype(np.float32)/255
    for y in range(0,H,t):
        for x in range(0,W,t):
            th,tw=min(t,H-y),min(t,W-x); r=s.run(None,{'x':a[y:y+th+2*p,x:x+tw+2*p].transpose(2,0,1)[None]})[0][0].transpose(1,2,0)
            out[y*4:(y+th)*4,x*4:(x+tw)*4]=np.clip(r[p*4:(p+th)*4,p*4:(p+tw)*4]*255+.5,0,255)
    return out
def deshadow(im):
    h=cv2.resize(im,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); med=cv2.medianBlur(h,25); med=cv2.bilateralFilter(med,9,20,9)
    med=np.maximum(cv2.resize(med,(im.shape[1],im.shape[0]),interpolation=cv2.INTER_LINEAR).astype(np.float32),4)
    L=med@np.array([.11,.59,.3],np.float32); tgt=np.array([133,163,188],np.float32)      # bgr lit sand
    g=np.clip((172/np.maximum(L,20))**.85,.9,2.6)[...,None]
    hue=(tgt/(tgt@np.array([.11,.59,.3],np.float32)))/(med/np.maximum(L,20)[...,None]); sh=np.clip((150-L)/60,0,1)[...,None]
    return np.clip(im*g*(1+(hue-1)*.6*sh),0,255).astype(np.uint8)
im=cv2.imread(SRC); f=deshadow(im)
def patch(x0,y0,x1,y1,dx,dy,feather=5):
    x0,y0,x1,y1,dx,dy=[int(v*D) for v in(x0,y0,x1,y1,dx,dy)]; m=np.zeros(f.shape[:2],np.float32); m[y0:y1,x0:x1]=1; m=cv2.GaussianBlur(m,(0,0),feather)[...,None]
    s=np.roll(f,(-dy,-dx),(0,1)); f[:]=(f*(1-m)+s*m).astype(np.uint8)
P=[(440,175,812,242,0,66),(340,175,440,242,0,66),(474,360,700,418,0,-60),(690,300,815,418,-210,-62),(476,412,700,420,0,-70),
   (675,40,735,125,70,70),(690,40,815,95,0,75),(915,95,955,145,0,60),(812,40,965,90,0,55),(675,170,812,212,0,-50),(806,340,842,410,0,-90),(794,185,816,420,-60,0),(716,40,757,180,40,0),(674,40,717,180,81,0),(676,176,716,250,0,62)]
for p in P: patch(*p)

x0,y0,x1,y1=SITE; big=upscale(f[y0:y1,x0:x1,::-1])[...,::-1]
soft=cv2.resize(f[y0:y1,x0:x1],(big.shape[1],big.shape[0]),interpolation=cv2.INTER_CUBIC)
site=cv2.resize(cv2.addWeighted(big,.88,soft,.12,0),None,fx=.75,fy=.75,interpolation=cv2.INTER_AREA)
def uri(i,q): return 'data:image/jpeg;base64,'+base64.b64encode(cv2.imencode('.jpg',i,[cv2.IMWRITE_JPEG_QUALITY,q])[1]).decode()
H,W=f.shape[:2]; out=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'assets/floor.js')
open(out,'w').write("// Made by tools/floor.py: the painted floor, and its site part redrawn finer.\nwindow.FLOOR="+json.dumps({'base':uri(f,88),'site':uri(site,84),'box':[x0/W,y0/H,x1/W,y1/H]})+';\n')
if os.environ.get('PREVIEW'): cv2.imwrite(os.environ['PREVIEW']+'/site.jpg',site)
print(site.shape,os.path.getsize(out))
