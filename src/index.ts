export { FluidBackground } from './components/FluidBackground';
export { FluidBackgroundFallback } from './components/FluidBackgroundFallback';
export { SandMistBackground } from './components/SandMistBackground';
export { useReduceMotion } from './hooks/useReduceMotion';
export {
  FLUID_MIX_HOLD_SECONDS,
  FLUID_MIX_RETURN_SECONDS,
  FLUID_WAVE_POINTS,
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
  type DeviceMotionSample,
  type FluidMixState,
  type FluidMotionReading,
  type FluidMotionState,
  type FluidWaveState,
  type MotionVector,
} from './physics';
export {
  FLUID_PRESETS,
  getFluidColorAt,
  getFluidDisplayColor,
  getFluidLayerStops,
  getFluidLocalMix,
  getFluidMixedColor,
  getMistColors,
  resolveFluidLayers,
  resolveFluidPalette,
} from './presets';
export {
  LAYERED_FLUID_SHADER,
  PIXEL_FLUID_SHADER,
  SAND_MIST_SHADER,
  VELVET_MARBLE_SHADER,
} from './shaders/fluidShaders';
export type {
  FluidBackgroundProps,
  FluidPalette,
  FluidPresetName,
  FluidRgb,
  FluidRgba,
  FluidVariant,
  ResolvedFluidLayers,
  SandMistBackgroundProps,
} from './types';
export { hexToRgb, hexToRgba } from './utils/color';
