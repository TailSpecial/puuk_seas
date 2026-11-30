import Foundation

struct LyricSegment: Decodable {
  let text: String
  let isWord: Bool
  let startMs: Double?
  let endMs: Double?

  func progress(at milliseconds: Double) -> Double {
    guard isWord, let startMs, let endMs, endMs > startMs else { return 0 }
    return min(1, max(0, (milliseconds - startMs) / (endMs - startMs)))
  }
}

struct LyricRow: Decodable {
  let type: String?
  let text: String?
  let time: Double?
  let segments: [LyricSegment]?
  var hasWords: Bool { segments?.contains(where: { $0.isWord }) == true }
}

struct LyricsDocument: Decodable {
  enum Mode: String, Decodable { case loading, empty, synced, plain }
  let mode: Mode
  let rows: [LyricRow]
  static let empty = LyricsDocument(mode: .empty, rows: [])
}

// Word-lyric display order can differ from time order when two voices overlap.
struct LyricsTimeline {
  private let starts: [(time: Double, row: Int)]

  init(rows: [LyricRow]) {
    starts = rows.enumerated().compactMap { index, row in
      row.time.map { (time: $0, row: index) }
    }.sorted { ($0.time, $0.row) < ($1.time, $1.row) }
  }

  func active(at time: Double) -> Int {
    var low = 0, high = starts.count
    while low < high {
      let mid = low + (high - low) / 2
      if starts[mid].time <= time { low = mid + 1 } else { high = mid }
    }
    return low == 0 ? -1 : starts[low - 1].row
  }
}

// Values mirror the animation used by the React Native renderer (lyricDepth.js).
struct LyricAppearance {
  let scale: CGFloat
  let opacity: Float
  let brightness: CGFloat

  init(row: Int, active: Int, manual: Bool) {
    let distance = abs(row - active)
    brightness = row == active ? 1 : manual ? 0.85 : distance <= 1 ? 0.6 : 0.25
    if manual { (scale, opacity) = (row == active ? 1.03 : 1, 1) }
    else if active < 0 { (scale, opacity) = (0.97, max(0.12, 0.75 - Float(row) * 0.14)) }
    else {
      switch distance {
      case 0: (scale, opacity) = (1.03, 1)
      case 1: (scale, opacity) = (0.985, 0.65)
      case 2: (scale, opacity) = (0.97, 0.42)
      case 3: (scale, opacity) = (0.955, 0.25)
      default: (scale, opacity) = (0.94, max(0.08, 0.25 - Float(distance - 3) * 0.04))
      }
    }
  }
}

struct LyricSpring {
  let delay: Double
  let stiffness: CGFloat
  let damping: CGFloat
  let mass: CGFloat

  init(row: Int, active: Int, manual: Bool) {
    let delta = row - active
    if manual { (delay, stiffness, damping, mass) = (0, 260, 28, 0.55) }
    else if active < 0 { (delay, stiffness, damping, mass) = (0, 175, 21, 0.85) }
    else if delta == 0 { (delay, stiffness, damping, mass) = (0, 185, 20, 0.8) }
    else if delta < 0 {
      let d = -delta
      delay = d <= 3 ? [0.045, 0.10, 0.16][d - 1] : min(0.38, 0.16 + Double(d - 3) * 0.04)
      (stiffness, damping, mass) = (170, 21, 0.85)
    } else {
      delay = delta <= 4 ? [0.13, 0.23, 0.31, 0.38][delta - 1] : min(0.5, 0.38 + Double(delta - 4) * 0.04)
      let d = CGFloat(delta)
      (stiffness, damping, mass) = (max(120, 180 - d * 9), min(26, 20 + d * 0.9), min(1.4, 0.8 + d * 0.1))
    }
  }
}
