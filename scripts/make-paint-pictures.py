"""Makes the Painted Planet pictures in src/games/paint/ from real photos.

Every photo is from Smithsonian Open Access and marked CC0: free to use for anything.
To add or change a picture, edit PICTURES (keep ten to a level), then run:

    pip install numpy scipy opencv-python-headless scikit-image
    python scripts/make-paint-pictures.py [slug ...]      # no slugs means all of them, about five minutes

Changing a finished picture resets it for anyone who was part way through painting it.
"""
import heapq
import json
import multiprocessing as mp
import os
import sys
import tempfile
import time
import urllib.request

import cv2
import numpy as np
from scipy import ndimage as ndi
from scipy.ndimage import gaussian_filter1d
from skimage.measure import label as cclabel

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'games', 'paint')
PHOTOS = 'https://smithsonian-open-access.s3-us-west-2.amazonaws.com/'
FROM = {
    'nzp': 'Smithsonian’s National Zoo',
    'nmnh': 'Smithsonian National Museum of Natural History',
    'sg': 'Smithsonian Gardens',
    'nasm': 'Smithsonian National Air and Space Museum',
}

# level, slug, name, photo, crop (left, top, right, bottom, as fractions), and where the detail matters most (x, y, size)
PICTURES = [
    (1, 'water-dragon', 'Water dragon', 'media/nzp/NZP-20181031-058SB.jpg', [0.36, 0.3, 0.88, 0.94], [[0.62, 0.25, 0.18]]),
    (1, 'golden-poison-frog', 'Golden poison frog', 'media/nzp/NZP-20160226-311CTW.jpg', [0.08, 0.32, 0.62, 0.95], [[0.68, 0.25, 0.2]]),
    (1, 'sea-star', 'Sea star', 'media/nmnh/NMNH-EO_032528_Sea_Star_Goniaster_tessellatus_001.jpg', [0.1, 0.0, 0.78, 1], [[0.5, 0.5, 0.3]]),
    (1, 'scallop-shell', 'Scallop shell', 'media/nmnh/NMNH-EO_031498_Pacific_Calico_Scallop_Argopecten_irradians_concentricus_001.jpg', [0.1, 0.0, 0.8, 1], [[0.5, 0.5, 0.35]]),
    (1, 'blue-morpho', 'Blue morpho butterfly', 'media/nmnh/NMNH-EO_400819_Blue_Morpho_Morpho_peleides_001.jpg', [0.06, 0.06, 0.87, 0.94], [[0.5, 0.45, 0.3]]),
    (1, 'hornbill', 'Hornbill', 'media/nzp/NZP-20160214-517CN.jpg', [0.05, 0.12, 0.9, 1], [[0.45, 0.3, 0.2]]),
    (1, 'peacock', 'Peacock', 'media/nzp/NZP-20130417-082CPM.jpg', [0.27, 0.12, 0.77, 1], [[0.5, 0.3, 0.2]]),
    (1, 'oryx', 'Scimitar-horned oryx', 'media/nzp/NZP-20160802-0031DR.jpg', [0.13, 0.1, 0.93, 1], [[0.2, 0.6, 0.18]]),
    (1, 'yellow-orchid', 'Yellow orchid', 'media/sg/SG-2018-0492B-FLO1-HL.jpg', [0.05, 0.05, 0.87, 1], [[0.5, 0.6, 0.2]]),
    (1, 'golden-frog', 'Panamanian golden frog', 'media/nzp/NZP-20090114-233MM-000002.jpg', [0.0, 0.36, 1, 0.98], [[0.6, 0.3, 0.22]]),
    (2, 'otter', 'Small-clawed otter', 'media/nzp/NZP-20070723-148MM.jpg', [0.17, 0.05, 0.9, 1], [[0.4, 0.35, 0.2]]),
    (2, 'giant-panda', 'Giant panda', 'media/nzp/NZP-20190612_084CPM-000001.jpg', [0.12, 0.0, 1, 1], [[0.5, 0.45, 0.22]]),
    (2, 'red-siskin', 'Red siskin', 'media/nzp/NZP-20161120-9563CC.jpg', [0.1, 0.04, 0.82, 1], [[0.55, 0.35, 0.22]]),
    (2, 'sea-lion', 'Sea lion', 'media/nzp/NZP-20090916-095MM.jpg', [0.0, 0.0, 0.92, 1], [[0.45, 0.15, 0.15]]),
    (2, 'leafwing', 'Leafwing butterfly', 'media/nmnh/NMNH-EO_400287_Brush_Footed_Butterfly_Agrias_narcissus_001.jpg', [0.03, 0.0, 0.87, 1], [[0.5, 0.5, 0.35]]),
    (2, 'io-moth', 'Io moth', 'media/nmnh/NMNH-EO_021568_Io_Moth_Automeris_io_001.jpg', [0.0, 0.05, 0.87, 0.95], [[0.5, 0.65, 0.35]]),
    (2, 'pink-orchid', 'Pink orchid', 'media/sg/SG-2018-0552A-FLO-GC.jpg', [0.05, 0.0, 1, 1], [[0.5, 0.4, 0.2]]),
    (2, 'red-salamander', 'Red salamander', 'media/nzp/NZP-20150909-0142MM.jpg', [0.36, 0.03, 1, 1], [[0.3, 0.75, 0.25]]),
    (2, 'purple-orchid', 'Purple orchid', 'media/sg/SG-2008-4180B-102-000002.jpg', [0.05, 0.05, 0.95, 0.95], [[0.5, 0.5, 0.35]]),
    (2, 'wood-duck', 'Wood duck', 'media/nzp/NZP-20181031-148SB.jpg', [0.27, 0.22, 0.97, 1], [[0.35, 0.35, 0.2]]),
    (3, 'monarch', 'Monarch butterfly', 'media/nmnh/NMNH-EO_400005_Monarch_Danaus_plexippus_002.jpg', [0.02, 0.03, 0.88, 0.93], [[0.5, 0.5, 0.4]]),
    (3, 'sunset-moth', 'Sunset moth', 'media/nmnh/NMNH-EO_400288_Sunset_Moth_Uraniidae_001.jpg', [0.09, 0.0, 0.86, 1], [[0.5, 0.6, 0.35]]),
    (3, 'ruffed-lemur', 'Black-and-white ruffed lemur', 'media/nzp/NZP-20181114-8734SB.jpg', [0.15, 0.0, 1, 1], [[0.4, 0.4, 0.2]]),
    (3, 'blue-poison-frog', 'Blue poison frog', 'media/nzp/NZP-20100615-157MM.jpg', [0.1, 0.03, 1, 1], [[0.3, 0.25, 0.25]]),
    (3, 'blanket-flower', 'Blanket flower', 'media/nzp/NZP-20190422_003BSE.jpg', [0.18, 0.2, 0.95, 0.95], [[0.52, 0.45, 0.3]]),
    (3, 'basilisk', 'Green basilisk', 'media/nzp/NZP-20110526-012MM.jpg', [0.05, 0.0, 1, 1], [[0.3, 0.3, 0.2]]),
    (3, 'sand-cat', 'Sand cat', 'media/nzp/NZP-20140901-7385CN-000001.jpg', [0.0, 0.0, 0.86, 1], [[0.52, 0.45, 0.2]]),
    (3, 'golden-lion-tamarin', 'Golden lion tamarin', 'media/nzp/NZP-20180807-159SB.jpg', [0.2, 0.05, 1, 1], [[0.28, 0.32, 0.18]]),
    (3, 'yellow-biplane', 'Yellow biplane', 'media/nasm/NASM-A19610113000-NASM2015-04071.jpg', [0.02, 0.07, 1, 0.95], [[0.6, 0.45, 0.35]]),
    (3, 'spotted-orchids', 'Spotted orchids', 'media/sg/SG-2009-1519A-2.jpg', [0.0, 0.0, 0.85, 1], [[0.55, 0.5, 0.4]]),
    (4, 'red-panda', 'Red panda', 'media/nzp/NZP-20070122-443MM.jpg', [0.1, 0.0, 1, 1], [[0.28, 0.33, 0.2]]),
    (4, 'flamingo', 'Flamingo in the flowers', 'media/nzp/NZP-20110624-399MM-000002.jpg', [0.0, 0.0, 0.85, 1], [[0.4, 0.5, 0.2]]),
    (4, 'space-shuttle', 'Space Shuttle Discovery', 'media/nasm/NASM-NASM2013-02525.jpg', [0.0, 0.08, 1, 1], [[0.35, 0.45, 0.3]]),
    (4, 'ring-tailed-lemurs', 'Ring-tailed lemurs', 'media/nzp/NZP-20181114-3891SB.jpg', [0.0, 0.0, 1, 1], [[0.2, 0.4, 0.15], [0.63, 0.3, 0.15]]),
    (4, 'fire-bellied-toad', 'Fire-bellied toad', 'media/nzp/NZP-20081119-223MM.jpg', [0.05, 0.0, 1, 1], [[0.55, 0.25, 0.3]]),
    (4, 'tree-python', 'Green tree python', 'media/nzp/NZP-20071002-039JC.jpg', [0.03, 0.0, 1, 1], [[0.6, 0.2, 0.2]]),
    (4, 'sumatran-tiger', 'Sumatran tiger', 'media/nzp/NZP-20110523-039MM.jpg', [0.05, 0.12, 1, 1], [[0.12, 0.25, 0.15]]),
    (4, 'lunar-module', 'Moon lander', 'media/nasm/NASM-NASM2016-03147.jpg', [0.08, 0.0, 0.95, 1], [[0.5, 0.4, 0.3]]),
    (4, 'spotted-pleco', 'Spotted catfish', 'media/nzp/NZP-20160729-003SB.jpg', [0.04, 0.03, 1, 1], [[0.4, 0.35, 0.35]]),
    (4, 'wildflowers', 'Wildflowers', 'media/nzp/NZP-20190422_002BSE.jpg', [0.0, 0.0, 1, 1], [[0.6, 0.5, 0.3]]),
    (5, 'flamingo-flock', 'Flamingo flock', 'media/nzp/NZP-20090127-0422MM-000002.jpg', [0.0, 0.05, 1, 1], [[0.5, 0.45, 0.5]]),
    (5, 'peacock-fan', 'Peacock fan', 'media/nzp/NZP-20130417-044CPM.jpg', [0.0, 0.0, 1, 1], [[0.5, 0.45, 0.4]]),
    (5, 'zebras', 'Zebras', 'media/nzp/NZP-20100819-301MM.jpg', [0.05, 0.0, 1, 1], [[0.45, 0.3, 0.35]]),
    (5, 'chameleon', 'Chameleon', 'media/nzp/NZP-20170803-007JZ.jpg', [0.05, 0.05, 1, 1], [[0.4, 0.45, 0.35]]),
    (5, 'porcupine', 'Porcupine and berries', 'media/nzp/NZP-20100615-058MM.jpg', [0.1, 0.0, 1, 1], [[0.55, 0.5, 0.3]]),
    (5, 'autumn-panda', 'Panda in autumn', 'media/nzp/NZP-20191024_002SB.jpg', [0.0, 0.0, 1, 1], [[0.68, 0.5, 0.15]]),
    (5, 'mossy-frog', 'Mossy frog', 'media/nzp/NZP-20081119-075MM.jpg', [0.03, 0.0, 1, 1], [[0.5, 0.35, 0.3]]),
    (5, 'radiated-tortoise', 'Radiated tortoise', 'media/nzp/NZP-20100615-200MM.jpg', [0.0, 0.0, 1, 1], [[0.28, 0.42, 0.2]]),
    (5, 'alligator', 'Alligator and flowers', 'media/nzp/NZP-20190421_001BSE.jpg', [0.0, 0.0, 0.96, 1], [[0.6, 0.62, 0.28]]),
    (5, 'lions-drinking', 'Lions at the water', 'media/nzp/NZP-20141024-032CPM.jpg', [0.0, 0.0, 1, 1], [[0.5, 0.4, 0.3]]),
]

# For each level: pieces, paints, thinnest and smallest piece allowed, and how much to smooth the photo first
LV={1:dict(n=120,k=12,rm=7.5,am=240,blur=2.9,sr=22),2:dict(n=250,k=16,rm=6,am=140,blur=2.3,sr=18),3:dict(n=450,k=20,rm=4.8,am=85,blur=1.8,sr=14),4:dict(n=750,k=25,rm=4,am=58,blur=1.45,sr=11),5:dict(n=1200,k=30,rm=3.3,am=40,blur=1.2,sr=9)}


def photo(slug, key):
    file = os.path.join(tempfile.gettempdir(), 'paint-' + slug + '.jpg')
    if not os.path.exists(file):
        urllib.request.urlretrieve(PHOTOS + key, file)
    im = cv2.imread(file)
    s = 1600 / max(im.shape[:2])
    return cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else im


AREA=1000*750
def crop(im,c):
    H,W=im.shape[:2]; a=im[int(c[1]*H):int(c[3]*H),int(c[0]*W):int(c[2]*W)]
    h,w=a.shape[:2]; s=(AREA/(w*h))**.5
    return cv2.resize(a,(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC)
def tolab(b): return cv2.cvtColor((b.astype(np.float32)/255),cv2.COLOR_BGR2LAB)
def kmeans(X,w,k,seed=1,it=40):
    r=np.random.default_rng(seed); C=[X[np.argmax(w)]]
    d=((X-C[0])**2).sum(1)
    for _ in range(k-1):
        C.append(X[np.argmax(d*w**.5)]); d=np.minimum(d,((X-C[-1])**2).sum(1))
    C=np.array(C,float)
    for _ in range(it):
        D=((X[:,None]-C[None])**2).sum(2); a=D.argmin(1)
        for j in range(k):
            m=a==j
            if m.any(): C[j]=(X[m]*w[m,None]).sum(0)/w[m].sum()
    return C
def hist(lab,imp):
    b=np.round(lab.reshape(-1,3)/3).astype(int)+100; key=b[:,0]*90000+b[:,1]*300+b[:,2]
    u,inv=np.unique(key,return_inverse=True); w=np.bincount(inv,imp.ravel()); X=np.stack([np.bincount(inv,lab[...,c].ravel())/np.bincount(inv) for c in range(3)],1)
    return X,w
def nearest(lab,C):
    out=np.zeros(lab.shape[:2],np.int32);best=np.full(lab.shape[:2],1e9,np.float32)
    for j,c in enumerate(C):
        d=((lab-c.astype(np.float32))**2).sum(2);m=d<best;out[m]=j;best[m]=d[m]
    return out
def smoothlabels(L,k,s):
    best=np.full(L.shape,-1,np.float32);out=np.zeros(L.shape,np.int32)
    for j in range(k):
        g=cv2.GaussianBlur((L==j).astype(np.float32),(0,0),s);m=g>best;best[m]=g[m];out[m]=j
    return out
def pairs(R):
    a=np.concatenate([R[:,:-1].ravel(),R[:-1].ravel()]);b=np.concatenate([R[:,1:].ravel(),R[1:].ravel()]);m=a!=b
    a,b=a[m],b[m];lo,hi=np.minimum(a,b),np.maximum(a,b);n=R.max()+1
    u,c=np.unique(lo.astype(np.int64)*n+hi,return_counts=True);return u//n,u%n,c
class Rag:
    def __init__(s,R,lab,imp):
        n=R.max()+1;f=R.ravel();s.A=np.bincount(f,minlength=n).astype(float);s.I=np.bincount(f,imp.ravel(),n);s.S=np.stack([np.bincount(f,lab[...,c].ravel(),n) for c in range(3)],1)
        s.nb=[{} for _ in range(n)]
        for a,b,c in zip(*pairs(R)): s.nb[a][b]=int(c);s.nb[b][a]=int(c)
        s.to=np.arange(n);s.live=n;s.ver=np.zeros(n,int);s.alive=np.ones(n,bool)
    def cost(s,i,j):
        ai,aj=s.A[i],s.A[j];d=((s.S[i]/ai-s.S[j]/aj)**2).sum()+1
        small=i if ai<aj else j;m=min(ai,aj)
        per=sum(s.nb[small].values());share=s.nb[small][j if small==i else i]/per
        return d*m**.75*(s.I[small]/s.A[small])*(1.25-.5*share)
    def merge(s,i,j): # j into i
        s.A[i]+=s.A[j];s.I[i]+=s.I[j];s.S[i]+=s.S[j];s.alive[j]=False;s.to[j]=i;s.live-=1;s.ver[i]+=1
        for k,c in s.nb[j].items():
            if k==i: continue
            s.nb[k].pop(j);s.nb[k][i]=s.nb[k].get(i,0)+c;s.nb[i][k]=s.nb[k][i]
        s.nb[i].pop(j,None);s.nb[j]={}
    def down(s,n,am):
        h=[]
        for i in range(len(s.A)):
            if s.alive[i]:
                for j in s.nb[i]:
                    if i<j: h.append((s.cost(i,j),i,j,s.ver[i],s.ver[j]))
        heapq.heapify(h)
        while h and s.live>n:
            c,i,j,a,b=heapq.heappop(h)
            if not s.alive[i] or not s.alive[j] or s.ver[i]!=a or s.ver[j]!=b: continue
            if s.A[i]<s.A[j]: i,j=j,i
            s.merge(i,j)
            for k in s.nb[i]: h2=(s.cost(i,k),i,k,s.ver[i],s.ver[k]);heapq.heappush(h,h2)
        # anything still too small to tap
        while True:
            c=[i for i in np.where(s.alive)[0] if s.A[i]<am]
            if not c: break
            for i in sorted(c,key=lambda q:s.A[q]):
                if s.alive[i] and s.A[i]<am and s.nb[i]: s.merge(s.best(i),i)
    def best(s,i):
        return min(s.nb[i],key=lambda j:((s.S[i]/s.A[i]-s.S[j]/s.A[j])**2).sum()*(1.6-s.nb[i][j]/sum(s.nb[i].values()))+4)
    def paint(s,R):
        t=s.to.copy()
        while True:
            u=t[t]
            if (u==t).all(): break
            t=u
        return t[R]
def relabel(R):
    u,inv=np.unique(R,return_inverse=True);return inv.reshape(R.shape)
def radius(R):
    """How big a circle fits inside each piece, and where."""
    n=R.max()+1;e=np.zeros((R.shape[0]+2,R.shape[1]+2),bool);P=np.pad(R,1,constant_values=-1)
    e[1:]|=P[1:]!=P[:-1];e[:,1:]|=P[:,1:]!=P[:,:-1];e[:-1]|=P[1:]!=P[:-1];e[:,:-1]|=P[:,1:]!=P[:,:-1]
    d=cv2.distanceTransform((~e).astype(np.uint8),cv2.DIST_L2,5)[1:-1,1:-1]+.5
    d[P[1:-1,1:-1]<0]=0
    pos=ndi.maximum_position(d,R,np.arange(n));return d,np.array([d[p] for p in pos]),np.array(pos)
def build(p):
    o=dict(LV[p[0]]);best=None;t=time.time()
    for step in range(6): # smooth photos need a finer cut to get enough pieces
        b=one(p,o);n=len(b['ids'])
        if best is None or n>len(best['ids']): best=b
        if n>=LV[p[0]]['n']*.86: break
        o=dict(o,k=min(o['k']+2,LV[p[0]]['k']+6),rm=max(2.6,o['rm']*.87),am=max(26,o['am']*.78),blur=max(1.1,o['blur']*.84),sr=max(6,o['sr']*.78))
    b=best;print(f"{b['lv']} {b['slug']:22s} {b['W']}x{b['H']} pieces {len(b['ids'])} paints {len(b['rgb'])} minR {b['r'].min():.1f} step {step} {time.time()-t:.1f}s",flush=True);return b
def one(p,o):
    lv,slug,name,key,c,foc=p
    im=crop(photo(slug,key),c);H,W=im.shape[:2]
    y,x=np.mgrid[0:H,0:W];imp=np.full((H,W),.4,np.float32)
    for fx,fy,fr in foc:
        r=fr*max(W,H);d2=((x-fx*W)**2+(y-fy*H)**2)/(r*r);imp=np.maximum(imp,.4+1.6*np.exp(-d2/1.1).astype(np.float32))
    sm=cv2.pyrMeanShiftFiltering(im,8,o['sr'],maxLevel=1);sm=cv2.bilateralFilter(sm,9,o['sr']*1.5,5)
    lab=tolab(sm);L=lab[...,0];lo,hi=np.percentile(L,[1,99]);mix=.15 if '/nmnh/' in key else .7;lab[...,0]=np.clip((L-lo)/(hi-lo)*92+4,2,98)*mix+L*(1-mix)
    ch=np.hypot(lab[...,1],lab[...,2]);boost=1.5-.42*np.clip(ch/60,0,1);lab[...,1]*=boost;lab[...,2]*=boost
    X,w=hist(lab,imp);C=kmeans(X,w**.6,o['k']*2+6)
    K=smoothlabels(nearest(lab,C),len(C),o['blur']);R=cclabel(K,connectivity=1,background=-1)-1
    first=R.max()+1;target=o['n']
    for tries in range(7):
        G=Rag(R,lab,imp);G.down(int(target*1.12),o['am']);R2=relabel(G.paint(R));n0=R2.max()+1
        for _ in range(12): # pieces too thin to tap join a neighbour
            d,r,pos=radius(R2);thin=np.where(r<np.maximum(2.5,o['rm']*(1.08-.18*imp[pos[:,0],pos[:,1]])))[0]
            if not len(thin): break
            G=Rag(R2,lab,imp)
            for q in thin[np.argsort(r[thin])]:
                if G.alive[q] and G.nb[q]: G.merge(G.best(q),q)
            R2=relabel(G.paint(R2))
        # each piece takes the nearest of the final paints
        n=R2.max()+1;A=np.bincount(R2.ravel());M=np.stack([np.bincount(R2.ravel(),lab[...,c].ravel())/A for c in range(3)],1);ww=np.bincount(R2.ravel(),imp.ravel())
        C2=kmeans(M,ww**.55,o['k'],it=60)
        while len(C2)>4: # paints that look the same become one
            D=((C2[:,None]-C2[None])**2).sum(2)**.5+np.eye(len(C2))*99;a,b=np.unravel_index(D.argmin(),D.shape)
            if D[a,b]>7: break
            C2=np.delete(C2,b,0)
        a=((M[:,None]-C2[None])**2).sum(2).argmin(1);R3=cclabel(a[R2],connectivity=1,background=-1)-1;n=R3.max()+1
        if n>=o['n']*.95 or tries==6: break
        target=int(target*min(1.6,max(1.08,o['n']/n)))
    ids=np.zeros(n,int);ids[R3.ravel()]=a[R2].ravel()
    d,r,pos=radius(R3)
    # number the paints: greys last, the rest round the rainbow
    hue=np.degrees(np.arctan2(C2[:,2],C2[:,1]))%360;ch=np.hypot(C2[:,1],C2[:,2])
    order=sorted(range(len(C2)),key=lambda j:(ch[j]<11,(int(((hue[j]+20)%360)//40) if ch[j]>=11 else 0),-C2[j,0]))
    order=[j for j in order if (ids==j).any()];back={j:k for k,j in enumerate(order)};ids=np.array([back[j] for j in ids]);C2=C2[order]
    rgb=np.clip(cv2.cvtColor(C2[None].astype(np.float32),cv2.COLOR_LAB2RGB)[0]*255,0,255).round().astype(int)
    return dict(slug=slug,name=name,lv=lv,W=W,H=H,R=R3,ids=ids,rgb=rgb,r=r,pos=pos,photo=im,key=key)


# ---- turning the pieces into smooth outlines, packed small (read back by src/games/paint-core.ts)
ST=[(0,1),(1,0),(0,-1),(-1,0)] # dy,dx: right, down, left, up
def arcs(R):
    H,W=R.shape;Q=np.pad(R,1,constant_values=-1)
    # cracks leaving each corner (y,x): right between pixel above and below, down between left and right
    right=np.zeros((H+2,W+2),bool);down=np.zeros((H+2,W+2),bool)
    right[:H+1,:W]=Q[:H+1,1:W+1]!=Q[1:,1:W+1];down[:H,:W+1]=Q[1:H+1,:W+1]!=Q[1:H+1,1:]
    left=np.zeros_like(right);left[:,1:]=right[:,:-1];up=np.zeros_like(down);up[1:]=down[:-1]
    deg=right.astype(int)+down+left+up;J=(deg>2);
    for y,x in ((0,0),(0,W),(H,0),(H,W)): J[y,x]=True
    E=[a.tolist() for a in (right,down,left,up)];Jl=J.tolist();seen=[[ [False]*(W+2) for _ in range(H+2)] for _ in range(2)]
    def used(y,x,d,mark=False):
        k=d%2;yy,xx=(y,x) if d<2 else (y-(d==3),x-(d==2))
        if mark: seen[k][yy][xx]=True
        return seen[k][yy][xx]
    def sides(y,x,d): # the two pieces either side of this crack
        yy,xx=(y,x) if d<2 else (y-(d==3),x-(d==2))
        return (int(Q[yy,xx+1]),int(Q[yy+1,xx+1])) if d%2==0 else (int(Q[yy+1,xx]),int(Q[yy+1,xx+1]))
    out=[]
    def walk(y,x,d):
        pts=[(x,y)];s=sides(y,x,d);y0,x0=y,x
        while True:
            used(y,x,d,True);y+=ST[d][0];x+=ST[d][1];pts.append((x,y))
            if Jl[y][x] or (y==y0 and x==x0): break
            d=next(e for e in range(4) if E[e][y][x] and not used(y,x,e))
        out.append((s,pts))
    for y,x in zip(*np.where(J)):
        for d in range(4):
            if E[d][y][x] and not used(y,x,d): walk(int(y),int(x),d)
    for y,x in zip(*np.where(deg==2)):
        for d in range(4):
            if E[d][y][x] and not used(y,x,d): walk(int(y),int(x),d)
    return out,J
def rdp(p,e):
    keep=np.zeros(len(p),bool);keep[0]=keep[-1]=True;st=[(0,len(p)-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        q=p[a+1:b];d=p[b]-p[a];L=np.hypot(*d)
        k=np.abs(d[0]*(q[:,1]-p[a,1])-d[1]*(q[:,0]-p[a,0]))/L if L>1e-6 else np.hypot(*(q-p[a]).T)
        i=k.argmax()
        if k[i]>e: keep[a+1+i]=True;st+=[(a,a+1+i),(a+1+i,b)]
    return p[keep]
def smooth(pts,J,s,W,H):
    p=np.array(pts,float);n=len(p)
    border=(p[:,0]==p[0,0]).all() and p[0,0] in (0,W) or (p[:,1]==p[0,1]).all() and p[0,1] in (0,H)
    if border: return p[[0,-1]].round().astype(int)
    loop=pts[0]==pts[-1]
    if loop and not J[pts[0][1],pts[0][0]]:
        q=gaussian_filter1d(p[:-1],s,axis=0,mode='wrap');q=np.vstack([q,q[:1]])
    else:
        k=min(n-1,int(4*s));q=np.pad(p,((k,k),(0,0)),mode='reflect',reflect_type='odd');q=gaussian_filter1d(q,s,axis=0,mode='nearest')[k:k+n]
        q[0],q[-1]=p[0],p[-1]
    q[:,0]=np.clip(q[:,0],0,W);q[:,1]=np.clip(q[:,1],0,H)
    if loop: # keep it from collapsing: split at the far side first
        m=int(np.hypot(*(q-q[0]).T).argmax());r=np.vstack([rdp(q[:m+1],.42),rdp(q[m:],.42)[1:]])
    else: r=rdp(q,.42)
    r=r.round().astype(int);k=np.ones(len(r),bool);k[1:]=(r[1:]!=r[:-1]).any(1);return r[k]
def vi(o,v):
    while v>127: o.append(v&127|128);v>>=7
    o.append(v)
def zz(o,v): vi(o,v*2 if v>=0 else -v*2-1)
def pack(b):
    R=b['R'];H,W=R.shape;A,J=arcs(R);s={1:2.6,2:2.2,3:1.8,4:1.6,5:1.4}[b['lv']]
    A=[(sd,smooth(p,J,s,W,H)) for sd,p in A];A=[(sd,p) for sd,p in A if len(p)>1]
    at={}
    for i,(sd,p) in enumerate(A):
        for e in (0,-1): at.setdefault(tuple(p[e]),[]).append(i)
    left=set(range(len(A)));o=bytearray();n=len(b['ids'])
    for v in (W,H,len(b['rgb']),n,len(A)): vi(o,v)
    o+=bytes(b['rgb'].astype(np.uint8).ravel().tolist());o+=bytes(b['ids'].astype(np.uint8).tolist())
    x0=y0=0
    for (y,x),r in zip(b['pos'],b['r']): zz(o,int(x)-x0);zz(o,int(y)-y0);x0,y0=int(x),int(y);o.append(min(255,int(r*4)))
    cur=None;ps=0;pt=0;nxt=0;pts=0
    for _ in range(len(A)):
        c=[i for i in at.get(cur,[]) if i in left]
        if c: i=c[0];sd,p=A[i];p=p if tuple(p[0])==cur else p[::-1];fresh=0
        else:
            while nxt not in left: nxt+=1
            i=nxt;sd,p=A[i];fresh=1
        left.discard(i);d=np.diff(p,axis=0);vi(o,len(d)*2+fresh)
        if fresh: q=cur or (0,0);zz(o,int(p[0][0]-q[0]));zz(o,int(p[0][1]-q[1]))
        a,c2=sorted(v+1 for v in sd);zz(o,a-ps);zz(o,c2-a);ps=a
        for dx,dy in d.tolist():
            pts+=1
            while True: # long straight steps are cut into bytes that fit
                m=max(abs(dx),abs(dy))
                if m<=7: o.append((dx+7)*15+dy+7);break
                if m<=127: o.append(255);o.append(dx&255);o.append(dy&255);break
                # a 254 byte means "same line goes on": the reader adds the steps together
                k=127/m;ax,ay=int(dx*k),int(dy*k);o.append(254);o.append(ax&255);o.append(ay&255);dx-=ax;dy-=ay
        cur=tuple(p[-1])
    return bytes(o),len(A),pts


def make(p):
    cv2.setNumThreads(1)
    b = build(p)
    data, _, _ = pack(b)
    open(os.path.join(OUT, p[1] + '.bin'), 'wb').write(data)
    h, w = b['photo'].shape[:2]
    k = (760 * 570 / (w * h)) ** 0.5
    cv2.imwrite(os.path.join(OUT, p[1] + '.webp'), cv2.resize(b['photo'], (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 52])
    return dict(slug=p[1], name=p[2], level=p[0] - 1, pieces=len(b['ids']), paints=len(b['rgb']), w=w, h=h, **{'from': FROM[p[3].split('/')[1]]})


if __name__ == '__main__':
    want = sys.argv[1:]
    index = os.path.join(OUT, 'pictures.json')
    old = {x['slug']: x for x in json.load(open(index))} if os.path.exists(index) else {}
    todo = [p for p in PICTURES if not want or p[1] in want]
    with mp.get_context('fork').Pool() as pool:
        old.update({x['slug']: x for x in pool.map(make, sorted(todo, key=lambda p: -p[0]), 1)})
    done = sorted((old[p[1]] for p in PICTURES), key=lambda x: (x['level'], x['pieces']))
    open(index, 'w').write('[\n' + ',\n'.join('  ' + json.dumps(x, ensure_ascii=False) for x in done) + '\n]\n')
