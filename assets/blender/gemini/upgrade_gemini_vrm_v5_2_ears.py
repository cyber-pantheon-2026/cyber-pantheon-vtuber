"""
Cyber Pantheon — Gemini-chan (哈基米) VRM 1.0 v5.2 Fluffy Organic 3D Cat Ears Upgrade
Replaces rigid flat triangular ears with plush, organic, concave-cupped anime Kemonomimi cat ears
featuring thick rounded backs, smooth hair-matched UV gradients, and multi-layer 3D fluffy fur tufts!

Builds strictly on top of `gemini_vtuber_vrm_v5.blend` (preserving ALL v5.1 crown, bodice, garter,
loose socks, shoe bows, 54 Humanoid bones, 13 expressions & 8 SpringBone chains!).
"""
import math
import os
import shutil
import sys

import bmesh
import bpy
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import build_gemini_vrm as base

IN_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber_vrm_v5.blend")
OUT_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber_vrm_v5_2.blend")
OUT_TMP_GLB = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/gemini_vrm_v5_2_base.glb"
OUT_VRM_VTUBER = "/media/zhuelly/Project/Developer/VideoIdea/website/cyber-pantheon-vtuber/public/assets/models/gemini_vtuber.vrm"
OUT_VRM_GAME = "/media/zhuelly/Project/Developer/VideoIdea/website/pantheon-rebellion/public/assets/models/gemini_vtuber.vrm"
TEX_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vrm_tex_debug"
QA_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vrm_v5_2_qa"
os.makedirs(QA_DIR, exist_ok=True)


def make_tex_mat(name, png_path, roughness=0.84):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.06
    tex = nt.nodes.new("ShaderNodeTexImage")
    im = bpy.data.images.load(png_path, check_existing=False)
    im.name = os.path.basename(png_path)
    im.pack()
    tex.image = im
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    m.use_backface_culling = False
    return m


def add_fur_tuft(bm, uv_layer, p_root, p_mid, p_tip, w_root, w_mid, thick, roll_rad, mat_idx):
    """Sculpt a plush, gently curved almond-section feathered 3D fur tuft with smooth UVs."""
    u_steps = 8
    v_steps = 8
    rings = []
    # Quadratic Bezier curve from root -> mid -> tip
    pts = []
    for i in range(u_steps + 1):
        t = i / u_steps
        mt = 1.0 - t
        pts.append(p_root * (mt * mt) + p_mid * (2.0 * mt * t) + p_tip * (t * t))

    for i in range(u_steps + 1):
        t = i / u_steps
        # Tangent
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == u_steps:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        # Local frame facing roughly -Y (front of ear cup)
        fwd = Vector((0.0, -1.0, 0.0))
        if abs(tan.dot(fwd)) > 0.92:
            fwd = Vector((1.0, 0.0, 0.0))
        side_v = tan.cross(fwd).normalized()
        norm_v = side_v.cross(tan).normalized()
        # Apply gentle roll around tangent so tufts fan naturally with the curved ear rim
        cr, sr = math.cos(roll_rad), math.sin(roll_rad)
        sv = side_v * cr + norm_v * sr
        nv = -side_v * sr + norm_v * cr

        # Plush rounded teardrop width tapering cleanly to soft point
        if t < 0.35:
            s = t / 0.35
            w = w_root * (1.0 - s) + w_mid * s
        else:
            s = (t - 0.35) / 0.65
            w = w_mid * ((1.0 - s) ** 0.78) * (1.0 - 0.12 * s)
        th = thick * ((1.0 - t) ** 0.70)
        if i == u_steps:
            w = max(0.0008, w)
            th = max(0.0008, th)

        ring = []
        for j in range(v_steps):
            phi = 2.0 * math.pi * j / v_steps
            # Almond/pillowy cross-section (soft rounded ridge in front & back!)
            cp, sp = math.cos(phi), math.sin(phi)
            px = cp * w
            py = sp * th * (0.85 if sp > 0 else 1.0)
            ring.append(bm.verts.new(pts[i] + sv * px + nv * py))
        rings.append((t, ring))

    for i in range(u_steps):
        t0, r0 = rings[i]
        t1, r1 = rings[i + 1]
        for j in range(v_steps):
            j2 = (j + 1) % v_steps
            f = bm.faces.new([r0[j], r0[j2], r1[j2], r1[j]])
            f.material_index = mat_idx
            for lp in f.loops:
                vi = lp.vert
                vt = t0 if vi in r0 else t1
                lp[uv_layer].uv = (j / v_steps, vt)
    # Cap root & tip cleanly
    f_r = bm.faces.new(list(reversed(rings[0][1])))
    f_r.material_index = mat_idx
    for lp in f_r.loops:
        lp[uv_layer].uv = (0.5, 0.0)
    f_t = bm.faces.new(rings[-1][1])
    f_t.material_index = mat_idx
    for lp in f_t.loops:
        lp[uv_layer].uv = (0.5, 1.0)


def build_organic_fluffy_cat_ear(arm, bone_name, side_sgn, mat_outer, mat_inner, mat_fluff):
    """
    Construct a watertight, deeply cupped, thick-backed Kemonomimi cat ear (front/side/back perfection!).
    Local ear coordinates (before head placement):
      - Origin (0,0,0): scalp root tucked deeply inside hair dome
      - +Z: ear height toward tip (~0.132m)
      - +X * side_sgn: outer/lateral ear edge (fuller cheek curve!)
      - -Y: concave pink front cup facing viewer
      - +Y: plush thick convex lavender back dome
    """
    root_pos = Vector((side_sgn * 0.078, 0.004, 1.594))
    # Cute feline angle: tilted outward 26°, subtly pitched forward 8°, softly yawed outward 12°
    ear_rot = Euler((math.radians(8.0), side_sgn * math.radians(26.0), side_sgn * math.radians(-12.0))).to_matrix()
    xf = Matrix.Translation(root_pos) @ ear_rot.to_4x4()

    # Reposition ear bone cleanly from scalp root -> rounded ear apex so SpringBone wiggles organically!
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones.get(bone_name)
    eb_end = arm.data.edit_bones.get(bone_name + "_End")
    tip_world = xf @ Vector((0.0, -0.012, 0.126))
    if eb:
        eb.head = root_pos.copy()
        eb.tail = tip_world.copy()
        eb.roll = 0.0
    if eb_end:
        eb_end.head = tip_world.copy()
        eb_end.tail = tip_world + (tip_world - root_pos).normalized() * 0.028
        eb_end.roll = 0.0
    bpy.ops.object.mode_set(mode='OBJECT')

    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()

    n_u = 18  # base -> tip rings
    n_p = 32  # smooth closed polar loop around ear cross-section
    ear_h = 0.130

    rings = []
    for i in range(n_u + 1):
        u = i / n_u
        # Graceful feline forward curve toward tip (classic Nephtunie side profile!)
        y_sweep = -0.014 * (u ** 1.75) + 0.004 * math.sin(u * math.pi)
        # Gentle organic inward-then-outward spine curve
        x_spine = side_sgn * (0.006 * math.sin(u * math.pi * 0.85))
        z = u * ear_h

        # Width swells gently at u=0.22 (plush cheek) then tapers softly to a rounded cat-ear apex!
        # Round apex smoothly using sin/power envelope so zero sharp razor needle!
        taper = ((1.0 - u) ** 0.72) * (0.86 + 0.28 * math.sin(min(1.0, u * 1.45) * math.pi))
        if u > 0.90:
            t_tip = (u - 0.90) / 0.10
            taper *= math.cos(t_tip * math.pi * 0.44)
        w_in = max(0.0028, 0.050 * taper)   # medial edge (slightly straighter)
        w_out = max(0.0032, 0.064 * taper)  # lateral edge (fuller lush curve!)

        # Plush thick back depth & strictly safe recessed front bowl depth (<45% of back_thick -> ZERO back poke-through!)
        back_thick = max(0.0040, 0.042 * ((1.0 - u) ** 0.58) * (0.86 + 0.14 * math.cos(u * math.pi * 0.5)))
        front_rim = max(0.0024, 0.018 * ((1.0 - u) ** 0.65))
        cup_depth = min(back_thick * 0.34, 0.012 * math.sin(max(0.0, min(1.0, (u - 0.06) / 0.85)) * math.pi) ** 0.85)

        ring = []
        for j in range(n_p):
            phi = 2.0 * math.pi * j / n_p  # 0=+outer, pi/2=+back(+Y), pi=-inner, 3pi/2=-front(-Y)
            cp, sp = math.cos(phi), math.sin(phi)
            # Asymmetric feline horizontal coordinate (fuller lateral edge!)
            use_out = (cp * side_sgn >= 0.0)
            px = x_spine + cp * (w_out if use_out else w_in)
            if sp >= 0.0:
                # Back dome (+Y): plush convex rounded shell!
                py = y_sweep + sp * back_thick * (0.90 + 0.10 * (1.0 - cp * cp))
            else:
                # Front face (-Y): thick plush rolled rim curling deeply into a concave oval bowl!
                front_t = -sp  # 0 at side edge -> 1 at vertical midline
                # Near side edge (abs(cp) > 0.68), swell forward to form rolled plush ear rim!
                rim_bulge = math.exp(-((abs(cp) - 0.80) / 0.24) ** 2) * front_rim * 0.92
                bowl = (max(0.0, front_t - 0.18) / 0.82) ** 1.35 * cup_depth
                py = y_sweep - rim_bulge + bowl
            ring.append((phi, bm.verts.new(Vector((px, py, z)))))
        rings.append((u, ring))

    # Stitch seamless closed organic shell faces + smart material & UV assignment!
    for i in range(n_u):
        u0, r0 = rings[i]
        u1, r1 = rings[i + 1]
        u_mid = 0.5 * (u0 + u1)
        for j in range(n_p):
            j2 = (j + 1) % n_p
            phi_mid = rings[0][1][j][0] + math.pi / n_p
            cp_m, sp_m = math.cos(phi_mid), math.sin(phi_mid)
            # Inner rosy-pink hollow bowl: cleanly framed inside rolled lavender rim!
            is_inner_cup = (sp_m < -0.34) and (abs(cp_m) < 0.74) and (0.12 <= u_mid <= 0.86)
            mat_idx = 1 if is_inner_cup else 0
            f = bm.faces.new([r0[j][1], r0[j2][1], r1[j2][1], r1[j][1]])
            f.material_index = mat_idx
            for lp in f.loops:
                vi = lp.vert
                # Find (u, phi) cleanly
                if vi in (r0[j][1], r0[j2][1]):
                    vu = u0
                else:
                    vu = u1
                if vi in (r0[j][1], r1[j][1]):
                    vp = r0[j][0]
                else:
                    vp = r0[j2][0]
                if is_inner_cup:
                    # Radial bowl UV for cozy deep-pink inner hollow fading to creamy pink rim!
                    cu = (math.cos(vp) / 0.78) * 0.45 + 0.5
                    cv = ((vu - 0.14) / 0.73) * 0.90 + 0.05
                    lp[uv].uv = (max(0.02, min(0.98, cu)), max(0.02, min(0.98, cv)))
                else:
                    # Vertical gradient UV matching hair (blue-lavender root -> lilac tip!)
                    lp[uv].uv = ((vp / (2.0 * math.pi)) % 1.0, vu)

    # Cap rounded base & soft rounded tip!
    tip_center = bm.verts.new(Vector((side_sgn * 0.002, -0.011, ear_h + 0.003)))
    base_center = bm.verts.new(Vector((0.0, 0.004, -0.004)))
    for j in range(n_p):
        j2 = (j + 1) % n_p
        ft = bm.faces.new([rings[-1][1][j][1], rings[-1][1][j2][1], tip_center])
        ft.material_index = 0
        for lp in ft.loops:
            lp[uv].uv = (0.5, 0.99)
        fb = bm.faces.new([rings[0][1][j2][1], rings[0][1][j][1], base_center])
        fb.material_index = 0
        for lp in fb.loops:
            lp[uv].uv = (0.5, 0.01)

    # --- MULTI-LAYER 3D FLUFFY FUR TUFTS (10 sculpted organic locks per ear!) ---
    # 1) Outer-rim layered white fur fan (5 plush locks framing pink hollow WITHOUT hiding the rosy center!)
    outer_tufts = [
        # (u_base, x_frac, len_z, inward_dx, y_fwd, w_root, w_mid, thick, roll_deg)
        (0.18, 0.82, 0.020, -0.035, -0.022, 0.012, 0.013, 0.0072, 16),
        (0.28, 0.78, 0.022, -0.033, -0.021, 0.011, 0.012, 0.0066, 12),
        (0.39, 0.72, 0.020, -0.028, -0.019, 0.0095, 0.010, 0.0058, 8),
        (0.51, 0.64, 0.017, -0.022, -0.018, 0.0080, 0.0085, 0.0048, 5),
        (0.62, 0.54, 0.013, -0.016, -0.016, 0.0065, 0.0070, 0.0038, 2),
    ]
    for idx, (ub, xf_r, dz, dx, yf, wr, wm, th, rdeg) in enumerate(outer_tufts):
        z0 = ub * ear_h
        taper = ((1.0 - ub) ** 0.72) * (0.86 + 0.28 * math.sin(min(1.0, ub * 1.45) * math.pi))
        rx = side_sgn * (0.006 * math.sin(ub * math.pi * 0.85) + 0.062 * taper * xf_r)
        p_root = Vector((rx, -0.005, z0))
        p_mid = Vector((rx + side_sgn * dx * 0.54, yf - 0.003 * (idx % 2), z0 + dz * 0.48))
        p_tip = Vector((rx + side_sgn * dx, yf + 0.002, z0 + dz))
        add_fur_tuft(bm, uv, p_root, p_mid, p_tip, wr, wm, th, side_sgn * math.radians(rdeg), mat_idx=2)

    # 2) Inner-lower base fluffy collar (3 soft creamy tufts framing medial opening like cotton candy!)
    inner_tufts = [
        (0.17, 0.78, 0.020, 0.027, -0.022, 0.011, 0.012, 0.0065, -14),
        (0.28, 0.70, 0.018, 0.022, -0.020, 0.009, 0.010, 0.0056, -10),
        (0.40, 0.60, 0.015, 0.017, -0.018, 0.0072, 0.008, 0.0044, -6),
    ]
    for ub, xf_r, dz, dx, yf, wr, wm, th, rdeg in inner_tufts:
        z0 = ub * ear_h
        taper = ((1.0 - ub) ** 0.72) * (0.86 + 0.28 * math.sin(min(1.0, ub * 1.45) * math.pi))
        rx = side_sgn * (0.006 * math.sin(ub * math.pi * 0.85) - 0.046 * taper * xf_r)
        p_root = Vector((rx, -0.004, z0))
        p_mid = Vector((rx + side_sgn * dx * 0.54, yf - 0.003, z0 + dz * 0.52))
        p_tip = Vector((rx + side_sgn * dx, yf + 0.003, z0 + dz))
        add_fur_tuft(bm, uv, p_root, p_mid, p_tip, wr, wm, th, side_sgn * math.radians(rdeg), mat_idx=2)

    # 3) Outer cheek-edge silhouette fur tufts (2 tiny soft lavender locks for adorable BACK-view outline!)
    for ub, len_out, dz in ((0.24, 0.022, 0.010), (0.38, 0.018, 0.014)):
        z0 = ub * ear_h
        taper = ((1.0 - ub) ** 0.72) * (0.86 + 0.28 * math.sin(min(1.0, ub * 1.45) * math.pi))
        rx = side_sgn * (0.006 * math.sin(ub * math.pi * 0.85) + 0.056 * taper)
        p_root = Vector((rx - side_sgn * 0.006, 0.008, z0))
        p_mid = Vector((rx + side_sgn * len_out * 0.65, 0.010, z0 + dz * 0.45))
        p_tip = Vector((rx + side_sgn * len_out, 0.006, z0 + dz))
        add_fur_tuft(bm, uv, p_root, p_mid, p_tip, 0.010, 0.009, 0.0075, 0.0, mat_idx=0)

    # Transform whole sculpted ear into world coordinates aligned cleanly to scalp dome!
    bmesh.ops.transform(bm, matrix=xf, verts=list(bm.verts))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Replace geometry cleanly on existing object name (zero `.001` suffix!)
    old = bpy.data.objects.get(bone_name)
    if old:
        old_me = old.data
        bpy.data.objects.remove(old, do_unlink=True)
        if old_me and old_me.users == 0:
            bpy.data.meshes.remove(old_me)
    me = bpy.data.meshes.new(bone_name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(bone_name, me)
    obj.data.materials.append(mat_outer)
    obj.data.materials.append(mat_inner)
    obj.data.materials.append(mat_fluff)
    bpy.context.scene.collection.objects.link(obj)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

    # Bind strictly to matching ear bone (100% weight -> SpringBone bounces ear cleanly around scalp!)
    obj.parent = arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    mod = obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    return obj


def render_v52_qa(sc, meshes):
    world = bpy.data.worlds.new("VRMQA52")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (*base.srgb_hex_to_linear("#EFE9F8"), 1.0)
        bg.inputs[1].default_value = 0.95
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.2, depth=0.04, location=(0, 0, -0.02))
    fl = bpy.context.active_object
    fl_m = bpy.data.materials.new("QA_Floor")
    fl_m.use_nodes = True
    fl_m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*base.srgb_hex_to_linear("#E4DAF5"), 1.0)
    fl_m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    fl.data.materials.append(fl_m)
    for loc, e, col, sz in [
        ((1.8, -2.8, 2.2), 145, (1.0, 0.98, 0.99), 2.8),
        ((-2.0, -2.5, 1.5), 95, (0.95, 0.92, 1.0), 2.8),
        ((0.0, 2.6, 2.0), 120, (0.94, 0.88, 1.0), 2.4),
    ]:
        bpy.ops.object.light_add(type='AREA', location=loc)
        lt = bpy.context.active_object
        lt.data.energy = e; lt.data.size = sz; lt.data.color = col
        lt.rotation_euler = (Vector((0, 0, 1.2)) - lt.location).to_track_quat('-Z', 'Y').to_euler()

    # Keep QA outline thin & soft lavender-plum on new organic ears (matches MToon `#5D5B67`!)
    # Remove heavy inner-tuft outline in QA preview because real VRM MToon sets outlineWidthMode="none" on EarWhiteFluff!
    base.build_preview_toon_look(meshes)
    for en in ("Gem_CatEar_L", "Gem_CatEar_R"):
        eo = bpy.data.objects.get(en)
        if eo:
            md = eo.modifiers.get("QA_Outline")
            if md:
                md.thickness = -0.0012
                # Only outline outer lavender shell (vertex group), leave white fluff tufts pillowy soft!
                vg_o = eo.vertex_groups.new(name="QA_OuterOnly")
                fluff_vs = {vi for p in eo.data.polygons if p.material_index == 2 for vi in p.vertices}
                outer_vs = [v.index for v in eo.data.vertices if v.index not in fluff_vs]
                vg_o.add(outer_vs, 1.0, 'REPLACE')
                md.vertex_group = "QA_OuterOnly"
    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'

    def shot(fn, cam_loc, look_at, lens=54, w=720, h=720):
        cam = bpy.data.objects.get("QA_Cam")
        if not cam:
            bpy.ops.object.camera_add()
            cam = bpy.context.active_object
            cam.name = "QA_Cam"
        cam.location = Vector(cam_loc)
        cam.rotation_euler = (Vector(look_at) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.camera = cam
        sc.render.resolution_x = w
        sc.render.resolution_y = h
        sc.render.filepath = os.path.join(QA_DIR, fn)
        bpy.ops.render.render(write_still=True)

    shot("v52_front.png", (0.0, -3.55, 0.94), (0.0, 0.0, 0.90), lens=48)
    shot("v52_3q.png", (0.68, -0.92, 1.63), (0.0, 0.0, 1.59), lens=56)
    shot("v52_side.png", (-1.15, 0.05, 1.64), (0.0, 0.02, 1.60), lens=56)
    shot("v52_back.png", (0.0, 1.25, 1.64), (0.0, 0.04, 1.60), lens=56)
    shot("v52_ear_closeup_front.png", (0.0, -0.98, 1.66), (0.0, 0.0, 1.63), lens=62)
    shot("v52_ear_closeup_detail.png", (0.38, -0.58, 1.69), (0.09, -0.01, 1.65), lens=68)


def main():
    bpy.ops.wm.open_mainfile(filepath=IN_BLEND)
    sc = bpy.context.scene
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    face_obj = bpy.data.objects["Face"]

    # Ensure strictly clean rest T-pose!
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
    bpy.ops.object.mode_set(mode='OBJECT')

    # 1. Load smooth painted anime gradient textures for outer ear, pink cup, and white fur tufts!
    mat_outer = make_tex_mat("Gem_EarLavender", os.path.join(TEX_DIR, "gem_ear_outer_v52.png"), roughness=0.84)
    mat_inner = make_tex_mat("Gem_EarPinkInner", os.path.join(TEX_DIR, "gem_ear_inner_v52.png"), roughness=0.88)
    mat_fluff = make_tex_mat("Gem_EarWhiteFluff", os.path.join(TEX_DIR, "gem_ear_fluff_v52.png"), roughness=0.86)

    # 2. Rebuild BOTH ears as plush, organic, concave-cupped 3D Kemonomimi ears with multi-layer fur tufts!
    build_organic_fluffy_cat_ear(arm, "Gem_CatEar_L", +1, mat_outer, mat_inner, mat_fluff)
    build_organic_fluffy_cat_ear(arm, "Gem_CatEar_R", -1, mat_outer, mat_inner, mat_fluff)

    # 3. Gently lift floating tiara crown +1.0cm for extra clean breathing room above plush ear tips!
    tiara = bpy.data.objects.get("Gem_TiaraCrown")
    if tiara:
        for v in tiara.data.vertices:
            v.co.z += 0.010
        tiara.data.update()
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb_t = arm.data.edit_bones.get("Gem_Tiara")
    if eb_t:
        eb_t.head.z += 0.010
        eb_t.tail.z += 0.010
    bpy.ops.object.mode_set(mode='OBJECT')

    # 4. Re-verify spherized face normals (90% blend) & alpha settings
    base.spherize_face_normals(face_obj)
    base.configure_materials_for_vrm_export()

    # Collect hair chains strictly matching armature bones
    hair_chains = {}
    for cname in ("Gem_HairBack_C", "Gem_HairBack_L", "Gem_HairBack_R", "Gem_HairSide_L", "Gem_HairSide_R"):
        bnames = [b.name for b in arm.data.bones if b.name.startswith(cname + "_")]
        bnames.sort(key=lambda s: 99 if s.endswith("_End") else int(s.rsplit("_", 1)[1]))
        if bnames:
            hair_chains[cname] = bnames

    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"SAVED V5.2 SOURCE BLEND: {OUT_BLEND}")

    bpy.ops.export_scene.gltf(
        filepath=OUT_TMP_GLB,
        export_format='GLB',
        export_yup=True,
        export_skins=True,
        export_morph=True,
        export_morph_normal=False,
        export_normals=True,
        export_animations=False,
        export_materials='EXPORT',
        export_texcoords=True,
        export_image_format='AUTO',
        use_selection=False,
    )

    base.compile_glb_to_vrm1(OUT_TMP_GLB, OUT_VRM_VTUBER, hair_chains)
    shutil.copy2(OUT_VRM_VTUBER, OUT_VRM_GAME)
    print(f"SYNCED V5.2 -> {OUT_VRM_GAME}")

    meshes = [o for o in sc.objects if o.type == 'MESH']
    render_v52_qa(sc, meshes)
    print("V5.2 FLUFFY EARS BUILD & QA COMPLETE!")


if __name__ == "__main__":
    main()
