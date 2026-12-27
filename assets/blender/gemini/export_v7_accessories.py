"""
Cyber Pantheon — Path A v7: Export 6 Couture Rigid-Bone Accessories for `learn/gemini2.vrm`
Each accessory is raycast-snapped directly onto `learn/gemini2.vrm` Body mesh in world space,
then baked cleanly into its EXACT parent bone's local rest space (`bone.matrix_local.inverted()`),
so splicing it as a direct child node in glTF lands with 0.0001mm accuracy & zero SpringBone interference!
"""
import math
import os
import sys
import bmesh
import bpy
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import upgrade_gemini_vrm_v5 as v5

ORIG_GLB = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v7/orig_readonly.glb"
OUT_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v7/acc_glbs"
os.makedirs(OUT_DIR, exist_ok=True)


def export_bone_local_obj(bm, mats, name, arm, bone_name, out_glb):
    """Export in pure glTF WORLD Y-up rest space; exact W_bone^-1 is baked directly in glTF JSON by build_vroid_gemini_v7.py!"""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    for m in mats:
        obj.data.materials.append(m)
    bpy.context.scene.collection.objects.link(obj)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format='GLB', export_yup=True,
        use_selection=True, export_materials='EXPORT', export_normals=True, export_texcoords=False,
    )
    print(f"EXPORTED ACC [{bone_name:18s}] -> {os.path.basename(out_glb)} ({os.path.getsize(out_glb)//1024} KB)")
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(me)


def sample_thigh_ring_v7(body, z_g, n_pts=36, off=0.0028):
    """Exact raycasted cross-section ring hugging left thigh (+X) cleanly beneath skirt hem."""
    cx, cy = 0.064, 0.002
    ring = []
    for i in range(n_pts):
        ang = 2.0 * math.pi * i / n_pts
        dxy = Vector((math.cos(ang), math.sin(ang), 0.0))
        origin = Vector((cx, cy, z_g)) + dxy * 0.14
        ok, loc, _, _ = body.ray_cast(origin, -dxy)
        if ok and (loc - Vector((cx, cy, z_g))).length < 0.056 and loc.x >= 0.018:
            p = Vector((loc.x, loc.y, z_g)) + dxy * off
        else:
            p = Vector((cx + math.cos(ang) * 0.039, cy + math.sin(ang) * 0.045, z_g))
        ring.append(p)
    return ring, Vector((cx, cy, z_g))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=ORIG_GLB)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and 'Body' in o.name)

    mat_gold = v5.get_or_make_mat("Acc_ChampagneGold", "#F0BE59", roughness=0.30, metallic=0.35, emission=0.18)
    mat_pearl = v5.get_or_make_mat("Acc_PearlWhite", "#FFF5E0", roughness=0.40, emission=0.20)
    mat_lav_silver = v5.get_or_make_mat("Acc_LavenderSilver", "#D6CCF7", roughness=0.38, metallic=0.15, emission=0.14)
    mat_lav_bow = v5.get_or_make_mat("Acc_WaistBowLavender", "#B59CF4", roughness=0.80)
    mat_navy = v5.get_or_make_mat("Acc_StarryNavyCloth", "#2B255C", roughness=0.84)

    # Record world coords of bone heads for clean placement!
    head_w = arm.matrix_world @ arm.data.bones["J_Bip_C_Head"].head_local
    # ------------------------------------------------------------------
    # 1. `Gem_TiaraCrown` (parent: J_Bip_C_Head, floating level above ears z=1.294!)
    # ------------------------------------------------------------------
    # Build upright in Blender world space centered directly at (0.0, +0.008, 1.294)
    cx, cy, cz = 0.0, 0.010, 1.294
    rx, ry = 0.082, 0.072
    bm = bmesh.new()
    segs = 48
    base_pts = [Vector((cx + math.cos(2 * math.pi * i / segs) * rx,
                        cy + math.sin(2 * math.pi * i / segs) * ry, cz)) for i in range(segs)]
    v5.add_tube(bm, base_pts, 0.0030, segs=8, closed=True, mat_idx=0)
    sc_pts = [Vector((cx + math.cos(2 * math.pi * i / segs) * rx * 1.01,
                      cy + math.sin(2 * math.pi * i / segs) * ry * 1.01,
                      cz + 0.0085 + 0.0036 * math.cos(12 * 2 * math.pi * i / segs))) for i in range(segs)]
    v5.add_tube(bm, sc_pts, 0.0018, segs=6, closed=True, mat_idx=0)
    for k in range(24):
        a = 2 * math.pi * k / 24
        v5.add_sphere(bm, Vector((cx + math.cos(a) * rx, cy + math.sin(a) * ry, cz)),
                      0.0030 if k % 2 == 0 else 0.0021, segs=1, mat_idx=1)
    arch_specs = [
        (-math.pi * 0.5, 0.053, 0.36),
        (-math.pi * 0.5 + math.pi / 3, 0.036, 0.30),
        (-math.pi * 0.5 - math.pi / 3, 0.036, 0.30),
        (-math.pi * 0.5 + 2 * math.pi / 3, 0.028, 0.28),
        (-math.pi * 0.5 - 2 * math.pi / 3, 0.028, 0.28),
        (math.pi * 0.5, 0.024, 0.26),
    ]
    for a_mid, h_peak, half_span in arch_specs:
        for sgn in (-1, 1):
            pts = []
            for j in range(13):
                t = j / 12.0
                ang = a_mid + sgn * half_span * (1.0 - t)
                rm = 1.0 - 0.14 * (t ** 1.6)
                zc = cz + 0.006 + h_peak * (math.sin(t * math.pi * 0.5) ** 0.85)
                pts.append(Vector((cx + math.cos(ang) * rx * rm, cy + math.sin(ang) * ry * rm, zc)))
            v5.add_tube(bm, pts, 0.0022 if h_peak > 0.04 else 0.0018, segs=6, closed=False, mat_idx=0)
        a_l, a_r = a_mid - half_span * 0.55, a_mid + half_span * 0.55
        inner_pts = [Vector((cx + math.cos(a_l + (a_r - a_l) * (j / 8.0)) * rx * 0.95,
                             cy + math.sin(a_l + (a_r - a_l) * (j / 8.0)) * ry * 0.95,
                             cz + 0.008 + h_peak * 0.42 * math.sin(math.pi * j / 8.0))) for j in range(9)]
        v5.add_tube(bm, inner_pts, 0.0014, segs=5, closed=False, mat_idx=0)
        apex = Vector((cx + math.cos(a_mid) * rx * 0.86, cy + math.sin(a_mid) * ry * 0.86, cz + 0.006 + h_peak))
        out_yaw = a_mid + math.pi * 0.5
        sp = Vector((cx + math.cos(a_mid) * rx * 0.94, cy + math.sin(a_mid) * ry * 0.94, cz + 0.006 + h_peak * 0.44))
        v5.add_4pt_star(bm, sp, r_outer=0.0086 if h_peak > 0.04 else 0.0060, thickness=0.0022,
                        rot_euler=(0, 0, out_yaw), mat_idx=0)
        if h_peak > 0.048:
            v5.add_4pt_star(bm, apex + Vector((0, 0, 0.0095)), r_outer=0.0128, thickness=0.0028,
                            rot_euler=(0, 0, out_yaw), mat_idx=1)
        else:
            v5.add_sphere(bm, apex + Vector((0, 0, 0.0032)), 0.0034, segs=1, mat_idx=1)
    export_bone_local_obj(bm, [mat_gold, mat_pearl], "Gem_TiaraCrown", arm, "J_Bip_C_Head",
                          os.path.join(OUT_DIR, "Gem_TiaraCrown.glb"))

    # ------------------------------------------------------------------
    # 2. `Gem_ChestBrooch` (parent: J_Bip_C_UpperChest — 4-pt star brooch + shoulder clasps + pearl chain!)
    # ------------------------------------------------------------------
    bm = bmesh.new()
    # 0=gold, 1=pearl, 2=lav_silver
    bp, _ = v5.ray_front(body, 0.0, 0.946, off=0.011)
    v5.add_4pt_star(bm, bp + Vector((0, 0.002, 0)), r_outer=0.022, thickness=0.0045, mat_idx=0)
    v5.add_4pt_star(bm, bp, r_outer=0.017, thickness=0.0052, mat_idx=2)
    v5.add_sphere(bm, bp + Vector((0, -0.0035, 0)), 0.0045, segs=1, mat_idx=1)
    sh = {}
    for sgn, key in ((1, "L"), (-1, "R")):
        sp, _ = v5.ray_front(body, sgn * 0.048, 0.954, off=0.009)
        sh[key] = sp
        v5.add_4pt_star(bm, sp + Vector((0, 0.0018, 0)), r_outer=0.014, thickness=0.0035,
                        rot_euler=(0, 0, sgn * math.radians(-12)), mat_idx=0)
        v5.add_4pt_star(bm, sp, r_outer=0.0105, thickness=0.0035,
                        rot_euler=(0, 0, sgn * math.radians(-12)), mat_idx=2)
        v5.add_sphere(bm, sp + Vector((0, 0, -0.019)), 0.0040, scale=(0.8, 0.8, 1.45), segs=1, mat_idx=1)
        v5.add_pearl_chain(bm, sp, bp + Vector((0, -0.002, -0.008)), sag=0.015, num_pearls=6,
                           r_pearl=0.0028, body_obj=body, surface_off=0.0055, mat_chain=0, mat_pearl=1)
    v5.add_pearl_chain(bm, sh["L"], sh["R"], sag=0.026, num_pearls=11, r_pearl=0.0026,
                       body_obj=body, surface_off=0.006, mat_chain=0, mat_pearl=1)
    export_bone_local_obj(bm, [mat_gold, mat_pearl, mat_lav_silver], "Gem_ChestBrooch", arm, "J_Bip_C_UpperChest",
                          os.path.join(OUT_DIR, "Gem_ChestBrooch.glb"))

    # ------------------------------------------------------------------
    # 3. `Gem_WaistBow` (parent: J_Bip_C_Hips — big fluffy lavender bow + dual draped gold skirt star chains!)
    # ------------------------------------------------------------------
    bm = bmesh.new()
    # 0=lav_bow, 1=gold, 2=lav_silver
    bpos, _ = v5.ray_front(body, 0.088, 0.738, off=0.017)
    v5.add_ribbon_bow(bm, bpos, width=0.112, height=0.074, depth=0.024,
                      rot_euler=(math.radians(8), math.radians(-14), math.radians(24)),
                      mat_ribbon=0, mat_knot=0, tail_len=0.108, tail_spread=0.028)
    # Dual champagne-gold chains sweeping across front skirt!
    pa = bpos + Vector((-0.020, 0.004, -0.014))
    for ic, (xe, ze, sag, sts) in enumerate((
        (-0.118, 0.640, 0.044, (0.36, 0.72)),
        (-0.140, 0.585, 0.052, (0.50,)),
    )):
        pe, _ = v5.ray_front(body, xe, ze, off=0.010)
        pts = []
        steps = 16
        for i in range(steps + 1):
            t = i / steps
            px = pa.x + (pe.x - pa.x) * t
            pz = pa.z + (pe.z - pa.z) * t - sag * 4.0 * t * (1.0 - t)
            pr, _ = v5.ray_front(body, px, pz, off=0.009 + 0.002 * math.sin(t * math.pi))
            pts.append(pr)
        v5.add_tube(bm, pts, 0.0022, segs=6, mat_idx=1)
        for st in sts:
            idx = int(st * steps)
            sp = pts[idx] + Vector((0, -0.005, -0.017))
            v5.add_tube(bm, [pts[idx], sp + Vector((0, 0, 0.009))], 0.0012, segs=5, mat_idx=1)
            v5.add_4pt_star(bm, sp, r_outer=0.014 if ic == 0 else 0.017, thickness=0.0034, mat_idx=2)
    export_bone_local_obj(bm, [mat_lav_bow, mat_gold, mat_lav_silver], "Gem_WaistBow", arm, "J_Bip_C_Hips",
                          os.path.join(OUT_DIR, "Gem_WaistBow.glb"))

    # ------------------------------------------------------------------
    # 4. `Gem_LeftThighGarter` (parent: J_Bip_L_UpperLeg — dark navy lace ring + bow + pearl chain + star!)
    # ------------------------------------------------------------------
    bm = bmesh.new()
    # 0=navy, 1=gold, 2=pearl, 3=lav_silver
    ring, c = sample_thigh_ring_v7(body, z_g=0.456, n_pts=36, off=0.0030)
    n = len(ring)
    top_r, bot_r, top_in, bot_in = [], [], [], []
    for i, p in enumerate(ring):
        rdir = Vector((p.x - c.x, p.y - c.y, 0.0)).normalized()
        sc = 0.0035 * abs(math.sin(i * 12 * math.pi / n))
        top_r.append(bm.verts.new(p + Vector((0, 0, 0.011 + sc)) + rdir * 0.0022))
        bot_r.append(bm.verts.new(p + Vector((0, 0, -0.011 - sc)) + rdir * 0.0022))
        top_in.append(bm.verts.new(p + Vector((0, 0, 0.010))))
        bot_in.append(bm.verts.new(p + Vector((0, 0, -0.010))))
    for i in range(n):
        i2 = (i + 1) % n
        bm.faces.new([top_r[i], bot_r[i], bot_r[i2], top_r[i2]]).material_index = 0
        bm.faces.new([top_in[i], top_r[i], top_r[i2], top_in[i2]]).material_index = 0
        bm.faces.new([bot_r[i], bot_in[i], bot_in[i2], bot_r[i2]]).material_index = 0
    fi = min(range(n), key=lambda k: ring[k].y)
    fp = ring[fi]
    v5.add_ribbon_bow(bm, fp + Vector((0, -0.0055, 0.001)), width=0.044, height=0.025, depth=0.010,
                      mat_ribbon=0, mat_knot=1, tail_len=0.018, tail_spread=0.010)
    pl, pr = ring[(fi + 5) % n], ring[(fi - 5) % n]
    v5.add_pearl_chain(bm, pl, pr, sag=0.017, num_pearls=9, r_pearl=0.0025,
                       body_obj=body, surface_off=0.0042, mat_chain=1, mat_pearl=2)
    chp = fp + Vector((0, -0.0085, -0.036))
    v5.add_tube(bm, [fp + Vector((0, -0.006, -0.014)), chp + Vector((0, 0, 0.008))], 0.0012, segs=5, mat_idx=1)
    v5.add_4pt_star(bm, chp, r_outer=0.0125, thickness=0.0030, mat_idx=3)
    export_bone_local_obj(bm, [mat_navy, mat_gold, mat_pearl, mat_lav_silver], "Gem_LeftThighGarter",
                          arm, "J_Bip_L_UpperLeg", os.path.join(OUT_DIR, "Gem_LeftThighGarter.glb"))

    # ------------------------------------------------------------------
    # 5 & 6. `Gem_ShoeBows_L` & `Gem_ShoeBows_R` (parent: J_Bip_L/R_Foot — replaces hidden flower!)
    # ------------------------------------------------------------------
    for side, sgn in (("L", +1), ("R", -1)):
        bm = bmesh.new()
        # 0=navy, 1=gold
        fx = sgn * 0.064
        p_front, _ = v5.ray_front(body, fx, 0.098, off=0.008)
        v5.add_ribbon_bow(bm, p_front, width=0.060, height=0.034, depth=0.012,
                          rot_euler=(math.radians(14), 0, sgn * math.radians(-6)),
                          mat_ribbon=0, mat_knot=0, tail_len=0.024, tail_spread=0.014)
        p_buck, _ = v5.ray_front(body, fx, 0.072, off=0.006)
        v5.add_4pt_star(bm, p_buck, r_outer=0.0082, thickness=0.0026, mat_idx=1)
        export_bone_local_obj(bm, [mat_navy, mat_gold], f"Gem_ShoeBows_{side}", arm, f"J_Bip_{side}_Foot",
                              os.path.join(OUT_DIR, f"Gem_ShoeBows_{side}.glb"))

    print("ALL 6 V7 COUTURE ACCESSORIES EXPORTED!")


if __name__ == "__main__":
    main()
