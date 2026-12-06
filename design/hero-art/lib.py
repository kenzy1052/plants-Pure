"""Compositing helpers for the art-directed hero recompositions."""
import os, tempfile
import numpy as np, cv2
from PIL import Image, ImageFilter, ImageDraw
from scipy import ndimage as ndi

SRC = os.environ.get('HERO_SRC', '/path/to/hero-originals')+'/'
SCR = tempfile.gettempdir() + '/hero-art-preview/'; os.makedirs(SCR, exist_ok=True)
_cache = {}
def orig(h):
    if h not in _cache:
        _cache[h] = Image.open(f'{SRC}{h}.png').convert('RGB')
    return _cache[h]

def smoothstep(x):
    x = np.clip(x, 0, 1); return x*x*(3-2*x)

def tile(h, box, feather=48, sides='ltrb', src=None, keep_top=None):
    """Crop with soft alpha edges (only on the requested sides)."""
    im = (src or orig(h)).crop(box).convert('RGBA')
    w, hh = im.size
    a = np.ones((hh, w), np.float32)
    ys = np.arange(hh)[:, None]; xs = np.arange(w)[None, :]
    f = float(feather)
    if 'l' in sides: a *= smoothstep(xs / f)
    if 'r' in sides: a *= smoothstep((w-1-xs) / f)
    if 't' in sides:
        ft = smoothstep(ys / f)
        if keep_top:
            k0, k1 = keep_top[0]-box[0], keep_top[1]-box[0]
            ft = np.repeat(ft, w, axis=1) if ft.shape[1]==1 else ft
            cols = np.zeros((1, w), np.float32); cols[:, max(0,k0):max(0,k1)] = 1
            cols = cv2.GaussianBlur(cols, (0,0), 25)
            ft = ft*(1-cols) + cols
        a *= ft
    if 'b' in sides: a *= smoothstep((hh-1-ys) / f)
    im.putalpha(Image.fromarray((a*255).astype(np.uint8)))
    return im

def resize(im, s):
    w, h = im.size
    return im.resize((max(1, round(w*s)), max(1, round(h*s))), Image.LANCZOS)

def paste(canvas, im, x, y, s=1.0, flip=False, opacity=1.0):
    """Alpha-composite RGBA im (scaled by s) with its top-left at (x, y) on RGBA canvas."""
    if s != 1.0: im = resize(im, s)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if opacity < 1.0:
        a = im.getchannel('A').point(lambda v: int(v*opacity)); im = im.copy(); im.putalpha(a)
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    layer.paste(im, (int(round(x)), int(round(y))))
    canvas.alpha_composite(layer)
    return im.size

def paste_anchor(canvas, im, ax, ay, s=1.0, anchor='bl', **kw):
    """Place so a given corner/centre anchor of the scaled image sits at (ax, ay)."""
    w, h = im.size; w, h = w*s, h*s
    x = {'l': ax, 'c': ax-w/2, 'r': ax-w}[anchor[1]]
    y = {'t': ay, 'c': ay-h/2, 'b': ay-h}[anchor[0]]
    return paste(canvas, im, x, y, s, **kw), (x, y, w, h)

def masked_fill(img, hole_boxes, small=8, sigma=5, iters=3):
    """Smooth low-res background of img with the hole boxes filled by normalized convolution.
    Returns float array at 1/small scale."""
    a = np.asarray(img.convert('RGB'), np.float32)
    H, W, _ = a.shape
    m = np.ones((H, W), np.float32)
    for (x0, y0, x1, y1) in hole_boxes:
        m[max(0, y0):y1, max(0, x0):x1] = 0
    sm = cv2.resize(a, (W//small, H//small), interpolation=cv2.INTER_AREA)
    mm = cv2.resize(m, (W//small, H//small), interpolation=cv2.INTER_AREA)
    mm = (mm > 0.98).astype(np.float32)
    out = sm.copy(); cur_m = mm.copy()
    s = sigma
    for _ in range(12):
        num = cv2.GaussianBlur(out*cur_m[..., None], (0, 0), s)
        den = cv2.GaussianBlur(cur_m, (0, 0), s)[..., None]
        filled = num/np.maximum(den, 1e-4)
        keep = (cur_m[..., None] > 0.5)
        out = np.where(keep, out, filled)
        cur_m = np.maximum(cur_m, (den[..., 0] > 0.05).astype(np.float32))
        s *= 1.5
        if cur_m.min() > 0.5: break
    return out

def grain(shape, amp=2.0, seed=1, soft=0.8):
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, shape[:2]).astype(np.float32)
    if soft: n = cv2.GaussianBlur(n, (0, 0), soft)
    return n*amp

def to_canvas(arr_low, size, blur=0, noise=1.4, seed=1):
    W, H = size
    a = cv2.resize(arr_low, (W, H), interpolation=cv2.INTER_CUBIC)
    if blur: a = cv2.GaussianBlur(a, (0, 0), blur)
    a = a + grain((H, W), noise, seed)[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert('RGBA')

def soft_shadow(canvas, cx, cy, w, h, strength=0.28, blur=None, color=(60, 50, 30)):
    """Elliptical contact shadow."""
    layer = Image.new('L', canvas.size, 0)
    d = ImageDraw.Draw(layer)
    d.ellipse((cx-w/2, cy-h/2, cx+w/2, cy+h/2), fill=int(255*strength))
    layer = layer.filter(ImageFilter.GaussianBlur(blur or h*0.45))
    col = Image.new('RGBA', canvas.size, color+(255,))
    col.putalpha(layer)
    canvas.alpha_composite(col)

def save(im, path, q=82):
    im.convert('RGB').save(path, 'WEBP', quality=q, method=6)

def debug_overlay(im, safe=None, dock=None):
    d = im.convert('RGB').copy(); dr = ImageDraw.Draw(d)
    if safe: dr.rectangle(safe, outline=(255, 0, 255), width=3)
    return d


def pad_left(im, n):
    """Extend an RGBA tile to the left by reflecting its first n columns (foliage/bokeh edges stay natural)."""
    if n <= 0: return im
    a = np.asarray(im)
    left = a[:, 1:n+1][:, ::-1]
    return Image.fromarray(np.concatenate([left, a], axis=1))

def pad_right(im, n):
    if n <= 0: return im
    a = np.asarray(im)
    right = a[:, -n-1:-1][:, ::-1]
    return Image.fromarray(np.concatenate([a, right], axis=1))

def extend_bottom(canvas, y_content, strip=24, gap=4, blur=6, seed=5):
    """Fill rows below y_content by stretching a strip just above it, so floors continue seamlessly."""
    W, H = canvas.size
    a = np.asarray(canvas.convert('RGB'), np.float32)
    if y_content >= H: return canvas
    last = a[y_content-gap-strip:y_content-gap]
    last = cv2.GaussianBlur(last, (0, 0), sigmaX=12, sigmaY=0.1)
    ext = cv2.resize(last, (W, H-y_content), interpolation=cv2.INTER_LINEAR)
    ext = cv2.GaussianBlur(ext, (0, 0), blur)
    ext = ext + grain((H-y_content, W), 1.3, seed)[..., None]
    out = a.copy(); out[y_content-gap:] = np.vstack([np.repeat(ext[:1], gap, axis=0), ext])[:H-y_content+gap]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).convert('RGBA')

def text_mask(img, boxes, sat=0.20, val=0.80, grow=5):
    hsv = np.asarray(img.convert('HSV'), np.float32)/255.0
    m = np.zeros(hsv.shape[:2], np.uint8)
    for (x0, y0, x1, y1) in boxes:
        sub = ((hsv[y0:y1, x0:x1, 1] > sat) | (hsv[y0:y1, x0:x1, 2] < val)).astype(np.uint8)
        m[y0:y1, x0:x1] = sub
    m = cv2.dilate(m, np.ones((grow*2+1, grow*2+1), np.uint8))
    return m

def inpaint(img, mask, r=7):
    a = cv2.cvtColor(np.asarray(img.convert('RGB')), cv2.COLOR_RGB2BGR)
    o = cv2.inpaint(a, mask*255, r, cv2.INPAINT_TELEA)
    return Image.fromarray(cv2.cvtColor(o, cv2.COLOR_BGR2RGB))


def ink_layer(orig_img, clean_img, box):
    """Multiplicative 'ink' of a text region: orig/clean (<=1). Applying it over any new background
    reproduces the lettering exactly while dropping the old backdrop."""
    x0,y0,x1,y1=box
    o=np.asarray(orig_img.convert('RGB').crop(box),np.float32)
    c=np.asarray(clean_img.convert('RGB').crop(box),np.float32)
    r=np.clip(o/np.maximum(c,1.0),0,1)
    r=np.where(r>0.975,1.0,r)
    return r  # HxWx3 float

def paste_ink(canvas, ratio, x, y, s):
    """Multiply canvas by the (scaled) ink ratio at (x, y)."""
    h,w,_=ratio.shape
    nw,nh=max(1,round(w*s)),max(1,round(h*s))
    r=cv2.resize(ratio,(nw,nh),interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_LANCZOS4)
    r=np.clip(r,0,1)
    a=np.asarray(canvas.convert('RGB'),np.float32)
    x=int(round(x)); y=int(round(y))
    X0,Y0=max(0,x),max(0,y); X1,Y1=min(a.shape[1],x+nw),min(a.shape[0],y+nh)
    if X1<=X0 or Y1<=Y0: return canvas
    sub=r[Y0-y:Y1-y, X0-x:X1-x]
    a[Y0:Y1,X0:X1]*=sub
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGBA')
