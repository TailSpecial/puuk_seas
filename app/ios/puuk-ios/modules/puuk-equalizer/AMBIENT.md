# PuukAmbient — Native Metal Ambient Background & Audio Metering

Native iOS ambient background module packaged alongside `PuukEqualizer` inside `modules/puuk-equalizer` so the Metal renderer reads lock-free audio levels directly from the existing `MTAudioProcessingTap`.

## JS ↔ Native Contract

- **Module name:** `PuukAmbient` (exported in `expo-module.config.json` alongside `PuukEqualizerModule`).
- **Sync function:** `isSupported() -> boolean` — returns `true` when `MTLCreateSystemDefaultDevice() != nil`.
- **Native view:** default view of `PuukAmbient` (`PuukAmbientView`, `isUserInteractionEnabled = false`).
- **Props** (all optional):
  - `mode`: `"lava" | "silk" | "waves"` (default `"lava"`; unknown values fall back to `"lava"`). JS keeps the list in `shared/storage/homeBackgrounds.js`.
  - `palette`: `{ primary, highlight, deep, adjacent, base }` with `#RRGGBB` (or `#RGB`) hex strings. Parsed defensively; missing or malformed keys preserve the previous colour. The first valid palette snaps immediately without fading from grey; subsequent updates crossfade (`1 - exp(-dt / 0.28)`, ~0.8 s). `view.backgroundColor` tracks `palette.base` so there is no white/black flash before the first frame.
  - `playing`: `boolean` (default `false`).
  - `active`: `boolean` (default `true`) — set `false` when Home is unfocused or fully covered by the scroll scrim.
  - `reduceMotion`: `boolean` (default `false`) — combined with `UIAccessibility.isReduceMotionEnabled`.
  - `reactive`: `boolean` (default `true`) — enables native audio metering reactivity.

`PuukEqualizer` keeps its existing JS API unchanged (`bind`, `unbind`, `configure`, `setReverb`, `isUnavailable`, `availability` event).

## Threading & Audio Metering

1. **Real-time audio thread (`PUEqualizerMix.m` / `AudioLevelMeter.c`):**
   - After EQ/reverb (pure passthrough when EQ is flat and reverb is 0%), `process()` computes full-band RMS and ~150 Hz one-pole low-pass bass RMS on a mono downmix without allocations, locks, or ObjC calls.
   - Publishes `rms`, `bassRms`, `hostTime` (`mach_absolute_time()`), and monotonic `sequence` into a static C11 `_Atomic` snapshot (`relaxed` value stores + `release` sequence increment).
2. **Main/render thread (`AmbientRenderer.swift` / `PuukAmbientView.swift`):**
   - Reads the snapshot lock-free via `PUAudioLevelsRead(&rms, &bassRms, &sequence)` once per rendered frame.
   - Runs auto-gain ceiling (`max(rms, ceiling * 0.997, 0.02)`), `energy = clamp((rms / ceiling)^1.5, 0, 1)`, bass beat detection (`bassRms > avgBass * 1.32`, ≥ 240 ms gap), smoothed energy (80 ms attack / 450 ms release), pulse decay (τ = 0.3 s, beat min 0.55), and motion clock (`motion += dt * play * (0.55 + 0.9 * energy)`, `play` τ = 0.35 s).
   - If `sequence` does not advance for 0.5 s while playing (tap unavailable or stalled) or `reactive == false`, falls back to gentle synthetic breathing (`0.35 + 0.08 * sin`) with no pulses.
3. **Shader compilation (`AmbientMetalLibrary`):**
   - MSL source in `AmbientShaders.swift` is compiled once off the main thread via `device.makeLibrary(source:options:)` and cached per mode for `.bgra8Unorm`. Each mode is its own library (shared prelude + its fragment): if one fails to compile, `shaderError` names the mode and that mode draws with the lava pipeline (or any compiled one). The shader state is `failed` only when no mode compiles. Views wait paused (showing `palette.base`) until compilation completes.
   - `waves`: three filled sine swells and two glowing crest lines after the approved 390×844 sketch. Lengths are in points scaled by `height / 844`; one period spans the view width. Energy and beat pulses raise the swell height and line glow; `play` brightens the lines from 75% to 100%.
4. **Metering demand (`AudioMeteringDemand.swift` ↔ `PuukEqualizerModule.swift`):**
   - Main-thread reference count acquired by `PuukAmbientView` only while `active && isAppActive && playing && reactive && !effectiveReduceMotion && window != nil`, and released on exit/deinit.
   - `PuukEqualizerModule` treats metering demand as an active tap reason (`equalizerActive || reverbPercent > 0 || meteringWanted`). Dropping all demand debounces tap removal by 2.5 s to avoid churn across quick pause/play, and never removes the tap while EQ or reverb are active.

## Thermal & Power Behaviour

- **1× point resolution:** `autoResizeDrawable = false`, `drawableSize = bounds.size` in points (×1.0, not ×3 Retina), `framebufferOnly = true`, `isOpaque = true`, `loadAction = .dontCare`, single full-screen triangle draw call.
- **Frame pacing:** 60 fps cap while animating (never 120 Hz ProMotion); automatically throttles to 30 fps when `ProcessInfo.processInfo.isLowPowerModeEnabled` or `thermalState >= .serious` (observing `NSProcessInfoPowerStateDidChange` and `ProcessInfo.thermalStateDidChangeNotification`).
- **Rest when idle:**
  - `playing == false`: eases `play`/energy/pulse to 0, renders the resting frame, then sets `isPaused = true`.
  - Palette change while paused: runs frames only until the palette crossfade settles, then pauses again.
  - `active == false`, `window == nil`, `willResignActive`, or `didEnterBackground`: pauses immediately (`isPaused = true`), releases metering demand, and calls `releaseDrawables()` on background entry.
  - `reduceMotion == true` (prop or system): no audio metering, `isPaused = true`, `enableSetNeedsDisplay = true`, draws a single static frame on palette/mode/size change.
