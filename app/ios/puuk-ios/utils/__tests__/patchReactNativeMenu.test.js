const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

describe('patch-react-native-menu', () => {
  const rootDir = path.resolve(__dirname, '..', '..');
  const targetFile = path.join(
    rootDir,
    'node_modules',
    '@react-native-menu',
    'menu',
    'ios',
    'MenuViewManager.mm',
  );
  const patchScriptPath = path.join(
    rootDir,
    'scripts',
    'patch-react-native-menu.js',
  );

  test('MenuViewManager.mm is patched and imports <React/RCTBridge.h>', () => {
    expect(fs.existsSync(patchScriptPath)).toBe(true);
    expect(fs.existsSync(targetFile)).toBe(true);

    execSync(`node "${patchScriptPath}"`, { stdio: 'pipe' });

    const content = fs.readFileSync(targetFile, 'utf8');
    expect(content).not.toContain('#import "RCTBridge.h"');
    expect(content).toContain('#import <React/RCTBridge.h>');

    const rctMenuItem = path.join(
      rootDir,
      'node_modules',
      '@react-native-menu',
      'menu',
      'ios',
      'Shared',
      'RCTMenuItem.swift',
    );
    if (fs.existsSync(rctMenuItem)) {
      const swiftContent = fs.readFileSync(rctMenuItem, 'utf8');
      expect(swiftContent).toContain('imageColor.intValue != 0');
    }
  });

  test('patches Fabric row interactions once and preserves the tap trigger', () => {
    const fabricFile = path.join(
      path.dirname(targetFile),
      'NewArch',
      'MenuView.mm',
    );
    const specFile = path.join(
      path.dirname(targetFile),
      '..',
      'src',
      'NativeModuleSpecs',
      'UIMenuNativeComponent.ts',
    );
    execSync(`node "${patchScriptPath}"`, { stdio: 'pipe' });
    const patched = fs.readFileSync(fabricFile, 'utf8');
    const spec = fs.readFileSync(specFile, 'utf8');
    execSync(`node "${patchScriptPath}"`, { stdio: 'pipe' });

    expect(fs.readFileSync(fabricFile, 'utf8')).toBe(patched);
    expect(fs.readFileSync(specFile, 'utf8')).toBe(spec);
    expect(spec).toContain('puukDragUrl?: string;');
    expect(spec).toContain('puukPreview?: {');
    expect(patched).toContain('#import "PuukMenuPreview.h"');
    expect(patched).toContain('[self updateRowMenu:newViewProps]');
    expect(patched).toContain('#include "PuukRowMenu.inc"');
    for (const name of ['PuukMenuPreview.h', 'PuukRowMenu.inc', 'PuukHoldMenu.mm', 'PuukHoldMenu.h', 'PuukMenuMovement.h']) {
      expect(fs.readFileSync(path.join(path.dirname(fabricFile), name))).toEqual(
        fs.readFileSync(path.join(rootDir, 'scripts', name)),
      );
    }
  });
});
