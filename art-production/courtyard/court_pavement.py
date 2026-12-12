"""Build the Tileworks pavement on the existing floor in Tileworks-court-wall-study.blend."""
from pathlib import Path

import bpy
import numpy as np

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name == 'Tileworks-court-wall-study.blend'
floor = bpy.data.objects['Playable paving']
assert floor.active_material.name == 'Courtyard / flags' and len(floor.data.polygons) == 1

def paver_map():
    """One periodic 2.32 m sample of an original double-length, single-width clinker bond."""
    size, cells = 512, 16
    row, col = (np.indices((size, size), dtype=np.float32) + .5) * (cells/size)
    x, y = np.floor(col).astype(int), np.floor(row).astype(int)
    fx, fy = col-x, row-y
    phase = (x-y) % 4
    # Locate both halves in their parent brick for a continuous face and a stable firing tone.
    u = np.where(phase==1, fx+1, fx)
    v = np.where(phase==2, fy+1, fy)
    edge = np.where(phase<2, np.minimum.reduce([u,2-u,fy,1-fy]),
                    np.minimum.reduce([fx,1-fx,v,2-v]))
    face = np.clip((edge-.015)/.047,0,1)
    palette = np.random.default_rng(945).uniform(.08,.92,(cells,cells))
    tone = palette[(y-(phase==2))%cells, (x-(phase==1))%cells]
    rng = np.random.default_rng(718)
    pixels = np.stack([face, tone, np.clip(rng.normal(.5,.13,(size,size)),0,1),
                       np.ones_like(face)],axis=-1).astype(np.float32)
    image = bpy.data.images.new('Tileworks | clinker bond, tone and tooth',size,size,alpha=False)
    image.colorspace_settings.name='Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image


material = bpy.data.materials.new('Tileworks | dispatch pavement')
material.use_nodes = True
material.asset_mark()
material.asset_data.description = 'Cast concrete yard, fired-clay receiving apron and flush stone courses. Metre coordinates.'
tree = material.node_tree
tree.nodes.clear()

def node(kind, label, x, y):
    n = tree.nodes.new(kind)
    n.label = label
    n.location = (x,y)
    return n

def feed(socket, value):
    if isinstance(value,bpy.types.NodeSocket):
        tree.links.new(value,socket)
    else:
        socket.default_value=value

def calc(label, op, a, b, x, y):
    n=node('ShaderNodeMath',label,x,y)
    n.operation=op
    feed(n.inputs[0],a)
    feed(n.inputs[1],b)
    return n.outputs[0]

def mix(label,factor,a,b,x,y):
    n=node('ShaderNodeMixRGB',label,x,y)
    for pin,val in zip(n.inputs,(factor,a,b)):
        feed(pin,val)
    return n.outputs[0]

def mapping(label,op,a,b,x,y):
    n=node('ShaderNodeVectorMath',label,x,y)
    n.operation=op
    feed(n.inputs[0],a)
    feed(n.inputs[1],b)
    return n.outputs[0]

def tone(label, value, low, high, x,y, stops=(0,1)):
    n=node('ShaderNodeValToRGB',label,x,y)
    for e,color,position in zip(n.color_ramp.elements,(low,high),stops):
        e.position=position
        e.color=(*color,1)
    feed(n.inputs[0],value)
    return n.outputs['Color']

def noise(label, coords, scale, detail, x,y):
    n=node('ShaderNodeTexNoise',label,x,y)
    feed(n.inputs[0],coords)
    n.inputs['Scale'].default_value=scale
    n.inputs['Detail'].default_value=detail
    return n.outputs['Fac']

def bond(label,coords,width,height,joint,offset,colors,x,y):
    n=node('ShaderNodeTexBrick',label,x,y)
    n.offset=offset
    feed(n.inputs['Vector'],coords)
    for key,val in [('Scale',1),('Brick Width',width),('Row Height',height),
                    ('Mortar Size',joint),('Mortar Smooth',.75)]:
        feed(n.inputs[key],val)
    for key,val in zip(('Color1','Color2','Mortar'),colors):
        feed(n.inputs[key],(*val,1))
    return n.outputs['Color'],n.outputs['Fac']


coords=node('ShaderNodeTexCoord','Floor-local metres',-2400,450).outputs['Object']
axes=node('ShaderNodeSeparateXYZ','Dispatch court axes',-2150,-700)
feed(axes.inputs[0],coords)
x,y=axes.outputs['X'],axes.outputs['Y']
# Align transverse pour joints with the hall's 4.8 m bearing grid.
offset=mapping('Offset joint grid to hall bearings','ADD',coords,(28.8,0,0),-2150,950)
slabs,joint=bond('4.8 × 3.2 m cast panels',offset,4.8,3.2,.014,0,
                 ((.275,.262,.238),(.38,.355,.310),(.10,.093,.08)),-1880,1060)
broad=noise('Cement paste and trowel variation',coords,1.15,3,-1880,720)
aggregate=noise('Sand and exposed aggregate',coords,44,2,-1880,450)
mineral=tone('Warm-grey mineral variation',broad,(.165,.17,.155),(.44,.407,.337),-1600,730,(.25,.75))
# Multiply the mineral variation over the cast panels to keep their saw cuts intact.
paste=mix('Cement finish over pour joints',.54,slabs,mineral,-1310,960)
paste.node.blend_type='MULTIPLY'
flecks=tone('Low contrast aggregate',aggregate,(.155,.151,.138),(.42,.40,.344),-1600,420,(.27,.73))
concrete=mix('Cast yard surface',.25,paste,flecks,-1050,1020)

rot=node('ShaderNodeVectorRotate','Diagonal brick bond',-2130,180)
rot.rotation_type='Z_AXIS'
feed(rot.inputs['Vector'],coords)
rot.inputs['Angle'].default_value=.7853981634
uv=mapping('2.32 m repeat','MULTIPLY',rot.outputs[0],(1/2.32,1/2.32,1),-1890,150)
tile=node('ShaderNodeTexImage','One reusable packed 512 px swatch',-1620,140)
tile.image=paver_map()
feed(tile.inputs[0],uv)
channels=node('ShaderNodeSeparateColor','Face / firing tone / ceramic tooth',-1350,170)
feed(channels.inputs[0],tile.outputs['Color'])
fire=tone('Iron-brown vitrified clay',channels.outputs[1],(.17,.106,.071),(.27,.172,.105),-1070,270)
clinker=mix('Sand-filled paver joints',channels.outputs[0],(.125,.11,.083,1),fire,-800,310)

# Signed distances lay out an L-shaped apron. The packing floor projects two pours farther
# into the yard; the shorter leg turns under the west drying gallery.
north=calc('Hall work apron','SUBTRACT',y,32.0,-1890,-540)
packing=calc('Packing depth','SUBTRACT',y,25.6,-1890,-730)
start=calc('Hall / packing seam','SUBTRACT',x,4.8,-1890,-920)
dock=calc('Packing work apron','MINIMUM',packing,start,-1620,-690)
run=calc('North works','MAXIMUM',north,dock,-1370,-560)
end=calc('East packing return','SUBTRACT',23.65,x,-1620,-900)
front=calc('Stop at end of masonry','MINIMUM',run,end,-1100,-620)
west=calc('West apron depth','SUBTRACT',-25.2,x,-1620,-1110)
turn=calc('West gallery end','SUBTRACT',y,30.78,-1620,-1320)
leg=calc('Drying gallery return','MINIMUM',west,turn,-1370,-1110)
edge=calc('Apron outline','MAXIMUM',front,leg,-850,-690)
in_apron=calc('Flush sett edge','GREATER_THAN',edge,0,-560,-570)
inside=calc('Clay starts inside edging','GREATER_THAN',edge,.37,-560,-760)
to_north=calc('North wall distance','SUBTRACT',40,y,-1090,-1210)
to_west=calc('West wall distance','ADD',x,30,-1090,-1400)
wall=calc('Distance to foundation','MINIMUM',to_north,to_west,-835,-1270)
away=calc('Footing course width','GREATER_THAN',wall,.46,-560,-970)
in_clay=calc('Clinker field','MULTIPLY',inside,away,-290,-880)

# Long kerbstones turn with the edge. Alternate their axis between orthogonal runs.
grad=node('ShaderNodeSeparateXYZ','Alternate stone axis',-1880,-1700)
feed(grad.inputs[0],coords)
swap=node('ShaderNodeCombineXYZ','Long dimension follows a return',-1610,-1700)
feed(swap.inputs[0],grad.outputs['Y'])
feed(swap.inputs[1],grad.outputs['X'])
boundary_x=calc('Packing apron longitudinal edge','LESS_THAN',start,packing,-840,-1570)
north_run=calc('Packing step enabled','GREATER_THAN',dock,north,-840,-1750)
step=calc('Turn at packing step','MULTIPLY',boundary_x,north_run,-560,-1660)
end_run=calc('Outer end is closest','LESS_THAN',end,run,-560,-1460)
west_run=calc('Gallery return is closest','GREATER_THAN',leg,front,-560,-1850)
near_west=calc('West footing','LESS_THAN',to_west,.46,-560,-2050)
v1=calc('North extent turns','MAXIMUM',step,end_run,-295,-1590)
v2=calc('West runs','MAXIMUM',west_run,near_west,-295,-1820)
along_y=calc('Stone bed axis','MAXIMUM',v1,v2,-40,-1640)
oriented=node('ShaderNodeMix', 'Orient stone courses',200,-1630)
oriented.data_type='VECTOR'
feed(oriented.inputs[0],along_y)
feed(oriented.inputs[4],coords)
feed(oriented.inputs[5],swap.outputs[0])
setts,stone_joint=bond('Flush-cut granite course',oriented.outputs[1],.82,100,.014,0,
                      ((.13,.149,.146),(.220,.226,.211),(.086,.089,.083)),470,-1540)
stone=mix('Granite grain',.14,setts,flecks,770,-1200)
apron=mix('Clay / foundation stone',in_clay,stone,clinker,1000,-370)
surface=mix('Complete wearing surface',in_apron,concrete,apron,1260,360)

height=calc('Quiet aggregate relief','MULTIPLY',aggregate,.14,-500,820)
panel_height=calc('Recessed control joints','SUBTRACT',height,joint,-240,850)
tile_height=calc('Ceramic tooth','MULTIPLY',channels.outputs[2],.13,-500,570)
tile_height=calc('Soft paver arris','ADD',channels.outputs[0],tile_height,-235,560)
sett_height=calc('Setts and joints','SUBTRACT',height,stone_joint,900,-920)
apron_height=mix('Apron relief',in_clay,sett_height,tile_height,1240,-590)
whole_height=mix('Pavement relief',in_apron,panel_height,apron_height,1460,-420)
bump=node('ShaderNodeBump','Millimetre-scale surface relief',1690,-240)
feed(bump.inputs['Height'],whole_height)
bump.inputs['Strength'].default_value=.33
bump.inputs['Distance'].default_value=.004
rough=mix('Matte concrete / fired clay',in_clay,(.88,.88,.88,1),(.69,.69,.69,1),1490,95)
shader=node('ShaderNodeBsdfPrincipled','Yard wearing surface',1940,350)
feed(shader.inputs['Base Color'],surface)
feed(shader.inputs['Normal'],bump.outputs[0])
feed(shader.inputs['Roughness'],rough)
out=node('ShaderNodeOutputMaterial','Surface only',2260,350)
feed(out.inputs['Surface'],shader.outputs[0])

floor.data.materials[0]=material
scene.render.filepath='//../../docs/art-direction/stage9/dispatch-court/east-pavement.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(source.with_name('Tileworks-court-pavement.blend')),compress=True)
bpy.ops.render.render(write_still=True)
