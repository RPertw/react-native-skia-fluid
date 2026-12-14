export type MotionVector = Readonly<{ x: number; y: number; z: number }>;

export type DeviceMotionSample = Readonly<{
  acceleration?: MotionVector | null;
  accelerationIncludingGravity?: (MotionVector & { timestamp?: number }) | null;
  rotationRate?: Readonly<{ alpha: number; beta: number; gamma: number }> | null;
  orientation?: number;
}>;

export type FluidMotionState = {
  gravity: MotionVector | null;
  peak: MotionVector | null;
  peakTime: number;
  lastShakeTime: number;
  reversals: number;
};

export type FluidMotionReading = Readonly<{
  tiltX: number;
  tiltY: number;
  shakeStrength: number;
  mixMotionActive: boolean;
  lateralAccelerationX: number;
}>;

const GRAVITY = 9.80665;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const magnitude = (value: MotionVector) => Math.hypot(value.x, value.y, value.z);
const isValidVector = (value: MotionVector | null | undefined): value is MotionVector =>
  Boolean(value && [value.x, value.y, value.z].every(Number.isFinite));

export function fluidWaveAmplitude(speed: number): number {
  'worklet';
  return speed <= 2.7
    ? Math.max(0.8, 0.8 + ((speed - 1.8) / 0.9) * 0.2)
    : Math.min(1.4, 1 + ((speed - 2.7) / 1.3) * 0.4);
}

export function fluidTiltSmoothing(deltaMilliseconds: number): number {
  'worklet';
  // Short time constant tracks hand tilt consistently at 60 Hz and 120 Hz.
  return 1 - Math.exp(-Math.max(0, deltaMilliseconds) / 30);
}

export function marbleTiltSmoothing(deltaMilliseconds: number): number {
  'worklet';
  // Responsive yet silky tilt follow for layered wave sloshing.
  return 1 - Math.exp(-Math.max(0, deltaMilliseconds) / 52);
}

export function fluidInertiaSpring(speed: number) {
  const strength = clamp((speed - 1.8) / 2.2, 0, 1);
  return {
    damping: 18 - strength * 4,
    stiffness: 140 - strength * 50,
    mass: 0.7 + strength * 0.5,
  };
}

export function createFluidMotionState(): FluidMotionState {
  return {
    gravity: null,
    peak: null,
    peakTime: 0,
    lastShakeTime: -Infinity,
    reversals: 0,
  };
}

export function sampleFluidMotion(
  state: FluidMotionState,
  sample: DeviceMotionSample,
): FluidMotionReading | null {
  const total = sample.accelerationIncludingGravity;
  if (!isValidVector(total) || typeof total.timestamp !== 'number' || !Number.isFinite(total.timestamp)) {
    return null;
  }

  const acceleration = sample.acceleration;
  const previousGravity = state.gravity ?? total;
  state.gravity = isValidVector(acceleration)
    ? {
        x: total.x - acceleration.x,
        y: total.y - acceleration.y,
        z: total.z - acceleration.z,
      }
    : {
        x: previousGravity.x + (total.x - previousGravity.x) * 0.15,
        y: previousGravity.y + (total.y - previousGravity.y) * 0.15,
        z: previousGravity.z + (total.z - previousGravity.z) * 0.15,
      };

  const linear = isValidVector(acceleration)
    ? acceleration
    : {
        x: total.x - state.gravity.x,
        y: total.y - state.gravity.y,
        z: total.z - state.gravity.z,
      };

  const energy = magnitude(linear) / GRAVITY;
  const now = total.timestamp;
  let shakeStrength = 0;

  // Require consecutive opposite acceleration peaks so intentional shakes trigger mixing.
  const elapsed = now - state.peakTime;
  if (elapsed > 0.55 || elapsed < 0) {
    state.peak = null;
    state.reversals = 0;
  }

  if (energy >= 0.45) {
    const reversed =
      state.peak &&
      linear.x * state.peak.x + linear.y * state.peak.y + linear.z * state.peak.z <
        -0.5 * magnitude(linear) * magnitude(state.peak);

    if (reversed && elapsed >= 0.06) {
      state.reversals += 1;
      state.peak = linear;
      state.peakTime = now;
      if (state.reversals >= 2 && now - state.lastShakeTime >= 0.28) {
        shakeStrength = clamp(energy, 0.45, 1.5);
        state.lastShakeTime = now;
        state.reversals = 0;
      }
    } else if (!state.peak) {
      state.peak = linear;
      state.peakTime = now;
    }
  }

  const rotation = sample.rotationRate;
  const rotationSpeed = rotation ? Math.hypot(rotation.alpha, rotation.beta, rotation.gamma) : 0;
  const direction = sample.orientation === 180 ? -1 : 1;

  return {
    tiltX: clamp((state.gravity.x / GRAVITY) * direction, -0.65, 0.65),
    tiltY: clamp((state.gravity.y / GRAVITY) * direction, -0.65, 0.65),
    shakeStrength,
    mixMotionActive: energy >= 0.16 || rotationSpeed >= 60,
    lateralAccelerationX: linear.x * direction,
  };
}

export function updateSloshPhysics(
  currentAngle: number,
  currentVelocity: number,
  targetTilt: number,
  deltaSeconds: number,
  impulse = 0,
  speed = 2.7,
): Readonly<{ angle: number; velocity: number }> {
  'worklet';
  const dt = Math.max(0, Math.min(0.033, deltaSeconds));
  const strength = Math.max(0, Math.min(1, (speed - 1.8) / 2.2));
  const stiffness = 36 - strength * 12;
  const damping = 7 - strength * 2;
  const force = (targetTilt - currentAngle) * stiffness;
  const nextVelocity = currentVelocity + (force - currentVelocity * damping) * dt + impulse;
  const nextAngle = Math.max(-0.85, Math.min(0.85, currentAngle + nextVelocity * dt));
  return {
    angle: nextAngle,
    velocity: nextVelocity,
  };
}

export type FluidMixState = Readonly<{
  amount: number;
  velocity: number;
  from: number;
  target: number;
  age: number;
  pending: boolean;
  quiet: number;
}>;

export const FLUID_MIX_HOLD_SECONDS = 4;
export const FLUID_MIX_RETURN_SECONDS = 6;
const MIX_QUIET_SECONDS = 0.35;
const MIX_ATTACK_SECONDS = 0.7;

export function createFluidMixState(): FluidMixState {
  'worklet';
  return {
    amount: 0,
    velocity: 0,
    from: 0,
    target: 0,
    age: MIX_ATTACK_SECONDS + FLUID_MIX_HOLD_SECONDS + FLUID_MIX_RETURN_SECONDS,
    pending: false,
    quiet: 0,
  };
}

export function shakeFluidMix(
  state: FluidMixState,
  strength: number,
  gradualMarble = false,
): FluidMixState {
  'worklet';
  const base = state.pending ? state.target : state.amount;
  const clampedStrength = Math.min(1.5, Math.max(0, strength));
  const step = gradualMarble
    ? 0.14 + clampedStrength * 0.22
    : 0.7 + clampedStrength * 0.6;
  return {
    amount: state.amount,
    velocity: state.velocity,
    from: state.pending ? state.from : state.amount,
    target: Math.min(1, base + step),
    age: 0,
    pending: true,
    quiet: 0,
  };
}

export function advanceFluidMix(
  state: FluidMixState,
  deltaSeconds: number,
  moving = false,
  immediateMarble = false,
): FluidMixState {
  'worklet';
  let dt = Math.max(0, deltaSeconds);
  const quietThreshold = immediateMarble ? 0.3 : MIX_QUIET_SECONDS;
  const previewFraction = immediateMarble ? 1 : 0.25;
  const previewTau = immediateMarble ? 0.32 : 0.18;

  if (state.pending) {
    const quiet = moving ? 0 : state.quiet + dt;
    const previewTime = moving ? dt : Math.min(dt, Math.max(0, quietThreshold - state.quiet));
    const preview = state.from + (state.target - state.from) * previewFraction;
    const omega = 1 / previewTau;
    const error = state.amount - preview;
    const decay = Math.exp(-omega * previewTime);
    const rate = state.velocity + omega * error;
    const amount = preview + decay * (error + rate * previewTime);
    const velocity = decay * (state.velocity - rate * omega * previewTime);
    if (quiet < quietThreshold) {
      return { ...state, amount, velocity, quiet };
    }
    dt = quiet - quietThreshold;
    state = { ...state, amount, velocity: 0, from: amount, age: 0, pending: false, quiet: 0 };
  }

  const holdEnd = MIX_ATTACK_SECONDS + FLUID_MIX_HOLD_SECONDS;
  const age = Math.min(holdEnd + FLUID_MIX_RETURN_SECONDS, state.age + dt);
  const attack = Math.min(1, age / MIX_ATTACK_SECONDS);
  const recovery = Math.max(0, Math.min(1, (age - holdEnd) / FLUID_MIX_RETURN_SECONDS));
  const amount =
    age < MIX_ATTACK_SECONDS
      ? state.from + (state.target - state.from) * (1 - Math.pow(1 - attack, 3))
      : state.target * (1 - recovery * recovery * (3 - 2 * recovery));
  return { ...state, amount, velocity: 0, age };
}

/**
 * 1D reflecting shallow-water wave strip carrying local slosh impulses across the viewport.
 */
export const FLUID_WAVE_POINTS = 17;
export type FluidWaveState = Readonly<{ heights: number[]; velocities: number[] }>;

export function createFluidWaveState(): FluidWaveState {
  'worklet';
  return {
    heights: Array(FLUID_WAVE_POINTS).fill(0),
    velocities: Array(FLUID_WAVE_POINTS).fill(0),
  };
}

export function advanceFluidWaves(
  state: FluidWaveState,
  impulse: number,
  deltaSeconds: number,
  speed: number,
): FluidWaveState {
  'worklet';
  const dt = Math.max(0, Math.min(0.05, deltaSeconds));
  if (dt === 0) return state;

  const strength = Math.max(0, Math.min(1, (speed - 1.8) / 2.2));
  const damping = 3.8 - strength * 1.4;
  const heights = state.heights.slice();
  const velocities = state.velocities.slice();
  const kick = Math.max(-1.2, Math.min(1.2, impulse));
  const source = kick < 0 ? 0.84 : 0.16;

  for (let i = 0; i < FLUID_WAVE_POINTS; i += 1) {
    const x = i / (FLUID_WAVE_POINTS - 1);
    velocities[i] += kick * 5 * Math.exp(-Math.pow((x - source) / 0.13, 2));
  }

  const steps = Math.max(1, Math.ceil(dt * 120));
  const step = dt / steps;
  for (let pass = 0; pass < steps; pass += 1) {
    let sum = 0;
    for (let i = 0; i < FLUID_WAVE_POINTS; i += 1) {
      const left = heights[i > 0 ? i - 1 : 0];
      const right = heights[i < FLUID_WAVE_POINTS - 1 ? i + 1 : FLUID_WAVE_POINTS - 1];
      const force = (left + right - 2 * heights[i]) * 220 - heights[i] * 4;
      const nextVel = Math.max(-3, Math.min(3, velocities[i] + (force - velocities[i] * damping) * step));
      velocities[i] = nextVel;
      const nextH = heights[i] + nextVel * step;
      heights[i] = nextH;
      sum += nextH;
    }
    const mean = sum / FLUID_WAVE_POINTS;
    for (let i = 0; i < FLUID_WAVE_POINTS; i += 1) {
      heights[i] = Math.max(-0.45, Math.min(0.45, heights[i] - mean));
    }
  }

  return { heights, velocities };
}
