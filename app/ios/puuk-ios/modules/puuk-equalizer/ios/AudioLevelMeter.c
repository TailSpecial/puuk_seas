#include "AudioLevelMeter.h"
#include <math.h>

static const double kBassCutoffHz = 150.0;
static const double kTwoPi = 6.28318530717958647692;

void PUAudioLevelMeterInit(PUAudioLevelMeter *meter, double sampleRate) {
  if (!meter) return;
  meter->bassLowpass = 0.0f;
  if (sampleRate > 0.0) {
    double alpha = 1.0 - exp(-kTwoPi * kBassCutoffHz / sampleRate);
    if (alpha < 0.0) alpha = 0.0;
    if (alpha > 1.0) alpha = 1.0;
    meter->bassAlpha = (float)alpha;
  } else {
    meter->bassAlpha = 0.02f;
  }
}

void PUAudioLevelMeterReset(PUAudioLevelMeter *meter) {
  if (!meter) return;
  meter->bassLowpass = 0.0f;
}

static inline float sanitizeSample(float x) {
  return isfinite(x) ? x : 0.0f;
}

static inline PUAudioLevels finalizeLevels(PUAudioLevelMeter *meter,
                                           double sumSq,
                                           double bassSumSq,
                                           float lp,
                                           size_t frames) {
  if (!isfinite(lp) || fabsf(lp) < 1e-20f) lp = 0.0f;
  meter->bassLowpass = lp;
  const double invFrames = 1.0 / (double)frames;
  PUAudioLevels out;
  out.rms = (float)sqrt(sumSq * invFrames);
  out.bassRms = (float)sqrt(bassSumSq * invFrames);
  if (!isfinite(out.rms)) out.rms = 0.0f;
  if (!isfinite(out.bassRms)) out.bassRms = 0.0f;
  return out;
}

PUAudioLevels PUAudioLevelMeterProcessPlanar(PUAudioLevelMeter *meter,
                                             const float *const *channels,
                                             size_t channelCount,
                                             size_t frames) {
  PUAudioLevels zero = {0.0f, 0.0f};
  if (!meter || !channels || channelCount == 0 || frames == 0) return zero;

  const float alpha = meter->bassAlpha;
  float lp = meter->bassLowpass;
  double sumSq = 0.0;
  double bassSumSq = 0.0;

  if (channelCount == 1) {
    const float *c0 = channels[0];
    if (!c0) return zero;
    for (size_t i = 0; i < frames; ++i) {
      const float x = sanitizeSample(c0[i]);
      lp += alpha * (x - lp);
      sumSq += (double)x * (double)x;
      bassSumSq += (double)lp * (double)lp;
    }
  } else if (channelCount == 2) {
    const float *c0 = channels[0];
    const float *c1 = channels[1];
    if (!c0 || !c1) return zero;
    for (size_t i = 0; i < frames; ++i) {
      const float x = 0.5f * (sanitizeSample(c0[i]) + sanitizeSample(c1[i]));
      lp += alpha * (x - lp);
      sumSq += (double)x * (double)x;
      bassSumSq += (double)lp * (double)lp;
    }
  } else {
    const float invCh = 1.0f / (float)channelCount;
    for (size_t c = 0; c < channelCount; ++c) {
      if (!channels[c]) return zero;
    }
    for (size_t i = 0; i < frames; ++i) {
      float sum = 0.0f;
      for (size_t c = 0; c < channelCount; ++c) {
        sum += sanitizeSample(channels[c][i]);
      }
      const float x = sum * invCh;
      lp += alpha * (x - lp);
      sumSq += (double)x * (double)x;
      bassSumSq += (double)lp * (double)lp;
    }
  }

  return finalizeLevels(meter, sumSq, bassSumSq, lp, frames);
}

PUAudioLevels PUAudioLevelMeterProcessInterleaved(PUAudioLevelMeter *meter,
                                                  const float *samples,
                                                  size_t channelCount,
                                                  size_t frames) {
  PUAudioLevels zero = {0.0f, 0.0f};
  if (!meter || !samples || channelCount == 0 || frames == 0) return zero;

  const float alpha = meter->bassAlpha;
  float lp = meter->bassLowpass;
  double sumSq = 0.0;
  double bassSumSq = 0.0;

  if (channelCount == 1) {
    for (size_t i = 0; i < frames; ++i) {
      const float x = sanitizeSample(samples[i]);
      lp += alpha * (x - lp);
      sumSq += (double)x * (double)x;
      bassSumSq += (double)lp * (double)lp;
    }
  } else if (channelCount == 2) {
    for (size_t i = 0; i < frames; ++i) {
      const float x = 0.5f * (sanitizeSample(samples[2 * i]) + sanitizeSample(samples[2 * i + 1]));
      lp += alpha * (x - lp);
      sumSq += (double)x * (double)x;
      bassSumSq += (double)lp * (double)lp;
    }
  } else {
    const float invCh = 1.0f / (float)channelCount;
    for (size_t i = 0; i < frames; ++i) {
      const float *frame = samples + i * channelCount;
      float sum = 0.0f;
      for (size_t c = 0; c < channelCount; ++c) {
        sum += sanitizeSample(frame[c]);
      }
      const float x = sum * invCh;
      lp += alpha * (x - lp);
      sumSq += (double)x * (double)x;
      bassSumSq += (double)lp * (double)lp;
    }
  }

  return finalizeLevels(meter, sumSq, bassSumSq, lp, frames);
}
