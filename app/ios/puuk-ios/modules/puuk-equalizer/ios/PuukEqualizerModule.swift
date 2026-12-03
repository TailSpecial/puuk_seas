import AVFoundation
import ExpoModulesCore
import Foundation

public final class PuukEqualizerModule: Module {
  private static let tapRemovalDebounceSeconds: TimeInterval = 2.5

  private let mix = PUEqualizerMix()
  private weak var player: AVPlayer?
  private weak var item: AVPlayerItem?
  private var observation: NSKeyValueObservation?
  private var demandObserver: NSObjectProtocol?
  private var load: Task<Void, Never>?
  private var removalWorkItem: DispatchWorkItem?
  private var installed: AVAudioMix?
  private var equalizerActive = false
  private var reverbPercent = 0
  private var meteringWanted = false
  private var active: Bool { equalizerActive || reverbPercent > 0 || meteringWanted }
  private var unavailable = false

  deinit {
    if let demandObserver {
      NotificationCenter.default.removeObserver(demandObserver)
    }
    removalWorkItem?.cancel()
  }

  public func definition() -> ModuleDefinition {
    Name("PuukEqualizer")
    Events("availability")
    AsyncFunction("isUnavailable") { self.unavailable }.runOnQueue(.main)
    Function("bind") { (audio: SharedRef<AVPlayer>) in
      DispatchQueue.main.async { [weak self] in self?.observe(audio.ref) }
    }
    Function("configure") { (gains: [Int]) in
      DispatchQueue.main.async { [weak self] in
        guard let self, gains.count == 7 else { return }
        self.mix.update(gains: gains.map { NSNumber(value: $0) })
        self.equalizerActive = gains.contains { $0 != 0 }
        self.refresh()
      }
    }
    Function("setReverb") { (percent: Int) in
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.reverbPercent = min(100, max(0, percent))
        self.mix.update(reverbPercent: self.reverbPercent)
        self.refresh()
      }
    }
    Function("unbind") {
      DispatchQueue.main.async { [weak self] in self?.observe(nil) }
    }
    OnCreate {
      DispatchQueue.main.async { [weak self] in self?.startObservingDemand() }
    }
    OnDestroy {
      DispatchQueue.main.async { [self] in
        self.stopObservingDemand()
        self.observe(nil)
      }
    }
  }

  private func startObservingDemand() {
    guard demandObserver == nil else { return }
    demandObserver = NotificationCenter.default.addObserver(
      forName: AudioMeteringDemand.didChangeNotification,
      object: AudioMeteringDemand.shared,
      queue: .main
    ) { [weak self] _ in
      self?.updateMeteringDemand(AudioMeteringDemand.shared.isWanted)
    }
    updateMeteringDemand(AudioMeteringDemand.shared.isWanted)
  }

  private func stopObservingDemand() {
    if let demandObserver {
      NotificationCenter.default.removeObserver(demandObserver)
      self.demandObserver = nil
    }
    cancelPendingRemoval()
    meteringWanted = false
  }

  private func updateMeteringDemand(_ wanted: Bool) {
    guard meteringWanted != wanted else { return }
    meteringWanted = wanted
    refresh()
  }

  private func observe(_ next: AVPlayer?) {
    guard player !== next || next == nil else { return }
    observation = nil
    clearItem()
    player = next
    observation = next?.observe(\.currentItem, options: [.initial, .new]) { [weak self] observed, _ in
      DispatchQueue.main.async {
        guard let self, self.player === observed else { return }
        self.refresh()
      }
    }
  }

  private func reportUnavailable(_ value: Bool) {
    unavailable = value
    sendEvent("availability", ["unavailable": value])
  }

  private func cancelPendingRemoval() {
    removalWorkItem?.cancel()
    removalWorkItem = nil
  }

  private func scheduleRemoval() {
    guard removalWorkItem == nil, installed != nil else { return }
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      self.removalWorkItem = nil
      guard !self.active else { return }
      self.detachMix()
    }
    removalWorkItem = work
    DispatchQueue.main.asyncAfter(
      deadline: .now() + Self.tapRemovalDebounceSeconds,
      execute: work
    )
  }

  private func detachMix() {
    load?.cancel()
    load = nil
    if let installed, item?.audioMix === installed { item?.audioMix = nil }
    installed = nil
  }

  private func clearItem() {
    cancelPendingRemoval()
    detachMix()
    item = nil
  }

  private func refresh() {
    if item !== player?.currentItem {
      clearItem()
      item = player?.currentItem
      reportUnavailable(false)
    }
    if active {
      cancelPendingRemoval()
    } else {
      load?.cancel()
      load = nil
      scheduleRemoval()
      return
    }
    guard installed == nil, load == nil, let item else { return }
    load = Task { @MainActor [weak self, weak item] in
      guard let self, let item else { return }
      let tracks = try? await item.asset.loadTracks(withMediaType: .audio)
      guard !Task.isCancelled, self.player?.currentItem === item else { return }
      self.load = nil
      guard self.active else {
        self.scheduleRemoval()
        return
      }
      guard let track = tracks?.first, let audioMix = self.mix.makeMix(track: track) else {
        self.reportUnavailable(true)
        return
      }
      item.audioMix = audioMix
      self.installed = item.audioMix
      self.reportUnavailable(false)
    }
  }
}
