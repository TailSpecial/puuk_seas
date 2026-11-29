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
if (fs.existsSync(fabricMenuFile)) {
  const source = fs.readFileSync(fabricMenuFile, 'utf8');
  if (!source.includes('updateRowContextMenu:')) {
    const patched = source
      .replace(
        '<RCTMenuViewViewProtocol>',
        '<RCTMenuViewViewProtocol, UIContextMenuInteractionDelegate>',
      )
      .replace(
        ' * _view;',
        ' * _view;\n    UIContextMenuInteraction *_rowContextMenuInteraction;',
      )
      .replace(
        '    [super updateProps:props oldProps:oldProps];',
        `    if (@available(iOS 14.0, *)) {
        [self updateRowContextMenu:newViewProps.shouldOpenOnLongPress];
    }
    [super updateProps:props oldProps:oldProps];`,
      )
      .replace(
        '\n@end\n#endif',
        `
// Fabric renders React children beside the UIButton. Attach the long-press
// interaction to their parent so UIKit lifts the actual row as its preview.
- (void)updateRowContextMenu:(BOOL)enabled
{
    if (enabled && !_rowContextMenuInteraction) {
        _rowContextMenuInteraction = [[UIContextMenuInteraction alloc] initWithDelegate:self];
        [self addInteraction:_rowContextMenuInteraction];
    } else if (!enabled && _rowContextMenuInteraction) {
        [self removeInteraction:_rowContextMenuInteraction];
        _rowContextMenuInteraction = nil;
    }
    _view.userInteractionEnabled = !enabled;
    self.overrideUserInterfaceStyle = enabled ? _view.overrideUserInterfaceStyle : UIUserInterfaceStyleUnspecified;
}

- (void)prepareForRecycle
{
    if (_rowContextMenuInteraction) {
        [self updateRowContextMenu:NO];
    }
    [super prepareForRecycle];
}

- (UIContextMenuConfiguration *)contextMenuInteraction:(UIContextMenuInteraction *)interaction
                      configurationForMenuAtLocation:(CGPoint)location
{
    if (@available(iOS 14.0, *)) {
        UIMenu *menu = ((UIButton *)_view).menu;
        if (menu.children.count) {
            return [UIContextMenuConfiguration configurationWithIdentifier:nil
                                                           previewProvider:nil
                                                            actionProvider:^UIMenu *(NSArray<UIMenuElement *> *suggestedActions) {
                return menu;
            }];
        }
    }
    return nil;
}

- (void)contextMenuInteraction:(UIContextMenuInteraction *)interaction
            willDisplayMenuForConfiguration:(UIContextMenuConfiguration *)configuration
                                     animator:(id<UIContextMenuInteractionAnimating>)animator
{
    [self onOpenMenu];
}

- (void)contextMenuInteraction:(UIContextMenuInteraction *)interaction
       willEndForConfiguration:(UIContextMenuConfiguration *)configuration
                       animator:(id<UIContextMenuInteractionAnimating>)animator
{
    [self onCloseMenu];
}

@end
#endif`,
      );
    if (
      !patched.includes(
        'UIContextMenuInteraction *_rowContextMenuInteraction;',
      ) ||
      !patched.includes(
        '[self updateRowContextMenu:newViewProps.shouldOpenOnLongPress];',
      ) ||
      !patched.includes('- (void)updateRowContextMenu:')
    ) {
      throw new Error('Unable to patch the Fabric track row menu interaction.');
    }
    fs.writeFileSync(fabricMenuFile, patched, 'utf8');
  }
}
