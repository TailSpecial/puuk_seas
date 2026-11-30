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
  for (const name of ['PuukRowMenu.inc', 'PuukMenuPreview.h', 'PuukMenuMovement.h', 'PuukHoldMenu.h', 'PuukHoldMenu.mm']) {
    fs.copyFileSync(path.join(__dirname, name), path.join(path.dirname(fabricMenuFile), name));
  }

  // npm ci starts with upstream. A local postinstall can also encounter the previous row patch.
  const source = fs.readFileSync(fabricMenuFile, 'utf8');
  if (source.includes('UIContextMenuInteraction *_rowContextMenuInteraction;')) {
    const upstream = source
      .replace(/, UIContextMenuInteractionDelegate(?:, UIDragInteractionDelegate)?>/, '>')
      .replace('\n#import "PuukMenuPreview.h"', '')
      .replace(/\n    UIContextMenuInteraction \*_rowContextMenuInteraction;[^}]*\n}/, '\n}')
      .replace(/    if \(@available\(iOS 14\.0, \*\)\) \{\n        \[self updateRowContextMenu:[\s\S]*?\n    }\n/, '')
      .replace(/\n\/\/ Fabric renders React children[\s\S]*?\n@end\n#endif/, '\n@end\n#endif');
    fs.writeFileSync(fabricMenuFile, upstream, 'utf8');
  }
  patchMenuFile(fabricMenuFile, '#include "PuukRowMenu.inc"', [
    ['#import "MenuView.h"', '#import "MenuView.h"\n#import "PuukMenuPreview.h"\n#import "PuukHoldMenu.h"'],
    [' * _view;', ' * _view;\n    PuukHoldMenu *_heldMenu;'],
    ['    [super updateProps:props oldProps:oldProps];',
      '    [self updateRowMenu:newViewProps];\n    [super updateProps:props oldProps:oldProps];'],
    ['\n@end\n#endif', '\n#include "PuukRowMenu.inc"\n\n@end\n#endif'],
  ]);
}
