#include "../ios/ReverbDSP.h"
#include <assert.h>
#include <math.h>
#include <string.h>

static double impulseTail(unsigned rate, unsigned percent, unsigned channel) {
  PUReverb *reverb = PUReverbCreate(rate, channel);
  assert(reverb);
  enum { block = 128 };
  double early = 0, late = 0;
  for (unsigned start = 0; start < rate * 2; start += block) {
    float stereo[block * 2];
    for (unsigned i = 0; i < block; ++i) {
      stereo[i * 2] = start + i == 1024 ? .5f : 0;
      stereo[i * 2 + 1] = -.375f;
    }
    PUReverbProcess(reverb, stereo, block, 2, percent);
    for (unsigned i = 0; i < block; ++i) {
      const float sample = stereo[i * 2];
      assert(isfinite(sample) && fabsf(sample) <= 1);
      assert(stereo[i * 2 + 1] == -.375f);
      if (start + i == 1024) {
        assert(fabsf(sample - .5f * (1 - percent / 100.f)) < 1e-6f);
      } else if (start < rate / 2) {
        early += sample * sample;
      } else if (start >= rate) {
        late += sample * sample;
      }
    }
  }
  assert(late <= early * .001);
  PUReverbDestroy(reverb);
  return early;
}

int main(void) {
  const unsigned rates[] = {44100, 48000, 96000};
  for (size_t i = 0; i < sizeof rates / sizeof rates[0]; ++i) {
    for (unsigned channel = 0; channel < 2; ++channel) {
      assert(impulseTail(rates[i], 0, channel) == 0);
      double half = impulseTail(rates[i], 50, channel);
      double full = impulseTail(rates[i], 100, channel);
      assert(half > 0 && fabs(full - 4 * half) < 1e-6);
    }
  }

  PUReverb *r = PUReverbCreate(48000, 0);
  assert(r);
  float buffer[512] = {1};
  PUReverbProcess(r, buffer, 512, 1, 100);
  memset(buffer, 0, sizeof buffer);
  PUReverbProcess(r, buffer, 512, 1, 0);
  // Turning off completes its short fade. Re-enabling cannot recall the tail.
  for (int i = 0; i < 8; ++i) {
    PUReverbProcess(r, buffer, 512, 1, 100);
    for (int j = 0; j < 512; ++j) assert(buffer[j] == 0);
  }
  buffer[0] = 1;
  PUReverbProcess(r, buffer, 512, 1, 100);
  PUReverbReset(r);
  memset(buffer, 0, sizeof buffer);
  for (int i = 0; i < 8; ++i) {
    PUReverbProcess(r, buffer, 512, 1, 100);
    for (int j = 0; j < 512; ++j) assert(buffer[j] == 0);
  }
  PUReverbDestroy(r);
  return 0;
}
