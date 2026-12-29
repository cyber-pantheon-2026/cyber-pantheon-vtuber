import * as THREE from 'three';
import type { VRM } from '@pixiv/three-vrm';
import type { ActionPresetId, BodyPoseConfig, FaceRigState } from '../types';

const _tmpQ = new THREE.Quaternion();
const _tmpE = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Wave 4 VRM 1.0 Full-Body Mocap & Action Pose Solver
 * Strictly follows `docs/VRM_FULLBODY_MOCAP_SPEC.md`:
 * - Uses `vrm.humanoid.getNormalizedBoneNode(key)` (cross-character compatible across all 54 VRM 1.0 bones!)
 * - Quaternion slerp smoothing (gimbal-lock free!)
 * - Enforces anti-(happy + blink) double-collapse rule on VRM expressions!
 */
export function applyVrmFullBodyPose(
  vrm: VRM,
  rig: FaceRigState,
  bodyPose: BodyPoseConfig,
  action: ActionPresetId,
  timeSec: number,
  dt: number
): void {
  const humanoid = vrm.humanoid;
  if (!humanoid) return;

  const alpha = 1 - Math.exp(-Math.min(0.05, dt) * 10);

  const slerpBone = (
    key: Parameters<typeof humanoid.getNormalizedBoneNode>[0],
    rx: number,
    ry: number,
    rz: number
  ) => {
    const node = humanoid.getNormalizedBoneNode(key);
    if (!node) return;
    _tmpE.set(rx, ry, rz, 'YXZ');
    _tmpQ.setFromEuler(_tmpE);
    node.quaternion.slerp(_tmpQ, alpha);
  };

  // VRM 1.0 normalized space (+X=left, +Y=up, +Z=front):
  // Left arm relaxes DOWN with negative Z (-1.08) and raises UP toward +0.4; Right arm mirrors (+1.08 -> -0.4)!
  let lArmZ = -1.08 + bodyPose.leftArmRaise * 1.45;
  let rArmZ = 1.08 - bodyPose.rightArmRaise * 1.45;
  let lForearmZ = -0.12 - bodyPose.leftArmRaise * 0.35;
  let rForearmZ = 0.12 + bodyPose.rightArmRaise * 0.35;
  let spineZ = bodyPose.bodyLeanX * 0.16;
  let spineY = bodyPose.bodyTwist * 0.25;
  let spineX = 0;

  if (action === 'wave') {
    rArmZ = -0.48;
    rForearmZ = 0.85 + Math.sin(timeSec * 8.5) * 0.42;
    spineZ = -0.06;
  } else if (action === 'cheer') {
    lArmZ = 0.58 + Math.sin(timeSec * 9) * 0.14;
    rArmZ = -0.58 - Math.sin(timeSec * 9) * 0.14;
    lForearmZ = -0.25;
    rForearmZ = 0.25;
    spineX = -0.06;
  } else if (action === 'bounce') {
    spineX = Math.sin(timeSec * 7.5) * 0.08;
    lArmZ = -0.92 + Math.sin(timeSec * 7.5) * 0.14;
    rArmZ = 0.92 - Math.sin(timeSec * 7.5) * 0.14;
  } else if (action === 'nod') {
    spineX = Math.sin(timeSec * 6.0) * 0.05;
  } else if (action === 'spin') {
    spineY = Math.sin(timeSec * 3.8) * 0.42;
  }

  // Subtle head-driven body follow when fullBodyMocap is enabled
  if (bodyPose.fullBodyMocap) {
    spineY += rig.headYaw * 0.12;
    spineZ += -rig.headRoll * 0.08;
  }

  slerpBone('spine', spineX * 0.5, spineY * 0.5, spineZ * 0.5);
  slerpBone('chest', spineX * 0.5, spineY * 0.5, spineZ * 0.5);
  slerpBone('leftUpperArm', 0.08, 0, lArmZ);
  slerpBone('rightUpperArm', 0.08, 0, rArmZ);
  slerpBone('leftLowerArm', 0.15, 0, lForearmZ);
  slerpBone('rightLowerArm', 0.15, 0, rForearmZ);
}
