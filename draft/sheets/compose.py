"""Lays the engine's pictures on a sheet of paper: figures on one floor line with a ruler of nine heads."""
import numpy as np, math, pickle, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SH='/home/user/film/shots/'; F='/home/user/film/fonts/'
font=lambda s,w='Medium': ImageFont.truetype(F+w+'.ttf',s)
INK=(58,40,36); SOFT=(134,108,88)

def noise(w,h,cell,rng):
    a=rng.random((h//cell+3,w//cell+3)); im=Image.fromarray((a*255).astype('u1')).resize(((w//cell+3)*cell,(h//cell+3)*cell),Image.BICUBIC).crop((cell,cell,cell+w,cell+h)); return np.asarray(im)/255.-.5

def paper(w,h,seed=4):
    rng=np.random.default_rng(seed); base=np.array([243,233,209.])
    n=noise(w,h,420,rng)*.050+noise(w,h,130,rng)*.030+noise(w,h,9,rng)*.020+noise(w,h,3,rng)*.026+rng.normal(size=(h,w))*.006
    y,x=np.mgrid[0:h,0:w]; e=np.minimum(np.minimum(x,w-x),np.minimum(y,h-y))/min(w,h); edge=np.exp(-e/.045)*(.55+noise(w,h,90,rng)*1.1)
    a=base[None,None]*(1+n[...,None]); a=a*(1-edge[...,None]*np.array([.10,.15,.24]))
    # a tide mark or two
    for cx,cy,r in ((w*.985,h*.03,h*.20),(w*.01,h*.99,h*.16)):
        d=np.hypot(x-cx,y-cy)+noise(w,h,60,rng)*70; a*=1-(np.exp(-((d-r)/9)**2)*.10+(d<r)*.035)[...,None]*np.array([.6,.9,1.3])
    return a

def lay(sheet,img,x,y):
    """multiplies a picture onto the paper"""
    a=np.clip(np.asarray(img.convert('RGB')).astype(float)/255/.955,0,1); h,w=a.shape[:2]; x0,y0=max(0,x),max(0,y); x1,y1=min(sheet.shape[1],x+w),min(sheet.shape[0],y+h)
    sheet[y0:y1,x0:x1]*=a[y0-y:y1-y,x0-x:x1-x]

def project(p,cam,look,fov,H,W):
    cam,look,p=map(lambda a:np.asarray(a,float),(cam,look,p)); f=look-cam; f/=np.linalg.norm(f); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); u=np.cross(r,f); d=p-cam; s=H/2/math.tan(math.radians(fov/2)); return W/2+(d@r)/(d@f)*s, H/2-(d@u)/(d@f)*s

def pencil(d,p,q,w=3,col=SOFT,rng=np.random.default_rng(1),dash=None):
    n=max(2,int(math.dist(p,q)/16)); t=np.linspace(0,1,n); j=rng.normal(size=(n,2))*.5; pts=[(p[0]+(q[0]-p[0])*a+b[0],p[1]+(q[1]-p[1])*a+b[1]) for a,b in zip(t,j)]
    for i in range(n-1):
        if dash and (i%dash[0])>=dash[1]: continue
        d.line([pts[i],pts[i+1]],fill=col,width=w)
