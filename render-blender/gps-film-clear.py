"""Clear agricultural polyethylene: retain subtle haze, variation and specular reflections."""
import bpy
from pathlib import Path
R=Path(__file__).resolve().parent
s=bpy.context.scene;m=bpy.data.materials['Polietileno traslúcido'];n=m.node_tree.nodes;p=n.get('Principled BSDF')
p.inputs['Base Color'].default_value=(.94,.97,.95,1)
p.inputs['Transmission Weight'].default_value=.57
p.inputs['IOR'].default_value=1.46
n.get('Mix Shader').inputs[0].default_value=.61
n.get('Mix Shader.001').inputs[0].default_value=.12
n.get('Transparent BSDF').inputs['Color'].default_value=(.96,.98,.96,1)
n.get('Translucent BSDF').inputs['Color'].default_value=(.91,.94,.93,1)
n.get('Map Range').inputs['To Min'].default_value=.13
n.get('Map Range').inputs['To Max'].default_value=.27
n.get('Bump').inputs['Strength'].default_value=.08
s.cycles.transparent_max_bounces=12
s['cubierta']='Polietileno agricola ilustrativo de transmision intermedia; no medimos la transmitancia real.'
bpy.ops.wm.save_as_mainfile(filepath=str(R/'orbital'/'DalbuBacter-Orbital-Claro.blend'))
