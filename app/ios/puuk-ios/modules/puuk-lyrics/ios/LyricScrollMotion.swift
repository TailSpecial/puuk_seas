import Foundation

// Offsets increase towards the end of the document. The gesture in the original
// renderer translates the list in the opposite direction around a fixed focus.
struct LyricScrollBounds {
  let top: CGFloat
  let bottom: CGFloat

  init(anchor: CGFloat, contentHeight: CGFloat, viewport: CGFloat) {
    let focalY = max(160, viewport * 0.4)
    top = min(anchor, -60)
    bottom = max(anchor, max(contentHeight, viewport) - focalY + 120)
  }

  func limit(_ y: CGFloat) -> CGFloat { min(max(y, top), bottom) }

  func drag(_ y: CGFloat) -> CGFloat {
    let edge = limit(y)
    return edge + (y - edge) * 0.35
  }

  func unresisted(_ y: CGFloat) -> CGFloat {
    let edge = limit(y)
    return edge + (y - edge) / 0.35
  }
}

struct LyricScrollMotion {
  private(set) var offset: CGFloat
  private var velocity: CGFloat
  private let start: Double
  private var previous: Double
  private let initialOvershoot: CGFloat
  private var crossedEdge = false
  let bounds: LyricScrollBounds

  init(offset: CGFloat, velocity: CGFloat, bounds: LyricScrollBounds, time: Double) {
    self.offset = offset
    self.velocity = velocity
    self.bounds = bounds
    start = time
    previous = time
    initialOvershoot = offset - bounds.limit(offset)
  }

  // Match the native Reanimated withDecay time units and rubber-band feedback.
  // An already stretched edge uses the original mass 1, stiffness 200, damping 24 spring.
  mutating func advance(to time: Double) -> Bool {
    let elapsed = max(0, time - start)
    let dt = min(0.064, max(0, time - previous))
    previous = time
    if initialOvershoot != 0 {
      let edge = initialOvershoot < 0 ? bounds.top : bounds.bottom
      let omega = sqrt(56.0)
      let displacement = initialOvershoot * exp(-12 * elapsed) *
        (cos(omega * elapsed) + 12 / omega * sin(omega * elapsed))
      if elapsed >= 0.65 { offset = edge; return false }
      offset = edge + displacement
      return true
    }
    let edge = bounds.limit(offset)
    let overshoot = offset - edge
    velocity = velocity * exp(-0.2 * elapsed) - overshoot * 0.6
    if abs(overshoot) > 0.1 { crossedEdge = true }
    else if crossedEdge {
      offset = velocity < 0 ? bounds.bottom : bounds.top
      return false
    } else if abs(velocity) < 1 { return false }
    offset += velocity * dt
    return true
  }
}
