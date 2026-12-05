// Geometry in points for a 68 pt track row, measured from the reference.
export const SWIPE_DIAMETER = 45;
export const SWIPE_GAP = 10;
export const SWIPE_PITCH = SWIPE_DIAMETER + SWIPE_GAP;
export const SWIPE_INSET = 9;

const BACK_EDGE = 24;
const EDGE_WIDTH = 48;
export const EDGE_PAN_THRESHOLD = 8;
export const LEFT_SWIPE_ZONE = { left: -BACK_EDGE, width: EDGE_WIDTH };
export const RIGHT_SWIPE_ZONE = { right: 0, width: EDGE_WIDTH };

export function trackListBackGestureRange(screenWidth) {
  // List margins range from 0 to 20 pt. Native-stack checks the position once the pan begins.
  const gutter = 20 + EDGE_WIDTH + EDGE_PAN_THRESHOLD;
  return { start: BACK_EDGE + gutter, end: screenWidth - gutter };
}

export function restingDistance(count) {
  'worklet';
  return count === 0 ? 0 : count * SWIPE_PITCH + SWIPE_INSET;
}

// A small return band keeps a resting finger from repeatedly rearming the action.
const RETURN_BAND = 10;

export function swipeIntent(raw, width, leadingCount, trailingCount, armed) {
  'worklet';
  const side = Math.sign(raw);
  const count = side > 0 ? leadingCount : trailingCount;
  if (!width || !count || !side) return { travel: 0, armed: 0 };
  const threshold = Math.max(restingDistance(count) + 2 * SWIPE_GAP, width * 0.5);
  const returnAt = threshold - RETURN_BAND;
  const distance = Math.abs(raw);
  return {
    travel: side * Math.min(distance, threshold, width),
    armed: distance >= (armed === side ? returnAt : threshold) ? side : 0,
  };
}

export function expandedDistance(width, count) {
  'worklet';
  return Math.min(width, Math.max(width * 0.77, restingDistance(count) + 2 * SWIPE_GAP));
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

export function actionGeometry(revealed, count, progress) {
  'worklet';
  const extra = Math.max(0, revealed - restingDistance(count));
  // Overdrag lengthens the circle by the space the row has opened. The spring
  // then lets it grow over the neighboring slots, keeping the outer end fixed.
  const available = Math.max(0, revealed - 2 * SWIPE_INSET - SWIPE_DIAMETER);
  const extension = extra + (available - extra) * progress;
  const previewFade = Math.min(1, extra / (2 * SWIPE_GAP));
  return {
    extra,
    extension,
    iconShift: extension * (0.5 + 0.5 * progress),
    primaryCaption: 1 - progress,
    secondaryOpacity: (1 - 0.7 * previewFade) * (1 - progress) ** 2,
  };
}
