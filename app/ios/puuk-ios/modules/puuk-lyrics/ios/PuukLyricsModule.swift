import UIKit
import ExpoAudio
import ExpoModulesCore

public final class PuukLyricsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PuukLyrics")
    View(PuukLyricsView.self) {
      Events("onLinePress", "onDragStart", "onInteractionEnd")
      Prop("document") { (view, json: String) in view.load(json) }
      Prop("player") { (view, player: AudioPlayer?) in view.player = player }
      Prop("attempt") { (view, attempt: String) in view.attempt = attempt }
      Prop("position") { (view, time: Double) in view.fallbackTime = time }
      Prop("visible") { (view, visible: Bool) in view.visible = visible }
      Prop("fontScale") { (view, scale: Double) in view.fontScale = CGFloat(scale) }
      Prop("topInset") { (view, top: Double) in view.topInset = CGFloat(top) }
      Prop("bottomInset") { (view, bottom: Double) in view.bottomInset = CGFloat(bottom) }
      Prop("smoothScroll") { (view, enabled: Bool) in view.smoothScroll = enabled }
      Prop("compact") { (view, compact: Bool) in view.compact = compact }
      Prop("emptyText") { (view, text: String) in view.emptyText = text }
      Prop("seekHint") { (view, text: String) in view.seekHint = text }
      OnViewDidUpdateProps { (view: PuukLyricsView) in view.commitProps() }
    }
  }
}
