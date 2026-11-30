#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface PuukHoldMenu : NSObject
- (instancetype)initWithRow:(UIView *)row
                     button:(UIButton *)button
                    preview:(UIViewController *(^)(void))preview
                     opened:(void (^)(void))opened
                     closed:(void (^)(void))closed;
@property (nonatomic, copy, nullable) NSURL *dragURL;
- (void)dismiss;
- (void)detach;
@end

NS_ASSUME_NONNULL_END
