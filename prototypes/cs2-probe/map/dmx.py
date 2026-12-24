# PROTOTYPE - NOT FOR PRODUCTION
# Reads and writes DMX "binary 9", the file format of Hammer maps (.vmap).
import struct
class El:
    __slots__=('type','name','id','attrs')
    def __init__(s,t,n,i): s.type,s.name,s.id,s.attrs=t,n,i,{}
class R:
    def __init__(s,b): s.b=b; s.p=0
    def u(s,f):
        v=struct.unpack_from('<'+f,s.b,s.p); s.p+=struct.calcsize('<'+f); return v if len(v)>1 else v[0]
    def z(s):
        e=s.b.index(b'\0',s.p); v=s.b[s.p:e]; s.p=e+1; return v.decode('utf8','replace')
FMT={2:'i',3:'f',4:'?',7:'i',8:'4B',9:'2f',10:'3f',11:'4f',12:'3f',13:'4f',14:'16f',15:'Q',16:'B'}
def read(b):
    r=R(b); head=r.z(); npre=r.u('i')
    ver=head
    pre=[]
    def attrs(table,els,intable=True):
        n=r.u('i'); out={}
        for _ in range(n):
            nm=table[r.u('i')] if table is not None else r.z()
            t=r.u('B'); out[nm]=(t,val(t,table,els))
        return out
    def one(t,table,els,arr):
        if t==1:
            i=r.u('i')
            if i==-1: return None
            if i==-2: return ('ext',r.z())
            return els[i]
        if t==5: return r.z() if (arr or table is None) else table[r.u('i')]
        if t==6: n=r.u('i'); v=r.b[r.p:r.p+n]; r.p+=n; return v
        return r.u(FMT[t])
    def val(t,table,els):
        if t>32: n=r.u('i'); return [one(t-32,table,els,True) for _ in range(n)]
        return one(t,table,els,False)
    for _ in range(npre): pre.append(attrs(None,[]))
    ns=r.u('i'); st=[r.z() for _ in range(ns)]
    ne=r.u('i'); els=[]
    for _ in range(ne):
        t=st[r.u('i')]; n=st[r.u('i')]; i=r.b[r.p:r.p+16]; r.p+=16; els.append(El(t,n,i))
    for e in els: e.attrs=attrs(st,els)
    return head,pre,els,r.p

def write(head, pre, els):
    """The opposite of read()."""
    out = bytearray(); num = {id(e): i for i, e in enumerate(els)}; table = {}
    def i32(v): return struct.pack('<i', v)
    def key(s): return i32(table.setdefault(s, len(table)))
    def one(t, v, inline):
        if t == 1:
            if v is None: return i32(-1)
            if isinstance(v, tuple): return i32(-2) + v[1].encode() + b'\0'
            return i32(num[id(v)])
        if t == 5: return v.encode() + b'\0' if inline else key(v)
        if t == 6: return i32(len(v)) + v
        return struct.pack('<' + FMT[t], *(v if isinstance(v, tuple) else (v,)))
    def attrs(a, inline):
        b = bytearray(i32(len(a)))
        for name, (t, v) in a.items():
            b += (name.encode() + b'\0' if inline else key(name)) + bytes([t])
            b += i32(len(v)) + b''.join(one(t - 32, x, True) for x in v) if t > 32 else one(t, v, inline)
        return bytes(b)
    heads = b''.join(key(e.type) + key(e.name) + e.id for e in els)
    bodies = b''.join(attrs(e.attrs, False) for e in els)
    out += head.encode() + b'\0' + i32(len(pre)) + b''.join(attrs(p, True) for p in pre)
    out += i32(len(table)) + b''.join(s.encode() + b'\0' for s in table) + i32(len(els)) + heads + bodies
    return bytes(out)
