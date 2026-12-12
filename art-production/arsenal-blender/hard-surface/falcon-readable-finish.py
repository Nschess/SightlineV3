"""Paint Falcon's near-view finish from the approved Stage 7 atlases. Run at repository root."""
from pathlib import Path
from io import BytesIO
import subprocess
import numpy as np
from PIL import Image, ImageDraw

assets = Path("AndroidProject/app/src/main/assets")
maps = assets / "www/arsenal-maps"
def original(name):
    path = (maps / f"falconfp-{name}.png").as_posix()
    data = subprocess.check_output(["git", "show", "7b35da2:" + path])
    return np.array(Image.open(BytesIO(data)), dtype=float)

color, finish = original("albedo"), original("finish")
# Carry a single swept, notched wing across the broad receiver side planes.
# Author in normalized chart coordinates so both faces retain the same design.
def mask(w, h, points):
    m = Image.new("L", (w*4,h*4))
    ImageDraw.Draw(m).polygon([(int(x*w*4),int(y*h*4)) for x,y in points], fill=255)
    return np.asarray(m.resize((w,h), Image.Resampling.LANCZOS))[:,:,None]/255

for x,y,w,h in [(8,146,148,44),(8,196,148,50)]:
    sl = np.s_[256-y-h:256-y,x:x+w]
    c, f = color[sl], finish[sl]
    relief = c.mean(axis=2,keepdims=True)-c.mean()
    c[:] = c*.83 + [1,7,9]
    f[:,:,1] = np.clip(169-relief[:,:,0]*.6,125,185)
    wing = mask(w,h,[(.13,.68),(.43,.22),(.86,.22),(.69,.40),(.49,.40),(.30,.65),(.52,.50),(.43,.65),(.25,.76)])
    # Deep, open feather breaks cross the portion visible above the raised inset.
    for start in (.34,.51):
        cut = mask(w,h,[(start,.15),(start+.095,.15),(start-.035,.78),(start-.082,.78)])
        wing *= 1-cut
    c[:] = c*(1-wing) + (np.array([204,189,151])+relief*.35)*wing
    f[:,:,1:3] = f[:,:,1:3]*(1-wing) + np.array([184,3])*wing

# Quieten the existing laminate while keeping grain and its edge modulation.
for x,y,w,h in [(8,43,146,30),(8,7,146,28),(170,140,78,35),(170,98,78,35)]:
    c=color[256-y-h:256-y,x:x+w]
    c[:]=np.median(c,axis=(0,1))*.50+c*.50+[-8,-2,2]
# Exposed steel catches a tighter highlight than the satin painted planes.
color[118:124,80:86]=[166,171,169]
finish[118:124,80:86,1:3]=[99,118]
for name,a in [('albedo',color),('finish',finish)]:
    im=Image.fromarray(np.uint8(np.clip(a,0,255).round()))
    for tree in ('www','phone-host'):
        im.save(assets/tree/'arsenal-maps'/f'falconfp-{name}.png')
