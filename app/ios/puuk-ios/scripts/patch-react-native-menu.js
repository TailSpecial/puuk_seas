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
  const previewWidth = 'CGFloat width = PuukMenuPreviewWidth(self);';
  const oldWindowWidth = 'CGFloat width = self.window ? CGRectGetWidth(self.window.bounds) : 360;';
  if (source.includes(oldWindowWidth)) {
    // Upgrade previously installed versions, including the one capped at the touched row's width.
    const oldRowLimit = `
                if (_rowDragURL && CGRectGetWidth(self.bounds) > 0) {
                    width = MIN(width, CGRectGetWidth(self.bounds));
                }`;
    source = source.replace(oldWindowWidth + oldRowLimit, previewWidth).replace(oldWindowWidth, previewWidth);
    fs.writeFileSync(fabricMenuFile, source, 'utf8');
  }
  for (const name of ['PuukHoldMenu.h', 'PuukHoldMenu.mm', 'PuukMenuMovement.h', 'PuukRowMenu.inc']) {
    fs.rmSync(path.join(fabricDir, name), { force: true });
  }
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

  patchMenuFile(fabricMenuFile, 'itemsForBeginningSession:', [
    [
      'UIContextMenuInteractionDelegate>',
      'UIContextMenuInteractionDelegate, UIDragInteractionDelegate>',
    ],
    [
      'UIContextMenuInteraction *_rowContextMenuInteraction;',
      `UIContextMenuInteraction *_rowContextMenuInteraction;
    UIDragInteraction *_rowDragInteraction;
    NSURL *_rowDragURL;`,
    ],
    [
      '[self updateRowContextMenu:newViewProps.shouldOpenOnLongPress];',
      `[self updateRowContextMenu:newViewProps.shouldOpenOnLongPress];
        NSString *dragURLString = newViewProps.shouldOpenOnLongPress
            ? [NSString stringWithUTF8String:newViewProps.puukDragUrl.c_str()]
            : nil;
        [self updateRowDragWithURLString:dragURLString];`,
    ],
    [
      '    [super prepareForRecycle];',
      '    [self updateRowDragWithURLString:nil];\n    [super prepareForRecycle];',
    ],
    [
      '\n@end\n#endif',
      `
// UIKit arbitrates the menu and drag gestures when both interactions share a view.
- (void)updateRowDragWithURLString:(NSString *)urlString
{
    _rowDragURL = urlString.length ? [NSURL URLWithString:urlString] : nil;
    if (_rowDragURL && !_rowDragInteraction) {
        _rowDragInteraction = [[UIDragInteraction alloc] initWithDelegate:self];
        _rowDragInteraction.enabled = YES;
        [self addInteraction:_rowDragInteraction];
    } else if (!_rowDragURL && _rowDragInteraction) {
        [self removeInteraction:_rowDragInteraction];
        _rowDragInteraction = nil;
    }
}

- (NSArray<UIDragItem *> *)dragInteraction:(UIDragInteraction *)interaction
                  itemsForBeginningSession:(id<UIDragSession>)session
{
    NSURL *url = _rowDragURL;
    if (!url) {
        return @[];
    }
    NSItemProvider *provider = [[NSItemProvider alloc] initWithObject:url];
    [provider registerObject:url.absoluteString visibility:NSItemProviderRepresentationVisibilityAll];
    return @[[[UIDragItem alloc] initWithItemProvider:provider]];
}

- (BOOL)dragInteraction:(UIDragInteraction *)interaction
    sessionAllowsMoveOperation:(id<UIDragSession>)session
{
    return NO;
}

@end
#endif`,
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
  patchMenuFile(fabricMenuFile, 'PuukCreateMenuPreview(', [
    [
      '#import "MenuView.h"',
      '#import "MenuView.h"\n#import "PuukMenuPreview.h"',
    ],
    [
      `        if (menu.children.count) {
            return [UIContextMenuConfiguration configurationWithIdentifier:nil
                                                           previewProvider:nil`,
      `        if (menu.children.count) {
            const auto &props = *std::static_pointer_cast<MenuViewProps const>(_props);
            const auto &preview = props.puukPreview;
            UIContextMenuContentPreviewProvider provider = nil;
            if (!preview.title.empty()) {
                NSString *title = [NSString stringWithUTF8String:preview.title.c_str()];
                NSString *subtitle = [NSString stringWithUTF8String:preview.subtitle.c_str()];
                NSString *detail = [NSString stringWithUTF8String:preview.detail.c_str()];
                NSString *symbol = [NSString stringWithUTF8String:preview.symbol.c_str()];
                UIImage *artwork = PuukFindMenuArtwork(self);
                ${previewWidth}
                provider = ^UIViewController *{
                    return PuukCreateMenuPreview(title, subtitle, detail, symbol, artwork, width);
                };
            }
            return [UIContextMenuConfiguration configurationWithIdentifier:nil
                                                           previewProvider:provider`,
    ],
  ]);

  patchMenuFile(fabricMenuFile, '_rowDragInteraction.allowsSimultaneousRecognitionDuringLift', [
    [
      '_rowDragInteraction.enabled = YES;',
      `// Let UIKit track the menu while the same touch is lifting the drag item.
        _rowDragInteraction.allowsSimultaneousRecognitionDuringLift = YES;
        _rowDragInteraction.enabled = YES;`,
    ],
  ]);

  patchMenuFile(fabricMenuFile, 'PuukRowMenu(self, location', [
    [
      'NSURL *_rowDragURL;',
      'NSURL *_rowDragURL;\n    __weak UIContextMenuConfiguration *_liftConfiguration;',
    ],
    [
      `return [UIContextMenuConfiguration configurationWithIdentifier:nil
                                                           previewProvider:provider
                                                            actionProvider:^UIMenu *(NSArray<UIMenuElement *> *suggestedActions) {
                return menu;
            }];`,
      `UIContextMenuConfiguration *configuration = PuukRowMenu(self, location, _rowDragURL, menu, provider);
            _liftConfiguration = configuration;
            return configuration;`,
    ],
    [
      '    [self updateRowDragWithURLString:nil];',
      '    _liftConfiguration = nil;\n    [self updateRowDragWithURLString:nil];',
    ],
    [
      '\n@end\n#endif',
      `
- (UITargetedPreview *)contextMenuInteraction:(UIContextMenuInteraction *)interaction
                                configuration:(UIContextMenuConfiguration *)configuration
        highlightPreviewForItemWithIdentifier:(id<NSCopying>)identifier
{
    return PuukTrackLift(configuration);
}

- (UITargetedDragPreview *)dragInteraction:(UIDragInteraction *)interaction
                     previewForLiftingItem:(UIDragItem *)item session:(id<UIDragSession>)session
{
    UIContextMenuConfiguration *configuration = _liftConfiguration;
    if ([_rowDragURL isEqual:configuration.identifier]) {
        UITargetedDragPreview *lift = PuukTrackLift(configuration);
        if (lift) return lift;
    }
    return self.window ? [[UITargetedDragPreview alloc] initWithView:self] : nil;
}

@end
#endif`,
    ],
  ]);
}
