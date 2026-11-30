// Included inside the Fabric MenuView implementation.
- (void)updateRowMenu:(const MenuViewProps &)props
{
    if (!props.shouldOpenOnLongPress) {
        [_heldMenu detach];
        _heldMenu = nil;
    } else if (!_heldMenu) {
        __weak MenuView *weakSelf = self;
        _heldMenu = [[PuukHoldMenu alloc] initWithRow:self button:(UIButton *)_view preview:^UIViewController *{
            MenuView *row = weakSelf;
            if (!row) return nil;
            const auto &current = *std::static_pointer_cast<MenuViewProps const>(row->_props);
            const auto &preview = current.puukPreview;
            return PuukCreateMenuPreview(@(preview.title.c_str()), @(preview.subtitle.c_str()),
                                         @(preview.detail.c_str()), @(preview.symbol.c_str()),
                                         PuukFindMenuArtwork(row), CGRectGetWidth(row.window.bounds));
        } opened:^{ [weakSelf onOpenMenu]; } closed:^{ [weakSelf onCloseMenu]; }];
    }
    _heldMenu.dragURL = props.puukDragUrl.empty() ? nil : [NSURL URLWithString:@(props.puukDragUrl.c_str())];
    _view.userInteractionEnabled = !props.shouldOpenOnLongPress;
    self.overrideUserInterfaceStyle = _heldMenu ? _view.overrideUserInterfaceStyle : UIUserInterfaceStyleUnspecified;
}

- (void)didMoveToWindow
{
    [super didMoveToWindow];
    if (!self.window) [_heldMenu dismiss];
}

- (void)prepareForRecycle
{
    [_heldMenu detach];
    _heldMenu = nil;
    [super prepareForRecycle];
}
