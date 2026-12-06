import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
from rembg import remove, new_session
import os
CUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'cut')+'/'; os.makedirs(CUT,exist_ok=True)
_sess=None
def sess():
    global _sess
    if _sess is None: _sess=new_session('isnet-general-use')
    return _sess
def cutout(name,h,box,erode=0,fill_holes=False,thr=None):
    """Segment the region of original `h` and cache the RGBA result."""
    p=CUT+name+'.png'
    if os.path.exists(p): return Image.open(p).convert('RGBA')
    im=orig(h).crop(box)
    out=remove(im,session=sess(),alpha_matting=False).convert('RGBA')
    a=np.asarray(out.getchannel('A')).astype(np.float32)/255
    if thr is not None:
        a=smoothstep((a-thr)/(1-thr+1e-6)*1.0+0.0)
    if fill_holes:
        b=ndi.binary_fill_holes(a>0.5)
        a=np.maximum(a,b.astype(np.float32))
    if erode:
        a=cv2.erode(a,np.ones((erode,erode),np.uint8))
        a=cv2.GaussianBlur(a,(0,0),0.8)
    out.putalpha(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)))
    out.save(p); return out
