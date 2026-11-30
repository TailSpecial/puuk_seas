#pragma once
#include <math.h>

// Coordinates are in the stationary overlay, in UIKit points.
enum class PuukMenuMovement { hold, select, drag };

static inline PuukMenuMovement PuukRouteMenuMovement(double dx, double dy, double x, double y,
                                                     double left, double right, double bottom,
                                                     bool overAction, bool shareable)
{
    if (hypot(dx, dy) < 8) return PuukMenuMovement::hold;
    if (overAction) return PuukMenuMovement::select;
    // Keep the path from the preview down into the list available for selection.
    bool inMenuColumn = x >= left - 8 && x <= right + 8 && y <= bottom + 8;
    if (shareable && !inMenuColumn && dy >= 80 && dy >= fabs(dx) * 0.65) {
        return PuukMenuMovement::drag;
    }
    return PuukMenuMovement::hold;
}
