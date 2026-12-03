import Foundation

// Thread-safe snapshot of the ambient renderer's state, exposed to JS through
// PuukAmbient.debugStatus() so on-device problems can be read from a screenshot
// of the settings screen (there is no Xcode console on the user's phone).
final class AmbientDiagnostics {
  static let shared = AmbientDiagnostics()

  private let lock = NSLock()
  private var values: [String: Any] = [
    "shader": "idle",
    "shaderError": "",
    "views": 0,
    "frames": 0,
    "skip": "",
    "lastDraw": 0.0,
    "px": "",
    "pxTop": "",
    "tex": "",
    "hiddenBy": "",
    "clippedBy": "",
    "coveredBy": "",
  ]

  private init() {}

  func set(_ key: String, _ value: Any) {
    lock.lock()
    values[key] = value
    lock.unlock()
  }

  func add(_ key: String, _ delta: Int) {
    lock.lock()
    let current = values[key] as? Int ?? 0
    values[key] = current + delta
    lock.unlock()
  }

  func snapshot() -> [String: Any] {
    lock.lock()
    var copy = values
    lock.unlock()
    if let lastDraw = copy["lastDraw"] as? Double, lastDraw > 0 {
      copy["lastDrawAgo"] = max(0.0, Date().timeIntervalSince1970 - lastDraw)
    } else {
      copy["lastDrawAgo"] = -1.0
    }
    var sequence: UInt64 = 0
    PUAudioLevelsRead(nil, nil, &sequence)
    copy["meterSeq"] = Double(sequence)
    return copy
  }
}
