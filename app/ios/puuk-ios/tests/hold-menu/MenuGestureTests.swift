import XCTest

final class MenuGestureTests: XCTestCase {
    let app = XCUIApplication()
    let center = CGVector(dx: 0.5, dy: 0.5)

    private var track: XCUIElement {
        app.descendants(matching: .any)["track-row"]
    }

    private func action(_ title: String) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", title)).firstMatch
    }

    override func setUp() {
        super.setUp()
        continueAfterFailure = false
        app.launch()
    }

    func testSlideFromAlbumToArtistInOpenMenu() {
        track.press(forDuration: 0.9)
        let album = action("Album")
        let artist = action("Artist")
        XCTAssertTrue(artist.waitForExistence(timeout: 4))
        album.coordinate(withNormalizedOffset: center).press(forDuration: 0.25,
            thenDragTo: artist.coordinate(withNormalizedOffset: center), withVelocity: .slow, thenHoldForDuration: 0.2)
        XCTAssertEqual(app.staticTexts["result"].label, "Artist")
    }

    func testContinuousHoldFromRowToLastAction() {
        track.press(forDuration: 0.9)
        let artist = action("Artist")
        XCTAssertTrue(artist.waitForExistence(timeout: 4))
        let point = CGPoint(x: artist.frame.midX, y: artist.frame.midY)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.9)).tap()
        let destination = app.coordinate(withNormalizedOffset: .zero)
            .withOffset(CGVector(dx: point.x, dy: point.y))
        track.coordinate(withNormalizedOffset: center).press(forDuration: 0.9,
            thenDragTo: destination, withVelocity: .slow, thenHoldForDuration: 0.2)
        XCTAssertEqual(app.staticTexts["result"].label, "Artist")
    }

    func testDragPastMenuIntoTextField() {
        let source = track.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5))
        let field = app.textFields["target"]
        let target = field.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5))
        source.press(forDuration: 0.9, thenDragTo: target, withVelocity: .slow, thenHoldForDuration: 1)
        let expected = "https://web.puuk.fun/track/12345678-1234-4234-8234-123456789abc"
        let inserted = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", expected), object: field)
        XCTAssertEqual(XCTWaiter.wait(for: [inserted], timeout: 4), .completed)
    }
}
