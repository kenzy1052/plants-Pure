import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *

TXTBOX=(95,235,800,592)
BP=(700,0,1802,873)          # product cluster (rigid)
_c={}
def clean():
    if 'clean' not in _c:
        o=orig('h4'); a=np.asarray(o,np.float32)
        x0,y0,x1,y1=TXTBOX
        m=np.zeros(a.shape[:2],np.uint8)
        sub=a[y0:y1,x0:x1]
        m[y0:y1,x0:x1]=((sub[...,1]>70)).astype(np.uint8)
        m=cv2.dilate(m,np.ones((9,9),np.uint8))
        _c['clean']=inpaint(o,m,7)
    return _c['clean']

def text_rgba():
    """Cream lettering, gold rules and pill outline as an RGBA layer (alpha from the green channel)."""
    if 'txt' not in _c:
        o=np.asarray(orig('h4').crop(TXTBOX),np.float32); c=np.asarray(clean().crop(TXTBOX),np.float32)
        a=np.clip((o[...,1]-c[...,1])/(200.0-c[...,1]),0,1)
        a=np.where(a<0.03,0,a)
        C=np.where(a[...,None]>0.02,(o-(1-a[...,None])*c)/np.maximum(a[...,None],0.02),o)
        C=np.clip(C,0,255)
        rgba=np.dstack([C,a*255]).astype(np.uint8)
        _c['txt']=Image.fromarray(rgba,'RGBA')
    return _c['txt']

def red_bg(W,H,seed=4):
    if 'fill' not in _c:
        cl=clean()
        a=np.asarray(cl,np.float32)
        valid=((a[...,0]>105)&(a[...,1]<62)&(a[...,2]<62)&(a[...,0]-a[...,1]>85)).astype(np.uint8)
        valid=cv2.erode(valid,np.ones((9,9),np.uint8))
        valid[:, :0]=0
        small=8
        sm=cv2.resize(a,(a.shape[1]//small,a.shape[0]//small),interpolation=cv2.INTER_AREA)
        mm=cv2.resize(valid.astype(np.float32),(sm.shape[1],sm.shape[0]),interpolation=cv2.INTER_AREA)
        mm=(mm>0.9).astype(np.float32)
        out=sm.copy(); cur=mm.copy(); s=4
        for _ in range(14):
            num=cv2.GaussianBlur(out*cur[...,None],(0,0),s); den=cv2.GaussianBlur(cur,(0,0),s)[...,None]
            filled=num/np.maximum(den,1e-4)
            out=np.where(cur[...,None]>0.5,out,filled)
            cur=np.maximum(cur,(den[...,0]>0.04).astype(np.float32)); s*=1.4
            if cur.min()>0.5: break
        _c['fill']=out
        patch=np.asarray(cl.crop((0,0,690,230)),np.float32)
        hp1=patch-cv2.GaussianBlur(patch,(0,0),2); hp2=cv2.GaussianBlur(patch,(0,0),2)-cv2.GaussianBlur(patch,(0,0),14)
        _c['s1']=float(hp1.std()); _c['s2']=float(hp2.std())
    f=_c['fill']
    # fill is smooth; add vignette-friendly large-scale shape by resizing
    a=cv2.resize(f,(W,H),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(a,(0,0),14)
    rng=np.random.default_rng(seed)
    def n(sig): 
        z=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),sig)
        return z/z.std()
    a=a+(n(1.2)*_c['s1']*1.1)[...,None]+(n(7)*_c['s2']*1.1)[...,None]*np.array([1,0.6,0.6],np.float32)
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGBA')

def darken_edges(c,top,bottom,amt=0.35):
    """Soft vignette bands over the extension so faded items read as depth, not cuts."""
    return c

def wide(W,H,*,s_p,s_t,text_x,top_share=0.5,fade=80):
    E=H-873*s_p; y0=E*top_share
    c=red_bg(W,H)
    cl=clean()
    ex=E>4
    tf='t' if ex else ''; bf='b' if ex else ''
    P=tile('h4',BP,feather=fade,sides='l'+tf+bf,src=cl)
    paste(c,P,W-1102*s_p,y0,s_p)
    B=tile('h4',(0,590,700,873),feather=fade,sides='tr'+bf,src=cl)
    paste(c,B,0,y0+590*s_p,s_p)
    paste(c,text_rgba(),text_x,y0+235*s_p,s_t)
    return c

def compose(W,H,*,items,text):
    """items: (box, x, y, s, sides, feather). text: (x,y,s)."""
    c=red_bg(W,H); cl=clean()
    for box,x,y,s,sides,fe in items:
        paste(c,tile('h4',box,feather=fe,sides=sides,src=cl),x,y,s)
    tx,ty,ts=text
    paste(c,text_rgba(),tx,ty,ts)
    return c

PP=(760,0,1700,873)   # jars + pepper bowl + spoon + cinnamon sticks, as one rigid piece
RS=(1520,0,1802,160)
BOWL=(0,590,320,873)

if __name__=='__main__':
    out={}
    out['1530']=wide(2000,1081,s_p=1.05,s_t=1.0,text_x=235)
    out['1280']=wide(1600,941,s_p=0.84,s_t=0.83,text_x=190)
    out['1024']=wide(1280,853,s_p=0.75,s_t=0.60,text_x=125)
    out['720']=wide(1600,1200,s_p=1.05,s_t=0.66,text_x=105,top_share=0.42)
    out['640']=compose(1080,1500,text=(130,190,1.2),items=[
        (RS,1080-282*1.0,0,1.0,'lb',40),
        (PP,70,640,0.95,'ltr',60),
        (BOWL,0,1500-283*0.8,0.8,'tr',40),
    ])
    out['340']=compose(720,1440,text=(55,240,0.86),items=[
        (RS,720-282*0.8,0,0.8,'lb',40),
        (PP,0,570,0.765,'t',60),
        (BOWL,0,1440-283*0.85,0.85,'tr',40),
    ])
    for k,im in out.items():
        save(im,SCR+f'h4_{k}.webp'); t=im.convert('RGB'); t.thumbnail((1300,900)); t.save(SCR+f'v_h4_{k}.png')
