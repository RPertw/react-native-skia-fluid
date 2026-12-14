import type {
  FluidPalette,
  FluidPresetName,
  FluidRgb,
  FluidVariant,
  ResolvedFluidLayers,
} from './types';
import { hexToRgb } from './utils/color';

export const FLUID_PRESETS: Readonly<Record<FluidPresetName, FluidPalette>> = {
  matcha: {
    base: '#FAF7F0',
    deep: '#224019',
    mid: '#4E7D38',
    highlight: '#7EAD5B',
    foam: '#EFE6D2',
  },
  hojicha: {
    base: '#F7F3EE',
    deep: '#4A3423',
    mid: '#755438',
    highlight: '#A88463',
    foam: '#EBDDCC',
  },
  strawberryMatcha: {
    base: '#FFF0F4',
    deep: '#2E6128',
    mid: '#529940',
    highlight: '#78BA63',
    foam: '#FFF7F9',
    accent: {
      color: '#C22B52',
      deepColor: '#7A1028',
      boundary: 0.82,
    },
  },
  ubeLatte: {
    base: '#FBF7FF',
    deep: '#2E6128',
    mid: '#529940',
    highlight: '#78BA63',
    foam: '#F3EBFF',
    accent: {
      color: '#8E44AD',
      deepColor: '#521E73',
      boundary: 0.82,
    },
  },
  ocean: {
    base: '#EEF8FB',
    deep: '#0B3954',
    mid: '#197278',
    highlight: '#4EA8DE',
    foam: '#DFF2F8',
  },
  sunset: {
    base: '#FFF5EB',
    deep: '#3A1C71',
    mid: '#D76D77',
    highlight: '#FFAF7B',
    foam: '#FFE8D6',
    accent: {
      color: '#F48C06',
      deepColor: '#9D0208',
      boundary: 0.8,
    },
  },
};

export function resolveFluidPalette(
  preset: FluidPresetName = 'matcha',
  palette?: FluidPalette,
): FluidPalette {
  return palette ?? FLUID_PRESETS[preset];
}

export function resolveFluidLayers(
  palette: FluidPalette,
  intensity: number,
): ResolvedFluidLayers {
  const hasAccentLayer = Boolean(palette.accent);
  const density = Math.max(0, Math.min(1, intensity - 0.5));
  return {
    density,
    hasAccentLayer,
    base: palette.base,
    foam: palette.foam,
    primaryDeep: palette.deep,
    primaryMid: palette.mid,
    primaryHighlight: palette.highlight,
    accentColor: palette.accent?.color ?? palette.mid,
    accentDeepColor: palette.accent?.deepColor ?? palette.deep,
    primaryBoundary: hasAccentLayer ? 0.32 + 0.16 * density : 0.52 + 0.28 * density,
    primaryBaseBoundary: hasAccentLayer ? 0.08 + 0.12 * density : 0.16 + 0.2 * density,
    accentBoundary: palette.accent?.boundary ?? 0.82,
  };
}

export function getMistColors(palette: FluidPalette): readonly string[] {
  if (palette.accent) {
    return [
      palette.foam,
      palette.accent.color,
      palette.highlight,
      palette.mid,
      palette.accent.deepColor,
    ];
  }
  return [palette.foam, palette.base, palette.highlight, palette.mid, palette.deep];
}

/**
 * Computes SVG linearGradient stops running from the bottom of the container to its top.
 */
export function getFluidLayerStops(
  palette: FluidPalette,
  intensity: number,
  flipLayers = false,
): readonly Readonly<{ offset: number; color: string }>[] {
  const layers = resolveFluidLayers(palette, intensity);
  const stops = [
    ...(layers.hasAccentLayer
      ? [
          { offset: 0, color: layers.accentDeepColor },
          { offset: 1 - layers.accentBoundary, color: layers.accentColor },
          { offset: 1 - layers.accentBoundary + 0.1, color: layers.base },
        ]
      : [{ offset: 0, color: layers.base }]),
    { offset: 1 - layers.primaryBoundary - 0.16, color: layers.base },
    { offset: 1 - layers.primaryBoundary + 0.12, color: layers.primaryMid },
    { offset: 1, color: layers.primaryDeep },
  ];
  if (!flipLayers) return stops;
  return stops
    .map((stop) => ({ offset: 1 - stop.offset, color: stop.color }))
    .reverse();
}

function mixColor(from: FluidRgb, to: FluidRgb, amount: number): FluidRgb {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ];
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Samples the approximate resting RGB color at vertical normalized position y in [0..1].
 * Useful for adapting foreground text contrast against the fluid background.
 */
export function getFluidColorAt(
  palette: FluidPalette,
  intensity: number,
  y: number,
  flipLayers = false,
): FluidRgb {
  const layers = resolveFluidLayers(palette, intensity);
  const clamped = Math.max(0, Math.min(1, y));
  const layerY = flipLayers ? 1 - clamped : clamped;
  const midFactor = smoothstep(layers.primaryBaseBoundary, layers.primaryBoundary, layerY);
  const topFactor =
    smoothstep(layers.primaryBoundary - 0.12, layers.primaryBoundary + 0.16, layerY) **
    (1.1 + 1.1 * layers.density);
  const accentFactor = layers.hasAccentLayer
    ? smoothstep(layers.accentBoundary - 0.1, layers.accentBoundary + 0.1, layerY)
    : 0;

  let color = mixColor(hexToRgb(layers.primaryDeep), hexToRgb(layers.primaryMid), midFactor);
  color = mixColor(color, hexToRgb(layers.base), topFactor);
  if (layers.hasAccentLayer) {
    const accent = mixColor(
      hexToRgb(layers.accentColor),
      hexToRgb(layers.accentDeepColor),
      smoothstep(layers.accentBoundary, 1, layerY),
    );
    color = mixColor(color, accent, accentFactor);
  }

  return mixColor(
    color,
    hexToRgb(layers.primaryHighlight),
    Math.min(0.18, 0.13 * intensity) * (1 - topFactor) * (1 - accentFactor),
  );
}

/**
 * Computes the area-weighted mixed RGB color when the liquid is fully shaken.
 */
export function getFluidMixedColor(palette: FluidPalette, intensity: number): FluidRgb {
  const sum = [0, 0, 0];
  const bands = 48;
  for (let i = 0; i < bands; i += 1) {
    const color = getFluidColorAt(palette, intensity, (i + 0.5) / bands);
    for (let channel = 0; channel < 3; channel += 1) {
      sum[channel] += color[channel] / bands;
    }
  }
  return [sum[0], sum[1], sum[2]];
}

export function getFluidLocalMix(
  palette: FluidPalette,
  intensity: number,
  y: number,
  amount: number,
  flipLayers = false,
): number {
  const layers = resolveFluidLayers(palette, intensity);
  const layerY = flipLayers ? 1 - Math.max(0, Math.min(1, y)) : y;
  const distance = layers.hasAccentLayer
    ? Math.min(
        Math.abs(layerY - layers.primaryBoundary),
        Math.abs(layerY - layers.accentBoundary),
      )
    : Math.abs(layerY - layers.primaryBoundary);
  const settledEdge = smoothstep(0.06, 0.3, distance);
  const mix = Math.max(0, Math.min(1, amount));
  return Math.max(0, Math.min(1, mix + Math.sin(Math.PI * mix) * (0.25 - 0.45 * settledEdge)));
}

export function getFluidDisplayColor(
  palette: FluidPalette,
  intensity: number,
  y: number,
  amount: number,
  flipLayers = false,
  variant: FluidVariant = 'layered',
): FluidRgb {
  if (amount <= 0 || variant === 'marble' || variant === 'pixel' || variant === 'mist') {
    return getFluidColorAt(palette, intensity, y, flipLayers);
  }
  if (amount >= 1) {
    return getFluidMixedColor(palette, intensity);
  }
  return mixColor(
    getFluidColorAt(palette, intensity, y, flipLayers),
    getFluidMixedColor(palette, intensity),
    getFluidLocalMix(palette, intensity, y, amount, flipLayers),
  );
}
