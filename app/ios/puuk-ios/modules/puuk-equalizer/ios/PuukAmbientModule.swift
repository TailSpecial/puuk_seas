import ExpoModulesCore
import Metal

public final class PuukAmbientModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PuukAmbient")

    Function("isSupported") { () -> Bool in
      MTLCreateSystemDefaultDevice() != nil
    }

    Function("debugStatus") { () -> [String: Any] in
      AmbientDiagnostics.shared.snapshot()
    }

    Function("shaderState") { () -> String in
      AmbientMetalLibrary.shared.prewarm()
      return AmbientMetalLibrary.shared.stateName
    }

    View(PuukAmbientView.self) {
      Prop("mode", "lava") { (view: PuukAmbientView, mode: String) in
        view.setMode(mode)
      }

      Prop("primaryColor") { (view: PuukAmbientView, hex: String?) in
        view.setPaletteColor("primary", hex)
      }

      Prop("highlightColor") { (view: PuukAmbientView, hex: String?) in
        view.setPaletteColor("highlight", hex)
      }

      Prop("deepColor") { (view: PuukAmbientView, hex: String?) in
        view.setPaletteColor("deep", hex)
      }

      Prop("adjacentColor") { (view: PuukAmbientView, hex: String?) in
        view.setPaletteColor("adjacent", hex)
      }

      Prop("baseColor") { (view: PuukAmbientView, hex: String?) in
        view.setPaletteColor("base", hex)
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
