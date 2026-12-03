// Geometry in points for a 68 pt track row, measured from the reference.
export const SWIPE_DIAMETER = 45;
export const SWIPE_GAP = 10;
export const SWIPE_PITCH = SWIPE_DIAMETER + SWIPE_GAP;
export const SWIPE_INSET = 9;

function unit(value) {
  'worklet';
  return Math.max(0, Math.min(1, value));
}

export function restingDistance(count) {
  'worklet';
  return count === 0 ? 0 : count * SWIPE_PITCH + SWIPE_INSET;
}

function travelLimit(width, count) {
  'worklet';
  return count ? Math.min(width, Math.max(restingDistance(count), width * 0.77)) : 0;
}

export function visibleTravel(raw, width, leadingCount, trailingCount) {
  'worklet';
  const count = raw > 0 ? leadingCount : trailingCount;
  const limit = travelLimit(width, count);
  const knee = Math.min(limit, Math.max(restingDistance(count), limit * 0.88));
  const distance = Math.abs(raw);
  if (distance <= knee) return raw;
  const tail = limit - knee;
  if (!tail) return Math.sign(raw) * knee;
  return Math.sign(raw) * (limit - tail * Math.exp(-(distance - knee) / tail));
}

export function releaseLevel(offset, velocity, leadingCount, trailingCount) {
  'worklet';
  const side = Math.sign(offset);
  const distance = Math.abs(offset);
  // A flick helps reach the next stop. A closing flick cannot open the opposite side.
  const projected = distance + side * Math.max(-900, Math.min(900, velocity)) * 0.07;
  const count = side > 0 ? leadingCount : trailingCount;
  if (!count || projected < SWIPE_PITCH * 0.45) return 0;
  return side * (projected < SWIPE_PITCH * 1.65 ? 1 : count);
}

export function actionGeometry(distance, count, width) {
  'worklet';
  const shelf = restingDistance(count);
  const extra = Math.max(0, distance - shelf);
  // First the circle stretches only by the overdrag. Then it also covers
  // the other slots, until its inner end follows the rounded edge of the row.
  const shoulder = SWIPE_PITCH * 0.34;
  const start = Math.max(shelf + shoulder, width * 0.5);
  const end = travelLimit(width, count) - SWIPE_GAP * 0.25;
  const progress = unit((distance - start) / Math.max(1, end - start));
  const sweep = progress + 0.2 * progress * (1 - progress);
  const extension = extra + sweep * (shelf - 2 * SWIPE_INSET - SWIPE_DIAMETER);
  return {
    extra,
    extension,
    // The glyph is centered in a short capsule and hugs the inner end of a long one.
    iconShift: extension * (0.5 + sweep * 0.5),
    primaryCaption: 1 - sweep,
    secondaryOpacity: (1 - 0.78 * unit(extra / shoulder)) * (1 - sweep),
  };
}
