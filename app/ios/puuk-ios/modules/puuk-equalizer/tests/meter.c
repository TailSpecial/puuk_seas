// Compile with the same level-meter source as the iOS target.
#include "../ios/AudioLevelMeter.h"
#include <assert.h>
#include <math.h>
#include <string.h>

static const double kTwoPi = 6.28318530717958647692;

static PUAudioLevels measureSinePlanar(double rate, double freqHz, float amp) {
  PUAudioLevelMeter meter;
  PUAudioLevelMeterInit(&meter, rate);
  enum { settleBlock = 512, measureBlock = 4800 };
  float left[measureBlock], right[measureBlock];
  const float *channels[2] = {left, right};
  size_t offset = 0;
  // Settle the 150 Hz one-pole low-pass for 0.5 s in realistic 512-frame chunks.
  for (; offset < (size_t)(rate / 2); offset += settleBlock) {
    for (size_t i = 0; i < settleBlock; ++i) {
      float s = amp * (float)sin(kTwoPi * freqHz * (double)(offset + i) / rate);
      left[i] = s;
      right[i] = s;
    }
    (void)PUAudioLevelMeterProcessPlanar(&meter, channels, 2, settleBlock);
  }
  // Measure over 0.1 s (exact integer cycles for 60 Hz and 2000 Hz at 48 kHz).
  for (size_t i = 0; i < measureBlock; ++i) {
    float s = amp * (float)sin(kTwoPi * freqHz * (double)(offset + i) / rate);
    left[i] = s;
    right[i] = s;
  }
  return PUAudioLevelMeterProcessPlanar(&meter, channels, 2, measureBlock);
}

int main(void) {
  const double rate = 48000.0;
  const float amp = 0.5f;
  const float expectedRms = amp / sqrtf(2.0f);

  // 60 Hz kick fundamental: full-band RMS = amp/sqrt(2), bass LPF passes > 85%.
  PUAudioLevels bass = measureSinePlanar(rate, 60.0, amp);
  assert(fabsf(bass.rms - expectedRms) < 0.01f);
  assert(bass.bassRms > expectedRms * 0.85f);
  assert(bass.bassRms <= expectedRms * 1.02f);

  // 2000 Hz mid/high tone: full-band RMS = amp/sqrt(2), bass LPF attenuates heavily.
  PUAudioLevels high = measureSinePlanar(rate, 2000.0, amp);
  assert(fabsf(high.rms - expectedRms) < 0.01f);
  assert(high.bassRms < expectedRms * 0.12f);

  // Interleaved stereo matches planar mono downmix identically.
  PUAudioLevelMeter planarMeter, interleavedMeter;
  PUAudioLevelMeterInit(&planarMeter, rate);
  PUAudioLevelMeterInit(&interleavedMeter, rate);
  enum { n = 256 };
  float l[n], r[n], inter[2 * n];
  for (size_t i = 0; i < n; ++i) {
    l[i] = 0.4f * (float)sin(kTwoPi * 90.0 * (double)i / rate);
    r[i] = 0.2f * (float)sin(kTwoPi * 90.0 * (double)i / rate);
    inter[2 * i] = l[i];
    inter[2 * i + 1] = r[i];
  }
  const float *ch[2] = {l, r};
  PUAudioLevels pRes = PUAudioLevelMeterProcessPlanar(&planarMeter, ch, 2, n);
  PUAudioLevels iRes = PUAudioLevelMeterProcessInterleaved(&interleavedMeter, inter, 2, n);
  assert(fabsf(pRes.rms - iRes.rms) < 1e-6f);
  assert(fabsf(pRes.bassRms - iRes.bassRms) < 1e-6f);

  // Silence and non-finite input remain finite and decay cleanly on reset.
  float bad[8] = {NAN, INFINITY, -INFINITY, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f};
  PUAudioLevelMeterReset(&interleavedMeter);
  PUAudioLevels safe = PUAudioLevelMeterProcessInterleaved(&interleavedMeter, bad, 1, 8);
  assert(isfinite(safe.rms) && safe.rms == 0.0f);
  assert(isfinite(safe.bassRms) && safe.bassRms == 0.0f);

  return 0;
}
