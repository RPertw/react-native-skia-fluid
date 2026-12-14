# react-native-skia-fluid

Tilt-reactive, multi-series procedural **SkSL fluid & retro 16-bit pixel liquid** backgrounds for React Native and Expo — powered by `@shopify/react-native-skia`, `react-native-reanimated`, and `expo-sensors`.

## Preview

| Breathing Mist (`mist`) | Velvet Marble (`marble`) | 16-Bit Pixel Fluid (`pixel`) |
| :---: | :---: | :---: |
| <img src="./assets/preview-mist.gif" alt="Breathing Mist Fluid" width="220" /> | <img src="./assets/preview-marble.gif" alt="Velvet Marble Fluid" width="220" /> | <img src="./assets/preview-pixel.gif" alt="16-Bit Pixel Fluid" width="220" /> |

## Features

- **4 Built-in Fluid Series (`variant`)**:
  - `layered` — Smooth 2-layer or 3-layer stratified liquid with tilt-driven free surface, 17-point shallow-water wave strip, and full shake-to-mix blending.
  - `marble` — Procedural domain-warped curl-cloud fluid with 3-layer viscous parallax, rebounding slosh swells, and subtle matte micro-grain.
  - `pixel` — Cozy 16-bit retro pixel fluid built on `marble` with 4×4 ordered Bayer dithering, quantized color bands, micro-foam sparkles, and stepped ~15 fps pacing.
  - `mist` — Multi-frequency 5-color flowing sand-dune gradient with silk sheen (also exported standalone as `SandMistBackground`).
- **UI-Thread Physics Engine**:
  - Low-pass gravity filtering, intentional back-and-forth shake detection, damped slosh spring, and 1D reflecting shallow-water wave propagation running via Reanimated worklets.
  - Skia `<Canvas>` isolated from React state updates to avoid mid-shake re-renders.
- **Accessibility & Graceful Fallbacks**:
  - Respects iOS/Android **Reduce Motion** (`AccessibilityInfo.isReduceMotionEnabled`) and automatically pauses sensors/frames when the app moves to the background.
  - Automatically falls back to an animated SVG gradient (`FluidBackgroundFallback`) or static `View` on Web, Expo Go, or environments without Skia / motion sensors.
- **Color Contrast Utilities**:
  - Exported helpers (`getFluidColorAt`, `getFluidMixedColor`, `getFluidDisplayColor`) let you sample resting or mixed liquid colors at any vertical position to keep foreground text readable.

## Installation

```bash
npm install react-native-skia-fluid
```

Install the peer dependencies your app uses:

```bash
# Required for animations
npx expo install react-native-reanimated react-native-worklets

# Recommended for GPU fluid shaders & tilt physics (gracefully optional)
npx expo install @shopify/react-native-skia expo-sensors react-native-svg
```

## Quick Start

```tsx
import { StyleSheet, View } from 'react-native';
import { FluidBackground } from 'react-native-skia-fluid';

export function ExampleScreen() {
  return (
    <View style={styles.container}>
      <FluidBackground
        preset="matcha"
        variant="marble"
        intensity={1.0}
        speed={2.2}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
```

### Switching Between the 4 Fluid Series

```tsx
<FluidBackground preset="strawberryMatcha" variant="layered" />
<FluidBackground preset="ocean" variant="marble" />
<FluidBackground preset="ubeLatte" variant="pixel" />
<FluidBackground preset="sunset" variant="mist" />
```

### Custom Palette (2-Layer or 3-Layer)

```tsx
<FluidBackground
  variant="pixel"
  palette={{
    base: '#FFF5EB',
    deep: '#3A1C71',
    mid: '#D76D77',
    highlight: '#FFAF7B',
    foam: '#FFE8D6',
    // Optional third bottom layer:
    accent: {
      color: '#F48C06',
      deepColor: '#9D0208',
      boundary: 0.8,
    },
  }}
/>
```

## Props (`FluidBackgroundProps`)

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `variant` | `'layered' \| 'marble' \| 'pixel' \| 'mist'` | `'layered'` | Visual shader series. |
| `preset` | `'matcha' \| 'hojicha' \| 'strawberryMatcha' \| 'ubeLatte' \| 'ocean' \| 'sunset'` | `'matcha'` | Built-in palette preset (ignored when `palette` is passed). |
| `palette` | `FluidPalette` | — | Custom 2-layer or 3-layer color palette. |
| `active` | `boolean` | `true` | Pauses frame callbacks and sensors when `false`. |
| `intensity` | `number` | `1.0` | Pigment concentration / layer depth (`0.5`–`1.5`). |
| `speed` | `number` | `2.2` | Wave & drift speed; `0` pauses animation. |
| `initialPour` | `boolean` | `true` | Plays an initial liquid pouring animation on mount. |
| `flipLayers` | `boolean` | `false` | Vertically flips the layer stack. |
| `enableSensors` | `boolean` | `true` | Enables `expo-sensors` tilt & shake interaction. |
| `onMixChange` | `(amount: number) => void` | — | Fires at coarse `0.25` milestones (`0`, `0.25`, `0.5`, `0.75`, `1`) during shake mixing. |

## Story & Roadmap

- **[Design Evolution Story (`STORY.md`)](./STORY.md)** — How these 4 series evolved from Gen 1 breathing mist, to Gen 2 gyroscope wave physics, to Gen 3 velvet marble, to Gen 4 16-bit pixel fluid.
- **[Roadmap (`ROADMAP.md`)](./ROADMAP.md)** — Upcoming milestones (touch/drag stirring, imperative ref API, clipped liquid vessels, and pixel photo filters).

## Development

```bash
npm install
npm run typecheck
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
