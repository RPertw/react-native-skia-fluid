const WAVE_SEGMENTS_SKSL = Array.from(
  { length: 15 },
  (_, i) => `if (position < ${i + 1}.0) return waveSegment(position - ${i}.0,
    float4(waveHeights[${Math.max(0, i - 1)}], waveHeights[${i}], waveHeights[${i + 1}], waveHeights[${i + 2}]));`,
).join('\n  ');

/**
 * Series 1: Layered Fluid ("layered")
 * Smooth stratified 2-layer or 3-layer liquid with tilt-driven free surface,
 * 17-point shallow-water wave strip, and full shake-to-mix blending.
 */
export const LAYERED_FLUID_SHADER = `
uniform float2 resolution;
uniform float tiltX;
uniform float tiltY;
uniform float flowX;
uniform float flowY;
uniform float time;
uniform float fillProgress;
uniform float intensity;
uniform float swirlTension;
uniform float foamBlend;
uniform float waveAmplitude;
uniform float agitation;
uniform float stirTime;
uniform float mixAmount;
uniform float sloshTilt;
uniform float flipLayers;
uniform float waveHeights[17];
uniform float3 mixedColor;
uniform float primaryBoundary;
uniform float primaryBaseBoundary;
uniform float accentBoundary;
uniform float hasAccentLayer;
uniform float3 accentColor;
uniform float3 accentDeepColor;
uniform float3 baseColor;
uniform float3 deepColor;
uniform float3 midColor;
uniform float3 highlightColor;
uniform float3 foamColor;

float boundedShift(float displacement, float limit) {
  return displacement * limit / sqrt(displacement * displacement + limit * limit);
}

float waveSegment(float f, float4 points) {
  float a = points.x; float b = points.y; float c = points.z; float d = points.w;
  return 0.5 * ((2.0 * b) + (-a + c) * f +
    (2.0 * a - 5.0 * b + 4.0 * c - d) * f * f +
    (-a + 3.0 * b - 3.0 * c + d) * f * f * f);
}

float waveAt(float x) {
  float position = clamp(x, 0.0, 1.0) * 16.0;
  ${WAVE_SEGMENTS_SKSL}
  return waveSegment(position - 15.0, float4(waveHeights[14], waveHeights[15], waveHeights[16], waveHeights[16]));
}

half4 main(float2 pixel) {
  float2 uv = pixel / resolution;
  float layerY = flipLayers > 0.5 ? 1.0 - uv.y : uv.y;
  float xNorm = (uv.x - 0.5) * 2.0;

  float edgeEnvelope = smoothstep(0.18, 0.36, uv.y) * (1.0 - smoothstep(0.86, 0.96, uv.y));
  float tiltEnvelope = smoothstep(0.12, 0.24, uv.y) * (1.0 - smoothstep(0.90, 0.98, uv.y));
  float activeMix = clamp(mixAmount, 0.0, 1.0);
  float smoothMix = activeMix * activeMix * (3.0 - 2.0 * activeMix);
  float interfaceMix = sin(smoothMix * 3.14159265);

  float sandSlope = xNorm * clamp(tiltX * 0.80 + sloshTilt * 0.20, -0.65, 0.65) * 0.20;
  float centerSag = (1.0 - xNorm * xNorm) * (abs(sloshTilt - tiltX) * 0.012);

  float aspect = clamp(resolution.x / resolution.y, 0.35, 0.85);
  float waveScale = aspect * waveAmplitude;
  float currentX = uv.x + flowX * (0.08 + uv.y * 0.10);
  float currentY = uv.y + flowY * 0.08;
  float swirl1 = sin(currentY * 2.4 + time * 0.30 + stirTime * 2.0) *
                 cos(currentX * 2.6 - time * 0.25 - stirTime * 2.0);
  float swirl2 = cos(currentX * 3.4 + currentY * 2.0 + time * 0.38 + clamp(tiltX, -0.65, 0.65) * 1.2);
  float plumeGain = 1.0 + interfaceMix * 3.0 + agitation * 2.0;
  float fluidPlume = (swirl1 * 0.026 + swirl2 * 0.014) * plumeGain * waveScale * edgeEnvelope;
  float duneFlow1 = sin(currentX * 3.6 + time * 0.45 + flowX * 0.9) * 0.145;
  float duneFlow2 = cos(currentX * 2.2 - time * 0.35 + flowY * 0.7 + 1.2) * 0.040;
  float travelPhase = stirTime * 10.0;
  float stirWave = (sin(currentX * 3.2 - travelPhase) +
                   sin(currentX * 4.6 + travelPhase * 1.2) * 0.18) * agitation * 0.12;
  float localWave = waveAt(uv.x) * 0.32;
  float driftGain = 1.0 - abs(clamp(tiltX, -0.65, 0.65)) / 0.65 * 0.5;
  float sandWave = ((duneFlow1 + duneFlow2) * driftGain + stirWave + localWave) * waveScale * swirlTension;
  float pitchElevation = tiltY * 0.10 * aspect * waveAmplitude;

  float primaryLimit = min(0.14, min(primaryBoundary - 0.24, 0.86 - primaryBoundary));
  float primaryShift = boundedShift(
    sandSlope * tiltEnvelope + edgeEnvelope * (-centerSag - pitchElevation + sandWave + fluidPlume * interfaceMix * 0.3),
    primaryLimit
  );
  float accentShift = boundedShift(
    sandSlope * tiltEnvelope * 0.55 + edgeEnvelope * (-centerSag * 0.4 - pitchElevation * 0.45 + sandWave * 0.45 + fluidPlume * interfaceMix * 0.2),
    0.08
  );
  float shiftSign = flipLayers > 0.5 ? -1.0 : 1.0;
  float yDeep = layerY + accentShift * shiftSign;
  float yMid = layerY + primaryShift * shiftSign;
  float yTop = yMid;

  float normIntensity = clamp((intensity - 0.5) / 1.0, 0.0, 1.0);
  float p = clamp(fillProgress, 0.0, 1.0);
  float wavePhase = time * 3.2;
  float waveHarmonic = sin(uv.x * 6.28 + wavePhase) + 0.35 * cos(uv.x * 8.8 - wavePhase * 1.3);

  float damping = 1.0;
  if (p < 0.12) {
    float t = p / 0.12;
    damping = t * t * (3.0 - 2.0 * t);
  } else if (p > 0.75) {
    float t = (p - 0.75) / 0.25;
    damping = max(0.0, 1.0 - (3.0 * t * t - 2.0 * t * t * t));
  }
  if (p >= 0.999) {
    damping = 0.0;
  }

  float pourSlosh = waveHarmonic * 0.042 * damping;
  float primaryTopLine = primaryBoundary + pourSlosh;
  float primaryBaseLine = primaryBaseBoundary;
  float midFactor = smoothstep(primaryBaseLine, primaryTopLine, yDeep);

  float topFactor = pow(
    max(smoothstep(primaryTopLine - 0.12 - interfaceMix * 0.10, primaryTopLine + 0.16 + interfaceMix * 0.12, yTop + fluidPlume * 0.35), 0.0001),
    mix(1.1, 2.2, normIntensity)
  );
  float densityFlow = 0.5 + 0.5 * sin(uv.x * 3.4 + clamp(tiltX, -0.65, 0.65) * 2.2 + time * 0.32 + flowX);

  float bloomOffset1 = (yMid - (primaryTopLine + fluidPlume)) * 9.0;
  float bloomOffset2 = (yDeep - (primaryTopLine - 0.06 + swirl1 * 0.08)) * 8.0;
  float bloom1 = exp(-bloomOffset1 * bloomOffset1);
  float bloom2 = exp(-bloomOffset2 * bloomOffset2) * 0.55;
  float organicFoamBloom = max(bloom1, bloom2) * (1.0 - topFactor * 0.75);

  float3 color = mix(deepColor, midColor, midFactor);
  color = mix(color, baseColor, topFactor);

  float accentFactor = hasAccentLayer * smoothstep(accentBoundary - 0.10, accentBoundary + 0.10, yDeep);
  float3 accentLayerColor = mix(accentColor, accentDeepColor, smoothstep(accentBoundary, 1.0, yDeep));
  color = mix(color, accentLayerColor, accentFactor);

  float luma = dot(color, float3(0.299, 0.587, 0.114));
  float satFactor = mix(0.96, 1.48, normIntensity);
  color = clamp(mix(float3(luma), color, satFactor), 0.0, 1.0);

  color = mix(color, highlightColor, (0.05 + densityFlow * 0.08) * intensity * (1.0 - topFactor) * (1.0 - accentFactor));
  color = mix(color, foamColor, organicFoamBloom * 0.22 * intensity);
  color = mix(color, foamColor, foamBlend * (0.55 + 0.45 * topFactor));

  float primaryDistance = abs(yMid - primaryTopLine);
  float layerDistance = hasAccentLayer > 0.5 ? min(primaryDistance, abs(yDeep - accentBoundary)) : primaryDistance;
  float settledEdge = smoothstep(0.06, 0.30, layerDistance);
  float localMix = clamp(activeMix + interfaceMix * (0.25 - 0.45 * settledEdge), 0.0, 1.0);
  float marble = sin(currentX * 5.2 + currentY * 3.6 + swirl1 * 2.2 + time * 0.40) *
                 cos(currentX * 3.2 - currentY * 4.8 + swirl2 * 1.8 - time * 0.30);
  localMix = clamp(localMix + marble * interfaceMix * edgeEnvelope * 0.16, 0.0, 1.0);
  color = mix(color, mixedColor, localMix);

  float liquidLight = (swirl1 * 0.008 + swirl2 * 0.004 + waveAt(uv.x) * 0.014) * edgeEnvelope;
  color += liquidLight * activeMix;

  float sideGlass = pow(max(abs(uv.x - 0.5) * 2.0, 0.0001), 3.5) * 0.045;
  color = mix(color, mix(baseColor, mixedColor, activeMix), sideGlass);
  return half4(clamp(color, 0.0, 1.0), 1.0);
}
`;

/**
 * Series 2: Velvet Marble ("marble")
 * Procedural domain-warped curl-cloud fluid with 3-layer viscous parallax,
 * rebounding slosh swells, and subtle matte micro-grain texture.
 */
export const VELVET_MARBLE_SHADER = `
uniform float2 resolution;
uniform float tiltX;
uniform float tiltY;
uniform float flowX;
uniform float flowY;
uniform float time;
uniform float fillProgress;
uniform float intensity;
uniform float swirlTension;
uniform float foamBlend;
uniform float waveAmplitude;
uniform float agitation;
uniform float stirTime;
uniform float mixAmount;
uniform float sloshTilt;
uniform float flipLayers;
uniform float waveHeights[17];
uniform float3 mixedColor;
uniform float primaryBoundary;
uniform float primaryBaseBoundary;
uniform float accentBoundary;
uniform float hasAccentLayer;
uniform float3 accentColor;
uniform float3 accentDeepColor;
uniform float3 baseColor;
uniform float3 deepColor;
uniform float3 midColor;
uniform float3 highlightColor;
uniform float3 foamColor;

float boundedShift(float displacement, float limit) {
  return displacement * limit / sqrt(displacement * displacement + limit * limit);
}

float waveSegment(float f, float4 points) {
  float a = points.x; float b = points.y; float c = points.z; float d = points.w;
  return 0.5 * ((2.0 * b) + (-a + c) * f +
    (2.0 * a - 5.0 * b + 4.0 * c - d) * f * f +
    (-a + 3.0 * b - 3.0 * c + d) * f * f * f);
}

float waveAt(float x) {
  float position = clamp(x, 0.0, 1.0) * 16.0;
  ${WAVE_SEGMENTS_SKSL}
  return waveSegment(position - 15.0, float4(waveHeights[14], waveHeights[15], waveHeights[16], waveHeights[16]));
}

float fluidHash(float2 p) {
  float3 p3 = fract(float3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float fluidNoise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  float a = fluidHash(i);
  float b = fluidHash(i + float2(1.0, 0.0));
  float c = fluidHash(i + float2(0.0, 1.0));
  float d = fluidHash(i + float2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm3(float2 p) {
  float v = 0.54 * fluidNoise(p);
  float2 p1 = float2(p.x * 1.65 - p.y * 1.15, p.x * 1.15 + p.y * 1.65) + float2(2.3, 1.7);
  v += 0.30 * fluidNoise(p1);
  float2 p2 = float2(p1.x * 1.72 - p1.y * 1.08, p1.x * 1.08 + p1.y * 1.72) + float2(4.1, 3.2);
  v += 0.16 * fluidNoise(p2);
  return v;
}

half4 main(float2 pixel) {
  float2 uv = pixel / resolution;
  float layerY = flipLayers > 0.5 ? 1.0 - uv.y : uv.y;
  float xNorm = (uv.x - 0.5) * 2.0;
  float aspect = clamp(resolution.x / resolution.y, 0.35, 0.85);
  float waveScale = aspect * waveAmplitude;

  float rimEnvelope = smoothstep(0.10, 0.20, uv.y) * (1.0 - smoothstep(0.92, 0.98, uv.y));
  float tiltEnvelope = smoothstep(0.08, 0.18, uv.y) * (1.0 - smoothstep(0.90, 0.98, uv.y));
  float activeMix = clamp(mixAmount, 0.0, 1.0);
  float smoothMix = activeMix * activeMix * (3.0 - 2.0 * activeMix);
  float interfaceMix = sin(smoothMix * 3.14159265);
  float localWaveRaw = waveAt(uv.x);
  float localSlip = clamp(abs(sloshTilt - tiltX) * 1.1 + abs(localWaveRaw) * 1.8, 0.0, 1.0);
  float slipPhase = clamp(smoothMix + localSlip * 0.10 * (1.0 - smoothMix), 0.0, 1.0);

  float effectiveTilt = clamp(tiltX * 0.78 + sloshTilt * 0.28, -0.80, 0.80);
  float linearSlope = xNorm * effectiveTilt * 0.44;
  float wallMeniscus = (xNorm * xNorm * xNorm) * effectiveTilt * 0.04;
  float sandSlope = linearSlope + wallMeniscus;
  float pitchElevation = clamp(tiltY, -0.65, 0.65) * 0.10 * waveScale;

  float2 centerUV = uv - float2(0.5, primaryBoundary);
  float tiltAngle = effectiveTilt * 0.48;
  float ca = cos(tiltAngle);
  float sa = sin(tiltAngle);
  float2 gravUV = float2(centerUV.x * ca - centerUV.y * sa, centerUV.x * sa + centerUV.y * ca);

  float slowDrift = time * 0.15;
  float creamRoll = stirTime * 0.42;
  float2 p = float2((gravUV.x + 0.5 + flowX * 0.06) * 2.25, (gravUV.y + 0.5 + flowY * 0.05) * 2.40);

  float2 q = float2(
    fbm3(p + float2(slowDrift + flowX * 0.40, -creamRoll * 0.30)),
    fbm3(p + float2(4.2 - slowDrift * 0.75, 1.7 + creamRoll * 0.38))
  ) - 0.5;

  float2 qCurl = float2(-q.y, q.x);
  float warpStrength = 0.72 + slipPhase * 0.95 + interfaceMix * 0.65 + agitation * 0.40;
  float cloudField = fbm3(p * 1.42 + (q * 0.45 + qCurl * 0.65) * warpStrength + float2(creamRoll * 0.30, -slowDrift * 0.60));
  float cloudDetail = fbm3(p * 2.75 - qCurl * (0.45 + slipPhase * 0.55) + float2(2.1 - slowDrift * 0.4, 5.4 + creamRoll * 0.35));
  float cloudMix = clamp(cloudField * 0.70 + cloudDetail * 0.30, 0.0, 1.0);

  float sloshDelta = sloshTilt - tiltX;
  float waveEnergy = clamp(smoothMix * 0.85 + interfaceMix * 0.35 + agitation * 0.45 + localSlip * 0.30, 0.0, 1.25);
  float gentleSwell = (sin(uv.x * 2.5 + q.x * 1.3 + time * 0.36) * 0.042 +
                       cos(uv.x * 3.9 - q.y * 1.1 - time * 0.26) * 0.020) * waveScale;
  float reboundSwell = (sin(uv.x * 3.14159 - creamRoll * 4.2 + sloshTilt * 2.2) * 0.052 +
                        sin(uv.x * 6.28318 + creamRoll * 5.8 - q.x * 1.5) * 0.022) * waveEnergy * waveScale;
  float localWave = localWaveRaw * (0.22 + 0.14 * smoothMix) * waveScale;
  float sandWave = (gentleSwell + reboundSwell + localWave) * swirlTension * rimEnvelope;

  float primaryLimit = min(0.32, min(primaryBoundary - 0.14, 0.90 - primaryBoundary));
  float baseDisplacement = sandSlope * tiltEnvelope + rimEnvelope * (-pitchElevation + sandWave);
  float topShift = boundedShift(baseDisplacement * 1.12 + (sloshDelta * 0.07 + q.y * 0.024) * rimEnvelope, primaryLimit * 1.08);
  float midShift = boundedShift(baseDisplacement + q.y * 0.016 * rimEnvelope, primaryLimit);
  float accentShift = boundedShift(baseDisplacement * 0.52 + (-sloshDelta * 0.05 + q.x * 0.010) * rimEnvelope, 0.14);

  float shiftSign = flipLayers > 0.5 ? -1.0 : 1.0;
  float yTop = layerY + topShift * shiftSign;
  float yMid = layerY + midShift * shiftSign;
  float yDeep = layerY + accentShift * shiftSign;

  float normIntensity = clamp((intensity - 0.5) / 1.0, 0.0, 1.0);
  float pFill = clamp(fillProgress, 0.0, 1.0);
  float wavePhase = time * 3.2;
  float waveHarmonic = sin(uv.x * 6.28 + wavePhase) + 0.35 * cos(uv.x * 8.8 - wavePhase * 1.3);
  float damping = 1.0;
  if (pFill < 0.12) {
    float t = pFill / 0.12;
    damping = t * t * (3.0 - 2.0 * t);
  } else if (pFill > 0.75) {
    float t = (pFill - 0.75) / 0.25;
    damping = max(0.0, 1.0 - (3.0 * t * t - 2.0 * t * t * t));
  }
  if (pFill >= 0.999) {
    damping = 0.0;
  }

  float pourSlosh = waveHarmonic * 0.042 * damping;
  float primaryTopLine = primaryBoundary + pourSlosh;
  float primaryBaseLine = primaryBaseBoundary;

  float signedDist = yMid - primaryTopLine;
  float interfaceBand = exp(-signedDist * signedDist / 0.026);
  float interfaceSpread = 0.095 + waveEnergy * 0.065 + abs(effectiveTilt) * 0.025;
  float cloudAdvect = (cloudMix - 0.5) * (0.11 + waveEnergy * 0.18) * interfaceBand * rimEnvelope;
  float crestWave1 = sin(uv.x * 4.2 - creamRoll * 4.8 + q.x * 2.4) * 0.036 * waveEnergy * interfaceBand * rimEnvelope;
  float crestWave2 = cos(uv.x * 7.2 + creamRoll * 6.2 - q.y * 2.2) * 0.022 * waveEnergy * interfaceBand * rimEnvelope;

  float depthShade = 1.0 - smoothstep(primaryBaseLine, primaryTopLine + 0.08, yTop);
  float primaryConc = 1.0 - smoothstep(-interfaceSpread, interfaceSpread, signedDist + cloudAdvect + crestWave1);
  float veilConc = (1.0 - smoothstep(-interfaceSpread * 1.35, interfaceSpread * 1.35, signedDist - crestWave2 + (cloudMix - 0.5) * 0.12)) * (0.30 + 0.36 * waveEnergy) * interfaceBand;
  float pigmentConc = clamp(max(max(primaryConc * 0.80, depthShade), veilConc), 0.0, 1.0);

  pigmentConc = pow(max(pigmentConc, 0.0001), mix(1.18, 0.86, normIntensity));

  float3 baseMix = mix(baseColor, foamColor, 0.10);
  float3 pastelMid = mix(baseMix, highlightColor, 0.46);
  float3 color = mix(baseMix, pastelMid, smoothstep(0.0, 0.32, pigmentConc));
  color = mix(color, midColor, smoothstep(0.26, 0.70, pigmentConc));
  color = mix(color, deepColor, smoothstep(0.64, 1.0, pigmentConc));

  float interfaceFoam = exp(-pow((signedDist + cloudAdvect * 0.6) / (0.055 + 0.025 * waveEnergy), 2.0)) * (0.12 + 0.18 * waveEnergy) * rimEnvelope;
  color = mix(color, foamColor, interfaceFoam * (1.0 - pigmentConc * 0.45));

  if (hasAccentLayer > 0.5) {
    float accentDist = yDeep - accentBoundary;
    float accentBand = exp(-accentDist * accentDist / 0.020);
    float accentSpread = 0.085 + waveEnergy * 0.045;
    float accentWave = (sin(uv.x * 3.6 + creamRoll * 3.4 - q.x * 1.8) * 0.026 * waveEnergy +
                       (cloudMix - 0.5) * (0.04 + waveEnergy * 0.09)) * accentBand * rimEnvelope;
    float accentConc = smoothstep(-accentSpread, accentSpread, accentDist + accentWave);
    float accentFoam = exp(-pow((accentDist + accentWave) / 0.065, 2.0)) * (0.16 + 0.22 * waveEnergy) * rimEnvelope;
    float3 accentLayerColor = mix(accentColor, accentDeepColor, smoothstep(accentBoundary, 1.0, yDeep));
    accentLayerColor = mix(accentLayerColor, foamColor, accentFoam * 0.32);
    color = mix(color, accentLayerColor, clamp(accentConc, 0.0, 1.0));
  }

  float luma = dot(color, float3(0.299, 0.587, 0.114));
  float satFactor = mix(0.96, 1.38, normIntensity);
  color = clamp(mix(float3(luma), color, satFactor), 0.0, 1.0);
  color = mix(color, foamColor, foamBlend * (0.55 + 0.45 * (1.0 - pigmentConc)));

  float microGrain = (fluidHash(floor(pixel * 0.65)) - 0.5) * 0.020 * pigmentConc * (1.0 - pigmentConc * 0.35);
  color = clamp(color + microGrain * rimEnvelope, 0.0, 1.0);

  float sideGlass = pow(max(abs(xNorm), 0.0001), 3.6) * 0.022;
  color = mix(color, baseColor, sideGlass);
  return half4(clamp(color, 0.0, 1.0), 1.0);
}
`;

/**
 * Series 3: Retro 16-bit Pixel Fluid ("pixel")
 * Evaluates the velvet-marble fluid on a coarse pixel grid with 4x4 ordered Bayer
 * dithering, quantized tonal bands, and subtle micro-foam sparkles.
 */
export const PIXEL_FLUID_SHADER = VELVET_MARBLE_SHADER
  .replace(
    'half4 main(float2 pixel) {',
    `float bayer4x4(float2 cell) {
  float x = floor(mod(cell.x, 4.0));
  float y = floor(mod(cell.y, 4.0));
  float x0 = mod(x, 2.0);
  float y0 = mod(y, 2.0);
  float x1 = floor(x * 0.5);
  float y1 = floor(y * 0.5);
  float xor0 = abs(x0 - y0);
  float xor1 = abs(x1 - y1);
  float idx = (xor0 * 8.0 + y0 * 4.0) + (xor1 * 2.0 + y1);
  return (idx + 0.5) / 16.0;
}

half4 main(float2 rawPixel) {
  float pixelSize = max(2.35, min(resolution.x, resolution.y) / 166.0);
  float2 pixelCell = floor(rawPixel / pixelSize);
  float2 pixel = (pixelCell + 0.5) * pixelSize;
  float bayer = bayer4x4(pixelCell);`,
  )
  .replace(
    'pigmentConc = pow(max(pigmentConc, 0.0001), mix(1.18, 0.86, normIntensity));',
    `pigmentConc = pow(max(pigmentConc, 0.0001), mix(1.18, 0.86, normIntensity));
  float ditherConc = clamp(pigmentConc + (bayer - 0.5) * 0.18, 0.0, 1.0);
  pigmentConc = floor(ditherConc * 7.0 + 0.5) / 7.0;`,
  )
  .replace(
    'color = mix(color, accentLayerColor, clamp(accentConc, 0.0, 1.0));',
    `float ditherAccent = clamp(accentConc + (bayer - 0.5) * 0.20, 0.0, 1.0);
    float pixelAccent = floor(ditherAccent * 5.0 + 0.5) / 5.0;
    color = mix(color, accentLayerColor, pixelAccent);`,
  )
  .replace(
    `  float microGrain = (fluidHash(floor(pixel * 0.65)) - 0.5) * 0.020 * pigmentConc * (1.0 - pigmentConc * 0.35);
  color = clamp(color + microGrain * rimEnvelope, 0.0, 1.0);`,
    `  float foamSpark = step(0.992, fluidHash(pixelCell + float2(17.0, 31.0))) * step(0.45, pigmentConc) * rimEnvelope;
  color = mix(color, highlightColor, foamSpark * 0.55);`,
  );

/**
 * Series 4: Sand Mist ("mist")
 * Multi-frequency flowing 5-layer silk gradient with gentle dune drift and specular sheen.
 */
export const SAND_MIST_SHADER = `
uniform float2 iResolution;
uniform float iTime;
uniform float4 uColor0;
uniform float4 uColor1;
uniform float4 uColor2;
uniform float4 uColor3;
uniform float4 uColor4;
uniform float uColorCount;
uniform float uAmplitude;
uniform float uBrightness;

half4 main(float2 xy) {
  float2 uv = xy / iResolution;
  float t = iTime * 0.75;
  float amp = 1.0 + uAmplitude * 2.5;

  float dune1 = sin(uv.x * 2.2 + uv.y * 2.6 - t * 0.45) * 0.16;
  float dune2 = cos(uv.x * 2.8 - uv.y * 1.9 + t * 0.35) * 0.12;
  float warp1 = sin(uv.y * 3.8 + dune1 * 3.0 - t * 0.55) * 0.08;
  float warp2 = cos(uv.x * 3.4 + dune2 * 2.5 + t * 0.40) * 0.06;

  float sandDrift = uv.y + (dune1 + dune2 + warp1 + warp2) * amp * 0.55;
  float edgeEnvelope = smoothstep(0.04, 0.22, uv.y) * (1.0 - smoothstep(0.82, 0.96, uv.y));
  sandDrift = mix(uv.y, sandDrift, edgeEnvelope);

  float s = clamp(sandDrift, 0.0, 1.0);
  float w0 = exp(-pow(max(0.0, s - 0.06) / 0.18, 2.0));
  float w1 = exp(-pow((s - 0.28) / 0.16, 2.0));
  float w2 = exp(-pow((s - 0.50) / 0.16, 2.0));
  float w3 = exp(-pow((s - 0.72) / 0.16, 2.0));
  float w4 = exp(-pow(min(0.0, s - 0.94) / 0.18, 2.0));

  float4 col = uColor0 * w0;
  float totalWeight = w0;
  if (uColorCount > 1.5) { col += uColor1 * w1; totalWeight += w1; }
  if (uColorCount > 2.5) { col += uColor2 * w2; totalWeight += w2; }
  if (uColorCount > 3.5) { col += uColor3 * w3; totalWeight += w3; }
  if (uColorCount > 4.5) { col += uColor4 * w4; totalWeight += w4; }

  col /= max(totalWeight, 0.0001);

  float sandSheen = pow(max(0.0, sin(uv.x * 2.8 + uv.y * 3.4 + dune1 * 2.5 - t * 0.45)), 6.0) * 0.035 * edgeEnvelope;
  col.rgb += sandSheen + uBrightness;

  return half4(clamp(col.rgb, 0.0, 1.0), col.a);
}
`;
