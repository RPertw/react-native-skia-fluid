# Roadmap & Future Milestones

This roadmap outlines upcoming milestones planned for open-source maintenance and community contributions.

## v0.2 — Polish & Developer Experience
- [x] **Real-device Showcase GIFs**: Add lightweight recorded demos for `mist`, `marble`, and `pixel` variants in `README.md`.
- [ ] **Touch / Drag Impulse API**: Allow stirring or splashing the liquid with pan gestures (`react-native-gesture-handler`) on devices without a gyroscope or on Simulator.
- [ ] **Imperative Ref Handle (`FluidBackgroundRef`)**: Expose `.shake(strength)`, `.pour()`, and `.reset()` methods for programmatic triggers and onboarding flows.

## v0.3 — Masked Containers & Creative Shaders
- [ ] **Cup / Vessel Liquid Mask (`FluidContainer`)**: Extract the clipped liquid-surface shader so developers can render sloshing fluid inside custom SVG/Skia shapes (glasses, avatars, progress gauges, badges).
- [ ] **Retro Pixel Photo Filter (`PixelFilteredImage`)**: Optional companion SkSL 4×4 Bayer micro-pixel filter with a lightweight SVG overlay mode for scrollable lists (`FlatList`).
- [ ] **Custom Pixel Density & Palette Bands**: Expose `pixelSize`, `fps` (e.g. 12 / 15 / 24 fps), and `colorBands` props for the `pixel` variant.

## v0.4 — Performance, Testing & Ecosystem
- [ ] **Shader Snapshot & Visual Regression Suite**: Automated Skia offscreen rendering checks in CI to verify shader compilation and prevent visual regressions.
- [ ] **Expo Snack / Minimal Standalone Demo**: Provide a zero-bloat copy-paste demo snippet and optional lightweight Expo example.
- [ ] **Android Sensor Calibration Verification**: Broaden device testing matrix across Android accelerometer/gyroscope coordinate conventions and 120 Hz displays.
