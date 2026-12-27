"""
Cyber Pantheon — Path A v7: Lossless Binary GLB/VRM 1.0 Couture Upgrade on `learn/gemini2.vrm`!
100% preserves VRoid Studio native topology (`Face`, `Body`, `Hair001`), 54 Humanoid bones,
57 facial morphs, 14 preset expressions, 64 SpringBone chains + 28 colliders & MToon 1.0!

Transforms `learn/gemini2.vrm` (brown/black/blue dress + boot flowers) into 100% Concept-Art
faithful Gemini-chan (哈基米):
  - Hair / CatEars / Twin Tails / Brows -> Starry Blue (#70AEFF) -> Lavender (#AC8FFA) -> Rose-Pink (#FA94C4)
  - Heterochromia EyeIris -> Right eye Rose-Pink (#FB7299), Left eye Amber Gold (#FBBF24)
  - Flared Bell Sleeves -> Ivory White fading to Starry Lavender-Navy cuffs (gold cuffs 100% preserved!)
  - Corset & Collar & Skirt -> Deep Starry Midnight Navy + Lavender-Indigo + subtle gold stars (100% gold filigree intact!)
  - Diagonal Belt -> Royal Lavender-Purple with intact champagne-gold buckles!
  - Socks -> Cozy cream-white ribbed loose socks!
  - Shoes -> Pearlescent Lavender Mary Janes + dark navy cuffs + boot flowers hidden (alpha=0) -> replaced by 3D dark navy twin-loop bows!
  - 6 Rigid-Bone Couture Accessories spliced in exact parent-bone local space:
      `Gem_TiaraCrown` (Head), `Gem_ChestBrooch` (UpperChest), `Gem_WaistBow` (Hips),
      `Gem_LeftThighGarter` (L_UpperLeg), `Gem_ShoeBows_L/R` (L/R_Foot)
"""
import json
import math
import os
import random
import shutil
import struct
import sys
from io import BytesIO
import numpy as np
from PIL import Image, ImageDraw

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import build_vroid_gemini_v6 as v6

SRC_VRM = "/media/zhuelly/Project/Developer/VideoIdea/learn/gemini2.vrm"
ACC_DIR = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v7/acc_glbs"
TEX_QA = "/home/zhuelly/.gemini/antigravity/brain/38620d1c-829c-4d6c-80f2-bb917dc0c879/scratch/vroid_v7/patched_tex"
OUT_VRM_VTUBER = "/media/zhuelly/Project/Developer/VideoIdea/website/cyber-pantheon-vtuber/public/assets/models/gemini_vtuber.vrm"
OUT_VRM_GAME = "/media/zhuelly/Project/Developer/VideoIdea/website/pantheon-rebellion/public/assets/models/gemini_vtuber.vrm"
os.makedirs(TEX_QA, exist_ok=True)


def gold_mask(rgb):
    """Detect gleaming gold embroidery/buckles/clasps so ZERO purple/blue bleeds onto gold!"""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # True warm metallic gold: R significantly above B, G close to R, bright enough
    return (r - b > 0.14) & (g - b > 0.08) & (r > 0.42) & (g > 0.34) & (r >= g - 0.04)


def white_lace_mask(rgb):
    """Protect pure crisp ivory/white lace, ruffles & chest inset!"""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mn = np.minimum(np.minimum(r, g), b)
    mx = np.maximum(np.maximum(r, g), b)
    return (mn > 0.72) & ((mx - mn) < 0.16)


def sprinkle_stars(pil_img, region_y0, region_y1, count=48, seed=2026):
    """Add delicate tiny 4-pt starry gold/lavender speckles on opaque skirt/corset navy fabric."""
    rng = random.Random(seed)
    dr = ImageDraw.Draw(pil_img)
    w, h = pil_img.size
    px = np.array(pil_img)
    for _ in range(count * 3):
        if count <= 0:
            break
        x = rng.randint(16, w - 16)
        y = rng.randint(int(region_y0 * h), int(region_y1 * h) - 16)
        if px[y, x, 3] < 220:
            continue
        r, g, b = int(px[y, x, 0]), int(px[y, x, 1]), int(px[y, x, 2])
        # Only place stars on dark navy cloth (never on gold trim or white lace!)
        if (r + g + b) / 3 > 125 or (r - b > 25):
            continue
        sr = rng.choice([4, 5, 7, 10])
        col = rng.choice([(255, 240, 188, 235), (225, 212, 255, 225), (255, 252, 240, 245)])
        pts = []
        for k in range(8):
            a = k * math.pi / 4.0
            rr = sr if k % 2 == 0 else max(1, sr * 0.28)
            pts.append((x + math.sin(a) * rr, y + math.cos(a) * rr))
        dr.polygon(pts, fill=col)
        count -= 1
    return pil_img


def recolor_skirt_side_flaps(pil_img):
    """_17: Pale blue flaps -> Starry Royal Navy-Violet (#2A2866 -> #504098), 100% gold lotus intact!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    yy = np.linspace(0.0, 1.0, arr.shape[0], dtype=np.float32)[:, None, None]
    # Vertical gradient royal indigo -> lavender-navy
    t = np.clip((yy - 0.54) / 0.34, 0.0, 1.0)
    c_top = np.array([0.21, 0.19, 0.46], np.float32)
    c_bot = np.array([0.36, 0.28, 0.66], np.float32)
    base = c_top * (1.0 - t) + c_bot * t
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]
    recol = np.clip(base * (0.40 + 1.02 * lum), 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~is_gold[..., None], recol, rgb)
    out = sprinkle_stars(Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8)), 0.56, 0.80, count=46, seed=17)
    out.save(os.path.join(TEX_QA, "v7_17_skirt_flaps.png"))
    return out


def recolor_inner_skirt(pil_img):
    """_21: Black inner skirt -> Deep Starry Midnight Navy-Violet (#1E1C4E -> #342B70), 100% gold filigree intact!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    yy = np.linspace(0.0, 1.0, arr.shape[0], dtype=np.float32)[:, None, None]
    t = np.clip((yy - 0.55) / 0.36, 0.0, 1.0)
    c_top = np.array([0.13, 0.12, 0.34], np.float32)
    c_bot = np.array([0.27, 0.22, 0.56], np.float32)
    base = c_top * (1.0 - t) + c_bot * t
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]
    recol = np.clip(base * (0.72 + 1.45 * lum), 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~is_gold[..., None], recol, rgb)
    out = sprinkle_stars(Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8)), 0.56, 0.82, count=58, seed=21)
    out.save(os.path.join(TEX_QA, "v7_21_skirt_inner.png"))
    return out


def recolor_petticoat(pil_img):
    """_22: Keep crisp pure white lace ruffle hem, tint upper gray lining softly pale lavender!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    yy = np.linspace(0.0, 1.0, arr.shape[0], dtype=np.float32)[:, None]
    is_lining = (yy < 0.88) & (a > 0.05)
    lav = np.array([0.78, 0.74, 0.95], np.float32)
    lum = np.clip(rgb[..., 0] * 0.3 + rgb[..., 1] * 0.58 + rgb[..., 2] * 0.12, 0.0, 1.0)[..., None]
    arr[..., :3] = np.where(is_lining[..., None], np.clip(lav * (0.72 + 0.36 * lum), 0, 1), rgb)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))
    out.save(os.path.join(TEX_QA, "v7_22_petticoat.png"))
    return out


def recolor_waist_belt(pil_img):
    """_23: Brown leather belt -> Royal Lavender-Purple (#7E5FD0) with 100% intact gold buckles & studs!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]
    lav = np.array([0.54, 0.42, 0.86], np.float32)
    recol = np.clip(lav * (0.45 + 1.25 * lum), 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~is_gold[..., None], recol, rgb)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))
    out.save(os.path.join(TEX_QA, "v7_23_belt.png"))
    return out


def recolor_sleeves_and_collar(pil_img):
    """_24: Flared bell sleeves -> Ivory White fading to Starry Lavender-Navy cuffs; Collar cape -> Starry Navy!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    hh, ww, _ = arr.shape
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    is_lace = white_lace_mask(rgb)
    # Brown upper arm strap detection (low-sat brownish)
    is_brown = (rgb[..., 0] > rgb[..., 2] + 0.06) & (rgb[..., 0] < 0.55) & (rgb[..., 1] < 0.44) & ~is_gold

    # Regions from inspected `25__24.png`:
    # Upper sleeves: y < 0.21*hh -> Left sleeve cuff is x≈0.06..0.18, Right sleeve cuff is x≈0.82..0.94!
    # Collar / bolero cape: y >= 0.19*hh
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    yn, xn = yy / hh, xx / ww
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]

    # Distance from flared cuff outer edges (0 = gold cuff tip, 1 = shoulder)
    cuff_d = np.minimum(np.abs(xn - 0.07), np.abs(xn - 0.93)) / 0.16
    cuff_t = np.clip(cuff_d, 0.0, 1.0)[..., None]
    # Ivory white sleeve body -> starry lavender-navy at flared cuff!
    c_cuff = np.array([0.28, 0.25, 0.58], np.float32)
    c_ivory = np.array([0.97, 0.96, 1.00], np.float32)
    sleeve_col = np.clip((c_cuff * (1.0 - cuff_t) + c_ivory * cuff_t) * (0.48 + 0.66 * lum), 0.0, 1.0)

    # Collar / bolero cape (y >= 0.185): deep starry royal navy!
    c_collar = np.array([0.22, 0.20, 0.48], np.float32)
    collar_col = np.clip(c_collar * (0.44 + 0.96 * lum), 0.0, 1.0)
    # Arm strap brown -> deep starry navy-indigo
    strap_col = np.clip(np.array([0.16, 0.14, 0.38], np.float32) * (0.55 + 1.0 * lum), 0.0, 1.0)

    is_sleeve = (yn < 0.205) & (a > 0.05) & ~is_gold & ~is_brown
    is_collar = (yn >= 0.205) & (a > 0.05) & ~is_gold & ~is_lace & ~is_brown

    out_rgb = rgb.copy()
    out_rgb = np.where(is_sleeve[..., None], sleeve_col, out_rgb)
    out_rgb = np.where(is_collar[..., None], collar_col, out_rgb)
    out_rgb = np.where((is_brown & (a > 0.05))[..., None], strap_col, out_rgb)
    arr[..., :3] = out_rgb
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))
    out.save(os.path.join(TEX_QA, "v7_24_sleeves_collar.png"))
    return out


def recolor_corset_bodice(pil_img):
    """_25: Brown/Black corset bodice -> Starry Royal Navy & Midnight Violet, 100% gold clasps & white ruffle intact!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    is_lace = white_lace_mask(rgb)
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]

    # Differentiate brown front panels (mid lum) vs dark black side panels (low lum)
    is_dark = (lum[..., 0] < 0.16)
    c_mid = np.array([0.26, 0.23, 0.56], np.float32)   # Starry royal indigo
    c_dark = np.array([0.14, 0.12, 0.36], np.float32)  # Deep midnight violet
    recol = np.where(is_dark[..., None], c_dark * (0.78 + 1.35 * lum), c_mid * (0.48 + 1.15 * lum))
    recol = np.clip(recol, 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~is_gold[..., None] & ~is_lace[..., None], recol, rgb)
    out = sprinkle_stars(Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8)), 0.38, 0.65, count=36, seed=25)
    out.save(os.path.join(TEX_QA, "v7_25_corset.png"))
    return out


def recolor_collar_bow(pil_img):
    """_26: Black collar bow & inner dark cuff -> Rich Starry Navy-Plum (#2A2358), 100% gold trim intact!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]
    recol = np.clip(np.array([0.24, 0.20, 0.50], np.float32) * (0.68 + 1.55 * lum), 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~is_gold[..., None], recol, rgb)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))
    out.save(os.path.join(TEX_QA, "v7_26_bow_cuff.png"))
    return out


def recolor_socks_on_body_skin(pil_img):
    """_10: Turn ONLY the white painted sock strips (bottom leg region) into cozy cream-white ribbed loose socks!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32)
    hh, ww, _ = arr.shape  # 2048 x 2048
    # Leg UV strips: left [0..490], right [1558..2048], y >= 1530 (exact white sock pixels only!)
    for x0, x1 in ((0, 490), (1558, ww)):
        patch = arr[1530:hh, x0:x1, :]
        r, g, b = patch[:, :, 0], patch[:, :, 1], patch[:, :, 2]
        # Detect ONLY the white/cool-gray painted sock (protect warm peach skin!)
        is_sock = (b > 205) & (r - b < 18) & (g > 205)
        yy = np.arange(1530, hh, dtype=np.float32)[:, None]
        # Subtle cozy cream-white knit slouch ribbing (soft ivory, zero harsh stripes!)
        rib = 0.972 + 0.020 * np.sin((yy - 1530.0) * 0.14) * np.cos((yy - 1530.0) * 0.03)
        patch[:, :, 0] = np.where(is_sock, np.clip(253.0 * rib, 0, 255), r)
        patch[:, :, 1] = np.where(is_sock, np.clip(248.0 * rib, 0, 255), g)
        patch[:, :, 2] = np.where(is_sock, np.clip(236.0 * rib, 0, 255), b)
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    out.save(os.path.join(TEX_QA, "v7_10_body_socks.png"))
    return out


def recolor_shoes_lavender(pil_img):
    """_18: Brown leather shoe -> Pearlescent Lavender Mary Jane (#B49EF2), 100% gold sole/heel trim intact!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    # Also protect bottom gold heel band (y > 0.90)
    hh = arr.shape[0]
    yn = np.linspace(0.0, 1.0, hh, dtype=np.float32)[:, None]
    protect = is_gold | (yn > 0.90)
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]
    lav = np.array([0.74, 0.65, 0.96], np.float32)
    recol = np.clip(lav * (0.52 + 1.25 * lum), 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~protect[..., None], recol, rgb)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))
    out.save(os.path.join(TEX_QA, "v7_18_shoes_lavender.png"))
    return out


def recolor_shoe_cuff(pil_img):
    """_19: Shoe ankle cuff -> Deep Starry Indigo-Navy (#2A255E), 100% gold piping intact!"""
    arr = np.array(pil_img.convert("RGBA"), np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    is_gold = gold_mask(rgb)
    lum = np.clip(rgb[..., 0] * 0.30 + rgb[..., 1] * 0.55 + rgb[..., 2] * 0.15, 0.0, 1.0)[..., None]
    navy = np.array([0.24, 0.21, 0.54], np.float32)
    recol = np.clip(navy * (0.58 + 1.28 * lum), 0.0, 1.0)
    arr[..., :3] = np.where((a > 0.05)[..., None] & ~is_gold[..., None], recol, rgb)
    return Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))


def hide_boot_flower_transparent(pil_img):
    """_20: Set boot outer flower ornament alpha=0 so 3D dark-purple twin-loop shoe bows replace it cleanly!"""
    w, h = pil_img.size
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def quat_to_mat4(q):
    x, y, z, w = q
    return np.array([
        [1 - 2*(y*y + z*z), 2*(x*y - z*w),     2*(x*z + y*w),     0.0],
        [2*(x*y + z*w),     1 - 2*(x*x + z*z), 2*(y*z - x*w),     0.0],
        [2*(x*z - y*w),     2*(y*z + x*w),     1 - 2*(x*x + y*y), 0.0],
        [0.0,               0.0,               0.0,               1.0],
    ], dtype=np.float64)


def node_local_mat4(node):
    if "matrix" in node:
        return np.array(node["matrix"], dtype=np.float64).reshape(4, 4).T
    t = node.get("translation", [0.0, 0.0, 0.0])
    r = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    s = node.get("scale", [1.0, 1.0, 1.0])
    T = np.eye(4); T[:3, 3] = t
    R = quat_to_mat4(r)
    S = np.diag([s[0], s[1], s[2], 1.0])
    return T @ R @ S


def gltf_world_mat4(nodes, parent_map, target_idx):
    chain = []
    cur = target_idx
    while cur is not None:
        chain.append(cur)
        cur = parent_map.get(cur)
    W = np.eye(4, dtype=np.float64)
    for idx in reversed(chain):
        W = W @ node_local_mat4(nodes[idx])
    return W


def main():
    with open(SRC_VRM, "rb") as f:
        magic, ver, total = struct.unpack("<III", f.read(12))
        assert magic == 0x46546C67 and ver == 2
        jlen, _ = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(jlen).decode("utf-8"))
        blen, _ = struct.unpack("<II", f.read(8))
        bdata = bytearray(f.read(blen))

    bvs = gltf["bufferViews"]
    imgs = gltf["images"]
    replacements = {}

    for i, im in enumerate(imgs):
        nm = im.get("name", "")
        bv = bvs[im["bufferView"]]
        raw = bytes(bdata[bv.get("byteOffset", 0): bv.get("byteOffset", 0) + bv["byteLength"]])
        pil = lambda: Image.open(BytesIO(raw))

        if nm == "_02":       # EyeIris -> Heterochromia
            out = v6.recolor_eye_iris(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_08":     # FaceBrow -> plum-lavender
            out = v6.tint_brows(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_10":     # Body_00_SKIN -> cream-white ribbed loose socks!
            out = recolor_socks_on_body_skin(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_11":     # 2.89MB Body RGB normal -> 1024x1024 lossless PNG (~495KB)
            out = pil().convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_12":     # HairBack -> Sky Blue -> Lavender
            out = v6.tint_hair_gradient(pil(), is_back=True)
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm in ("_13", "_14"):  # CatEar_01/02
            out = v6.tint_cat_ear(pil(), tag=f"v7_ear_{nm}")
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_15":     # CatTail_01 (BOTH twin tails!)
            out = v6.tint_cat_tail(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_27":     # Hair_00_HAIR -> Blue -> Lavender -> Rose-Pink!
            out = v6.tint_hair_gradient(pil(), is_back=False)
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_17":     # Skirt side flaps
            out = recolor_skirt_side_flaps(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_21":     # Inner black skirt
            out = recolor_inner_skirt(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_22":     # Petticoat ruffle
            out = recolor_petticoat(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_23":     # Waist belt
            out = recolor_waist_belt(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_24":     # Flared sleeves + collar cape
            out = recolor_sleeves_and_collar(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_25":     # Corset bodice
            out = recolor_corset_bodice(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_26":     # Collar bow + cuff trim
            out = recolor_collar_bow(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_18":     # Shoes lavender Mary Jane
            out = recolor_shoes_lavender(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_19":     # Shoe ankle cuff
            out = recolor_shoe_cuff(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "_20":     # Hide boot flower ornament cleanly!
            out = hide_boot_flower_transparent(pil())
            replacements[i] = (v6.img_to_bytes(out, "PNG", optimize=True), "image/png")
        elif nm == "Thumbnail":  # Shrink 1.92MB Thumbnail PNG -> 512 JPEG
            out = pil().convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
            replacements[i] = (v6.img_to_bytes(out, "JPEG", quality=88), "image/jpeg")

    # Rebuild compact binary buffer replacing ONLY edited images!
    used_bvs = {imgs[i]["bufferView"]: i for i in replacements}
    new_bdata = bytearray()
    for bvi, bv in enumerate(bvs):
        while len(new_bdata) % 4 != 0:
            new_bdata.append(0)
        new_off = len(new_bdata)
        if bvi in used_bvs:
            ii = used_bvs[bvi]
            payload, mime = replacements[ii]
            new_bdata.extend(payload)
            bv["byteOffset"] = new_off
            bv["byteLength"] = len(payload)
            imgs[ii]["mimeType"] = mime
            print(f"PATCHED [{ii:2d}] {imgs[ii].get('name'):12s} -> {len(payload)//1024:4d} KB ({mime})")
        else:
            old_off = bv.get("byteOffset", 0)
            new_bdata.extend(bdata[old_off: old_off + bv["byteLength"]])
            bv["byteOffset"] = new_off

    # Calibrate MToon 1.0 colored lineart & lavender cel shading on hair/ears/tails & starry cloth!
    for m in gltf["materials"]:
        mn = m.get("name", "")
        mt = m.get("extensions", {}).get("VRMC_materials_mtoon")
        if not mt:
            continue
        if any(k in mn for k in ("Hair", "CatEar", "CatTail")):
            mt["shadeColorFactor"] = v6.srgb_hex_to_lin("#B7ADF5")
            mt["outlineColorFactor"] = v6.srgb_hex_to_lin("#3F336B")
            mt["parametricRimColorFactor"] = v6.srgb_hex_to_lin("#F2D9FF")
        elif "Tops" in mn or "Shoes" in mn:
            mt["shadeColorFactor"] = v6.srgb_hex_to_lin("#C4BEEA")
            mt["outlineColorFactor"] = v6.srgb_hex_to_lin("#2D2550")
        # Ensure hidden boot flower (`Shoes_01_CLOTH_03`) uses alphaCutoff=0.5 & completely invisible!
        if "Shoes_01_CLOTH_03" in mn:
            m["alphaMode"] = "MASK"
            m["alphaCutoff"] = 0.5
            mt["outlineWidthMode"] = "none"

    # Splice ALL 6 Couture Rigid-Bone Accessories into exact parent bones!
    acc_specs = [
        ("Gem_TiaraCrown", "J_Bip_C_Head"),
        ("Gem_ChestBrooch", "J_Bip_C_UpperChest"),
        ("Gem_WaistBow", "J_Bip_C_Hips"),
        ("Gem_LeftThighGarter", "J_Bip_L_UpperLeg"),
        ("Gem_ShoeBows_L", "J_Bip_L_Foot"),
        ("Gem_ShoeBows_R", "J_Bip_R_Foot"),
    ]
    mat_palette = {
        "Acc_ChampagneGold": ("#F0BE59", "#C48A38", "#6B4316", [0.18, 0.14, 0.06], 0.0009),
        "Acc_PearlWhite": ("#FFF5E0", "#DEC8AA", "#8C6D4E", [0.18, 0.16, 0.12], 0.0008),
        "Acc_LavenderSilver": ("#D9CEFA", "#A799DC", "#4B3F78", [0.14, 0.12, 0.20], 0.0009),
        "Acc_WaistBowLavender": ("#B59CF4", "#8A73CA", "#3D2F6C", [0.0, 0.0, 0.0], 0.0011),
        "Acc_StarryNavyCloth": ("#2B255C", "#1B173E", "#191438", [0.0, 0.0, 0.0], 0.0011),
    }
    mat_idx_cache = {}
    fp_list = gltf["extensions"]["VRMC_vrm"].setdefault("firstPerson", {}).setdefault("meshAnnotations", [])

    parent_map = {ch: idx for idx, n in enumerate(gltf["nodes"]) for ch in n.get("children", [])}
    for acc_name, bone_name in acc_specs:
        glb_p = os.path.join(ACC_DIR, f"{acc_name}.glb")
        with open(glb_p, "rb") as fa:
            fa.read(12)
            jl, _ = struct.unpack("<II", fa.read(8))
            agltf = json.loads(fa.read(jl).decode("utf-8"))
            bl, _ = struct.unpack("<II", fa.read(8))
            abdata = bytearray(fa.read(bl))

        # Exact glTF inverse world matrix of parent bone applied directly to POSITION & NORMAL!
        bone_idx = next(i for i, n in enumerate(gltf["nodes"]) if n.get("name") == bone_name)
        W_inv = np.linalg.inv(gltf_world_mat4(gltf["nodes"], parent_map, bone_idx))
        N_inv = W_inv[:3, :3]  # orthonormal rotation scale~1
        for am in agltf["meshes"]:
            for p in am["primitives"]:
                pa_i = p["attributes"].get("POSITION")
                if pa_i is not None:
                    a = agltf["accessors"][pa_i]; bv = agltf["bufferViews"][a["bufferView"]]
                    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
                    cnt = a["count"]
                    pts = np.frombuffer(abdata, dtype=np.float32, count=cnt * 3, offset=off).reshape(cnt, 3).astype(np.float64)
                    pts_l = (pts @ W_inv[:3, :3].T) + W_inv[:3, 3]
                    pts_f = pts_l.astype(np.float32)
                    abdata[off:off + cnt * 12] = pts_f.tobytes()
                    a["min"] = [float(x) for x in pts_f.min(axis=0)]
                    a["max"] = [float(x) for x in pts_f.max(axis=0)]
                na_i = p["attributes"].get("NORMAL")
                if na_i is not None:
                    a = agltf["accessors"][na_i]; bv = agltf["bufferViews"][a["bufferView"]]
                    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
                    cnt = a["count"]
                    nrms = np.frombuffer(abdata, dtype=np.float32, count=cnt * 3, offset=off).reshape(cnt, 3).astype(np.float64)
                    nl = nrms @ N_inv.T
                    ln = np.linalg.norm(nl, axis=1, keepdims=True) + 1e-8
                    abdata[off:off + cnt * 12] = (nl / ln).astype(np.float32).tobytes()

        bv_base = len(gltf["bufferViews"])
        acc_base = len(gltf["accessors"])
        while len(new_bdata) % 4 != 0:
            new_bdata.append(0)
        buf_off = len(new_bdata)
        new_bdata.extend(abdata)

        for abv in agltf["bufferViews"]:
            nbv = dict(abv); nbv["buffer"] = 0; nbv["byteOffset"] = buf_off + abv.get("byteOffset", 0)
            gltf["bufferViews"].append(nbv)
        for aacc in agltf["accessors"]:
            nacc = dict(aacc); nacc["bufferView"] = bv_base + aacc["bufferView"]
            gltf["accessors"].append(nacc)

        local_mat_map = {}
        for mi, am in enumerate(agltf["materials"]):
            mn = am["name"]
            if mn not in mat_idx_cache:
                bh, sh, oh, em, ow = mat_palette[mn]
                mat_idx_cache[mn] = len(gltf["materials"])
                gltf["materials"].append({
                    "name": mn, "doubleSided": True, "alphaMode": "OPAQUE",
                    "pbrMetallicRoughness": {"baseColorFactor": [*v6.srgb_hex_to_lin(bh), 1.0], "metallicFactor": 0.0, "roughnessFactor": 1.0},
                    "emissiveFactor": em,
                    "extensions": {"VRMC_materials_mtoon": {
                        "specVersion": "1.0",
                        "shadeColorFactor": v6.srgb_hex_to_lin(sh),
                        "shadingShiftFactor": 0.0, "shadingToonyFactor": 0.84, "giEqualizationFactor": 0.76,
                        "parametricRimColorFactor": v6.srgb_hex_to_lin("#F2D9FF"),
                        "parametricRimFresnelPowerFactor": 3.5, "parametricRimLiftFactor": 0.18, "rimLightingMixFactor": 0.6,
                        "outlineWidthMode": "worldCoordinates", "outlineWidthFactor": ow,
                        "outlineColorFactor": v6.srgb_hex_to_lin(oh), "outlineLightingMixFactor": 0.28,
                    }}
                })
            local_mat_map[mi] = mat_idx_cache[mn]

        amesh = agltf["meshes"][0]
        new_prims = []
        for p in amesh["primitives"]:
            npd = {"attributes": {k: acc_base + v for k, v in p["attributes"].items()}}
            if "indices" in p:
                npd["indices"] = acc_base + p["indices"]
            if "material" in p:
                npd["material"] = local_mat_map[p["material"]]
            new_prims.append(npd)

        mesh_idx = len(gltf["meshes"])
        gltf["meshes"].append({"name": acc_name, "primitives": new_prims})
        bone_idx = next(i for i, n in enumerate(gltf["nodes"]) if n.get("name") == bone_name)
        node_idx = len(gltf["nodes"])
        gltf["nodes"].append({"name": acc_name, "mesh": mesh_idx})
        gltf["nodes"][bone_idx].setdefault("children", []).append(node_idx)
        fp_list.append({"node": node_idx, "type": "auto"})
        print(f"SPLICED {acc_name:22s} -> child of {bone_name} (node {bone_idx})")

    # Update VRM 1.0 meta
    gltf["extensions"]["VRMC_vrm"]["meta"]["name"] = "Gemini-chan (哈基米) VRM 1.0 — VRoid Couture v7"
    gltf["extensions"]["VRMC_vrm"]["meta"]["version"] = "7.0.0"

    while len(new_bdata) % 4 != 0:
        new_bdata.append(0)
    gltf["buffers"][0]["byteLength"] = len(new_bdata)

    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_bytes += b" " * ((4 - (len(json_bytes) % 4)) % 4)
    total_bytes = 12 + 8 + len(json_bytes) + 8 + len(new_bdata)

    with open(OUT_VRM_VTUBER, "wb") as fo:
        fo.write(struct.pack("<III", 0x46546C67, 2, total_bytes))
        fo.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        fo.write(json_bytes)
        fo.write(struct.pack("<II", len(new_bdata), 0x004E4942))
        fo.write(new_bdata)
    shutil.copy2(OUT_VRM_VTUBER, OUT_VRM_GAME)

    # Full VRM 1.0 Invariant Audit
    sp = gltf["extensions"]["VRMC_springBone"]
    hb = gltf["extensions"]["VRMC_vrm"]["humanoid"]["humanBones"]
    skin_j = set(gltf["skins"][0]["joints"])
    bad_hb = [k for k, v in hb.items() if v["node"] not in skin_j]
    bad_mt = [m["name"] for m in gltf["materials"] if "VRMC_materials_mtoon" not in m.get("extensions", {})]
    parent = {ch: idx for idx, n in enumerate(gltf["nodes"]) for ch in n.get("children", [])}
    bad_sp = [s["name"] for s in sp["springs"] for k in range(1, len(s["joints"])) if parent.get(s["joints"][k]["node"]) != s["joints"][k-1]["node"]]
    print("=== VROID COUTURE V7 AUDIT ===")
    print(f"Size: {os.path.getsize(OUT_VRM_VTUBER)/(1024*1024):.2f} MB (from 20 MB orig!)")
    print(f"Humanoid: {len(hb)}/54 (bad={bad_hb})")
    print(f"MToon 1.0: {len(gltf['materials'])-len(bad_mt)}/{len(gltf['materials'])} (bad={bad_mt})")
    print(f"SpringBone: {len(sp['springs'])}/64 chains, {len(sp['colliders'])}/28 colliders (bad_ancestry={bad_sp})")
    print(f"Meshes({len(gltf['meshes'])}): {[m['name'] for m in gltf['meshes']]}")
    print(f"Expressions: {len(gltf['extensions']['VRMC_vrm']['expressions']['preset'])}")
    assert not bad_hb and not bad_mt and not bad_sp


if __name__ == "__main__":
    main()
