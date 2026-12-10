#import "PUEqualizerMix.h"
#import "AudioLevelMeter.h"
#import "EqualizerDSP.h"
#import "ReverbDSP.h"
#import <MediaToolbox/MediaToolbox.h>
#include <mach/mach_time.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

// Lock-free snapshot written on the real-time audio render thread and read on
// the main/display thread. Writer is wait-free (relaxed stores + release
// sequence increment); reader retries briefly if a write overlaps.
typedef struct {
  _Atomic(float) rms;
  _Atomic(float) bassRms;
  _Atomic(uint64_t) hostTime;
  _Atomic(uint64_t) sequence;
} PUAudioLevelSnapshot;

static PUAudioLevelSnapshot gAudioLevels;

static inline void publishAudioLevels(PUAudioLevels levels) {
  atomic_store_explicit(&gAudioLevels.rms, levels.rms, memory_order_relaxed);
  atomic_store_explicit(&gAudioLevels.bassRms, levels.bassRms, memory_order_relaxed);
  atomic_store_explicit(&gAudioLevels.hostTime, mach_absolute_time(), memory_order_relaxed);
  atomic_fetch_add_explicit(&gAudioLevels.sequence, 1, memory_order_release);
}

void PUAudioLevelsRead(float *_Nullable rms, float *_Nullable bassRms, uint64_t *_Nullable sequence) {
  float r = 0.0f;
  float b = 0.0f;
  uint64_t seq = 0;
  for (int attempt = 0; attempt < 2; ++attempt) {
    seq = atomic_load_explicit(&gAudioLevels.sequence, memory_order_acquire);
    r = atomic_load_explicit(&gAudioLevels.rms, memory_order_relaxed);
    b = atomic_load_explicit(&gAudioLevels.bassRms, memory_order_relaxed);
    if (seq == atomic_load_explicit(&gAudioLevels.sequence, memory_order_acquire)) {
      break;
    }
  }
  if (rms) *rms = r;
  if (bassRms) *bassRms = b;
  if (sequence) *sequence = seq;
}

// One atomic word publishes the seven gains together. The render thread owns
// its filter histories and never calls Swift, JavaScript, or a lock.
typedef struct {
  void *owner;
  atomic_uint_fast64_t *settings;
  atomic_uint *reverbPercent;
  PUReverb **reverbs;
  uint64_t applied;
  double rate;
  UInt32 channels;
  size_t fade;
  bool reverbSeen;
  PUEQCurve curve, previous;
  PUEQDelay *delays, *previousDelays;
  PUAudioLevelMeter meter;
} TapState;

@implementation PUEqualizerMix {
  atomic_uint_fast64_t _settings;
  atomic_uint _reverbPercent;
}

- (instancetype)init {
  self = [super init];
  if (self) {
    uint64_t flat = 0;
    for (unsigned i = 0; i < PU_EQ_BANDS; ++i) flat |= (uint64_t)12 << (5 * i);
    atomic_init(&_settings, flat);
    atomic_init(&_reverbPercent, 0);
  }
  return self;
}

- (void)setReverbMix:(NSInteger)percent {
  atomic_store_explicit(&_reverbPercent, (unsigned)MAX(0, MIN(100, percent)), memory_order_relaxed);
}

- (void)setGains:(NSArray<NSNumber *> *)gains {
  if (gains.count != PU_EQ_BANDS) return;
  uint64_t packed = 0;
  for (unsigned i = 0; i < PU_EQ_BANDS; ++i) {
    NSInteger db = MAX(-12, MIN(12, gains[i].integerValue));
    packed |= (uint64_t)(db + 12) << (5 * i);
  }
  atomic_store_explicit(&_settings, packed, memory_order_relaxed);
}

static void initialize(MTAudioProcessingTapRef tap, void *client, void **storage) {
  TapState *state = calloc(1, sizeof(TapState));
  *storage = state;
  if (!state) return;
  PUEqualizerMix *mix = (__bridge PUEqualizerMix *)client;
  state->owner = (__bridge_retained void *)mix;
  state->settings = &mix->_settings;
  state->reverbPercent = &mix->_reverbPercent;
}

static void unprepare(MTAudioProcessingTapRef tap) {
  TapState *s = MTAudioProcessingTapGetStorage(tap);
  if (!s) return;
  if (s->reverbs) {
    for (UInt32 c = 0; c < s->channels; ++c) PUReverbDestroy(s->reverbs[c]);
    free(s->reverbs);
    s->reverbs = NULL;
  }
  free(s->delays);
  free(s->previousDelays);
  s->delays = s->previousDelays = NULL;
}

static void finalize(MTAudioProcessingTapRef tap) {
  TapState *s = MTAudioProcessingTapGetStorage(tap);
  if (!s) return;
  unprepare(tap);
  CFRelease(s->owner);
  free(s);
}

static void prepare(MTAudioProcessingTapRef tap, CMItemCount maxFrames,
                    const AudioStreamBasicDescription *format) {
  TapState *s = MTAudioProcessingTapGetStorage(tap);
  if (!s) return;
  unprepare(tap);
  if (format->mFormatID != kAudioFormatLinearPCM ||
      !(format->mFormatFlags & kAudioFormatFlagIsFloat) || format->mBitsPerChannel != 32 ||
      !format->mChannelsPerFrame || format->mSampleRate <= 0) return;
  s->channels = format->mChannelsPerFrame;
  s->rate = format->mSampleRate;
  s->reverbs = calloc(s->channels, sizeof(*s->reverbs));
  if (s->reverbs) {
    for (UInt32 c = 0; c < s->channels; ++c) s->reverbs[c] = PUReverbCreate(s->rate, c);
  }
  s->delays = calloc(s->channels, PU_EQ_BANDS * sizeof(PUEQDelay));
  s->previousDelays = calloc(s->channels, PU_EQ_BANDS * sizeof(PUEQDelay));
  s->applied = UINT64_MAX;
  s->fade = 0;
  s->reverbSeen = false;
  s->curve = (PUEQCurve){.preamp = 1};
  s->previous = s->curve;
  PUAudioLevelMeterInit(&s->meter, s->rate);
}

static inline void measureAudioBuffers(TapState *s, const AudioBufferList *buffers, size_t frames) {
  if (!buffers || buffers->mNumberBuffers == 0 || frames == 0) return;
  if (buffers->mNumberBuffers == 1) {
    AudioBuffer b = buffers->mBuffers[0];
    if (!b.mData || b.mNumberChannels == 0) return;
    size_t count = MIN(frames, b.mDataByteSize / sizeof(float) / b.mNumberChannels);
    if (count == 0) return;
    PUAudioLevels levels = PUAudioLevelMeterProcessInterleaved(
        &s->meter, (const float *)b.mData, b.mNumberChannels, count);
    publishAudioLevels(levels);
    return;
  }
  enum { kMaxPlanarChannels = 8 };
  const float *ptrs[kMaxPlanarChannels];
  size_t chCount = 0;
  size_t count = frames;
  for (UInt32 i = 0; i < buffers->mNumberBuffers && chCount < kMaxPlanarChannels; ++i) {
    AudioBuffer b = buffers->mBuffers[i];
    if (!b.mData || b.mNumberChannels == 0) return;
    size_t bFrames = b.mDataByteSize / sizeof(float) / b.mNumberChannels;
    if (bFrames < count) count = bFrames;
    if (b.mNumberChannels == 1) {
      ptrs[chCount++] = (const float *)b.mData;
    } else {
      if (count == 0) return;
      PUAudioLevels levels = PUAudioLevelMeterProcessInterleaved(
          &s->meter, (const float *)b.mData, b.mNumberChannels, count);
      publishAudioLevels(levels);
      return;
    }
  }
  if (chCount == 0 || count == 0) return;
  PUAudioLevels levels = PUAudioLevelMeterProcessPlanar(&s->meter, ptrs, chCount, count);
  publishAudioLevels(levels);
}

static void process(MTAudioProcessingTapRef tap, CMItemCount requested,
                    MTAudioProcessingTapFlags flags, AudioBufferList *buffers,
                    CMItemCount *frames, MTAudioProcessingTapFlags *outFlags) {
  OSStatus status = MTAudioProcessingTapGetSourceAudio(tap, requested, buffers, outFlags, NULL, frames);
  TapState *s = MTAudioProcessingTapGetStorage(tap);
  if (status || *frames <= 0 || !s || !s->delays || !s->previousDelays) return;
  const bool startOfStream = ((flags | *outFlags) & kMTAudioProcessingTapFlag_StartOfStream) != 0;
  if (startOfStream) PUAudioLevelMeterReset(&s->meter);

  uint64_t packed = atomic_load_explicit(s->settings, memory_order_relaxed);
  if (s->applied != packed) {
    int gains[PU_EQ_BANDS];
    for (int i = 0; i < PU_EQ_BANDS; ++i) gains[i] = (int)((packed >> (5*i)) & 31) - 12;
    PUEQCurve nextCurve = PUEQMakeCurve(gains, s->rate);
    s->previous = s->curve;
    s->curve = nextCurve;
    if (s->previous.activeCount == 0 && s->curve.activeCount == 0) {
      s->fade = 0;
    } else {
      memcpy(s->previousDelays, s->delays, s->channels * PU_EQ_BANDS * sizeof(PUEQDelay));
      memset(s->delays, 0, s->channels * PU_EQ_BANDS * sizeof(PUEQDelay));
      s->fade = PU_EQ_FADE;
    }
    s->applied = packed;
  }

  unsigned reverbPercent = atomic_load_explicit(s->reverbPercent, memory_order_relaxed);
  if (reverbPercent > 0) s->reverbSeen = true;
  const bool eqActive = s->curve.activeCount > 0 || s->fade > 0;
  const bool reverbActive = (s->reverbs != NULL) && (reverbPercent > 0 || s->reverbSeen);

  if (eqActive || reverbActive) {
    UInt32 channel = 0;
    for (UInt32 i = 0; i < buffers->mNumberBuffers; ++i) {
      AudioBuffer b = buffers->mBuffers[i];
      if (!b.mData || !b.mNumberChannels || channel + b.mNumberChannels > s->channels) return;
      size_t count = MIN((size_t)*frames, b.mDataByteSize / sizeof(float) / b.mNumberChannels);
      for (UInt32 c = 0; c < b.mNumberChannels; ++c, ++channel) {
        if (eqActive) {
          PUEQProcess((float *)b.mData + c, count, b.mNumberChannels, &s->curve,
                      s->delays + channel * PU_EQ_BANDS, &s->previous,
                      s->previousDelays + channel * PU_EQ_BANDS, s->fade);
        }
        if (reverbActive) {
          PUReverb *reverb = s->reverbs[channel];
          if (startOfStream) PUReverbReset(reverb);
          PUReverbProcess(reverb, (float *)b.mData + c, count, b.mNumberChannels, reverbPercent);
        }
      }
    }
    if (startOfStream && reverbPercent == 0) s->reverbSeen = false;
  }
  s->fade = s->fade > (size_t)*frames ? s->fade - (size_t)*frames : 0;

  measureAudioBuffers(s, buffers, (size_t)*frames);
}

- (AVAudioMix *)mixForTrack:(AVAssetTrack *)track {
  MTAudioProcessingTapCallbacks callbacks = {kMTAudioProcessingTapCallbacksVersion_0,
    (__bridge void *)self, initialize, finalize, prepare, unprepare, process};
  MTAudioProcessingTapRef tap = NULL;
  if (MTAudioProcessingTapCreate(NULL, &callbacks, kMTAudioProcessingTapCreationFlag_PostEffects, &tap) != noErr)
    return nil;
  AVMutableAudioMixInputParameters *input = [AVMutableAudioMixInputParameters audioMixInputParametersWithTrack:track];
  input.audioTapProcessor = tap;
  CFRelease(tap);
  AVMutableAudioMix *mix = [AVMutableAudioMix audioMix];
  mix.inputParameters = @[input];
  return mix;
}
@end
