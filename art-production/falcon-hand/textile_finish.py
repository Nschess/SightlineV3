"""Restyle the original sewn UV charts of the accepted character, offline.

Run: python textile_finish.py STAGE5.glb OUTPUT.glb
The two generated PNGs alongside OUTPUT are editable sRGB and linear ORM maps.
"""
import io
import json
import struct
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

BASE = "378327659f8db780de655130b7929a43d7b4c855179dc7aaaa9998c3922f1632"
TAU = np.pi * 2


def finish(color, orm):
    # Use the artist's original bottom-up 512px chart layout.
    rgb = np.array(color, dtype=float)[::-1]
    response = np.array(orm, dtype=float)[::-1]
    assert rgb.shape == response.shape == (512, 512, 3)

    def chart(x, y, w, h):
        yy, xx = np.mgrid[:h, :w]
        return (rgb[y:y+h, x:x+w], response[y:y+h, x:x+w, 1],
                (xx - 3.5)/(w-8), (yy - 3.5)/(h-8))

    def bell(distance, width):
        return np.exp(-(distance/width)**2)

    def pleat(distance, width):
        # The darker underturn is narrow; the cloth crown rolls out gradually.
        return 12*bell(distance-width, 1.7*width) - 23*bell(distance, .68*width)

    def stitches(distance, along, width, pitch):
        dash = np.clip(.6 + 1.35*np.cos(TAU*along/pitch), 0, 1)
        return bell(distance, width)*dash

    cloth, rough, u, v = chart(256, 0, 256, 256)
    cloth += [25, 28, 24]
    # Unequal, interrupted folds under the gathered wrist. Wrap the circumferential
    # field smoothly across the existing back seam; avoid painted rings.
    for level, centre, span, rise, width in [
            (.19, .16, .22, .085, .029), (.31, .83, .19, -.10, .024),
            (.52, .37, .24, .12, .035), (.67, .91, .18, -.083, .030),
            (.84, .58, .25, .105, .022)]:
        angle = TAU*(u-centre)
        envelope = np.exp(-(np.sin(angle/2)/(np.pi*span))**2)
        d = v-level-rise*np.sin(angle)
        cloth += (envelope*pleat(d,width))[...,None]
    seam = (u-.68+.018*np.sin(v*3.5))*248
    cloth += (-7*bell(seam,3.5)+8*stitches(seam-2,v*248,1,8))[...,None]

    palm, rough, u, v = chart(0, 0, 256, 256)
    # A doubled palm heel with a curved flat-felled edge; leave the finger joints clear.
    palm += [22,26,22]
    edge = (v-(.26+.18*u+.046*np.sin(TAU*(u+.04))))*248
    heel = np.clip(.5-edge/6,0,1)
    palm += heel[...,None]*[4,-4,-8]
    palm += (pleat(edge,2.0)*.68+15*stitches(edge-4,u*248,.95,7.8))[...,None]
    rough += 5-heel*15

    for row in range(4):
        for col in range(4):
            pad, rough, u, v = chart(128*col,320+48*row,128,48)
            if not pad.any():
                continue
            suede = np.mean(pad[:,:,0]-pad[:,:,2]) > 10
            # Keep each existing cap and stitched perimeter. A restrained crown
            # and burnished nap separate the working pads from the knitted body.
            crown = np.clip(1-(2*u-1)**4,0,1)*np.clip(1-(2*v-1)**2,0,1)
            pad += [10,10,5] if suede else [14,17,15]
            pad += (10*crown-4)[...,None]
            rough += (6 if suede else -9)-13*crown

    elastic, rough, u, v = chart(0,256,128,64)
    elastic += [34,37,31]
    rib = np.cos(TAU*u*24)
    elastic += (6*rib+2*np.cos(TAU*v*12))[...,None]
    rough += 10
    for offset in (0,128,256):
        band, rough, u, v = chart(offset,256,128,64)
        if offset:
            band += [18,21,14]
        # Continuous folded selvages with sparse lock stitches and a soft edge roll.
        for edge in (.14,.86):
            d = (v-edge)*56
            band += (-13*bell(d,1.55)+23*stitches(d,u*120,.91,6.5))[...,None]
    return tuple(Image.fromarray(np.uint8(np.clip(a[::-1],0,255).round()))
                 for a in (rgb,response))


def firing_arm_maps(atlas, target):
    # Reuse the accepted firing arm's UV transfer and panel placement.
    def crop(bounds, size):
        return atlas.crop(bounds).resize(size, Image.Resampling.LANCZOS)

    sleeve = crop((260,260,508,508),(256,256))
    sleeve.paste(crop((132,196,252,252),(256,36)),(0,0))
    glove = crop((4,260,252,508),(128,128))
    pad = crop((4,53,124,91),(90,60))
    mask = Image.new('L',pad.size)
    ImageDraw.Draw(mask).rounded_rectangle((1,1,88,58),radius=16,fill=255)
    glove.paste(pad,(19,40),mask)
    sleeve.save(target/'falcon-field-sleeve.png')
    glove.save(target/'falcon-field-glove.png')


def apply(source, output):
    data = source.read_bytes()
    if sha256(data).hexdigest() != BASE:
        raise ValueError("Expected the approved Stage 5 character GLB")
    length = struct.unpack_from('<I',data,12)[0]
    doc = json.loads(data[20:20+length])
    binary = data[28+length:]
    views = doc['bufferViews']
    chunks = [binary[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']] for v in views]
    names = ['field-textile-color','field-textile-orm']
    indices = [next(i['bufferView'] for i in doc['images'] if i['name']==name) for name in names]
    maps = finish(*(Image.open(io.BytesIO(chunks[i])) for i in indices))
    for name,index,im in zip(names,indices,maps):
        path = output.parent/(name+'.png')
        im.save(path)
        chunks[index] = path.read_bytes()
    firing_arm_maps(maps[0], output.parent)
    packed = bytearray()
    for view,chunk in zip(views,chunks):
        packed.extend(bytes(-len(packed)%4))
        view.update(byteOffset=len(packed),byteLength=len(chunk))
        packed.extend(chunk)
    doc['buffers'][0]['byteLength']=len(packed)
    packed.extend(bytes(-len(packed)%4))
    header=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode('utf-8')
    header+=b' '*(-len(header)%4)
    output.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(packed),len(header),0x4e4f534a)
                       +header+struct.pack('<I4s',len(packed),b'BIN\0')+packed)


if __name__ == '__main__':
    apply(*(Path(p) for p in sys.argv[1:]))
