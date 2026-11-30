#import "PuukHoldMenu.h"
#import "PuukMenuMovement.h"

@interface PuukHoldMenu () <UITableViewDataSource, UITableViewDelegate, UIGestureRecognizerDelegate,
                            UIDragInteractionDelegate, UIDropInteractionDelegate>
@end

static UIMenuElementAttributes PuukActionAttributes(UIMenuElement *item)
{
    return [item isKindOfClass:UIAction.class] ? ((UIAction *)item).attributes : (UIMenuElementAttributes)0;
}

@implementation PuukHoldMenu {
    __weak UIView *_row;
    __weak UIButton *_button;
    UIViewController *(^_makePreview)(void);
    void (^_opened)(void);
    void (^_closed)(void);
    UILongPressGestureRecognizer *_hold;
    UIDragInteraction *_sourceDrag;
    __weak id<UIDragSession> _session;
    BOOL _dragBegan;
    BOOL _handledRelease;
    BOOL _exporting;
    CGPoint _origin;
    UIView *_overlay;
    UIViewController *_preview;
    UITableView *_table;
    NSMutableArray<UIMenu *> *_menus;
    NSArray<UIMenuElement *> *_items;
    NSIndexPath *_hovered;
}

- (instancetype)initWithRow:(UIView *)row button:(UIButton *)button
                    preview:(UIViewController *(^)(void))preview
                     opened:(void (^)(void))opened closed:(void (^)(void))closed
{
    if ((self = [super init])) {
        _row = row;
        _button = button;
        _makePreview = [preview copy];
        _opened = [opened copy];
        _closed = [closed copy];
        _hold = [[UILongPressGestureRecognizer alloc] initWithTarget:self action:@selector(held:)];
        _hold.minimumPressDuration = 0.45;
        _hold.delegate = self;
        [row addGestureRecognizer:_hold];
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(resigningActive:)
            name:UISceneWillDeactivateNotification object:nil];
    }
    return self;
}

- (void)setDragURL:(NSURL *)dragURL
{
    if (_dragURL == dragURL || [_dragURL isEqual:dragURL]) return;
    [self dismiss];
    _session = nil;
    _exporting = NO;
    _dragBegan = NO;
    _dragURL = [dragURL copy];
    if (_sourceDrag) [_row removeInteraction:_sourceDrag];
    _sourceDrag = nil;
    if (_dragURL) {
        _sourceDrag = [[UIDragInteraction alloc] initWithDelegate:self];
        _sourceDrag.enabled = YES;
        [_row addInteraction:_sourceDrag];
    }
}

- (void)detach
{
    [self dismiss];
    _session = nil;
    _exporting = NO;
    _dragBegan = NO;
    [_row removeGestureRecognizer:_hold];
    if (_sourceDrag) [_row removeInteraction:_sourceDrag];
    [NSNotificationCenter.defaultCenter removeObserver:self];
}

- (void)resigningActive:(NSNotification *)note
{
    if (!_exporting && note.object == _row.window.windowScene) [self dismiss];
}

- (void)dismiss
{
    if (!_overlay) return;
    [_overlay removeFromSuperview];
    _overlay = nil;
    _preview = nil;
    _table = nil;
    _menus = nil;
    _items = nil;
    _hovered = nil;
    _closed();
}

- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture
    shouldRecognizeSimultaneouslyWithGestureRecognizer:(UIGestureRecognizer *)other
{
    if ([other.view isKindOfClass:UIScrollView.class] &&
        other == ((UIScrollView *)other.view).panGestureRecognizer) return NO;
    return YES;
}

- (BOOL)gestureRecognizerShouldBegin:(UIGestureRecognizer *)gesture
{
    // A list taller than the viewport retains its native scrolling and tap selection.
    return gesture.view != _table || !_table.scrollEnabled;
}

- (void)slideInMenu:(UILongPressGestureRecognizer *)gesture
{
    CGPoint point = [gesture locationInView:_table];
    NSIndexPath *index = [_table indexPathForRowAtPoint:point];
    if (gesture.state == UIGestureRecognizerStateCancelled) index = nil;
    [self highlight:index];
    if (gesture.state == UIGestureRecognizerStateEnded && _hovered) [self activate:_hovered];
}

- (void)held:(UILongPressGestureRecognizer *)gesture
{
    CGPoint point = [gesture locationInView:_row.window];
    switch (gesture.state) {
        case UIGestureRecognizerStateBegan:
            if (!_exporting) [self showAt:point];
            break;
        case UIGestureRecognizerStateChanged:
            [self track:point];
            break;
        case UIGestureRecognizerStateEnded:
            [self finishAt:point];
            break;
        default:
            break;
    }
}

- (void)showAt:(CGPoint)point
{
    UIWindow *window = _row.window;
    UIMenu *menu = _button.menu;
    if (_overlay || !window || !menu.children.count) return;
    _origin = point;
    _handledRelease = NO;
    _preview = _makePreview();
    _menus = [NSMutableArray arrayWithObject:menu];
    _overlay = [[UIView alloc] initWithFrame:window.bounds];
    _overlay.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    _overlay.overrideUserInterfaceStyle = _button.overrideUserInterfaceStyle;
    _overlay.accessibilityViewIsModal = YES;
    _overlay.backgroundColor = [UIColor colorWithWhite:0 alpha:0.55];
    UIButton *backdrop = [[UIButton alloc] initWithFrame:_overlay.bounds];
    backdrop.autoresizingMask = _overlay.autoresizingMask;
    backdrop.isAccessibilityElement = NO;
    [backdrop addTarget:self action:@selector(dismiss) forControlEvents:UIControlEventTouchUpInside];
    [_overlay addSubview:backdrop];
    [_overlay addSubview:_preview.view];
    if (_dragURL) {
        UIDragInteraction *cardDrag = [[UIDragInteraction alloc] initWithDelegate:self];
        cardDrag.enabled = YES;
        [_preview.view addInteraction:cardDrag];
    }

    _table = [[UITableView alloc] initWithFrame:CGRectZero style:UITableViewStylePlain];
    _table.backgroundColor = UIColor.clearColor;
    _table.backgroundView = [[UIVisualEffectView alloc] initWithEffect:
        [UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemThickMaterialDark]];
    _table.layer.cornerRadius = 20;
    _table.layer.cornerCurve = kCACornerCurveContinuous;
    _table.clipsToBounds = YES;
    _table.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    _table.separatorInset = UIEdgeInsetsMake(0, 14, 0, 14);
    _table.dataSource = self;
    _table.delegate = self;
    UILongPressGestureRecognizer *slide = [[UILongPressGestureRecognizer alloc] initWithTarget:self action:@selector(slideInMenu:)];
    slide.minimumPressDuration = 0;
    slide.delegate = self;
    [_table addGestureRecognizer:slide];
    [_overlay addSubview:_table];
    [_overlay addInteraction:[[UIDropInteraction alloc] initWithDelegate:self]];
    [window addSubview:_overlay];
    [self displayMenu];
    _opened();
    UIAccessibilityPostNotification(UIAccessibilityScreenChangedNotification, _table);
    [[[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleLight] impactOccurred];
}

- (void)displayMenu
{
    NSMutableArray *visible = [NSMutableArray array];
    for (UIMenuElement *item in _menus.lastObject.children) {
        if (PuukActionAttributes(item) & UIMenuElementAttributesHidden) continue;
        [visible addObject:item];
    }
    _items = visible;
    _hovered = nil;
    [_table reloadData];

    CGRect safe = UIEdgeInsetsInsetRect(_overlay.bounds, _overlay.safeAreaInsets);
    safe = CGRectInset(safe, 12, 8);
    CGFloat width = MIN(CGRectGetWidth(safe), _preview.preferredContentSize.width);
    CGFloat cardHeight = MIN(_preview.preferredContentSize.height, CGRectGetHeight(safe) * 0.4);
    CGFloat listWidth = MIN(width, 262);
    CGFloat listHeight = 0;
    for (NSInteger i = 0; i < [self tableView:_table numberOfRowsInSection:0]; i++) {
        listHeight += [self tableView:_table heightForRowAtIndexPath:[NSIndexPath indexPathForRow:i inSection:0]];
    }
    CGFloat height = MIN(listHeight, CGRectGetHeight(safe) - cardHeight - 8);
    CGFloat x = MAX(CGRectGetMinX(safe), MIN(CGRectGetMinX([_row convertRect:_row.bounds toView:_overlay]),
                                             CGRectGetMaxX(safe) - width));
    CGFloat y = MAX(CGRectGetMinY(safe), MIN(_origin.y - cardHeight / 2,
                                            CGRectGetMaxY(safe) - cardHeight - 8 - height));
    _preview.view.frame = CGRectMake(x, y, width, cardHeight);
    _table.frame = CGRectMake(x, y + cardHeight + 8, listWidth, height);
    _table.scrollEnabled = height < listHeight;
    [_table setContentOffset:CGPointZero];
    [_table layoutIfNeeded];
}

- (NSInteger)tableView:(UITableView *)table numberOfRowsInSection:(NSInteger)section
{
    return _items.count + (_menus.count > 1 ? 1 : 0);
}

// The first row of a submenu returns to its parent.
- (UIMenuElement *)itemAt:(NSIndexPath *)index
{
    NSInteger i = index.row - (_menus.count > 1 ? 1 : 0);
    return i < 0 ? nil : _items[i];
}

- (CGFloat)tableView:(UITableView *)table heightForRowAtIndexPath:(NSIndexPath *)index
{
    UIMenuElement *item = [self itemAt:index];
    CGFloat height = item.subtitle.length ? 62 : 46;
    return [[UIFontMetrics metricsForTextStyle:UIFontTextStyleBody] scaledValueForValue:height];
}

- (UITableViewCell *)tableView:(UITableView *)table cellForRowAtIndexPath:(NSIndexPath *)index
{
    UITableViewCell *cell = [table dequeueReusableCellWithIdentifier:@"action"];
    if (!cell) cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:@"action"];
    UIMenuElement *item = [self itemAt:index];
    UIListContentConfiguration *content = [UIListContentConfiguration subtitleCellConfiguration];
    content.text = item ? item.title : _menus.lastObject.title;
    content.secondaryText = item.subtitle;
    content.image = item ? item.image : [UIImage systemImageNamed:@"chevron.backward"];
    UIColor *color = PuukActionAttributes(item) & UIMenuElementAttributesDestructive ? UIColor.systemRedColor : UIColor.labelColor;
    if (PuukActionAttributes(item) & UIMenuElementAttributesDisabled) color = UIColor.tertiaryLabelColor;
    content.textProperties.color = color;
    content.imageProperties.tintColor = color;
    content.imageProperties.reservedLayoutSize = CGSizeMake(22, 22);
    content.imageToTextPadding = 10;
    cell.contentConfiguration = content;
    cell.backgroundColor = UIColor.clearColor;
    cell.accessoryType = [item isKindOfClass:UIMenu.class] ? UITableViewCellAccessoryDisclosureIndicator : UITableViewCellAccessoryNone;
    cell.accessibilityTraits = UIAccessibilityTraitButton;
    if (PuukActionAttributes(item) & UIMenuElementAttributesDisabled) cell.accessibilityTraits |= UIAccessibilityTraitNotEnabled;
    return cell;
}

- (void)tableView:(UITableView *)table didSelectRowAtIndexPath:(NSIndexPath *)index
{
    [self activate:index];
}

- (void)activate:(NSIndexPath *)index
{
    UIMenuElement *item = [self itemAt:index];
    if (PuukActionAttributes(item) & UIMenuElementAttributesDisabled) return;
    if (!item || [item isKindOfClass:UIMenu.class]) {
        if (item) [_menus addObject:(UIMenu *)item];
        else [_menus removeLastObject];
        [self displayMenu];
    } else if ([item isKindOfClass:UIAction.class]) {
        UIAction *action = (UIAction *)item;
        UIButton *button = _button;
        [self dismiss];
        [button sendAction:action];
    }
}

- (void)track:(CGPoint)point
{
    if (!_overlay || _exporting) return;
    CGPoint local = [_table convertPoint:point fromView:_row.window];
    NSIndexPath *index = [_table pointInside:local withEvent:nil] ? [_table indexPathForRowAtPoint:local] : nil;
    CGRect frame = _table.frame;
    auto movement = PuukRouteMenuMovement(point.x - _origin.x, point.y - _origin.y, point.x, point.y,
                                          CGRectGetMinX(frame), CGRectGetMaxX(frame), CGRectGetMaxY(frame),
                                          index != nil, _dragBegan);
    if (movement == PuukMenuMovement::drag) {
        _exporting = YES;
        UIView *card = [_preview.view snapshotViewAfterScreenUpdates:NO];
        for (UIDragItem *item in _session.items) {
            item.previewProvider = ^UIDragPreview *{ return [[UIDragPreview alloc] initWithView:card]; };
        }
        // Keep the source attached if the drag started on an already-open preview.
        _overlay.alpha = 0;
        _overlay.userInteractionEnabled = NO;
        return;
    }
    [self highlight:movement == PuukMenuMovement::select ? index : nil];
}

// UIKit can report one release through both the long press and the local drop.
- (void)finishAt:(CGPoint)point
{
    if (!_overlay || _exporting || _handledRelease) return;
    [self track:point];
    if (!_hovered || _exporting) return;
    _handledRelease = YES;
    [self activate:_hovered];
}

- (void)highlight:(NSIndexPath *)index
{
    if (index && (PuukActionAttributes([self itemAt:index]) & UIMenuElementAttributesDisabled)) index = nil;
    if (_hovered == index || [_hovered isEqual:index]) return;
    if (_hovered) [_table deselectRowAtIndexPath:_hovered animated:NO];
    _hovered = index;
    if (index) [_table selectRowAtIndexPath:index animated:NO scrollPosition:UITableViewScrollPositionNone];
}

- (NSArray<UIDragItem *> *)dragInteraction:(UIDragInteraction *)interaction
                  itemsForBeginningSession:(id<UIDragSession>)session
{
    NSURL *url = _dragURL;
    if (!url || (_session && _session != session && _dragBegan)) return @[];
    _session = session;
    _origin = [session locationInView:_row.window];
    _handledRelease = NO;
    _dragBegan = NO;
    _exporting = NO;
    NSItemProvider *provider = [[NSItemProvider alloc] initWithObject:url];
    [provider registerObject:url.absoluteString visibility:NSItemProviderRepresentationVisibilityAll];
    UIDragItem *item = [[UIDragItem alloc] initWithItemProvider:provider];
    item.previewProvider = ^UIDragPreview *{ return nil; };
    return @[item];
}

- (UITargetedDragPreview *)dragInteraction:(UIDragInteraction *)interaction
                    previewForLiftingItem:(UIDragItem *)item session:(id<UIDragSession>)session
{
    return nil;
}

- (void)dragInteraction:(UIDragInteraction *)interaction willAnimateLiftWithAnimator:(id<UIDragAnimating>)animator
                session:(id<UIDragSession>)session
{
    if (session == _session) [self showAt:_origin];
}

- (void)dragInteraction:(UIDragInteraction *)interaction sessionWillBegin:(id<UIDragSession>)session
{
    if (session != _session) return;
    _dragBegan = YES;
    [self showAt:_origin];
    [self track:[session locationInView:_row.window]];
}

- (void)dragInteraction:(UIDragInteraction *)interaction sessionDidMove:(id<UIDragSession>)session
{
    if (session == _session) [self track:[session locationInView:_row.window]];
}

- (BOOL)dragInteraction:(UIDragInteraction *)interaction sessionAllowsMoveOperation:(id<UIDragSession>)session
{
    return NO;
}

- (void)dragInteraction:(UIDragInteraction *)interaction session:(id<UIDragSession>)session
    didEndWithOperation:(UIDropOperation)operation
{
    if (session != _session) return;
    if (_exporting) [self dismiss];
    _session = nil;
    _exporting = NO;
    _dragBegan = NO;
}

- (BOOL)dropInteraction:(UIDropInteraction *)interaction canHandleSession:(id<UIDropSession>)session
{
    return _session && session.localDragSession == _session && !_exporting;
}

- (UIDropProposal *)dropInteraction:(UIDropInteraction *)interaction sessionDidUpdate:(id<UIDropSession>)session
{
    [self track:[session locationInView:_row.window]];
    return [[UIDropProposal alloc] initWithDropOperation:_hovered && !_exporting ? UIDropOperationCopy : UIDropOperationCancel];
}

- (void)dropInteraction:(UIDropInteraction *)interaction performDrop:(id<UIDropSession>)session
{
    [self finishAt:[session locationInView:_row.window]];
}
@end
