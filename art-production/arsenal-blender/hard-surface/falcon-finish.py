"""Original finish and wing artwork for the accepted Falcon A3 surface model.

Usage: python falcon-finish.py APPROVED_MAP_DIRECTORY OUTPUT_DIRECTORY
Inputs are the unmodified 54741bb first-person maps. No texture resampling at runtime.
"""
from hashlib import sha256
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE = {'albedo':'8a652ca2e8399c4e01d5dffce8af7f2d50fda74f9aedd684f3ad9357f2bff162',
        'finish':'94005f3c00b7dd2aab70929ec28db226e5058a1372634fe67b7ab60352b4424b'}


def wing_chart():
    # One broken-wing device and a short return, drawn in the aspect of its inset.
    # The narrow field bridges the two tines at gameplay distance.
    scale=8
    dims=(108,11)
    art=Image.new('RGB',(dims[0]*scale,dims[1]*scale),(79,84,78))
    brush=ImageDraw.Draw(art)
    def shape(points, color):
        brush.polygon([(round(x*scale),round(y*scale)) for x,y in points],fill=color)
    shape([(2,9.5),(9,1.3),(58,1.3),(66,3.6),(58,9.5)],(198,175,133))
    shape([(11,8.3),(23,2.4),(43,2.4),(37,4.4),(25,4.4),(18,8.3)],(57,78,77))
    shape([(22,8.3),(30,4.9),(36,4.9),(33,6.4),(42,6.4),(38,8.3)],(57,78,77))
    shape([(68,7.6),(75,3.1),(88,3.1),(82,4.8),(76,4.8),(71,7.6)],(159,126,85))
    return np.asarray(art.resize(dims,Image.Resampling.LANCZOS),float)


def color_and_finish(src,out):
    maps=[]
    for name in ('albedo','finish'):
        p=src/f'falconfp-{name}.png'
        if sha256(p.read_bytes()).hexdigest()!=BASE[name]:
            raise ValueError(f'Expected accepted 54741bb {name} atlas.')
        maps.append(np.asarray(Image.open(p).convert('RGB'),float).copy())
    color, packed=maps
    def tile(x,y,w,h):
        top=256-y-h
        return color[top:top+h,x:x+w],packed[top:top+h,x:x+w]

    # Recover the uninterrupted laminate using the corresponding original grain
    # on the stock. Keep low-frequency grain and the source's baked modulation.
    wood=Image.fromarray(color[256-140-35:256-140,170:248].astype('uint8'))
    for x,y,w,h in [(8,43,146,30),(8,7,146,28),(170,140,78,35),(170,98,78,35)]:
        c,f=tile(x,y,w,h)
        if x==8:
            clean=np.asarray(wood.resize((w,h),Image.Resampling.LANCZOS),float)
            # Both original side charts used the same inlay placement.
            mask=Image.new('L',(w,h))
            top=(h-18)//2
            ImageDraw.Draw(mask).rounded_rectangle((34,top-3,117,top+20),radius=4,fill=255)
            blend=np.asarray(mask.filter(ImageFilter.GaussianBlur(.85)),float)[:,:,None]/255
            c[:]=c*(1-blend)+(clean+5)*blend
        grain=c[:,:,0]-np.median(c[:,:,0])
        # Oiled wood keeps a warmer midtone and a softer grain contrast.
        c[:]=c*.84+[41,34,21]
        f[:,:,1]=np.clip(154-grain*.30,132,179)
        f[:,:,2]=0

    # The existing broad side planes retain all of their baked boundary detail.
    for chart in [(8,146,148,44),(8,196,148,50),(8,103,122,24),(170,209,78,37)]:
        c,f=tile(*chart)
        relief=c.mean(axis=2)-np.median(c.mean(axis=2))
        c[:]=c*.85+[45,47,45]
        f[:,:,1]=np.clip(152-relief*.8,120,177)
        f[:,:,2]=np.clip(15+np.maximum(0,relief)*.8,15,53)
    # Coating, polymer, exposed metal, rubber and the graphite inset. Existing
    # small shared swatches retain their UV coordinates and neutral normals.
    for x,rgb,rough,metal in [(36,(135,148,151),148,20),(60,(110,118,108),202,0),
                              (83,(159,166,168),111,92),(105,(78,79,72),220,0),
                              (126,(95,106,108),175,10)]:
        c,f=tile(x-3,132,6,6)
        c[:]=rgb; f[:,:,1]=rough; f[:,:,2]=metal

    # Spare top margin, separated from the weapon charts. The existing side
    # insert alone gets planar UVs here. Give the paint a dry, nonmetallic finish.
    chart=wing_chart()
    color[0:11,140:248]=chart
    pigment=np.clip((chart[:,:,0]-85)/113,0,1)
    packed[0:11,140:248,1]=178+23*pigment
    packed[0:11,140:248,2]=4*(1-pigment)
    for name,arr in zip(('albedo','finish'),maps):
        Image.fromarray(np.uint8(np.clip(arr,0,255).round())).save(out/f'falconfp-{name}.png')


if __name__=='__main__':
    color_and_finish(*(Path(arg) for arg in sys.argv[1:]))
