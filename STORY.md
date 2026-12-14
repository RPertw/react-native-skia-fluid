# The Evolution Story: From Breathing Mist to 16-Bit Pixel Fluid

Every shader series in this package grew out of real visual and performance challenges while crafting a tactile mobile app background in React Native + Skia. Instead of discarding earlier iterations, each generation evolved into its own distinct `variant` so developers can pick the mood and GPU budget that fits their app.

---

## Generation 1 — Breathing Mist (`mist`)

**Goal:** A calm, organic background that breathes gently without distracting from foreground typography.

- **How it works:** Multi-frequency sine/cosine sand-dune waves gently warp 5 vertical color strata, wrapped inside a top/bottom `edgeEnvelope` so headers and tab bars always keep predictable contrast.
- **Lesson learned:** Soft atmospheric gradients feel peaceful, but users naturally wanted the background to respond physically when holding or tilting their phone.

## Generation 2 — Stratified Tilt & Gyroscope Physics (`layered`)

**Goal:** Turn the screen into a real glass of layered liquid that tilts, sloshes, and mixes when shaken.

- **How it works:**
  - Added `expo-sensors` (`DeviceMotion`) with low-pass gravity filtering and rotational inertia springs.
  - Replaced rigid single-angle tilting with a **17-point 1D reflecting shallow-water wave strip** (`waveHeights[17]`) simulated on the UI thread via Reanimated worklets.
  - Designed an intentional **shake-to-mix state machine**: brief hand movements only create ripples, whereas consecutive opposite acceleration peaks bloom into a full mix, hold briefly, and gradually settle back into layers.
  - Isolated the Skia `<Canvas>` inside a memoized child so React state updates (e.g., text contrast milestones) never interrupt the UI-thread animation mid-shake.
- **Lesson learned:** Physics alone isn't enough—simple sine boundaries still look slightly synthetic at steep tilt angles.

## Generation 3 — Velvet Marble Fluid (`marble`)

**Goal:** Achieve silky, painterly boundary blooms and realistic multi-density liquid motion.

- **How it works:**
  - Introduced **3-layer viscous differential parallax**: the lighter upper layer surges ahead while the denser bottom accent layer lags behind.
  - Added single-stage **curl-cloud domain warping** (using 3-octave FBM noise) localized strictly near the liquid interfaces—producing watercolor-like rolling crests without harsh metallic folding artifacts.
  - Added subtle matte micro-grain and foam crest highlights along the rolling wave boundary.
- **Lesson learned:** This became the richest full-resolution look, and it naturally sparked a fun question: *what if this exact real-time fluid lived inside a cozy retro handheld?*

## Generation 4 — Retro 16-Bit Pixel Fluid (`pixel`)

**Goal:** Bring authentic retro pixel-art charm to real-time tilt-reactive fluid while reducing GPU cost.

- **How it works:**
  - Evaluates the `marble` fluid field on a coarse pixel grid (`pixelCell`) with **4×4 ordered Bayer dithering**.
  - Quantizes the primary liquid into 7 tonal bands and the accent layer into 5 bands, replacing micro-grain with sparse animated foam sparkles (`foamSpark`).
  - Intentionally steps the Reanimated `useFrameCallback` at **~15 fps (`66ms` intervals)**—giving it crisp retro animation cadence while significantly cutting per-second GPU shader work.

---

## Design Principles Carried Across All Generations

1. **Accessibility first:** Respects system **Reduce Motion** (`AccessibilityInfo.isReduceMotionEnabled`) and automatically pauses sensors and frame loops in the background.
2. **Graceful degradation:** Works even when Skia or motion sensors are unavailable (Web, Expo Go, older dev clients) via an animated SVG/View fallback.
3. **Typography-aware:** Ships CPU-side color sampling helpers (`getFluidColorAt`, `getFluidMixedColor`) so foreground text contrast can adapt cleanly to the liquid behind it.
