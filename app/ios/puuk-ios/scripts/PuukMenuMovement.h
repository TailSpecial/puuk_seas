#pragma once
#include <math.h>
#include <stdbool.h>

// Coordinates are in the stationary overlay, in UIKit points.
typedef enum {
    PuukMenuMovementHold,
    PuukMenuMovementSelect,
    PuukMenuMovementDrag,
} PuukMenuMovement;

static inline PuukMenuMovement PuukRouteMenuMovement(double dx, double dy, double x, double y,
                                                     double left, double right, double bottom,
                                                     bool overAction, bool shareable)
{
    if (hypot(dx, dy) < 8) return PuukMenuMovementHold;
    if (overAction) return PuukMenuMovementSelect;
    // Keep the path from the preview down into the list available for selection.
    bool inMenuColumn = x >= left - 8 && x <= right + 8 && y <= bottom + 8;
    if (shareable && !inMenuColumn && dy >= 80 && dy >= fabs(dx) * 0.65) {
        return PuukMenuMovementDrag;
    }
    return PuukMenuMovementHold;
}
