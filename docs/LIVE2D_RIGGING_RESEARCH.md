# Live2D Cubism & DragonBones 2D Rigging Research & Asset Specification

> **Scope**: Pillar C1 — 《Vtuber 工作室》(`website/cyber-pantheon-vtuber`) 2D Gemini-chan (哈基米) 全獨立無殘影分件重製規範。
> **References**:
> - Live2D Cubism Editor Manual — *About Material Separation* (`docs.live2d.com/en/cubism-editor-manual/divide-the-material/`)
> - Live2D Cubism Editor Manual — *Deformer Hierarchy, Rotation/Warp Deformers, Draw Order & Glue*
> - DragonBones Pro Documentation — *Skeletal Animation, Slots, Attachments, Mesh, FFD & Vertex Weights* (`dragonbones.github.io/en/animation.html`)

---

## 1. Root-Cause Analysis: Why v1 Produced Double-Leg Ghosting & Residue

In the previous v1 pack (`slice_gemini_live2d_fullbody.py`), all layers were sliced from a single flat full-body render:

1. **Baked Duplicate Body in `02_hair_back.png`**: Computed via `fg01 * (1 - m_tiara - m_tail)`, leaving torso, puffy sleeves, skirt, **both legs**, and **both shoes** baked behind `03_body.png`. Any rotation or breathing offset on `03_body.png` immediately exposed the static duplicate legs underneath (`kix.vtei8onu71h7.png`).
2. **Rigid Fused `03_body.png`**: Arms, skirt, torso, and both legs were fused into one layer, making natural limb articulation impossible.
3. **Rectangular Hard Crops (`18_hair_front_L`, `19_hair_front_R`, `20_bangs_center`, `21/22_ear`)**: Sliced with straight box edges that cut straight through eyes, hair curls, and ear roots—rotating any part instantly revealed sharp cut seams and stray pixels.
4. **Dirty Alpha & Occluded Artifacts (`01_tail`, `23_tiara_crown`, `10/11_eyelid`, `12/13_brow`)**: Tail matte retained dark floor/shadow residue along the lower curve; crown ring retained stray ahoge pixels; eyelids/brows were fragmented scraps.
5. **Non-Continuous Head Base (`04_neck_head_base`)**: Bangs and side locks remained painted on the forehead instead of clean, solid skin beneath moving hair.

**Conclusion**: True Live2D/DragonBones quality **cannot** be achieved by masking a flat full-body illustration. Every movable component **must be drawn independently and completely** with continuous hidden surfaces and rounded joint overlap buffers.

---

## 2. Core Principles Synthesized from Official Documentation

### 2.1 Live2D Cubism — Material Separation & Deformers
- **Complete Hidden Backing Areas (補畫遮擋區)**:
  - **Back Hair (`hair_back`)**: Must be painted as one continuous silhouette behind the neck, shoulders, torso, and skirt—**ZERO** body/arm/leg/tail pixels baked in!
  - **Face Base & Neck (`head_base`, `neck`)**: Face contour and forehead must be completely filled with smooth skin color underneath the bangs/side hair. The neck must extend slightly **upward** under the chin and **downward** under the collar to prevent separation on tilt/turn.
  - **Shoulders / Torso / Skirt Underlap**: Torso sides behind arms must be painted continuously. Pleated skirt interior/back must remain solid behind the legs.
- **Layered Eye Assembly (Clipping Masks)**:
  - Separate `eye_white` (sclera), `iris/pupil`, `upper_lash/eyelid`, `closed_eye`, and `eyebrow`.
  - Runtime uses `eye_white` alpha/ellipse as a **clipping mask** so `pupil` never escapes the sclera during eye-gaze tracking or blinking.
- **Deformer Hierarchy Rules**:
  - **Parent → Child One-Way Inheritance**: Children follow parent transforms; moving a child never alters its parent.
  - **Rotation Deformer + Rotation Deformer**: Best for rigid/pivoted joints (`hip → spine → chest → arm/leg`, `ear`, `tiara`) to avoid unwanted shrinking.
  - **Rotation Deformer + Warp Deformer**: Best for neck/head sway and tail bending (rotates cleanly while bending organically).
  - **Warp Deformer + Warp Deformer**: Best for eyes, brows, mouths, and soft hair strands (keep child vertices inside parent bounds to avoid overhang distortion).
- **Draw Order & Glue**:
  - Use explicit monotonic `zIndex` values matching Live2D Draw Order semantics (0 → 1000).
  - Where limbs meet garments/torso, rounded joint overlap caps eliminate tearing without harsh seams.

### 2.2 DragonBones — Skeleton, Slots, Meshes & Weights
- **Bone Hierarchy Tree**: Rigid transform inheritance cascades from `root → hip → spine → chest → head / arms / legs / hair / tail / tiara`.
- **Slots & Attachments**: Each visual slot binds to one bone and can swap attachments at runtime (e.g. `mouth_slot`: `closed` / `open_small` / `open_wide` / `smile`; `eye_L_slot`: open layers vs `closed_eye_L`).
- **Mesh & FFD (Free-Form Deformation)**: Instead of transforming an entire PNG as a rigid quad, long flexible parts (`hair_back`, `hair_front_L/R`, `bangs`, `skirt`, `tail`, `ribbons`) should carry **grid mesh subdivision hints** (`meshHint: { cols, rows }`) so `Web Dev` can apply smooth bottom-weighted pendulum bending (root pinned, tips trailing via sine/spring phase).
- **Vertex Weights / Skinning**: For multi-segment parts like `tail` or `hair_back`, weight row `v ∈ [0, 1]` quadratically (`w = v²`) against its spring offset so the attachment root stays 100% locked while tips sway freely.

---

## 3. Gemini-chan (哈基米) Parent-Child Bone Hierarchy

```text
root (512, 1730)                        # Ground anchor between shoes
└── hip (512, 920)                      # Breathing bob, sway, pelvis tilt
    ├── tail_root (595, 935)            # Fluffy blue-lavender-pink cat tail (behind body)
    ├── leg_R (442, 945)                # Viewer-left leg (char right): thigh → loose sock → Mary Jane
    ├── leg_L (582, 945)                # Viewer-right leg (char left): garter + thigh → loose sock → Mary Jane
    ├── skirt (512, 795)                # Starry navy/ivory pleated skirt + bow + chains + side sashes
    └── spine (512, 780)
        └── chest (512, 575)            # Breath scale & upper sway
            ├── hair_back (512, 290)    # Continuous wavy hair behind body (NO body/legs/tail!)
            ├── arm_R (405, 535)        # Viewer-left arm: puffy white sleeve + cuff + hand (rounded shoulder cap)
            ├── arm_L (619, 535)        # Viewer-right arm: puffy white sleeve + cuff + hand (rounded shoulder cap)
            ├── torso (512, 620)        # Starry navy halter bodice + waist ribbon (NO arms/legs/skirt/head!)
            ├── neck (512, 465)         # Continuous skin neck extending under chin & collar
            └── head (512, 340)         # Master head pivot
                ├── head_base (512, 340)        # Clean smooth featureless face/head oval (under bangs)
                ├── blush (512, 338)            # Soft rose cheek blush
                ├── eye_R_slot (460, 315)       # Viewer-left (char right) — ROSE-PINK #FB7299
                │   ├── eye_white_R
                │   ├── pupil_R (clipped)
                │   ├── eyelid_R
                │   └── closed_eye_R (swap)
                ├── eye_L_slot (564, 315)       # Viewer-right (char left) — AMBER-GOLD #FBBF24
                │   ├── eye_white_L
                │   ├── pupil_L (clipped)
                │   ├── eyelid_L
                │   └── closed_eye_L (swap)
                ├── brow_R (460, 272)
                ├── brow_L (564, 272)
                ├── mouth_slot (512, 384)       # Natural smiles/open mouths (STRICTLY NO :3!)
                │   ├── mouth_closed
                │   ├── mouth_open_small
                │   ├── mouth_open_wide
                │   └── mouth_smile
                ├── ear_R (400, 198)            # Viewer-left fluffy cat ear (rounded root tucked under hair)
                ├── ear_L (624, 198)            # Viewer-right fluffy cat ear (rounded root tucked under hair)
                ├── hair_front_R (406, 250)     # Viewer-left side lock + bun
                ├── hair_front_L (618, 250)     # Viewer-right side lock + bun + big star hairclip
                ├── bangs_center (512, 182)     # Center wavy bangs + ahoge
                └── tiara_crown (512, 88)       # Floating champagne-gold starry tiara crown (NO halo ring/ahoge!)
```

> **Note on Viewer vs Character Left/Right**: Following existing `layers.json` convention:
> - `*_R` = **Character's Right** = **Viewer-Left** → Rose-Pink eye (`#FB7299`)
> - `*_L` = **Character's Left** = **Viewer-Right** → Amber-Gold eye (`#FBBF24`), thigh garter, large star hairclip

---

## 4. Independent Complete-Part Rules & Overlap Buffers

| Part ID | Canvas Role | Must EXCLUDE (Zero Duplication!) | Overlap Buffer Requirement |
|---|---|---|---|
| `01_tail` | Behind skirt/legs | Skirt, ribbons, floor shadow, legs | Rounded furry base extends `28–40px` behind skirt center |
| `02_hair_back` | Continuous rear hair | **Face, neck, torso, arms, skirt, legs, shoes, tail, ears, crown** | Solid continuous blue→lavender→pink mass behind neck & waist |
| `03_leg_R`, `04_leg_L` | Independent full legs | Torso, skirt, opposite leg, tail | Rounded thigh cap extends `~70px` above skirt hem so ±20° swing shows zero gap |
| `05_skirt` | Pleated skirt + waist ribbon + hanging star sashes | Torso bodice, legs, tail, arms | Solid opaque interior under lower ruffles & waistband lip |
| `06_arm_R`, `07_arm_L` | Complete puffy sleeve + forearm + hand | Torso bodice, hair, skirt | Rounded bare shoulder ball + sleeve cuff extends inside chest silhouette |
| `08_torso` | Halter bodice + gold collar + brooch | Head, neck skin, arms, skirt, legs, hair | Neck collar overlaps lower neck; lower waist edge tucks under skirt band |
| `09_neck` | Smooth skin neck cylinder | Head jaw edge, hair, bodice collar | Extends `~24px` under chin & `~24px` inside collar |
| `10_head_base` | Smooth featureless face + bald upper cranium | Hair, ears, eyes, brows, mouth, crown | Full rounded skin contour up to mid-forehead under bangs |
| `11_blush` | Soft feathered cheek blush | Hard lines, sclera | Transparent alpha feather |
| `12–19` Eyes | Sclera, iris/pupil, upper lash, closed lid | Surrounding cheek/hair | Sclera clean white oval; closed lid has skin-tone patch matching face to cleanly hide eye |
| `20–21` Brows | Clean curved brow strokes | Stray fringe pixels | Isolated antialiased stroke only |
| `22–25` Mouths | 4 natural expressions (NO `:3`) | Nose/chin dots, stray skin box | Clean lineart & interior tongue/cavity only |
| `26_ear_R`, `27_ear_L` | Complete fluffy cat ears | Bangs, hair buns, crown | Rounded fur base extends `~26px` into hair silhouette |
| `28_hair_front_R`, `29_hair_front_L` | Side curls + buns + star hairclip (L) | Face skin, eye sclera, rear hair | Tapered roots anchored inside upper scalp contour |
| `30_bangs_center` | Center bangs + curved ahoge | Eyes, ears, crown | Full upper forehead root curve |
| `31_tiara_crown` | Floating champagne-gold starry tiara | **Ahoge, solid angel halo ring, background stars** | Clean self-contained floating silhouette |

---

## 5. `layers.json` v2 Schema (Backwards-Compatible + Bone/Mesh Ready)

```json
{
  "schemaVersion": 2,
  "character": "gemini",
  "displayName": "Gemini-chan (哈基米) — Independent Clean Live2D v2",
  "canvas": { "width": 1024, "height": 1792 },
  "rigBones": {
    "root": { "parent": null, "pivotX": 512, "pivotY": 1710 },
    "hip": { "parent": "root", "pivotX": 512, "pivotY": 920 },
    "spine": { "parent": "hip", "pivotX": 512, "pivotY": 780 },
    "chest": { "parent": "spine", "pivotX": 512, "pivotY": 575 },
    "head": { "parent": "chest", "pivotX": 512, "pivotY": 340 }
  },
  "layers": [
    {
      "id": "03_leg_R",
      "file": "03_leg_R.png",
      "bone": "leg_R",
      "parent": "hip",
      "pivotX": 442,
      "pivotY": 940,
      "zIndex": 25,
      "defaultVisible": true,
      "jointCapRadius": 44,
      "meshHint": { "cols": 4, "rows": 10, "deform": "rigid_chain" },
      "physicsGroup": "leg",
      "bounds": { "x": 340, "y": 890, "w": 200, "h": 840 }
    }
  ]
}
```

- **Legacy Compatibility**: Existing fields (`canvas`, `eyes`, `mouths`, `layers[].{id,file,pivotX,pivotY,zIndex,defaultVisible}`) remain intact so the app never crashes even before `Web Dev` enables full parent-child transform stacks.
- **Recommended `Stage2D.tsx` Upgrade Path**:
  1. Resolve world transform hierarchically from `rigBones` + layer `parent` using a matrix stack (`ctx.save(); translate(pivot); rotate; translate(-pivot)`).
  2. Use `meshHint` (`cols × rows`) to draw a triangulated / strip-warped mesh for `01_tail`, `02_hair_back`, `05_skirt`, `28/29_hair_front_*`, and `30_bangs_center` so tips bend smoothly like Live2D Warp Deformers / DragonBones FFD.
  3. Clip `08_pupil_L` / `09_pupil_R` dynamically inside each eye's actual sclera mask (`eye_white_*` alpha via offscreen compositing or exact fitted ellipse).
  4. Never render `02_hair_back` with body transforms stronger than `chest`, and keep `leg_R` / `leg_L` parented to `hip` (independent of `skirt` sway!) so extreme sway tests stay 100% ghost-free.

---

## 6. Mandatory Visual QA Gate
Before handing off to `Web Dev` / Orchestrator:
1. **`preview_parts_grid.png`**: Every single RGBA layer rendered individually on a dark-slate checkerboard, confirming zero duplicated limbs/tail/body inside any backing layer and zero white/black halos or stray pixels.
2. **`preview_assembled_neutral.png`**: Default assembled neutral pose matching `concept_art_v2.png` faithfully (heterochromia colors, floating starry tiara, NO `:3` cat mouth, loose socks & lavender Mary Janes).
3. **`preview_assembled_stress_test.png`**: Extreme stress-test pose (head tilt ±15°, arms raised ±25°, legs swung ±18°, skirt sway, tail whip, closed blink + open mouth) proving **zero double-leg ghosting, zero joint tearing gaps, zero matting residue**.
