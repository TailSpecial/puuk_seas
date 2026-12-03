#import <AVFoundation/AVFoundation.h>
#include <stdint.h>

NS_ASSUME_NONNULL_BEGIN
@interface PUEqualizerMix : NSObject
- (void)setGains:(NSArray<NSNumber *> *)gains NS_SWIFT_NAME(update(gains:));
- (void)setReverbMix:(NSInteger)percent NS_SWIFT_NAME(update(reverbPercent:));
- (nullable AVAudioMix *)mixForTrack:(AVAssetTrack *)track NS_SWIFT_NAME(makeMix(track:));
@end

#ifdef __cplusplus
extern "C" {
#endif
void PUAudioLevelsRead(float *_Nullable rms, float *_Nullable bassRms, uint64_t *_Nullable sequence);
#ifdef __cplusplus
}
#endif
NS_ASSUME_NONNULL_END
