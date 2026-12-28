import XCTest

/// Drives the real app on a simulator with real touches. scripts/ios.sh starts the local server it talks to.
final class GlossUITests: XCTestCase {
    private let app = XCUIApplication()
    private let env = ProcessInfo.processInfo.environment

    override func setUp() { continueAfterFailure = false }

    private func shot(_ name: String) {
        let png = XCUIScreen.main.screenshot().pngRepresentation
        XCTAssertNoThrow(try png.write(to: URL(fileURLWithPath: env["SHOTS"] ?? NSTemporaryDirectory()).appendingPathComponent(name + ".png")))
    }

    private func has(_ text: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    }

    private func see(_ text: String, within s: TimeInterval = 15, _ line: UInt = #line) {
        let there = has(text).waitForExistence(timeout: s)
        if !there { shot("failed-\(line)"); print(app.debugDescription) }
        XCTAssertTrue(there, "never saw: \(text)", line: line)
    }

    private func button(_ text: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    }

    /// iOS calls a button with an on and off state a switch, so this looks at the name only.
    private func toggle(_ name: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
    }

    private func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }

    private func openFirstBook() {
        if button("The Time Machine").waitForExistence(timeout: 20) { button("The Time Machine").tap() }
        see("left in this chapter", within: 20)
        sleep(2)
    }

    /// A start is covered until the page knows the notch. The tests can see through the cover, but a tap is lost there.
    private func pageReady() {
        let below = expectation(for: NSPredicate { _, _ in self.app.buttons["Change the look"].frame.minY > 50 }, evaluatedWith: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [below], timeout: 8), .completed, "the page must start below the status bar")
        sleep(1)
    }

    func test1ReadHoldAndAsk() {
        app.launch()
        see("Read anything.")
        XCTAssertFalse(has("Home Screen").exists, "the app must not ask to be installed")
        pageReady(); shot("01-library")
        openFirstBook()
        app.swipeLeft(); sleep(1); app.swipeLeft(); sleep(1)
        shot("02-page")

        at(0.5, 0.35).press(forDuration: 1.6)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5))
        XCTAssertFalse(app.menuItems["Copy"].exists || app.menuItems["Look Up"].exists, "the iOS text menu must stay away")
        sleep(1); shot("03-sentence-held")

        // Without a code the app says so and offers the place to type it.
        toggle("Explain").tap()
        XCTAssertTrue(button("Switch it on").waitForExistence(timeout: 5)); button("Switch it on").tap()
        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 5)); field.tap(); field.typeText("test-code"); sleep(1); shot("04-code")
        field.typeText("\n")
        see("The companion is on.")

        // The first words must show while the rest is still being written.
        sleep(1); at(0.5, 0.35).press(forDuration: 0.8)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5)); toggle("Explain").tap()
        see("First words of the answer.")
        XCTAssertFalse(has("The rest of it.").exists, "the answer arrived in one piece")
        see("The rest of it.")
        sleep(1); shot("05-answer")
    }

    func test2CodeFromALink() {
        app.launch(); app.terminate()
        app.open(URL(string: "gloss://key?k=wrong")!)
        see("That code doesn’t work.", within: 25); shot("06-wrong-code-cold-start")
        sleep(4)
        app.open(URL(string: "gloss://key?k=test-code")!)
        see("The companion is on."); shot("07-code-while-running")
    }

    func test3BookFromAnotherApp() {
        app.launch(); app.terminate()
        app.open(URL(fileURLWithPath: env["BOOKS"]! + "/frankenstein.epub"))
        see("left in this chapter", within: 30); sleep(2); shot("08-book-cold-start")
        app.open(URL(fileURLWithPath: env["BOOKS"]! + "/meditations.epub"))
        sleep(6); shot("09-book-while-running")
        app.terminate(); app.launch()
        see("Meditations"); see("Frankenstein"); sleep(1); shot("10-library-with-books")
    }

    func test4DarkLandscapeAndListen() {
        app.launch(); pageReady()
        app.buttons["Change the look"].tap(); sleep(1); shot("11-looks")
        toggle("Dark").tap(); sleep(1)
        app.terminate(); app.launch(); shot("12-dark-launch"); sleep(2); shot("13-dark-library")
        openAnyBook()
        at(0.5, 0.4).tap(); sleep(1); shot("14-dark-controls")
        button("Listen").tap(); sleep(3); shot("15-listening")
        XCTAssertFalse(has("can’t read aloud").exists)
        app.buttons["Done"].tap()
        XCUIDevice.shared.orientation = .landscapeLeft; sleep(3); shot("16-landscape")
        XCUIDevice.shared.orientation = .portrait; sleep(2)
    }

    func test5AddABook() {
        app.launch(); pageReady()
        app.buttons["Add a book"].firstMatch.tap(); sleep(1)
        app.buttons["Choose a file"].tap(); sleep(4); shot("17-file-picker")
        print(app.debugDescription)
    }

    private func openAnyBook() {
        for t in ["Continue reading", "Start reading", "The Time Machine"] where button(t).exists { button(t).tap(); break }
        see("in this chapter", within: 20); sleep(2)
        if button("Just read").exists { button("Just read").tap(); sleep(1) }
    }
}
