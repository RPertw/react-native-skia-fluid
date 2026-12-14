import {
  FLUID_MIX_HOLD_SECONDS,
  FLUID_MIX_RETURN_SECONDS,
  FLUID_WAVE_POINTS,
  advanceFluidMix,
  advanceFluidWaves,
  createFluidMixState,
  createFluidMotionState,
  createFluidWaveState,
  fluidTiltSmoothing,
  fluidWaveAmplitude,
  sampleFluidMotion,
  shakeFluidMix,
  updateSloshPhysics,
} from '../physics';

describe('fluid physics', () => {
  it('computes bounded wave amplitude and frame-rate-independent tilt smoothing', () => {
    expect(fluidWaveAmplitude(1.8)).toBeCloseTo(0.8, 5);
    expect(fluidWaveAmplitude(2.7)).toBeCloseTo(1.0, 5);
    expect(fluidWaveAmplitude(4.0)).toBeCloseTo(1.4, 5);

    const smooth60 = fluidTiltSmoothing(16.67);
    const smooth120 = fluidTiltSmoothing(8.33);
    expect(smooth60).toBeGreaterThan(smooth120);
    expect(smooth60).toBeGreaterThan(0);
    expect(smooth60).toBeLessThan(1);
  });

  it('detects intentional back-and-forth shake gestures via consecutive reversals', () => {
    const state = createFluidMotionState();
    const s1 = sampleFluidMotion(state, {
      accelerationIncludingGravity: { x: 8, y: 0, z: 9.8, timestamp: 1.0 },
      acceleration: { x: 8, y: 0, z: 0 },
    });
    expect(s1?.shakeStrength).toBe(0);

    const s2 = sampleFluidMotion(state, {
      accelerationIncludingGravity: { x: -8, y: 0, z: 9.8, timestamp: 1.1 },
      acceleration: { x: -8, y: 0, z: 0 },
    });
    expect(s2?.shakeStrength).toBe(0);

    const s3 = sampleFluidMotion(state, {
      accelerationIncludingGravity: { x: 8, y: 0, z: 9.8, timestamp: 1.2 },
      acceleration: { x: 8, y: 0, z: 0 },
    });
    expect(s3?.shakeStrength).toBeGreaterThan(0.45);
  });

  it('updates slosh angle within physical bounds and dampens over time', () => {
    let angle = 0;
    let velocity = 0;
    const kicked = updateSloshPhysics(angle, velocity, 0.4, 0.016, 0.5, 2.7);
    expect(kicked.velocity).toBeGreaterThan(0);

    angle = kicked.angle;
    velocity = kicked.velocity;
    for (let i = 0; i < 200; i += 1) {
      const next = updateSloshPhysics(angle, velocity, 0.4, 0.016, 0, 2.7);
      angle = next.angle;
      velocity = next.velocity;
      expect(Math.abs(angle)).toBeLessThanOrEqual(0.85);
    }
    expect(angle).toBeCloseTo(0.4, 2);
  });

  it('advances shake-to-mix state through bloom, hold, and gradual recovery', () => {
    let state = createFluidMixState();
    state = shakeFluidMix(state, 1.0, false);
    expect(state.pending).toBe(true);
    expect(state.target).toBe(1);

    // After quiet threshold, mixing settles into attack/hold phase
    state = advanceFluidMix(state, 0.5, false, false);
    expect(state.pending).toBe(false);
    expect(state.amount).toBeGreaterThan(0);

    // Complete attack + hold
    state = advanceFluidMix(state, 1.0 + FLUID_MIX_HOLD_SECONDS, false, false);
    expect(state.amount).toBeGreaterThan(0.8);

    // Complete recovery back to unmixed layers
    state = advanceFluidMix(state, FLUID_MIX_RETURN_SECONDS + 1, false, false);
    expect(state.amount).toBeCloseTo(0, 5);
  });

  it('propagates 1D reflecting shallow-water waves while conserving zero mean height', () => {
    const initial = createFluidWaveState();
    expect(initial.heights).toHaveLength(FLUID_WAVE_POINTS);

    const next = advanceFluidWaves(initial, 0.8, 0.016, 2.7);
    const mean = next.heights.reduce((sum, h) => sum + h, 0) / FLUID_WAVE_POINTS;
    expect(Math.abs(mean)).toBeLessThan(1e-6);
    expect(Math.max(...next.heights.map(Math.abs))).toBeGreaterThan(0);
  });
});
