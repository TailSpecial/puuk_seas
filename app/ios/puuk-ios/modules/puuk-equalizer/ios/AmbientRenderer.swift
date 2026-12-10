import Foundation
import Metal
import MetalKit
import QuartzCore
import UIKit

enum AmbientMode: String, CaseIterable {
  case lava
  case silk
  case waves

  init(rawOrDefault value: String) {
    self = AmbientMode(rawValue: value) ?? .lava
  }

  var fragmentFunctionName: String {
    switch self {
    case .lava: return AmbientShaders.lavaFragmentFunctionName
    case .silk: return AmbientShaders.silkFragmentFunctionName
    case .waves: return AmbientShaders.wavesFragmentFunctionName
    }
  }
}

// 5-colour cover palette stored as direct sRGB floats (0..1) in SIMD4<Float>
// to match the approved WebGL sketch without gamma conversion.
struct AmbientPalette: Equatable {
  var primary: SIMD4<Float>
  var highlight: SIMD4<Float>
  var deep: SIMD4<Float>
  var adjacent: SIMD4<Float>
  var base: SIMD4<Float>

  static let defaultDark = AmbientPalette(
    primary: SIMD4<Float>(42.0 / 255.0, 42.0 / 255.0, 50.0 / 255.0, 1.0),
    highlight: SIMD4<Float>(68.0 / 255.0, 68.0 / 255.0, 82.0 / 255.0, 1.0),
    deep: SIMD4<Float>(20.0 / 255.0, 20.0 / 255.0, 24.0 / 255.0, 1.0),
    adjacent: SIMD4<Float>(34.0 / 255.0, 34.0 / 255.0, 42.0 / 255.0, 1.0),
    base: SIMD4<Float>(10.0 / 255.0, 10.0 / 255.0, 12.0 / 255.0, 1.0)
  )

  var baseUIColor: UIColor {
    UIColor(
      red: CGFloat(base.x),
      green: CGFloat(base.y),
      blue: CGFloat(base.z),
      alpha: 1.0
    )
  }

  var baseClearColor: MTLClearColor {
    MTLClearColor(
      red: Double(base.x),
      green: Double(base.y),
      blue: Double(base.z),
      alpha: 1.0
    )
  }

  // Parses any valid hex keys present in the dictionary; missing or malformed
  // keys leave their previous colour untouched. Returns true if any valid colour
  // was parsed.
  mutating func apply(_ dict: [String: Any]) -> Bool {
    var parsedAny = false
    if let hex = dict["primary"] as? String, let color = Self.parseHexColor(hex) {
      primary = color
      parsedAny = true
    }
    if let hex = dict["highlight"] as? String, let color = Self.parseHexColor(hex) {
      highlight = color
      parsedAny = true
    }
    if let hex = dict["deep"] as? String, let color = Self.parseHexColor(hex) {
      deep = color
      parsedAny = true
    }
    if let hex = dict["adjacent"] as? String, let color = Self.parseHexColor(hex) {
      adjacent = color
      parsedAny = true
    }
    if let hex = dict["base"] as? String, let color = Self.parseHexColor(hex) {
      base = color
      parsedAny = true
    }
    return parsedAny
  }

  mutating func lerp(towards target: AmbientPalette, factor k: Float) {
    primary = Self.mixRGB(primary, target.primary, k)
    highlight = Self.mixRGB(highlight, target.highlight, k)
    deep = Self.mixRGB(deep, target.deep, k)
    adjacent = Self.mixRGB(adjacent, target.adjacent, k)
    base = Self.mixRGB(base, target.base, k)
  }

  func maxChannelDistance(to other: AmbientPalette) -> Float {
    var delta = Self.maxRGBDiff(primary, other.primary)
    delta = max(delta, Self.maxRGBDiff(highlight, other.highlight))
    delta = max(delta, Self.maxRGBDiff(deep, other.deep))
    delta = max(delta, Self.maxRGBDiff(adjacent, other.adjacent))
    delta = max(delta, Self.maxRGBDiff(base, other.base))
    return delta
  }

  static func parseHexColor(_ raw: String) -> SIMD4<Float>? {
    var hex = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if hex.hasPrefix("#") {
      hex.removeFirst()
    }
    if hex.count == 3 {
      hex = hex.map { "\($0)\($0)" }.joined()
    } else if hex.count == 8 {
      hex = String(hex.prefix(6))
    }
    guard hex.count == 6, let value = UInt32(hex, radix: 16) else {
      return nil
    }
    let r = Float((value >> 16) & 0xFF) / 255.0
    let g = Float((value >> 8) & 0xFF) / 255.0
    let b = Float(value & 0xFF) / 255.0
    return SIMD4<Float>(r, g, b, 1.0)
  }

  private static func mixRGB(_ a: SIMD4<Float>, _ b: SIMD4<Float>, _ k: Float) -> SIMD4<Float> {
    SIMD4<Float>(
      a.x + (b.x - a.x) * k,
      a.y + (b.y - a.y) * k,
      a.z + (b.z - a.z) * k,
      1.0
    )
  }

  private static func maxRGBDiff(_ a: SIMD4<Float>, _ b: SIMD4<Float>) -> Float {
    max(abs(a.x - b.x), max(abs(a.y - b.y), abs(a.z - b.z)))
  }
}

// Uniform buffer layout matching struct AmbientUniforms in AmbientShaders.swift.
// Uses seven 16-byte SIMD4<Float> fields (112 bytes total, no implicit padding):
//   offset   0: resPlay    = (widthPx, heightPx, play, 0)
//   offset  16: motion     = (time, energy, pulse, beatAge)
//   offset  32: primary    = (r, g, b, 1)
//   offset  48: highlight  = (r, g, b, 1)
//   offset  64: deep       = (r, g, b, 1)
//   offset  80: adjacent   = (r, g, b, 1)
//   offset  96: base       = (r, g, b, 1)
struct AmbientUniforms {
  var resPlay: SIMD4<Float>
  var motion: SIMD4<Float>
  var primary: SIMD4<Float>
  var highlight: SIMD4<Float>
  var deep: SIMD4<Float>
  var adjacent: SIMD4<Float>
  var base: SIMD4<Float>
}

// Shared Metal device, command queue, and runtime-compiled pipeline cache.
// Compiles every mode's shader source once off the main thread and notifies
// waiting views on the main queue when pipelines become ready. A mode that
// fails to compile falls back to another mode's pipeline instead of going dark.
final class AmbientMetalLibrary {
  static let shared = AmbientMetalLibrary()

  let device: MTLDevice?
  let commandQueue: MTLCommandQueue?

  private enum CompileState {
    case idle
    case compiling
    case ready([AmbientMode: MTLRenderPipelineState])
    case failed
  }

  private let lock = NSLock()
  private var state: CompileState = .idle
  private var waiters: [() -> Void] = []

  private init() {
    let device = MTLCreateSystemDefaultDevice()
    self.device = device
    self.commandQueue = device?.makeCommandQueue()
    if device == nil || self.commandQueue == nil {
      self.state = .failed
      AmbientDiagnostics.shared.set("shader", "failed")
      AmbientDiagnostics.shared.set("shaderError", device == nil ? "no Metal device" : "no command queue")
    }
  }

  var isReady: Bool {
    lock.lock()
    defer { lock.unlock() }
    if case .ready = state {
      return true
    }
    return false
  }

  var stateName: String {
    lock.lock()
    defer { lock.unlock() }
    switch state {
    case .idle: return "idle"
    case .compiling: return "compiling"
    case .ready: return "ready"
    case .failed: return "failed"
    }
  }

  var isFailed: Bool {
    lock.lock()
    defer { lock.unlock() }
    if case .failed = state {
      return true
    }
    return false
  }

  func prewarm(onReady: (() -> Void)? = nil) {
    var shouldCompile = false
    var invokeImmediately = false

    lock.lock()
    switch state {
    case .idle:
      state = .compiling
      AmbientDiagnostics.shared.set("shader", "compiling")
      if let onReady { waiters.append(onReady) }
      shouldCompile = true
    case .compiling:
      if let onReady { waiters.append(onReady) }
    case .ready:
      invokeImmediately = onReady != nil
    case .failed:
      break
    }
    lock.unlock()

    if invokeImmediately, let onReady {
      DispatchQueue.main.async(execute: onReady)
    } else if shouldCompile {
      DispatchQueue.global(qos: .userInitiated).async { [weak self] in
        self?.compilePipelines()
      }
    }
  }

  func cachedPipeline(for mode: AmbientMode) -> MTLRenderPipelineState? {
    lock.lock()
    defer { lock.unlock() }
    if case .ready(let pipelines) = state {
      return pipelines[mode] ?? pipelines[.lava] ?? pipelines.values.first
    }
    return nil
  }

  private func compilePipelines() {
    guard let device else {
      finishCompilation(pipelines: nil)
      return
    }
    var compiled: [AmbientMode: MTLRenderPipelineState] = [:]
    for mode in AmbientMode.allCases {
      do {
        compiled[mode] = try compilePipeline(for: mode, device: device)
      } catch {
        AmbientDiagnostics.shared.set(
          "shaderError",
          "\(mode.rawValue): " + String(String(describing: error).prefix(400))
        )
      }
    }
    finishCompilation(pipelines: compiled.isEmpty ? nil : compiled)
  }

  private struct MissingFunction: Error, CustomStringConvertible {
    let name: String
    var description: String { "missing \(name)" }
  }

  private func compilePipeline(for mode: AmbientMode, device: MTLDevice) throws -> MTLRenderPipelineState {
    let library = try device.makeLibrary(source: AmbientShaders.source(for: mode), options: MTLCompileOptions())
    guard let vertexFunction = library.makeFunction(name: AmbientShaders.vertexFunctionName) else {
      throw MissingFunction(name: AmbientShaders.vertexFunctionName)
    }
    guard let fragmentFunction = library.makeFunction(name: mode.fragmentFunctionName) else {
      throw MissingFunction(name: mode.fragmentFunctionName)
    }
    let descriptor = MTLRenderPipelineDescriptor()
    descriptor.vertexFunction = vertexFunction
    descriptor.fragmentFunction = fragmentFunction
    descriptor.colorAttachments[0].pixelFormat = .bgra8Unorm
    return try device.makeRenderPipelineState(descriptor: descriptor)
  }

  private func finishCompilation(pipelines: [AmbientMode: MTLRenderPipelineState]?) {
    lock.lock()
    if let pipelines {
      state = .ready(pipelines)
      AmbientDiagnostics.shared.set("shader", "ready")
    } else {
      state = .failed
      AmbientDiagnostics.shared.set("shader", "failed")
    }
    let callbacks = waiters
    waiters.removeAll()
    lock.unlock()

    guard !callbacks.isEmpty else { return }
    DispatchQueue.main.async {
      for callback in callbacks {
        callback()
      }
    }
  }
}

// Per-view simulation state: palette crossfade, audio-reactive gain/beat
// analysis, shader motion clock, and single-triangle Metal command encoding.
// Accessed exclusively on the main thread.
final class AmbientRenderer {
  private static let paletteSettleEpsilon: Float = 0.004
  private static let playSettleEpsilon: Float = 0.025
  private static let energySettleEpsilon: Float = 0.025
  private static let pulseSettleEpsilon: Float = 0.015
  private static let readbackStrideFrames = 60
  private static let readbackRowBytes = 16
  private static let readbackBufferBytes = 32

  private(set) var currentPalette: AmbientPalette = .defaultDark
  private(set) var targetPalette: AmbientPalette = .defaultDark
  private var hasReceivedPalette = false

  private var lastFrameTime: CFTimeInterval?
  private var lastSequence: UInt64 = 0
  private var lastSequenceAdvanceTime: CFTimeInterval = -.infinity
  private var ceiling: Float = 0.05
  private var avgBass: Float = 0.0
  private var lastBeatTime: CFTimeInterval = -.infinity
  private var latestTargetEnergy: Float = 0.0
  private var syntheticClock: Float = 0.0

  private var energy: Float = 0.0
  private var pulse: Float = 0.0
  private var beatAge: Float = 9.0
  private var motion: Float = 3.0
  private var play: Float = 0.0

  // Temporary diagnostics: 2-pixel (center + 25% height) shared readback buffer,
  // blitted at most once every 60 drawn frames (~1/s at 60 fps).
  private var readbackBuffer: MTLBuffer?
  private var readbackCountdown = 0
  private let readbackStateLock = NSLock()
  private var readbackInFlight = false

  init() {
    var seq: UInt64 = 0
    PUAudioLevelsRead(nil, nil, &seq)
    lastSequence = seq
  }

  var needsPaletteCrossfade: Bool {
    currentPalette.maxChannelDistance(to: targetPalette) >= Self.paletteSettleEpsilon
  }

  var needsIdleEase: Bool {
    play >= Self.playSettleEpsilon ||
      energy >= Self.energySettleEpsilon ||
      pulse >= Self.pulseSettleEpsilon
  }

  var hasActiveTransition: Bool {
    needsPaletteCrossfade || needsIdleEase
  }

  @discardableResult
  func applyPalette(_ dict: [String: Any]) -> Bool {
    let previousTarget = targetPalette
    let parsedAny = targetPalette.apply(dict)
    guard parsedAny else { return false }
    if !hasReceivedPalette {
      hasReceivedPalette = true
      currentPalette = targetPalette
      return true
    }
    return targetPalette != previousTarget
  }

  func snapPaletteToTarget() {
    currentPalette = targetPalette
  }

  func snapIdleToRest() {
    play = 0.0
    energy = 0.0
    pulse = 0.0
    latestTargetEnergy = 0.0
    lastFrameTime = nil
  }

  func onPlaybackStarted() {
    var seq: UInt64 = 0
    PUAudioLevelsRead(nil, nil, &seq)
    lastSequence = seq
    lastSequenceAdvanceTime = -.infinity
  }

  func pauseClock() {
    lastFrameTime = nil
  }

  func requestDiagnosticReadback() {
    readbackCountdown = 0
  }

  func stepAndBuildUniforms(
    drawableSize: CGSize,
    playing: Bool,
    reactive: Bool,
    reduceMotion: Bool,
    now: CFTimeInterval = CACurrentMediaTime()
  ) -> AmbientUniforms {
    let width = Float(max(1.0, drawableSize.width))
    let height = Float(max(1.0, drawableSize.height))

    if reduceMotion {
      currentPalette = targetPalette
      lastFrameTime = nil
      return AmbientUniforms(
        resPlay: SIMD4<Float>(width, height, 0.0, 0.0),
        motion: SIMD4<Float>(motion, 0.3, 0.0, beatAge),
        primary: currentPalette.primary,
        highlight: currentPalette.highlight,
        deep: currentPalette.deep,
        adjacent: currentPalette.adjacent,
        base: currentPalette.base
      )
    }

    let rawDt: Double
    if let last = lastFrameTime {
      rawDt = max(0.0, now - last)
    } else {
      rawDt = 1.0 / 60.0
    }
    lastFrameTime = now
    let dt = Float(min(0.05, rawDt))

    // Palette crossfade (tau = 0.28 s, ~0.8 s perceptual transition).
    if needsPaletteCrossfade {
      let k = 1.0 - expf(-dt / 0.28)
      currentPalette.lerp(towards: targetPalette, factor: k)
      if !needsPaletteCrossfade {
        currentPalette = targetPalette
      }
    } else {
      currentPalette = targetPalette
    }

    // Play factor eases 0 <-> 1 with tau = 0.35 s.
    let playTarget: Float = playing ? 1.0 : 0.0
    play += (playTarget - play) * (1.0 - expf(-dt / 0.35))

    var targetEnergy: Float = 0.0
    var beatTriggered = false

    if playing {
      syntheticClock += dt
      if reactive {
        var rms: Float = 0.0
        var bassRms: Float = 0.0
        var sequence: UInt64 = 0
        PUAudioLevelsRead(&rms, &bassRms, &sequence)

        if sequence != lastSequence && sequence > 0 {
          lastSequence = sequence
          lastSequenceAdvanceTime = now
          ceiling = max(Float(0.02), max(rms, ceiling * 0.997))
          let normalized = max(Float(0.0), rms / ceiling)
          latestTargetEnergy = min(Float(1.0), powf(normalized, 1.5))

          if avgBass > 0.004 && bassRms > avgBass * 1.32 && (now - lastBeatTime) >= 0.24 {
            beatTriggered = true
            lastBeatTime = now
          }
          avgBass = avgBass == 0.0 ? bassRms : (avgBass * 0.9 + bassRms * 0.1)
        }

        if (now - lastSequenceAdvanceTime) <= 0.5 {
          targetEnergy = latestTargetEnergy
        } else {
          // Stream without audio tap or momentarily stalled >0.5 s: gentle breathing, no pulses.
          targetEnergy = 0.35 + 0.08 * sinf(syntheticClock * 1.4)
        }
      } else {
        targetEnergy = 0.35 + 0.08 * sinf(syntheticClock * 1.4)
      }
    }

    let energyTau: Float = targetEnergy > energy ? 0.08 : 0.45
    energy += (targetEnergy - energy) * (1.0 - expf(-dt / energyTau))

    let decayedPulse = pulse * expf(-dt / 0.3)
    if beatTriggered {
      let strength = max(Float(0.55), min(Float(1.0), latestTargetEnergy))
      pulse = max(strength, decayedPulse)
      beatAge = 0.0
    } else {
      pulse = decayedPulse
      beatAge = min(beatAge + dt, 60.0)
    }

    if !playing && !needsIdleEase {
      play = 0.0
      energy = 0.0
      pulse = 0.0
    }

    let speed = play * (0.55 + 0.9 * energy)
    motion += dt * speed

    return AmbientUniforms(
      resPlay: SIMD4<Float>(width, height, play, 0.0),
      motion: SIMD4<Float>(motion, energy, pulse * play, beatAge),
      primary: currentPalette.primary,
      highlight: currentPalette.highlight,
      deep: currentPalette.deep,
      adjacent: currentPalette.adjacent,
      base: currentPalette.base
    )
  }

  @discardableResult
  func draw(in view: MTKView, mode: AmbientMode, uniforms: AmbientUniforms) -> Bool {
    guard let pipeline = AmbientMetalLibrary.shared.cachedPipeline(for: mode),
          let commandQueue = AmbientMetalLibrary.shared.commandQueue,
          let drawable = view.currentDrawable,
          let passDescriptor = view.currentRenderPassDescriptor,
          let commandBuffer = commandQueue.makeCommandBuffer()
    else {
      return false
    }

    passDescriptor.colorAttachments[0].loadAction = .dontCare
    passDescriptor.colorAttachments[0].storeAction = .store

    guard let encoder = commandBuffer.makeRenderCommandEncoder(descriptor: passDescriptor) else {
      return false
    }

    var localUniforms = uniforms
    encoder.setRenderPipelineState(pipeline)
    encoder.setFragmentBytes(
      &localUniforms,
      length: MemoryLayout<AmbientUniforms>.stride,
      index: 0
    )
    encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
    encoder.endEncoding()

    if !view.framebufferOnly {
      schedulePixelReadbackIfNeeded(
        from: drawable.texture,
        into: commandBuffer,
        device: commandQueue.device
      )
    }

    commandBuffer.present(drawable)
    commandBuffer.commit()
    return true
  }

  private func schedulePixelReadbackIfNeeded(
    from texture: MTLTexture,
    into commandBuffer: MTLCommandBuffer,
    device: MTLDevice
  ) {
    if readbackCountdown > 0 {
      readbackCountdown -= 1
      return
    }
    guard texture.width >= 1, texture.height >= 1 else {
      return
    }

    readbackStateLock.lock()
    if readbackInFlight {
      readbackStateLock.unlock()
      return
    }
    readbackInFlight = true
    readbackStateLock.unlock()

    if readbackBuffer == nil {
      readbackBuffer = device.makeBuffer(
        length: AmbientRenderer.readbackBufferBytes,
        options: .storageModeShared
      )
    }
    guard let buffer = readbackBuffer,
          let blit = commandBuffer.makeBlitCommandEncoder()
    else {
      readbackStateLock.lock()
      readbackInFlight = false
      readbackStateLock.unlock()
      return
    }

    let centerX = texture.width / 2
    let centerY = texture.height / 2
    let topY = min(texture.height - 1, max(0, texture.height / 4))
    let pixelSize = MTLSize(width: 1, height: 1, depth: 1)

    blit.copy(
      from: texture,
      sourceSlice: 0,
      sourceLevel: 0,
      sourceOrigin: MTLOrigin(x: centerX, y: centerY, z: 0),
      sourceSize: pixelSize,
      to: buffer,
      destinationOffset: 0,
      destinationBytesPerRow: AmbientRenderer.readbackRowBytes,
      destinationBytesPerImage: AmbientRenderer.readbackRowBytes
    )
    blit.copy(
      from: texture,
      sourceSlice: 0,
      sourceLevel: 0,
      sourceOrigin: MTLOrigin(x: centerX, y: topY, z: 0),
      sourceSize: pixelSize,
      to: buffer,
      destinationOffset: AmbientRenderer.readbackRowBytes,
      destinationBytesPerRow: AmbientRenderer.readbackRowBytes,
      destinationBytesPerImage: AmbientRenderer.readbackRowBytes
    )
    blit.endEncoding()

    readbackCountdown = AmbientRenderer.readbackStrideFrames - 1

    let stateLock = readbackStateLock
    let texSize = "\(texture.width)x\(texture.height)"
    commandBuffer.addCompletedHandler { [weak self] completedBuffer in
      defer {
        stateLock.lock()
        self?.readbackInFlight = false
        stateLock.unlock()
      }
      guard completedBuffer.status == .completed else {
        return
      }
      let raw = buffer.contents()
      let centerHex = AmbientRenderer.formatBGRAHex(raw, offset: 0)
      let topHex = AmbientRenderer.formatBGRAHex(raw, offset: AmbientRenderer.readbackRowBytes)
      let diagnostics = AmbientDiagnostics.shared
      diagnostics.set("px", centerHex)
      diagnostics.set("pxTop", topHex)
      diagnostics.set("tex", texSize)
    }
  }

  private static func formatBGRAHex(_ raw: UnsafeMutableRawPointer, offset: Int) -> String {
    let b = Int(raw.load(fromByteOffset: offset, as: UInt8.self))
    let g = Int(raw.load(fromByteOffset: offset + 1, as: UInt8.self))
    let r = Int(raw.load(fromByteOffset: offset + 2, as: UInt8.self))
    return String(format: "#%02X%02X%02X", r, g, b)
  }
}
