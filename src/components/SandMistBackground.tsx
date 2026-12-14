import { memo, useEffect, useMemo } from 'react';
import { AppState, View, useWindowDimensions } from 'react-native';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { SAND_MIST_SHADER } from '../shaders/fluidShaders';
import type { SandMistBackgroundProps } from '../types';
import { hexToRgba } from '../utils/color';

const skiaModule: typeof import('@shopify/react-native-skia') | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@shopify/react-native-skia');
  } catch {
    return null;
  }
})();

const ANIMATION_PHASE_PERIOD = 200 * Math.PI;
const DEFAULT_COLORS = ['#EFE6D2', '#FAF7F0', '#7EAD5B', '#4E7D38', '#224019'] as const;

export const SandMistBackground = memo(function SandMistBackground({
  width: widthProp,
  height: heightProp,
  colors = DEFAULT_COLORS,
  speed = 1.4,
  animated = true,
  amplitude = 0.1,
  brightness = 0,
  style,
  testID = 'fluid-mist-skia-background',
}: SandMistBackgroundProps) {
  const reduceMotion = useReduceMotion();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const width = widthProp ?? screenWidth;
  const height = heightProp ?? screenHeight;

  const shader = useMemo(() => {
    if (!skiaModule?.Skia?.RuntimeEffect?.Make) return null;
    try {
      return skiaModule.Skia.RuntimeEffect.Make(SAND_MIST_SHADER);
    } catch {
      return null;
    }
  }, []);

  const progress = useSharedValue(0);
  const isRunning = Boolean(animated && !reduceMotion && speed > 0 && shader);

  const frameCallback = useFrameCallback((frame) => {
    'worklet';
    if (!isRunning || !frame.timeSincePreviousFrame) return;
    const delta = Math.min(frame.timeSincePreviousFrame, 64);
    const nextProgress = progress.value + (delta / 1000) * speed;
    progress.value =
      nextProgress >= ANIMATION_PHASE_PERIOD
        ? nextProgress - ANIMATION_PHASE_PERIOD
        : nextProgress;
  }, false);

  useEffect(() => {
    let foreground = AppState.currentState === 'active';
    const sync = () => {
      frameCallback.setActive(isRunning && foreground);
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      sync();
    });
    return () => {
      subscription.remove();
      frameCallback.setActive(false);
    };
  }, [frameCallback, isRunning]);

  const parsedColors = useMemo(() => {
    const result: [number, number, number, number][] = [];
    for (let i = 0; i < 5; i += 1) {
      const hex = colors[i];
      if (hex) {
        const [r, g, b, a] = hexToRgba(hex);
        result.push([r, g, b, a]);
      } else {
        result.push([0, 0, 0, 1]);
      }
    }
    return result;
  }, [colors]);

  const uniforms = useDerivedValue(() => ({
    iResolution: [width, height],
    iTime: progress.value,
    uColor0: parsedColors[0],
    uColor1: parsedColors[1],
    uColor2: parsedColors[2],
    uColor3: parsedColors[3],
    uColor4: parsedColors[4],
    uColorCount: Math.min(colors.length, 5),
    uAmplitude: amplitude,
    uBrightness: brightness,
  }));

  const Canvas = skiaModule?.Canvas;
  const Fill = skiaModule?.Fill;
  const Shader = skiaModule?.Shader;

  if (!shader || !Canvas || !Fill || !Shader) {
    return (
      <View
        pointerEvents="none"
        style={[{ width, height, backgroundColor: colors[1] ?? colors[0] ?? '#FAF7F0' }, style]}
        testID={testID}
      />
    );
  }

  return (
    <Canvas pointerEvents="none" style={[{ width, height }, style]} testID={testID}>
      <Fill>
        <Shader source={shader} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
});
