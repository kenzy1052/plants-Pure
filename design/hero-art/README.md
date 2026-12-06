# Hero art pipeline

Regenerates the 24 banners in `src/assets/hero/carousel/` (`hero-{1..4}-{340,640,720,1024,1280,1530}.webp`)
from the four supplied hero PNGs (`h1.png`..`h4.png`). Every banner is a recomposition of the supplied
photography (cut, moved, scaled, feathered); the printed text is carried over pixel-for-pixel, not redrawn
and not generated.

    pip install numpy opencv-python pillow scipy rembg onnxruntime
    HERO_SRC=/path/to/folder-with-h1-h4-png HERO_OUT=./out python3 cutouts.py   # one-off, caches cut-outs in ./cut
    HERO_SRC=... HERO_OUT=./out python3 build_all.py

Then copy `out/hero-*.webp` into `src/assets/hero/carousel/`. Not part of the app build.
