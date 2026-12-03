import Foundation

// Main-thread reference count for native audio level metering.
// PuukAmbientView acquires demand while visible, playing, and audio-reactive;
// PuukEqualizerModule observes changes to keep the audio tap installed as a
// passthrough even when EQ gains are flat and reverb is 0%.
final class AudioMeteringDemand {
  static let shared = AudioMeteringDemand()
  static let didChangeNotification = Notification.Name("PuukAudioMeteringDemandDidChange")

  private var count = 0

  var isWanted: Bool {
    count > 0
  }

  private init() {}

  func acquire() {
    let apply = {
      let wasWanted = self.count > 0
      self.count += 1
      if !wasWanted {
        NotificationCenter.default.post(name: Self.didChangeNotification, object: self)
      }
    }
    if Thread.isMainThread {
      apply()
    } else {
      DispatchQueue.main.async(execute: apply)
    }
  }

  func release() {
    let apply = {
      guard self.count > 0 else { return }
      self.count -= 1
      if self.count == 0 {
        NotificationCenter.default.post(name: Self.didChangeNotification, object: self)
      }
    }
    if Thread.isMainThread {
      apply()
    } else {
      DispatchQueue.main.async(execute: apply)
    }
  }
}
