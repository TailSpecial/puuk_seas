import UIKit
import XCTest

final class LyricsRenderTests: XCTestCase {
  @MainActor
  private func render(_ text: String, width: CGFloat, scale: CGFloat) -> UIImage {
    let model = LyricRow(type: nil, text: text, time: 9.29, segments: nil)
    let layout = LyricLayout(row: model, synced: true, scale: scale, width: width, y: 0)
    let row = LyricRowView(index: 0, row: model, layout: layout, width: width, synced: true)
    row.focus(active: 0, manual: false, positionShift: 0, animate: false)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    return UIGraphicsImageRenderer(size: row.bounds.size, format: format).image {
      row.layer.render(in: $0.cgContext)
    }
  }

  @MainActor
  func testWrappedLRCActuallyPaintsTheLastWord() throws {
    // Change only the final glyphs. The first visual line must match, and visible
    // pixels on the last line must differ even with a large accessibility font.
    for (width, scale) in [(315.0, 1.0), (260.0, 1.35)] {
      for separator in [" ", "\n"] {
        let prefix = "You're now listening to" + separator + "Camp Vamps Radio, "
        let image = render(prefix + "bitch", width: width, scale: scale)
        let changed = render(prefix + "batch", width: width, scale: scale)
        let first = try XCTUnwrap(image.cgImage)
        let second = try XCTUnwrap(changed.cgImage)
        XCTAssertEqual(first.height, second.height)
        let line = CGFloat(ceil(33 * scale))
        XCTAssertGreaterThanOrEqual(CGFloat(first.height), 48 + 2 * line - 2)
        func crop(_ source: CGImage, y: CGFloat) throws -> Data {
          let rect = CGRect(x: 0, y: y, width: width, height: line)
          let cropped = try XCTUnwrap(source.cropping(to: rect))
          return try XCTUnwrap(UIImage(cgImage: cropped).pngData())
        }
        XCTAssertEqual(try crop(first, y: 24), try crop(second, y: 24))
        XCTAssertNotEqual(try crop(first, y: CGFloat(first.height) - 24 - line),
                          try crop(second, y: CGFloat(second.height) - 24 - line))
      }
    }
  }
}
