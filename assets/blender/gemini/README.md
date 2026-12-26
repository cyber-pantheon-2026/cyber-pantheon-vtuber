# Gemini-chan (哈基米) — MMD/VRM 級 3D VTuber 模型 (`cyber-pantheon-vtuber`)

本目錄為 Cyber Pantheon VTuber 專案打造之 **MMD / VRoid 級高精度 3D 模型**，嚴格遵守 `AGENTS.md §3` 與 `blender-npr-3d-pipeline/SKILL.md` 規範。

## 交付檔案
- **`gemini_vtuber.glb`**（`6.47 MB`, glTF 2.0）：含完整骨架 `Armature`（**`169` joints**，含 `J_Bip_C_Head`/`Neck`/雙眼、`Gem_CatEar_L/R`、`Gem_Tiara`、`Gem_Tail_01..04`）、**12 組標準 Face Morph Targets / BlendShapes** 與 `Idle` NLA 動畫
- **`gemini_vtuber.blend`**：Blender 5.3.1 完整原始檔（貼圖全打包）
- **`preview_4view.png`**：Eevee 四視圖（正 / 側 / 背 / 3/4 半身）
- **`preview_expressions.png`**：6 組表情 BlendShape 實測圖（`Neutral`、`Smile`、`Blink`、`Mouth A`、`Surprised`、`Angry`）
- **`build_gemini_vtuber.py`**：可一鍵重現建置腳本

## 12 組 GLTF Face Morph Targets（`Face.baked`）
供 Three.js / WebGL Webcam 即時追蹤驅動（嚴格無 `:3` 貓嘴）：
`blink_L`, `blink_R`, `mouth_a`, `mouth_i`, `mouth_u`, `mouth_e`, `mouth_o`, `smile`, `surprised`, `angry`, `brow_up`, `brow_down`

## CC0 基底網格來源
- `Victoria_Rubin.vrm`（VRoid Studio 官方 **CC0 Public Domain** — 蓬蓬白袖、星空百褶裙、四芒星胸飾與 41 組專業五官 Shape Keys）
- `Sendagaya_Shino.vrm`（VRoid Studio 官方 **CC0 Public Domain** — 柔順長捲髮拓撲）
- 自訂改造：藍紫粉漸變長髮、右寶石紅 (`#FB7299`)／左琥珀金 (`#FBBF24`) 異色瞳、星空深藍百褶裙＋白泡泡袖、薰衣草紫瑪麗珍鞋、浮游香檳金星冠 (`Gem_Tiara`)、尖三角蓬鬆貓耳 (`Gem_CatEar_L/R`)、四芒星髮夾、平滑呆毛與 4 節綁骨貓尾 (`Gem_Tail_01..04`)。
