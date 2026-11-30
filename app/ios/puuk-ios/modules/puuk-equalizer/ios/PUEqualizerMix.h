#import <AVFoundation/AVFoundation.h>

NS_ASSUME_NONNULL_BEGIN
@interface PUEqualizerMix : NSObject
- (void)setGains:(NSArray<NSNumber *> *)gains NS_SWIFT_NAME(update(gains:));
- (void)setReverbMix:(NSInteger)percent NS_SWIFT_NAME(update(reverbPercent:));
- (nullable AVAudioMix *)mixForTrack:(AVAssetTrack *)track NS_SWIFT_NAME(makeMix(track:));
@end
NS_ASSUME_NONNULL_END
