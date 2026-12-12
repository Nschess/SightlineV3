"""Stage 8.2. Run at the repository root against the protected Stage 8 maps."""
from pathlib import Path
from io import BytesIO
import subprocess
import numpy as np
from PIL import Image

assets = Path("AndroidProject/app/src/main/assets")


def source(name):
    path = assets / "www/arsenal-maps" / f"falconfp-{name}.png"
    png = subprocess.check_output(["git", "show", "e6f72eb:" + path.as_posix()])
    return np.array(Image.open(BytesIO(png)), dtype=float)


color = source("albedo")
finish = source("finish")


def coat(x, y, width, height, base, roughness, metalness):
    """Retain the authored relief and warm wing paint on each UV island."""
    rows = slice(256-y-height, 256-y)
    cols = slice(x, x+width)
    c = color[rows, cols]
    f = finish[rows, cols]
    unpainted = c[:, :, 0] <= c[:, :, 2] + 6
    relief = c.mean(axis=2)
    relief -= np.median(relief[unpainted])
    c[unpainted] = base + relief[unpainted, None] * .86
    f[:, :, 1][unpainted] = roughness - .65 * relief[unpainted]
    f[:, :, 2][unpainted] = metalness


# Blue-gray satin sides, a graphite top and a quieter lower return.
for chart in [(8,146,148,44), (8,196,148,50)]:
    coat(*chart, [139,155,161], 146, 29)
coat(8,103,122,24, [97,112,119], 178, 15)
coat(170,209,78,37, [115,126,128], 183, 14)

# Existing shared swatches. Keep the accent steel distinct from dark insets.
for x, rgb, rough, metal in [
    (36, [160,169,170], 136, 36),
    (60, [125,126,112], 206, 0),
    (83, [181,181,172], 123, 84),
    (126, [111,125,127], 184, 12),
]:
    color[118:124,x-3:x+3] = rgb
    finish[118:124,x-3:x+3,1:] = rough,metal

# Retain the wood grain. Lift the midtones where the glove meets the laminate.
for x,y,w,h in [(8,43,146,30),(8,7,146,28),(170,140,78,35),(170,98,78,35)]:
    region = np.s_[256-y-h:256-y,x:x+w]
    color[region] += [17,17,10]
    finish[region][:,:,1] += 12

for name, pixels in [('albedo',color),('finish',finish)]:
    image = Image.fromarray(np.uint8(np.clip(pixels,0,255).round()))
    for tree in ('www','phone-host'):
        image.save(assets/tree/'arsenal-maps'/f'falconfp-{name}.png')
