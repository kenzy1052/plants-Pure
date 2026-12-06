import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
from cutouts import cutout

BL=(0,0,705,873); BR=(860,0,1802,873)
TXT=(590,330,1340,600)
_clean=None
def green_mask(img, box, grow=5):
    x0,y0,x1,y1=box
    hsv=np.asarray(img.convert('HSV'),np.float32)/255.0
    sub=hsv[y0:y1,x0:x1]
    m=((sub[...,0]>0.17)&(sub[...,0]<0.46)&(sub[...,1]>0.20)&(sub[...,2]<0.93))
    full=np.zeros(hsv.shape[:2],np.uint8); full[y0:y1,x0:x1]=m
    return cv2.dilate(full,np.ones((grow*2+1,grow*2+1),np.uint8))
def clean():
    global _clean
    if _clean is None:
        o=orig('h3'); _clean=inpaint(o,green_mask(o,TXT,6),9)
    return _clean
_ink=None
def ink():
    global _ink
    if _ink is None:
        _ink=ink_layer(orig('h3'),clean(),TXT)
    return _ink

_fill=None
def paper(W,H,seed=2):
    global _fill
    if _fill is None:
        _fill=masked_fill(clean(),[BL,(1030,0,1802,873),(590,330,1340,600)],small=8,sigma=4)
    a=cv2.resize(_fill,(W,H),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(a,(0,0),10)
    rng=np.random.default_rng(seed)
    fine=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),0.9)*3.0
    mott=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),24)*30.0
    a=a+fine[...,None]+mott[...,None]
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGBA')

def wide(W,H,s,m,s_t,top_share=0.6,fade=60):
    E=H-873*s; y0=int(E*top_share)
    c=paper(W,H)
    cl=clean()
    tf='t' if E>4 else ''; bf='b' if E>4 else ''
    L=tile('h3',BL,feather=fade,sides='r'+('l' if m>0 else '')+tf+bf,src=cl)
    R=tile('h3',BR,feather=fade,sides='l'+tf+bf,src=cl)
    paste(c,L,m,y0,s)
    paste(c,R,W-942*s,y0,s)
    # text centred in the corridor between the left pouch and the right jar
    left=m+560*s; right=W-537*s
    cx=(left+right)/2
    # source text centre
    tcx=(600+1335)/2; tcy=(340+585)/2   # visual centre in the original
    x=cx-(tcx-590)*s_t; y=(y0+450*s)-(tcy-330)*s_t
    c=paste_ink(c,ink(),x,y,s_t)
    return c

BR2=(1130,0,1802,873)
_clean2=None
def clean_nospoon():
    global _clean2
    if _clean2 is None:
        cl=clean(); hsv=np.asarray(cl.convert('HSV'),np.float32)/255
        m=np.zeros(hsv.shape[:2],np.uint8)
        sub=hsv[760:873,1290:1440]
        m[760:873,1290:1440]=((sub[...,0]>0.03)&(sub[...,0]<0.12)&(sub[...,1]>0.35)).astype(np.uint8)
        m=cv2.dilate(m,np.ones((13,13),np.uint8))
        _clean2=inpaint(cl,m,9)
    return _clean2
def compose(W,H,*,s_t,tcx,ty,L,R,fade=70,r_box=None,l_over=True):
    """Text via ink + two tiles. L=(s,x,y,sides) R=(s,x,y,sides). R drawn first so L overlaps leaf tips."""
    c=paper(W,H)
    cl=clean_nospoon() if r_box is None else clean()
    sl,xl,yl,sdl=L; sr,xr,yr,sdr=R
    Rt=tile('h3',r_box or BR2,feather=fade,sides=sdr,src=cl,keep_top=(1250,1600))
    Lt=tile('h3',BL,feather=fade,sides=sdl,src=cl)
    paste(c,Rt,xr,yr,sr); paste(c,Lt,xl,yl,sl)
    x=tcx-(960-590)*s_t
    y=ty-(330-330)*s_t
    c=paste_ink(c,ink(),x,y,s_t)
    return c

if __name__=='__main__':
    out={}
    out['1530']=wide(2000,1081,1.19,0,0.89)
    out['1280']=wide(1600,941,0.95,0,0.72)
    out['1024']=wide(1280,853,0.76,0,0.57)
    out['720']=compose(1600,1200,s_t=1.0,tcx=800,ty=70,L=(0.95,0,371,'rt'),R=(0.95,1600-942*0.95,371,'lt'),r_box=BR)
    out['640']=compose(1080,1500,s_t=1.15,tcx=540,ty=150,L=(0.95,0,671,'rt'),R=(0.95,1080-672*0.95,671,'lt'))
    out['340']=compose(720,1440,s_t=0.68,tcx=360,ty=640,L=(0.72,0,0,'rb'),R=(0.72,720-672*0.72,1440-873*0.72,'lt'))
    for k,im in out.items():
        save(im,SCR+f'h3_{k}.webp'); t=im.convert('RGB'); t.thumbnail((1300,900)); t.save(SCR+f'v_h3_{k}.png')
