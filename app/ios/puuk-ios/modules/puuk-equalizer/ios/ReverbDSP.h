#pragma once
#include <stddef.h>

typedef struct PUReverb PUReverb;

// One instance per channel, owned by the audio tap.
PUReverb *PUReverbCreate(double sampleRate, unsigned channel);
void PUReverbDestroy(PUReverb *reverb);
void PUReverbReset(PUReverb *reverb);
void PUReverbProcess(PUReverb *reverb, float *samples, size_t frames,
                     size_t stride, unsigned mixPercent);
