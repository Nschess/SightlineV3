"""Bake original Sightline compact and rifle game parts in Blender."""
import argparse
import math
from pathlib import Path
import sys

import bpy

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
import pipeline as p
from rollout_designs import COMPACT, DESIGNS, RIFLES

# Base sRGB, roughness, metallic and linear distance tint.
FINISHES={
    "graphite": ((.47,.48,.46),.78,.05,(.25,.26,.24)),
    "satin": ((.61,.63,.64),.46,.19,(.33,.35,.37)),
    "sage": ((.53,.59,.55),.68,.07,(.28,.33,.30)),
    "slate": ((.48,.53,.563),.59,.16,(.23,.27,.30)),
    "steel": ((.57,.61,.63),.49,.22,(.30,.33,.35)),
    "sand": ((.69,.60,.43),.75,.06,(.37,.30,.18)),
    "olive": ((.64,.67,.48),.74,.04,(.34,.37,.22)),
    "oxide": ((.44,.462,.45),.66,.16,(.20,.22,.21)),
    "blue": ((.51,.61,.66),.63,.10,(.23,.31,.37)),
    "teal": ((.49,.63,.60),.66,.10,(.22,.34,.32)),
    "walnut": ((.59,.38,.22),.77,.015,(.34,.19,.10)),
}
PATTERNS={
    "plain": [],
    "handset": [],
    "action": [(x,.45,.022,.36,.032) for x in (.16,.22,.76,.81,.86,.91)],
    "cheek": [(.34,.65,.37,.12,-.060)],
    "upper": [(.30,.61,.26,.16,-.05),(.79,.49,.09,.15,.022)],
    "serrated": [(x,.49,.028,.37,.018) for x in (.22,.28,.34,.68,.74,.80,.86)],
    "vents": [(x,.52,.050,.27,.036) for x in (.18,.31,.44,.57,.70,.83)],
    "louvres": [(x,.58,.123,.18,-.049) for x in (.22,.46,.70)],
    "bracket": [(.31,.50,.24,.23,.060),(.76,.64,.079,.18,.025)],
    "rail": [(.50,.62,.42,.15,.032),(.75,.31,.11,.115,-.057)],
    "sweep": [(.52,.50,.36,.18,-.055)],
    "stipple": [(.36,.50,.22,.23,.03),(.65,.50,.22,.23,-.02)],
}


def mix(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))


def mask(n,a,b,edge):
    return max(0,min(1,(n-a)/edge,(b-n)/edge))


def relief_uv(style):
    for u,v,w,h,rake in PATTERNS[style]:
        yield [(u-w/2,v-h/2),(u+w/2,v-h/2),
               (u+w/2+rake,v+h/2),(u-w/2+rake,v+h/2)]


def build_part(key,row,index):
    part,width,tone,outline,style,*holes=row
    label=key+"_"+part
    outline=[(z*.001,y*.001) for z,y in outline]
    hole_loops=[[(z*.001,y*.001) for z,y in hole] for hole in holes]
    half=width*.001
    taper={
        "hawk_core": lambda z,y: half*(.78+.22*mask(y,-.155,.029,.034)),
        "hawk_slide": lambda z,y: half*(.76+.24*mask(y,.007,.065,.016)),
        "falcon_core": lambda z,y: half*(.75+.25*mask(y,-.044,.069,.029)),
        "falcon_stock": lambda z,y: half*(.70+.30*mask(z,.076,.463,.11)),
        "falcon_fore": lambda z,y: half*(.74+.26*mask(z,-.464,-.104,.082)),
        "needle_core": lambda z,y: half*(.71+.29*mask(y,-.110,.077,.049)),
        "needle_fore": lambda z,y: half*(.78+.22*mask(y,-.046,.053,.035)),
    }.get(label,half)
    low=p.shell(label,outline,taper,hole_loops)
    high=p.copy(low,label+"_bake_source")
    z0,y0=map(min,zip(*outline))
    z1,y1=map(max,zip(*outline))
    for slot in relief_uv(style):
        cut=[(z0+z*(z1-z0),y0+y*(y1-y0)) for z,y in slot]
        # Place the bake recess against the local wall so the tapered end
        # receives the same clean relief as the wider center of the shell.
        at_z,at_y=(sum(point[axis] for point in cut)/len(cut) for axis in range(2))
        wall=taper(at_z,at_y) if callable(taper) else half
        p.recess(high,cut,.0033,[-wall-.0013,wall+.0013])
    standard=.0012 if part=="guard" else .0017 if part=="slide" or width<=20 else .0024
    bevel={"hawk_core":.0028,"hawk_slide":.0036,"falcon_core":.0033,
           "falcon_stock":.0032,"falcon_fore":.004,"needle_core":.0038,
           "needle_fore":.0032}.get(label,standard)
    p.bevel(low,bevel,2)
    p.bevel(high,bevel,3)
    color,rough,metal,world=FINISHES[tone]
    return low,high,p.uv_project(low,index*170,world),(color,rough,metal,style,tone,part)


def painter(spec):
    def paint(name,face,u,v):
        base,rough,metal,style,tone,part=spec[name]
        is_side=face in (0,1)
        if is_side:
            highlight=mask(v,.78,.92,.06)*mask(u,.05,.95,.06)
            keyline=mask(v,.195,.219,.012)*mask(u,.12,.83,.08)
            base=mix(base,(.77,.79,.74),.15*highlight)
            base=mix(base,(.36,.388,.35),.26*keyline)
            paint_mask=0
            for x,y,w,h,rake in PATTERNS[style]:
                lean=rake*(v-y+h/2)/h
                paint_mask=max(paint_mask,mask(u-lean,x-w/2-.006,x+w/2+.006,.012)
                               *mask(v,y-h/2-.006,y+h/2+.006,.023))
            dip=.68 if style in ("vents","louvres","serrated") else .42
            base=mix(base,(.19,.222,.22),dip*paint_mask)
            rough+=.09*paint_mask-.08*highlight
            if style=="handset":
                # One fitted rubber inset follows the grip's rake.
                grip=mask(u+.24*v,.77,.98,.035)*mask(v,.075,.55,.075)
                grain=.014*math.sin((u+v*.29)*275)*math.sin(v*151)
                base=mix(base,(.28+grain,.295+grain,.288+grain),grip*.92)
                rough+=grip*.15
            if style in ("upper","cheek","action"):
                facet=mask(v,.60,.90,.09)*mask(u,.06,.94,.06)
                base=mix(base,(.71,.73,.72),facet*.29)
                rough-=facet*.06
            if part=="core" and style in ("rail","bracket","sweep"):
                n=u if face==1 else 1-u
                stripe=mask(n,.71,.744,.007)*mask(v,.715,.766,.014)
                base=mix(base,(.80,.68,.38),.71*stripe)
        else:
            base=mix(base,(.22,.245,.222),.19)
        if tone=="walnut":
            grain=.032*math.sin(v*105+1.55*math.sin(u*9))+.011*math.sin(v*250+u*8)
            base=tuple(c+grain*(1,.62,.36)[i] for i,c in enumerate(base))
        else:
            grain=.004*math.sin((u+v)*463)*math.sin((v-u*.54)*421)
            base=tuple(c+grain for c in base)
        return base,rough,metal
    return paint


def author(key,out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.scene.unit_settings.system="METRIC"
    material=bpy.data.materials.new(key.title()+" | authored atlas")
    material.use_nodes=True
    rows=[build_part(key,row,i) for i,row in enumerate(DESIGNS[key])]
    lows,highs,tiles,spec=map(list,zip(*rows))
    for obj in [*lows,*highs]:
        obj.data.materials.append(material)
    normal=p.image("normal",True,(.5,.5,1,1))
    ao=p.image("contact",True,(1,1,1,1))
    p.bake(lows,highs,material,normal,ao)
    atlas={obj.name:tile for obj,tile in zip(lows,tiles)}
    paint=painter({obj.name:entry for obj,entry in zip(lows,spec)})
    color,packed=p.finish((normal,ao),atlas,paint)
    p.export(out/key,key,lows,highs,material,color,packed,normal,ao)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",required=True,type=Path)
    parser.add_argument("--batch",required=True,choices=["compact","rifles","all",*DESIGNS])
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    p.SIZE=256
    batches={"compact":COMPACT,"rifles":RIFLES,"all":COMPACT+RIFLES}
    for key in batches.get(args.batch,[args.batch]):
        author(key,args.out)


if __name__=="__main__":
    main()
