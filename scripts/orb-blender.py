# The glass orb of the "Prompt orb" card, made in Blender 5.2 (Cycles). Not part of the hub: only needed to make the pictures again.
# In Blender: Scripting tab, open this file, set OUT, press Run. It writes silk-0..3.png (16 moments each) and glass.png.
# Then lay the 64 moments out 8 x 8 in one picture and save it as plitka/img/orb-silk.webp (quality 80), and glass.png as orb-glass.webp.
# plitka/img/orb-still.webp is a snapshot of the finished orb, shown until the moving one has loaded.
import bpy, numpy as np, math, os, tempfile

OUT = os.path.expanduser('~/orb')
N, PX = 64, 448          # moments in one turn, size of each
NU, NV = 360, 48         # detail of a band
S = bpy.context.scene

def scene():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    S.render.engine = 'CYCLES'; S.cycles.use_denoising = True; S.render.resolution_percentage = 100
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
    S.render.image_settings.media_type = 'IMAGE'; S.render.image_settings.file_format = 'PNG'
    S.world = bpy.data.worlds.new('orb'); S.world.use_nodes = True
    S.world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    cam = bpy.data.objects.new('CAM_main', bpy.data.cameras.new('cam')); S.collection.objects.link(cam)
    cam.location = (0, 0, 6); cam.data.sensor_width = 36; cam.data.lens = 36 * 6 / 2.1; S.camera = cam

def render(path, px, samples):
    S.render.resolution_x = S.render.resolution_y = px; S.cycles.samples = samples
    S.render.filepath = path; bpy.ops.render.render(write_still=True)

# ---------- silk: each band glows more where it is seen edge-on, and has fine threads along it. Band 1 is red, 2 green, 3 blue: orb.js swaps in the real colors ----------
def silk(name, col, base, rim, p, threads):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    out, add, clear, glow = (n.new('ShaderNode' + k) for k in ('OutputMaterial', 'AddShader', 'BsdfTransparent', 'Emission'))
    l.new(clear.outputs[0], add.inputs[0]); l.new(glow.outputs[0], add.inputs[1]); l.new(add.outputs[0], out.inputs[0]); glow.inputs[0].default_value = (*col, 1)
    def M(op, a, b=None):
        x = n.new('ShaderNodeMath'); x.operation = op
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: l.new(v, x.inputs[i])
        return x.outputs[0]
    edge = n.new('ShaderNodeLayerWeight'); edge.inputs[0].default_value = .5
    at = n.new('ShaderNodeAttribute'); at.attribute_name = 'UVMap'; sep = n.new('ShaderNodeSeparateXYZ'); l.new(at.outputs['Vector'], sep.inputs[0]); v = sep.outputs[1]
    light = M('ADD', M('MULTIPLY', M('POWER', edge.outputs['Facing'], p), rim), base)
    line = M('ADD', M('MULTIPLY', M('COSINE', M('MULTIPLY', v, threads * 2 * math.pi)), .5), .5)
    line = M('ADD', M('MULTIPLY', M('POWER', line, 6), .8), .6)
    fade = M('SUBTRACT', 1, M('POWER', M('ABSOLUTE', M('SUBTRACT', M('MULTIPLY', v, 2), 1)), 5))
    l.new(M('MULTIPLY', M('MULTIPLY', light, line), fade), glow.inputs[1]); return m

U, V = np.meshgrid(np.linspace(0, 1, NU), np.linspace(0, 1, NV), indexing='ij')
def shape(r0, w, ph, t, k): # a ring with three half twists: a third of a turn brings it back to itself, so the loop has no seam
    a = U * 2 * np.pi; q = V * 2 - 1; p = 1.5 * a + ph
    W = w * (1 + .13 * np.sin(2 * np.pi * t + k)); r = r0 * (1 + .05 * np.cos(2 * np.pi * t + k)) + W * q * np.cos(p)
    return np.stack([r * np.cos(a), r * np.sin(a), W * q * np.sin(p)], -1).reshape(-1, 3)
BANDS = [((1, 0, 0), .06, 1.5, 2.2, 24, .58, .35, 0, 1), ((0, 1, 0), .045, 1.35, 2.5, 24, .52, .38, 2.1, -1), ((0, 0, 1), .06, 1.6, 2.2, 19, .62, .28, 4.2, 1)]

def make_silk():
    S.cycles.transparent_max_bounces = 48; S.cycles.max_bounces = 2; obs = []
    i = np.arange((NU - 1) * NV).reshape(NU - 1, NV)[:, :-1].ravel(); F = np.stack([i, i + NV, i + NV + 1, i + 1], 1)
    for j, (col, base, rim, p, threads, r0, w, ph, d) in enumerate(BANDS):
        me = bpy.data.meshes.new('SILK'); me.from_pydata(shape(r0, w, ph, 0, 0).tolist(), [], F.tolist())
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([U.ravel(), V.ravel()], 1)[F.ravel()].ravel().astype('f4'))
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.materials.append(silk(f'silk {j + 1}', col, base, rim, p, threads))
        o = bpy.data.objects.new(f'SILK_{j + 1}', me); o.rotation_euler = (.5, .35, 0); S.collection.objects.link(o); obs.append(o)
    one = os.path.join(tempfile.mkdtemp(), 'one.png')
    for part in range(4):
        A = np.zeros((4 * PX, 4 * PX, 4), 'f4')
        for k in range(16):
            t = (part * 16 + k) / N
            for j, (o, b) in enumerate(zip(obs, BANDS)): o.data.vertices.foreach_set('co', shape(b[5], b[6], b[7] + b[8] * math.pi * t, t, j * 2.1).ravel().astype('f4')); o.data.update()
            render(one, PX, 20); im = bpy.data.images.load(one); px = np.empty(PX * PX * 4, 'f4'); im.pixels.foreach_get(px); bpy.data.images.remove(im)
            y, x = 3 - k // 4, k % 4; A[y * PX:(y + 1) * PX, x * PX:(x + 1) * PX] = px.reshape(PX, PX, 4)
        im = bpy.data.images.new('sheet', 4 * PX, 4 * PX); im.pixels.foreach_set(A.ravel()); im.filepath_raw = os.path.join(OUT, f'silk-{part}.png'); im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)
    for o in obs: bpy.data.objects.remove(o)

# ---------- glass: a thin shell, lit only by soft lights that the camera itself does not see ----------
LIGHTS = [((-.62, 1.05, .62), .93, .992, (.86, .94, 1), 13), ((0, 1, -.15), .35, 1, (.5, .72, 1), 1.5), ((.9, -.5, -.1), .68, 1, (.62, .45, 1), 1.7), ((-.5, -1, .1), .84, 1, (.25, .75, 1), 1.5), ((.8, -.8, .7), .985, .998, (.8, .9, 1), 5)]
def make_glass():
    n, l = S.world.node_tree.nodes, S.world.node_tree.links; n.clear()
    out, bg, geo, path = (n.new('ShaderNode' + k) for k in ('OutputWorld', 'Background', 'NewGeometry', 'LightPath')); l.new(bg.outputs[0], out.inputs[0])
    def vec(op, a=None, b=None, scale=None):
        x = n.new('ShaderNodeVectorMath'); x.operation = op
        for i, q in enumerate((a, b)):
            if isinstance(q, tuple): x.inputs[i].default_value = q
            elif q is not None: l.new(q, x.inputs[i])
        if isinstance(scale, (int, float)): x.inputs['Scale'].default_value = scale
        elif scale is not None: l.new(scale, x.inputs['Scale'])
        return x
    look = vec('SCALE', geo.outputs['Incoming'], scale=-1).outputs[0]; total = None
    for way, a, b, col, power in LIGHTS:
        m = n.new('ShaderNodeMapRange'); m.interpolation_type = 'SMOOTHSTEP'; m.inputs[1].default_value = a; m.inputs[2].default_value = b; m.inputs[4].default_value = power
        l.new(vec('DOT_PRODUCT', look, vec('NORMALIZE', way).outputs[0]).outputs['Value'], m.inputs[0])
        one = vec('SCALE', col, scale=m.outputs[0]).outputs[0]; total = one if total is None else vec('ADD', total, one).outputs[0]
    hide = n.new('ShaderNodeMath'); hide.operation = 'SUBTRACT'; hide.inputs[0].default_value = 1; l.new(path.outputs['Is Camera Ray'], hide.inputs[1])
    l.new(vec('SCALE', total, scale=hide.outputs[0]).outputs[0], bg.inputs[0])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=192, ring_count=96, radius=.97); o = bpy.context.object; o.name = 'HERO_shell'; bpy.ops.object.shade_smooth()
    wall = o.modifiers.new('wall', 'SOLIDIFY'); wall.thickness = .035; wall.offset = -1
    m = bpy.data.materials.new('thin glass'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF'].inputs; o.data.materials.append(m)
    for k, v in (('Base Color', (1, 1, 1, 1)), ('Roughness', 0), ('IOR', 1.45), ('Transmission Weight', 1), ('Thin Film Thickness', 420), ('Thin Film IOR', 1.6)): b[k].default_value = v
    S.cycles.max_bounces = S.cycles.transmission_bounces = 8; S.cycles.sample_clamp_indirect = 6; render(os.path.join(OUT, 'glass.png'), 720, 64)

os.makedirs(OUT, exist_ok=True); scene(); make_silk(); make_glass()
