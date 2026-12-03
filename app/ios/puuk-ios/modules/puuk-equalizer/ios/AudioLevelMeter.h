#pragma once
#include <stddef.h>

typedef struct {
  float bassLowpass;
  float bassAlpha;
} PUAudioLevelMeter;

typedef struct {
  float rms;
  float bassRms;
} PUAudioLevels;

// Initializes a one-pole ~150 Hz low-pass state for bass RMS extraction.
void PUAudioLevelMeterInit(PUAudioLevelMeter *meter, double sampleRate);
void PUAudioLevelMeterReset(PUAudioLevelMeter *meter);

// Computes full-band RMS and bass-filtered RMS on a mono downmix of float PCM.
// Real-time safe: no allocations, no locks.
PUAudioLevels PUAudioLevelMeterProcessPlanar(PUAudioLevelMeter *meter,
                                             const float *const *channels,
                                             size_t channelCount,
                                             size_t frames);

PUAudioLevels PUAudioLevelMeterProcessInterleaved(PUAudioLevelMeter *meter,
                                                  const float *samples,
                                                  size_t channelCount,
                                                  size_t frames);
