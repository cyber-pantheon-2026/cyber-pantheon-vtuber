import { FaceRigState } from '../types';

export interface SpringChannel {
  value: number;
  velocity: number;
}

export interface PhysicsState {
  headYaw: SpringChannel;
  headPitch: SpringChannel;
  headRoll: SpringChannel;
  hairSwayX: SpringChannel;
  hairBounceY: SpringChannel;
  earTwitch: SpringChannel;
  breathPhase: number;
  blinkTimer: number;
  blinkDuration: number;
  autoBlink: number;
  time: number;
}

export function createPhysicsState(): PhysicsState {
  return {
    headYaw: { value: 0, velocity: 0 },
    headPitch: { value: 0, velocity: 0 },
    headRoll: { value: 0, velocity: 0 },
    hairSwayX: { value: 0, velocity: 0 },
    hairBounceY: { value: 0, velocity: 0 },
    earTwitch: { value: 0, velocity: 0 },
    breathPhase: 0,
    blinkTimer: 2.2,
    blinkDuration: 0,
    autoBlink: 0,
    time: 0,
  };
}

function stepSpring(
  ch: SpringChannel,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): number {
  const force = (target - ch.value) * stiffness;
  ch.velocity += force * dt;
  ch.velocity *= Math.exp(-damping * dt);
  ch.value += ch.velocity * dt;
  return ch.value;
}

export function stepPhysics(
  phys: PhysicsState,
  target: FaceRigState,
  bounceScale: number,
  dtRaw: number
): {
  smoothedYaw: number;
  smoothedPitch: number;
  smoothedRoll: number;
  hairSwayX: number;
  hairBounceY: number;
  earTwitch: number;
  breath: number;
  autoBlink: number;
  time: number;
} {
  const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
  phys.time += dt;
  phys.breathPhase += dt * 1.65;

  const prevYaw = phys.headYaw.value;
  const prevPitch = phys.headPitch.value;

  const smoothedYaw = stepSpring(phys.headYaw, target.headYaw, 48, 9.5, dt);
  const smoothedPitch = stepSpring(phys.headPitch, target.headPitch, 48, 9.5, dt);
  const smoothedRoll = stepSpring(phys.headRoll, target.headRoll, 42, 9.0, dt);

  const yawVel = (smoothedYaw - prevYaw) / dt;
  const pitchVel = (smoothedPitch - prevPitch) / dt;

  const hairTargetX = (-smoothedYaw * 0.45 - yawVel * 0.06 - smoothedRoll * 0.35) * bounceScale;
  const hairTargetY = (-pitchVel * 0.045 + Math.sin(phys.breathPhase) * 0.12) * bounceScale;

  const hairSwayX = stepSpring(phys.hairSwayX, hairTargetX, 24, 4.2, dt);
  const hairBounceY = stepSpring(phys.hairBounceY, hairTargetY, 28, 4.5, dt);

  const earTarget = (Math.abs(yawVel) * 0.08 + target.surprised * 0.65) * bounceScale;
  const earTwitch = stepSpring(phys.earTwitch, earTarget, 36, 5.5, dt);

  // Natural auto-blink cycle every 2.8 - 5.2 seconds
  phys.blinkTimer -= dt;
  if (phys.blinkTimer <= 0 && phys.blinkDuration <= 0) {
    phys.blinkDuration = 0.16;
    phys.blinkTimer = 2.8 + ((Math.sin(phys.time * 12.9898) * 43758.5453) % 1 + 1) * 1.2;
  }
  if (phys.blinkDuration > 0) {
    phys.blinkDuration -= dt;
    const progress = 1 - Math.max(0, phys.blinkDuration) / 0.16;
    phys.autoBlink = Math.sin(progress * Math.PI);
  } else {
    phys.autoBlink = 0;
  }

  return {
    smoothedYaw,
    smoothedPitch,
    smoothedRoll,
    hairSwayX,
    hairBounceY,
    earTwitch,
    breath: Math.sin(phys.breathPhase),
    autoBlink: phys.autoBlink,
    time: phys.time,
  };
}
