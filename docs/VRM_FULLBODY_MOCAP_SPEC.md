# Cyber Pantheon VTuber 工作室 — VRM 1.0 骨架解析與 3D 全身動捕實作規格書

> **產出部門**：3D Artist（Blender 5.3.1 / VRM 1.0 Rigging）  
> **目標讀者**：Web Dev（`@mediapipe/tasks-vision ^0.10.18` + `@pixiv/three-vrm ^3.7.0` + `three ^0.170.0`）  
> **適用模型**：`gemini_vtuber.vrm`（v7.1，與 Pantheon Rebellion 同檔 SHA-256 驗證一致）、`deepseek_vroid.vrm`、`chatgpt_vroid.vrm` — **三隻角色 100% 共用完全相同的 54 根 VRM 1.0 Humanoid Bone 映射表！**

---

## 1. 現有 VRM 1.0 角色結構總表（實測二進位稽核）

| 模型檔案 | `specVersion` | Humanoid 骨數 | Preset 表情 | Face MorphTargets | SpringBones | `lookAt.type` | 身高 AABB (m) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `gemini_vtuber.vrm` | `1.0` | **54 / 54** | 14 | 57 (`Face (merged)`) | 64 chains / 28 colliders / 12 groups | `bone` | `1.377` |
| `deepseek_vroid.vrm` | `1.0` | **54 / 54** | 14 | 57 (`Face (merged)(Clone)`) | 36 chains / 28 colliders / 12 groups | `bone` | `1.435` |
| `chatgpt_vroid.vrm` | `1.0` | **54 / 54** | 14 | 57 (`Face (merged)(Clone)`) | 50 chains / 28 colliders / 12 groups | `bone` | `1.497` |

- **跨角色一致性驗證**：`deepseek_vroid.vrm` 與 `chatgpt_vroid.vrm` 實測 **`same_54_keys=True, same_bone_names=True`** → **一套動捕求解器可直接驅動全家族角色**。
- **VRM 1.0 座標空間**：右手座標系，`+Y` 朝上、**`+Z` 朝前（臉部正面）**、`+X` 朝向**角色自己的左側（觀眾右側）**。
- **`lookAt` 設定**：
  ```json
  {
    "offsetFromHeadBone": [0, 0.06, 0],
    "type": "bone",
    "rangeMapHorizontalInner": { "inputMaxValue": 90, "outputScale": 8 },
    "rangeMapHorizontalOuter": { "inputMaxValue": 90, "outputScale": 12 },
    "rangeMapVerticalDown": { "inputMaxValue": 90, "outputScale": 10 },
    "rangeMapVerticalUp": { "inputMaxValue": 90, "outputScale": 10 }
  }
  ```
- **自訂剛性飾品骨（`gemini_vtuber.vrm`）**：皆為標準骨架子節點，全身動捕時會**自動跟隨**，無須額外求解：
  - `Gem_TiaraCrown` (`[349]`, parent=`J_Bip_C_Head`) — 僅需保留既有的浮空上下呼吸微擺
  - `Gem_ChestBrooch` (`[350]`, parent=`J_Bip_C_UpperChest`)
  - `Gem_WaistBow` (`[351]`, parent=`J_Bip_C_Hips`)
  - `Gem_LeftThighGarter` (`[352]`, parent=`J_Bip_L_UpperLeg`)
  - `Gem_ShoeBows_L` (`[353]`, parent=`J_Bip_L_Foot`) / `Gem_ShoeBows_R` (`[354]`, parent=`J_Bip_R_Foot`)
- **已知 SpringBone 物理注意事項**：
  - `gemini_vtuber.vrm` 內有 **兩條並排的貓尾 SpringBone 鏈**（`J_Opt_C_CatTail1_01` 與 `_02`，相距約 `0.01m`）以及 **兩組並排貓耳鏈**（`J_Opt_L/R_CatEar2_01` 與 `_02`）。
  - 全身大幅度轉身/跳躍時，**嚴格限制 `dt = Math.min(0.05, dt)`** 避免 SpringBone 積分爆衝或雙尾分叉；不要手動旋轉 SpringBone 管理的關節。

---

## 2. 完整 54 根 VRM 1.0 Humanoid Bones 映射表（`gemini_vtuber.vrm` 實測）

> **關鍵開發守則**：VTuber 動捕模式**必須**使用 **`vrm.humanoid.getNormalizedBoneNode(vrmKey)`**（**不可**改用 raw `J_Bip_*` 節點），如此才能跨角色忽略原檔 Rest Quaternion 差異（`localR` 不為 identity 的骨頭如 `leftThumbMetacarpal`, `hips`, `shoulder`, `neck` 等），且保持 `vrm.humanoid.autoUpdateHumanBones = true`。  
> （註：`Pantheon Rebellion` 播放 Mixamo GLB 動畫時才需要關閉 `autoUpdateHumanBones` 改寫 raw nodes；兩者不可混用！）

| VRM 1.0 Key | NodeIdx | Raw Node Name | Parent Node | Local Translation (m) | Rest Rotation `[x,y,z,w]` | 動捕驅動來源 |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `hips` | `1` | `J_Bip_C_Hips` | `Root` | `[0, 0.6864, 0.0038]` | `[0.0629, 0, 0, 0.998]` | PoseLandmarker |
| `spine` | `42` | `J_Bip_C_Spine` | `J_Bip_C_Hips` | `[-0.0, 0.0423, 0.0049]` | `[0.0128, 0, 0, 0.9999]` | PoseLandmarker |
| `chest` | `43` | `J_Bip_C_Chest` | `J_Bip_C_Spine` | `[0.0, 0.0865, -0.0117]` | `[-0.1362, 0, 0, 0.9907]` | PoseLandmarker |
| `upperChest` | `44` | `J_Bip_C_UpperChest` | `J_Bip_C_Chest` | `[-0.0, 0.0889, -0.0012]` | `[-0.108, 0, 0, 0.9942]` | PoseLandmarker |
| `neck` | `49` | `J_Bip_C_Neck` | `J_Bip_C_UpperChest` | `[-0.0, 0.1147, 0.0064]` | `[0.2269, 0, 0, 0.9739]` | Face+Pose |
| `head` | `50` | `J_Bip_C_Head` | `J_Bip_C_Neck` | `[0.0, 0.0579, 0.0003]` | `[-0.0543, 0.0, 0.0, 0.9985]` | Face+Pose |
| `leftEye` | `51` | `J_Adj_L_FaceEye` | `J_Bip_C_Head` | `[0.0137, 0.0521, 0.0176]` | `[0.0313, 0.1928, -0.0081, 0.9807]` | Eye/LookAt |
| `rightEye` | `52` | `J_Adj_R_FaceEye` | `J_Bip_C_Head` | `[-0.0137, 0.0521, 0.0176]` | `[0.0313, -0.1928, 0.0081, 0.9807]` | Eye/LookAt |
| `leftShoulder` | `110` | `J_Bip_L_Shoulder` | `J_Bip_C_UpperChest` | `[0.0187, 0.0915, 0.0057]` | `[0.1679, 0.0119, -0.0696, 0.9833]` | PoseLandmarker |
| `leftUpperArm` | `111` | `J_Bip_L_UpperArm` | `J_Bip_L_Shoulder` | `[0.0672, -0.0, 0.0]` | `[0.0, 0.0, 0.0706, 0.9975]` | PoseLandmarker |
| `leftLowerArm` | `112` | `J_Bip_L_LowerArm` | `J_Bip_L_UpperArm` | `[0.1739, 0, 0]` | `[0.0, 0.0, 0.0, 1]` | PoseLandmarker |
| `leftHand` | `113` | `J_Bip_L_Hand` | `J_Bip_L_LowerArm` | `[0.1678, 0.0, 0.0]` | `[0.0, 0, -0.0, 1]` | PoseLandmarker+Hand |
| `rightShoulder` | `129` | `J_Bip_R_Shoulder` | `J_Bip_C_UpperChest` | `[-0.0187, 0.0915, 0.0057]` | `[0.1679, -0.0119, 0.0696, 0.9833]` | PoseLandmarker |
| `rightUpperArm` | `130` | `J_Bip_R_UpperArm` | `J_Bip_R_Shoulder` | `[-0.0672, -0.0, 0.0]` | `[0.0, -0.0, -0.0706, 0.9975]` | PoseLandmarker |
| `rightLowerArm` | `131` | `J_Bip_R_LowerArm` | `J_Bip_R_UpperArm` | `[-0.1739, 0, 0]` | `[0.0, -0.0, -0.0, 1]` | PoseLandmarker |
| `rightHand` | `132` | `J_Bip_R_Hand` | `J_Bip_R_LowerArm` | `[-0.1678, 0.0, 0.0]` | `[0.0, 0, 0.0, 1]` | PoseLandmarker+Hand |
| `leftUpperLeg` | `148` | `J_Bip_L_UpperLeg` | `J_Bip_C_Hips` | `[0.0643, -0.033, 0.0011]` | `[-0.0525, 0, 0, 0.9986]` | PoseLandmarker |
| `leftLowerLeg` | `189` | `J_Bip_L_LowerLeg` | `J_Bip_L_UpperLeg` | `[-0.0, -0.2643, -0.0]` | `[0.0228, 0, 0, 0.9997]` | PoseLandmarker |
| `leftFoot` | `204` | `J_Bip_L_Foot` | `J_Bip_L_LowerLeg` | `[0, -0.3133, 0.0018]` | `[-0.0305, 0, 0, 0.9995]` | PoseLandmarker |
| `leftToes` | `205` | `J_Bip_L_ToeBase` | `J_Bip_L_Foot` | `[0, -0.0413, 0.0735]` | `[0.0022, 0, 0, 1.0]` | PoseLandmarker |
| `rightUpperLeg` | `206` | `J_Bip_R_UpperLeg` | `J_Bip_C_Hips` | `[-0.0643, -0.033, 0.0011]` | `[-0.0525, 0, 0, 0.9986]` | PoseLandmarker |
| `rightLowerLeg` | `247` | `J_Bip_R_LowerLeg` | `J_Bip_R_UpperLeg` | `[0.0, -0.2643, -0.0]` | `[0.0228, 0, 0, 0.9997]` | PoseLandmarker |
| `rightFoot` | `262` | `J_Bip_R_Foot` | `J_Bip_R_LowerLeg` | `[0, -0.3133, 0.0018]` | `[-0.0305, 0, 0, 0.9995]` | PoseLandmarker |
| `rightToes` | `263` | `J_Bip_R_ToeBase` | `J_Bip_R_Foot` | `[0, -0.0413, 0.0735]` | `[0.0022, 0, 0, 1.0]` | PoseLandmarker |
| `leftThumbMetacarpal` | `126` | `J_Bip_L_Thumb1` | `J_Bip_L_Hand` | `[0.0027, -0.0076, 0.0121]` | `[0.7032, -0.2468, 0.244, 0.6206]` | HandLandmarker |
| `leftThumbProximal` | `127` | `J_Bip_L_Thumb2` | `J_Bip_L_Thumb1` | `[0.0352, 0.0, -0.0]` | `[-0.0001, 0.0028, -0.0224, 0.9997]` | HandLandmarker |
| `leftThumbDistal` | `128` | `J_Bip_L_Thumb3` | `J_Bip_L_Thumb2` | `[0.0216, 0.0, -0.0]` | `[0.0004, -0.008, 0.0402, 0.9992]` | HandLandmarker |
| `leftIndexProximal` | `114` | `J_Bip_L_Index1` | `J_Bip_L_Hand` | `[0.0494, 0.0056, 0.0149]` | `[-0.0, 0.0097, 0.0, 1.0]` | HandLandmarker |
| `leftIndexIntermediate` | `115` | `J_Bip_L_Index2` | `J_Bip_L_Index1` | `[0.0251, 0, -0.0]` | `[0.0001, 0.0096, -0.0144, 0.9999]` | HandLandmarker |
| `leftIndexDistal` | `116` | `J_Bip_L_Index3` | `J_Bip_L_Index2` | `[0.0155, -0.0, -0.0]` | `[0.0, -0.0026, -0.0029, 1.0]` | HandLandmarker |
| `leftMiddleProximal` | `120` | `J_Bip_L_Middle1` | `J_Bip_L_Hand` | `[0.0501, 0.0056, 0.0015]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftMiddleIntermediate` | `121` | `J_Bip_L_Middle2` | `J_Bip_L_Middle1` | `[0.028, -0.0, -0.0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftMiddleDistal` | `122` | `J_Bip_L_Middle3` | `J_Bip_L_Middle2` | `[0.0173, 0.0, 0.0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftRingProximal` | `123` | `J_Bip_L_Ring1` | `J_Bip_L_Hand` | `[0.0495, 0.0056, -0.0103]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftRingIntermediate` | `124` | `J_Bip_L_Ring2` | `J_Bip_L_Ring1` | `[0.0259, 0, 0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftRingDistal` | `125` | `J_Bip_L_Ring3` | `J_Bip_L_Ring2` | `[0.015, 0.0, 0]` | `[-0.0, 0.0114, -0.0062, 0.9999]` | HandLandmarker |
| `leftLittleProximal` | `117` | `J_Bip_L_Little1` | `J_Bip_L_Hand` | `[0.0461, 0.0056, -0.0221]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftLittleIntermediate` | `118` | `J_Bip_L_Little2` | `J_Bip_L_Little1` | `[0.0237, 0, 0.0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `leftLittleDistal` | `119` | `J_Bip_L_Little3` | `J_Bip_L_Little2` | `[0.0137, 0.0, -0.0]` | `[-0.0, -0.0096, 0.0078, 0.9999]` | HandLandmarker |
| `rightThumbMetacarpal` | `145` | `J_Bip_R_Thumb1` | `J_Bip_R_Hand` | `[-0.0027, -0.0076, 0.0121]` | `[0.7032, 0.2468, -0.244, 0.6206]` | HandLandmarker |
| `rightThumbProximal` | `146` | `J_Bip_R_Thumb2` | `J_Bip_R_Thumb1` | `[-0.0352, 0.0, -0.0]` | `[-0.0001, -0.0028, 0.0224, 0.9997]` | HandLandmarker |
| `rightThumbDistal` | `147` | `J_Bip_R_Thumb3` | `J_Bip_R_Thumb2` | `[-0.0216, 0.0, -0.0]` | `[0.0004, 0.008, -0.0402, 0.9992]` | HandLandmarker |
| `rightIndexProximal` | `133` | `J_Bip_R_Index1` | `J_Bip_R_Hand` | `[-0.0494, 0.0056, 0.0149]` | `[-0.0, -0.0097, -0.0, 1.0]` | HandLandmarker |
| `rightIndexIntermediate` | `134` | `J_Bip_R_Index2` | `J_Bip_R_Index1` | `[-0.0251, 0, -0.0]` | `[0.0001, -0.0096, 0.0144, 0.9999]` | HandLandmarker |
| `rightIndexDistal` | `135` | `J_Bip_R_Index3` | `J_Bip_R_Index2` | `[-0.0155, -0.0, -0.0]` | `[0.0, 0.0026, 0.0029, 1.0]` | HandLandmarker |
| `rightMiddleProximal` | `139` | `J_Bip_R_Middle1` | `J_Bip_R_Hand` | `[-0.0501, 0.0056, 0.0015]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightMiddleIntermediate` | `140` | `J_Bip_R_Middle2` | `J_Bip_R_Middle1` | `[-0.028, -0.0, -0.0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightMiddleDistal` | `141` | `J_Bip_R_Middle3` | `J_Bip_R_Middle2` | `[-0.0173, 0.0, 0.0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightRingProximal` | `142` | `J_Bip_R_Ring1` | `J_Bip_R_Hand` | `[-0.0495, 0.0056, -0.0103]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightRingIntermediate` | `143` | `J_Bip_R_Ring2` | `J_Bip_R_Ring1` | `[-0.0259, 0, 0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightRingDistal` | `144` | `J_Bip_R_Ring3` | `J_Bip_R_Ring2` | `[-0.015, 0.0, 0]` | `[-0.0, -0.0114, 0.0062, 0.9999]` | HandLandmarker |
| `rightLittleProximal` | `136` | `J_Bip_R_Little1` | `J_Bip_R_Hand` | `[-0.0461, 0.0056, -0.0221]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightLittleIntermediate` | `137` | `J_Bip_R_Little2` | `J_Bip_R_Little1` | `[-0.0237, 0, 0.0]` | `[0.0, 0, 0, 1]` | HandLandmarker |
| `rightLittleDistal` | `138` | `J_Bip_R_Little3` | `J_Bip_R_Little2` | `[-0.0137, 0.0, -0.0]` | `[-0.0, 0.0096, -0.0078, 0.9999]` | HandLandmarker |

---

## 3. VRM 1.0 Expressions 與 57 個 VRoid Face MorphTargets 完整映射表

### 3.1 VRM 1.0 Preset Expressions（14 個，`vrm.expressionManager.setValue()`）

| Preset Key | Bind Target (`Face (merged)`) | 用途 |
| :--- | :--- | :--- |
| `neutral` | `Face[0:Fcl_ALL_Neutral]` × 1 | 中性待機 |
| `happy` | `Face[3:Fcl_ALL_Joy]` × 1 | 開心笑眼（會**自動閉眼**，不可與 blink 疊加！） |
| `angry` | `Face[1:Fcl_ALL_Angry]` × 1 | 生氣表情 |
| `sad` | `Face[4:Fcl_ALL_Sorrow]` × 1 | 難過表情 |
| `relaxed` | `Face[2:Fcl_ALL_Fun]` × 1 | 放鬆愉悅 |
| `surprised` | `Face[5:Fcl_ALL_Surprised]` × 1 | 驚訝 |
| `blink` | `Face[13:Fcl_EYE_Close]` × 1 | 雙眼全閉 |
| `blinkLeft` | `Face[15:Fcl_EYE_Close_L]` × 1 | 左眼閉（觀眾右側 / 琥珀金眼） |
| `blinkRight` | `Face[14:Fcl_EYE_Close_R]` × 1 | 右眼閉（觀眾左側 / 寶石紅眼） |
| `aa` | `Face[39:Fcl_MTH_A]` × 1 | 張嘴「あ」 |
| `ih` | `Face[40:Fcl_MTH_I]` × 1 | 嘴型「い」 |
| `ou` | `Face[41:Fcl_MTH_U]` × 1 | 嘴型「う」 |
| `ee` | `Face[42:Fcl_MTH_E]` × 1 | 嘴型「え」 |
| `oh` | `Face[43:Fcl_MTH_O]` × 1 | 嘴型「お」 |

> `custom` expressions 為 `{}`（目前 0 個）。若需更細膩的 ARKit 52 臉部動捕（挑眉、皺眉、單邊笑眼、虎牙、嘟嘴），**直接存取 `Face` 網格的 `morphTargetDictionary` / `morphTargetInfluences`** 驅動以下獨立層：

### 3.2 全部 57 個 VRoid `Fcl_*` Morph Targets 分組清單
- **ALL 整臉（0–5）**：`Fcl_ALL_Neutral`, `Fcl_ALL_Angry`, `Fcl_ALL_Fun`, `Fcl_ALL_Joy`, `Fcl_ALL_Sorrow`, `Fcl_ALL_Surprised`
- **BRW 眉毛（6–10）**：`Fcl_BRW_Angry`, `Fcl_BRW_Fun`, `Fcl_BRW_Joy`, `Fcl_BRW_Sorrow`, `Fcl_BRW_Surprised`
- **EYE 眼睛（11–24）**：`Fcl_EYE_Natural`, `Fcl_EYE_Angry`, `Fcl_EYE_Close`, `Fcl_EYE_Close_R`, `Fcl_EYE_Close_L`, `Fcl_EYE_Fun`, `Fcl_EYE_Joy`, `Fcl_EYE_Joy_R`, `Fcl_EYE_Joy_L`, `Fcl_EYE_Sorrow`, `Fcl_EYE_Surprised`, `Fcl_EYE_Spread`, `Fcl_EYE_Iris_Hide`, `Fcl_EYE_Highlight_Hide`
- **MTH 嘴型（25–43）**：`Fcl_MTH_Close`, `Fcl_MTH_Up`, `Fcl_MTH_Down`, `Fcl_MTH_Angry`, `Fcl_MTH_Small`, `Fcl_MTH_Large`, `Fcl_MTH_Neutral`, `Fcl_MTH_Fun`, `Fcl_MTH_Joy`, `Fcl_MTH_Sorrow`, `Fcl_MTH_Surprised`, `Fcl_MTH_SkinFung`, `Fcl_MTH_SkinFung_R`, `Fcl_MTH_SkinFung_L`, `Fcl_MTH_A`, `Fcl_MTH_I`, `Fcl_MTH_U`, `Fcl_MTH_E`, `Fcl_MTH_O`
- **HA 牙齒/虎牙（44–56）**：`Fcl_HA_Hide`, `Fcl_HA_Fung1/2/3` (`_Up`/`_Low`), `Fcl_HA_Short` (`_Up`/`_Low`)

---

## 4. 3D 全身動捕管線架構（MediaPipe Tasks Vision → VRM 1.0）

### 4.1 引擎選型（零 bloat 推薦方案）
專案已安裝 **`@mediapipe/tasks-vision ^0.10.18`**，直接並發載入三大官方任務模型（無需依賴已停止維護的 Holistic Legacy WASM）：

1. **`FaceLandmarker`**（`face_landmarker.task`，60 FPS 優先）：輸出 `faceBlendshapes` (52 ARKit 係數) + `facialTransformationMatrixes` (頭部 4×4 姿態矩陣)。
2. **`PoseLandmarker`**（`pose_landmarker_lite.task` 預設 / `pose_landmarker_full.task` 高精度選項，30–60 FPS 節流）：使用 **`worldLandmarks`**（以雙髖中點為原點、公尺為單位的 3D 骨架點！**切勿用 `landmarks` 螢幕歸一化座標算關節角**）。
3. **`HandLandmarker`**（`hand_landmarker.task`，`numHands: 2`，可開關省效能）：輸出每手 21 個 3D `worldLandmarks`。

> **Solver 比較（Kalidokit vs 自研純向量 Bone Solver）**：
> - **`kalidokit`**：快速上手（`Kalidokit.Pose.solve`, `Face.solve`, `Hand.solve` 吐出 Euler），但已多年未更新，且部分手腕/腳踝軸向需手動修正與 VRM 1.0 鏡像轉換；包體輕量（~30 KB）。
> - **推薦 — 自研純數學 Three.js `Quaternion` Solver（~180 行 TS，零新依賴）**：直接以 `Vector3.cross` 構建正交基矩陣 + `setFromUnitVectors` 求解 normalized bone quaternion，無歐拉萬向鎖（Gimbal Lock）、100% 匹配 VRM 1.0 `+Z` 前向座標系。

---

### 4.2 座標系轉換與前置鏡頭鏡像公式（Mirror Mode）

MediaPipe `PoseLandmarker` `worldLandmarks` 定義：
- `+X` = 畫面右側（使用者**左手**側，若未翻轉鏡像）
- **`+Y` = 向下**（與 Three.js/VRM 相反！）
- `+Z` = 遠離鏡頭（指向使用者背後）

轉換到 **VRM 1.0 Normalized Bone Space（`+X` 角色左側、`+Y` 上、`+Z` 朝前）**：
```ts
// 鏡像模式（預設：對鏡頭揮右手，螢幕裡角色也舉畫面右側的手）
function mpToVrmMirror(p: { x: number; y: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(-p.x, -p.y, -p.z);
}
// 非鏡像模式（角色如同真人分身，左手舉左手）
function mpToVrmRaw(p: { x: number; y: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, -p.z);
}
```
> **鏡像交換規則**：鏡像模式下，**MediaPipe 偵測到的 `Left` 肢體點位必須映射到 VRM 的 `right*` 骨頭**（`eyeBlinkLeft ↔ blinkRight`、`leftUpperArm ↔ rightUpperArm`、`HandLandmarker` `handedness === 'Left' ↔ rightHand`）。

---

### 4.3 核心 Quaternion 求解算法（無萬向鎖）

#### (A) Hips & 脊椎分配（`hips` / `spine` / `chest` / `upperChest`）
- 取 `leftHip (23)`, `rightHip (24)`, `leftShoulder (11)`, `rightShoulder (12)` 轉為 VRM 座標 `pLHip`, `pRHip`, `pLSh`, `pRSh`。
- **Bone Basis**：
  - `xAxis = normalize(pLHip - pRHip)`（指向角色左側 `+X`）
  - `upVec = normalize(mid(pLSh, pRSh) - mid(pLHip, pRHip))`
  - `zAxis = normalize(cross(xAxis, upVec))`（角色面朝前 `+Z`）
  - `yAxis = normalize(cross(zAxis, xAxis))`
  - `qHipsWorld = Quaternion.setFromRotationMatrix(makeBasis(xAxis, yAxis, zAxis))`
- **脊椎扭轉分攤**：將上半身相對髖骨的相對旋轉 `qDelta = qHipsWorld^-1 * qChestWorld` 透過 `slerp(identity, qDelta, weight)` 分配給：
  - `spine`：`0.30`
  - `chest`：`0.35`
  - `upperChest`：`0.35`
- **Hips 垂直接地防浮空**：以待機 `hipsRestY`（如 `0.6864m`）加上 Squat 偏移 `deltaY = clamp((hipMidY - calibHipY) * legScale, -0.35, 0.15)`，並可選用 `vrm.scene.position.x/z` 限制在舞台範圍 `[-0.8, 0.8]` 避免走出畫面。

#### (B) Head & Neck（`FaceLandmarker` + `PoseLandmarker` 融合）
- 優先採用 `FaceLandmarker.facialTransformationMatrixes[0]` 萃取出的 `qHeadWorld`（抗遮擋與高精度俯仰），轉成相對於 `upperChest` 的 local quaternion：`qHeadRel = qUpperChest^-1 * qHeadWorld`。
- 分攤比例：`neck` 吃 `0.38`，`head` 吃 `0.62`（並 clamp `yaw ∈ [-65°, 65°]`, `pitch ∈ [-42°, 42°]`, `roll ∈ [-38°, 38°]`）。
- 當臉部暫時偵測失敗時，無縫退回 `PoseLandmarker` 鼻耳肩點位估算或平滑 SLERP 回歸 `neutral`。

#### (C) 四肢（Arms & Legs）
T-Pose 參考骨向（Normalized Bone Space）：
- `leftUpperArm` / `leftLowerArm`: `+X (1, 0, 0)`
- `rightUpperArm` / `rightLowerArm`: `-X (-1, 0, 0)`
- `leftUpperLeg` / `leftLowerLeg` / `rightUpperLeg` / `rightLowerLeg`: `-Y (0, -1, 0)`

```ts
// 通用世界空間朝向 -> 父骨區域空間 Quaternion
function solveLimbLocalQuat(
  parentWorldQuat: THREE.Quaternion,
  restDir: THREE.Vector3,
  targetWorldDir: THREE.Vector3,
): THREE.Quaternion {
  const qWorld = new THREE.Quaternion().setFromUnitVectors(restDir, targetWorldDir.clone().normalize());
  return parentWorldQuat.clone().invert().multiply(qWorld);
}
```
- **肩膀微聳 (`leftShoulder` / `rightShoulder`)**：僅將手臂舉高超過 `45°` 的部分分攤 `18%` 給鎖骨肩骨，避免腋下變形穿模。
- **肘/膝關節防反折約束**：計算 `lowerLeg` 相對 `upperLeg` 的屈曲角度，限制膝蓋僅沿 `+X`（向後彎曲）`[0°, 145°]`；避免站立時膝蓋超伸折向前。
- **腳底水平接地**：若腳踝 `visibility < 0.55`（常見於坐姿半身視訊！），**鎖定雙腿維持自然微開站姿 Idle**，絕不亂甩！

#### (D) 手指 30 根關節（`HandLandmarker`）
- MediaPipe 每手 21 點：`wrist(0)`, `thumb(1-4)`, `index(5-8)`, `middle(9-12)`, `ring(13-16)`, `pinky(17-20)`。
- 構建手掌局部基：
  - `yPalm = normalize(p(9) - p(0))`（腕→中指根）
  - `xPalm = normalize(p(5) - p(17))`（小指根→食指根，依左右手調整正負）
  - `zPalm = normalize(cross(xPalm, yPalm))`
- 各指節（Proximal / Intermediate / Distal）以相鄰向量夾角計算**彎曲度 `curl ∈ [0, 1.55 rad]`**（左手繞 `-Z`、右手繞 `+Z` 彎曲），食指至小指第 1 節額外加 `spread ∈ [-0.25, 0.25 rad]`（繞 `Y` 軸張合）。
- 大拇指使用 `leftThumbMetacarpal` / `Proximal` / `Distal` 三段向量 `setFromUnitVectors` 求解，保留對掌捏合手勢。

---

### 4.4 ARKit 52 BlendShapes → VRM 1.0 + Direct `Fcl_*` 雙軌映射表

| ARKit 52 Input (MediaPipe) | 目標輸出（Preset 或 Direct Morph） | 公式與防衝突保護 |
| :--- | :--- | :--- |
| `eyeBlinkLeft` / `eyeBlinkRight` | `blinkRight` / `blinkLeft` (鏡像) | `clamp(v * 1.45, 0, 1)`；**若 `happy > 0.25` 需衰減為 `0` 防眼皮下陷**（Wink 時例外：`happy = 0`） |
| `eyeWideLeft/Right` | `Fcl_EYE_Spread` | `clamp(max(L, R) * 1.1, 0, 1)` |
| `eyeSquintLeft/Right` + `cheekSquint*` | `Fcl_EYE_Joy_R` / `Fcl_EYE_Joy_L` | 微笑瞇眼，與 `blink` 互斥權重 |
| `eyeLookOut/In/Up/Down` | `leftEye` / `rightEye` normalized bone | Yaw `±0.20 rad`, Pitch `±0.14 rad` |
| `jawOpen` | `aa` | `clamp(jawOpen * 1.5, 0, 1)` |
| `mouthFunnel` / `mouthPucker` | `oh` / `ou` | `oh = clamp(funnel * 1.35, 0, 1)`, `ou = clamp(pucker * 1.25, 0, 1)` |
| `mouthSmileLeft/Right` | `happy` (無眨眼) + `ih` / `Fcl_MTH_Up` | `smile = clamp((L+R)*0.75, 0, 1)`；若單眼 Wink 則 `happy=0`, `ih=max(0.45, smile*0.6)` |
| `mouthFrownLeft/Right` | `sad` / `Fcl_MTH_Down` | `clamp((L+R)*0.9, 0, 1)` |
| `mouthStretchLeft/Right` | `ee` | `clamp((L+R)*0.85, 0, 1)` |
| `browInnerUp` / `browOuterUp*` | `Fcl_BRW_Surprised` + `surprised` | 驚訝挑眉優先驅動 `Fcl_BRW_Surprised` 避免強覆蓋嘴型 |
| `browDownLeft/Right` | `Fcl_BRW_Angry` + `angry` | 皺眉生氣 |
| `mouthClose` | `aa` 衰減 | `aa *= (1 - mouthClose * 0.85)` |

---

### 4.5 平滑濾波 Pipeline（One-Euro Filter + 降級保護）

- **低延遲動態平滑（One-Euro Filter）**：
  - 頭部／眼睛：`minCutoff = 1.6`, `beta = 0.04`, `dCutoff = 1.0`
  - 四肢骨架：`minCutoff = 1.2`, `beta = 0.025`, `dCutoff = 1.0`
  - 手指：`minCutoff = 2.0`, `beta = 0.05`, `dCutoff = 1.0`
  - 臉部 BlendShape：`minCutoff = 2.4`, `beta = 0.06`（閉眼 `eyeBlink*` 建議 `beta = 0.12` 保留眨眼瞬態）
- **信心度優雅降級（Confidence Fallback）**：
  - 若某關節 `visibility < 0.50` 持續 `> 250ms`：不凍結也不跳變，改以 `Quaternion.slerp(current, idleRestQuat, dt * 4.0)` 柔和回到自然垂放/呼吸待機姿勢。
- **效能預算與節流策略**：
  - `FaceLandmarker` 每幀跑（`requestAnimationFrame` / video frame change）；`PoseLandmarker` 與 `HandLandmarker` 可錯開幀或鎖定 `30 Hz`，渲染端以 `60 FPS` `slerp` 內插補幀，CPU/GPU 佔用可壓在低載！

---

### 4.6 建議 TypeScript 介面擴充（`src/types.ts`）與每幀執行順序

```ts
export type TrackingMode = 'mouse' | 'demo' | 'face' | 'fullbody';

export interface FullBodyRigState extends FaceRigState {
  poseActive: boolean;
  handsActive: boolean;
  hipsOffset: [number, number, number]; // meters relative to rest hips
  // Keyed strictly by VRM 1.0 normalized humanBone name; quaternion [x, y, z, w]
  bones: Partial<Record<string, [number, number, number, number]>>;
  // Optional direct VRoid Fcl_* morph overrides for ARKit 52 precision
  directMorphs?: Partial<Record<string, number>>;
}
```

**`Stage3D.tsx` 每幀嚴格更新順序（違反會造成抖動或穿模）**：
1. `dt = Math.min(0.05, Math.max(0.001, rawDt))`
2. 讀取最新 `FullBodyRigState`（或 `FaceRigState`）並經過 `OneEuroFilter` / `slerp`
3. 寫入 `vrm.humanoid.getNormalizedBoneNode(key).quaternion` 與 `hips.position`（若 `poseActive === false`，腿部/手臂維持放鬆 A-Pose + 呼吸擺動）
4. 寫入 `leftEye` / `rightEye` 旋轉
5. 寫入 `vrm.expressionManager.setValue(...)`（**套用防 `happy + blink` 雙疊衰減**）
6. **呼叫 `vrm.update(dt)`**（內部會同步 normalized → raw humanoid bones、套用 expression manager、並步進全部 36–64 條 SpringBone 物理！）
7. 在 `vrm.update(dt)` **之後**，再寫入 `directMorphs`（針對 `Face (merged)` 上非 preset 的 `Fcl_BRW_*` / `Fcl_EYE_*` / `Fcl_HA_*` morphTargets）與 `Gem_TiaraCrown` 浮空微擺＋四芒星粒子錨點更新！

> **OBS 透明輸出相容提醒**：`Stage3D.tsx` 維持 `alpha: true` + `preserveDrawingBuffer: true` + `ACESFilmicToneMapping (exposure: 1.12)` 即可完美相容透明背景動捕直播。
