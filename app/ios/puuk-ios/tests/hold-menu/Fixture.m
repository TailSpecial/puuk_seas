#import <UIKit/UIKit.h>
#import "PuukHoldMenu.h"

@interface Scene : UIResponder <UIWindowSceneDelegate>
@property (nonatomic, strong) UIWindow *window;
@property (nonatomic, strong) PuukHoldMenu *hold;
@end

@implementation Scene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options
{
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    UIViewController *controller = [UIViewController new];
    self.window.rootViewController = controller;
    [self.window makeKeyAndVisible];
    UIView *root = controller.view;
    root.backgroundColor = UIColor.systemBackgroundColor;
    UILabel *row = [[UILabel alloc] initWithFrame:CGRectMake(16, 180, root.bounds.size.width - 32, 58)];
    row.text = @"Track";
    row.accessibilityIdentifier = @"track-row";
    row.isAccessibilityElement = YES;
    row.userInteractionEnabled = YES;
    [root addSubview:row];
    UILabel *result = [[UILabel alloc] initWithFrame:CGRectMake(16, 72, 300, 60)];
    result.accessibilityIdentifier = @"result";
    result.text = @"Ready";
    [root addSubview:result];
    UITextField *field = [[UITextField alloc] initWithFrame:CGRectMake(12, root.bounds.size.height - 140,
                                                                     root.bounds.size.width - 24, 60)];
    field.accessibilityIdentifier = @"target";
    field.borderStyle = UITextBorderStyleRoundedRect;
    [root addSubview:field];
    UIButton *button = [UIButton new];
    [row addSubview:button];
    NSMutableArray *actions = [NSMutableArray array];
    for (NSString *title in @[@"Share", @"Queue", @"Edit", @"Album", @"Artist"]) {
        [actions addObject:[UIAction actionWithTitle:title image:nil identifier:nil handler:^(UIAction *action) {
            result.text = action.title;
        }]];
    }
    button.menu = [UIMenu menuWithChildren:actions];
    self.hold = [[PuukHoldMenu alloc] initWithRow:row button:button preview:^UIViewController *{
        UIViewController *preview = [UIViewController new];
        preview.preferredContentSize = CGSizeMake(360, 104);
        preview.view.backgroundColor = UIColor.darkGrayColor;
        return preview;
    } opened:^{} closed:^{}];
    self.hold.dragURL = [NSURL URLWithString:@"https://web.puuk.fun/track/12345678-1234-4234-8234-123456789abc"];
}
@end

@interface App : UIResponder <UIApplicationDelegate>
@end
@implementation App
- (UISceneConfiguration *)application:(UIApplication *)application
      configurationForConnectingSceneSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options
{
    UISceneConfiguration *config = [[UISceneConfiguration alloc] initWithName:nil sessionRole:session.role];
    config.delegateClass = Scene.class;
    return config;
}
@end

int main(int argc, char **argv)
{
    @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(App.class)); }
}
