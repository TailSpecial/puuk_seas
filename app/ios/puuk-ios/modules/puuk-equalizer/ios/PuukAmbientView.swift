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
  private var hasEverDrawn = false
  private var commitScheduled = false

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
    AmbientDiagnostics.shared.add("views", 1)
    isOpaque = true
    isUserInteractionEnabled = false
    clipsToBounds = false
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
    AmbientDiagnostics.shared.add("views", -1)
    if isHoldingMeteringDemand {
      isHoldingMeteringDemand = false
      AudioMeteringDemand.shared.release()
    }
  }

  // MARK: - Props

  func setMode(_ raw: String) {
    defer { scheduleCommit() }
    let next = AmbientMode(rawOrDefault: raw)
    guard next != mode else { return }
    mode = next
    hasRenderedCurrentFrame = false
    needsStaticRedraw = true
  }

  func setPaletteColor(_ key: String, _ hex: String?) {
    defer { scheduleCommit() }
    guard let hex else { return }
    if key == "primary" {
      AmbientDiagnostics.shared.set("primary", hex)
    }
    let changed = renderer.applyPalette([key: hex])
    if changed {
      // Before the first frame there is nothing to crossfade from: show the
      // cover colours immediately instead of fading in from the dark default.
      if !hasEverDrawn {
        renderer.snapPaletteToTarget()
      }
      hasRenderedCurrentFrame = false
      needsStaticRedraw = true
    }
    updateBaseBackgroundColor()
  }

  func setPlaying(_ value: Bool) {
    defer { scheduleCommit() }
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
    defer { scheduleCommit() }
    guard value != active else { return }
    active = value
    if !active && !playing {
      renderer.snapIdleToRest()
    }
  }

  func setReduceMotion(_ value: Bool) {
    defer { scheduleCommit() }
    guard value != reduceMotion else { return }
    reduceMotion = value
    hasRenderedCurrentFrame = false
    needsStaticRedraw = true
  }

  func setReactive(_ value: Bool) {
    defer { scheduleCommit() }
    guard value != reactive else { return }
    reactive = value
  }

  // Coalesces prop changes into one commit on the next main-queue turn, so the
  // display loop reacts even if the props-updated lifecycle hook is not fired.
  private func scheduleCommit() {
    guard !commitScheduled else { return }
    commitScheduled = true
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      self.commitScheduled = false
      self.commitProps()
    }
  }

  func commitProps() {
    let diagnostics = AmbientDiagnostics.shared
    diagnostics.set("mode", mode.rawValue)
    diagnostics.set("playing", playing)
    diagnostics.set("active", active)
    diagnostics.set("reduceMotion", effectiveReduceMotion)
    diagnostics.set("appActive", isAppActive)
    diagnostics.set("window", window != nil)
    diagnostics.set("size", "\(Int(bounds.width))x\(Int(bounds.height))")
    if !hasRenderableSize {
      setNeedsLayout()
    }
    updateMeteringDemand()
    reconcileDisplayState()
    diagnostics.set("paused", mtkView?.isPaused ?? true)
  }

  // MARK: - View lifecycle

  override func didMoveToWindow() {
    super.didMoveToWindow()
    setNeedsLayout()
    if window == nil {
      if !playing {
        renderer.snapIdleToRest()
      }
      pauseDisplayLoop()
    }
    updateMeteringDemand()
    reconcileDisplayState()
  }

  override func didMoveToSuperview() {
    super.didMoveToSuperview()
    setNeedsLayout()
  }

  // On device this view was laid out as 430x0 (Yoga gave it no height), so the
  // renderer never drew. The background is always full-bleed: if our own frame
  // is degenerate, render over the parent (or the window) instead.
  private func renderRect() -> CGRect {
    if bounds.width >= 1, bounds.height >= 1 {
      return bounds
    }
    if let parent = superview, parent.bounds.width >= 1, parent.bounds.height >= 1 {
      return convert(parent.bounds, from: parent)
    }
    if let window, window.bounds.width >= 1, window.bounds.height >= 1 {
      return convert(window.bounds, from: window)
    }
    return bounds
  }

  private var hasRenderableSize: Bool {
    guard let mtkView else { return false }
    return mtkView.bounds.width >= 1 && mtkView.bounds.height >= 1
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let mtkView else { return }
    let rect = renderRect()
    mtkView.frame = rect
    AmbientDiagnostics.shared.set("size", "\(Int(bounds.width))x\(Int(bounds.height))")
    AmbientDiagnostics.shared.set("render", "\(Int(rect.width))x\(Int(rect.height))")
    guard rect.width >= 1, rect.height >= 1 else {
      pauseDisplayLoop()
      return
    }
    // Render at 1x points (not 3x retina pixels); CoreAnimation upscales the soft
    // background for free, cutting fragment shader work by ~9x on @3x devices.
    let targetSize = CGSize(
      width: max(1.0, round(rect.width)),
      height: max(1.0, round(rect.height))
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
    let skip: String?
    if !active {
      skip = "inactive"
    } else if !isAppActive {
      skip = "appInactive"
    } else if window == nil {
      skip = "noWindow"
    } else if !hasRenderableSize {
      skip = "zeroSize"
    } else if view.drawableSize.width < 1 || view.drawableSize.height < 1 {
      skip = "zeroDrawable"
    } else if !AmbientMetalLibrary.shared.isReady {
      skip = "shader:" + AmbientMetalLibrary.shared.stateName
    } else {
      skip = nil
    }
    if let skip {
      AmbientDiagnostics.shared.set("skip", skip)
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
      hasEverDrawn = true
      AmbientDiagnostics.shared.add("frames", 1)
      AmbientDiagnostics.shared.set("lastDraw", Date().timeIntervalSince1970)
      AmbientDiagnostics.shared.set("skip", "")
    } else {
      AmbientDiagnostics.shared.set("skip", "drawFailed")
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
    AmbientDiagnostics.shared.set("paused", mtkView?.isPaused ?? true)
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

    let block: String?
    if !active {
      block = "inactive"
    } else if !isAppActive {
      block = "appInactive"
    } else if window == nil {
      block = "noWindow"
    } else if !hasRenderableSize {
      block = "zeroSize"
    } else if !AmbientMetalLibrary.shared.isReady {
      block = "shader:" + AmbientMetalLibrary.shared.stateName
    } else {
      block = nil
    }
    AmbientDiagnostics.shared.set("block", block ?? "")
    if block != nil {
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
