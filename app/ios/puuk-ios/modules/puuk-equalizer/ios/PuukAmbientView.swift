import ExpoModulesCore
import Foundation
import Metal
import MetalKit
import UIKit

final class PuukAmbientView: ExpoView, MTKViewDelegate {
  private var mode: AmbientMode = .lava
  private var playing = false
  private var active = true
  private var reduceMotion = false
  private var reactive = true

  private let renderer = AmbientRenderer()
  private var mtkView: MTKView?
  private var isAppActive: Bool
  private var isHoldingMeteringDemand = false
  private var hasRenderedCurrentFrame = false
  private var needsStaticRedraw = true

  private var effectiveReduceMotion: Bool {
    reduceMotion || UIAccessibility.isReduceMotionEnabled
  }

  private var isPowerOrThermalThrottled: Bool {
    let info = ProcessInfo.processInfo
    return info.isLowPowerModeEnabled ||
      info.thermalState.rawValue >= ProcessInfo.ThermalState.serious.rawValue
  }

  required init(appContext: AppContext? = nil) {
    isAppActive = UIApplication.shared.applicationState == .active
    super.init(appContext: appContext)
    isOpaque = true
    isUserInteractionEnabled = false
    clipsToBounds = true
    backgroundColor = renderer.targetPalette.baseUIColor

    if let device = AmbientMetalLibrary.shared.device {
      let view = MTKView(frame: .zero, device: device)
      view.colorPixelFormat = .bgra8Unorm
      view.depthStencilPixelFormat = .invalid
      view.sampleCount = 1
      view.framebufferOnly = true
      view.isOpaque = true
      view.autoResizeDrawable = false
      view.isUserInteractionEnabled = false
      view.isPaused = true
      view.enableSetNeedsDisplay = true
      view.backgroundColor = renderer.targetPalette.baseUIColor
      view.clearColor = renderer.targetPalette.baseClearColor
      view.preferredFramesPerSecond = isPowerOrThermalThrottled ? 30 : 60
      view.delegate = self
      addSubview(view)
      mtkView = view

      AmbientMetalLibrary.shared.prewarm { [weak self] in
        self?.handlePipelinesReady()
      }
    }

    let center = NotificationCenter.default
    center.addObserver(
      self,
      selector: #selector(handleAppWillResignActive),
      name: UIApplication.willResignActiveNotification,
      object: nil
    )
    center.addObserver(
      self,
      selector: #selector(handleAppDidEnterBackground),
      name: UIApplication.didEnterBackgroundNotification,
      object: nil
    )
    center.addObserver(
      self,
      selector: #selector(handleAppDidBecomeActive),
      name: UIApplication.didBecomeActiveNotification,
      object: nil
    )
    center.addObserver(
      self,
      selector: #selector(handlePowerOrThermalStateDidChange),
      name: Notification.Name.NSProcessInfoPowerStateDidChange,
      object: nil
    )
    center.addObserver(
      self,
      selector: #selector(handlePowerOrThermalStateDidChange),
      name: ProcessInfo.thermalStateDidChangeNotification,
      object: nil
    )
    center.addObserver(
      self,
      selector: #selector(handleReduceMotionDidChange),
      name: UIAccessibility.reduceMotionStatusDidChangeNotification,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
    if isHoldingMeteringDemand {
      isHoldingMeteringDemand = false
      AudioMeteringDemand.shared.release()
    }
  }

  // MARK: - Props

  func setMode(_ raw: String) {
    let next = AmbientMode(rawOrDefault: raw)
    guard next != mode else { return }
    mode = next
    hasRenderedCurrentFrame = false
    needsStaticRedraw = true
  }

  func setPalette(_ dict: [String: Any]?) {
    guard let dict else { return }
    let changed = renderer.applyPalette(dict)
    updateBaseBackgroundColor()
    if changed {
      hasRenderedCurrentFrame = false
      needsStaticRedraw = true
    }
  }

  func setPlaying(_ value: Bool) {
    guard value != playing else { return }
    let wasPlaying = playing
    playing = value
    if !wasPlaying && playing {
      renderer.onPlaybackStarted()
    } else if !playing && (!active || !isAppActive || window == nil) {
      renderer.snapIdleToRest()
    }
  }

  func setActive(_ value: Bool) {
    guard value != active else { return }
    active = value
    if !active && !playing {
      renderer.snapIdleToRest()
    }
  }

  func setReduceMotion(_ value: Bool) {
    guard value != reduceMotion else { return }
    reduceMotion = value
    hasRenderedCurrentFrame = false
    needsStaticRedraw = true
  }

  func setReactive(_ value: Bool) {
    guard value != reactive else { return }
    reactive = value
  }

  func commitProps() {
    updateMeteringDemand()
    reconcileDisplayState()
  }

  // MARK: - View lifecycle

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      if !playing {
        renderer.snapIdleToRest()
      }
      pauseDisplayLoop()
    }
    updateMeteringDemand()
    reconcileDisplayState()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let mtkView else { return }
    mtkView.frame = bounds
    guard bounds.width > 0, bounds.height > 0 else {
      pauseDisplayLoop()
      return
    }
    // Render at 1x points (not 3x retina pixels); CoreAnimation upscales the soft
    // background for free, cutting fragment shader work by ~9x on @3x devices.
    let targetSize = CGSize(
      width: max(1.0, round(bounds.width)),
      height: max(1.0, round(bounds.height))
    )
    if mtkView.drawableSize != targetSize {
      mtkView.drawableSize = targetSize
      hasRenderedCurrentFrame = false
      needsStaticRedraw = true
    }
    reconcileDisplayState()
  }

  // MARK: - MTKViewDelegate

  func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

  func draw(in view: MTKView) {
    guard active,
          isAppActive,
          window != nil,
          bounds.width > 0,
          bounds.height > 0,
          view.drawableSize.width >= 1,
          view.drawableSize.height >= 1,
          AmbientMetalLibrary.shared.isReady
    else {
      return
    }

    let reduced = effectiveReduceMotion
    let uniforms = renderer.stepAndBuildUniforms(
      drawableSize: view.drawableSize,
      playing: playing,
      reactive: reactive,
      reduceMotion: reduced
    )

    if renderer.draw(in: view, mode: mode, uniforms: uniforms) {
      hasRenderedCurrentFrame = true
    }

    if reduced || (!playing && !renderer.hasActiveTransition) {
      view.isPaused = true
      view.enableSetNeedsDisplay = true
      renderer.pauseClock()
    }
  }

  // MARK: - Notifications

  @objc private func handleAppWillResignActive() {
    isAppActive = false
    if !playing {
      renderer.snapIdleToRest()
    }
    pauseDisplayLoop()
    updateMeteringDemand()
  }

  @objc private func handleAppDidEnterBackground() {
    isAppActive = false
    if !playing {
      renderer.snapIdleToRest()
    }
    pauseDisplayLoop()
    updateMeteringDemand()
    mtkView?.releaseDrawables()
    hasRenderedCurrentFrame = false
    needsStaticRedraw = true
  }

  @objc private func handleAppDidBecomeActive() {
    isAppActive = true
    if playing {
      renderer.onPlaybackStarted()
    }
    updateMeteringDemand()
    reconcileDisplayState()
  }

  @objc private func handlePowerOrThermalStateDidChange() {
    if Thread.isMainThread {
      updateFrameRate()
    } else {
      DispatchQueue.main.async { [weak self] in
        self?.updateFrameRate()
      }
    }
  }

  @objc private func handleReduceMotionDidChange() {
    if Thread.isMainThread {
      applyReduceMotionChange()
    } else {
      DispatchQueue.main.async { [weak self] in
        self?.applyReduceMotionChange()
      }
    }
  }

  // MARK: - Internal helpers

  private func handlePipelinesReady() {
    needsStaticRedraw = true
    reconcileDisplayState()
  }

  private func applyReduceMotionChange() {
    hasRenderedCurrentFrame = false
    needsStaticRedraw = true
    updateMeteringDemand()
    reconcileDisplayState()
  }

  private func updateBaseBackgroundColor() {
    let baseColor = renderer.targetPalette.baseUIColor
    backgroundColor = baseColor
    mtkView?.backgroundColor = baseColor
    mtkView?.clearColor = renderer.targetPalette.baseClearColor
  }

  private func updateFrameRate() {
    guard let mtkView else { return }
    let targetFps = isPowerOrThermalThrottled ? 30 : 60
    if mtkView.preferredFramesPerSecond != targetFps {
      mtkView.preferredFramesPerSecond = targetFps
    }
  }

  private func updateMeteringDemand() {
    let want = active && isAppActive && playing && reactive && !effectiveReduceMotion && window != nil
    guard want != isHoldingMeteringDemand else { return }
    isHoldingMeteringDemand = want
    if want {
      AudioMeteringDemand.shared.acquire()
    } else {
      AudioMeteringDemand.shared.release()
    }
  }

  private func pauseDisplayLoop() {
    mtkView?.isPaused = true
    mtkView?.enableSetNeedsDisplay = true
    renderer.pauseClock()
  }

  private func reconcileDisplayState() {
    guard let mtkView else { return }

    guard active,
          isAppActive,
          window != nil,
          bounds.width > 0,
          bounds.height > 0,
          AmbientMetalLibrary.shared.isReady
    else {
      pauseDisplayLoop()
      return
    }

    updateFrameRate()

    if effectiveReduceMotion {
      renderer.snapPaletteToTarget()
      renderer.snapIdleToRest()
      mtkView.isPaused = true
      mtkView.enableSetNeedsDisplay = true
      if needsStaticRedraw || !hasRenderedCurrentFrame {
        needsStaticRedraw = false
        mtkView.setNeedsDisplay()
      }
      return
    }

    let shouldAnimate = playing || renderer.hasActiveTransition
    if shouldAnimate {
      needsStaticRedraw = false
      mtkView.enableSetNeedsDisplay = false
      if mtkView.isPaused {
        renderer.pauseClock()
        mtkView.isPaused = false
      }
      return
    }

    mtkView.isPaused = true
    mtkView.enableSetNeedsDisplay = true
    renderer.pauseClock()
    if needsStaticRedraw || !hasRenderedCurrentFrame {
      needsStaticRedraw = false
      mtkView.setNeedsDisplay()
    }
  }
}
