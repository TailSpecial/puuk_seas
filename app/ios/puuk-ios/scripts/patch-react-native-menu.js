const fs = require('fs');
const path = require('path');

const packageRoot = path.resolve(__dirname, '..');
const targetFile = path.join(
  packageRoot,
  'node_modules',
  '@react-native-menu',
  'menu',
  'ios',
  'MenuViewManager.mm',
);

if (fs.existsSync(targetFile)) {
  let content = fs.readFileSync(targetFile, 'utf8');
  const oldImport = '#import "RCTBridge.h"';
  const newImport = '#import <React/RCTBridge.h>';

  if (content.includes(oldImport)) {
    content = content.replace(oldImport, newImport);
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log(
      '[@react-native-menu/menu] Successfully patched MenuViewManager.mm for React Native 0.88+ header compatibility.',
    );
  } else if (content.includes('__has_include(<React/RCTBridge.h>)')) {
    content = content.replace(
      /#if __has_include\(<React\/RCTBridge\.h>\)[\s\S]*?#endif/,
      '#import <React/RCTBridge.h>',
    );
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log(
      '[@react-native-menu/menu] Normalized MenuViewManager.mm patch.',
    );
  } else {
    console.log(
      '[@react-native-menu/menu] MenuViewManager.mm already patched.',
    );
  }
} else {
  console.log(
    '[@react-native-menu/menu] MenuViewManager.mm not found, skipping patch.',
  );
}

// Patch Swift files to prevent Fabric's default imageColor=0 from tinting SF Symbols transparent
const swiftFiles = [
  path.join(
    packageRoot,
    'node_modules',
    '@react-native-menu',
    'menu',
    'ios',
    'Shared',
    'RCTMenuItem.swift',
  ),
  path.join(
    packageRoot,
    'node_modules',
    '@react-native-menu',
    'menu',
    'ios',
    'Shared',
    'RCTAlertAction.swift',
  ),
];

for (const swiftFile of swiftFiles) {
  if (!fs.existsSync(swiftFile)) continue;
  let swiftContent = fs.readFileSync(swiftFile, 'utf8');
  const oldCheck = 'if let imageColor = details["imageColor"] {';
  const newCheck =
    'if let imageColor = details["imageColor"] as? NSNumber, imageColor.intValue != 0 {';

  if (swiftContent.includes(oldCheck)) {
    swiftContent = swiftContent.replace(oldCheck, newCheck);
    fs.writeFileSync(swiftFile, swiftContent, 'utf8');
    console.log(
      `[@react-native-menu/menu] Successfully patched ${path.basename(swiftFile)} to preserve SF Symbol colors.`,
    );
  } else if (swiftContent.includes('imageColor.intValue != 0')) {
    console.log(
      `[@react-native-menu/menu] ${path.basename(swiftFile)} already patched.`,
    );
  }
}

const fabricMenuFile = path.join(
  path.dirname(targetFile),
  'NewArch',
  'MenuView.mm',
);

function patchMenuFile(file, marker, replacements) {
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes(marker)) return;

  let patched = source;
  for (const [anchor, replacement] of replacements) {
    if (!patched.includes(anchor)) {
      throw new Error(`Unable to patch Puuk menu in ${path.basename(file)}.`);
    }
    patched = patched.replace(anchor, replacement);
  }
  fs.writeFileSync(file, patched, 'utf8');
}

if (fs.existsSync(fabricMenuFile)) {
  const fabricDir = path.dirname(fabricMenuFile);
  let source = fs.readFileSync(fabricMenuFile, 'utf8');
  if (source.includes('#include "PuukRowMenu.inc"')) {
    // Restore the upstream anchors before patching a locally installed previous build.
    source = source
      .replace('\n#import "PuukMenuPreview.h"\n#import "PuukHoldMenu.h"', '')
      .replace('\n    PuukHoldMenu *_heldMenu;', '')
      .replace('    [self updateRowMenu:newViewProps];\n', '')
      .replace('\n#include "PuukRowMenu.inc"\n', '');
    fs.writeFileSync(fabricMenuFile, source, 'utf8');
  }
  for (const name of ['PuukHoldMenu.h', 'PuukHoldMenu.mm', 'PuukMenuMovement.h', 'PuukRowMenu.inc']) {
    fs.rmSync(path.join(fabricDir, name), { force: true });
  }
  const nativeSpec = path.join(
    path.dirname(targetFile),
    '..',
    'src',
    'NativeModuleSpecs',
    'UIMenuNativeComponent.ts',
  );
  patchMenuFile(nativeSpec, 'puukDragUrl?: string;', [
    [
      'shouldOpenOnLongPress?: boolean;',
      'shouldOpenOnLongPress?: boolean;\n\tpuukDragUrl?: string;',
    ],
  ]);

  patchMenuFile(nativeSpec, 'puukPreview?:', [
    [
      'puukDragUrl?: string;',
      `puukDragUrl?: string;
	puukPreview?: {
		title: string;
		subtitle?: string;
		detail?: string;
		symbol?: string;
	};`,
    ],
  ]);
  fs.copyFileSync(
    path.join(__dirname, 'PuukMenuPreview.h'),
    path.join(fabricDir, 'PuukMenuPreview.h'),
  );
  // Older installs have the delegate methods inlined at the end of MenuView.mm.
  // Replace that generated section as a unit so its methods match the current header.
  const rowMethods = fs.readFileSync(path.join(__dirname, 'PuukRowMenu.inc'), 'utf8');
  const footer = '\n@end\n#endif';
  const methodsStart = source.indexOf('// Fabric renders React children');
  const footerStart = source.lastIndexOf(footer);
  if (footerStart < 0 || methodsStart > footerStart) {
    throw new Error('Unable to locate the Fabric menu implementation footer.');
  }
  const prefix = source.slice(0, methodsStart < 0 ? footerStart : methodsStart).trimEnd();
  let patched = prefix + '\n\n' + rowMethods + source.slice(footerStart);

  if (!patched.includes('#import "PuukMenuPreview.h"')) {
    patched = patched.replace('#import "MenuView.h"', '#import "MenuView.h"\n#import "PuukMenuPreview.h"');
  }
  patched = patched
    .replace(/<RCTMenuViewViewProtocol(?:, UIContextMenuInteractionDelegate)?(?:, UIDragInteractionDelegate)?>/,
      '<RCTMenuViewViewProtocol, UIContextMenuInteractionDelegate, UIDragInteractionDelegate>')
    .replace(/( \* _view;)(?:\n    (?:UIContextMenuInteraction \*_rowContextMenuInteraction|UIDragInteraction \*_rowDragInteraction|NSURL \*_rowDragURL|__weak UIContextMenuConfiguration \*_liftConfiguration|UIContextMenuConfiguration \*_displayedRowMenu);)*/,
      `$1
    UIContextMenuInteraction *_rowContextMenuInteraction;
    UIDragInteraction *_rowDragInteraction;
    NSURL *_rowDragURL;
    UIContextMenuConfiguration *_displayedRowMenu;`);

  if (!patched.includes('[self updateRowDragWithURLString:dragURLString]')) {
    // Installs predating link dragging may already have the context-menu update.
    patched = patched.replace(`    if (@available(iOS 14.0, *)) {
        [self updateRowContextMenu:newViewProps.shouldOpenOnLongPress];
    }
`, '').replace('    [super updateProps:props oldProps:oldProps];',
      `    if (@available(iOS 14.0, *)) {
        [self updateRowContextMenu:newViewProps.shouldOpenOnLongPress];
        NSString *dragURLString = newViewProps.shouldOpenOnLongPress
            ? [NSString stringWithUTF8String:newViewProps.puukDragUrl.c_str()]
            : nil;
        [self updateRowDragWithURLString:dragURLString];
    }
    [super updateProps:props oldProps:oldProps];`);
  }
  if (!patched.includes('UIContextMenuConfiguration *_displayedRowMenu;') ||
      !patched.includes('[self updateRowDragWithURLString:dragURLString]') ||
      !patched.includes('UIDragInteractionDelegate>')) {
    throw new Error('Unable to patch the Fabric row menu interaction.');
  }
  if (patched !== source) fs.writeFileSync(fabricMenuFile, patched, 'utf8');
}
