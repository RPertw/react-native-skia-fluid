import {
  FLUID_PRESETS,
  getFluidColorAt,
  getFluidDisplayColor,
  getFluidLayerStops,
  getFluidMixedColor,
  getMistColors,
  resolveFluidLayers,
} from '../presets';
import { hexToRgb, hexToRgba } from '../utils/color';

describe('color utils & fluid presets', () => {
  it('parses 3, 4, 6, and 8-digit hex colors safely', () => {
    expect(hexToRgba('#fff')).toEqual([1, 1, 1, 1]);
    expect(hexToRgba('#0000')).toEqual([0, 0, 0, 0]);
    expect(hexToRgb('#FF0000')).toEqual([1, 0, 0]);
    expect(hexToRgba('invalid')).toEqual([0, 0, 0, 1]);
  });

  it('resolves 2-layer and 3-layer palettes accurately', () => {
    const twoLayer = resolveFluidLayers(FLUID_PRESETS.matcha, 1.0);
    expect(twoLayer.hasAccentLayer).toBe(false);
    expect(twoLayer.primaryBoundary).toBeCloseTo(0.66, 5);

    const threeLayer = resolveFluidLayers(FLUID_PRESETS.strawberryMatcha, 1.0);
    expect(threeLayer.hasAccentLayer).toBe(true);
    expect(threeLayer.accentBoundary).toBe(0.82);
  });

  it('generates valid SVG stops, mist colors, and mixed RGB colors', () => {
    const stops = getFluidLayerStops(FLUID_PRESETS.ocean, 1.0, false);
    const flipped = getFluidLayerStops(FLUID_PRESETS.ocean, 1.0, true);
    expect(stops.length).toBeGreaterThanOrEqual(4);
    expect(flipped.length).toBe(stops.length);

    expect(getMistColors(FLUID_PRESETS.sunset)).toHaveLength(5);

    const rested = getFluidColorAt(FLUID_PRESETS.matcha, 1.0, 0.2);
    const mixed = getFluidMixedColor(FLUID_PRESETS.matcha, 1.0);
    expect(rested).toHaveLength(3);
    expect(mixed).toHaveLength(3);
    expect(getFluidDisplayColor(FLUID_PRESETS.matcha, 1.0, 0.2, 1, false, 'layered')).toEqual(
      mixed,
    );
    expect(getFluidDisplayColor(FLUID_PRESETS.matcha, 1.0, 0.2, 1, false, 'pixel')).toEqual(
      rested,
    );
  });
});
