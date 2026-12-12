"""Original Sightline Mistral visual recipe for the hard-surface pilot."""
import argparse
import math
from pathlib import Path
import sys

import bpy

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from pipeline import bake, bevel, copy, export, finish, image, recess, shell, uv_project

RECEIVER=[
    (-.174,.036),(-.157,.051),(-.095,.052),(-.071,.051),
    (.083,.051),(.113,.046),(.157,.034),(.168,.025),(.162,-.011),
    (.139,-.018),(.086,-.033),(.006,-.040),(-.087,-.039),
    (-.112,-.032),(-.151,-.027),(-.173,-.018)
]
FORE=[
    (-.467,.028),(-.447,.046),(-.399,.052),(-.315,.052),(-.271,.046),
    (-.240,.048),(-.192,.051),(-.160,.045),(-.148,.026),
    (-.160,-.019),(-.189,-.027),(-.370,-.030),(-.434,-.023),(-.457,-.012)
]
STOCK=[
    (.136,.032),(.184,.043),(.293,.040),(.376,.034),(.460,.023),
    (.473,.012),(.473,-.087),(.456,-.101),(.388,-.109),
    (.338,-.090),(.307,-.067),(.249,-.059),(.217,-.050),(.168,-.028),(.136,-.017)
]
STOCK_OPENING=[(.196,.015),(.264,.019),(.335,.015),(.364,.004),(.373,-.034),
               (.350,-.045),(.299,-.049),(.255,-.038),(.215,-.023),(.196,-.010)]
CHEEK=[(-.110,.027),(-.089,.037),(.018,.036),(.041,.028),(.032,.011),(-.086,.011)]
LOWER_SCALLOP=[(-.109,-.025),(-.082,-.017),(.033,-.016),(.054,-.008),
               (.082,-.009),(.056,-.023),(.032,-.027)]
VENTS=[-.422,-.391,-.360,-.329,-.298,-.267,-.236]
GLYPHS={
    "M":("10001","11011","10101","10001","10001"),
    "I":("111","010","010","010","111"),
    "S":("111","100","111","001","111"),
    "T":("111","010","010","010","010"),
    "R":("110","101","110","101","101"),
    "A":("010","101","111","101","101"),
    "L":("100","100","100","100","111"),
}


def lettering(u,v):
    row=4-int(v)
    if row not in range(5) or u<0:
        return 0
    i=int(u)
    for key in "MISTRAL":
        glyph=GLYPHS[key][row]
        if i<len(glyph):
            return int(glyph[i])
        i-=len(glyph)+1
        if i<0:
            return 0
    return 0


def mask(x,lo,hi,fade):
    return max(0,min(1,(x-lo)/fade,(hi-x)/fade))


def blend(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))


def paint(name,face,u,v):
    side=face in (0,1)
    if name=="mistral_receiver":
        base=(.62,.675,.478) if side else (.54,.597,.449)
        rough,metal=.61,.11
        channel=mask(u,.23,.65,.025)*mask(v,.55,.84,.032) if side else 0
        inset=mask(u,.22+.12*v,.71,.070)*mask(v,.14,.33,.07) if side else 0
        base=blend(base,(.32,.38,.28),.80*channel)
        base=blend(base,(.43,.50,.34),.44*inset)
        edge=mask(u,.14,.83,.10)*mask(v,.855,.885,.014) if side else 0
        base=blend(base,(.72,.76,.57),.48*edge)
        direct=u if face==1 else 1-u
        stamp=lettering((direct-.435)*185,(v-.748)*49) if side else 0
        base=blend(base,(.80,.81,.66),.86*stamp)
        pin=mask(direct,.62,.641,.007)*mask(v,.635,.721,.03) if side else 0
        base=blend(base,(.70,.50,.21),.64*pin)
        rough-=.12*edge
    elif name=="mistral_fore":
        base=(.441,.495,.494) if side else (.362,.420,.430)
        rough,metal=.62,.20
        z=-.467+u*.319
        coordinate=z-.015*(v-.48)
        slots=sum(mask(coordinate,x-.009,x+.008,.003) for x in VENTS)
        cavity=slots*mask(v,.260,.681,.07) if side else 0
        base=blend(base,(.172,.205,.206),.87*cavity)
        belt=mask(v,.638,.709,.024)*mask(u,.09,.84,.055) if side else 0
        base=blend(base,(.55,.597,.524),.71*belt)
        band=mask(u,.872,.958,.023)*mask(v,.32,.52,.035) if side else 0
        base=blend(base,(.55,.53,.37),.57*band)
        rough+=.16*cavity-.15*belt
    else:
        base=(.54,.598,.407) if side else (.448,.503,.375)
        rough,metal=.79,.015
        seam=mask(u,.72,.90,.025)*mask(v,.860,.904,.02) if side else 0
        base=blend(base,(.64,.683,.48),.65*seam)
        if side:
            patch=mask(u,.61,.98,.05)*mask(v,.23,.78,.06)
            base=blend(base,(.40,.453,.307),.47*patch)
            rough+=.10*patch
    grain=.004*math.sin((u+v*.71)*641)*math.sin((v-u*.68)*673)
    return tuple(c+grain for c in base),rough,metal


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    material=bpy.data.materials.new("Mistral | mineral green, slate and rubber")
    material.use_nodes=True
    r=shell("mistral_receiver",RECEIVER,lambda z,y:.0278-.0032*max(0,y-.029)/.028)
    f=shell("mistral_fore",FORE,lambda z,y:.0298-.0040*max(0,y-.024)/.038)
    s=shell("mistral_stock",STOCK,lambda z,y:.0242-.0049*max(0,.278-z)/.15,[STOCK_OPENING])
    lows=[r,f,s]
    high=[copy(obj,obj.name+"_bake_source") for obj in lows]
    recess(high[0],CHEEK,.010,[-.033,.033])
    recess(high[0],LOWER_SCALLOP,.009,[-.033,.033])
    for z in VENTS:
        vent=[(z-.012,-.009),(z-.006,.025),(z+.011,.025),(z+.004,-.009),(z-.002,-.012)]
        recess(high[1],vent,.010,[-.034,.034])
    for y in (-.073,-.059,-.045,-.031,-.017):
        mark=[(.413,y-.004),(.423,y-.002),(.456,y),(.462,y-.005),(.420,y-.007)]
        recess(high[2],mark,.007,[-.030,.030])

    atlas={}
    for i,(low,source,palette) in enumerate(zip(lows,high,[(.32,.387,.253),(.17,.216,.18),(.25,.31,.19)])):
        bevel(low,.0022 if i==1 else .0027,2)
        bevel(source,.0019 if i==1 else .0023,3)
        low.data.materials.append(material)
        source.data.materials.append(material)
        atlas[low.name]=uv_project(low,i*170,palette)
    bpy.context.scene.unit_settings.system="METRIC"
    normal=image("normal",True,(.5,.5,1,1))
    ao=image("contact",True,(1,1,1,1))
    bake(lows,high,material,normal,ao)
    color,maps=finish((normal,ao),atlas,paint)
    export(args.out,"mistral",lows,high,material,color,maps,normal,ao)


if __name__=="__main__":
    main()
