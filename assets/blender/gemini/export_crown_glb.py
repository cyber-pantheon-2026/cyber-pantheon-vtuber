"""Export ONLY the QA-approved symmetric champagne-gold filigree crown (`crown_v6.glb`) scaled for VRoid Gemini (1.273m)."""
import math
import os
import sys
import bmesh
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import upgrade_gemini_vrm_v5 as v5

OUT_GLB = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v6/crown_v6.glb"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat_gold = v5.get_or_make_mat("Gem_TiaraChampagneGold", "#F5D085", roughness=0.30, metallic=0.35, emission=0.22)
    mat_pearl = v5.get_or_make_mat("Gem_TiaraPearlWhite", "#FFF8EC", roughness=0.40, emission=0.26)

    # Scaled strictly to fit VRoid 1.273m head (0.78x of 1.630m v5 crown!)
    # Local origin (0,0,0) = crown ring center; faces -Y in Blender -> +Z in glTF!
    rx, ry = 0.082, 0.072
    bm = bmesh.new()
    segs = 48
    base_pts = [Vector((math.cos(2 * math.pi * i / segs) * rx,
                        math.sin(2 * math.pi * i / segs) * ry, 0.0)) for i in range(segs)]
    v5.add_tube(bm, base_pts, 0.0030, segs=8, closed=True, mat_idx=0)
    sc_pts = [Vector((math.cos(2 * math.pi * i / segs) * rx * 1.01,
                      math.sin(2 * math.pi * i / segs) * ry * 1.01,
                      0.0085 + 0.0036 * math.cos(12 * 2 * math.pi * i / segs))) for i in range(segs)]
    v5.add_tube(bm, sc_pts, 0.0018, segs=6, closed=True, mat_idx=0)
    for k in range(24):
        a = 2 * math.pi * k / 24
        v5.add_sphere(bm, Vector((math.cos(a) * rx, math.sin(a) * ry, 0.0)),
                      0.0030 if k % 2 == 0 else 0.0021, segs=1, mat_idx=1)

    arch_specs = [
        (-math.pi * 0.5, 0.053, 0.36),   # Front spire (-Y in Blender -> +Z in glTF!)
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
                zc = 0.006 + h_peak * (math.sin(t * math.pi * 0.5) ** 0.85)
                pts.append(Vector((math.cos(ang) * rx * rm, math.sin(ang) * ry * rm, zc)))
            v5.add_tube(bm, pts, 0.0022 if h_peak > 0.04 else 0.0018, segs=6, closed=False, mat_idx=0)
        a_l, a_r = a_mid - half_span * 0.55, a_mid + half_span * 0.55
        inner_pts = [Vector((math.cos(a_l + (a_r - a_l) * (j / 8.0)) * rx * 0.95,
                             math.sin(a_l + (a_r - a_l) * (j / 8.0)) * ry * 0.95,
                             0.008 + h_peak * 0.42 * math.sin(math.pi * j / 8.0))) for j in range(9)]
        v5.add_tube(bm, inner_pts, 0.0014, segs=5, closed=False, mat_idx=0)

        apex = Vector((math.cos(a_mid) * rx * 0.86, math.sin(a_mid) * ry * 0.86, 0.006 + h_peak))
        out_yaw = a_mid + math.pi * 0.5
        sp = Vector((math.cos(a_mid) * rx * 0.94, math.sin(a_mid) * ry * 0.94, 0.006 + h_peak * 0.44))
        v5.add_4pt_star(bm, sp, r_outer=0.0086 if h_peak > 0.04 else 0.0060, thickness=0.0022,
                        rot_euler=(0, 0, out_yaw), mat_idx=0)
        if h_peak > 0.048:
            v5.add_4pt_star(bm, apex + Vector((0, 0, 0.0095)), r_outer=0.0128, thickness=0.0028,
                            rot_euler=(0, 0, out_yaw), mat_idx=1)
        else:
            v5.add_sphere(bm, apex + Vector((0, 0, 0.0032)), 0.0034, segs=1, mat_idx=1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Gem_TiaraCrown")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("Gem_TiaraCrown", me)
    obj.data.materials.append(mat_gold)
    obj.data.materials.append(mat_pearl)
    bpy.context.scene.collection.objects.link(obj)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB, export_format='GLB', export_yup=True,
        export_materials='EXPORT', export_normals=True, export_texcoords=False,
    )
    print(f"EXPORTED CROWN GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB)//1024} KB)")


if __name__ == "__main__":
    main()
