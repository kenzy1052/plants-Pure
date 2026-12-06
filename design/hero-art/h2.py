import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *

BOXES_L=(0,0,690,873); BOXES_R=(1190,0,1801,873); BOXES_T=(590,240,1575,605)
HOR=700  # horizon (wall/floor) row in the original

_fill=None
def fill():
    global _fill
    if _fill is None:
        _fill = masked_fill(orig('h2'), [BOXES_L, BOXES_R, BOXES_T], small=8, sigma=4)
    return _fill

def make_bg(W,H,y_h,seed=3):
    """Wall above the horizon row y_h, floor below, both from the filled original."""
    f=fill(); r=f.shape[0]; hr=HOR//8
    wall=cv2.resize(f[:hr],(W,max(1,y_h)),interpolation=cv2.INTER_CUBIC)
    floor=cv2.resize(f[hr:],(W,max(1,H-y_h)),interpolation=cv2.INTER_CUBIC)
    a=np.vstack([wall,floor])
    a=cv2.GaussianBlur(a,(0,0),6)
    a=a+grain((H,W),1.3,seed)[...,None]
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGBA')

_clean=None
def clean():
    """Original with the headline + flourish painted out, so the side tiles carry no text pixels."""
    global _clean
    if _clean is None:
        im=orig('h2')
        m=text_mask(im,[(590,240,1575,500),(880,480,1300,610)],sat=0.18,val=0.80,grow=6)
        _clean=inpaint(im,m,9)
    return _clean

def wide(W,H,s,m=20,top_share=0.35):
    """Original left-to-right arrangement at uniform scale s; extra height is shared between wall and floor."""
    E=H-873*s; y0=int(E*top_share)
    y_h=int(y0+HOR*s)
    c=make_bg(W,H,y_h)
    tf='t' if y0>2 else ''
    cl=clean()
    L=pad_left(tile('h2',BOXES_L,feather=150,sides='r'+tf,src=cl),int(m/s)+1)
    R=tile('h2',BOXES_R,feather=150,sides='l'+tf,src=cl)
    paste(c,L,0,y0,s)
    paste(c,R,W-611*s,y0,s)
    T=tile('h2',(590,240,1565,500),feather=36)
    F=tile('h2',(880,480,1300,610),feather=36)
    # the text keeps its original position relative to the jars; its pixels are masked out of the R tile
    paste(c,T,m+590*s,y0+240*s,s)
    paste(c,F,m+880*s,y0+480*s,s)
    c=extend_bottom(c,int(y0+873*s))
    return c

if __name__=='__main__':
    for name,(W,H,sc,m) in {'1530':(2000,1081,1.05,22),'1280':(1600,941,0.84,19),'1024':(1280,853,0.71,12)}.items():
        im=wide(W,H,sc,m); save(im,SCR+f'h2_{name}.webp'); im.convert('RGB').save(SCR+f'h2_{name}.png')
        t=im.convert('RGB'); t.thumbnail((1300,900)); t.save(SCR+f'v_h2_{name}.png')


# ---------------------------------------------------------------- tablet + phones
from cutouts import cutout

def bowl_cluster(c, x, y, s, shadow=True, rosemary=True):
    """Bowl + garlic + rosemary cutouts, positioned by the top-left of the original box (1180,360)."""
    ro=cutout('h2_rosemary','h2',(1200,580,1480,790))
    bw=cutout('h2_bowl','h2',(1180,360,1801,873))
    if shadow:
        soft_shadow(c, x+400*s, y+425*s, 520*s, 34*s, 0.28, blur=12*s)
    if rosemary: paste(c,ro,x+20*s,y+220*s,s)
    paste(c,bw,x,y,s)

_ink=None
def ink():
    global _ink
    if _ink is None:
        o=orig('h2'); cl=clean()
        _ink=(ink_layer(o,cl,(590,240,1565,500)), ink_layer(o,cl,(880,480,1300,610)))
    return _ink

def stacked(W,H,*,s_t,text_cx,text_y,s_L,L_x,L_top,bowl_s,bowl_xy,leaves=None,rosemary=True,feather=150):
    """Text on top, jar tile below, bowl cluster as a cut-out in front. Floor continues to the bottom."""
    y_h=int(L_top+HOR*s_L)
    c=make_bg(W,H,y_h)
    cl=clean()
    L=tile('h2',BOXES_L,feather=feather,sides='rt',src=cl)
    n=int(max(0,L_x)/s_L)+1
    L=pad_left(L,n) if L_x>0 else L
    paste(c,L,min(L_x,0) if L_x<=0 else 0,L_top,s_L)
    if leaves:
        lx,ly,ls=leaves
        LV=tile('h2',(1370,0,1801,340),feather=60,sides='lb',src=cl)
        paste(c,LV,lx,ly,ls)
    c=extend_bottom(c,int(L_top+873*s_L)) if L_top+873*s_L<H else c
    T,F=ink()
    tx=text_cx-(1080-590)*s_t
    c=paste_ink(c,T,tx,text_y,s_t)
    c=paste_ink(c,F,tx+(880-590)*s_t,text_y+(480-240)*s_t,s_t)
    bowl_cluster(c,bowl_xy[0],bowl_xy[1],bowl_s,rosemary=rosemary)
    return c

if __name__=='__main__':
    for name,(W,H,sc,m) in {'1530':(2000,1081,1.05,22),'1280':(1600,941,0.84,19),'1024':(1280,853,0.71,12)}.items():
        im=wide(W,H,sc,m); save(im,SCR+f'h2_{name}.webp'); t=im.convert('RGB'); t.thumbnail((1300,900)); t.save(SCR+f'v_h2_{name}.png')
    out={}
    out['720']=stacked(1600,1200,s_t=0.88,text_cx=780,text_y=85,s_L=1.1,L_x=22,L_top=236,bowl_s=1.1,bowl_xy=(900,601),leaves=(1230,0,1.0))
    out['640']=stacked(1080,1500,s_t=0.86,text_cx=540,text_y=250,s_L=0.88,L_x=15,L_top=585,bowl_s=0.78,bowl_xy=(585,937),leaves=(700,0,0.9),rosemary=False)
    out['340']=stacked(720,1440,s_t=0.60,text_cx=360,text_y=240,s_L=0.82,L_x=-6,L_top=470,bowl_s=0.70,bowl_xy=(295,805),leaves=(450,0,0.7),rosemary=False)
    for k,im in out.items():
        save(im,SCR+f'h2_{k}.webp'); t=im.convert('RGB'); t.thumbnail((900,900)); t.save(SCR+f'v_h2_{k}.png')
