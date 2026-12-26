"""
Cyber Pantheon — Cyber-Pantheon-Vtuber (MMD/VRM-Grade 3D Pipeline)
Blender 5.3 Automated Assembly, Restyling, Morph Target Naming, Rigging & QA Pipeline
Subject: Gemini-chan / 哈基米 (Floating Champagne-Gold Starry Tiara Crown, Fluffy Cat Ears & Tail,
         Heterochromia Eyes [Right=Rose-Pink #FB7299, Left=Amber-Gold #FBBF24],
         Blue-Lavender-Pink Long Wavy Hair, Starry Navy-White Ruffled Dress & Puffy White Sleeves,
         STRICTLY NO `:3` cat mouth!)

Base Mesh Attribution (100% CC0 Public Domain):
- Victoria_Rubin.vrm (VRoid Studio Official Beta Sample, CC0) — High-poly anime body, puffy sleeves,
  starry-convertible pleated skirt, Mary Janes, face & 41 real facial Shape Keys!
- Sendagaya_Shino.vrm (VRoid Studio Official Beta Sample, CC0) — Long flowing anime hair mesh!

Exported Morph Targets / BlendShapes on `Face.baked`:
  blink_L, blink_R, mouth_a, mouth_i, mouth_u, mouth_e, mouth_o,
  smile, surprised, angry, brow_up, brow_down
"""
import os
import math
import bmesh
import bpy
from mathutils import Vector, Matrix, Euler, Quaternion

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SCRATCH = "/home/zhuelly/.gemini/antigravity/brain/b70398a6-265d-4a19-9746-384722bf4441/scratch"
VRM_DIR = os.path.join(SCRATCH, "vrm_inspect")
TEX_DIR = os.path.join(SCRATCH, "gem_tex_restyle")

VR_VRM = os.path.join(VRM_DIR, "Victoria_Rubin.vrm")
SHINO_VRM = os.path.join(VRM_DIR, "Sendagaya_Shino.vrm")

OUT_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber.blend")
OUT_GLB = os.path.join(SCRIPT_DIR, "gemini_vtuber.glb")
TMP_DIR = os.path.join(SCRATCH, "gem_renders")
os.makedirs(TMP_DIR, exist_ok=True)


def set_smooth(obj):
    if obj.type == 'MESH' and obj.data.polygons:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()


def make_pbr_mat(name, color, roughness=0.45, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.30
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def replace_material_image(mat, img_path, roughness=None, alpha_clip=False):
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    img = bpy.data.images.load(img_path, check_existing=True)
    img.pack()
    tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        tex = None
    if tex is None:
        tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_clip:
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    else:
        for link in list(nt.links):
            if link.to_socket == bsdf.inputs["Alpha"]:
                nt.links.remove(link)
        bsdf.inputs["Alpha"].default_value = 1.0
    if roughness is not None:
        bsdf.inputs["Roughness"].default_value = roughness


def _catmull_rom(pts, samples_per_seg=5):
    vs = [Vector(p) for p in pts]
    ext = [vs[0]] + vs + [vs[-1]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2, t3 = t * t, t * t * t
            pt = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pt)
    out.append(vs[-1])
    return out


def loft_tube_mesh(name, spine_pts, radii_xy, segs=16, mat=None):
    """Smooth parallel-transport loft (zero twist pinches!)."""
    bm = bmesh.new()
    rings = []
    n = len(spine_pts)
    prev_tan = None
    prev_side = None
    for i, p in enumerate(spine_pts):
        p = Vector(p)
        if i == 0:
            tan = (Vector(spine_pts[1]) - p).normalized()
        elif i == n - 1:
            tan = (p - Vector(spine_pts[-2])).normalized()
        else:
            tan = (Vector(spine_pts[i + 1]) - Vector(spine_pts[i - 1])).normalized()
        if prev_side is None:
            ref_up = Vector((0, 1, 0)) if abs(tan.dot(Vector((0, 0, 1)))) > 0.85 else Vector((0, 0, 1))
            side = tan.cross(ref_up).normalized()
        else:
            rot_q = prev_tan.rotation_difference(tan)
            side = (rot_q @ prev_side)
            side = (side - tan * side.dot(tan)).normalized()
        ortho_up = side.cross(tan).normalized()
        prev_tan, prev_side = tan, side
        rx, ry = radii_xy[i]
        ring = [bm.verts.new(p + side * (math.cos(2 * math.pi * s / segs) * rx) + ortho_up * (math.sin(2 * math.pi * s / segs) * ry)) for s in range(segs)]
        rings.append(ring)
    for i in range(n - 1):
        for s in range(segs):
            s2 = (s + 1) % segs
            bm.faces.new([rings[i][s], rings[i][s2], rings[i + 1][s2], rings[i + 1][s]])
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def bind_static_to_bone(obj, arm, bone_name):
    obj.parent = arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    vg = obj.vertex_groups.get(bone_name) or obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
    mod = obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm


def make_star_4pt(bm, center, radius, thick, rot_euler=(0, 0, 0), mat_idx=0):
    """Crisp 3D faceted 4-point Gemini star."""
    rm = Matrix.Translation(center) @ Euler(rot_euler).to_matrix().to_4x4()
    inner = radius * 0.28
    # 8-vertex silhouette in XZ plane
    ring = []
    for k in range(8):
        ang = k * math.pi / 4.0
        r = radius if k % 2 == 0 else inner
        ring.append(bm.verts.new(rm @ Vector((math.sin(ang) * r, 0, math.cos(ang) * r))))
    vf = bm.verts.new(rm @ Vector((0, thick, 0)))
    vb = bm.verts.new(rm @ Vector((0, -thick, 0)))
    for k in range(8):
        k2 = (k + 1) % 8
        f1 = bm.faces.new([ring[k], ring[k2], vf])
        f1.material_index = mat_idx
        f2 = bm.faces.new([ring[k2], ring[k], vb])
        f2.material_index = mat_idx


# ---------------------------------------------------------------------------
# Gemini Signature 3D Accessories
# ---------------------------------------------------------------------------
def build_floating_tiara_crown(head_pos, mat_gold, mat_star_glow):
    """Delicate FLOATING champagne-gold filigree starry tiara crown (NOT a plain halo ring!)."""
    hx, hy, hz = head_pos
    cx, cy, cz = hx, hy - 0.010, hz + 0.278
    bm = bmesh.new()
    rx, ry = 0.118, 0.104
    # Lower filigree gold band
    segs = 48
    tube_r = 0.0042
    prev_ring = None
    first_ring = None
    for i in range(segs):
        ang = 2 * math.pi * i / segs
        px = cx + math.cos(ang) * rx
        py = cy + math.sin(ang) * ry
        pz = cz + 0.005 * math.sin(ang * 4.0)
        rad_dir = Vector((math.cos(ang), math.sin(ang), 0)).normalized()
        up_dir = Vector((0, 0, 1))
        ring = []
        for s in range(8):
            a2 = 2 * math.pi * s / 8
            ring.append(bm.verts.new(Vector((px, py, pz)) + rad_dir * (math.cos(a2) * tube_r) + up_dir * (math.sin(a2) * tube_r)))
        if prev_ring:
            for s in range(8):
                s2 = (s + 1) % 8
                f = bm.faces.new([prev_ring[s], prev_ring[s2], ring[s2], ring[s]])
                f.material_index = 0
        else:
            first_ring = ring
        prev_ring = ring
    for s in range(8):
        s2 = (s + 1) % 8
        f = bm.faces.new([prev_ring[s], prev_ring[s2], first_ring[s2], first_ring[s]])
        f.material_index = 0

    # 7 arched crown spires (tallest in front +Y!)
    front_ang = math.pi / 2.0
    spire_specs = [
        (0.0, 0.068),
        (0.42, 0.046), (-0.42, 0.046),
        (0.88, 0.036), (-0.88, 0.036),
        (1.42, 0.024), (-1.42, 0.024),
    ]
    for d_ang, sh in spire_specs:
        ang = front_ang + d_ang
        bx = cx + math.cos(ang) * rx
        by = cy + math.sin(ang) * ry
        # Twin slender filigree arch prongs meeting at tip
        for side in (-1, 1):
            a0 = ang + side * 0.16
            p0 = Vector((cx + math.cos(a0) * rx, cy + math.sin(a0) * ry, cz))
            p1 = Vector((cx + math.cos(ang + side * 0.06) * (rx * 1.04), cy + math.sin(ang + side * 0.06) * (ry * 1.04), cz + sh * 0.58))
            p2 = Vector((bx * 1.02 - cx * 0.02, by * 1.02 - cy * 0.02, cz + sh))
            # Thin pyramid-ribbon bar along arch
            for a, b in ((p0, p1), (p1, p2)):
                mid = (a + b) * 0.5
                vec = b - a
                ln = vec.length
                q = Vector((0, 0, 1)).rotation_difference(vec.normalized())
                m = Matrix.Translation(mid) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((0.0028, 0.0028, ln * 0.5, 1.0))
                bmesh.ops.create_cube(bm, size=2.0, matrix=m)
        # Sparkling 4-point star jewel atop main front & side spires!
        if abs(d_ang) < 0.95:
            sr = 0.020 if d_ang == 0 else (0.013 if abs(d_ang) < 0.5 else 0.009)
            tip = Vector((bx * 1.02 - cx * 0.02, by * 1.02 - cy * 0.02, cz + sh + sr * 0.4))
            make_star_4pt(bm, tip, sr, sr * 0.25, rot_euler=(0, 0, ang - math.pi / 2), mat_idx=1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Gem_TiaraCrown")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Gem_TiaraCrown", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat_gold)
    obj.data.materials.append(mat_star_glow)
    set_smooth(obj)
    return obj


def build_cat_ear(name, side_sign, head_pos, mat_outer, mat_inner_pink):
    """Tall pointed triangular fluffy lavender-blue cat ear with front-facing (+Y) soft pink inner fur."""
    hx, hy, hz = head_pos
    base = Vector((hx + side_sign * 0.088, hy + 0.022, hz + 0.165))
    bm = bmesh.new()
    segs_u = 12
    segs_v = 10
    outer_g, inner_g = [], []
    # Graceful upright pointed cat-ear angle!
    rot_m = Euler((-0.10, side_sign * 0.24, side_sign * 0.18)).to_matrix()
    for i in range(segs_u + 1):
        u = i / segs_u  # 0 base -> 1 sharp pointed tip!
        h = 0.132 * u
        # Classic pointed anime cat ear taper (broad base -> graceful rounded-point tip)
        w = 0.058 * ((1.0 - u) ** 0.88) + 0.004 * (1.0 - u)
        back_curve = -0.014 * (u ** 1.7)
        ro, ri = [], []
        for j in range(segs_v + 1):
            v = (j / segs_v) * 2.0 - 1.0  # -1 .. +1 across width
            px = v * w
            # Front (+Y) recessed inner ear cup, back (-Y) plush rounded ear shell!
            py_front = 0.014 - 0.012 * (1.0 - v * v) * (1.0 - 0.45 * u) + back_curve
            py_back = -0.024 * (1.0 - 0.55 * v * v) * (1.0 - 0.72 * u) + back_curve
            ro.append(bm.verts.new(base + rot_m @ Vector((px, py_back, h))))
            ri.append(bm.verts.new(base + rot_m @ Vector((px, py_front, h))))
        outer_g.append(ro)
        inner_g.append(ri)
    for i in range(segs_u):
        for j in range(segs_v):
            fo = bm.faces.new([outer_g[i][j+1], outer_g[i+1][j+1], outer_g[i+1][j], outer_g[i][j]])
            fo.material_index = 0
            # Front (+Y) triangular inner fur region is soft pastel pink!
            u_mid = (i + 0.5) / segs_u
            is_inner = (0.10 <= u_mid <= 0.76) and (2 <= j <= segs_v - 3)
            fi = bm.faces.new([inner_g[i][j], inner_g[i+1][j], inner_g[i+1][j+1], inner_g[i][j+1]])
            fi.material_index = 1 if is_inner else 0
    for i in range(segs_u):
        bm.faces.new([outer_g[i][0], inner_g[i][0], inner_g[i+1][0], outer_g[i+1][0]]).material_index = 0
        bm.faces.new([inner_g[i][-1], outer_g[i][-1], outer_g[i+1][-1], inner_g[i+1][-1]]).material_index = 0
    for j in range(segs_v):
        bm.faces.new([outer_g[0][j], outer_g[0][j+1], inner_g[0][j+1], inner_g[0][j]]).material_index = 0
        bm.faces.new([inner_g[-1][j], inner_g[-1][j+1], outer_g[-1][j+1], outer_g[-1][j]]).material_index = 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat_outer)
    obj.data.materials.append(mat_inner_pink)
    set_smooth(obj)
    return obj


def build_star_hairclip(head_pos, mat_lav_metal, mat_gold):
    """Gemini's iconic 4-point lavender-silver star clip + dangling mini star on left temple (-X)."""
    hx, hy, hz = head_pos
    c = Vector((hx - 0.118, hy + 0.056, hz + 0.118))
    bm = bmesh.new()
    make_star_4pt(bm, c, 0.044, 0.011, rot_euler=(0.12, -0.24, -0.58), mat_idx=0)
    make_star_4pt(bm, c + Vector((0, 0.008, 0)), 0.024, 0.009, rot_euler=(0.12, -0.24, -0.58), mat_idx=1)
    # Dangling mini star charm
    make_star_4pt(bm, c + Vector((-0.014, -0.006, -0.082)), 0.014, 0.005, rot_euler=(0, 0, -0.4), mat_idx=1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Gem_StarClip")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Gem_StarClip", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat_lav_metal)
    obj.data.materials.append(mat_gold)
    return obj


def build_ahoge(head_pos, mat_hair):
    hx, hy, hz = head_pos
    ctrl = [
        (hx + 0.000, hy + 0.024, hz + 0.198),
        (hx + 0.010, hy + 0.032, hz + 0.246),
        (hx + 0.046, hy + 0.022, hz + 0.274),
        (hx + 0.086, hy + 0.008, hz + 0.258),
        (hx + 0.098, hy - 0.005, hz + 0.218),
    ]
    pts = _catmull_rom(ctrl, samples_per_seg=5)
    n = len(pts)
    rads = [(max(0.011 * (1 - 0.78 * (i/(n-1))**2), 0.0014), max(0.006 * (1 - 0.78 * (i/(n-1))**2), 0.0009)) for i in range(n)]
    return loft_tube_mesh("Gem_Ahoge", pts, rads, segs=12, mat=mat_hair)


def build_fluffy_cat_tail(hip_pos, mat_tail_blue, mat_tail_pink):
    """Graceful S-curved fluffy Gemini cat tail with blue->lavender->pink tip material blend."""
    hx, hy, hz = hip_pos
    ctrl = [
        (hx, hy - 0.055, hz - 0.010),
        (hx - 0.055, hy - 0.165, hz - 0.095),
        (hx - 0.145, hy - 0.275, hz - 0.165),
        (hx - 0.245, hy - 0.345, hz - 0.125),
        (hx - 0.315, hy - 0.365, hz - 0.020),
        (hx - 0.338, hy - 0.340, hz + 0.105),
    ]
    pts = _catmull_rom(ctrl, samples_per_seg=5)
    n = len(pts)
    rads = []
    for i in range(n):
        u = i / (n - 1)
        r = 0.036 + 0.018 * math.sin(u * math.pi * 0.85)
        if u > 0.86:
            r *= max(0.28, 1.0 - (u - 0.86) * 5.0)
        rads.append((r, r))
    obj = loft_tube_mesh("Gem_CatTail", pts, rads, segs=18, mat=mat_tail_blue)
    obj.data.materials.append(mat_tail_pink)
    # Assign rose-pink material to fluffy tail tip (last 28%!)
    tip_z = pts[int(n * 0.72)].x
    for p in obj.data.polygons:
        if p.center.x < tip_z:
            p.material_index = 1
    return obj, ctrl


# ---------------------------------------------------------------------------
# Animation Helpers (World-Space Delta Rotations)
# ---------------------------------------------------------------------------
def world_rot_bone(pb, rx_deg=0.0, ry_deg=0.0, rz_deg=0.0, rest_cache=None):
    q_rest_w = rest_cache[pb.name]
    q_delta_w = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), 'XYZ').to_quaternion()
    if pb.parent:
        inherited_w = pb.parent.matrix.to_quaternion() @ rest_cache[pb.parent.name].inverted() @ q_rest_w
    else:
        inherited_w = q_rest_w
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = inherited_w.inverted() @ (q_delta_w @ inherited_w)
    bpy.context.view_layer.update()


def set_pose_frame(arm, rest_cache, frame, pose_dict, hip_offset=(0, 0, 0)):
    bpy.context.scene.frame_set(frame)
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    hips = arm.pose.bones.get("J_Bip_C_Hips")
    if hips:
        hips.location = arm.data.bones["J_Bip_C_Hips"].matrix_local.to_3x3().inverted() @ Vector(hip_offset)
        bpy.context.view_layer.update()
        hips.keyframe_insert(data_path="location", frame=frame)
    ordered = [
        "J_Bip_C_Hips", "J_Bip_C_Spine", "J_Bip_C_Chest", "J_Bip_C_UpperChest",
        "J_Bip_C_Neck", "J_Bip_C_Head",
        "Gem_CatEar_L", "Gem_CatEar_R",
        "Gem_Tail_01", "Gem_Tail_02", "Gem_Tail_03", "Gem_Tail_04",
        "J_Bip_L_UpperArm", "J_Bip_L_LowerArm", "J_Bip_L_Hand",
        "J_Bip_R_UpperArm", "J_Bip_R_LowerArm", "J_Bip_R_Hand",
        "J_Bip_L_UpperLeg", "J_Bip_L_LowerLeg", "J_Bip_L_Foot",
        "J_Bip_R_UpperLeg", "J_Bip_R_LowerLeg", "J_Bip_R_Foot",
    ]
    for bn in ordered:
        pb = arm.pose.bones.get(bn)
        if not pb:
            continue
        rx, ry, rz = pose_dict.get(bn, (0, 0, 0))
        if abs(rx) + abs(ry) + abs(rz) > 1e-4:
            world_rot_bone(pb, rx, ry, rz, rest_cache)
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = 30

    # 1. Import Victoria_Rubin.vrm (CC0 puffy sleeves, pleated skirt, gold 4-pt stars & 41 face Shape Keys!)
    bpy.ops.import_scene.gltf(filepath=VR_VRM)
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    vr_face = bpy.data.objects.get("Face")
    vr_hair = bpy.data.objects.get("Hair001")
    vr_ico = bpy.data.objects.get("Icosphere")
    for junk in (vr_hair, vr_ico):
        if junk:
            bpy.data.objects.remove(junk, do_unlink=True)
    for pb in arm.pose.bones:
        pb.custom_shape = None

    head_pos = (arm.matrix_world @ arm.data.bones["J_Bip_C_Head"].head_local).copy()
    hip_pos = (arm.matrix_world @ arm.data.bones["J_Bip_C_Hips"].head_local).copy()

    # 2. Import Sendagaya_Shino.vrm CC0 long flowing Hair001 & fit onto Gemini's head!
    before_objs = set(sc.objects)
    bpy.ops.import_scene.gltf(filepath=SHINO_VRM)
    new_objs = set(sc.objects) - before_objs
    shino_arm = next(o for o in new_objs if o.type == 'ARMATURE')
    shino_head = (shino_arm.matrix_world @ shino_arm.data.bones["J_Bip_C_Head"].head_local).copy()
    long_hair = next(o for o in new_objs if o.type == 'MESH' and "Hair" in o.name)
    lh_world = long_hair.matrix_world.copy()
    long_hair.parent = None
    long_hair.matrix_world = Matrix.Translation(head_pos - shino_head + Vector((0, 0.004, 0.008))) @ lh_world
    long_hair.name = "Gem_LongHair"
    for m in list(long_hair.modifiers):
        long_hair.modifiers.remove(m)
    long_hair.vertex_groups.clear()
    for o in new_objs:
        if o != long_hair:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    long_hair.select_set(True)
    bpy.context.view_layer.objects.active = long_hair
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Weight hair smoothly (crown -> Head, lower draping strands -> blend Head + UpperChest)
    vg_h = long_hair.vertex_groups.new(name="J_Bip_C_Head")
    vg_c = long_hair.vertex_groups.new(name="J_Bip_C_UpperChest")
    for v in long_hair.data.vertices:
        vz = v.co.z
        if vz >= head_pos.z - 0.06:
            vg_h.add([v.index], 1.0, 'REPLACE')
        elif vz <= head_pos.z - 0.34:
            vg_h.add([v.index], 0.38, 'REPLACE')
            vg_c.add([v.index], 0.62, 'REPLACE')
        else:
            t = (head_pos.z - 0.06 - vz) / 0.28
            vg_h.add([v.index], 1.0 - 0.62 * t, 'REPLACE')
            vg_c.add([v.index], 0.62 * t, 'REPLACE')
    long_hair.parent = arm
    long_hair.matrix_parent_inverse = Matrix.Identity(4)
    long_hair.modifiers.new("Armature", 'ARMATURE').object = arm

    # 3. Clean & Rename EXACT 12 VTuber Face Morph Targets / BlendShapes on `Face`!
    sk = vr_face.data.shape_keys
    if sk:
        mapping = {
            "target_14": "blink_L",
            "target_13": "blink_R",
            "target_29": "mouth_a",
            "target_30": "mouth_i",
            "target_31": "mouth_u",
            "target_32": "mouth_e",
            "target_33": "mouth_o",
            "target_2": "smile",
            "target_4": "surprised",
            "target_0": "angry",
            "target_6": "brow_up",
            "target_8": "brow_down",
        }
        keep_names = set(mapping.values()) | {"Basis"}
        for old_n, new_n in mapping.items():
            kb = sk.key_blocks.get(old_n)
            if kb:
                kb.name = new_n
        # Remove unused extra targets so GLB stays compact & clean for WebGL VTuber!
        for kb in list(sk.key_blocks):
            if kb.name not in keep_names:
                vr_face.shape_key_remove(kb)
        print("FINAL FACE MORPHS:", [kb.name for kb in vr_face.data.shape_keys.key_blocks if kb.name != 'Basis'])

    # 4. Restyle ALL Gemini PBR Textures (clean Principled BSDF for glTF 2.0!)
    for mat in bpy.data.materials:
        mn = mat.name
        if "EyeIris" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_EyeIris.png"), roughness=0.22, alpha_clip=False)
        elif "Face_00_SKIN" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_FaceSkin.png"), roughness=0.76, alpha_clip=False)
        elif "FaceBrow" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_FaceBrow.png"), roughness=0.75, alpha_clip=True)
        elif "Tops_01_CLOTH" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_Tops.png"), roughness=0.62, alpha_clip=True)
        elif "Body_00_SKIN" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_BodySkin.png"), roughness=0.72, alpha_clip=False)
        elif "Shoes_01_CLOTH" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_Shoes.png"), roughness=0.45, alpha_clip=True)
        elif "HairBack_00_HAIR" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_HairBack.png"), roughness=0.42, alpha_clip=True)
        elif "Hair_00_HAIR_01" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_Hair01.png"), roughness=0.40, alpha_clip=True)
        elif "Hair_00_HAIR_02" in mn:
            replace_material_image(mat, os.path.join(TEX_DIR, "gem_Hair02.png"), roughness=0.40, alpha_clip=True)
        elif mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf:
                bsdf.inputs["Roughness"].default_value = 0.65

    # Signature PBR accessory materials
    mat_gold = make_pbr_mat("Gem_ChampagneGold", (0.94, 0.80, 0.46), roughness=0.22, metallic=0.92)
    mat_star_glow = make_pbr_mat("Gem_StarGlow", (1.0, 0.94, 0.72), roughness=0.18, metallic=0.2, emission=(1.0, 0.90, 0.56), emission_strength=2.2)
    mat_ear_lav = make_pbr_mat("Gem_EarLavender", (0.58, 0.54, 0.94), roughness=0.58, metallic=0.0)
    mat_ear_pink = make_pbr_mat("Gem_EarPinkInner", (0.98, 0.72, 0.84), roughness=0.66, metallic=0.0)
    mat_ahoge_lav = make_pbr_mat("Gem_AhogeBlueLav", (0.48, 0.56, 0.96), roughness=0.42, metallic=0.05)
    mat_tail_blue = make_pbr_mat("Gem_TailBlueLav", (0.50, 0.62, 0.96), roughness=0.55, metallic=0.0)
    mat_tail_pink = make_pbr_mat("Gem_TailPinkTip", (0.98, 0.60, 0.78), roughness=0.55, metallic=0.0)
    mat_clip_lav = make_pbr_mat("Gem_ClipLavenderSilver", (0.76, 0.72, 0.96), roughness=0.25, metallic=0.78)

    # 5. Build Gemini Signature 3D Accessories
    tiara = build_floating_tiara_crown(head_pos, mat_gold, mat_star_glow)
    ear_l = build_cat_ear("Gem_CatEar_L", -1, head_pos, mat_ear_lav, mat_ear_pink)
    ear_r = build_cat_ear("Gem_CatEar_R", +1, head_pos, mat_ear_lav, mat_ear_pink)
    star_clip = build_star_hairclip(head_pos, mat_clip_lav, mat_gold)
    ahoge = build_ahoge(head_pos, mat_ahoge_lav)
    tail_obj, tail_ctrl = build_fluffy_cat_tail(hip_pos, mat_tail_blue, mat_tail_pink)

    # 6. Add articulated Cat Ear + 4-bone Cat Tail + Tiara bones to Armature!
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    head_eb = eb["J_Bip_C_Head"]
    hip_eb = eb["J_Bip_C_Hips"]

    for sgn, bn in ((-1, "Gem_CatEar_L"), (+1, "Gem_CatEar_R")):
        nb = eb.new(bn)
        nb.head = arm.matrix_world.inverted() @ (head_pos + Vector((sgn * 0.092, 0.016, 0.168)))
        nb.tail = arm.matrix_world.inverted() @ (head_pos + Vector((sgn * 0.130, 0.002, 0.270)))
        nb.parent = head_eb
    nb_t = eb.new("Gem_Tiara")
    nb_t.head = arm.matrix_world.inverted() @ (head_pos + Vector((0, -0.010, 0.278)))
    nb_t.tail = arm.matrix_world.inverted() @ (head_pos + Vector((0, -0.010, 0.348)))
    nb_t.parent = head_eb

    tail_pts = [Vector(tail_ctrl[0]), Vector(tail_ctrl[1]), Vector(tail_ctrl[3]), Vector(tail_ctrl[4]), Vector(tail_ctrl[5])]
    prev_b = hip_eb
    tail_bnames = []
    for i in range(4):
        bn = f"Gem_Tail_0{i+1}"
        tail_bnames.append(bn)
        nb = eb.new(bn)
        nb.head = arm.matrix_world.inverted() @ tail_pts[i]
        nb.tail = arm.matrix_world.inverted() @ tail_pts[i + 1]
        nb.parent = prev_b
        nb.use_connect = (i > 0)
        prev_b = nb
    bpy.ops.object.mode_set(mode='OBJECT')

    bind_static_to_bone(tiara, arm, "Gem_Tiara")
    bind_static_to_bone(ear_l, arm, "Gem_CatEar_L")
    bind_static_to_bone(ear_r, arm, "Gem_CatEar_R")
    bind_static_to_bone(star_clip, arm, "J_Bip_C_Head")
    bind_static_to_bone(ahoge, arm, "J_Bip_C_Head")

    # Smooth cat tail weights along arc
    tail_obj.parent = arm
    tail_obj.matrix_parent_inverse = Matrix.Identity(4)
    vgs = [tail_obj.vertex_groups.new(name=bn) for bn in tail_bnames]
    xs = tail_pts[0].x
    xe = tail_pts[-1].x
    for v in tail_obj.data.vertices:
        t = max(0.0, min(0.999, (v.co.x - xs) / (xe - xs + 1e-6)))
        fi = t * 3.0
        i0 = int(fi)
        i1 = min(i0 + 1, 3)
        w1 = fi - i0
        vgs[i0].add([v.index], 1.0 - w1, 'REPLACE')
        if i1 != i0 and w1 > 1e-4:
            vgs[i1].add([v.index], w1, 'REPLACE')
    tail_obj.modifiers.new("Armature", 'ARMATURE').object = arm

    # 7. Author clean VTuber `Idle` looping NLA animation!
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    rest_cache = {b.name: b.matrix_local.to_quaternion() for b in arm.data.bones}

    idle_a = {
        "J_Bip_C_Hips": (0, 0, -2),
        "J_Bip_C_Spine": (0, 0, 2),
        "J_Bip_C_Head": (2, 0, 0),
        "J_Bip_L_UpperArm": (-4, -68, 6),
        "J_Bip_L_LowerArm": (-16, 0, 12),
        "J_Bip_R_UpperArm": (-4, 68, -6),
        "J_Bip_R_LowerArm": (-16, 0, -12),
        "Gem_CatEar_L": (0, 0, -3),
        "Gem_CatEar_R": (0, 0, 3),
        "Gem_Tail_01": (0, 0, -5),
        "Gem_Tail_02": (0, 0, -8),
        "Gem_Tail_03": (4, 0, -10),
        "Gem_Tail_04": (6, 0, -10),
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "J_Bip_C_Spine": (-2, 0, -2),
        "J_Bip_C_Head": (-2, 2, 2),
        "Gem_CatEar_L": (2, 0, 4),
        "Gem_CatEar_R": (-2, 0, -4),
        "Gem_Tail_01": (0, 0, 6),
        "Gem_Tail_02": (0, 0, 10),
        "Gem_Tail_03": (-3, 0, 12),
        "Gem_Tail_04": (-5, 0, 10),
    })
    act = bpy.data.actions.new(name="Idle")
    arm.animation_data_create()
    arm.animation_data.action = act
    for fr, ho, pd in ((1, (0, 0, 0.0), idle_a), (30, (0, 0, 0.008), idle_b), (60, (0, 0, 0.0), idle_a)):
        set_pose_frame(arm, rest_cache, fr, pd, hip_offset=ho)
    tr = arm.animation_data.nla_tracks.new()
    tr.name = "Idle"
    st = tr.strips.new("Idle", 1, act)
    st.action_frame_start = 1; st.action_frame_end = 60
    arm.animation_data.action = None
    bpy.ops.object.mode_set(mode='OBJECT')

    # Save clean .blend
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"SAVED BLEND: {OUT_BLEND}")

    # Export clean glTF 2.0 `.glb` WITH Morph Targets (Shape Keys) + Armature + Idle!
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_yup=True,
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips=True,
        export_materials='EXPORT',
    )
    print(f"EXPORTED GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB)//1024} KB)")

    # 8. Render 4-View QA + 6-Expression BlendShape Showcase!
    setup_lighting(sc)

    def render_cam(fn, cam_loc, look_at, lens=50, w=800, h=680):
        cam = bpy.data.objects.get("QA_Cam")
        if not cam:
            bpy.ops.object.camera_add()
            cam = bpy.context.active_object
            cam.name = "QA_Cam"
        cam.location = Vector(cam_loc)
        cam.rotation_euler = (Vector(look_at) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.camera = cam
        sc.render.engine = 'BLENDER_EEVEE'
        sc.render.resolution_x = w; sc.render.resolution_y = h
        sc.render.image_settings.file_format = 'PNG'
        outp = os.path.join(TMP_DIR, fn)
        sc.render.filepath = outp
        bpy.ops.render.render(write_still=True)
        return outp

    sc.frame_set(1)
    bpy.context.view_layer.update()
    render_cam("front.png", (0.0, 3.65, 1.00), (0.0, 0.0, 0.92), lens=46)
    render_cam("side.png", (3.65, -0.15, 1.00), (0.0, -0.12, 0.92), lens=46)
    render_cam("back.png", (0.0, -3.70, 1.02), (0.0, -0.10, 0.90), lens=46)
    render_cam("quarter.png", (1.65, 2.35, 1.48), (0.0, 0.02, 1.38), lens=50)

    # Render 6 real BlendShape expression close-ups!
    expr_sets = [
        ("exp_neutral.png", {}),
        ("exp_smile.png", {"smile": 1.0}),
        ("exp_blink.png", {"blink_L": 1.0, "blink_R": 1.0, "smile": 0.4}),
        ("exp_mouth_a.png", {"mouth_a": 1.0, "brow_up": 0.7}),
        ("exp_surprised.png", {"surprised": 1.0, "mouth_o": 0.85, "brow_up": 1.0}),
        ("exp_angry.png", {"angry": 1.0, "brow_down": 1.0, "mouth_i": 0.4}),
    ]
    for fn, vals in expr_sets:
        for kb in vr_face.data.shape_keys.key_blocks:
            if kb.name != 'Basis':
                kb.value = vals.get(kb.name, 0.0)
        bpy.context.view_layer.update()
        render_cam(fn, (0.0, 1.16, 1.59), (0.0, 0.02, 1.58), lens=64, w=512, h=512)
    print("GEMINI RENDERS READY!")


def setup_lighting(sc):
    world = bpy.data.worlds.new("GemStudio")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.16, 0.28, 1.0)
        bg.inputs[1].default_value = 0.95
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.6, depth=0.04, location=(0, 0, -0.02))
    fl = bpy.context.active_object
    fl.data.materials.append(make_pbr_mat("QA_Floor", (0.11, 0.13, 0.24), roughness=0.72))
    for loc, e, col, sz in [
        ((2.2, 2.8, 3.2), 260, (1.0, 0.97, 0.96), 2.0),
        ((-2.2, 2.4, 1.7), 150, (0.86, 0.90, 1.0), 2.4),
        ((-2.4, -2.5, 2.6), 220, (0.95, 0.72, 1.0), 2.0),
        ((1.8, -2.6, 2.2), 180, (0.72, 0.86, 1.0), 2.4),
    ]:
        bpy.ops.object.light_add(type='AREA', location=loc)
        lt = bpy.context.active_object
        lt.data.energy = e; lt.data.size = sz; lt.data.color = col
        lt.rotation_euler = (Vector((0, 0, 1.0)) - lt.location).to_track_quat('-Z', 'Y').to_euler()


if __name__ == "__main__":
    build()
