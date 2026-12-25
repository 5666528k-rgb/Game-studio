# PROTOTYPE - NOT FOR PRODUCTION
# Redraws a picture four times finer with Real-ESRGAN (realesr-general-x4v3, BSD-3-Clause) on the CPU. make(weights) gives upscale(picture).
import collections, pickle, zipfile
import numpy as np, onnx, onnxruntime as ort
from onnx import helper as h, numpy_helper as nh, TensorProto as T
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
def make(weights):
    d=load(weights); d=d.get('params',d.get('params_ema',d)); ks=sorted({int(k.split('.')[1]) for k in d})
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
    return upscale
