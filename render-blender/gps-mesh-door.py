"""Fine translucent anti-aphid mesh in the four covered central tunnels.
Grid scale is illustrative; measured mesh pore size is not available."""
import bpy
from pathlib import Path
R=Path(__file__).resolve().parent
s=bpy.context.scene;m=bpy.data.materials['Malla lateral de protección'];n=m.node_tree.nodes;l=m.node_tree.links;n.clear()
out=n.new('ShaderNodeOutputMaterial');p=n.new('ShaderNodeBsdfPrincipled');p.inputs['Base Color'].default_value=(.79,.82,.78,1);p.inputs['Roughness'].default_value=.89
tr=n.new('ShaderNodeBsdfTransparent');tr.inputs['Color'].default_value=(.97,.98,.96,1)
uv=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');l.new(uv.outputs['UV'],sep.inputs[0])
def fibers(socket,frequency):
    mul=n.new('ShaderNodeMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=frequency;l.new(socket,mul.inputs[0])
    frac=n.new('ShaderNodeMath');frac.operation='FRACT';l.new(mul.outputs[0],frac.inputs[0])
    test=n.new('ShaderNodeMath');test.operation='LESS_THAN';test.inputs[1].default_value=.15;l.new(frac.outputs[0],test.inputs[0]);return test.outputs[0]
a=fibers(sep.outputs['X'],480);b=fibers(sep.outputs['Y'],580)
mx=n.new('ShaderNodeMath');mx.operation='MAXIMUM';l.new(a,mx.inputs[0]);l.new(b,mx.inputs[1])
rng=n.new('ShaderNodeMapRange');rng.inputs['From Min'].default_value=0;rng.inputs['From Max'].default_value=1;rng.inputs['To Min'].default_value=.92;rng.inputs['To Max'].default_value=.18;l.new(mx.outputs[0],rng.inputs['Value'])
mix=n.new('ShaderNodeMixShader');l.new(rng.outputs['Result'],mix.inputs[0]);l.new(p.outputs[0],mix.inputs[1]);l.new(tr.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],out.inputs['Surface'])
# Front and rear gaps of four central tunnels, matching the existing door posts x +/- .46.
o=bpy.data.objects['Malla lateral de protección'];collection=o.users_collection[0]
verts=[];faces=[];uvs=[]
for x in [-8.85,-2.95,2.95,8.85]:
    for y in [5.50-.008,13.50+.008]:
        a=len(verts);verts.extend([(x-.46,y,.025),(x+.46,y,.025),(x+.46,y,2.40),(x-.46,y,2.40)]);faces.append((a,a+1,a+2,a+3))
        uvs.extend([(x-.46,.025),(x+.46,.025),(x+.46,2.40),(x-.46,2.40)])
mesh=bpy.data.meshes.new('Paños de malla antiáfidos en puertas');mesh.from_pydata(verts,[],faces);mesh.update()
uv=mesh.uv_layers.new(name='Metros'); 
for lp in mesh.loops:uv.data[lp.index].uv=uvs[lp.vertex_index]
doors=bpy.data.objects.new('Malla antiáfidos - ambas puertas B1 a B4',mesh);collection.objects.link(doors);mesh.materials.append(m)
s['malla']='Malla antiáfidos lateral y de puerta; textura a escala visual ilustrativa.'
bpy.ops.wm.save_as_mainfile(filepath=str(R/'orbital'/'DalbuBacter-Orbital-Claro-Malla.blend'))
