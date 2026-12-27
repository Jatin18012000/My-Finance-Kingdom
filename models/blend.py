"""
Between the kit and Blender: puts a mesh into a scene, bakes soft light into its corners, and takes quick pictures.
Run with a Python that has Blender inside: pip install bpy
"""
import math, sys, os
import numpy as np
import bpy
import kit

HEX = {kit.STONE: "#d9ab6b", kit.CARVE: "#d3a263", kit.PLASTER: "#eadcc0", kit.MARBLE: "#efe9de", kit.PAVE: "#b9a184", kit.WOOD: "#6b4526", kit.ROCK: "#a48a6c",
       kit.CLOTH: "#ffffff", kit.GOLD: "#e8b64a", kit.GRASS: "#6f8a3c", kit.GLOW: "#1c130c", kit.SOIL: "#8a6a48", kit.INLAY: "#efe6d6"}


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.render.threads_mode = "AUTO"
    return s


def material(lay):
    name = f"L{lay}"
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "tint"
    mix = nt.nodes.new("ShaderNodeVectorMath"); mix.operation = "MULTIPLY"
    mix.inputs[1].default_value = kit.rgb(HEX[lay])
    nt.links.new(at.outputs["Color"], mix.inputs[0]); nt.links.new(mix.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = .28 if lay == kit.GOLD else .85
    b.inputs["Metallic"].default_value = 1.0 if lay == kit.GOLD else 0.0
    return m


def put(mesh, name="part", at=(0, 0, 0)):
    """a kit mesh as a Blender object. Corners in the same smoothing group share their normal"""
    P, uv, lay, tint, grp = mesh.arrays(); n = len(P); P, uv = P.reshape(-1, 3), uv.reshape(-1, 2)
    key = np.concatenate([np.round(P * 2000).astype(np.int64), np.repeat(grp, 3)[:, None]], 1)
    key[:, 3] = np.where(key[:, 3] == 0, -np.repeat(np.arange(n), 3) - 1, key[:, 3])  # flat faces share nothing
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(u)); me.vertices.foreach_set("co", P[first].astype(np.float32).ravel())
    me.loops.add(n * 3); me.loops.foreach_set("vertex_index", inv.astype(np.int32))
    me.polygons.add(n); me.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, dtype=np.int32))
    used = sorted(set(lay.tolist())); slot = {l: i for i, l in enumerate(used)}
    for l in used:
        me.materials.append(material(l))
    me.polygons.foreach_set("material_index", np.array([slot[l] for l in lay.tolist()], dtype=np.int32))
    me.polygons.foreach_set("use_smooth", (grp > 0))
    me.update(calc_edges=True)
    a = me.color_attributes.new("tint", "FLOAT_COLOR", "CORNER"); a.data.foreach_set("color", np.concatenate([np.repeat(tint, 3, 0), np.ones((n * 3, 1))], 1).astype(np.float32).ravel())
    w = me.uv_layers.new(name="uv"); w.data.foreach_set("uv", uv.astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); o.location = at
    bpy.context.scene.collection.objects.link(o)
    return o


def sky(strength=1.0, color=(1, 1, 1)):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (*color, 1); bg.inputs[1].default_value = strength
    return bg


def sun(elev=35, azim=215, strength=4.0, color=(1, .86, .66)):
    l = bpy.data.lights.new("sun", "SUN"); l.energy = strength; l.color = color; l.angle = .02
    o = bpy.data.objects.new("sun", l); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = (math.radians(90 - elev), 0, math.radians(180 - azim))
    return o


def picture(path, eye, look, fov=40, w=900, h=700, samples=32):
    from mathutils import Vector
    s = bpy.context.scene
    c = bpy.data.cameras.new("c"); c.angle = math.radians(fov); c.clip_end = 5000
    o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = eye
    o.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat("-Z", "Y").to_euler(); s.camera = o
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.filepath = path; s.render.image_settings.file_format = "PNG"
    s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 4
    try:
        s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    bpy.ops.render.render(write_still=True)
