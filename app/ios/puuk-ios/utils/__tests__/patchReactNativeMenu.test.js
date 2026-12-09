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
    expect(patched).toContain('PuukCreateMenuPreview(');
    expect(patched).toContain('CGFloat width = PuukMenuPreviewWidth(self);');
    expect(patched).not.toContain('width = MIN(width, CGRectGetWidth(self.bounds));');
    expect(patched).toContain('PuukRowMenu(self, location, _rowDragURL, menu, provider)');
    expect(patched).toContain('highlightPreviewForItemWithIdentifier:');
    expect(patched).toContain('previewForLiftingItem:');
    const previewHeader = fs.readFileSync(path.join(path.dirname(fabricFile), 'PuukMenuPreview.h'), 'utf8');
    expect(previewHeader).toBe(fs.readFileSync(path.join(rootDir, 'scripts', 'PuukMenuPreview.h'), 'utf8'));
    expect(previewHeader).toContain('previewProvider:provider');
    expect(previewHeader).not.toMatch(/\bprovider\s*=\s*nil\b/);
    expect(patched).toContain(
      '[self addInteraction:_rowContextMenuInteraction]',
    );
    expect(patched).toContain(
      '[self updateRowContextMenu:newViewProps.shouldOpenOnLongPress]',
    );
    expect(patched).toContain('_view.userInteractionEnabled = !enabled;');
    expect(patched).toContain('willDisplayMenuForConfiguration:');
    expect(patched).toContain('newViewProps.puukDragUrl.c_str()');
    expect(patched).toContain('[self addInteraction:_rowDragInteraction]');
    expect(patched).toContain('_rowDragInteraction.allowsSimultaneousRecognitionDuringLift = YES;');
    expect(patched).toContain('[self updateRowDragWithURLString:nil]');
    expect(patched).toContain('initWithObject:url');
    expect(patched).toContain('registerObject:url.absoluteString');
  });
});
