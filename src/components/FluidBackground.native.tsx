import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  Easing,
  cancelAnimation,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type DerivedValue,
  type FrameInfo,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotion } from '../hooks/useReduceMotion';
import {
  advanceFluidMix,
  advanceFluidWaves,
  createFluidMixState,
  createFluidMotionState,
  createFluidWaveState,
  fluidInertiaSpring,
  fluidTiltSmoothing,
  fluidWaveAmplitude,
  marbleTiltSmoothing,
  sampleFluidMotion,
  shakeFluidMix,
  updateSloshPhysics,
} from '../physics';
import {
  getFluidMixedColor,
  getMistColors,
  resolveFluidLayers,
  resolveFluidPalette,
} from '../presets';
import {
  LAYERED_FLUID_SHADER,
  PIXEL_FLUID_SHADER,
  VELVET_MARBLE_SHADER,
} from '../shaders/fluidShaders';
import type { FluidBackgroundProps } from '../types';
import { hexToRgb } from '../utils/color';
import { FluidBackgroundFallback } from './FluidBackgroundFallback';
import { SandMistBackground } from './SandMistBackground';

const skiaModule: typeof import('@shopify/react-native-skia') | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@shopify/react-native-skia');
  } catch {
    return null;
  }
})();

const deviceMotion: typeof import('expo-sensors').DeviceMotion | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-sensors').DeviceMotion;
  } catch {
    return null;
  }
})();

function compileShader(source: string) {
  if (!skiaModule?.Skia?.RuntimeEffect?.Make) return null;
  try {
    return skiaModule.Skia.RuntimeEffect.Make(source);
  } catch {
    return null;
  }
}

const layeredShader = compileShader(LAYERED_FLUID_SHADER);
const marbleShader = compileShader(VELVET_MARBLE_SHADER);
const pixelShader = compileShader(PIXEL_FLUID_SHADER);

// Stepped ~15 fps pacing for retro 16-bit pixel fluid motion.
const PIXEL_FRAME_INTERVAL_MS = 66;
const ANIMATION_PHASE_PERIOD = 2000 * Math.PI;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function rgbArray(hex: string): number[] {
  const [r, g, b] = hexToRgb(hex);
  return [r, g, b];
}

type SkiaLiquidCanvasProps = Readonly<{
  shader: NonNullable<typeof layeredShader>;
  uniforms: DerivedValue<Record<string, number | number[]>>;
}>;

// Isolate Skia Canvas from React re-renders so the UI-thread mapper stays uninterrupted mid-shake.
const SkiaLiquidCanvas = memo(function SkiaLiquidCanvas({
  shader,
  uniforms,
}: SkiaLiquidCanvasProps) {
  if (!skiaModule) return null;
  const { Canvas, Fill, Shader } = skiaModule;
  return (
    <Canvas opaque={false} style={StyleSheet.absoluteFill}>
      <Fill>
        <Shader source={shader} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
});

export function FluidBackground(props: FluidBackgroundProps) {
  const {
    active = true,
    preset = 'matcha',
    palette,
    variant = 'layered',
    intensity = 1,
    speed = 2.2,
    initialPour = true,
    flipLayers = false,
    enableSensors = true,
    mistAmplitude = 0.1,
    mistBrightness = 0,
    onMixChange,
    style,
    testID,
  } = props;

  const resolvedPalette = useMemo(
    () => resolveFluidPalette(preset, palette),
    [palette, preset],
  );

  if (variant === 'mist') {
    const mistColors = getMistColors(resolvedPalette);
    return (
      <View
        pointerEvents="none"
        style={[styles.container, { backgroundColor: resolvedPalette.base }, style]}
        testID={testID ?? 'fluid-mist-container'}
      >
        <SandMistBackground
          amplitude={mistAmplitude}
          animated={active && speed > 0}
          brightness={mistBrightness}
          colors={mistColors}
          speed={speed}
          style={StyleSheet.absoluteFill}
        />
      </View>
    );
  }

  const shader =
    variant === 'pixel'
      ? pixelShader
      : variant === 'marble'
        ? marbleShader
        : layeredShader;

  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const layers = useMemo(
    () => resolveFluidLayers(resolvedPalette, intensity),
    [intensity, resolvedPalette],
  );

  const isMarble = useSharedValue(variant === 'marble' || variant === 'pixel');
  const isPixel = useSharedValue(variant === 'pixel');
  const pixelFrameAccum = useSharedValue(0);

  useEffect(() => {
    isMarble.value = variant === 'marble' || variant === 'pixel';
    isPixel.value = variant === 'pixel';
    pixelFrameAccum.value = 0;
  }, [isMarble, isPixel, pixelFrameAccum, variant]);

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const targetTiltX = useSharedValue(0);
  const targetTiltY = useSharedValue(0);
  const sloshAngle = useSharedValue(0);
  const sloshVelocity = useSharedValue(0);
  const sloshImpulse = useSharedValue(0);
  const flowX = useSharedValue(0);
  const flowY = useSharedValue(0);
  const agitation = useSharedValue(0);
  const stirTime = useSharedValue(0);
  const mixAmount = useSharedValue(0);
  const mixState = useSharedValue(createFluidMixState());
  const pendingShakeStrength = useSharedValue(0);
  const mixMotionAge = useSharedValue(1);
  const waveState = useSharedValue(createFluidWaveState());
  const reportedMix = useSharedValue(0);
  const time = useSharedValue(0);
  const fillProgress = useSharedValue(initialPour && !reduceMotion ? 0 : 1);
  const frameActive = useSharedValue(false);
  const motionSpeed = useSharedValue(speed);
  const hasPoured = useRef(false);
  const speedRef = useRef(speed);
  const motionStopped = speed <= 0;
  const motionEnabled = active && !reduceMotion && !motionStopped;

  useEffect(() => {
    speedRef.current = speed;
    motionSpeed.value = speed;
  }, [motionSpeed, speed]);

  useEffect(() => {
    if (!active || reduceMotion || !initialPour) {
      cancelAnimation(fillProgress);
      fillProgress.value = 1;
      return;
    }
    if (hasPoured.current) return;
    hasPoured.current = true;
    fillProgress.value = 0;
    fillProgress.value = withTiming(1, {
      duration: 1800,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
    });
    return () => cancelAnimation(fillProgress);
  }, [active, fillProgress, initialPour, reduceMotion]);

  const colors = useMemo(
    () => ({
      base: rgbArray(layers.base),
      deep: rgbArray(layers.primaryDeep),
      mid: rgbArray(layers.primaryMid),
      highlight: rgbArray(layers.primaryHighlight),
      foam: rgbArray(layers.foam),
      accent: rgbArray(layers.accentColor),
      accentDeep: rgbArray(layers.accentDeepColor),
      mixed: [...getFluidMixedColor(resolvedPalette, intensity)],
    }),
    [intensity, layers, resolvedPalette],
  );

  const onMixChangeRef = useRef(onMixChange);
  onMixChangeRef.current = onMixChange;
  const notifyMixChange = useCallback((amount: number) => {
    onMixChangeRef.current?.(amount);
  }, []);

  const frameCallback = useFrameCallback(
    useCallback(
      ({ timeSincePreviousFrame }: FrameInfo) => {
        'worklet';
        if (!frameActive.value) return;
        let elapsed = Math.max(0, timeSincePreviousFrame ?? 1000 / 60);
        if (isPixel.value) {
          pixelFrameAccum.value += elapsed;
          if (pixelFrameAccum.value < PIXEL_FRAME_INTERVAL_MS) return;
          elapsed = pixelFrameAccum.value;
          pixelFrameAccum.value = 0;
        }

        const delta = Math.min(elapsed, isPixel.value ? 100 : 50);
        const follow = isMarble.value ? marbleTiltSmoothing(delta) : fluidTiltSmoothing(delta);
        const previousTiltX = tiltX.value;
        tiltX.value += (targetTiltX.value - tiltX.value) * follow;
        tiltY.value += (targetTiltY.value - tiltY.value) * follow;

        const impulse = sloshImpulse.value;
        if (impulse !== 0) sloshImpulse.value = 0;
        const waveTiltDelta = isMarble.value
          ? (tiltX.value - previousTiltX) * 1.65
          : (tiltX.value - previousTiltX) * 1.8;
        const effectiveWaveSpeed = isMarble.value
          ? Math.min(4.2, motionSpeed.value + (mixAmount.value * 0.9 + agitation.value * 0.6))
          : motionSpeed.value;

        const slosh = updateSloshPhysics(
          sloshAngle.value,
          sloshVelocity.value,
          tiltX.value,
          delta / 1000,
          impulse,
          effectiveWaveSpeed,
        );
        sloshAngle.value = slosh.angle;
        sloshVelocity.value = slosh.velocity;
        waveState.value = advanceFluidWaves(
          waveState.value,
          impulse + waveTiltDelta,
          delta / 1000,
          effectiveWaveSpeed,
        );

        const shakeStrength = pendingShakeStrength.value;
        if (shakeStrength > 0) {
          pendingShakeStrength.value = 0;
          mixState.value = shakeFluidMix(mixState.value, shakeStrength, isMarble.value);
        }

        const mixElapsed = Math.min(elapsed, 100) / 1000;
        mixMotionAge.value = Math.min(1, mixMotionAge.value + mixElapsed);
        mixState.value = advanceFluidMix(
          mixState.value,
          mixElapsed,
          mixMotionAge.value < 0.05,
          isMarble.value,
        );
        mixAmount.value = mixState.value.amount;

        const mixStep = Math.round(mixAmount.value * 4);
        if (mixStep !== reportedMix.value) {
          reportedMix.value = mixStep;
          scheduleOnRN(notifyMixChange, mixStep / 4);
        }

        if (agitation.value > 0 || mixAmount.value > 0) {
          const nextStir = stirTime.value + delta / 1000;
          stirTime.value =
            nextStir >= ANIMATION_PHASE_PERIOD ? nextStir - ANIMATION_PHASE_PERIOD : nextStir;
        }
        const nextTime = time.value + (delta / 1000) * motionSpeed.value * 0.2;
        time.value =
          nextTime >= ANIMATION_PHASE_PERIOD ? nextTime - ANIMATION_PHASE_PERIOD : nextTime;
      },
      [
        agitation,
        frameActive,
        isMarble,
        isPixel,
        mixAmount,
        mixMotionAge,
        mixState,
        motionSpeed,
        notifyMixChange,
        pendingShakeStrength,
        pixelFrameAccum,
        reportedMix,
        sloshAngle,
        sloshImpulse,
        sloshVelocity,
        stirTime,
        targetTiltX,
        targetTiltY,
        tiltX,
        tiltY,
        time,
        waveState,
      ],
    ),
    false,
  );

  useEffect(() => {
    let foreground = AppState.currentState === 'active';
    const syncAnimation = () => {
      const running = Boolean(shader) && motionEnabled && foreground;
      frameActive.value = running;
      frameCallback.setActive(running);
    };
    if (reduceMotion || motionStopped) {
      time.value = 0;
    }
    syncAnimation();
    const subscription = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      syncAnimation();
    });
    return () => {
      subscription.remove();
      frameActive.value = false;
      frameCallback.setActive(false);
    };
  }, [frameActive, frameCallback, motionEnabled, motionStopped, reduceMotion, shader, time]);

  useEffect(() => {
    if (!shader || !motionEnabled || !enableSensors) {
      for (const value of [
        targetTiltX,
        targetTiltY,
        tiltX,
        tiltY,
        sloshAngle,
        sloshVelocity,
        sloshImpulse,
        flowX,
        flowY,
        agitation,
        stirTime,
        mixAmount,
      ]) {
        cancelAnimation(value);
        value.value = 0;
      }
      mixMotionAge.value = 1;
      pendingShakeStrength.value = 0;
      mixState.value = createFluidMixState();
      waveState.value = createFluidWaveState();
      reportedMix.value = 0;
      onMixChangeRef.current?.(0);
      return;
    }

    if (!deviceMotion) {
      tiltX.value = 0;
      tiltY.value = 0;
      sloshAngle.value = 0;
      sloshVelocity.value = 0;
      sloshImpulse.value = 0;
      return;
    }

    let foreground = AppState.currentState === 'active';
    let subscription: ReturnType<typeof deviceMotion.addListener> | undefined;
    let disposed = false;
    let starting = false;
    let wasRotating = false;
    let motionState = createFluidMotionState();

    const stop = () => {
      subscription?.remove();
      subscription = undefined;
      for (const value of [
        targetTiltX,
        targetTiltY,
        tiltX,
        tiltY,
        sloshAngle,
        sloshVelocity,
        sloshImpulse,
        flowX,
        flowY,
        agitation,
        stirTime,
        mixAmount,
      ]) {
        cancelAnimation(value);
        value.value = 0;
      }
      wasRotating = false;
      motionState = createFluidMotionState();
      mixMotionAge.value = 1;
      pendingShakeStrength.value = 0;
      mixState.value = createFluidMixState();
      waveState.value = createFluidWaveState();
      reportedMix.value = 0;
      onMixChangeRef.current?.(0);
    };

    const start = async () => {
      if (!foreground || subscription || starting) return;
      starting = true;
      try {
        if (!(await deviceMotion.isAvailableAsync()) || disposed || !foreground) return;
        let permission = await deviceMotion.getPermissionsAsync();
        if (disposed || !foreground) return;
        if (
          !permission.granted &&
          permission.canAskAgain &&
          permission.status === 'undetermined'
        ) {
          permission = await deviceMotion.requestPermissionsAsync();
        }
        if (!permission.granted || disposed || !foreground) return;

        deviceMotion.setUpdateInterval(16);
        subscription = deviceMotion.addListener((sample) => {
          if (disposed || !foreground) return;
          const motion = sampleFluidMotion(motionState, sample);
          if (!motion) return;

          const currentSpeed = speedRef.current;
          const gain = fluidWaveAmplitude(currentSpeed);
          const { rotationRate } = sample;
          const angularX = rotationRate?.gamma ?? 0;
          const angularY = rotationRate?.beta ?? 0;
          const rotating = Math.abs(angularX) > 3 || Math.abs(angularY) > 3;

          targetTiltX.value = motion.tiltX;
          targetTiltY.value = motion.tiltY;

          if (motion.lateralAccelerationX) {
            const accel = motion.lateralAccelerationX;
            const marble = variant === 'marble' || variant === 'pixel';
            const scale = marble ? 0.56 : 0.45;
            sloshImpulse.value += clamp((-accel / 9.80665) * scale, -0.58, 0.58);
          }

          if (motion.mixMotionActive) mixMotionAge.value = 0;

          if (motion.shakeStrength > 0) {
            pendingShakeStrength.value = motion.shakeStrength;
            const marbleMode = variant === 'marble' || variant === 'pixel';
            if (marbleMode) {
              const sign = sloshVelocity.value >= 0 ? 1 : -1;
              sloshImpulse.value = clamp(
                sloshImpulse.value + sign * Math.min(0.42, motion.shakeStrength * 0.24),
                -0.65,
                0.65,
              );
            }
            const peakAgitation = marbleMode
              ? Math.min(1, 0.45 + motion.shakeStrength * gain * 0.42)
              : Math.min(1, 0.85 + motion.shakeStrength * gain * 0.3);
            agitation.value = withSequence(
              withTiming(peakAgitation, {
                duration: marbleMode ? 300 : 260,
                easing: Easing.inOut(Easing.quad),
              }),
              withTiming(0, { duration: 2600, easing: Easing.out(Easing.quad) }),
            );
          }

          if (rotating) {
            wasRotating = true;
            const inertia = fluidInertiaSpring(currentSpeed);
            flowX.value = withSpring(clamp((angularX / 110) * currentSpeed, -0.9, 0.9), inertia);
            flowY.value = withSpring(clamp((angularY / 110) * currentSpeed, -0.9, 0.9), inertia);
          } else if (wasRotating) {
            wasRotating = false;
            const inertia = fluidInertiaSpring(currentSpeed);
            flowX.value = withSpring(0, inertia);
            flowY.value = withSpring(0, inertia);
          }
        });
      } catch {
        // Keep shader animation running if the device has no motion sensor.
      } finally {
        starting = false;
      }
    };

    void start();
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      if (foreground) void start();
      else stop();
    });

    return () => {
      disposed = true;
      appStateSubscription.remove();
      stop();
    };
  }, [
    agitation,
    enableSensors,
    flowX,
    flowY,
    mixAmount,
    mixMotionAge,
    mixState,
    motionEnabled,
    pendingShakeStrength,
    reportedMix,
    resolvedPalette,
    shader,
    sloshAngle,
    sloshImpulse,
    sloshVelocity,
    stirTime,
    targetTiltX,
    targetTiltY,
    tiltX,
    tiltY,
    variant,
    waveState,
  ]);

  const uniforms = useDerivedValue<Record<string, number | number[]>>(() => ({
    resolution: [width, height],
    tiltX: tiltX.value,
    tiltY: tiltY.value,
    flowX: flowX.value,
    flowY: flowY.value,
    time: time.value,
    fillProgress: fillProgress.value,
    intensity,
    swirlTension: 1,
    foamBlend: 0,
    waveAmplitude: fluidWaveAmplitude(speed),
    agitation: agitation.value,
    stirTime: stirTime.value,
    mixAmount: mixAmount.value,
    waveHeights: waveState.value.heights,
    mixedColor: colors.mixed,
    sloshTilt: sloshAngle.value,
    flipLayers: flipLayers ? 1 : 0,
    primaryBoundary: layers.primaryBoundary,
    primaryBaseBoundary: layers.primaryBaseBoundary,
    accentBoundary: layers.accentBoundary,
    hasAccentLayer: layers.hasAccentLayer ? 1 : 0,
    accentColor: colors.accent,
    accentDeepColor: colors.accentDeep,
    baseColor: colors.base,
    deepColor: colors.deep,
    midColor: colors.mid,
    highlightColor: colors.highlight,
    foamColor: colors.foam,
  }));

  if (!shader || !skiaModule) {
    return <FluidBackgroundFallback {...props} />;
  }

  return (
    <View
      pointerEvents="none"
      style={[styles.container, style]}
      testID={
        testID ??
        (variant === 'pixel'
          ? 'fluid-pixel-skia-background'
          : variant === 'marble'
            ? 'fluid-marble-skia-background'
            : 'fluid-layered-skia-background')
      }
    >
      <SkiaLiquidCanvas shader={shader} uniforms={uniforms} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
});
