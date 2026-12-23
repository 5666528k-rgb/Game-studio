# PROTOTYPE - NOT FOR PRODUCTION
# Sharpens the map's painted floor: takes the painted shadows and painted objects out (the game has real ones), then redraws
# it four times finer with Real-ESRGAN (realesr-general-x4v3, BSD-3-Clause), run here on the CPU.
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
            th,tw=min(t,H-y),min(t,W-x)
            if not im[y:y+th,x:x+tw].any(): continue
            r=s.run(None,{'x':a[y:y+th+2*p,x:x+tw+2*p].transpose(2,0,1)[None]})[0][0].transpose(1,2,0)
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
# The rest of the map, in the order that lets later copies use cleaned floor: tunnel, mid, short, the blue room, Long and its niches, the pit, the T yard.
P+=[(0,292,155,350,0,-60),(0,345,140,442,0,95),(128,395,250,445,0,50),(240,385,345,450,0,60),(155,440,180,525,30,0),(330,400,352,545,-30,0),(345,225,372,420,28,0),(362,445,388,495,25,0),(432,520,475,585,0,62),
    (418,762,470,818,-75,0),(408,648,470,712,0,65),(345,712,410,760,60,0),(230,725,280,775,60,30),(125,705,352,758,0,50),(78,775,130,835,0,-60),(10,680,130,735,0,80),(140,810,200,890,5,85),(122,700,142,1105,25,0),
    (640,865,825,930,0,62),(458,865,645,985,180,0),(950,395,1045,445,0,60),(995,575,1045,605,0,-70),(960,630,1045,655,0,-40),
    (1000,985,1045,1070,0,85),(912,1000,958,1080,0,90),(955,1000,985,1070,0,75),(955,965,1045,1022,0,60),(990,1142,1045,1190,0,-70),(990,1190,1045,1250,0,-110),(985,1245,1045,1300,0,-120),(940,1000,962,1300,-20,0),
    (915,1315,958,1390,0,-90),(800,1370,850,1440,0,-90),(840,1430,920,1460,0,-60),(915,1400,958,1445,0,-60),(790,1095,815,1300,-22,0),(660,1265,760,1392,0,-130),
    (462,1090,592,1108,0,30),(462,1284,592,1300,0,-30),(462,1105,485,1140,0,40),(562,1105,592,1140,0,40),(560,1298,592,1345,0,55),(405,1285,490,1365,-88,0),
    (320,1235,418,1268,-80,10),(180,1190,415,1245,0,58),(85,1285,125,1330,-42,0),(285,1420,335,1570,55,0),(60,1600,180,1680,255,-250),(180,1600,310,1680,140,-250),(0,1695,255,1720,60,-60),
    (375,1570,450,1640,0,-90),(0,1460,50,1535,0,80),(0,1130,18,1190,20,0),(0,540,14,760,16,0),
    (455,925,670,955,0,30),(636,865,672,888,40,0),(134,700,150,1105,14,0),(1005,985,1045,1015,0,90),(1005,1040,1045,1075,0,60),(110,1675,215,1712,180,-60),(225,1235,320,1255,0,20)]
for p in P: patch(*p)
# the painted wall tops and wall shadows at the foot of the real walls: covered by the floor next to them, mirrored outward
MASK=(cv2.imread(os.path.dirname(os.path.abspath(__file__))+'/mask.png',0)>127).astype(np.uint8); inner=cv2.erode(MASK,np.ones((25,25),np.uint8))
_,lab=cv2.distanceTransformWithLabels(1-inner,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); yy,xx=np.nonzero(inner); at=np.zeros((lab.max()+1,2),np.int32); at[lab[yy,xx]]=np.stack([yy,xx],1)
gy,gx=np.mgrid[:f.shape[0],:f.shape[1]]; near=at[lab]; my=np.clip(2*near[...,0]-gy,0,f.shape[0]-1); mx=np.clip(2*near[...,1]-gx,0,f.shape[1]-1); bad=inner[my,mx]==0; my[bad]=near[...,0][bad]; mx[bad]=near[...,1][bad]
m=cv2.GaussianBlur(inner.astype(np.float32),(0,0),2)[...,None]*inner[...,None]; f=(f*m+f[my,mx]*(1-m)).astype(np.uint8)
if os.environ.get('CLEAN'): cv2.imwrite(os.environ['CLEAN'],f); sys.exit()      # look at the cleaned floor before the slow part

x0,y0,x1,y1=SITE; H,W=f.shape[:2]; TOOLS=os.path.dirname(os.path.abspath(__file__))
seen=cv2.dilate(MASK,np.ones((61,61),np.uint8))       # where a floor can show; the rest stays black and weighs nothing
f[seen==0]=0
def finer(k,box):                                           # k times finer than the source, out of the 4x picture
    a,b,c,e=box; big=upscale(f[b:e,a:c,::-1])[...,::-1]; soft=cv2.resize(f[b:e,a:c],(big.shape[1],big.shape[0]),interpolation=cv2.INTER_CUBIC)
    return cv2.resize(cv2.addWeighted(big,.88,soft,.12,0),(round((c-a)*k),round((e-b)*k)),interpolation=cv2.INTER_AREA)
site=finer(3,SITE); whole=finer(1.8,(0,0,W,H))              # 1.8: the whole map stays under 75 MB of a phone's memory
def uri(i,q): return 'data:image/jpeg;base64,'+base64.b64encode(cv2.imencode('.jpg',i,[cv2.IMWRITE_JPEG_QUALITY,q])[1]).decode()
out=os.path.join(os.path.dirname(TOOLS),'assets/floor.js')
open(out,'w').write("// Made by tools/floor.py: the painted floor, redrawn finer; the site finer still.\nwindow.FLOOR="+json.dumps({'base':uri(whole,82),'site':uri(site,84),'box':[x0/W,y0/H,x1/W,y1/H]})+';\n')
if os.environ.get('PREVIEW'): cv2.imwrite(os.environ['PREVIEW']+'/site.jpg',site)
print(site.shape,whole.shape,os.path.getsize(out))
