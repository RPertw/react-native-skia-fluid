import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { fluidWaveAmplitude } from '../physics';
import { getFluidLayerStops, resolveFluidLayers, resolveFluidPalette } from '../presets';
import type { FluidBackgroundProps } from '../types';

const svgModule: typeof import('react-native-svg') | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-svg');
  } catch {
    return null;
  }
})();

export function FluidBackgroundFallback({
  active = true,
  preset = 'matcha',
  palette,
  intensity = 1,
  speed = 2.2,
  flipLayers = false,
  style,
  testID = 'fluid-background-fallback',
}: FluidBackgroundProps) {
  const reduceMotion = useReduceMotion();
  const resolvedPalette = useMemo(
    () => resolveFluidPalette(preset, palette),
    [palette, preset],
  );
  const layers = useMemo(
    () => resolveFluidLayers(resolvedPalette, intensity),
    [intensity, resolvedPalette],
  );
  const stops = useMemo(
    () => getFluidLayerStops(resolvedPalette, intensity, flipLayers),
    [flipLayers, intensity, resolvedPalette],
  );
  const primaryY = layers.primaryBoundary * 100;
  const lowerY = (layers.hasAccentLayer ? layers.accentBoundary : layers.primaryBoundary - 0.1) * 100;
  const liquidMotion = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(liquidMotion);
    if (!active) return;
    if (reduceMotion || speed <= 0) {
      liquidMotion.value = 0.5;
      return;
    }

    liquidMotion.value = withRepeat(
      withTiming(1, {
        duration: Math.max(4000, 22000 / speed),
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(liquidMotion);
  }, [active, liquidMotion, reduceMotion, speed]);

  const amplitude = fluidWaveAmplitude(speed);
  const surfaceStyle = useAnimatedStyle(() => ({
    opacity: interpolate(liquidMotion.value, [0, 1], [0.72, 1]),
    transform: [
      { translateY: interpolate(liquidMotion.value, [0, 1], [-10 * amplitude, 10 * amplitude]) },
    ],
  }));

  if (!svgModule) {
    return (
      <View
        pointerEvents="none"
        style={[styles.container, { backgroundColor: layers.base }, style]}
        testID={testID}
      />
    );
  }

  const { Defs, LinearGradient, Path, Stop, default: Svg } = svgModule;

  return (
    <View
      pointerEvents="none"
      style={[styles.container, { backgroundColor: layers.base }, style]}
      testID={testID}
    >
      <Svg
        height="100%"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
        viewBox="0 0 100 100"
        width="100%"
      >
        <Defs>
          <LinearGradient id="fluidBackgroundLayers" x1="0%" x2="0%" y1="100%" y2="0%">
            {stops.map((stop, index) => (
              <Stop key={index} offset={stop.offset} stopColor={stop.color} />
            ))}
          </LinearGradient>
        </Defs>
        <Path d="M0 0H100V100H0Z" fill="url(#fluidBackgroundLayers)" />
      </Svg>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, surfaceStyle]}>
        <Svg height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" width="100%">
          <Path
            d={`M0 ${primaryY} C18 ${primaryY + 2} 34 ${primaryY - 1} 51 ${primaryY + 2} S82 ${primaryY + 4} 100 ${primaryY} L100 ${primaryY + 9} C78 ${primaryY + 11} 61 ${primaryY + 7} 42 ${primaryY + 10} S14 ${primaryY + 8} 0 ${primaryY + 11}Z`}
            fill={layers.foam}
            opacity={0.12 * intensity}
          />
          <Path
            d={`M0 ${lowerY} C22 ${lowerY - 3} 38 ${lowerY + 2} 56 ${lowerY} S82 ${lowerY - 3} 100 ${lowerY} L100 ${lowerY + 8} C78 ${lowerY + 5} 61 ${lowerY + 10} 42 ${lowerY + 7} S14 ${lowerY + 5} 0 ${lowerY + 9}Z`}
            fill={layers.hasAccentLayer ? layers.foam : layers.primaryHighlight}
            opacity={0.1 * intensity}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
});
