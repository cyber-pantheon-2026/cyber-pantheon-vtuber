import { Locale } from './types';

export interface Translations {
  appName: string;
  studioSubtitle: string;
  launcherBadge: string;
  launcherTitle: string;
  launcherDesc: string;
  step1Title: string;
  step2Title: string;
  mode2dTitle: string;
  mode2dTag: string;
  mode2dDesc: string;
  mode3dTitle: string;
  mode3dTag: string;
  mode3dDesc: string;
  charGeminiName: string;
  charGeminiAlias: string;
  charGeminiDesc: string;
  charGeminiTag: string;
  comingSoon: string;
  enterStudio: string;
  backToLauncher: string;
  mode2dShort: string;
  mode3dShort: string;
  installPwa: string;
  pwaReady: string;
  obsButton: string;
  trackingTitle: string;
  trackingMouse: string;
  trackingDemo: string;
  trackingWebcam: string;
  trackingStarting: string;
  trackingWebcamActive: string;
  trackingWebcamFallback: string;
  trackingHintMouse: string;
  trackingHintDemo: string;
  trackingHintWebcam: string;
  expressionsTitle: string;
  hotkeyHint: string;
  presetNeutral: string;
  presetSmile: string;
  presetWink: string;
  presetSurprised: string;
  presetBlush: string;
  presetHype: string;
  presetGloom: string;
  presetAngry: string;
  slidersTitle: string;
  sliderSmile: string;
  sliderBlinkL: string;
  sliderBlinkR: string;
  sliderMouth: string;
  sliderSurprised: string;
  sliderBlush: string;
  sliderBounce: string;
  sliderSparkle: string;
  resetExpressions: string;
  backgroundTitle: string;
  bgTransparent: string;
  bgGreen: string;
  bgMagenta: string;
  bgSolid: string;
  bgImage: string;
  uploadBgImage: string;
  clearBgImage: string;
  cameraTitle: string;
  cameraZoom: string;
  cameraPanX: string;
  cameraPanY: string;
  cameraReset: string;
  cameraPresetFull: string;
  cameraPresetUpper: string;
  cameraHint: string;
  loadModelBtn: string;
  resetModelBtn: string;
  customModelHint: string;
  obsModalTitle: string;
  obsModalSubtitle: string;
  obsRoomCode: string;
  obsRegenerate: string;
  obsReceiverUrl: string;
  obsCopyUrl: string;
  obsCopied: string;
  obsOpenPreview: string;
  obsStatusLocal: string;
  obsStatusWebrtcReady: string;
  obsStatusWebrtcConnected: string;
  obsStatusOffline: string;
  obsMethodATitle: string;
  obsMethodASteps: string[];
  obsMethodBTitle: string;
  obsMethodBSteps: string[];
  obsUseGreenScreenBtn: string;
  close: string;
  receiverBadge: string;
  receiverWaiting: string;
  receiverConnected: string;
  mobileTabTrack: string;
  mobileTabExpr: string;
  mobileTabBg: string;
  mobileTabCam: string;
  langLabel: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  'zh-TW': {
    appName: '賽博神殿虛擬主播攝影棚',
    studioSubtitle: '2D 類動態立繪與 3D 渲染工作站',
    launcherBadge: '網路應用程式工作站',
    launcherTitle: '建立新的虛擬主播專案',
    launcherDesc: '選擇運作模式與角色形象，立即進入即時追蹤與直播整合攝影棚。',
    step1Title: '步驟一：選擇渲染模式',
    step2Title: '步驟二：選擇角色（初版）',
    mode2dTitle: '平面動態模式',
    mode2dTag: '類動態立繪體驗',
    mode2dDesc: '使用高解析度透明原畫分層變形、眼神跟隨、自動眨眼與彈性物理，呈現精緻二次元立繪演出。',
    mode3dTitle: '立體模型模式',
    mode3dTag: '即時立體卡通渲染',
    mode3dDesc: '即時立體卡通著色模型，完整支援頭部六軸轉動、異色雙瞳、浮空星冠與流體髮絲物理。',
    charGeminiName: '哈基米（雙子星貓娘）',
    charGeminiAlias: '星界貓娘・初版主力角色',
    charGeminiDesc: '藍紫粉漸變波浪長髮、浮空香檳金星冠、右粉左金異色瞳、星空深藍荷葉禮服。',
    charGeminiTag: '已就緒',
    comingSoon: '籌備中',
    enterStudio: '進入攝影棚',
    backToLauncher: '切換模式',
    mode2dShort: '平面模式',
    mode3dShort: '立體模式',
    installPwa: '安裝桌面版',
    pwaReady: '離線可用',
    obsButton: '直播整合',
    trackingTitle: '即時追蹤來源',
    trackingMouse: '滑鼠跟隨',
    trackingDemo: '自動展示',
    trackingWebcam: '視訊鏡頭',
    trackingStarting: '正在啟動臉部追蹤引擎…',
    trackingWebcamActive: '視訊臉部追蹤運作中',
    trackingWebcamFallback: '未偵測到鏡頭或權限被拒，已自動切換回滑鼠跟隨模式。',
    trackingHintMouse: '移動滑鼠游標即可控制角色視線與頭部轉向，並具備自動眨眼與呼吸物理。',
    trackingHintDemo: '自動循環演出微笑、眨眼、交談與張望動作，適合無鏡頭時測試與預覽。',
    trackingHintWebcam: '透過本地臉部特徵點即時驅動頭部角度、雙眼眨眼與口型開合。',
    expressionsTitle: '表情快捷鍵',
    hotkeyHint: '鍵盤數字 1 至 8 快速觸發表情與可愛特效',
    presetNeutral: '預設自然',
    presetSmile: '元氣微笑',
    presetWink: '愛心眨眼',
    presetSurprised: '驚訝汗滴',
    presetBlush: '爆紅害羞',
    presetHype: '星星閃耀',
    presetGloom: '陰影呆滯',
    presetAngry: '哈氣炸毛',
    slidersTitle: '細部表情與物理微調',
    sliderSmile: '微笑幅度',
    sliderBlinkL: '左眼閉合',
    sliderBlinkR: '右眼閉合',
    sliderMouth: '張口幅度',
    sliderSurprised: '驚訝強度',
    sliderBlush: '臉紅濃度',
    sliderBounce: '物理彈性',
    sliderSparkle: '星芒特效',
    resetExpressions: '重設表情',
    backgroundTitle: '舞台背景設定',
    bgTransparent: '透明背景',
    bgGreen: '綠幕去背',
    bgMagenta: '洋紅去背',
    bgSolid: '自訂純色',
    bgImage: '自訂圖片',
    uploadBgImage: '上傳背景圖片',
    clearBgImage: '移除背景圖',
    cameraTitle: '鏡頭構圖',
    cameraZoom: '縮放倍率',
    cameraPanX: '水平位移',
    cameraPanY: '垂直位移',
    cameraReset: '重設構圖',
    cameraPresetFull: '完整全身',
    cameraPresetUpper: '上半身特寫',
    cameraHint: '左鍵拖曳旋轉，按住 Shift 加左鍵拖曳平移，滾輪縮放視角。',
    loadModelBtn: '匯入外部 .vrm / .glb 模型',
    resetModelBtn: '還原預設哈基米',
    customModelHint: '支援 VRoid Studio 與 Blender 匯出之 .vrm / .glb 模型即時驅動。',
    obsModalTitle: '免安裝直播接收器整合',
    obsModalSubtitle: '直接貼上透明背景接收網址至直播軟體瀏覽器來源，無需安裝虛擬攝影機驅動。',
    obsRoomCode: '同步房間代碼',
    obsRegenerate: '重新產生',
    obsReceiverUrl: '透明接收端網址',
    obsCopyUrl: '複製網址',
    obsCopied: '已複製',
    obsOpenPreview: '開啟接收預覽',
    obsStatusLocal: '本機同源同步就緒',
    obsStatusWebrtcReady: '點對點連線待命中',
    obsStatusWebrtcConnected: '已連線至接收端',
    obsStatusOffline: '離線本機模式',
    obsMethodATitle: '方案甲（推薦）：瀏覽器來源透明直連',
    obsMethodASteps: [
      '點擊上方「複製網址」取得專屬透明接收端網址。',
      '開啟直播軟體，在「來源」面板新增「瀏覽器」來源。',
      '貼上網址並將寬度設為 1280、高度設為 720（或 1920 × 1080）。',
      '保持本攝影棚分頁開啟，角色動作與表情將即時同步並自動透明去背。',
    ],
    obsMethodBTitle: '方案乙（備用）：視窗擷取搭配綠幕濾鏡',
    obsMethodBSteps: [
      '將本攝影棚背景切換為「綠幕去背」純綠背景。',
      '在直播軟體新增「視窗擷取」指向此瀏覽器視窗。',
      '對該來源右鍵開啟「濾鏡」，新增「色度鍵」並選擇綠色即可去背。',
    ],
    obsUseGreenScreenBtn: '一鍵切換綠幕背景',
    close: '關閉',
    receiverBadge: '直播透明接收模式',
    receiverWaiting: '等待攝影棚同步訊號…',
    receiverConnected: '即時同步中',
    mobileTabTrack: '追蹤',
    mobileTabExpr: '表情',
    mobileTabBg: '背景',
    mobileTabCam: '鏡頭',
    langLabel: '語言',
  },
  en: {
    appName: 'Cyber Pantheon VTuber Studio',
    studioSubtitle: '2D Live-Rig & 3D Stylized Studio',
    launcherBadge: 'Installable Web Studio',
    launcherTitle: 'Start a New VTuber Session',
    launcherDesc: 'Choose 2D or 3D mode and select your talent to launch real-time tracking and OBS output.',
    step1Title: 'Step 1: Choose Studio Mode',
    step2Title: 'Step 2: Select Character (V1)',
    mode2dTitle: '2D Mode',
    mode2dTag: 'VTube Studio Feel',
    mode2dDesc: 'Layered 2.5D rigging on high-res transparent concept art with gaze tracking, blinking, lip-sync, and spring physics.',
    mode3dTitle: '3D Mode',
    mode3dTag: 'VRoid / Reze Studio Feel',
    mode3dDesc: 'Stylized WebGL toon-shaded 3D avatar with full head rotation, heterochromia eyes, floating starry tiara, and hair physics.',
    charGeminiName: 'Gemini (Hakimi)',
    charGeminiAlias: 'Starlight Catgirl · V1 Launch Talent',
    charGeminiDesc: 'Long wavy blue-lavender-pink hair, floating champagne-gold starry tiara crown, rose-pink & amber-gold heterochromia eyes.',
    charGeminiTag: 'Ready',
    comingSoon: 'Coming Soon',
    enterStudio: 'Enter Studio',
    backToLauncher: 'Switch Mode',
    mode2dShort: '2D Mode',
    mode3dShort: '3D Mode',
    installPwa: 'Install App',
    pwaReady: 'Offline Ready',
    obsButton: 'OBS Output',
    trackingTitle: 'Tracking Input',
    trackingMouse: 'Mouse Follow',
    trackingDemo: 'Auto Demo',
    trackingWebcam: 'Webcam Face',
    trackingStarting: 'Loading MediaPipe face tracker…',
    trackingWebcamActive: 'Webcam face tracking active',
    trackingWebcamFallback: 'No webcam detected or permission denied. Running in Mouse Follow mode.',
    trackingHintMouse: 'Move your cursor to steer head angle and eye gaze with natural auto-blink and breathing.',
    trackingHintDemo: 'Cycles lively idle expressions, talking, and head motion without a webcam.',
    trackingHintWebcam: 'Real-time local MediaPipe FaceLandmarker drives head pose, eye blink, and lip-sync.',
    expressionsTitle: 'Expression Hotkeys',
    hotkeyHint: 'Press keys 1–8 for expressions & cute emotes',
    presetNeutral: 'Neutral',
    presetSmile: 'Happy Smile',
    presetWink: 'Heart Wink',
    presetSurprised: 'Sweat Shock',
    presetBlush: 'Shy Blush',
    presetHype: 'Starry Eyes',
    presetGloom: 'Gloom Daze',
    presetAngry: 'Cat Hiss',
    slidersTitle: 'Expression & Physics Sliders',
    sliderSmile: 'Smile',
    sliderBlinkL: 'Left Blink',
    sliderBlinkR: 'Right Blink',
    sliderMouth: 'Mouth Open',
    sliderSurprised: 'Surprised',
    sliderBlush: 'Blush',
    sliderBounce: 'Physics Bounce',
    sliderSparkle: 'Star Sparkles',
    resetExpressions: 'Reset Expressions',
    backgroundTitle: 'Stage Background',
    bgTransparent: 'Transparent',
    bgGreen: 'Green Screen',
    bgMagenta: 'Magenta Key',
    bgSolid: 'Solid Color',
    bgImage: 'Custom Image',
    uploadBgImage: 'Upload Background Image',
    clearBgImage: 'Remove Image',
    cameraTitle: 'Camera Framing',
    cameraZoom: 'Zoom',
    cameraPanX: 'Pan X',
    cameraPanY: 'Pan Y',
    cameraReset: 'Reset Camera',
    cameraPresetFull: 'Full Body',
    cameraPresetUpper: 'Upper Body',
    cameraHint: 'Left-drag to orbit, Shift + left-drag to pan, scroll to zoom.',
    loadModelBtn: 'Load External .vrm / .glb Model',
    resetModelBtn: 'Reset to Default Gemini',
    customModelHint: 'Supports VRoid Studio .vrm and Blender .glb avatars with live tracking.',
    obsModalTitle: 'OBS Zero-Install Receiver',
    obsModalSubtitle: 'Paste the transparent Receiver URL directly into an OBS Browser Source—no virtual camera driver needed.',
    obsRoomCode: 'Sync Room ID',
    obsRegenerate: 'New ID',
    obsReceiverUrl: 'Transparent Receiver URL',
    obsCopyUrl: 'Copy URL',
    obsCopied: 'Copied',
    obsOpenPreview: 'Open Preview',
    obsStatusLocal: 'Local Broadcast Sync Ready',
    obsStatusWebrtcReady: 'WebRTC Waiting for OBS',
    obsStatusWebrtcConnected: 'WebRTC Receiver Connected',
    obsStatusOffline: 'Offline Local Mode',
    obsMethodATitle: 'Method A (Recommended): OBS Browser Source',
    obsMethodASteps: [
      'Click Copy URL above to copy your room Receiver URL.',
      'In OBS Studio, click + under Sources and add a Browser Source.',
      'Paste the URL and set Width to 1280 and Height to 720 (or 1920 × 1080).',
      'Keep this Studio tab open; pose and expressions stream live with transparent alpha.',
    ],
    obsMethodBTitle: 'Method B (Fallback): Window Capture + Chroma Key',
    obsMethodBSteps: [
      'Switch the Stage Background to Green Screen (#00FF00).',
      'In OBS Studio, add a Window Capture source targeting this browser window.',
      'Open Filters on the source, add Chroma Key, and select Green.',
    ],
    obsUseGreenScreenBtn: 'Switch to Green Screen Now',
    close: 'Close',
    receiverBadge: 'OBS Transparent Receiver',
    receiverWaiting: 'Waiting for Studio feed…',
    receiverConnected: 'Live Sync Connected',
    mobileTabTrack: 'Track',
    mobileTabExpr: 'Face',
    mobileTabBg: 'Backdrop',
    mobileTabCam: 'Camera',
    langLabel: 'Language',
  },
  ja: {
    appName: 'サイバーパンテオン配信スタジオ',
    studioSubtitle: '平面リグ・立体モデル対応スタジオ',
    launcherBadge: 'インストール対応ウェブスタジオ',
    launcherTitle: '新しい配信プロジェクトを作成',
    launcherDesc: '平面モードまたは立体モードとキャラクターを選び、リアルタイム追跡スタジオを開始します。',
    step1Title: '手順1：表示モードを選択',
    step2Title: '手順2：キャラクターを選択（初期版）',
    mode2dTitle: '平面リグモード',
    mode2dTag: '立ち絵ライブ表現',
    mode2dDesc: '高解像度透過イラストに多層変形、視線追従、自動まばたき、揺れ物理を適用します。',
    mode3dTitle: '立体モデルモード',
    mode3dTag: 'トゥーン立体表現',
    mode3dDesc: 'リアルタイム立体トゥーンモデルで頭部回転、オッドアイ、浮遊星冠、髪の揺れを再現します。',
    charGeminiName: 'ジェミニ娘（ハキミ）',
    charGeminiAlias: '星界猫娘・初期メインタレント',
    charGeminiDesc: '青紫桃グラデーションの長髪、シャンパンゴールドの浮遊星冠、右桃・左琥珀のオッドアイ。',
    charGeminiTag: '利用可能',
    comingSoon: '準備中',
    enterStudio: 'スタジオへ入る',
    backToLauncher: 'モード切替',
    mode2dShort: '平面モード',
    mode3dShort: '立体モード',
    installPwa: 'アプリ導入',
    pwaReady: 'オフライン対応',
    obsButton: '配信連携',
    trackingTitle: 'トラッキング入力',
    trackingMouse: 'マウス追従',
    trackingDemo: '自動デモ',
    trackingWebcam: 'カメラ追跡',
    trackingStarting: '顔認識エンジンを起動中…',
    trackingWebcamActive: 'カメラ顔追跡が有効です',
    trackingWebcamFallback: 'カメラが見つからないか拒否されました。マウス追従モードで動作します。',
    trackingHintMouse: 'カーソル移動で視線と顔の向きを操作でき、自動まばたきと呼吸が動作します。',
    trackingHintDemo: 'カメラなしでも笑顔・会話・見回しモーションを自動再生して確認できます。',
    trackingHintWebcam: 'ローカル顔特徴点追跡により顔の角度・まばたき・口の動きをリアルタイム反映します。',
    expressionsTitle: '表情ショートカット',
    hotkeyHint: '数字キー 1〜8 で表情＆エモート即時切替',
    presetNeutral: '通常',
    presetSmile: '元気な笑顔',
    presetWink: 'ハートウィンク',
    presetSurprised: 'おどろき汗',
    presetBlush: '赤面照れ',
    presetHype: 'きらめき星',
    presetGloom: 'しょんぼり影',
    presetAngry: 'ぷんぷん威嚇',
    slidersTitle: '表情・物理スライダー',
    sliderSmile: '笑顔',
    sliderBlinkL: '左まばたき',
    sliderBlinkR: '右まばたき',
    sliderMouth: '口の開き',
    sliderSurprised: '驚き',
    sliderBlush: '赤面',
    sliderBounce: '揺れ強度',
    sliderSparkle: '星エフェクト',
    resetExpressions: '表情を初期化',
    backgroundTitle: '背景設定',
    bgTransparent: '透過背景',
    bgGreen: 'グリーンバック',
    bgMagenta: 'マゼンタ抜色',
    bgSolid: '単色背景',
    bgImage: '画像アップロード',
    uploadBgImage: '背景画像を選択',
    clearBgImage: '画像を解除',
    cameraTitle: 'カメラ構図',
    cameraZoom: '拡大率',
    cameraPanX: '横位置',
    cameraPanY: '縦位置',
    cameraReset: '構図を初期化',
    cameraPresetFull: '全身表示',
    cameraPresetUpper: '上半身アップ',
    cameraHint: '左ドラッグで回転、Shift＋左ドラッグで平行移動、ホイールで拡大縮小。',
    loadModelBtn: '外部 .vrm / .glb モデルを読込',
    resetModelBtn: '初期ハキミに戻す',
    customModelHint: 'VRoid Studio製 .vrm や Blender製 .glb モデルの即時駆動に対応。',
    obsModalTitle: '導入不要の配信受信連携',
    obsModalSubtitle: '透過受信リンクを配信ソフトのブラウザソースに貼るだけで、仮想カメラ不要で透過合成できます。',
    obsRoomCode: '同期ルーム番号',
    obsRegenerate: '再生成',
    obsReceiverUrl: '透過受信リンク',
    obsCopyUrl: 'リンクをコピー',
    obsCopied: 'コピー済み',
    obsOpenPreview: '受信プレビューを開く',
    obsStatusLocal: 'ローカル同源同期・待機中',
    obsStatusWebrtcReady: '直接通信・接続待ち',
    obsStatusWebrtcConnected: '受信側と接続済み',
    obsStatusOffline: 'オフライン動作',
    obsMethodATitle: '方法A（推奨）：ブラウザソース透過直結',
    obsMethodASteps: [
      '上の「リンクをコピー」から専用透過受信リンクを取得します。',
      '配信ソフトのソース一覧から「ブラウザ」を追加します。',
      'リンクを貼り付け、幅 1280・高さ 720（または 1920 × 1080）に設定します。',
      '本スタジオを開いたままにすると、背景透過でリアルタイム同期されます。',
    ],
    obsMethodBTitle: '方法B（代替）：ウィンドウキャプチャ＋クロマキー',
    obsMethodBSteps: [
      '背景設定を「グリーンバック」に切り替えます。',
      '配信ソフトで「ウィンドウキャプチャ」を追加し本画面を指定します。',
      'ソースのフィルタに「クロマキー（緑）」を追加して背景を抜きます。',
    ],
    obsUseGreenScreenBtn: '今すぐグリーンバックへ切替',
    close: '閉じる',
    receiverBadge: '配信用透過受信モード',
    receiverWaiting: 'スタジオからの同期を待機中…',
    receiverConnected: 'リアルタイム同期中',
    mobileTabTrack: '追跡',
    mobileTabExpr: '表情',
    mobileTabBg: '背景',
    mobileTabCam: '構図',
    langLabel: '言語',
  },
};
