#include "ReverbDSP.h"
#include <math.h>
#include <stdlib.h>

enum { combCount = 4, lineCount = 6 };

typedef struct {
  float *buffer;
  size_t length, cursor, filled;
} DelayLine;

struct PUReverb {
  DelayLine lines[lineCount];
  float lowpass[combCount];
  float mix, mixStep;
  float storage[];
};

PUReverb *PUReverbCreate(double sampleRate, unsigned channel) {
  if (!(sampleRate >= 1000 && sampleRate <= 768000)) return NULL;
  // Four parallel combs and two series allpasses (Schroeder reverberator).
  static const double seconds[lineCount] = {.0297, .0371, .0411, .0437, .005, .0017};
  size_t lengths[lineCount], total = 0;
  for (int i = 0; i < lineCount; ++i) {
    lengths[i] = (size_t)lround(sampleRate * (seconds[i] + (channel % 2) * .00052));
    total += lengths[i];
  }
  PUReverb *r = calloc(1, sizeof(*r) + total * sizeof(float));
  if (!r) return NULL;
  float *buffer = r->storage;
  for (int i = 0; i < lineCount; ++i) {
    r->lines[i].buffer = buffer;
    r->lines[i].length = lengths[i];
    buffer += lengths[i];
  }
  r->mixStep = (float)(1.0 / (.01 * sampleRate));
  return r;
}

void PUReverbDestroy(PUReverb *r) { free(r); }

void PUReverbReset(PUReverb *r) {
  if (!r) return;
  for (int i = 0; i < lineCount; ++i) {
    r->lines[i].cursor = r->lines[i].filled = 0;
  }
  for (int i = 0; i < combCount; ++i) r->lowpass[i] = 0;
  r->mix = 0;
}

static inline float readLine(const DelayLine *line) {
  return line->filled == line->length ? line->buffer[line->cursor] : 0;
}

static inline void writeLine(DelayLine *line, float value) {
  line->buffer[line->cursor] = value;
  if (++line->cursor == line->length) line->cursor = 0;
  if (line->filled < line->length) ++line->filled;
}

void PUReverbProcess(PUReverb *r, float *samples, size_t frames,
                     size_t stride, unsigned mixPercent) {
  if (!r || (!mixPercent && r->mix == 0)) return;
  const float target = fminf(100, mixPercent) * .01f;
  for (size_t i = 0; i < frames; ++i, samples += stride) {
    r->mix += fminf(r->mixStep, fmaxf(-r->mixStep, target - r->mix));
    if (r->mix == 0) {
      PUReverbReset(r);
      return;
    }
    const float dry = *samples;
    float wet = 0;
    for (int j = 0; j < combCount; ++j) {
      DelayLine *line = &r->lines[j];
      const float echo = readLine(line);
      r->lowpass[j] += .65f * (echo - r->lowpass[j]);
      writeLine(line, dry + .74f * r->lowpass[j]);
      wet += echo;
    }
    wet *= .25f;
    for (int j = combCount; j < lineCount; ++j) {
      DelayLine *line = &r->lines[j];
      const float delayed = readLine(line);
      const float output = delayed - .5f * wet;
      writeLine(line, wet + .5f * output);
      wet = output;
    }
    *samples = fmaxf(-1, fminf(1, dry + r->mix * (wet - dry)));
  }
}
