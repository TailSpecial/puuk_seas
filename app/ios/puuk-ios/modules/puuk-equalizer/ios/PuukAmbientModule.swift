import ExpoModulesCore
import Metal

public final class PuukAmbientModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PuukAmbient")

    Function("isSupported") { () -> Bool in
      MTLCreateSystemDefaultDevice() != nil
    }

    View(PuukAmbientView.self) {
      Prop("mode", "lava") { (view: PuukAmbientView, mode: String) in
        view.setMode(mode)
      }

      Prop("palette") { (view: PuukAmbientView, palette: [String: Any]?) in
        view.setPalette(palette)
      }

      Prop("playing", false) { (view: PuukAmbientView, playing: Bool) in
        view.setPlaying(playing)
      }

      Prop("active", true) { (view: PuukAmbientView, active: Bool) in
        view.setActive(active)
      }

      Prop("reduceMotion", false) { (view: PuukAmbientView, reduceMotion: Bool) in
        view.setReduceMotion(reduceMotion)
      }

      Prop("reactive", true) { (view: PuukAmbientView, reactive: Bool) in
        view.setReactive(reactive)
      }

      OnViewDidUpdateProps { (view: PuukAmbientView) in
        view.commitProps()
      }
    }
  }
}
