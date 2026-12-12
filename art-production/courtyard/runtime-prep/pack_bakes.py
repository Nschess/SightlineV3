"""Compress the baked colour swatches and band-limit the floor normal for player-height use."""
from pathlib import Path
import sys
from PIL import Image
import numpy as np

directory=Path(sys.argv[1])
with Image.open(directory/'brick-normal.png') as image:
    assert image.convert('RGB').getextrema()==((128,128),(128,128),(255,255)), 'Brick relief needs a normal map'
for name in ('ground','finish','brick','oak'):
    with Image.open(directory/(name+'-color.png')) as im:
        im.convert('RGB').save(directory/(name+'-color.jpg'),quality=93,subsampling=0,optimize=True)
for key,size in [('ground',512),('finish',256)]:
    normal=directory/(key+'-normal.png')
    with Image.open(normal) as source:
        rgb=np.asarray(source.convert('RGB').resize((size,size),Image.Resampling.BOX),dtype=np.float32)
    xyz=rgb/127.5-1
    xyz/=np.maximum(np.linalg.norm(xyz,axis=2,keepdims=True),1e-8)
    Image.fromarray(np.clip(np.rint((xyz+1)*127.5),0,255).astype(np.uint8)).save(normal)
