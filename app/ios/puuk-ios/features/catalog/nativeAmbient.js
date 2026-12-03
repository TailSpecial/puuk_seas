import { requireNativeView, requireOptionalNativeModule } from 'expo';

// Probe for the native Metal Home background (modules/puuk-equalizer,
// PuukAmbientModule). Kept free of UI imports so settings can read the
// diagnostics without pulling in the background components.
let NativeView = null;
let ambientModule = null;
try {
  ambientModule = requireOptionalNativeModule('PuukAmbient');
  if (
    ambientModule &&
    typeof ambientModule.isSupported === 'function' &&
    ambientModule.isSupported() === true
  ) {
    NativeView = requireNativeView('PuukAmbient') ?? null;
  }
} catch {
  NativeView = null;
}

export const NativeAmbientView = NativeView;
export const isNativeAmbientAvailable = Boolean(NativeView);

// Diagnostics snapshot from the native renderer (shader state, frames drawn,
// why the last frame was skipped). Null when the native module is absent.
export function getNativeAmbientStatus() {
  try {
    return ambientModule?.debugStatus?.() ?? null;
  } catch {
    return null;
  }
}

export function readShaderState() {
  try {
    return ambientModule?.shaderState?.() ?? null;
  } catch {
    return null;
  }
}
