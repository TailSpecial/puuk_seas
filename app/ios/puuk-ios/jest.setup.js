// Jest setup for React Native & Expo in Puuk iOS

// Liquid Glass is unavailable in Jest: GlassSurface falls back to frosted/solid.
jest.mock('expo-glass-effect', () => {
  const { View } = require('react-native');
  return {
    GlassView: View,
    GlassContainer: View,
    isLiquidGlassAvailable: jest.fn(() => false),
    isGlassEffectAPIAvailable: jest.fn(() => true),
  };
});

// Gesture-aware carousels (RNGH v3 ScrollView/FlatList) need a native
// GestureHandlerRootView; in Jest they behave like the React Native lists.
jest.mock('react-native-gesture-handler', () => {
  const actual = jest.requireActual('react-native-gesture-handler');
  const { ScrollView, FlatList } = require('react-native');
  return { ...actual, ScrollView, FlatList };
});

// Ensure asset module ID 1 exists in AssetRegistry for mocked assets in tests
try {
  const {
    AssetRegistry,
  } = require('react-native/src/private/assets/AssetRegistry');
  if (AssetRegistry && !AssetRegistry.getAssetByID(1)) {
    AssetRegistry.registerAsset({
      __packager_asset: true,
      fileSystemLocation: '',
      httpServerLocation: '',
      width: 100,
      height: 100,
      scales: [1],
      hash: 'mock-font-hash',
      name: 'mock-font',
      type: 'ttf',
    });
  }
} catch {
  // Ignore if AssetRegistry location changes
}

// Mock expo-font to avoid trying to load font files in test environment
try {
  jest.mock('expo-font', () => ({
    ...jest.requireActual('expo-font'),
    loadAsync: jest.fn(() => Promise.resolve()),
    isLoaded: jest.fn(() => true),
  }));
} catch {
  // Ignore
}

// Mock @react-native-masked-view/masked-view for Jest
try {
  jest.mock('@react-native-masked-view/masked-view', () => {
    const React = require('react');
    const { View } = require('react-native');
    return ({ children }) => React.createElement(View, null, children);
  });
} catch {
  // Ignore
}

// Mock expo-symbols for Jest
try {
  jest.mock('expo-symbols', () => {
    const React = require('react');
    return {
      SymbolView: ({ fallback, name, size, tintColor, style, ...rest }) => {
        if (fallback) return fallback;
        const { View } = require('react-native');
        return React.createElement(View, { testID: name, style, ...rest });
      },
    };
  });
} catch {
  // Ignore
}

// Mock expo-linear-gradient for Jest
try {
  jest.mock('expo-linear-gradient', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
      LinearGradient: ({ children, style, ...rest }) =>
        React.createElement(View, { style, ...rest }, children),
    };
  });
} catch {
  // Ignore
}
