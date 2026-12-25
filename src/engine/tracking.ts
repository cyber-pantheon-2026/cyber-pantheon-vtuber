import { DEFAULT_RIG, FaceRigState } from '../types';

export interface WebcamTrackerHandle {
  stop: () => void;
  videoEl: HTMLVideoElement;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeDemoRig(timeSec: number): FaceRigState {
  const talkBurst = Math.max(0, Math.sin(timeSec * 0.9)) * Math.abs(Math.sin(timeSec * 6.5));
  return {
    headYaw: Math.sin(timeSec * 0.85) * 0.42 + Math.sin(timeSec * 1.9) * 0.12,
    headPitch: Math.sin(timeSec * 0.65 + 0.8) * 0.22,
    headRoll: Math.sin(timeSec * 0.55 + 1.4) * 0.28,
    eyeBlinkLeft: 0,
    eyeBlinkRight: 0,
    eyeLookX: Math.sin(timeSec * 1.1) * 0.5,
    eyeLookY: Math.cos(timeSec * 0.7) * 0.25,
    mouthOpen: clamp(talkBurst * 0.65, 0, 0.8),
    mouthSmile: 0.45 + 0.35 * Math.sin(timeSec * 0.5),
    surprised: Math.max(0, Math.sin(timeSec * 0.4 - 1.2) - 0.82) * 3.0,
    blush: 0.2 + Math.max(0, Math.sin(timeSec * 0.35)) * 0.35,
    sparkle: 0.45 + 0.35 * Math.sin(timeSec * 1.2),
  };
}

export function computeMouseRig(normX: number, normY: number): FaceRigState {
  return {
    ...DEFAULT_RIG,
    headYaw: clamp(normX * 0.75, -1, 1),
    headPitch: clamp(-normY * 0.55, -1, 1),
    headRoll: clamp(normX * 0.25, -0.6, 0.6),
    eyeLookX: clamp(normX * 0.9, -1, 1),
    eyeLookY: clamp(-normY * 0.7, -1, 1),
  };
}

export async function startWebcamFaceTracking(
  onRigUpdate: (rig: FaceRigState) => void,
  onError: (reason: string) => void
): Promise<WebcamTrackerHandle | null> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    onError('no-media-devices');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });
  } catch (err) {
    onError(err instanceof Error ? err.message : 'camera-denied');
    return null;
  }

  const videoEl = document.createElement('video');
  videoEl.srcObject = stream;
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.autoplay = true;

  try {
    await videoEl.play();
  } catch {
    // ignore autoplay warning
  }

  let stopped = false;
  let rafId = 0;

  try {
    const vision = await import('@mediapipe/tasks-vision');
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
    );
    const faceLandmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        delegate: 'GPU',
      },
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
      runningMode: 'VIDEO',
      numFaces: 1,
    });

    let lastVideoTime = -1;

    const loop = () => {
      if (stopped) return;
      if (videoEl.readyState >= 2 && videoEl.currentTime !== lastVideoTime) {
        lastVideoTime = videoEl.currentTime;
        const result = faceLandmarker.detectForVideo(videoEl, performance.now());

        if (result.faceBlendshapes && result.faceBlendshapes.length > 0) {
          const cats = result.faceBlendshapes[0].categories;
          const map = new Map<string, number>();
          for (const c of cats) {
            map.set(c.categoryName, c.score);
          }

          let yaw = 0;
          let pitch = 0;
          let roll = 0;

          if (result.facialTransformationMatrixes && result.facialTransformationMatrixes.length > 0) {
            const m = result.facialTransformationMatrixes[0].data;
            // Column-major 4x4 rotation matrix extraction
            const sy = Math.sqrt(m[0] * m[0] + m[1] * m[1]);
            if (sy > 1e-5) {
              pitch = Math.atan2(-m[6], m[10]);
              yaw = Math.atan2(m[2], sy);
              roll = Math.atan2(-m[1], m[0]);
            }
          }

          const blinkL = clamp((map.get('eyeBlinkLeft') ?? 0) * 1.45, 0, 1);
          const blinkR = clamp((map.get('eyeBlinkRight') ?? 0) * 1.45, 0, 1);
          const jawOpen = clamp((map.get('jawOpen') ?? 0) * 1.5, 0, 1);
          const smile = clamp(
            ((map.get('mouthSmileLeft') ?? 0) + (map.get('mouthSmileRight') ?? 0)) * 0.75,
            0,
            1
          );
          const browUp = clamp(
            ((map.get('browInnerUp') ?? 0) + (map.get('eyeWideLeft') ?? 0)) * 0.8,
            0,
            1
          );
          const lookX = clamp(
            (map.get('eyeLookOutLeft') ?? 0) - (map.get('eyeLookInLeft') ?? 0),
            -1,
            1
          );
          const lookY = clamp(
            (map.get('eyeLookUpLeft') ?? 0) - (map.get('eyeLookDownLeft') ?? 0),
            -1,
            1
          );

          onRigUpdate({
            headYaw: clamp(-yaw * 1.8, -1, 1),
            headPitch: clamp(pitch * 1.8, -1, 1),
            headRoll: clamp(-roll * 1.6, -1, 1),
            eyeBlinkLeft: blinkR, // mirror webcam
            eyeBlinkRight: blinkL,
            eyeLookX: -lookX,
            eyeLookY: lookY,
            mouthOpen: jawOpen,
            mouthSmile: smile,
            surprised: browUp,
            blush: 0,
            sparkle: smile * 0.4,
          });
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return {
      videoEl,
      stop: () => {
        stopped = true;
        cancelAnimationFrame(rafId);
        faceLandmarker.close();
        stream.getTracks().forEach((t) => t.stop());
      },
    };
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    onError(err instanceof Error ? err.message : 'mediapipe-init-failed');
    return null;
  }
}
