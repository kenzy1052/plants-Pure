import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *

def mirror_top(a, top, blur=22):
    """a: float HxWx3. Returns array with `top` rows prepended: mirrored foliage that defocuses with distance."""
    if top<=0: return a
    src=a[:top][::-1].copy()
    if src.shape[0]<top:   # need more rows than available -> tile mirror again
        reps=int(np.ceil(top/src.shape[0]))
        src=np.concatenate([src]+[src[::-1] if i%2==0 else src for i in range(reps)],0)[:top]
    bl=cv2.GaussianBlur(src,(0,0),blur)
    d=np.linspace(1,0,top)[:,None,None]   # row 0 = far from join (top of canvas), last row = at join
    w=np.clip(1-d*0+(-d)+1-1,0,1)  # placeholder
    far=np.linspace(0,1,top)[::-1][:,None,None]  # 1 at canvas top, 0 at join
    far=np.clip(far*1.4,0,1)
    out=src*(1-far)+bl*far
    return np.concatenate([out,a],0)

def wide(W,H,*,crop_left,top_share=0.6,blur=20):
    x0=crop_left
    s=W/(2048-x0)
    hs=int(round(768*s))
    im=orig('h1').crop((x0,0,2048,768)).resize((W,hs),Image.LANCZOS)
    a=np.asarray(im,np.float32)
    ext=H-hs
    top=int(ext*top_share); bot=ext-top
    a=mirror_top(a,top,blur)
    c=Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGBA')
    if bot>0:
        canvas=Image.new('RGBA',(W,H)); canvas.paste(c,(0,0))
        c=extend_bottom(canvas,top+hs,strip=22,gap=2,blur=5)
    return c

if __name__=='__main__':
    out={}
    out['1530']=wide(2000,1081,crop_left=150)
    out['1280']=wide(1600,941,crop_left=150)
    out['1024']=wide(1280,853,crop_left=150)
    for k,im in out.items():
        save(im,SCR+f'h1_{k}.webp'); t=im.convert('RGB'); t.thumbnail((1300,900)); t.save(SCR+f'v_h1_{k}.png')


# ------------------------------------------------------------------ portrait / tablet (re-composed)
from cutouts import CUT
_P={}
def plate():
    """Photo with the bowl cluster removed (only the left ~990px is ever used): foliage by smooth fill, table by row interpolation."""
    if 'plate' not in _P:
        o=np.asarray(orig('h1'),np.float32).copy()
        X0,X1=672,1016
        # field/shrubs: normalized-convolution fill of rows 440..650
        sub=o[430:650].copy(); m=np.ones(sub.shape[:2],np.float32); m[25:220,X0:X1]=0
        cur=m.copy(); out=sub.copy(); sg=6
        for _ in range(10):
            num=cv2.GaussianBlur(out*cur[...,None],(0,0),sg); den=cv2.GaussianBlur(cur,(0,0),sg)[...,None]
            f=num/np.maximum(den,1e-4); out=np.where(cur[...,None]>0.5,out,f); cur=np.maximum(cur,(den[...,0]>0.03).astype(np.float32)); sg*=1.5
            if cur.min()>0.5: break
        # keep a little texture so it does not read as a flat patch
        rng=np.random.default_rng(3); tex=cv2.GaussianBlur(rng.normal(0,1,sub.shape[:2]).astype(np.float32),(0,0),2.5)*6
        out[25:220,X0:X1]+=tex[25:220,X0:X1,None]
        # soften the seam: blend fill into the original through a feathered mask
        M=np.zeros(sub.shape[:2],np.float32); M[25+18:220-18,X0+18:X1-18]=1
        M=cv2.GaussianBlur(M,(0,0),14)[...,None]
        o[430:650]=sub*(1-M)+out*M
        # table: interpolate across the gap row by row
        l=o[648:772,X0-14:X0-2].mean(axis=1); r=o[648:772,X1+2:X1+14].mean(axis=1)
        t=np.linspace(0,1,X1-X0)[None,:,None]
        o[648:772,X0:X1]=l[:,None,:]*(1-t)+r[:,None,:]*t
        _P['plate']=Image.fromarray(np.clip(o,0,255).astype(np.uint8))
    return _P['plate']

def _raw(name,box):
    p=CUT+name+'_raw.png'
    if os.path.exists(p): return Image.open(p).convert('RGBA')
    from rembg import remove
    from cutouts import sess
    out=remove(orig('h1').crop(box),session=sess(),alpha_matting=False).convert('RGBA'); out.save(p); return out
import os
def pouches():
    """Three pouches: raw alpha is patchy on the translucent foil, so close it into solid silhouettes."""
    if 'pouch' not in _P:
        box=(985,180,1865,720)
        raw=_raw('h1_group',box)
        crop_box=(990,185,1693,716)
        rel=(crop_box[0]-box[0],crop_box[1]-box[1],crop_box[2]-box[0],crop_box[3]-box[1])
        a=np.asarray(raw.getchannel('A'))[rel[1]:rel[3],rel[0]:rel[2]]
        m=(a>30).astype(np.uint8)
        m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(61,61)))
        m=ndi.binary_fill_holes(m).astype(np.uint8)
        m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
        al=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.2)
        rgb=orig('h1').crop(crop_box).convert('RGBA')
        rgb.putalpha(Image.fromarray((np.clip(al,0,1)*255).astype(np.uint8)))
        _P['pouch']=rgb
    return _P['pouch']
def jar():
    if 'jar' not in _P:
        box=(985,180,1865,720); raw=_raw('h1_group',box)
        _P['jar']=raw.crop((1650-985,255-180,1815-985,716-180))
    return _P['jar']
def bowl(): return _raw('h1_bowl',(680,460,1145,720))
def garlic(): return _raw('h1_garlic',(1840,470,2048,720))

def streaks(W,H,amp=5,seed=9):
    rng=np.random.default_rng(seed)
    n=rng.normal(0,1,(H,W)).astype(np.float32)
    n=cv2.GaussianBlur(n,(0,0),sigmaX=90,sigmaY=1.8); n/=n.std()
    return n*amp

def table_scene(W,H,*,s_bg,x0,T):
    pl=plate()
    wcols=int(W/s_bg)
    win=pl.crop((x0,0,x0+wcols,768)).resize((W,int(round(768*s_bg))),Image.LANCZOS)
    a=np.asarray(win,np.float32)
    a=mirror_top(a,T,22)
    hor=int(T+648*s_bg)
    strip=a[hor-2:]                       # table rows of the plate
    if strip.shape[0]<8: strip=a[-8:]
    n_rows=H-hor+2
    mid=strip[:,int(W*0.30):int(W*0.85)]               # brown planks, away from the green reflections
    prof=np.median(mid,axis=1)                          # rows x 3
    prof=cv2.GaussianBlur(prof[:,None,:],(0,0),sigmaX=0.1,sigmaY=2)[:,0,:]
    prof=cv2.resize(prof[:,None,:],(1,n_rows),interpolation=cv2.INTER_CUBIC)[:,0,:]   # n_rows x 3
    base=np.repeat(prof[:,None,:],W,axis=1)
    raw=cv2.resize(strip,(W,n_rows),interpolation=cv2.INTER_CUBIC)
    raw=cv2.GaussianBlur(raw,(0,0),sigmaX=60,sigmaY=30)
    lowf=raw-cv2.GaussianBlur(raw,(0,0),250)             # keep only gentle left/right light variation
    tab=base+lowf*0.35
    tab=cv2.GaussianBlur(tab,(0,0),sigmaX=2,sigmaY=3)
    tab=tab+streaks(W,tab.shape[0])[...,None]*np.array([1,0.8,0.6],np.float32)
    # darker towards the viewer
    g=np.linspace(1.0,0.82,tab.shape[0])[:,None,None]; tab=tab*g
    out=np.zeros((H,W,3),np.float32)
    out[:hor]=a[:hor]; out[hor-2:]=tab
    # soft join between wall and table
    j=14
    for i in range(j):
        t=(i+1)/(j+1); y=hor-j//2+i
        out[y]=a[min(y,a.shape[0]-1)]*(1-t)+tab[min(y-hor+2,tab.shape[0]-1)]*t
    return Image.fromarray(np.clip(out,0,255).astype(np.uint8)).convert('RGBA'),hor

def put(c,im,cx,base,s,reflect=True,shadow=(0.34,0.18),sh_w=None):
    """Place cut-out with bottom-centre at (cx, base); adds contact shadow + faint table reflection."""
    w,h=im.size; w2,h2=w*s,h*s
    if shadow:
        soft_shadow(c,cx,base-2*s,(sh_w or w2)*0.95,max(10,18*s),shadow[0],blur=max(5,9*s),color=(30,18,8))
    if reflect:
        rf=im.transpose(Image.FLIP_TOP_BOTTOM); rf=resize(rf,s)
        a=np.asarray(rf.getchannel('A'),np.float32)/255
        n=rf.size[1]; fade=np.clip(1-np.arange(n)/(0.28*h2+1),0,1)[:,None]**1.6*0.30
        rf.putalpha(Image.fromarray((a*fade*255).astype(np.uint8)))
        rf=rf.filter(ImageFilter.GaussianBlur(2.2))
        layer=Image.new('RGBA',c.size,(0,0,0,0)); layer.paste(rf,(int(cx-w2/2),int(base)))
        c.alpha_composite(layer)
    paste(c,im,cx-w2/2,base-h2,s)

def stack(W,H,*,s_bg,x0,T,pouch_s,pouch_cx,pouch_base,jar_,bowl_,garl,fade_bottom=True):
    c,hor=table_scene(W,H,s_bg=s_bg,x0=x0,T=T)
    # back row: pouches (base measured 505px below crop top); front row items
    P=pouches(); put(c,P,pouch_cx,pouch_base,pouch_s)
    # draw order: back row first, then front row
    J=jar(); put(c,J,jar_[0],jar_[1],jar_[2])
    B=bowl(); put(c,B,bowl_[0],bowl_[1],bowl_[2])
    G=garlic(); put(c,G,garl[0],garl[1],garl[2])
    return c

def stack2(W,H,*,s_bg,x0,T,row):
    """row: list of (kind, cx, base, scale) drawn in order."""
    c,hor=table_scene(W,H,s_bg=s_bg,x0=x0,T=T)
    fn={'pouch':pouches,'jar':jar,'bowl':bowl,'garlic':garlic}
    for kind,cx,base,sc in row:
        put(c,fn[kind](),cx,base,sc)
    return c

if __name__=='__main__':
    out2={}
    out2['340']=stack2(720,1440,s_bg=1.15,x0=290,T=70,row=[
        ('pouch',305,1030,0.76),('bowl',200,1235,0.80),('jar',610,1195,0.85),('garlic',545,1360,0.70)])
    out2['640']=stack2(1080,1500,s_bg=1.6,x0=280,T=60,row=[
        ('pouch',470,1330,1.05),('bowl',250,1440,1.0),('jar',925,1385,1.1),('garlic',770,1450,0.85)])
    out2['720']=stack2(1600,1200,s_bg=1.62,x0=0,T=0,row=[
        ('bowl',300,1185,0.95),('pouch',900,1175,0.95),('jar',1330,1180,1.0),('garlic',1490,1190,0.85)])
    for k,im in out2.items():
        save(im,SCR+f'h1_{k}.webp'); t=im.convert('RGB'); t.thumbnail((900,900)); t.save(SCR+f'v_h1_{k}.png')
