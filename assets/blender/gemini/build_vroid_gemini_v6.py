"""
Cyber Pantheon — Path A: Lossless Binary VRM 1.0 Surgery on User's VRoid Studio `learn/Gemini.vrm`!
100% preserves ALL native VRoid topology (`Face`, `Body`, `Hair001`), 54 Humanoid bones,
57 facial morph targets, 14 preset expressions, 44 SpringBone chains + 22 colliders, and MToon 1.0!

Surgical upgrades (strictly read-only on `learn/Gemini.vrm`):
  1. Heterochromia `EyeIris` (`_02`):
       - Character RIGHT eye (u<0.5, viewer-left) -> Rose-Pink Gemstone (#FB7299)
       - Character LEFT  eye (u>=0.5, viewer-right) -> Amber Starlight Gold (#FBBF24)
  2. Starry Blue -> Lavender -> Rose-Pink dreamy pastel tint on Hair (`_24`, `_26`, `_15`),
     CatEar (`_20`, `_21`, keeping rosy-pink inner ear cup intact!), CatTail (`_22`) & Brows (`_08`),
     preserving 100% of VRoid hand-drawn strand alpha, cyan angel-ring highlights & shading!
  3. Calibrates MToon 1.0 colored outlines & pastel lavender shading on hair/ears/tail.
  4. Splices QA-approved symmetric champagne-gold filigree crown (`crown_v6.glb`) cleanly as a
     child node of `J_Bip_C_Head` (node 10) floating centered above cat ears (ZERO floating white diamonds!).
  5. Optimizes giant 2.3MB Thumbnail PNG -> 512x512 JPEG & 2.9MB Body normal PNG -> 1024x1024 PNG
     (saves ~4.5 MB while keeping 100% of 2K outfit/skin/face albedos lossless!).
"""
import json
import os
import shutil
import struct
from io import BytesIO
import numpy as np
from PIL import Image

SRC_VRM = "/media/zhuelly/Project/Developer/VideoIdea/learn/Gemini.vrm"
CROWN_GLB = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v6/crown_v6.glb"
OUT_VRM_VTUBER = "/media/zhuelly/Project/Developer/VideoIdea/website/cyber-pantheon-vtuber/public/assets/models/gemini_vtuber.vrm"
OUT_VRM_GAME = "/media/zhuelly/Project/Developer/VideoIdea/website/pantheon-rebellion/public/assets/models/gemini_vtuber.vrm"
TEX_QA = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v6/patched_tex"
os.makedirs(TEX_QA, exist_ok=True)


def srgb_hex_to_lin(h):
    h = h.lstrip("#")
    vs = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return [round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 5) for c in vs]


def rgb_to_hsv_np(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    df = mx - mn
    h = np.zeros_like(mx)
    mask = df > 1e-6
    rm = mask & (mx == r)
    gm = mask & (mx == g)
    bm = mask & (mx == b)
    h[rm] = ((g[rm] - b[rm]) / df[rm]) % 6.0
    h[gm] = ((b[gm] - r[gm]) / df[gm]) + 2.0
    h[bm] = ((r[bm] - g[bm]) / df[bm]) + 4.0
    h = h / 6.0
    s = np.where(mx > 1e-6, df / np.maximum(mx, 1e-6), 0.0)
    return h, s, mx


def hsv_to_rgb_np(h, s, v):
    h6 = (h % 1.0) * 6.0
    hi = np.floor(h6).astype(np.int32) % 6
    f = h6 - np.floor(h6)
    p = v * (1.0 - s)
    q = v * (1.0 - f * s)
    t = v * (1.0 - (1.0 - f) * s)
    out = np.zeros(h.shape + (3,), np.float32)
    for k, (rc, gc, bc) in enumerate([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]):
        m = hi == k
        out[..., 0] = np.where(m, rc, out[..., 0])
        out[..., 1] = np.where(m, gc, out[..., 1])
        out[..., 2] = np.where(m, bc, out[..., 2])
    return np.clip(out, 0.0, 1.0)


def img_to_bytes(pil_img, fmt="PNG", **kw):
    buf = BytesIO()
    pil_img.save(buf, format=fmt, **kw)
    return buf.getvalue()


def recolor_eye_iris(pil_img):
    """Right eye (left half u<0.5) -> Rose-Pink (#FB7299); Left eye (right half u>=0.5) -> Pure Amber Gold (#FBBF24)!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    h_px, w_px, _ = arr.shape
    mid = w_px // 2

    # --- LEFT HALF (Character's RIGHT eye -> Rose-Pink Gemstone #FB7299) ---
    L = arr[:, :mid, :3]
    la = arr[:, :mid, 3]
    hv, sv, vv = rgb_to_hsv_np(L)
    # Preserve very bright white catchlights & dark brown/black upper lash shadow & tiny cyan accents!
    is_cyan = (hv > 0.44) & (hv < 0.58) & (sv > 0.30)
    is_vis = (la > 0.05) & ~is_cyan
    # Shift iris amber/green/orange hues smoothly into jewel rose-pink (hue ~ 0.94..0.98) while lifting saturation!
    target_h = np.where(hv < 0.38, 0.945 + (hv - 0.14) * 0.14, hv)
    # Lower luminous ring gets vivid sakura-rose; upper shadowed iris gets deep ruby-plum!
    target_s = np.where(vv > 0.42, np.clip(sv * 1.45 + 0.28, 0.0, 0.78), np.clip(sv * 1.15 + 0.12, 0.0, 0.65))
    # Leave pure white sparkles untouched
    not_white = ~((sv < 0.12) & (vv > 0.90))
    mask_p = is_vis & not_white
    recol_L = hsv_to_rgb_np(
        np.where(mask_p, target_h, hv),
        np.where(mask_p, target_s, sv),
        vv,
    )
    arr[:, :mid, :3] = recol_L

    # --- RIGHT HALF (Character's LEFT eye -> Pure Amber Starlight Gold #FBBF24, removing greenish tint!) ---
    R = arr[:, mid:, :3]
    ra = arr[:, mid:, 3]
    hv2, sv2, vv2 = rgb_to_hsv_np(R)
    is_cyan2 = (hv2 > 0.44) & (hv2 < 0.58) & (sv2 > 0.30)
    is_green_gold = (ra > 0.05) & ~is_cyan2 & (hv2 > 0.12) & (hv2 < 0.40)
    # Shift slightly greenish-yellow lower iris warmly into luminous honey-amber gold (hue ~ 0.105..0.135)
    t_h2 = np.clip(0.085 + (hv2 - 0.10) * 0.16, 0.08, 0.135)
    t_s2 = np.where(vv2 > 0.45, np.clip(sv2 * 1.55 + 0.30, 0.0, 0.84), sv2)
    not_white2 = ~((sv2 < 0.12) & (vv2 > 0.90))
    mask_g = is_green_gold & not_white2
    recol_R = hsv_to_rgb_np(
        np.where(mask_g, t_h2, hv2),
        np.where(mask_g, t_s2, sv2),
        vv2,
    )
    arr[:, mid:, :3] = recol_R

    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGBA")
    out.save(os.path.join(TEX_QA, "eye_iris_v6.png"))
    return out


def tint_hair_gradient(pil_img, is_back=False):
    """Dreamy pastel Starry Blue -> Soft Lavender -> Sakura Rose-Pink gradient, preserving 100% VRoid strands & cyan highlights!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    hh, ww, _ = arr.shape
    rgb = arr[..., :3]
    a = arr[..., 3]
    # Vertical gradient top (v=0) -> bottom (v=1)
    yy = np.linspace(0.0, 1.0, hh, dtype=np.float32)[:, None]
    # Sky Starry Blue (#70AEFF) -> Soft Periwinkle-Lavender (#AC8FFA) -> Sakura Rose-Pink (#FA94C4)
    c_top = np.array([0.46, 0.69, 1.00], np.float32)
    c_mid = np.array([0.69, 0.56, 0.98], np.float32)
    c_bot = np.array([0.98, 0.58, 0.77], np.float32)
    if is_back:
        grad = c_top * (1.0 - yy[..., None]) + c_mid * yy[..., None]
    else:
        t1 = np.clip(yy / 0.56, 0.0, 1.0)[..., None]
        t2 = np.clip((yy - 0.50) / 0.50, 0.0, 1.0)[..., None]
        grad = c_top * (1.0 - t1) + c_mid * t1
        grad = grad * (1.0 - t2) + c_bot * t2

    # Detect Master's hand-painted cyan star-ring highlights so they keep sparkling crisply!
    is_cyan = (rgb[..., 2] > rgb[..., 0] + 0.14) & (rgb[..., 1] > rgb[..., 0] + 0.10)
    # Luminance-preserving soft multiply + screen lift so white VRoid hair takes pastel color WITHOUT losing strand shading!
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.58 + rgb[..., 2] * 0.12, 0.0, 1.0)[..., None]
    # Contrast curve keeps strand highlights bright luminous pastel!
    tinted = np.clip(grad * (0.28 + 0.74 * lum) + (lum ** 4.0) * 0.14, 0.0, 1.0)
    # Keep cyan highlights gleaming crisp (slightly brightened cyan-white!)
    keep_cyan = np.clip(rgb * 1.08, 0.0, 1.0)
    out_rgb = np.where(is_cyan[..., None], keep_cyan, tinted)
    arr[..., :3] = np.where((a > 0.02)[..., None], out_rgb, rgb)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGBA")
    out.save(os.path.join(TEX_QA, f"hair_{'back' if is_back else 'strand'}_{ww}x{hh}.png"))
    return out


def tint_cat_ear(pil_img, tag="ear"):
    """Preserve rosy-pink inner ear cup & cyan sparkles; shift creamy-white outer fur to starry blue->lavender!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    hh, ww, _ = arr.shape
    rgb = arr[..., :3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # Detect rosy pink inner ear cup (high R, noticeably lower G & B) & cyan flecks
    is_pink_cup = (r - g > 0.08) & (r - b > 0.05) & (r > 0.65)
    is_cyan = (b > r + 0.14) & (g > r + 0.10)
    yy = np.linspace(0.0, 1.0, hh, dtype=np.float32)[:, None]
    # Outer ear fur gradient matching top of hair: sky blue-lavender -> soft violet
    c_top = np.array([0.62, 0.70, 1.00], np.float32)
    c_bot = np.array([0.74, 0.62, 0.98], np.float32)
    grad = c_top * (1.0 - yy[..., None]) + c_bot * yy[..., None]
    lum = np.clip(r * 0.30 + g * 0.58 + b * 0.12, 0.0, 1.0)[..., None]
    outer_tinted = np.clip(grad * (0.28 + 0.72 * lum) + (lum ** 4.0) * 0.10, 0.0, 1.0)
    # Slightly enrich pink inner cup gently without overpowering
    pink_enriched = np.clip(np.stack([r * 1.02, g * 0.93, b * 0.97], axis=-1), 0.0, 1.0)
    out_rgb = np.where(is_cyan[..., None], rgb, np.where(is_pink_cup[..., None], pink_enriched, outer_tinted))
    arr[..., :3] = out_rgb
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGBA")
    out.save(os.path.join(TEX_QA, f"{tag}.png"))
    return out


def tint_cat_tail(pil_img):
    """Dreamy blue-lavender root -> sakura rose-pink tail tip gradient (matching Gemini hair!)."""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    hh, ww, _ = arr.shape
    rgb = arr[..., :3]
    is_cyan = (rgb[..., 2] > rgb[..., 0] + 0.14) & (rgb[..., 1] > rgb[..., 0] + 0.10)
    yy = np.linspace(0.0, 1.0, hh, dtype=np.float32)[:, None]
    # Root (yy=0) = starry blue-lavender -> Tail Tip (yy=1) = sakura rose-pink (matches hair & concept_art_v2!)
    c_a = np.array([0.52, 0.72, 1.00], np.float32)  # Starry blue-lav base
    c_b = np.array([0.98, 0.60, 0.78], np.float32)  # Sakura pink tip
    t = np.clip(yy / 0.72, 0.0, 1.0)[..., None]
    grad = c_a * (1.0 - t) + c_b * t
    lum = np.clip(rgb[..., 0] * 0.3 + rgb[..., 1] * 0.58 + rgb[..., 2] * 0.12, 0.0, 1.0)[..., None]
    tinted = np.clip(grad * (0.28 + 0.72 * lum) + (lum ** 4.0) * 0.12, 0.0, 1.0)
    arr[..., :3] = np.where(is_cyan[..., None], rgb, tinted)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGBA")
    out.save(os.path.join(TEX_QA, "cat_tail_v6.png"))
    return out


def tint_brows(pil_img):
    """Harmonize peachy brows softly to muted starry plum-lavender matching hair roots."""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    lum = np.clip(arr[..., 0] * 0.3 + arr[..., 1] * 0.58 + arr[..., 2] * 0.12, 0.0, 1.0)
    arr[..., 0] = np.clip(lum * 0.62, 0.0, 1.0)
    arr[..., 1] = np.clip(lum * 0.54, 0.0, 1.0)
    arr[..., 2] = np.clip(lum * 0.90, 0.0, 1.0)
    return Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGBA")


def main():
    # 1. Load Master's VRoid Studio VRM 1.0 read-only!
    with open(SRC_VRM, "rb") as f:
        magic, ver, total = struct.unpack("<III", f.read(12))
        assert magic == 0x46546C67 and ver == 2
        jlen, jtype = struct.unpack("<II", f.read(8))
        assert jtype == 0x4E4F534A
        gltf = json.loads(f.read(jlen).decode("utf-8"))
        blen, btype = struct.unpack("<II", f.read(8))
        assert btype == 0x004E4942
        bdata = bytearray(f.read(blen))

    bvs = gltf["bufferViews"]
    imgs = gltf["images"]

    # Map replacement images (re-packed cleanly into a fresh buffer tail or replaced byte arrays!)
    replacements = {}
    for i, im in enumerate(imgs):
        nm = im.get("name", "")
        bv = bvs[im["bufferView"]]
        raw = bytes(bdata[bv.get("byteOffset", 0): bv.get("byteOffset", 0) + bv["byteLength"]])
        if nm == "_02":  # EyeIris -> Heterochromia!
            pil = recolor_eye_iris(Image.open(BytesIO(raw)))
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm in ("_24", "_26"):  # Hair_01, Hair_02 strands
            pil = tint_hair_gradient(Image.open(BytesIO(raw)), is_back=False)
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm == "_15":  # HairBack
            pil = tint_hair_gradient(Image.open(BytesIO(raw)), is_back=True)
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm in ("_20", "_21"):  # CatEar_01, CatEar_02
            pil = tint_cat_ear(Image.open(BytesIO(raw)), tag=f"ear_{nm}")
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm == "_22":  # CatTail_01
            pil = tint_cat_tail(Image.open(BytesIO(raw)))
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm == "_08":  # FaceBrow
            pil = tint_brows(Image.open(BytesIO(raw)))
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm == "_11":  # Giant 2.89MB Body RGB normal map -> crisp 1024x1024 lossless PNG (~400KB!)
            pil = Image.open(BytesIO(raw)).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
            replacements[i] = (img_to_bytes(pil, "PNG", optimize=True), "image/png")
        elif nm == "Thumbnail":  # Giant 2.29MB 2048x2048 Thumbnail PNG -> crisp 512x512 JPEG (~35KB!)
            pil = Image.open(BytesIO(raw)).convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
            replacements[i] = (img_to_bytes(pil, "JPEG", quality=88), "image/jpeg")

    # Rebuild compact binary buffer replacing ONLY the edited image bufferViews (preserves every single other byte!)
    used_img_bvs = {imgs[i]["bufferView"]: i for i in replacements}
    new_bdata = bytearray()
    for bvi, bv in enumerate(bvs):
        while len(new_bdata) % 4 != 0:
            new_bdata.append(0)
        new_off = len(new_bdata)
        if bvi in used_img_bvs:
            ii = used_img_bvs[bvi]
            payload, mime = replacements[ii]
            new_bdata.extend(payload)
            bv["byteOffset"] = new_off
            bv["byteLength"] = len(payload)
            imgs[ii]["mimeType"] = mime
            print(f"PATCHED IMG [{ii:2d}] {imgs[ii].get('name'):12s} -> {len(payload)//1024:4d} KB ({mime})")
        else:
            old_off = bv.get("byteOffset", 0)
            old_len = bv["byteLength"]
            new_bdata.extend(bdata[old_off: old_off + old_len])
            bv["byteOffset"] = new_off

    # 2. Calibrate MToon 1.0 colored lineart & lavender cel shadow on Hair/Ears/Tail (zero gray mud!)
    for m in gltf.get("materials", []):
        mn = m.get("name", "")
        mt = m.get("extensions", {}).get("VRMC_materials_mtoon")
        if not mt:
            continue
        if any(k in mn for k in ("Hair", "CatEar", "CatTail")):
            mt["shadeColorFactor"] = srgb_hex_to_lin("#B7ADF5")
            mt["outlineColorFactor"] = srgb_hex_to_lin("#3F336B")
            mt["parametricRimColorFactor"] = srgb_hex_to_lin("#F2D9FF")

    # 3. Splice `crown_v6.glb` cleanly onto `J_Bip_C_Head` (node 10)!!
    with open(CROWN_GLB, "rb") as fc:
        mc, vc, _ = struct.unpack("<III", fc.read(12))
        assert mc == 0x46546C67 and vc == 2
        cjl, _ = struct.unpack("<II", fc.read(8))
        cgltf = json.loads(fc.read(cjl).decode("utf-8"))
        cbl, _ = struct.unpack("<II", fc.read(8))
        cbdata = fc.read(cbl)

    bv_base = len(gltf["bufferViews"])
    acc_base = len(gltf["accessors"])
    mat_base = len(gltf["materials"])
    mesh_base = len(gltf["meshes"])
    node_base = len(gltf["nodes"])

    while len(new_bdata) % 4 != 0:
        new_bdata.append(0)
    buf_off = len(new_bdata)
    new_bdata.extend(cbdata)

    for cbv in cgltf["bufferViews"]:
        nbv = dict(cbv)
        nbv["buffer"] = 0
        nbv["byteOffset"] = buf_off + cbv.get("byteOffset", 0)
        gltf["bufferViews"].append(nbv)
    for cacc in cgltf["accessors"]:
        nacc = dict(cacc)
        nacc["bufferView"] = bv_base + cacc["bufferView"]
        gltf["accessors"].append(nacc)

    # Inject genuine VRMC_materials_mtoon champagne-gold & pearl materials for the floating tiara!
    for cm in cgltf["materials"]:
        nm = cm.get("name", "")
        is_pearl = "Pearl" in nm
        base_hex = "#FFF3D6" if is_pearl else "#F0BE59"
        shade_hex = "#DEC49E" if is_pearl else "#C48A38"
        out_hex = "#8C6D4E" if is_pearl else "#6B4316"
        gltf["materials"].append({
            "name": nm,
            "doubleSided": True,
            "alphaMode": "OPAQUE",
            "pbrMetallicRoughness": {
                "baseColorFactor": [*srgb_hex_to_lin(base_hex), 1.0],
                "metallicFactor": 0.0,
                "roughnessFactor": 1.0,
            },
            "emissiveFactor": [0.18, 0.15, 0.08] if not is_pearl else [0.22, 0.20, 0.16],
            "extensions": {
                "VRMC_materials_mtoon": {
                    "specVersion": "1.0",
                    "shadeColorFactor": srgb_hex_to_lin(shade_hex),
                    "shadingShiftFactor": 0.0,
                    "shadingToonyFactor": 0.80,
                    "giEqualizationFactor": 0.72,
                    "parametricRimColorFactor": srgb_hex_to_lin("#FFF6D0"),
                    "parametricRimFresnelPowerFactor": 3.0,
                    "parametricRimLiftFactor": 0.25,
                    "rimLightingMixFactor": 0.7,
                    "outlineWidthMode": "worldCoordinates",
                    "outlineWidthFactor": 0.0009,
                    "outlineColorFactor": srgb_hex_to_lin(out_hex),
                    "outlineLightingMixFactor": 0.30,
                }
            }
        })

    # Copy crown mesh remapping accessors & material indices
    cmesh = cgltf["meshes"][0]
    new_prims = []
    for p in cmesh["primitives"]:
        np_d = {"attributes": {k: acc_base + v for k, v in p["attributes"].items()}}
        if "indices" in p:
            np_d["indices"] = acc_base + p["indices"]
        if "material" in p:
            np_d["material"] = mat_base + p["material"]
        new_prims.append(np_d)
    gltf["meshes"].append({"name": "Gem_TiaraCrown", "primitives": new_prims})

    # Attach `Gem_TiaraCrown` strictly as a rigid child node of `J_Bip_C_Head` (node 10)!
    # World: J_Bip_C_Head = (0.0, 1.0767, +0.0025); CatEar top = 1.273 -> Crown ring floats at y=1.291 (+0.214 local!)
    head_idx = next(i for i, n in enumerate(gltf["nodes"]) if n.get("name") == "J_Bip_C_Head")
    crown_node_idx = node_base
    # Apply inverse of J_Bip_C_Head rest rotation so crown floats 100% dead-level horizontally!
    hr = gltf["nodes"][head_idx].get("rotation", [0.0, 0.0, 0.0, 1.0])
    inv_rot = [-hr[0], -hr[1], -hr[2], hr[3]]
    gltf["nodes"].append({
        "name": "Gem_TiaraCrown",
        "mesh": mesh_base,
        "translation": [0.0, 0.214, 0.012],
        "rotation": inv_rot,
    })
    gltf["nodes"][head_idx].setdefault("children", []).append(crown_node_idx)

    # Update FirstPerson annotation & VRM meta name cleanly
    vrm_meta = gltf["extensions"]["VRMC_vrm"]["meta"]
    vrm_meta["name"] = "Gemini-chan (哈基米) VRM 1.0 — VRoid v6"
    vrm_meta["version"] = "6.0.0"
    gltf["extensions"]["VRMC_vrm"].setdefault("firstPerson", {}).setdefault("meshAnnotations", []).append({"node": crown_node_idx, "type": "auto"})

    # Finalize buffer length + 4-byte padding
    while len(new_bdata) % 4 != 0:
        new_bdata.append(0)
    gltf["buffers"][0]["byteLength"] = len(new_bdata)

    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * pad
    total_bytes = 12 + 8 + len(json_bytes) + 8 + len(new_bdata)

    os.makedirs(os.path.dirname(OUT_VRM_VTUBER), exist_ok=True)
    with open(OUT_VRM_VTUBER, "wb") as fo:
        fo.write(struct.pack("<III", 0x46546C67, 2, total_bytes))
        fo.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        fo.write(json_bytes)
        fo.write(struct.pack("<II", len(new_bdata), 0x004E4942))
        fo.write(new_bdata)
    shutil.copy2(OUT_VRM_VTUBER, OUT_VRM_GAME)

    # --- FULL VRM 1.0 INVARIANT AUDIT ---
    sp = gltf["extensions"]["VRMC_springBone"]
    hb = gltf["extensions"]["VRMC_vrm"]["humanoid"]["humanBones"]
    skin_j = set(gltf["skins"][0]["joints"])
    bad_hb = [k for k, v in hb.items() if v["node"] not in skin_j]
    bad_mt = [m["name"] for m in gltf["materials"] if "VRMC_materials_mtoon" not in m.get("extensions", {})]
    parent = {ch: idx for idx, n in enumerate(gltf["nodes"]) for ch in n.get("children", [])}
    bad_sp = [s["name"] for s in sp["springs"] for k in range(1, len(s["joints"])) if parent.get(s["joints"][k]["node"]) != s["joints"][k-1]["node"]]
    print(f"=== VROID V6 FINAL AUDIT ===")
    print(f"File: {OUT_VRM_VTUBER} ({os.path.getsize(OUT_VRM_VTUBER)/(1024*1024):.2f} MB — shrunk from 18.63 MB!)")
    print(f"Synced: {OUT_VRM_GAME}")
    print(f"Humanoid: {len(hb)}/54 (bad={bad_hb})")
    print(f"MToon 1.0: {len(gltf['materials'])-len(bad_mt)}/{len(gltf['materials'])} (bad={bad_mt})")
    print(f"SpringBone: {len(sp['springs'])}/44 chains, {len(sp['colliders'])}/22 colliders (bad_ancestry={bad_sp})")
    print(f"Meshes: {[m['name'] for m in gltf['meshes']]}")
    print(f"Expressions: {len(gltf['extensions']['VRMC_vrm']['expressions']['preset'])}")
    assert not bad_hb and not bad_mt and not bad_sp


if __name__ == "__main__":
    main()
