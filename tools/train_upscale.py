#!/usr/bin/env python3
"""Teaches tools/upscale_art.py from the game's own art (about three minutes): every picture is shrunk three times and saved as webp, and a
small network learns the way back. Large originals teach it most.

    python3 tools/train_upscale.py [large_original.png ...]        writes tools/upscale_weights.npz"""
import cv2,numpy as np,glob,time,sys,os
from numpy.lib.stride_tricks import sliding_window_view as sw
os.environ.setdefault('OMP_NUM_THREADS','2'); rng=np.random.default_rng(1); R=4; S=3
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A=ROOT+'/apps/web-client/public/assets/'
hr=[f for f in glob.glob(A+'*.webp')+glob.glob(A+'jjk/*.webp')+glob.glob(A+'sk/*.webp')+glob.glob(A+'rz/*.webp') if any(k in f for k in('card_','hero_','portrait_','board_')) or os.path.basename(f)[:-5] in('swordsman','magician','thief','archer','merchant','novice','taekwon','ninja','gunslinger')]
hr+=glob.glob(A+'ui/bg_*.webp')
def prep(im,q):  # what a small file went through: shrink, webp
    h,w=im.shape[0]//S*S,im.shape[1]//S*S; im=im[:h,:w]; lo=cv2.resize(im,(w//S,h//S),interpolation=cv2.INTER_AREA); lo=cv2.imdecode(cv2.imencode('.webp',lo,[cv2.IMWRITE_WEBP_QUALITY,q])[1],1); return im,lo
Y=lambda a:cv2.cvtColor(a,cv2.COLOR_BGR2YCrCb)[...,0].astype(np.float32)/255
def samples(im,lo,n):
    hy,ly=Y(im),Y(lo); up=cv2.resize(ly,(hy.shape[1],hy.shape[0]),interpolation=cv2.INTER_CUBIC); p=sw(np.pad(ly,R,mode='reflect'),(2*R+1,2*R+1)); d=(hy-up); t=d.reshape(ly.shape[0],S,ly.shape[1],S).transpose(0,2,1,3)
    st=p.std((2,3)); w=(st+.004).ravel(); i=rng.choice(w.size,min(n,w.size),replace=False,p=w/w.sum()); y,x=np.unravel_index(i,ly.shape); P=p[y,x].copy(); T=t[y,x].copy()
    m=rng.integers(0,8,len(P))
    for a in range(8):  # every sample in one of the 8 turns and flips
        s=m==a; q,u=np.rot90(P[s],a%4,(1,2)),np.rot90(T[s],a%4,(1,2))
        if a>3:q,u=q[:,:,::-1],u[:,:,::-1]
        P[s],T[s]=q,u
    c=P[:,R,R][:,None]; g=P.reshape(len(P),-1)-c; k=np.abs(g).max(1,keepdims=True)+.03; return (g/k).astype(np.float32),(T.reshape(len(T),-1)/k).astype(np.float32),k[:,0].astype(np.float32)
if __name__=='__main__':
    X=[];Tt=[];K=[]; print(len(hr),'pictures')
    for f in hr:
        im=cv2.imread(f,1)
        # the pictures are small webp files themselves: a slightly shrunk one is a clean target
        im=cv2.resize(im,None,fx=.8,fy=.8,interpolation=cv2.INTER_AREA)
        a,b=prep(im,int(rng.integers(72,92))); x,t,k=samples(a,b,9000 if 'bg_' not in f and 'board_' not in f else 14000); X.append(x);Tt.append(t);K.append(k)
    for big in sys.argv[1:]:
        im=cv2.imread(big,1)
        for q in(75,85): a,b=prep(im,q); x,t,k=samples(a,b,min(120000,1400000//len(sys.argv))); X.append(x);Tt.append(t);K.append(k)
    X=np.concatenate(X);T=np.concatenate(Tt);K=np.concatenate(K); print(X.shape)
    dims=[X.shape[1],160,96,9]; W=[(rng.standard_normal((a,b))*np.sqrt(2/a)).astype(np.float32) for a,b in zip(dims,dims[1:])]; W[-1]*=.1; B=[np.zeros(b,np.float32) for b in dims[1:]]; par=W+B; M=[np.zeros_like(p) for p in par]; V=[np.zeros_like(p) for p in par]; it=0; bs=512; ep=int(os.environ.get('EP','18')); N=len(X)//bs; t0=time.time(); tot=N*ep
    wt=np.clip(K/.25,.15,1)[:,None]
    for e in range(ep):
        o=rng.permutation(len(X)); L=0
        for b in range(N):
            i=o[b*bs:(b+1)*bs]; h=[X[i]]; 
            for l in range(3):
                z=h[-1]@W[l]+B[l]; h.append(np.where(z>0,z,.1*z) if l<2 else z)
            r=h[-1]-T[i]; s=np.sqrt(r*r+1e-4); w=wt[i]; L+=float((s*w).mean()); g=r/s*w/bs; G=[0]*6  # robust loss: keeps edges sharper than squared error
            for l in (2,1,0):
                G[l]=h[l].T@g; G[3+l]=g.sum(0); 
                if l: g=(g@W[l].T)*np.where(h[l]>0,1,.1).astype(np.float32)
            it+=1; lr=2e-3*.5*(1+np.cos(np.pi*it/tot))+2e-5
            for p,gg,m,v in zip(par,G,M,V): m*=.9;m+=.1*gg;v*=.999;v+=.001*gg*gg; p-=lr*(m/(1-.9**it))/(np.sqrt(v/(1-.999**it))+1e-8)
        print(e,round(L/N,5),round(time.time()-t0),'s',flush=True)
    np.savez_compressed(ROOT+'/tools/upscale_weights.npz',*[p.astype(np.float16) for p in par])
