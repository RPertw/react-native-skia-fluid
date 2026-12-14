import {
  LAYERED_FLUID_SHADER,
  PIXEL_FLUID_SHADER,
  SAND_MIST_SHADER,
  VELVET_MARBLE_SHADER,
} from '../shaders/fluidShaders';

const SHARED_FLUID_UNIFORMS = [
  'uniform float2 resolution;',
  'uniform float tiltX;',
  'uniform float tiltY;',
  'uniform float waveHeights[17];',
  'uniform float primaryBoundary;',
  'uniform float accentBoundary;',
  'uniform float hasAccentLayer;',
  'uniform float3 baseColor;',
  'uniform float3 deepColor;',
  'uniform float3 midColor;',
  'uniform float3 highlightColor;',
  'uniform float3 foamColor;',
];

describe('SkSL fluid shaders', () => {
  it('declares all shared uniforms across layered, marble, and pixel shaders', () => {
    for (const shader of [LAYERED_FLUID_SHADER, VELVET_MARBLE_SHADER, PIXEL_FLUID_SHADER]) {
      for (const declaration of SHARED_FLUID_UNIFORMS) {
        expect(shader).toContain(declaration);
      }
    }
  });

  it('includes 4x4 Bayer dithering and pixel quantization in PIXEL_FLUID_SHADER', () => {
    expect(PIXEL_FLUID_SHADER).toContain('float bayer4x4(float2 cell)');
    expect(PIXEL_FLUID_SHADER).toContain('foamSpark');
    expect(PIXEL_FLUID_SHADER).toContain('half4 main(float2 rawPixel)');
  });

  it('declares 5-color sand mist uniforms in SAND_MIST_SHADER', () => {
    expect(SAND_MIST_SHADER).toContain('uniform float4 uColor0;');
    expect(SAND_MIST_SHADER).toContain('uniform float4 uColor4;');
    expect(SAND_MIST_SHADER).toContain('half4 main(float2 xy)');
  });
});
