"""Author a small linear indirect-light field from the approved Tileworks bay dimensions.

Each strip describes one elevation. Red stores fill loss on the exposed plane,
green in a deep reveal. The renderer interpolates by the original mesh position.
"""
from pathlib import Path
import numpy as np
from PIL import Image

WIDTH, ROWS = 320, 32
fields = []

def ramp(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t*t*(3-2*t)

def grid(start, end, height):
    return np.linspace(start,end,WIDTH)[None,:], np.linspace(0,height,ROWS)[:,None]

def store(face, recess):
    pair = np.broadcast_arrays(face,recess)
    channels = [np.rint(np.clip(c,0,.65)*255).astype('uint8') for c in pair]
    fields.append(np.stack([*channels,np.zeros_like(channels[0])],axis=2))

def elevation(span, piers, openings, corners):
    u,h = grid(-span,span,6)
    nearest = np.min([np.abs(u-p) for p in piers],axis=0)
    reach = 1-ramp(.25,1.85,nearest)
    toe = 1-ramp(.05,1.25,h)
    cap = 1-ramp(4.8,5.65,h)
    face = reach*cap*toe*.26
    recess = reach*cap*(.46+.14*toe)
    for centre,half,base,head,rise,strength in openings:
        dist=np.abs(u-centre)/half
        lintel=head+rise*np.sqrt(np.maximum(0,1-dist**2))
        pocket=(1-ramp(.86,1.14,dist))*ramp(base-.22,base+.3,h)*(1-ramp(lintel-.04,lintel+.32,h))
        crown=ramp(lintel-1.1,lintel,h)
        recess=np.maximum(recess,strength*pocket*(.65+.35*crown))
    # Re-entrant corners get a broader falloff at low height.
    for pos in corners:
        reach=1-ramp(.3,2.1,np.abs(u-pos))
        face=np.maximum(face,reach*(.06+.09*toe)*cap)
        recess=np.maximum(recess,reach*(.26+.12*toe)*cap)
    store(face,recess)

def run(start, bays):
    piers, openings = [start], []
    for width,kind in bays:
        mid=start+width/2
        if kind=='vent':
            for c in ([mid-1.54,mid+1.54] if width>8 else [mid]):
                openings.append((c,1.34,2.6,4.82,0,.30))
        elif kind=='dock':
            openings.append((mid,1.86,1.42,3.54,0,.39))
        elif kind=='carriage':
            openings.append((mid,2.62,.56,3.7,.79,.44))
        start+=width
        piers.append(start)
    return piers,openings

pitch=(23.2-4.8-.48)/4
piers=[-28.8+i*4.8 for i in range(8)]+[5.04+i*pitch for i in range(1,5)]+[23.65,30]
arches=[(-26.4+i*4.8,1.81,1.12 if i in (1,4,5) else .68,3.19,.73,.40) for i in range(7)]
docks=[(5.04+(i+.5)*pitch,pitch/2-.38,1.37,4.04,0,.37) for i in range(4)]
elevation(30,piers,arches+docks,[-30,30])
east=run(-40,[(7,''),(8,'dock'),(8,'dock'),(7,''),(10,''),(8,'vent'),(8,''),(9,''),(7,'vent'),(8,'')])
elevation(40,*east,[-40,40])
south=run(-30,[(7,''),(8,''),(8,'vent'),(11,'carriage'),(9,''),(9,'vent'),(8,'')])
elevation(30,*south,[-30,30])
piers,vents=run(-40,[(9,''),(7,'vent'),(9,''),(10,'vent'),(8,''),(8,''),(10,'vent'),(9.78,'vent')])
for i in range(3):
    a=30.78+i*3.24
    vents.append(((a+min(a+3.24,40))/2,1.34 if i<2 else .99,2.36,4.64,0,.32))
elevation(40,piers,vents,[-40,40])

# Lane rows follow obstacle IDs 00, 01, 03, 04, 18 and 19. Both faces share their bearings.
for length,height in [(20,4.5),(20,4.5),(11,4),(11,4),(6,3),(6,3)]:
    u,h=grid(0,length,height)
    posts=np.linspace(0,length,round(length/5)+1)
    reach=1-ramp(.25,1.45,np.min([np.abs(u-p) for p in posts],axis=0))
    toe=1-ramp(.05,.9,h)
    under_cap=ramp(height-.9,height-.22,h)
    clear_top=1-ramp(height-.23,height-.16,h)
    face=.16*reach*toe*clear_top
    recess=(.29*reach+.12*toe+.18*under_cap)*clear_top
    if length<8:
        recess=np.maximum(recess,.25*ramp(.35,.75,np.minimum(u,length-u))*ramp(height-1.5,height-1.2,h)*(1-ramp(height-.75,height-.48,h)))
    store(face,recess)

# Atlas coordinates run from low to high in game Y; upload without an image Y flip.
out=Path(__file__).with_name('tileworks-shelter.png')
Image.fromarray(np.concatenate(fields,axis=0)).save(out)
print(out.name,Image.open(out).size)
