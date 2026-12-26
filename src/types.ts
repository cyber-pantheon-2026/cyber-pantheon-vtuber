export type StudioMode = '2d' | '3d';
export type CharacterId = 'gemini';
export type Locale = 'zh-TW' | 'en' | 'ja';

export type BackgroundMode = 'transparent' | 'green' | 'magenta' | 'solid' | 'image';
export type TrackingSource = 'mouse' | 'demo' | 'webcam';

export type ExpressionPresetId =
  | 'neutral'
  | 'smile'
  | 'wink'
  | 'surprised'
  | 'blush'
  | 'hype'
  | 'gloom'
  | 'angry';

export interface FaceRigState {
  headYaw: number;       // -1 .. 1 (left .. right)
  headPitch: number;     // -1 .. 1 (down .. up)
  headRoll: number;      // -1 .. 1 (tilt CCW .. CW)
  eyeBlinkLeft: number;  // 0 .. 1 (character's left eye = viewer right, amber-gold)
  eyeBlinkRight: number; // 0 .. 1 (character's right eye = viewer left, rose-pink)
  eyeLookX: number;      // -1 .. 1
  eyeLookY: number;      // -1 .. 1
  mouthOpen: number;     // 0 .. 1
  mouthSmile: number;    // 0 .. 1
  surprised: number;     // 0 .. 1
  blush: number;         // 0 .. 1
  sparkle: number;       // 0 .. 1
  angry?: number;        // 0 .. 1
  gloom?: number;        // 0 .. 1
  activePreset?: ExpressionPresetId;
}

export interface ExpressionOverrides {
  smile: number;
  blinkLeft: number;
  blinkRight: number;
  mouthOpen: number;
  surprised: number;
  blush: number;
  physicsBounce: number; // 0 .. 2 (default 1.0)
  sparkle: number;
  angry?: number;
  gloom?: number;
}

export interface BackgroundConfig {
  mode: BackgroundMode;
  solidColor: string;
  imageDataUrl: string | null;
}

export interface CameraConfig {
  zoom: number; // 0.5 .. 2.4
  panX: number; // -0.5 .. 0.5
  panY: number; // -0.5 .. 0.5
}

export type ShadingMode = 'lit' | 'unlit' | 'normal' | 'wireframe';

export interface DebugConfig {
  showWireframe: boolean;
  showRigging: boolean;
  shadingMode: ShadingMode;
  showTextureInfo: boolean;
}

export const DEFAULT_DEBUG: DebugConfig = {
  showWireframe: false,
  showRigging: false,
  shadingMode: 'lit',
  showTextureInfo: false,
};

export interface SyncPacket {
  type: 'state';
  timestamp: number;
  studioMode: StudioMode;
  character: CharacterId;
  rig: FaceRigState;
  physicsBounce: number;
  background: BackgroundConfig;
  camera: CameraConfig;
}

export const DEFAULT_RIG: FaceRigState = {
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  eyeBlinkLeft: 0,
  eyeBlinkRight: 0,
  eyeLookX: 0,
  eyeLookY: 0,
  mouthOpen: 0,
  mouthSmile: 0.2,
  surprised: 0,
  blush: 0,
  sparkle: 0.25,
};

export const DEFAULT_OVERRIDES: ExpressionOverrides = {
  smile: 0.2,
  blinkLeft: 0,
  blinkRight: 0,
  mouthOpen: 0,
  surprised: 0,
  blush: 0,
  physicsBounce: 1.0,
  sparkle: 0.3,
};

export const DEFAULT_CAMERA: CameraConfig = {
  zoom: 1.0,
  panX: 0,
  panY: 0,
};

export const DEFAULT_BACKGROUND: BackgroundConfig = {
  mode: 'transparent',
  solidColor: '#13172b',
  imageDataUrl: null,
};

export const EXPRESSION_PRESETS: Record<ExpressionPresetId, Partial<ExpressionOverrides>> = {
  neutral: { smile: 0.2, blinkLeft: 0, blinkRight: 0, mouthOpen: 0, surprised: 0, blush: 0, sparkle: 0.25, angry: 0, gloom: 0 },
  smile: { smile: 1.0, blinkLeft: 0.12, blinkRight: 0.12, mouthOpen: 0.28, surprised: 0, blush: 0.35, sparkle: 0.65, angry: 0, gloom: 0 },
  wink: { smile: 0.85, blinkLeft: 0, blinkRight: 1.0, mouthOpen: 0.15, surprised: 0, blush: 0.3, sparkle: 0.7, angry: 0, gloom: 0 },
  surprised: { smile: 0, blinkLeft: 0, blinkRight: 0, mouthOpen: 0.85, surprised: 1.0, blush: 0.15, sparkle: 0.5, angry: 0, gloom: 0 },
  blush: { smile: 0.55, blinkLeft: 0.18, blinkRight: 0.18, mouthOpen: 0.05, surprised: 0, blush: 1.0, sparkle: 0.45, angry: 0, gloom: 0 },
  hype: { smile: 1.0, blinkLeft: 0, blinkRight: 0, mouthOpen: 0.6, surprised: 0.3, blush: 0.5, sparkle: 1.0, angry: 0, gloom: 0 },
  gloom: { smile: 0, blinkLeft: 0.35, blinkRight: 0.35, mouthOpen: 0.05, surprised: 0, blush: 0, sparkle: 0, angry: 0, gloom: 1.0 },
  angry: { smile: 0, blinkLeft: 0.1, blinkRight: 0.1, mouthOpen: 0.45, surprised: 0.2, blush: 0.45, sparkle: 0.2, angry: 1.0, gloom: 0 },
};
