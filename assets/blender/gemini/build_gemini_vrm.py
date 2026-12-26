"""
Cyber Pantheon — Gemini-chan (哈基米) VRM 1.0 MToon Upgrade Pipeline
Blender 5.3.1 + Direct glTF 2.0 -> VRM 1.0 (VRMC_vrm + VRMC_materials_mtoon + VRMC_springBone)

Upgrades from `gemini_vtuber.blend` (6.5-7.2 head PBR glTF):
  1. Adorable ~4.85-head petite anime VTuber proportions (smooth C0 continuous warp
     across ALL meshes, ALL Shape Keys, and ALL Armature bones; shoes stay unflattened at Y=0).
  2. VRM 1.0 canonical orientation (+Z forward, right arm -X, left arm +X) via clean
     180° Z-rotation (det=+1, preserves winding & normals).
  3. Spherized face skin normals (eliminates ugly nose/cheek shadows for true 2D cel look).
  4. Articulated hair spring chains (`Gem_HairBack_L/C/R`, `Gem_HairSide_L/R`) +
     cat ear tip bones (`Gem_CatEar_L/R_End`) + 4-bone cat tail (`Gem_Tail_01..04`)
     with real VRM 1.0 `VRMC_springBone` + head/chest/hips colliders.
  5. Full VRM 1.0 `VRMC_materials_mtoon` (linear-space calibrated warm-peach shadows,
     tinted/colored world-space outlines, luminous eye highlights, doubleSided hair/cloth,
     exact renderQueueOffsetNumber layering matching original VRoid eye stack).
  6. Full VRM 1.0 `VRMC_vrm` Humanoid (54 bones), LookAt, FirstPerson & Expressions
     (`blinkLeft`, `blinkRight`, `blink`, `aa`, `ih`, `ou`, `ee`, `oh`, `happy`,
      `relaxed`, `surprised`, `angry`, `neutral`) — STRICTLY NO `:3` cat mouth.
"""
import json
import math
import os
import struct
import bpy
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
IN_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber.blend")
OUT_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber_vrm.blend")
OUT_TMP_GLB = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/gemini_vrm_base.glb"
OUT_VRM = "/media/zhuelly/Project/Developer/VideoIdea/website/cyber-pantheon-vtuber/public/assets/models/gemini_vtuber.vrm"
QA_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vrm_qa"
os.makedirs(os.path.dirname(OUT_TMP_GLB), exist_ok=True)
os.makedirs(os.path.dirname(OUT_VRM), exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def srgb_hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    vals = [int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)]
    return [round((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4), 5) for c in vals]


# ---------------------------------------------------------------------------
# 1. Continuous C0 Anime Chibi-Cute Proportion Warp (7.2 -> ~4.85 heads!)
# ---------------------------------------------------------------------------
NECK_TOP_Z = 1.475      # Base of head scale pivot
HIP_Z = 0.975
SHOES_Z = 0.145         # Keep Mary Jane shoes unflattened!
TORSO_TOP_Z = 1.420

# Output Z anchors after vertical compression
NEW_SHOES_Z = 0.145
NEW_HIP_Z = NEW_SHOES_Z + (HIP_Z - SHOES_Z) * 0.91          # ~0.900 (slender graceful legs!)
NEW_TORSO_TOP_Z = NEW_HIP_Z + (TORSO_TOP_Z - HIP_Z) * 0.94  # ~1.318 (refined adult/teen waist & torso!)
NEW_NECK_TOP_Z = NEW_TORSO_TOP_Z + (NECK_TOP_Z - TORSO_TOP_Z) * 0.95  # ~1.370

HEAD_SX = 1.09   # Crisp natural anime head ratio (~6.25 heads, Genshin/KizunaAI aesthetic!)
HEAD_SY = 1.06
HEAD_SZ = 1.08   # ~0.238 * 1.08 = 0.257m head height -> ~6.3 heads tall!


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / max(1e-6, edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def warp_pos(p):
    """Smooth continuous warp from 7.2-head sample to ~4.85-head cute Gemini + VRM 1.0 (+Z face)."""
    x, y, z = float(p[0]), float(p[1]), float(p[2])

    # Z mapping (continuous piecewise linear, shoes preserved 1:1!)
    if z <= SHOES_Z:
        nz = max(0.0, z) if z >= 0.0 else z
        sx = sy = 1.0
    elif z <= HIP_Z:
        t = (z - SHOES_Z) / (HIP_Z - SHOES_Z)
        nz = NEW_SHOES_Z + t * (NEW_HIP_Z - NEW_SHOES_Z)
        # Slightly softer/fuller cute legs, skirt keeps flare
        sx = 1.02
        sy = 1.00
    elif z <= TORSO_TOP_Z:
        t = (z - HIP_Z) / (TORSO_TOP_Z - HIP_Z)
        nz = NEW_HIP_Z + t * (NEW_TORSO_TOP_Z - NEW_HIP_Z)
        # Gentle slimming of shoulder span for petite silhouette (preserve skirt width below)
        slim = smoothstep(0.45, 0.95, t)
        sx = 1.0 - 0.08 * slim
        sy = 1.0 - 0.04 * slim
    elif z <= NECK_TOP_Z:
        t = (z - TORSO_TOP_Z) / (NECK_TOP_Z - TORSO_TOP_Z)
        nz = NEW_TORSO_TOP_Z + t * (NEW_NECK_TOP_Z - NEW_TORSO_TOP_Z)
        sx = 0.92 + (HEAD_SX - 0.92) * smoothstep(0.25, 1.0, t)
        sy = 0.96 + (HEAD_SY - 0.96) * smoothstep(0.25, 1.0, t)
    else:
        # Head + hair + ears + tiara + ahoge region
        dz = z - NECK_TOP_Z
        nz = NEW_NECK_TOP_Z + dz * HEAD_SZ
        sx = HEAD_SX
        sy = HEAD_SY

    # Keep lower hanging back hair draping cleanly past neck scaled nicely with head
    # (handled automatically because x/y scale blends smoothly across neck!)
    # Gentle cheek roundness for mid-face? Keep continuous with eyes & hair!
    nx = x * sx
    ny = (y + 0.006) * sy - 0.006  # Keep head centered nicely near spine axis

    # Rotate 180° around Z so Blender (-Y) -> glTF (+Z) faces camera!
    # VRM 1.0 canonical: face looks +Z, character's RIGHT is -X, LEFT is +X.
    return Vector((-nx, -ny, nz))


def rot180_vec(v):
    return Vector((-v.x, -v.y, v.z))


def warp_scene_to_vrm1_chibi(arm, meshes):
    """Apply warp_pos to every mesh (including ALL shape keys!) and every armature bone."""
    # Ensure everything is at identity world transform before warping local coords
    for m in meshes:
        mw = m.matrix_world.copy()
        if m.data.shape_keys:
            basis = m.data.shape_keys.key_blocks[0]
            for kb in m.data.shape_keys.key_blocks:
                for pt in kb.data:
                    pt.co = warp_pos(mw @ pt.co)
            # Keep base mesh vertices strictly synced with warped Basis (critical for spherized normals & bounds!)
            for i, pt in enumerate(basis.data):
                m.data.vertices[i].co = pt.co.copy()
        else:
            for v in m.data.vertices:
                v.co = warp_pos(mw @ v.co)
        m.parent = None
        m.matrix_world = Matrix.Identity(4)
        m.data.update()

    # Warp armature bones in edit mode
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    arm_mw = arm.matrix_world.copy()
    bpy.ops.object.mode_set(mode='EDIT')
    # Record warped head/tail/roll-ish positions first
    bone_map = {}
    for eb in arm.data.edit_bones:
        bone_map[eb.name] = (
            warp_pos(arm_mw @ eb.head),
            warp_pos(arm_mw @ eb.tail),
        )
    for eb in arm.data.edit_bones:
        nh, nt = bone_map[eb.name]
        eb.head = nh
        if (nt - nh).length < 0.005:
            eb.tail = nh + Vector((0, 0, 0.02))
        else:
            eb.tail = nt
        eb.roll = 0.0

    # Add end bones for cat ears & tiara so SpringBone can calculate spring segments!
    for ear_bn in ("Gem_CatEar_L", "Gem_CatEar_R"):
        eb = arm.data.edit_bones.get(ear_bn)
        if eb and not arm.data.edit_bones.get(ear_bn + "_End"):
            end_b = arm.data.edit_bones.new(ear_bn + "_End")
            end_b.head = eb.tail.copy()
            end_b.tail = eb.tail + (eb.tail - eb.head).normalized() * 0.03
            end_b.parent = eb
            end_b.use_connect = True

    bpy.ops.object.mode_set(mode='OBJECT')
    arm.matrix_world = Matrix.Identity(4)

    # Re-parent meshes to arm keeping Armature modifier pointing to arm
    for m in meshes:
        m.parent = arm
        m.matrix_parent_inverse = Matrix.Identity(4)
        has_arm = any(md.type == 'ARMATURE' for md in m.modifiers)
        if not has_arm:
            md = m.modifiers.new("Armature", 'ARMATURE')
            md.object = arm
        else:
            for md in m.modifiers:
                if md.type == 'ARMATURE':
                    md.object = arm

    # Ensure feet bottom strictly rests at z = 0.000
    body = bpy.data.objects.get("Body")
    min_z = min(v.co.z for v in body.data.vertices)
    if abs(min_z) > 1e-4:
        shift = Vector((0, 0, -min_z))
        for m in meshes:
            if m.data.shape_keys:
                basis = m.data.shape_keys.key_blocks[0]
                for kb in m.data.shape_keys.key_blocks:
                    for pt in kb.data:
                        pt.co += shift
                for i, pt in enumerate(basis.data):
                    m.data.vertices[i].co = pt.co.copy()
            else:
                for v in m.data.vertices:
                    v.co += shift
            m.data.update()
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='EDIT')
        for eb in arm.data.edit_bones:
            eb.head += shift
            eb.tail += shift
        bpy.ops.object.mode_set(mode='OBJECT')


# ---------------------------------------------------------------------------
# 2. Build Clean Articulated Hair Spring Chains on Gem_LongHair (zero tearing!)
# ---------------------------------------------------------------------------
def build_hair_spring_bones(arm, hair_obj):
    """Create 5 clean spring bone chains (Back L/C/R + Side L/R) aligned to Gem_LongHair."""
    head_b = arm.data.bones["J_Bip_C_Head"]
    head_top_z = max(v.co.z for v in hair_obj.data.vertices)
    hair_bot_z = min(v.co.z for v in hair_obj.data.vertices)
    span_z = head_top_z - hair_bot_z

    # Remember: character faces -Y in Blender (becomes +Z in glTF!)
    # So Back Hair is at +Y, Side Hair is at +/-X near Y ~ 0.0
    chain_specs = [
        ("Gem_HairBack_C", [(0.00, 0.145, head_top_z - 0.18), (0.00, 0.165, head_top_z - 0.36), (0.00, 0.175, head_top_z - 0.54), (0.00, 0.180, hair_bot_z + 0.02)]),
        ("Gem_HairBack_L", [(0.11, 0.130, head_top_z - 0.18), (0.14, 0.148, head_top_z - 0.36), (0.16, 0.158, head_top_z - 0.54), (0.18, 0.162, hair_bot_z + 0.02)]),
        ("Gem_HairBack_R", [(-0.11, 0.130, head_top_z - 0.18), (-0.14, 0.148, head_top_z - 0.36), (-0.16, 0.158, head_top_z - 0.54), (-0.18, 0.162, hair_bot_z + 0.02)]),
        ("Gem_HairSide_L", [(0.145, -0.025, head_top_z - 0.17), (0.165, -0.015, head_top_z - 0.34), (0.175, -0.005, head_top_z - 0.50)]),
        ("Gem_HairSide_R", [(-0.145, -0.025, head_top_z - 0.17), (-0.165, -0.015, head_top_z - 0.34), (-0.175, -0.005, head_top_z - 0.50)]),
    ]

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb_head = arm.data.edit_bones["J_Bip_C_Head"]
    created_chains = {}
    for cname, pts in chain_specs:
        prev = eb_head
        bnames = []
        for i in range(len(pts) - 1):
            bn = f"{cname}_{i+1:02d}"
            nb = arm.data.edit_bones.new(bn)
            nb.head = Vector(pts[i])
            nb.tail = Vector(pts[i + 1])
            nb.parent = prev
            nb.use_connect = (i > 0)
            prev = nb
            bnames.append(bn)
        # End leaf bone
        end_bn = f"{cname}_End"
        eb_end = arm.data.edit_bones.new(end_bn)
        eb_end.head = Vector(pts[-1])
        eb_end.tail = Vector(pts[-1]) + Vector((0, 0, -0.04))
        eb_end.parent = prev
        eb_end.use_connect = True
        bnames.append(end_bn)
        created_chains[cname] = bnames
    bpy.ops.object.mode_set(mode='OBJECT')

    # Rebuild smooth soft hair weights blended with J_Bip_C_Head (so crown NEVER detaches!)
    hair_obj.vertex_groups.clear()
    vg_head = hair_obj.vertex_groups.new(name="J_Bip_C_Head")
    chain_vgs = {}
    for cname, bnames in created_chains.items():
        chain_vgs[cname] = [hair_obj.vertex_groups.new(name=bn) for bn in bnames[:-1]]

    # Precompute segment centers for distance weighting
    seg_info = []
    for cname, pts in chain_specs:
        for i in range(len(pts) - 1):
            p0, p1 = Vector(pts[i]), Vector(pts[i + 1])
            seg_info.append((cname, i, p0, p1))

    top_lock_z = head_top_z - 0.19
    for v in hair_obj.data.vertices:
        co = v.co
        if co.z >= top_lock_z:
            vg_head.add([v.index], 1.0, 'REPLACE')
            continue
        # Smoothly transition from 100% Head at top_lock_z to 90% spring bones near tips
        sway_w = min(0.88, smoothstep(top_lock_z, hair_bot_z + 0.08, co.z) * 0.88)
        head_w = 1.0 - sway_w
        # Gaussian weights over nearest chain segments (prevents hard seam tearing!)
        ws = []
        for cname, i, p0, p1 in seg_info:
            seg = p1 - p0
            t = max(0.0, min(1.0, (co - p0).dot(seg) / max(1e-6, seg.length_squared)))
            closest = p0 + seg * t
            d2 = (co - closest).length_squared
            w = math.exp(-d2 / (0.095 ** 2))
            ws.append((w, cname, i))
        ws.sort(reverse=True, key=lambda x: x[0])
        top = ws[:3]
        tot = sum(x[0] for x in top) + 1e-8
        vg_head.add([v.index], head_w, 'REPLACE')
        for w, cname, i in top:
            fw = sway_w * (w / tot)
            if fw > 0.01:
                chain_vgs[cname][i].add([v.index], fw, 'REPLACE')

    return created_chains


# ---------------------------------------------------------------------------
# 3. Spherize Face Skin Normals (Zero harsh nose/cheek cel shadows!)
# ---------------------------------------------------------------------------
def spherize_face_normals(face_obj):
    """Blend Face_00_SKIN loop normals toward a smooth forward-biased anime sphere."""
    skin_slots = {i for i, ms in enumerate(face_obj.material_slots) if "Face_00_SKIN" in ms.name}
    if not skin_slots:
        return
    mesh = face_obj.data
    xs = [v.co.x for p in mesh.polygons if p.material_index in skin_slots for vi in p.vertices for v in (mesh.vertices[vi],)]
    ys = [v.co.y for p in mesh.polygons if p.material_index in skin_slots for vi in p.vertices for v in (mesh.vertices[vi],)]
    zs = [v.co.z for p in mesh.polygons if p.material_index in skin_slots for vi in p.vertices for v in (mesh.vertices[vi],)]
    center = Vector((sum(xs)/len(xs), sum(ys)/len(ys) + 0.035, sum(zs)/len(zs) - 0.01))

    # Build per-loop custom normals (Blender 5.x normals_split_custom_set)
    corner_normals = []
    for poly in mesh.polygons:
        is_skin = poly.material_index in skin_slots
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            orig_n = mesh.vertices[vi].normal
            if is_skin:
                # Sphere normal biased slightly forward (-Y in Blender -> +Z in glTF!)
                sp = (mesh.vertices[vi].co - center).normalized()
                sp = (sp + Vector((0.0, -0.38, 0.08))).normalized()
                blended = orig_n.lerp(sp, 0.90).normalized()  # Learned 90% Genshin/Hololive spherized face blend!
                corner_normals.append(blended)
            else:
                corner_normals.append(orig_n)
    mesh.normals_split_custom_set(corner_normals)
    mesh.update()
    print(f"Spherized face skin normals around {tuple(round(c,3) for c in center)}")


# ---------------------------------------------------------------------------
# 4. Prepare Clean PBR Base Materials & Alpha Settings Before glTF Export
# ---------------------------------------------------------------------------
def configure_materials_for_vrm_export():
    """Ensure exact alpha modes matching original VRoid eye/hair/cloth stack + doubleSided."""
    for mat in list(bpy.data.materials):
        if not mat.use_nodes:
            continue
        mn = mat.name
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        if not bsdf:
            continue

        # Clear Blender metallic/glossy plastic sheen on anime textures
        bsdf.inputs["Roughness"].default_value = 0.90 if ("SKIN" in mn or "CLOTH" in mn or "HAIR" in mn) else bsdf.inputs["Roughness"].default_value
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.0 if ("SKIN" in mn or "FACE" in mn or "EYE" in mn) else 0.12
        if "Gold" in mn or "Silver" in mn:
            bsdf.inputs["Metallic"].default_value = 0.45
            bsdf.inputs["Roughness"].default_value = 0.35

        # Link alpha properly for transparent VRoid face/eye/hair/cloth textures!
        needs_blend = any(k in mn for k in ("FaceEyeline", "FaceEyelash", "FaceBrow", "EyeHighlight", "EyeExtra", "HairBack"))
        needs_mask = any(k in mn for k in ("EyeIris", "Tops_01_CLOTH", "Shoes_01_CLOTH", "Hair_00_HAIR_01", "Hair_00_HAIR_02", "Hair_00_HAIR_03", "Body_00_SKIN"))
        if tex and tex.image and (needs_blend or needs_mask):
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            if needs_blend:
                mat.surface_render_method = 'BLENDED'
            else:
                mat.surface_render_method = 'DITHERED'
            mat.use_backface_culling = False
        elif any(k in mn for k in ("Gem_Ear", "Gem_Tail", "Gem_Ahoge", "Gem_Tiara")):
            mat.use_backface_culling = False


# ---------------------------------------------------------------------------
# 5. GLB -> True VRM 1.0 Binary Compiler (VRMC_vrm + MToon 1.0 + SpringBone)
# ---------------------------------------------------------------------------
MTOON_PROFILES = {
    # Benchmark anime cel palette: zero muddy gray shadows, tinted colored lineart!
    "face_skin": {
        "shadeColorFactor": srgb_hex_to_linear("#FFE0E2"),  # Warm peach-pink anime shadow (zero gray!)
        "shadingShiftFactor": 0.25,
        "shadingToonyFactor": 0.92,
        "giEqualizationFactor": 0.90,
        "parametricRimColorFactor": [0.0, 0.0, 0.0],
        "outlineWidthMode": "worldCoordinates",
        "outlineWidthFactor": 0.00118,
        "outlineColorFactor": srgb_hex_to_linear("#88373E"),  # Learned from Mococo OutlineBody.png!
        "outlineLightingMixFactor": 0.28,
        "alphaMode": "OPAQUE",
        "doubleSided": False,
        "renderQueueOffsetNumber": 0,
    },
    "body_skin": {
        "shadeColorFactor": srgb_hex_to_linear("#FDD8DF"),
        "shadingShiftFactor": 0.16,
        "shadingToonyFactor": 0.90,
        "giEqualizationFactor": 0.84,
        "parametricRimColorFactor": srgb_hex_to_linear("#FFF0F5"),
        "parametricRimFresnelPowerFactor": 4.5,
        "parametricRimLiftFactor": 0.12,
        "rimLightingMixFactor": 0.4,
        "outlineWidthMode": "worldCoordinates",
        "outlineWidthFactor": 0.00138,
        "outlineColorFactor": srgb_hex_to_linear("#88373E"),  # Warm rosy-brown skin ink!
        "outlineLightingMixFactor": 0.30,
        "alphaMode": "MASK",
        "alphaCutoff": 0.5,
        "doubleSided": False,
        "renderQueueOffsetNumber": 0,
    },
    "eye_luminous": {
        "shadeColorFactor": [1.0, 1.0, 1.0],
        "shadingShiftFactor": 1.0,
        "shadingToonyFactor": 1.0,
        "giEqualizationFactor": 1.0,
        "outlineWidthMode": "none",
        "emissiveBoost": [0.24, 0.24, 0.24],
    },
    "face_overlay": {
        "shadeColorFactor": srgb_hex_to_linear("#F5E2EC"),
        "shadingShiftFactor": 0.82,
        "shadingToonyFactor": 0.95,
        "giEqualizationFactor": 0.93,
        "outlineWidthMode": "none",
    },
    "hair": {
        "shadeColorFactor": srgb_hex_to_linear("#C4B9EE"),  # Dreamy lavender shade!
        "shadingShiftFactor": 0.09,
        "shadingToonyFactor": 0.86,
        "giEqualizationFactor": 0.80,
        "parametricRimColorFactor": srgb_hex_to_linear("#F7D6FF"),
        "parametricRimFresnelPowerFactor": 3.8,
        "parametricRimLiftFactor": 0.20,
        "rimLightingMixFactor": 0.65,
        "outlineWidthMode": "worldCoordinates",
        "outlineWidthFactor": 0.00150,
        "outlineColorFactor": srgb_hex_to_linear("#42356B"),  # Refined indigo-plum hair lineart!
        "outlineLightingMixFactor": 0.26,
        "doubleSided": True,
    },
    "cloth": {
        "shadeColorFactor": srgb_hex_to_linear("#C2BDE6"),  # Crisp navy-lavender cel shade!
        "shadingShiftFactor": 0.05,
        "shadingToonyFactor": 0.88,
        "giEqualizationFactor": 0.76,
        "parametricRimColorFactor": srgb_hex_to_linear("#DCE4FF"),
        "parametricRimFresnelPowerFactor": 4.2,
        "parametricRimLiftFactor": 0.14,
        "rimLightingMixFactor": 0.55,
        "outlineWidthMode": "worldCoordinates",
        "outlineWidthFactor": 0.00150,
        "outlineColorFactor": srgb_hex_to_linear("#322854"),  # Refined starry-plum cloth ink!
        "outlineLightingMixFactor": 0.26,
        "doubleSided": True,
    },
    "ear_outer": {
        "shadeColorFactor": srgb_hex_to_linear("#C9C0F2"),
        "shadingShiftFactor": 0.14,
        "shadingToonyFactor": 0.88,
        "giEqualizationFactor": 0.82,
        "outlineWidthMode": "worldCoordinates",
        "outlineWidthFactor": 0.00150,
        "outlineColorFactor": srgb_hex_to_linear("#5D5B67"),  # Learned from Mococo OutlineFur.png!
        "outlineLightingMixFactor": 0.28,
        "doubleSided": True,
    },
    "ear_inner": {
        "shadeColorFactor": srgb_hex_to_linear("#FFD3E3"),
        "shadingShiftFactor": 0.25,
        "shadingToonyFactor": 0.90,
        "giEqualizationFactor": 0.88,
        "outlineWidthMode": "none",
        "doubleSided": True,
    },
    "gold": {
        "shadeColorFactor": srgb_hex_to_linear("#D9A85B"),
        "shadingShiftFactor": 0.0,
        "shadingToonyFactor": 0.78,
        "giEqualizationFactor": 0.65,
        "parametricRimColorFactor": srgb_hex_to_linear("#FFF6CE"),
        "parametricRimFresnelPowerFactor": 3.0,
        "parametricRimLiftFactor": 0.25,
        "rimLightingMixFactor": 0.7,
        "outlineWidthMode": "worldCoordinates",
        "outlineWidthFactor": 0.00110,
        "outlineColorFactor": srgb_hex_to_linear("#7A5222"),
        "outlineLightingMixFactor": 0.30,
        "emissiveBoost": [0.16, 0.12, 0.04],
    },
    "star_glow": {
        "shadeColorFactor": [1.0, 0.96, 0.82],
        "shadingShiftFactor": 1.0,
        "shadingToonyFactor": 1.0,
        "giEqualizationFactor": 1.0,
        "outlineWidthMode": "none",
        "emissiveBoost": [1.0, 0.88, 0.45],
    },
}


def pick_mtoon_ext(mat_dict):
    mn = mat_dict.get("name", "")
    mtoon = {
        "specVersion": "1.0",
    }
    if "Face_00_SKIN" in mn:
        p = MTOON_PROFILES["face_skin"]
        mat_dict["alphaMode"] = "OPAQUE"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = False
    elif "Body_00_SKIN" in mn:
        p = MTOON_PROFILES["body_skin"]
        mat_dict["alphaMode"] = "MASK"
        mat_dict["alphaCutoff"] = 0.5
        mat_dict["doubleSided"] = False
    elif "EyeIris" in mn:
        p = MTOON_PROFILES["eye_luminous"]
        mat_dict["alphaMode"] = "MASK"
        mat_dict["alphaCutoff"] = 0.5
        mat_dict["doubleSided"] = False
        mat_dict["emissiveFactor"] = [0.22, 0.20, 0.22]
        mtoon["renderQueueOffsetNumber"] = 0
    elif "EyeHighlight" in mn:
        p = MTOON_PROFILES["eye_luminous"]
        mat_dict["alphaMode"] = "BLEND"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = True
        mat_dict["emissiveFactor"] = [0.42, 0.42, 0.42]
        mtoon["transparentWithZWrite"] = False
        mtoon["renderQueueOffsetNumber"] = 2
    elif "EyeWhite" in mn:
        p = MTOON_PROFILES["eye_luminous"]
        mat_dict["alphaMode"] = "OPAQUE"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = False
        mat_dict["emissiveFactor"] = [0.08, 0.08, 0.08]
    elif "EyeExtra" in mn:
        p = MTOON_PROFILES["face_overlay"]
        mat_dict["alphaMode"] = "BLEND"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = False
        mtoon["transparentWithZWrite"] = False
        mtoon["renderQueueOffsetNumber"] = 5
    elif "FaceEyeline" in mn or "FaceEyelash" in mn or "FaceBrow" in mn:
        p = MTOON_PROFILES["face_overlay"]
        mat_dict["alphaMode"] = "BLEND"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = True
        mtoon["transparentWithZWrite"] = False
        mtoon["renderQueueOffsetNumber"] = 3 if "Eyeline" in mn else (4 if "Eyelash" in mn else 5)
    elif "FaceMouth" in mn:
        p = MTOON_PROFILES["face_overlay"]
        mat_dict["alphaMode"] = "OPAQUE"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = False
    elif "HairBack" in mn:
        p = MTOON_PROFILES["hair"]
        mat_dict["alphaMode"] = "BLEND"
        mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = True
        mtoon["transparentWithZWrite"] = True
        mtoon["renderQueueOffsetNumber"] = 0
    elif "Hair" in mn or "Ahoge" in mn or "TailBlue" in mn or "TailPink" in mn:
        p = MTOON_PROFILES["hair"]
        if "Hair_00_HAIR" in mn:
            mat_dict["alphaMode"] = "MASK"
            mat_dict["alphaCutoff"] = 0.45
        else:
            mat_dict["alphaMode"] = "OPAQUE"
            mat_dict.pop("alphaCutoff", None)
        mat_dict["doubleSided"] = True
        if "TailPink" in mn:
            p = dict(p)
            p["shadeColorFactor"] = srgb_hex_to_linear("#F6A4C6")
            p["outlineColorFactor"] = srgb_hex_to_linear("#71476E")  # Learned from Mococo OutlinePink.png!
    elif "EarPink" in mn or "EarWhiteFluff" in mn:
        p = MTOON_PROFILES["ear_inner"]
        mat_dict["doubleSided"] = True
    elif "EarLavender" in mn:
        p = MTOON_PROFILES["ear_outer"]
        mat_dict["doubleSided"] = True
    elif "StarGlow" in mn:
        p = MTOON_PROFILES["star_glow"]
        mat_dict["emissiveFactor"] = [1.0, 0.88, 0.45]
    elif "Gold" in mn or "Silver" in mn:
        p = MTOON_PROFILES["gold"]
        if "Silver" in mn:
            p = dict(p)
            p["shadeColorFactor"] = srgb_hex_to_linear("#A298D2")
            p["outlineColorFactor"] = srgb_hex_to_linear("#4B4173")
    else:
        p = MTOON_PROFILES["cloth"]
        if "Tops_01_CLOTH" in mn or "Shoes_01_CLOTH" in mn:
            mat_dict["alphaMode"] = "MASK"
            mat_dict["alphaCutoff"] = 0.45
        mat_dict["doubleSided"] = True

    # Copy MToon fields (excluding helper flags)
    for k in (
        "shadeColorFactor", "shadingShiftFactor", "shadingToonyFactor",
        "giEqualizationFactor", "parametricRimColorFactor",
        "parametricRimFresnelPowerFactor", "parametricRimLiftFactor",
        "rimLightingMixFactor", "outlineWidthMode", "outlineWidthFactor",
        "outlineColorFactor", "outlineLightingMixFactor",
    ):
        if k in p:
            mtoon[k] = p[k]

    # Bind shadeMultiplyTexture = baseColorTexture so shadows multiply cleanly with painted art!
    pbr = mat_dict.get("pbrMetallicRoughness", {})
    if "baseColorTexture" in pbr and "shadeMultiplyTexture" not in mtoon:
        mtoon["shadeMultiplyTexture"] = {"index": pbr["baseColorTexture"]["index"]}
    # Make base material pure matte (no PBR oiliness even if a viewer ignores MToon)
    pbr["metallicFactor"] = 0.0
    pbr["roughnessFactor"] = 1.0
    pbr.pop("metallicRoughnessTexture", None)

    mat_dict.setdefault("extensions", {})["VRMC_materials_mtoon"] = mtoon
    # Remove KHR_materials_unlit if present so MToon is sole authoritative shader
    mat_dict["extensions"].pop("KHR_materials_unlit", None)


VRM1_HUMANOID_MAP = {
    "hips": "J_Bip_C_Hips",
    "spine": "J_Bip_C_Spine",
    "chest": "J_Bip_C_Chest",
    "upperChest": "J_Bip_C_UpperChest",
    "neck": "J_Bip_C_Neck",
    "head": "J_Bip_C_Head",
    "leftEye": "J_Adj_L_FaceEye",
    "rightEye": "J_Adj_R_FaceEye",
    "leftUpperLeg": "J_Bip_L_UpperLeg",
    "leftLowerLeg": "J_Bip_L_LowerLeg",
    "leftFoot": "J_Bip_L_Foot",
    "leftToes": "J_Bip_L_ToeBase",
    "rightUpperLeg": "J_Bip_R_UpperLeg",
    "rightLowerLeg": "J_Bip_R_LowerLeg",
    "rightFoot": "J_Bip_R_Foot",
    "rightToes": "J_Bip_R_ToeBase",
    "leftShoulder": "J_Bip_L_Shoulder",
    "leftUpperArm": "J_Bip_L_UpperArm",
    "leftLowerArm": "J_Bip_L_LowerArm",
    "leftHand": "J_Bip_L_Hand",
    "rightShoulder": "J_Bip_R_Shoulder",
    "rightUpperArm": "J_Bip_R_UpperArm",
    "rightLowerArm": "J_Bip_R_LowerArm",
    "rightHand": "J_Bip_R_Hand",
    "leftThumbMetacarpal": "J_Bip_L_Thumb1",
    "leftThumbProximal": "J_Bip_L_Thumb2",
    "leftThumbDistal": "J_Bip_L_Thumb3",
    "leftIndexProximal": "J_Bip_L_Index1",
    "leftIndexIntermediate": "J_Bip_L_Index2",
    "leftIndexDistal": "J_Bip_L_Index3",
    "leftMiddleProximal": "J_Bip_L_Middle1",
    "leftMiddleIntermediate": "J_Bip_L_Middle2",
    "leftMiddleDistal": "J_Bip_L_Middle3",
    "leftRingProximal": "J_Bip_L_Ring1",
    "leftRingIntermediate": "J_Bip_L_Ring2",
    "leftRingDistal": "J_Bip_L_Ring3",
    "leftLittleProximal": "J_Bip_L_Little1",
    "leftLittleIntermediate": "J_Bip_L_Little2",
    "leftLittleDistal": "J_Bip_L_Little3",
    "rightThumbMetacarpal": "J_Bip_R_Thumb1",
    "rightThumbProximal": "J_Bip_R_Thumb2",
    "rightThumbDistal": "J_Bip_R_Thumb3",
    "rightIndexProximal": "J_Bip_R_Index1",
    "rightIndexIntermediate": "J_Bip_R_Index2",
    "rightIndexDistal": "J_Bip_R_Index3",
    "rightMiddleProximal": "J_Bip_R_Middle1",
    "rightMiddleIntermediate": "J_Bip_R_Middle2",
    "rightMiddleDistal": "J_Bip_R_Middle3",
    "rightRingProximal": "J_Bip_R_Ring1",
    "rightRingIntermediate": "J_Bip_R_Ring2",
    "rightRingDistal": "J_Bip_R_Ring3",
    "rightLittleProximal": "J_Bip_R_Little1",
    "rightLittleIntermediate": "J_Bip_R_Little2",
    "rightLittleDistal": "J_Bip_R_Little3",
}


def compile_glb_to_vrm1(glb_path, vrm_path, hair_chains):
    with open(glb_path, "rb") as f:
        magic, version, total_len = struct.unpack("<III", f.read(12))
        assert magic == 0x46546C67, "Invalid GLB magic"
        json_len, json_type = struct.unpack("<II", f.read(8))
        assert json_type == 0x4E4F534A, "First chunk must be JSON"
        gltf = json.loads(f.read(json_len).decode("utf-8"))
        bin_chunk = f.read()

    nodes = gltf.get("nodes", [])
    mesh_node_map = {}
    bone_node_map = {}
    skin_joint_set = set()
    for sk in gltf.get("skins", []):
        skin_joint_set.update(sk.get("joints", []))
    for idx, n in enumerate(nodes):
        nm = n.get("name", "")
        if not nm:
            continue
        if "mesh" in n:
            mesh_node_map[nm] = idx
        if idx in skin_joint_set or "mesh" not in n:
            # Prefer actual skin joints when bone & mesh share a name (e.g., Gem_CatEar_L!)
            if nm not in bone_node_map or idx in skin_joint_set:
                bone_node_map[nm] = idx

    # 1. Inject VRMC_materials_mtoon on every material
    for m in gltf.get("materials", []):
        pick_mtoon_ext(m)

    # 2. Build VRMC_vrm Humanoid mapping (strictly skin joints!)
    human_bones = {}
    missing = []
    for vrm_name, bn in VRM1_HUMANOID_MAP.items():
        if bn in bone_node_map:
            human_bones[vrm_name] = {"node": bone_node_map[bn]}
        else:
            missing.append(f"{vrm_name}->{bn}")
    print(f"VRM1 Humanoid mapped: {len(human_bones)} bones (missing={missing})")

    # 3. Build VRMC_vrm Expressions bound to `Face` morph targets (strictly mesh node!)
    face_node_idx = mesh_node_map["Face"]
    face_mesh = gltf["meshes"][nodes[face_node_idx]["mesh"]]
    target_names = face_mesh.get("extras", {}).get("targetNames", [])
    morph_idx = {nm: i for i, nm in enumerate(target_names)}
    print("VRM1 Face morph targets:", morph_idx)

    def mbind(mname, weight=1.0):
        if mname not in morph_idx:
            return []
        return [{"node": face_node_idx, "index": morph_idx[mname], "weight": weight}]

    preset_exprs = {
        "neutral": {"isBinary": False, "morphTargetBinds": []},
        "blinkLeft": {"isBinary": False, "morphTargetBinds": mbind("blink_L", 1.0)},
        "blinkRight": {"isBinary": False, "morphTargetBinds": mbind("blink_R", 1.0)},
        "blink": {"isBinary": False, "morphTargetBinds": mbind("blink_L", 1.0) + mbind("blink_R", 1.0)},
        "aa": {"isBinary": False, "morphTargetBinds": mbind("mouth_a", 1.0)},
        "ih": {"isBinary": False, "morphTargetBinds": mbind("mouth_i", 1.0)},
        "ou": {"isBinary": False, "morphTargetBinds": mbind("mouth_u", 1.0)},
        "ee": {"isBinary": False, "morphTargetBinds": mbind("mouth_e", 1.0)},
        "oh": {"isBinary": False, "morphTargetBinds": mbind("mouth_o", 1.0)},
        "happy": {
            "isBinary": False,
            "morphTargetBinds": mbind("smile", 1.0),
            "overrideBlink": "none",
            "overrideMouth": "none",
        },
        "relaxed": {
            "isBinary": False,
            "morphTargetBinds": mbind("smile", 0.6) + mbind("blink_L", 0.25) + mbind("blink_R", 0.25),
        },
        "surprised": {
            "isBinary": False,
            "morphTargetBinds": mbind("surprised", 1.0) + mbind("brow_up", 0.7) + mbind("mouth_o", 0.45),
        },
        "angry": {
            "isBinary": False,
            "morphTargetBinds": mbind("angry", 1.0) + mbind("brow_down", 0.8),
        },
    }

    # FirstPerson mesh annotation (strictly mesh nodes!)
    fp_annotations = []
    for nm in ("Body", "Face", "Gem_LongHair", "Gem_CatEar_L", "Gem_CatEar_R", "Gem_TiaraCrown", "Gem_StarClip", "Gem_Ahoge", "Gem_CatTail"):
        if nm in mesh_node_map:
            fp_annotations.append({"node": mesh_node_map[nm], "type": "auto"})

    # 4. Build VRMC_springBone (Colliders + Hair chains + Cat Ears + 4-bone Cat Tail!)
    colliders = []
    collider_groups = []
    if "J_Bip_C_Head" in bone_node_map:
        c_idx = len(colliders)
        colliders.append({"node": bone_node_map["J_Bip_C_Head"], "shape": {"sphere": {"offset": [0.0, 0.11, 0.01], "radius": 0.125}}})
        head_cg = len(collider_groups)
        collider_groups.append({"name": "Head", "colliders": [c_idx]})
    else:
        head_cg = None

    torso_cgs = []
    if "J_Bip_C_UpperChest" in bone_node_map:
        c_idx = len(colliders)
        colliders.append({"node": bone_node_map["J_Bip_C_UpperChest"], "shape": {"sphere": {"offset": [0.0, 0.03, -0.02], "radius": 0.12}}})
        torso_cgs.append(len(collider_groups))
        collider_groups.append({"name": "UpperChest", "colliders": [c_idx]})
    if "J_Bip_C_Chest" in bone_node_map:
        c_idx = len(colliders)
        colliders.append({"node": bone_node_map["J_Bip_C_Chest"], "shape": {"sphere": {"offset": [0.0, 0.0, -0.02], "radius": 0.115}}})
        torso_cgs.append(len(collider_groups))
        collider_groups.append({"name": "Chest", "colliders": [c_idx]})

    springs = []
    hair_cgs = ([head_cg] if head_cg is not None else []) + torso_cgs
    for cname, bnames in hair_chains.items():
        joints = []
        for idx, bn in enumerate(bnames):
            if bn not in bone_node_map:
                continue
            joints.append({
                "node": bone_node_map[bn],
                "hitRadius": 0.024,
                "stiffness": 0.90 if idx == 0 else 0.72,
                "gravityPower": 0.18,
                "gravityDir": [0.0, -1.0, 0.0],
                "dragForce": 0.44,
            })
        if len(joints) >= 2:
            springs.append({"name": cname, "joints": joints, "colliderGroups": hair_cgs})

    # Springy Cat Ears (strictly bone nodes, NOT same-named meshes!)
    for ear_bn in ("Gem_CatEar_L", "Gem_CatEar_R"):
        end_bn = ear_bn + "_End"
        if ear_bn in bone_node_map and end_bn in bone_node_map:
            springs.append({
                "name": ear_bn,
                "joints": [
                    {"node": bone_node_map[ear_bn], "hitRadius": 0.028, "stiffness": 2.2, "gravityPower": 0.0, "dragForce": 0.36},
                    {"node": bone_node_map[end_bn], "hitRadius": 0.020, "stiffness": 2.2, "gravityPower": 0.0, "dragForce": 0.36},
                ],
                "colliderGroups": [],
            })

    # Graceful 4-bone Cat Tail!
    tail_nodes = [f"Gem_Tail_0{i}" for i in range(1, 5) if f"Gem_Tail_0{i}" in bone_node_map]
    if len(tail_nodes) >= 2:
        springs.append({
            "name": "Gem_CatTail",
            "joints": [
                {
                    "node": bone_node_map[bn],
                    "hitRadius": 0.036,
                    "stiffness": 0.75 - i * 0.10,
                    "gravityPower": 0.04,
                    "gravityDir": [0.0, 1.0, 0.0],  # Gently buoyant cat tail!
                    "dragForce": 0.34,
                }
                for i, bn in enumerate(tail_nodes)
            ],
            "colliderGroups": [],
        })

    # 5. Assemble top-level VRM 1.0 extensions
    gltf.setdefault("extensions", {})["VRMC_vrm"] = {
        "specVersion": "1.0",
        "meta": {
            "name": "Gemini-chan (哈基米) VRM 1.0",
            "version": "2.0.0",
            "authors": ["Cyber Pantheon Production Committee (3D Artist)"],
            "copyrightInformation": "Cyber Pantheon; base meshes derived from VRoid Studio official CC0 samples (Victoria_Rubin, Sendagaya_Shino).",
            "licenseUrl": "https://vrm.dev/licenses/1.0/",
            "avatarPermission": "everyone",
            "allowExcessivelyViolentUsage": False,
            "allowExcessivelySexualUsage": False,
            "commercialUsage": "corporation",
            "allowPoliticalOrReligiousUsage": False,
            "allowAntisocialOrHateUsage": False,
            "creditNotation": "unnecessary",
            "allowRedistribution": True,
            "modification": "allowModificationRedistribution",
        },
        "humanoid": {"humanBones": human_bones},
        "firstPerson": {"meshAnnotations": fp_annotations},
        "lookAt": {
            "offsetFromHeadBone": [0.0, 0.08, 0.06],
            "type": "bone",
            "rangeMapHorizontalInner": {"inputMaxValue": 90.0, "outputScale": 10.0},
            "rangeMapHorizontalOuter": {"inputMaxValue": 90.0, "outputScale": 12.0},
            "rangeMapVerticalDown": {"inputMaxValue": 90.0, "outputScale": 10.0},
            "rangeMapVerticalUp": {"inputMaxValue": 90.0, "outputScale": 10.0},
        },
        "expressions": {"preset": preset_exprs, "custom": {}},
    }
    gltf["extensions"]["VRMC_springBone"] = {
        "specVersion": "1.0",
        "colliders": colliders,
        "colliderGroups": collider_groups,
        "springs": springs,
    }

    used = set(gltf.get("extensionsUsed", []))
    used.discard("KHR_materials_unlit")
    used.update(["VRMC_vrm", "VRMC_materials_mtoon", "VRMC_springBone"])
    gltf["extensionsUsed"] = sorted(used)

    # Write GLB v2 binary with 4-byte padded JSON chunk
    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * pad
    new_total = 12 + 8 + len(json_bytes) + len(bin_chunk)
    with open(vrm_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, new_total))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(bin_chunk)
    print(f"COMPILED VRM 1.0: {vrm_path} ({os.path.getsize(vrm_path)//1024} KB, springs={len(springs)}, mats={len(gltf.get('materials',[]))})")


# ---------------------------------------------------------------------------
# 6. Blender EEVEE MToon-Preview Renders (Inverted Hull Outlines + Flat Cel!)
# ---------------------------------------------------------------------------
def build_preview_toon_look(meshes):
    """Apply cel-like Shader-to-RGB toon look & thin plum outlines for Blender QA renders ONLY."""
    outline_mat = bpy.data.materials.new("QA_OutlinePlum")
    outline_mat.use_nodes = True
    nt = outline_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*srgb_hex_to_linear("#4B3F72"), 1.0)
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    outline_mat.use_backface_culling = True

    # Soft studio flat emission mix so QA render previews real MToon lightness (no dark shadows!)
    for m in bpy.data.materials:
        if m == outline_mat or not m.use_nodes or "QA_Floor" in m.name:
            continue
        nt = m.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        out_n = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not bsdf or not out_n:
            continue
        col_in = bsdf.inputs["Base Color"]
        tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Strength"].default_value = 0.42
        mix_s = nt.nodes.new("ShaderNodeMixShader")
        mix_s.inputs["Fac"].default_value = 0.56  # Balanced 2D cel lightness without blowing out white fabric!
        if col_in.is_linked:
            nt.links.new(col_in.links[0].from_socket, em.inputs["Color"])
        else:
            em.inputs["Color"].default_value = col_in.default_value
        nt.links.new(bsdf.outputs["BSDF"], mix_s.inputs[1])
        nt.links.new(em.outputs["Emission"], mix_s.inputs[2])
        # Preserve alpha transparency!
        if bsdf.inputs["Alpha"].is_linked:
            tr = nt.nodes.new("ShaderNodeBsdfTransparent")
            mix_a = nt.nodes.new("ShaderNodeMixShader")
            nt.links.new(bsdf.inputs["Alpha"].links[0].from_socket, mix_a.inputs["Fac"])
            nt.links.new(tr.outputs["BSDF"], mix_a.inputs[1])
            nt.links.new(mix_s.outputs["Shader"], mix_a.inputs[2])
            nt.links.new(mix_a.outputs["Shader"], out_n.inputs["Surface"])
        else:
            nt.links.new(mix_s.outputs["Shader"], out_n.inputs["Surface"])

    # Thin plum solidify outline on main opaque shells (skip CatEar so inner white tufts stay pure & soft!)
    for o in meshes:
        if o.name in ("Gem_CatEar_L", "Gem_CatEar_R", "Gem_CatTail", "Gem_LongHair", "Gem_Ahoge"):
            o.data.materials.append(outline_mat)
            idx = len(o.data.materials) - 1
            sol = o.modifiers.new("QA_Outline", 'SOLIDIFY')
            sol.thickness = -0.0022
            sol.use_flip_normals = True
            sol.material_offset = idx


def render_qa_sheets(sc, face_obj, meshes):
    # Subtle soft anime pastel studio background matching benchmark vibe
    world = bpy.data.worlds.new("VRMQAWorld")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (*srgb_hex_to_linear("#EFE9F8"), 1.0)
        bg.inputs[1].default_value = 0.95

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.2, depth=0.04, location=(0, 0, -0.02))
    fl = bpy.context.active_object
    fl_mat = bpy.data.materials.new("QA_Floor")
    fl_mat.use_nodes = True
    bsdf = fl_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb_hex_to_linear("#E4DAF5"), 1.0)
    bsdf.inputs["Roughness"].default_value = 0.9
    fl.data.materials.append(fl_mat)

    # Soft studio lighting (gentle fill, no overexposure)
    for loc, e, col, sz in [
        ((1.8, -2.8, 2.2), 145, (1.0, 0.98, 0.99), 2.8),
        ((-2.0, -2.5, 1.5), 95, (0.95, 0.92, 1.0), 2.8),
        ((0.0, 2.6, 2.0), 110, (0.92, 0.84, 1.0), 2.4),
    ]:
        bpy.ops.object.light_add(type='AREA', location=loc)
        lt = bpy.context.active_object
        lt.data.energy = e; lt.data.size = sz; lt.data.color = col
        lt.rotation_euler = (Vector((0, 0, 0.8)) - lt.location).to_track_quat('-Z', 'Y').to_euler()

    # Relax T-pose arms slightly downward for cute A-pose preview
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    bpy.context.view_layer.update()
    for bn, deg in (("J_Bip_L_UpperArm", -52), ("J_Bip_R_UpperArm", 52)):
        pb = arm.pose.bones.get(bn)
        if pb:
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler.y = math.radians(deg)
    bpy.context.view_layer.update()

    # Compute real height and head-to-body ratio for QA printout
    body = bpy.data.objects["Body"]
    body_zs = [v.co.z for v in body.data.vertices]
    face_zs = [v.co.z for v in face_obj.data.vertices]
    h_tot = max(body_zs) - min(body_zs)
    h_head = max(face_zs) - min(face_zs)
    print(f"PROPORTION CHECK: total_height={h_tot:.3f}m, head_height={h_head:.3f}m, ratio={h_tot/h_head:.2f} heads!")

    build_preview_toon_look(meshes)

    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'Standard'  # Zero ACES grayness!
    sc.render.image_settings.file_format = 'PNG'

    def shot(fn, cam_loc, look_at, lens=50, w=720, h=720):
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
        outp = os.path.join(QA_DIR, fn)
        sc.render.filepath = outp
        bpy.ops.render.render(write_still=True)

    mid_z = h_tot * 0.54
    head_z = (min(face_zs) + max(face_zs)) * 0.5
    shot("vrm_front.png", (0.0, -3.55, mid_z + 0.04), (0.0, 0.0, mid_z), lens=48)
    shot("vrm_side.png", (-3.55, 0.12, mid_z + 0.04), (0.0, 0.10, mid_z), lens=48)
    shot("vrm_back.png", (0.0, 3.55, mid_z + 0.04), (0.0, 0.05, mid_z), lens=48)
    shot("vrm_bust.png", (0.58, -1.35, head_z + 0.02), (0.0, 0.0, head_z + 0.02), lens=50)

    expr_sets = [
        ("exp_neutral.png", {}),
        ("exp_happy.png", {"smile": 1.0}),
        ("exp_blink.png", {"blink_L": 1.0, "blink_R": 1.0, "smile": 0.35}),
        ("exp_wink_l.png", {"blink_L": 1.0, "smile": 0.72}),
        ("exp_wink_r.png", {"blink_R": 1.0, "smile": 0.72}),
        ("exp_aa.png", {"mouth_a": 1.0, "brow_up": 0.5}),
        ("exp_oh.png", {"mouth_o": 1.0, "brow_up": 0.45}),
        ("exp_surprised.png", {"surprised": 1.0, "mouth_o": 0.7, "brow_up": 0.8}),
        ("exp_angry.png", {"angry": 1.0, "brow_down": 0.9, "mouth_i": 0.35}),
    ]
    for fn, vals in expr_sets:
        for kb in face_obj.data.shape_keys.key_blocks:
            if kb.name != "Basis":
                kb.value = vals.get(kb.name, 0.0)
        bpy.context.view_layer.update()
        shot(fn, (0.0, -1.12, head_z + 0.01), (0.0, -0.02, head_z + 0.01), lens=60, w=480, h=480)


def main():
    bpy.ops.wm.open_mainfile(filepath=IN_BLEND)
    sc = bpy.context.scene

    # Remove old NLA animation so exported VRM rest pose is clean T-pose (required by VRM 1.0!)
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    if arm.animation_data:
        for tr in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(tr)
        arm.animation_data.action = None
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

    meshes = [o for o in sc.objects if o.type == 'MESH']
    face_obj = bpy.data.objects["Face"]
    hair_obj = bpy.data.objects["Gem_LongHair"]

    # 1. Warp whole character into ~4.85-head cute Gemini + VRM 1.0 +Z forward!
    warp_scene_to_vrm1_chibi(arm, meshes)

    # 2. Rebuild smooth articulated hair spring bones on Gem_LongHair
    hair_chains = build_hair_spring_bones(arm, hair_obj)

    # 2.5 Upgrade Cat Ears into fluffy Hololive-grade rounded sculpted ears + ear tufts + orbiting tiara stars!
    import bmesh
    def upgrade_fluffy_cat_ear(ear_obj, bone_name, side_sgn):
        b = arm.data.bones[bone_name]
        # Tuck ear base 3.5cm down into crown hair so NO flat bottom corner ever pokes out!
        base = b.head_local.copy() + Vector((-side_sgn * 0.014, -0.002, -0.032))
        mat_outer = bpy.data.materials.get("Gem_EarLavender")
        mat_pink = bpy.data.materials.get("Gem_EarPinkInner")
        mat_fluff = bpy.data.materials.get("Gem_EarWhiteFluff") or bpy.data.materials.new("Gem_EarWhiteFluff")
        if mat_fluff.use_nodes:
            bs = next((n for n in mat_fluff.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not bs:
                nt = mat_fluff.node_tree; nt.nodes.clear()
                o = nt.nodes.new("ShaderNodeOutputMaterial"); bs = nt.nodes.new("ShaderNodeBsdfPrincipled")
                nt.links.new(bs.outputs["BSDF"], o.inputs["Surface"])
            bs.inputs["Base Color"].default_value = (*srgb_hex_to_linear("#FCF6FF"), 1.0)
            bs.inputs["Roughness"].default_value = 0.85

        bm = bmesh.new()
        segs_u, segs_v = 14, 12
        # Graceful upright anime cat ears tilting softly outward (18°) and slightly forward (-6°)
        rot_m = Euler((math.radians(-4), side_sgn * math.radians(14), side_sgn * math.radians(-4))).to_matrix()
        outer_g, inner_g = [], []
        for i in range(segs_u + 1):
            u = i / segs_u
            h = 0.148 * u
            # Slender graceful Kemonomimi triangle with rounded outer cheek silhouette
            w = 0.052 * ((1.0 - u) ** 0.88) + 0.004 * (1.0 - u)
            fwd_cup = -0.012 * (u ** 1.6)
            ro, ri = [], []
            for j in range(segs_v + 1):
                v = (j / segs_v) * 2.0 - 1.0
                px = v * w
                py_front = -0.014 + 0.016 * (1.0 - v * v) * (1.0 - 0.35 * u) + fwd_cup
                py_back = 0.036 * (1.0 - 0.62 * v * v) * (1.0 - 0.55 * u) + fwd_cup
                ro.append(bm.verts.new(base + rot_m @ Vector((px, py_back, h))))
                ri.append(bm.verts.new(base + rot_m @ Vector((px, py_front, h))))
            outer_g.append(ro)
            inner_g.append(ri)
        for i in range(segs_u):
            for j in range(segs_v):
                bm.faces.new([outer_g[i][j], outer_g[i+1][j], outer_g[i+1][j+1], outer_g[i][j+1]]).material_index = 0
                u_mid = (i + 0.5) / segs_u
                is_pink = (0.18 <= u_mid <= 0.78) and (2 <= j <= segs_v - 3)
                bm.faces.new([inner_g[i][j+1], inner_g[i+1][j+1], inner_g[i+1][j], inner_g[i][j]]).material_index = 1 if is_pink else 0
        for i in range(segs_u):
            bm.faces.new([inner_g[i][0], outer_g[i][0], outer_g[i+1][0], inner_g[i+1][0]]).material_index = 0
            bm.faces.new([outer_g[i][-1], inner_g[i][-1], inner_g[i+1][-1], outer_g[i+1][-1]]).material_index = 0
        for j in range(segs_v):
            bm.faces.new([inner_g[0][j], inner_g[0][j+1], outer_g[0][j+1], outer_g[0][j]]).material_index = 0
            bm.faces.new([outer_g[-1][j], outer_g[-1][j+1], inner_g[-1][j+1], inner_g[-1][j]]).material_index = 0
        # 2 gentle plush inner-ear fur tufts nestled inside pink ear cup (no blocky outer spikes!)
        for tu, tv, tlen, tw in ((0.28, -0.10, 0.036, 0.010), (0.34, 0.10, 0.038, 0.010)):
            t_base = base + rot_m @ Vector((tv * 0.055, -0.015, tu * 0.13))
            t_tip = t_base + rot_m @ Vector((-side_sgn * 0.012, -0.016, tlen))
            mid = (t_base + t_tip) * 0.5
            vec = t_tip - t_base
            q = Vector((0, 0, 1)).rotation_difference(vec.normalized())
            res_t = bmesh.ops.create_cone(
                bm, cap_ends=True, segments=6, radius1=tw, radius2=0.002, depth=vec.length,
                matrix=Matrix.Translation(mid) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((1.0, 0.55, 1.0, 1.0))
            )
            vs_t = set(res_t["verts"])
            for f in bm.faces:
                if all(v in vs_t for v in f.verts):
                    f.material_index = 2
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ear_obj.data.clear_geometry()
        bm.to_mesh(ear_obj.data)
        bm.free()
        ear_obj.data.materials.clear()
        ear_obj.data.materials.append(mat_outer)
        ear_obj.data.materials.append(mat_pink)
        ear_obj.data.materials.append(mat_fluff)
        ear_obj.data.polygons.foreach_set("use_smooth", [True] * len(ear_obj.data.polygons))
        ear_obj.data.update()
        ear_obj.vertex_groups.clear()
        vg = ear_obj.vertex_groups.new(name=bone_name)
        vg.add(list(range(len(ear_obj.data.vertices))), 1.0, 'REPLACE')

    # Note: after 180deg Z rot, character Left (+X) is Gem_CatEar_L, Right (-X) is Gem_CatEar_R!
    # Restore crisp upright triangular pink-cupped ears from gemini_vtuber.blend (zero floppy bow flare!)
    # upgrade_fluffy_cat_ear(bpy.data.objects["Gem_CatEar_L"], "Gem_CatEar_L", +1)
    # upgrade_fluffy_cat_ear(bpy.data.objects["Gem_CatEar_R"], "Gem_CatEar_R", -1)

    # Add 3 delicate orbiting 4-point mini star jewels around the floating champagne-gold tiara!
    tiara = bpy.data.objects.get("Gem_TiaraCrown")
    if tiara:
        t_bm = bmesh.new()
        t_bm.from_mesh(tiara.data)
        zs = [v.co.z for v in t_bm.verts]
        tc_z = (min(zs) + max(zs)) * 0.5 - 0.008
        for ang_deg, r_orb, sr in ((25, 0.182, 0.019), (155, 0.182, 0.017), (90, 0.168, 0.015)):
            ang = math.radians(ang_deg)
            c = Vector((math.cos(ang) * r_orb, math.sin(ang) * r_orb * 0.85, tc_z + (0.025 if ang_deg == 90 else -0.012)))
            rm = Matrix.Translation(c) @ Euler((0, 0, ang - math.pi / 2)).to_matrix().to_4x4()
            ring = [t_bm.verts.new(rm @ Vector((math.sin(k*math.pi/4)*(sr if k%2==0 else sr*0.28), 0, math.cos(k*math.pi/4)*(sr if k%2==0 else sr*0.28)))) for k in range(8)]
            vf = t_bm.verts.new(rm @ Vector((0, sr*0.28, 0)))
            vb = t_bm.verts.new(rm @ Vector((0, -sr*0.28, 0)))
            for k in range(8):
                k2 = (k + 1) % 8
                t_bm.faces.new([ring[k], ring[k2], vf]).material_index = 1
                t_bm.faces.new([ring[k2], ring[k], vb]).material_index = 1
        t_bm.to_mesh(tiara.data)
        t_bm.free()
        tiara.data.update()
        tiara.vertex_groups.clear()
        vg_t = tiara.vertex_groups.new(name="Gem_Tiara")
        vg_t.add(list(range(len(tiara.data.vertices))), 1.0, 'REPLACE')

    # 3. Spherize Face_00_SKIN normals for soft 2D anime lighting
    spherize_face_normals(face_obj)

    # 4. Configure material alpha modes & roughness cleanly before export
    configure_materials_for_vrm_export()

    # Save clean editable .blend BEFORE QA lighting/outline modifiers!
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"SAVED VRM SOURCE BLEND: {OUT_BLEND}")

    # 5. Export base glTF 2.0 binary (no animations, clean rest T-pose + morph targets + normals!)
    bpy.ops.export_scene.gltf(
        filepath=OUT_TMP_GLB,
        export_format='GLB',
        export_yup=True,
        export_skins=True,
        export_morph=True,
        export_morph_normal=False,   # Keep spherized face normals stable across expressions!
        export_normals=True,
        export_animations=False,
        export_materials='EXPORT',
        export_texcoords=True,
        export_image_format='AUTO',
        use_selection=False,
    )
    print(f"EXPORTED BASE GLB: {OUT_TMP_GLB} ({os.path.getsize(OUT_TMP_GLB)//1024} KB)")

    # 6. Compile to authoritative VRM 1.0 `.vrm`
    compile_glb_to_vrm1(OUT_TMP_GLB, OUT_VRM, hair_chains)

    # 7. Render Blender QA preview images
    render_qa_sheets(sc, face_obj, meshes)
    print("ALL VRM BUILD & QA RENDERS COMPLETE!")


if __name__ == "__main__":
    main()
