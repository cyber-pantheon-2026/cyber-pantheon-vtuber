"""
Cyber Pantheon — Gemini-chan (哈基米) VRM 1.0 v5 High-Detail Sculpt Upgrade
Ref: character/ai-chan/gemini/creation/concept_art_v2.png

Key upgrades over v4.1 (`gemini_vtuber_vrm.blend`):
  1. Rebuilds `Gem_TiaraCrown` into a 100% horizontally level, strictly axis-symmetric
     domed champagne-gold filigree princess crown (floating centered above ahoge & cat ears).
     REMOVES ALL static floating white diamond/star crystals (sparkles belong in frontend VFX!).
  2. Upgrades `Gem_StarClip` into a layered beveled 4-pt lavender-silver/gold star clip
     with inner pearl core + 2 dangling pearl bead chains ending in mini gold stars.
  3. Builds genuine independent 3D sculpted costume meshes (snapped via Body.ray_cast!):
       - `Gem_BodiceOverlay`: mandarin collar gold trim + star clasp, chest diamond star brooch,
         shoulder star clasps + teardrop pearls, draped pearl cross-chains, 6 symmetric 3D gold
         bodice buttons (3L/3R), and gold V-hem piping.
       - `Gem_WaistBow`: big fluffy 3D lavender twin-loop ribbon waist bow on left hip (+X)
         with central knot & curved tails + 2 draped skirt gold chains with 3 star charms.
       - `Gem_SkirtRuffles`: delicate 3D scalloped cream-white lace petticoat ruffle hem
         + 2 flowing starry-navy swallowtail back ribbons with gold star tassels.
       - `Gem_LeftThighGarter`: dark starry-navy scalloped lace garter hugging LEFT thigh (+X,
         J_Bip_L_UpperLeg), front mini bow, draped pearl chain & hanging 4-pt star charm.
       - `Gem_SockCuffs_L/R`: plush cream-white ribbed loose sock top cuffs + draped gold
         shin chains with mini star charms (J_Bip_L/R_LowerLeg).
       - `Gem_ShoeBows_L/R`: dark starry-navy twin-loop ribbon bows + gold center gem/buckle
         on lavender Mary Janes insteps (J_Bip_L/R_Foot).
  4. Repaints ONLY the leg UV strips of `Body_00_SKIN` (`gem_BodySkin_v5.png`) to restore
     concept-art-faithful bare peach thighs + soft rosy knees + cream-white ribbed loose socks.
  5. Outputs to TRUE live path:
       - `cyber-pantheon-vtuber/public/assets/models/gemini_vtuber.vrm`
       - synced copy `pantheon-rebellion/public/assets/models/gemini_vtuber.vrm`
"""
import math
import os
import shutil
import sys

import bmesh
import bpy
from mathutils import Vector, Matrix, Euler
from mathutils.kdtree import KDTree

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import build_gemini_vrm as base

IN_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber_vrm.blend")
OUT_BLEND = os.path.join(SCRIPT_DIR, "gemini_vtuber_vrm_v5.blend")
OUT_TMP_GLB = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/gemini_vrm_v5_base.glb"
OUT_VRM_VTUBER = "/media/zhuelly/Project/Developer/VideoIdea/website/cyber-pantheon-vtuber/public/assets/models/gemini_vtuber.vrm"
OUT_VRM_GAME = "/media/zhuelly/Project/Developer/VideoIdea/website/pantheon-rebellion/public/assets/models/gemini_vtuber.vrm"
BACKUP_VRM = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/gemini_vtuber_v4_1_backup.vrm"
TEX_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vrm_tex_debug"
QA_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vrm_v5_qa"
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def srgb_lin(hx):
    return base.srgb_hex_to_linear(hx)


def get_or_make_mat(name, hx, roughness=0.72, metallic=0.0, emission=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    lin = srgb_lin(hx)
    bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25 if metallic > 0.2 else 0.08
    if emission > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    m.use_backface_culling = False
    return m


# ---------------------------------------------------------------------------
# Geometry Helpers
# ---------------------------------------------------------------------------
def add_tube(bm, pts, radius, segs=8, closed=False, mat_idx=0, cap_ends=True):
    """Sweep a circular cross-section smoothly along a 3D polyline."""
    n = len(pts)
    if n < 2:
        return
    rings = []
    for i in range(n):
        p = pts[i]
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        elif i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new(p + (u * math.cos(a) + v * math.sin(a)) * r))
        rings.append(ring)
    limit = n if closed else n - 1
    for i in range(limit):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for s in range(segs):
            s2 = (s + 1) % segs
            bm.faces.new([r0[s], r0[s2], r1[s2], r1[s]]).material_index = mat_idx
    if not closed and cap_ends:
        bm.faces.new(list(reversed(rings[0]))).material_index = mat_idx
        bm.faces.new(rings[-1]).material_index = mat_idx


def add_sphere(bm, center, radius, scale=(1, 1, 1), segs=2, mat_idx=0):
    res = bmesh.ops.create_icosphere(
        bm, subdivisions=segs, radius=radius,
        matrix=Matrix.Translation(center) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    )
    vs = set(res["verts"])
    for f in bm.faces:
        if all(v in vs for v in f.verts):
            f.material_index = mat_idx


def add_4pt_star(bm, center, r_outer, r_inner=None, thickness=None, rot_euler=(0, 0, 0), mat_idx=0):
    """Crisp faceted 4-point anime star facing -Y by default."""
    if r_inner is None:
        r_inner = r_outer * 0.30
    if thickness is None:
        thickness = r_outer * 0.24
    xf = Matrix.Translation(center) @ Euler(rot_euler).to_matrix().to_4x4()
    ring = []
    for k in range(8):
        ang = k * math.pi / 4.0
        r = r_outer if k % 2 == 0 else r_inner
        ring.append(bm.verts.new(xf @ Vector((math.sin(ang) * r, 0.0, math.cos(ang) * r))))
    vf = bm.verts.new(xf @ Vector((0.0, -thickness, 0.0)))
    vb = bm.verts.new(xf @ Vector((0.0, thickness, 0.0)))
    for k in range(8):
        k2 = (k + 1) % 8
        bm.faces.new([ring[k2], ring[k], vf]).material_index = mat_idx
        bm.faces.new([ring[k], ring[k2], vb]).material_index = mat_idx


def add_ribbon_bow(bm, center, width, height, depth=0.016, rot_euler=(0, 0, 0),
                   mat_ribbon=0, mat_knot=0, tail_len=0.0, tail_spread=0.025):
    """Cute puffy 3D twin-loop anime ribbon bow facing -Y with optional hanging curved tails."""
    xf = Matrix.Translation(center) @ Euler(rot_euler).to_matrix().to_4x4()
    # Left & Right puffed loops (curved teardrop ribbons)
    for sgn in (-1, 1):
        u_steps, v_steps = 12, 8
        grid = []
        for i in range(u_steps + 1):
            u = i / u_steps  # 0..1 around loop
            ang = u * math.pi * 2.0
            # Pinch tightly at knot (u=0,1), swell wide at loop outer edge (u=0.5)
            lx = sgn * (width * 0.04 + math.sin(u * math.pi) * width * 0.48)
            lz = math.sin(ang) * height * 0.42 * (0.28 + 0.72 * math.sin(u * math.pi))
            ly = -depth * 0.55 * math.sin(u * math.pi) - abs(math.cos(ang)) * depth * 0.28
            # Give loop realistic ribbon thickness in Y/Z
            row = []
            for j in range(v_steps):
                va = 2.0 * math.pi * j / v_steps
                rad_y = depth * (0.28 + 0.16 * math.sin(u * math.pi))
                rad_z = height * 0.09 * (0.45 + 0.55 * math.sin(u * math.pi))
                pt = Vector((lx, ly + math.cos(va) * rad_y, lz + math.sin(va) * rad_z))
                row.append(bm.verts.new(xf @ pt))
            grid.append(row)
        for i in range(u_steps):
            for j in range(v_steps):
                j2 = (j + 1) % v_steps
                bm.faces.new([grid[i][j], grid[i+1][j], grid[i+1][j2], grid[i][j2]]).material_index = mat_ribbon
    # Central puffy knot pillow
    res = bmesh.ops.create_icosphere(
        bm, subdivisions=2, radius=1.0,
        matrix=xf @ Matrix.Diagonal((width * 0.14, depth * 0.72, height * 0.22, 1.0))
    )
    vs = set(res["verts"])
    for f in bm.faces:
        if all(v in vs for v in f.verts):
            f.material_index = mat_knot
    # Optional flowing swallowtail ribbons
    if tail_len > 0.005:
        for sgn in (-1, 1):
            t_segs = 8
            prev_pair = None
            for i in range(t_segs + 1):
                t = i / t_segs
                w_cur = width * (0.14 + 0.11 * t)
                cx = sgn * (width * 0.07 + t * tail_spread + math.sin(t * 2.5) * 0.006)
                cz = -height * 0.10 - t * tail_len
                cy = -depth * 0.20 - math.sin(t * math.pi) * depth * 0.35
                # Give slight ribbon thickness
                vlf = bm.verts.new(xf @ Vector((cx - w_cur * 0.5, cy - 0.003, cz)))
                vrf = bm.verts.new(xf @ Vector((cx + w_cur * 0.5, cy - 0.003, cz)))
                vlb = bm.verts.new(xf @ Vector((cx - w_cur * 0.5, cy + 0.003, cz)))
                vrb = bm.verts.new(xf @ Vector((cx + w_cur * 0.5, cy + 0.003, cz)))
                if prev_pair is not None:
                    plf, prf, plb, prb = prev_pair
                    bm.faces.new([plf, vl_ := vlf, vrf, prf]).material_index = mat_ribbon
                    bm.faces.new([prb, vrb, vlb, plb]).material_index = mat_ribbon
                    bm.faces.new([plb, vlb, vlf, plf]).material_index = mat_ribbon
                    bm.faces.new([prf, vrf, vrb, prb]).material_index = mat_ribbon
                prev_pair = (vlf, vrf, vlb, vrb)
            # Cap notched ribbon tip
            plf, prf, plb, prb = prev_pair
            bm.faces.new([plf, plb, prb, prf]).material_index = mat_ribbon


def add_pearl_chain(bm, p_start, p_end, sag=0.015, num_pearls=9, r_pearl=0.0036,
                    body_obj=None, surface_off=0.0045, mat_chain=0, mat_pearl=1):
    """Draped curved jewelry chain with evenly spaced spherical pearls snapping cleanly onto Body."""
    pts = []
    steps = max(num_pearls * 2, 12)
    for i in range(steps + 1):
        t = i / steps
        p = p_start.lerp(p_end, t) + Vector((0.0, 0.0, -sag * 4.0 * t * (1.0 - t)))
        if body_obj is not None:
            ok, loc, nrm, _ = body_obj.closest_point_on_mesh(p)
            if ok:
                # Only push outward if near front surface so chain hugs contour without teleporting!
                if (loc - p).length < 0.045:
                    p = loc + nrm * surface_off
        pts.append(p)
    add_tube(bm, pts, r_pearl * 0.36, segs=6, closed=False, mat_idx=mat_chain)
    for k in range(1, num_pearls):
        idx = int(round(k * steps / num_pearls))
        add_sphere(bm, pts[idx], r_pearl, segs=1, mat_idx=mat_pearl)


def build_obj(name, bm, mats, arm, bone_name=None, copy_weights_from=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    old = bpy.data.objects.get(name)
    if old:
        old_me = old.data
        bpy.data.objects.remove(old, do_unlink=True)
        if old_me and old_me.users == 0:
            bpy.data.meshes.remove(old_me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    for m in mats:
        obj.data.materials.append(m)
    bpy.context.scene.collection.objects.link(obj)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

    # Bind to armature
    obj.parent = arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    mod = obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm

    if bone_name:
        vg = obj.vertex_groups.new(name=bone_name)
        vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    elif copy_weights_from is not None:
        src = copy_weights_from
        kd = KDTree(len(src.data.vertices))
        for i, v in enumerate(src.data.vertices):
            kd.insert(v.co, i)
        kd.balance()
        src_vgs = [g.name for g in src.vertex_groups]
        vg_cache = {}
        for v in me.vertices:
            _, idx, _ = kd.find(v.co)
            sv = src.data.vertices[idx]
            groups = [(src_vgs[g.group], g.weight) for g in sv.groups if g.weight > 0.01]
            tot = sum(w for _, w in groups)
            if tot <= 1e-5:
                groups = [("J_Bip_C_Hips", 1.0)]
                tot = 1.0
            for gn, gw in groups:
                if gn not in vg_cache:
                    vg_cache[gn] = obj.vertex_groups.new(name=gn)
                vg_cache[gn].add([v.index], gw / tot, 'REPLACE')
    return obj


def ray_front(body_obj, x, z, off=0.0045):
    ok, loc, nrm, _ = body_obj.ray_cast(Vector((x, -0.8, z)), Vector((0.0, 1.0, 0.0)))
    if ok:
        return loc + nrm * off, nrm
    return Vector((x, -0.12, z)), Vector((0, -1, 0))


def sample_leg_ring(body_obj, side_sgn, z, n_pts=32, off=0.0032):
    """Exact raycasted cross-section ring hugging a single leg (avoids skirt & opposite leg!)."""
    cx = side_sgn * 0.056
    cy = 0.010 if z > 0.45 else 0.036
    # First refine leg center from 4 axis rays
    hits_x, hits_y = [], []
    for dvec, start in (
        (Vector((0, 1, 0)), Vector((cx, -0.35, z))),
        (Vector((0, -1, 0)), Vector((cx, 0.35, z))),
        (Vector((-side_sgn, 0, 0)), Vector((side_sgn * 0.30, cy, z))),
        (Vector((side_sgn, 0, 0)), Vector((side_sgn * 0.002, cy, z))),
    ):
        ok, loc, _, _ = body_obj.ray_cast(start, dvec)
        if ok and abs(loc.x - cx) < 0.08:
            hits_y.append(loc.y) if dvec.y != 0 else hits_x.append(loc.x)
    if len(hits_x) == 2:
        cx = 0.5 * (hits_x[0] + hits_x[1])
    if len(hits_y) == 2:
        cy = 0.5 * (hits_y[0] + hits_y[1])

    ring = []
    for i in range(n_pts):
        ang = 2.0 * math.pi * i / n_pts
        dir_xy = Vector((math.cos(ang), math.sin(ang), 0.0))
        origin = Vector((cx, cy, z)) + dir_xy * 0.14
        ok, loc, nrm, _ = body_obj.ray_cast(origin, -dir_xy)
        if ok and (loc - Vector((cx, cy, z))).length < 0.062 and (loc.x * side_sgn >= 0.012):
            p = Vector((loc.x, loc.y, z)) + Vector((dir_xy.x, dir_xy.y, 0.0)) * off
        else:
            p = Vector((cx + math.cos(ang) * 0.036, cy + math.sin(ang) * 0.043, z))
            if p.x * side_sgn < 0.015:
                p.x = side_sgn * 0.015
        ring.append(p)
    return ring, Vector((cx, cy, z))


# ---------------------------------------------------------------------------
# 1. Repaint ONLY Leg UV Strips of Body_00_SKIN -> Bare Thighs + Cream Loose Socks!
# ---------------------------------------------------------------------------
def repaint_leg_skin_and_loose_socks():
    skin_mat = bpy.data.materials["F00_002_02_Body_00_SKIN"]
    tex_node = next(n for n in skin_mat.node_tree.nodes if n.type == 'TEX_IMAGE')
    out_tex = os.path.join(TEX_DIR, "gem_BodySkin_v5.png")
    if not os.path.exists(out_tex):
        raise FileNotFoundError(f"Pre-generate {out_tex} with system python3 before running Blender!")
    new_im = bpy.data.images.load(out_tex, check_existing=False)
    new_im.name = "gem_BodySkin_v5.png"
    new_im.pack()
    tex_node.image = new_im
    print(f"LOADED Body_00_SKIN texture -> {out_tex} (bare peach thighs + cream loose socks!)")


# ---------------------------------------------------------------------------
# 2. Rebuild `Gem_TiaraCrown` — Symmetric, Level, Filigree Dome (ZERO floating diamonds!)
# ---------------------------------------------------------------------------
def rebuild_symmetric_tiara_crown(arm, mat_gold, mat_pearl):
    # Strictly horizontal & axis-symmetric about X=0.0, Y=+0.008, Z=+1.732!
    cx, cy, cz = 0.0, 0.008, 1.732
    rx, ry = 0.108, 0.096

    # Re-center Gem_Tiara bone cleanly right inside crown center (zero wobble offset!)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones.get("Gem_Tiara")
    if eb:
        eb.head = Vector((cx, cy, cz - 0.015))
        eb.tail = Vector((cx, cy, cz + 0.055))
        eb.roll = 0.0
    bpy.ops.object.mode_set(mode='OBJECT')

    bm = bmesh.new()
    segs_ring = 48
    # Lower delicate champagne-gold filigree halo base ring
    base_pts = [Vector((cx + math.cos(2*math.pi*i/segs_ring)*rx,
                        cy + math.sin(2*math.pi*i/segs_ring)*ry,
                        cz)) for i in range(segs_ring)]
    add_tube(bm, base_pts, 0.0038, segs=8, closed=True, mat_idx=0)

    # Scalloped upper accent wire hugging base ring + tiny gold pearl beads every 15°
    sc_pts = [Vector((cx + math.cos(2*math.pi*i/segs_ring)*rx*1.01,
                      cy + math.sin(2*math.pi*i/segs_ring)*ry*1.01,
                      cz + 0.011 + 0.0045 * math.cos(12 * 2*math.pi*i/segs_ring))) for i in range(segs_ring)]
    add_tube(bm, sc_pts, 0.0022, segs=6, closed=True, mat_idx=0)
    for k in range(24):
        a = 2 * math.pi * k / 24
        add_sphere(bm, Vector((cx + math.cos(a)*rx, cy + math.sin(a)*ry, cz)), 0.0038 if k % 2 == 0 else 0.0026, segs=1, mat_idx=1)

    # 6 symmetric curved princess filigree arches rising evenly around 360°
    # Front (theta = -90° = -Y face!) is the tallest majestic spire!
    arch_specs = [
        (-math.pi * 0.5, 0.068, 0.36),   # Center Front (-Y)
        (-math.pi * 0.5 + math.pi/3, 0.046, 0.30),
        (-math.pi * 0.5 - math.pi/3, 0.046, 0.30),
        (-math.pi * 0.5 + 2*math.pi/3, 0.036, 0.28),
        (-math.pi * 0.5 - 2*math.pi/3, 0.036, 0.28),
        (math.pi * 0.5, 0.030, 0.26),    # Center Back (+Y)
    ]
    for a_mid, h_peak, half_span in arch_specs:
        # Left & right curved scroll ribs meeting gracefully at apex!
        for sgn in (-1, 1):
            pts = []
            for j in range(13):
                t = j / 12.0
                ang = a_mid + sgn * half_span * (1.0 - t)
                rad_mul = 1.0 - 0.14 * (t ** 1.6)  # Subtle regal inward princess dome taper!
                z_cur = cz + 0.008 + h_peak * math.sin(t * math.pi * 0.5) ** 0.85
                pts.append(Vector((cx + math.cos(ang)*rx*rad_mul, cy + math.sin(ang)*ry*rad_mul, z_cur)))
            add_tube(bm, pts, 0.0028 if h_peak > 0.05 else 0.0022, segs=6, closed=False, mat_idx=0)
        # Inner curved delicate filigree brace
        a_l, a_r = a_mid - half_span * 0.55, a_mid + half_span * 0.55
        inner_pts = [Vector((cx + math.cos(a_l + (a_r - a_l)*(j/8.0))*rx*0.95,
                             cy + math.sin(a_l + (a_r - a_l)*(j/8.0))*ry*0.95,
                             cz + 0.010 + h_peak * 0.42 * math.sin(math.pi * j / 8.0))) for j in range(9)]
        add_tube(bm, inner_pts, 0.0018, segs=5, closed=False, mat_idx=0)

        # Attached golden 4-pt star medallion nestled INSIDE arch bay + pearl finial right on apex!
        apex = Vector((cx + math.cos(a_mid)*rx*0.86, cy + math.sin(a_mid)*ry*0.86, cz + 0.008 + h_peak))
        out_yaw = a_mid + math.pi * 0.5
        star_pos = Vector((cx + math.cos(a_mid)*rx*0.94, cy + math.sin(a_mid)*ry*0.94, cz + 0.008 + h_peak * 0.44))
        add_4pt_star(bm, star_pos, r_outer=0.011 if h_peak > 0.05 else 0.0075, thickness=0.0028,
                     rot_euler=(0, 0, out_yaw), mat_idx=0)
        if h_peak > 0.06:
            # Front crown apex royal 4-pt star + pearl!
            add_4pt_star(bm, apex + Vector((0, 0, 0.012)), r_outer=0.016, thickness=0.0036,
                         rot_euler=(0, 0, out_yaw), mat_idx=1)
        else:
            add_sphere(bm, apex + Vector((0, 0, 0.004)), 0.0042, segs=1, mat_idx=1)

    # Strictly 0 disconnected floating crystals! Every piece is physically attached!
    return build_obj("Gem_TiaraCrown", bm, [mat_gold, mat_pearl], arm, bone_name="Gem_Tiara")


# ---------------------------------------------------------------------------
# 3. Upgrade `Gem_StarClip` — Beveled Layered Star + 2 Dangling Pearl Star Chains!
# ---------------------------------------------------------------------------
def upgrade_star_clip(arm, hair_obj, mat_lav_silver, mat_gold, mat_pearl):
    bm = bmesh.new()
    # Character's LEFT temple (+X, viewer-right), matching concept_art_v2.png!
    pos = Vector((0.122, -0.052, 1.522))
    tilt = (math.radians(8), math.radians(-12), math.radians(26))
    # Outer champagne-gold beveled star backing
    add_4pt_star(bm, pos + Vector((0.002, 0.004, 0.0)), r_outer=0.044, r_inner=0.015, thickness=0.008, rot_euler=tilt, mat_idx=1)
    # Main glossy lavender-silver star foreground
    add_4pt_star(bm, pos, r_outer=0.036, r_inner=0.012, thickness=0.009, rot_euler=tilt, mat_idx=0)
    # Center luminous pearl core
    add_sphere(bm, pos + Vector((-0.002, -0.006, 0.0)), 0.0075, segs=2, mat_idx=2)
    # 2 delicate vertical dangling pearl bead chains ending in mini golden 4-pt stars!
    for dx, dy, length, sr in ((-0.010, -0.002, 0.072, 0.011), (0.014, 0.006, 0.098, 0.014)):
        top = pos + Vector((dx, dy, -0.024))
        bot = top + Vector((0.004 * (1 if dx > 0 else -1), 0.002, -length))
        pts = [top.lerp(bot, i / 8.0) for i in range(9)]
        add_tube(bm, pts, 0.0014, segs=5, mat_idx=1)
        for k in (2, 4, 6):
            add_sphere(bm, pts[k], 0.0038, segs=1, mat_idx=2)
        add_4pt_star(bm, bot + Vector((0, 0, -sr * 0.6)), r_outer=sr, thickness=0.003,
                     rot_euler=(0, 0, math.radians(22)), mat_idx=1)
    return build_obj("Gem_StarClip", bm, [mat_lav_silver, mat_gold, mat_pearl], arm, bone_name="J_Bip_C_Head")


# ---------------------------------------------------------------------------
# 4. Build `Gem_BodiceOverlay` — Collar Clasp, Brooch, Pearl Chains & 6 Gold Buttons!
# ---------------------------------------------------------------------------
def build_bodice_overlay(arm, body_obj, mat_gold, mat_pearl, mat_lav_silver, mat_navy):
    bm = bmesh.new()
    # 0=gold, 1=pearl, 2=lav_silver, 3=navy

    # a) Mandarin collar gold ring rim + center front star clasp
    col_pts = []
    for i in range(21):
        ang = -math.pi * 0.85 + (1.70 * math.pi) * (i / 20.0)
        p = Vector((math.sin(ang) * 0.064, -math.cos(ang) * 0.048, 1.325))
        ok, loc, nrm, _ = body_obj.closest_point_on_mesh(p)
        col_pts.append(loc + nrm * 0.0035 if ok and (loc - p).length < 0.03 else p)
    add_tube(bm, col_pts, 0.0028, segs=6, mat_idx=0)
    cp, cn = ray_front(body_obj, 0.0, 1.318, off=0.007)
    add_4pt_star(bm, cp, r_outer=0.013, thickness=0.004, mat_idx=0)

    # b) Prominent Chest 4-pt Star Brooch (center) + 2 Shoulder Star Clasps + Draped Pearl Cross-Chains!
    bp, _ = ray_front(body_obj, 0.0, 1.244, off=0.014)
    add_4pt_star(bm, bp + Vector((0, 0.003, 0)), r_outer=0.025, thickness=0.005, mat_idx=0)
    add_4pt_star(bm, bp, r_outer=0.020, thickness=0.006, mat_idx=2)
    add_sphere(bm, bp + Vector((0, -0.004, 0)), 0.0052, segs=1, mat_idx=1)

    sh_pos = {}
    for sgn, key in ((1, "L"), (-1, "R")):
        sp, _ = ray_front(body_obj, sgn * 0.056, 1.236, off=0.009)
        sh_pos[key] = sp
        add_4pt_star(bm, sp + Vector((0, 0.002, 0)), r_outer=0.017, thickness=0.004,
                     rot_euler=(0, 0, sgn * math.radians(-12)), mat_idx=0)
        add_4pt_star(bm, sp, r_outer=0.013, thickness=0.004,
                     rot_euler=(0, 0, sgn * math.radians(-12)), mat_idx=2)
        # Teardrop pearl dangling beneath each shoulder star
        add_sphere(bm, sp + Vector((0, 0.0, -0.024)), 0.0050, scale=(0.8, 0.8, 1.45), segs=1, mat_idx=1)
        # Draped pearl swag from shoulder star down across chest!
        add_pearl_chain(bm, sp, bp + Vector((0, -0.002, -0.012)), sag=0.018, num_pearls=6,
                        r_pearl=0.0036, body_obj=body_obj, surface_off=0.006, mat_chain=0, mat_pearl=1)
    # Full continuous draped pearl strand L <-> R across upper bust
    add_pearl_chain(bm, sh_pos["L"], sh_pos["R"], sag=0.032, num_pearls=11,
                    r_pearl=0.0034, body_obj=body_obj, surface_off=0.0065, mat_chain=0, mat_pearl=1)

    # c) 6 Symmetric 3D Champagne-Gold Bodice Buttons (3 Left + 3 Right along navy vest front!)
    for z_btn, x_btn in ((1.148, 0.044), (1.106, 0.039), (1.064, 0.035)):
        for sgn in (-1, 1):
            p_b, _ = ray_front(body_obj, sgn * x_btn, z_btn, off=0.010)
            # Domed button rim + glossy center pearl/gold cap
            add_sphere(bm, p_b, 0.0085, scale=(1.0, 0.55, 1.0), segs=2, mat_idx=0)
            add_sphere(bm, p_b + Vector((0, -0.0034, 0)), 0.0052, scale=(1.0, 0.50, 1.0), segs=1, mat_idx=1)

    # d) Curved champagne-gold bodice V-piping framing lower navy vest (shifted slightly inward cleanly!)
    for sgn in (-1, 1):
        pip_pts = []
        for i in range(11):
            t = i / 10.0
            px = sgn * (0.006 + 0.056 * t)
            pz = 1.022 + 0.072 * (t ** 1.15)
            p_p, _ = ray_front(body_obj, px, pz, off=0.006)
            pip_pts.append(p_p)
        add_tube(bm, pip_pts, 0.0028, segs=6, mat_idx=0)

    return build_obj("Gem_BodiceOverlay", bm, [mat_gold, mat_pearl, mat_lav_silver, mat_navy],
                     arm, copy_weights_from=body_obj)


# ---------------------------------------------------------------------------
# 5. Build `Gem_WaistBow` — Big 3D Lavender Waist Bow + Dual Draped Skirt Gold Star Chains!
# ---------------------------------------------------------------------------
def build_waist_bow_and_chains(arm, body_obj, mat_lav_bow, mat_gold, mat_lav_silver):
    bm = bmesh.new()
    # 0=lavender_bow, 1=gold, 2=lav_silver
    # Big fluffy sculpted lavender twin-loop bow on character's LEFT waist/hip (+X, viewer-right!)
    b_pos, _ = ray_front(body_obj, 0.056, 0.968, off=0.022)
    add_ribbon_bow(bm, b_pos, width=0.145, height=0.095, depth=0.032,
                   rot_euler=(math.radians(8), math.radians(-10), math.radians(18)),
                   mat_ribbon=0, mat_knot=0, tail_len=0.145, tail_spread=0.036)

    # Dual champagne-gold chains sweeping gracefully across front skirt from bow (+X) toward right hip (-X)!
    p_bow_anchor = b_pos + Vector((-0.025, 0.005, -0.020))
    for i_c, (x_end, z_end, sag, star_ts) in enumerate((
        (-0.148, 0.855, 0.055, (0.35, 0.72)),
        (-0.172, 0.785, 0.068, (0.50,)),
    )):
        p_end, _ = ray_front(body_obj, x_end, z_end, off=0.012)
        pts = []
        steps = 16
        for i in range(steps + 1):
            t = i / steps
            px = p_bow_anchor.x + (p_end.x - p_bow_anchor.x) * t
            pz = p_bow_anchor.z + (p_end.z - p_bow_anchor.z) * t - sag * 4.0 * t * (1.0 - t)
            pr, _ = ray_front(body_obj, px, pz, off=0.010 + 0.003 * math.sin(t * math.pi))
            pts.append(pr)
        add_tube(bm, pts, 0.0028, segs=6, mat_idx=1)
        for st in star_ts:
            idx = int(st * steps)
            sp = pts[idx] + Vector((0, -0.006, -0.020))
            add_tube(bm, [pts[idx], sp + Vector((0, 0, 0.010))], 0.0014, segs=5, mat_idx=1)
            add_4pt_star(bm, sp, r_outer=0.017 if i_c == 0 else 0.021, thickness=0.004,
                         rot_euler=(0, 0, math.radians(-10)), mat_idx=2)

    return build_obj("Gem_WaistBow", bm, [mat_lav_bow, mat_gold, mat_lav_silver],
                     arm, copy_weights_from=body_obj)


# ---------------------------------------------------------------------------
# 6. Build `Gem_SkirtRuffles` — Scalloped Lace Petticoat Hem + Swallowtail Back Ribbons!
# ---------------------------------------------------------------------------
def build_skirt_ruffles(arm, body_obj, mat_cream_lace, mat_navy, mat_gold):
    bm = bmesh.new()
    # 0=cream_lace, 1=navy, 2=gold
    # Sample real skirt outer contour around z=0.69..0.72 using raycasts inward from outside!
    n_seg = 40
    z_top = 0.696
    z_bot = 0.630
    top_ring, bot_ring = [], []
    for i in range(n_seg):
        ang = 2.0 * math.pi * i / n_seg
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        ok, loc, _, _ = body_obj.ray_cast(Vector((0, 0.02, z_top)) + d * 0.50, -d)
        if ok and (loc - Vector((0, 0.02, z_top))).length > 0.14:
            rad_x = loc.x
            rad_y = loc.y
        else:
            rad_x = math.cos(ang) * 0.25
            rad_y = 0.02 + math.sin(ang) * 0.23
        pleat = 1.0 + 0.072 * math.sin(ang * 16.0)
        sc_z = 0.011 * abs(math.sin(ang * 16.0))
        top_ring.append(bm.verts.new(Vector((rad_x * 1.05, rad_y * 1.05, z_top))))
        bot_ring.append(bm.verts.new(Vector((rad_x * 1.13 * pleat, rad_y * 1.13 * pleat, z_bot - sc_z))))
    for i in range(n_seg):
        i2 = (i + 1) % n_seg
        bm.faces.new([top_ring[i], bot_ring[i], bot_ring[i2], top_ring[i2]]).material_index = 0
        # Inner solid white rim gives genuine petticoat thickness!
    # 2 Flowing Starry-Navy Swallowtail Back Ribbons with Gold Star Tassels (matching concept_art_v2.png!)
    for sgn in (-1, 1):
        prev = None
        for i in range(11):
            t = i / 10.0
            rx = sgn * (0.14 + 0.14 * t + math.sin(t * 2.8) * 0.018)
            ry = 0.15 + 0.07 * math.sin(t * 1.8) + 0.04 * t
            rz = 0.90 - 0.50 * t
            hw = 0.036 + 0.020 * math.sin(t * math.pi * 0.75)
            # Subtle twist along length
            ang = sgn * math.radians(18 + 14 * t)
            dv = Vector((math.cos(ang) * hw, math.sin(ang) * hw, 0.0))
            vlf = bm.verts.new(Vector((rx, ry, rz)) - dv + Vector((0, -0.004, 0)))
            vrf = bm.verts.new(Vector((rx, ry, rz)) + dv + Vector((0, -0.004, 0)))
            vlb = bm.verts.new(Vector((rx, ry, rz)) - dv + Vector((0, 0.004, 0)))
            vrb = bm.verts.new(Vector((rx, ry, rz)) + dv + Vector((0, 0.004, 0)))
            if prev:
                plf, prf, plb, prb = prev
                bm.faces.new([plf, vlf, vrf, prf]).material_index = 1
                bm.faces.new([prb, vrb, vlb, plb]).material_index = 1
                bm.faces.new([plb, vlb, vlf, plf]).material_index = 2  # Gold ribbon edging!
                bm.faces.new([prf, vrf, vrb, prb]).material_index = 2
            prev = (vlf, vrf, vlb, vrb)
            if i == 10:
                tip = Vector((rx, ry, rz - 0.025))
                add_4pt_star(bm, tip, r_outer=0.020, thickness=0.005, mat_idx=2)
                # Hanging golden tassel beneath star
                res = bmesh.ops.create_cone(
                    bm, cap_ends=True, segments=8, radius1=0.015, radius2=0.004, depth=0.048,
                    matrix=Matrix.Translation(tip + Vector((0, 0, -0.036)))
                )
                vs_t = set(res["verts"])
                for f in bm.faces:
                    if all(v in vs_t for v in f.verts):
                        f.material_index = 2
    return build_obj("Gem_SkirtRuffles", bm, [mat_cream_lace, mat_navy, mat_gold],
                     arm, copy_weights_from=body_obj)


# ---------------------------------------------------------------------------
# 7. Build `Gem_LeftThighGarter` — ICONIC Left Thigh Lace Garter + Pearl Chain + Star Charm!
# ---------------------------------------------------------------------------
def build_left_thigh_garter(arm, body_obj, mat_navy, mat_gold, mat_pearl, mat_lav_silver):
    bm = bmesh.new()
    # 0=navy_lace, 1=gold, 2=pearl, 3=lav_silver
    # Strictly character's LEFT thigh (+X, viewer-right leg!), bound 100% to J_Bip_L_UpperLeg!
    z_g = 0.568
    ring, c = sample_leg_ring(body_obj, side_sgn=+1, z=z_g, n_pts=36, off=0.0036)
    # Build scalloped lace band (upper & lower ruffled navy lace edges)
    n = len(ring)
    top_r, bot_r, top_in, bot_in = [], [], [], []
    for i, p in enumerate(ring):
        rad_dir = Vector((p.x - c.x, p.y - c.y, 0.0)).normalized()
        sc = 0.0045 * abs(math.sin(i * 12 * math.pi / n))
        top_r.append(bm.verts.new(p + Vector((0, 0, 0.013 + sc)) + rad_dir * 0.0025))
        bot_r.append(bm.verts.new(p + Vector((0, 0, -0.013 - sc)) + rad_dir * 0.0025))
        top_in.append(bm.verts.new(p + Vector((0, 0, 0.012))))
        bot_in.append(bm.verts.new(p + Vector((0, 0, -0.012))))
    for i in range(n):
        i2 = (i + 1) % n
        bm.faces.new([top_r[i], bot_r[i], bot_r[i2], top_r[i2]]).material_index = 0
        bm.faces.new([top_in[i], top_r[i], top_r[i2], top_in[i2]]).material_index = 0
        bm.faces.new([bot_r[i], bot_in[i], bot_in[i2], bot_r[i2]]).material_index = 0
    # Center front (-Y) point on thigh ring (find index so pearls wrap tightly along ring!)
    fi = min(range(n), key=lambda k: ring[k].y)
    front_p = ring[fi]
    # Cute dark starry-navy front mini ribbon bow!
    add_ribbon_bow(bm, front_p + Vector((0, -0.006, 0.002)), width=0.052, height=0.030, depth=0.012,
                   mat_ribbon=0, mat_knot=1, tail_len=0.020, tail_spread=0.012)
    # Draped pearl chain sweeping cleanly along front arc of left thigh ring + hanging 4-pt star charm!
    p_l = ring[(fi + 5) % n]
    p_r = ring[(fi - 5) % n]
    add_pearl_chain(bm, p_l, p_r, sag=0.020, num_pearls=9, r_pearl=0.0030,
                    body_obj=body_obj, surface_off=0.0048, mat_chain=1, mat_pearl=2)
    charm_p = front_p + Vector((0.0, -0.010, -0.044))
    add_tube(bm, [front_p + Vector((0, -0.007, -0.016)), charm_p + Vector((0, 0, 0.010))], 0.0014, segs=5, mat_idx=1)
    add_4pt_star(bm, charm_p, r_outer=0.015, thickness=0.0036, mat_idx=3)
    return build_obj("Gem_LeftThighGarter", bm, [mat_navy, mat_gold, mat_pearl, mat_lav_silver],
                     arm, bone_name="J_Bip_L_UpperLeg")


# ---------------------------------------------------------------------------
# 8. Build `Gem_SockCuffs_L/R` — Plush Cream-White Ribbed Loose Sock Cuffs + Gold Star Chains!
# ---------------------------------------------------------------------------
def build_sock_cuffs(arm, body_obj, side, mat_cream, mat_gold, mat_lav_silver):
    sgn = +1 if side == "L" else -1
    bm = bmesh.new()
    # 0=cream, 1=gold, 2=lav_silver
    # Top plush ribbed cuff hugging shin right at painted sock line z=0.362 (airy gap between L & R legs!)
    ring_top, c = sample_leg_ring(body_obj, sgn, 0.362, n_pts=28, off=0.0028)
    add_tube(bm, ring_top, 0.0058, segs=8, closed=True, mat_idx=0)
    # Second softer stacked slouch cuff fold right below
    ring_mid, _ = sample_leg_ring(body_obj, sgn, 0.344, n_pts=28, off=0.0022)
    add_tube(bm, ring_mid, 0.0044, segs=8, closed=True, mat_idx=0)

    # Draped champagne-gold ankle/shin chain + dangling mini 4-pt star charms (matching concept_art_v2.png!)
    ch_ring, _ = sample_leg_ring(body_obj, sgn, 0.285, n_pts=24, off=0.006)
    front_p = min(ch_ring, key=lambda p: p.y)
    p_a = front_p + Vector((0.028, 0.018, 0.014))
    p_b = front_p + Vector((-0.028, 0.018, 0.014))
    pts = []
    for i in range(13):
        t = i / 12.0
        px = p_a.x + (p_b.x - p_a.x) * t
        pz = p_a.z - 0.022 * 4.0 * t * (1.0 - t)
        pr, _ = ray_front(body_obj, px, pz, off=0.008)
        pts.append(pr)
    add_tube(bm, pts, 0.0018, segs=5, mat_idx=1)
    for k, sr in ((3, 0.0085), (6, 0.011), (9, 0.0085)):
        sp = pts[k] + Vector((0, -0.004, -0.014))
        add_tube(bm, [pts[k], sp + Vector((0, 0, 0.006))], 0.0011, segs=4, mat_idx=1)
        add_4pt_star(bm, sp, r_outer=sr, thickness=0.0028, mat_idx=2 if k == 6 else 1)

    return build_obj(f"Gem_SockCuffs_{side}", bm, [mat_cream, mat_gold, mat_lav_silver],
                     arm, bone_name=f"J_Bip_{side}_LowerLeg")


# ---------------------------------------------------------------------------
# 9. Build `Gem_ShoeBows_L/R` — Dark Starry-Navy Twin-Loop Bows + Gold Buckles on Mary Janes!
# ---------------------------------------------------------------------------
def build_shoe_bows(arm, body_obj, side, mat_navy, mat_gold):
    sgn = +1 if side == "L" else -1
    bm = bmesh.new()
    # 0=navy_ribbon, 1=gold
    # Measure exact front instep of Mary Jane shoe via raycast!
    fx = sgn * 0.046
    p_bow, _ = ray_front(body_obj, fx, 0.132, off=0.011)
    # Dark starry-navy twin-loop ribbon bow seated cleanly above Mary Jane strap (concept_art_v2.png!)
    add_ribbon_bow(bm, p_bow, width=0.064, height=0.036, depth=0.013,
                   rot_euler=(math.radians(16), 0, sgn * math.radians(-8)),
                   mat_ribbon=0, mat_knot=0, tail_len=0.025, tail_spread=0.015)
    # Crisp champagne-gold Mary Jane strap buckle right below the bow!
    p_strap, _ = ray_front(body_obj, fx, 0.106, off=0.0065)
    add_4pt_star(bm, p_strap, r_outer=0.0095, thickness=0.003, mat_idx=1)
    return build_obj(f"Gem_ShoeBows_{side}", bm, [mat_navy, mat_gold],
                     arm, bone_name=f"J_Bip_{side}_Foot")


# ---------------------------------------------------------------------------
# 10. QA Renders (4-View + Crown / Torso / Legs&Shoes Close-ups!)
# ---------------------------------------------------------------------------
def render_v5_qa(sc, face_obj, meshes):
    world = bpy.data.worlds.new("VRMQA5")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (*srgb_lin("#EFE9F8"), 1.0)
        bg.inputs[1].default_value = 0.95
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.2, depth=0.04, location=(0, 0, -0.02))
    fl = bpy.context.active_object
    fl_m = bpy.data.materials.new("QA_Floor")
    fl_m.use_nodes = True
    fl_m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*srgb_lin("#E4DAF5"), 1.0)
    fl_m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    fl.data.materials.append(fl_m)
    for loc, e, col, sz in [
        ((1.8, -2.8, 2.2), 145, (1.0, 0.98, 0.99), 2.8),
        ((-2.0, -2.5, 1.5), 95, (0.95, 0.92, 1.0), 2.8),
        ((0.0, 2.6, 2.0), 110, (0.92, 0.84, 1.0), 2.4),
    ]:
        bpy.ops.object.light_add(type='AREA', location=loc)
        lt = bpy.context.active_object
        lt.data.energy = e; lt.data.size = sz; lt.data.color = col
        lt.rotation_euler = (Vector((0, 0, 0.8)) - lt.location).to_track_quat('-Z', 'Y').to_euler()

    base.build_preview_toon_look(meshes)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'Standard'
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
        sc.render.filepath = os.path.join(QA_DIR, fn)
        bpy.ops.render.render(write_still=True)

    shot("v5_front.png", (0.0, -3.55, 0.92), (0.0, 0.0, 0.88), lens=48)
    shot("v5_side.png", (-3.55, 0.12, 0.92), (0.0, 0.10, 0.88), lens=48)
    shot("v5_back.png", (0.0, 3.55, 0.92), (0.0, 0.05, 0.88), lens=48)
    shot("v5_crown_closeup.png", (0.0, -1.05, 1.66), (0.0, 0.0, 1.62), lens=55)
    shot("v5_torso_closeup.png", (0.14, -1.28, 1.05), (0.0, -0.04, 1.00), lens=52)
    shot("v5_legs_shoes_closeup.png", (0.08, -1.48, 0.36), (0.0, 0.0, 0.32), lens=52)


def main():
    if os.path.exists(OUT_VRM_VTUBER) and not os.path.exists(BACKUP_VRM):
        shutil.copy2(OUT_VRM_VTUBER, BACKUP_VRM)
        print(f"Backed up v4.1 VRM -> {BACKUP_VRM}")

    bpy.ops.wm.open_mainfile(filepath=IN_BLEND)
    sc = bpy.context.scene
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    body_obj = bpy.data.objects["Body"]
    face_obj = bpy.data.objects["Face"]
    hair_obj = bpy.data.objects["Gem_LongHair"]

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

    # 1. Repaint ONLY leg UV strips on Body_00_SKIN -> bare peach thighs + rosy knees + cream loose socks!
    repaint_leg_skin_and_loose_socks()

    # Shared crisp anime accessory materials (mapped cleanly to MToon 1.0 profiles!)
    mat_gold = get_or_make_mat("Gem_ChampagneGold", "#F5D085", roughness=0.32, metallic=0.45, emission=0.14)
    mat_pearl = get_or_make_mat("Gem_PearlWhite", "#FFF8EC", roughness=0.45, emission=0.16)
    mat_lav_silver = get_or_make_mat("Gem_ClipLavenderSilver", "#D6CCF7", roughness=0.38, metallic=0.15, emission=0.12)
    mat_lav_bow = get_or_make_mat("Gem_WaistBowLavender", "#BCA6F5", roughness=0.82)
    mat_navy = get_or_make_mat("Gem_StarryNavyCloth", "#312A5C", roughness=0.84)
    mat_cream = get_or_make_mat("Gem_CreamLaceCloth", "#FAF3E4", roughness=0.88)

    # 2. Rebuild Crown (100% level, symmetric, ZERO floating white diamonds!)
    rebuild_symmetric_tiara_crown(arm, mat_gold, mat_pearl)
    # 3. Upgrade left temple star clip + dangling pearl star strands
    upgrade_star_clip(arm, hair_obj, mat_lav_silver, mat_gold, mat_pearl)
    # 4. Build independent 3D outfit/accessory meshes snapped cleanly onto Body!
    build_bodice_overlay(arm, body_obj, mat_gold, mat_pearl, mat_lav_silver, mat_navy)
    build_waist_bow_and_chains(arm, body_obj, mat_lav_bow, mat_gold, mat_lav_silver)
    build_skirt_ruffles(arm, body_obj, mat_cream, mat_navy, mat_gold)
    build_left_thigh_garter(arm, body_obj, mat_navy, mat_gold, mat_pearl, mat_lav_silver)
    build_sock_cuffs(arm, body_obj, "L", mat_cream, mat_gold, mat_lav_silver)
    build_sock_cuffs(arm, body_obj, "R", mat_cream, mat_gold, mat_lav_silver)
    build_shoe_bows(arm, body_obj, "L", mat_navy, mat_gold)
    build_shoe_bows(arm, body_obj, "R", mat_navy, mat_gold)

    # 5. Re-verify spherized face normals (90% blend) & material alpha settings
    base.spherize_face_normals(face_obj)
    base.configure_materials_for_vrm_export()

    # Collect hair chains strictly matching existing armature bones!
    hair_chains = {}
    for cname in ("Gem_HairBack_C", "Gem_HairBack_L", "Gem_HairBack_R", "Gem_HairSide_L", "Gem_HairSide_R"):
        bnames = [b.name for b in arm.data.bones if b.name.startswith(cname + "_")]
        # Sort _01, _02, ..., _End
        bnames.sort(key=lambda s: 99 if s.endswith("_End") else int(s.rsplit("_", 1)[1]))
        if bnames:
            hair_chains[cname] = bnames

    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"SAVED V5 SOURCE BLEND: {OUT_BLEND}")

    # 6. Export glTF 2.0 base binary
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

    # 7. Compile authoritative VRM 1.0 & sync to pantheon-rebellion!
    base.compile_glb_to_vrm1(OUT_TMP_GLB, OUT_VRM_VTUBER, hair_chains)
    shutil.copy2(OUT_VRM_VTUBER, OUT_VRM_GAME)
    print(f"SYNCED COPY -> {OUT_VRM_GAME}")

    # 8. Render QA close-ups
    meshes = [o for o in sc.objects if o.type == 'MESH']
    render_v5_qa(sc, face_obj, meshes)
    print("V5 BUILD & QA COMPLETE!")


if __name__ == "__main__":
    main()
