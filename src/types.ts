import type { StyleProp, ViewStyle } from 'react-native';

export type FluidVariant = 'layered' | 'marble' | 'pixel' | 'mist';

export type FluidRgb = readonly [number, number, number];
export type FluidRgba = readonly [number, number, number, number];

export type FluidPalette = Readonly<{
  /** Base/milk background color (hex, e.g. "#FAF7F0"). */
  base: string;
  /** Deepest pigment color for the primary liquid layer. */
  deep: string;
  /** Mid-tone pigment color for the primary liquid layer. */
  mid: string;
  /** Bright highlight pigment color for the primary liquid layer. */
  highlight: string;
  /** Soft foam / cream highlight color. */
  foam: string;
  /**
   * Optional third bottom accent layer (e.g. fruit puree or sunset horizon).
   * When provided, the liquid renders three distinct stratified layers.
   */
  accent?: Readonly<{
    color: string;
    deepColor: string;
    /** Vertical boundary in normalized [0..1] space (default: 0.82). */
    boundary?: number;
  }>;
}>;

export type FluidPresetName =
  | 'matcha'
  | 'hojicha'
  | 'strawberryMatcha'
  | 'ubeLatte'
  | 'ocean'
  | 'sunset';

export type ResolvedFluidLayers = Readonly<{
  density: number;
  hasAccentLayer: boolean;
  base: string;
  foam: string;
  primaryDeep: string;
  primaryMid: string;
  primaryHighlight: string;
  accentColor: string;
  accentDeepColor: string;
  primaryBoundary: number;
  primaryBaseBoundary: number;
  accentBoundary: number;
}>;

export type FluidBackgroundProps = Readonly<{
  /** Pauses sensors and frame updates when false (default: true). */
  active?: boolean;
  /** Built-in palette preset name (default: "matcha"). Ignored if `palette` is provided. */
  preset?: FluidPresetName;
  /** Custom fluid color palette. Overrides `preset`. */
  palette?: FluidPalette;
  /** Visual fluid series (default: "layered"). */
  variant?: FluidVariant;
  /** Pigment concentration / layer depth in [0.5..1.5] (default: 1.0). */
  intensity?: number;
  /** Animation & wave responsiveness speed; 0 pauses motion (default: 2.2). */
  speed?: number;
  /** Plays an initial pouring animation on mount (default: true). */
  initialPour?: boolean;
  /** Vertically flips the layer stack (default: false). */
  flipLayers?: boolean;
  /** Enables device tilt and shake physics when expo-sensors is available (default: true). */
  enableSensors?: boolean;
  /** Mist-variant wave amplitude (default: 0.1). */
  mistAmplitude?: number;
  /** Mist-variant brightness offset (default: 0). */
  mistBrightness?: number;
  /** Called at coarse 0.25 milestones when shaking mixes the liquid. */
  onMixChange?(amount: number): void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export type SandMistBackgroundProps = Readonly<{
  width?: number;
  height?: number;
  /** Up to 5 hex colors ordered from top to bottom. */
  colors?: readonly string[];
  speed?: number;
  animated?: boolean;
  amplitude?: number;
  brightness?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;
