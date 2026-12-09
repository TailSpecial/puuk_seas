// Fabric renders React children beside the UIButton. Attach the long-press
// interaction to their parent so UIKit lifts the actual row as its preview.
- (void)updateRowContextMenu:(BOOL)enabled
{
    if (enabled && !_rowContextMenuInteraction) {
        _rowContextMenuInteraction = [[UIContextMenuInteraction alloc] initWithDelegate:self];
        [self addInteraction:_rowContextMenuInteraction];
    } else if (!enabled && _rowContextMenuInteraction) {
        _displayedRowMenu = nil;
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
    [self updateRowDragWithURLString:nil];
    [super prepareForRecycle];
}

- (UIContextMenuConfiguration *)contextMenuInteraction:(UIContextMenuInteraction *)interaction
                      configurationForMenuAtLocation:(CGPoint)location
{
    if (@available(iOS 14.0, *)) {
        UIMenu *menu = ((UIButton *)_view).menu;
        if (menu.children.count) {
            const auto &props = *std::static_pointer_cast<MenuViewProps const>(_props);
            const auto &preview = props.puukPreview;
            UIContextMenuContentPreviewProvider provider = nil;
            if (!preview.title.empty()) {
                NSString *title = [NSString stringWithUTF8String:preview.title.c_str()];
                NSString *subtitle = [NSString stringWithUTF8String:preview.subtitle.c_str()];
                NSString *detail = [NSString stringWithUTF8String:preview.detail.c_str()];
                NSString *symbol = [NSString stringWithUTF8String:preview.symbol.c_str()];
                UIImage *artwork = PuukFindMenuArtwork(self);
                CGFloat width = self.window ? CGRectGetWidth(self.window.bounds) : 360;
                provider = ^UIViewController *{
                    return PuukCreateMenuPreview(title, subtitle, detail, symbol, artwork, width);
                };
            }
            return [UIContextMenuConfiguration configurationWithIdentifier:nil
                                                           previewProvider:provider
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
    if (interaction != _rowContextMenuInteraction) return;
    // Once the actions appear, keep the opening touch with UIKit's menu tracker.
    _displayedRowMenu = configuration;
    _rowDragInteraction.enabled = NO;
    [self onOpenMenu];
}

- (void)contextMenuInteraction:(UIContextMenuInteraction *)interaction
       willEndForConfiguration:(UIContextMenuConfiguration *)configuration
                       animator:(id<UIContextMenuInteractionAnimating>)animator
{
    if (interaction != _rowContextMenuInteraction || configuration != _displayedRowMenu) return;
    _displayedRowMenu = nil;
    _rowDragInteraction.enabled = YES;
    [self onCloseMenu];
}

// A shareable row can start a link drag during the lift, before the menu opens.
- (void)updateRowDragWithURLString:(NSString *)urlString
{
    _rowDragURL = urlString.length ? [NSURL URLWithString:urlString] : nil;
    if (_rowDragURL && !_rowDragInteraction) {
        _rowDragInteraction = [[UIDragInteraction alloc] initWithDelegate:self];
        _rowDragInteraction.allowsSimultaneousRecognitionDuringLift = YES;
        _rowDragInteraction.enabled = (_displayedRowMenu == nil);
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
