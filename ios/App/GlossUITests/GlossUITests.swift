import XCTest

/// Drives the real app on a simulator with real touches. scripts/ios.sh starts the local server it talks to.
final class GlossUITests: XCTestCase {
    private let app = XCUIApplication()
    private let env = ProcessInfo.processInfo.environment

    override func setUp() { continueAfterFailure = false }

    func testDevicePlan() {
        app.launchEnvironment["GLOSS_PLAN_TEST"] = "1"
        app.launch()
        let spring = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for _ in 0..<45 {
            if has("Plan checks passed").waitForExistence(timeout: 1) { shot("passed"); return }
            if has("Plan failed").exists { break }
            for target in [spring, app] {
                let button = target.buttons["Continue"].firstMatch
                if button.exists && button.isHittable { button.tap() }
            }
        }
        shot("failed")
        XCTFail("No successful plan check")
    }

    func testLoopback() {
        var passed = 0
        for mode in ["session", "safari"] {
            app.launchEnvironment["LOOPBACK"] = mode
            app.launch()
            let spring = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            for _ in 0..<18 {
                if has("Loopback verified " + mode).waitForExistence(timeout: 1) {
                    passed += 1
                    print("Verified callback via " + mode)
                    break
                }
                for target in [spring, app] {
                    let button = target.buttons["Continue"].firstMatch
                    if button.exists && button.isHittable { button.tap() }
                }
            }
            shot(mode)
            app.terminate()
        }
        XCTAssertGreaterThan(passed, 0)
    }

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
        let bar: CGFloat = UIDevice.current.userInterfaceIdiom == .pad ? 24 : 50 // An iPad has no notch.
        let below = expectation(for: NSPredicate { _, _ in self.app.buttons["Change the look"].frame.minY > bar }, evaluatedWith: nil)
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

    /// Signing in with Google and with the password, and out again. Google is a stand-in here; the system's sign-in window is the real one.
    func test6SignIn() {
        app.launch(); pageReady()
        let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        app.buttons["Account"].tap(); see("Your books on every device"); sleep(1); shot("40-sign-in")

        // Closing the system's window is quiet and leaves everything as it was.
        app.buttons["Sign in with Google"].tap()
        XCTAssertTrue(system.buttons["Cancel"].waitForExistence(timeout: 15)); shot("41-google-asks"); system.buttons["Cancel"].tap()
        sleep(2); XCTAssertTrue(app.buttons["Sign in with Google"].isHittable); XCTAssertFalse(has("That didn’t work").exists)

        app.buttons["Sign in with Google"].tap()
        XCTAssertTrue(system.buttons["Continue"].waitForExistence(timeout: 15)); system.buttons["Continue"].tap()
        see("No limit", within: 25); see("owner@example.com"); see("Just now", within: 40); shot("42-signed-in")

        app.buttons["Sign out"].tap(); see("Your books and notes are still here.")
        XCTAssertTrue(button("The Time Machine").exists || has("The Time Machine").exists, "signing out must keep the books"); sleep(4)
        app.buttons["Account"].tap()
        signInWithPassword(); see("No limit", within: 25); see("Just now", within: 40); sleep(1); shot("43-password-signed-in")
        app.terminate(); app.launch(); sleep(3); app.buttons["Account"].tap(); see("Sync now"); shot("44-still-signed-in-after-a-restart")
    }

    private func signInWithPassword() {
        let field = app.secureTextFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10)); field.tap(); field.typeText("correct horse battery\n")
    }

    /// iPad only, after the iPhone: a new device signs in, gets the books, opens one at the same place, and answers work without a code.
    func testPadSignIn() {
        XCUIDevice.shared.orientation = .landscapeLeft
        app.launch(); see("Read anything."); pageReady(); shot("50-pad-new-device")
        app.buttons["Account"].tap(); see("Your books on every device"); sleep(1); shot("51-pad-sign-in")
        signInWithPassword(); see("No limit", within: 25)
        app.buttons["Close"].tap(); see("Frankenstein", within: 40); see("Meditations"); sleep(4); shot("52-pad-library-arrived")
        openAnyBook(); shot("53-pad-synced-book")
        at(0.25, 0.4).press(forDuration: 1.2)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5)); toggle("Explain").tap()
        see("The rest of it.", within: 25); XCTAssertFalse(has("Switch it on").exists, "someone signed in needs no code"); shot("54-pad-answer-without-a-code")
    }

    /// iPad only: two pages when it lies on its side, the answer beside the sentence, and turns that lose nothing.
    func testPad() {
        let turn = { (o: UIDeviceOrientation) in XCUIDevice.shared.orientation = o; sleep(3) }
        let foot = { () -> String in self.see("in this chapter"); return self.has("in this chapter").label }
        turn(.portrait)
        app.launch(); see("Read anything."); pageReady(); shot("20-pad-first-start")
        app.open(URL(string: "gloss://key?k=test-code")!); see("The companion is on."); sleep(4)
        openAnyBook()
        app.swipeLeft(); sleep(1); app.swipeLeft(); sleep(1); shot("21-pad-portrait")
        let place = foot()

        turn(.landscapeLeft); shot("22-pad-two-pages")
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        turn(.portrait); XCTAssertEqual(foot(), place, "a turn and back must keep the page")

        // Upright: the actions stand by the sentence, the answer comes from below.
        at(0.5, 0.35).press(forDuration: 1.2)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5)); sleep(1); shot("23-pad-portrait-held")
        XCTAssertLessThan(toggle("Explain").frame.midY, app.frame.height * 0.7, "the actions must be near the sentence")
        toggle("Explain").tap(); see("The rest of it."); sleep(1); shot("24-pad-portrait-answer")

        // On its side with the answer open: the panel takes the right half and the answer is still there.
        turn(.landscapeLeft); shot("25-pad-answer-turned")
        XCTAssertTrue(has("The rest of it.").exists, "the turn lost the answer")
        let close = app.buttons["Close"]
        XCTAssertTrue(close.exists); XCTAssertGreaterThan(close.frame.minX, app.frame.width / 2)
        close.tap(); sleep(1); XCTAssertFalse(toggle("Explain").exists, "the panel must close")

        // A sentence on the right page.
        at(0.75, 0.35).press(forDuration: 1.2)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5)); sleep(1); shot("26-pad-right-page-held")
        XCTAssertFalse(app.menuItems["Copy"].exists || app.menuItems["Look Up"].exists, "the iOS text menu must stay away")
        toggle("Explain").tap(); see("The rest of it."); sleep(1); shot("27-pad-answer-beside")
        XCTAssertGreaterThan(toggle("Explain").frame.minX, app.frame.width / 2)

        // The real keyboard must not hide the question, and a turn must not lose it.
        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 5)); field.tap(); field.typeText("Who is Filby?"); sleep(1); shot("28-pad-keyboard")
        let keys = app.keyboards.firstMatch
        func inSight() { if keys.exists { XCTAssertLessThanOrEqual(field.frame.maxY, keys.frame.minY + 1, "the keyboard hides the question") } }
        inSight()
        print("keyboard on screen: \(keys.exists) \(keys.exists ? keys.frame : .zero) field \(field.frame)")
        XCTAssertGreaterThanOrEqual(toggle("Explain").frame.minY, 0, "the keyboard pushed the panel off the screen")
        turn(.portrait); shot("29-pad-question-turned")
        XCTAssertEqual(field.value as? String, "Who is Filby?", "the turn lost the question"); inSight()
        turn(.landscapeLeft); shot("29b-pad-question-turned-back")
        XCTAssertGreaterThan(toggle("Explain").frame.minX, app.frame.width / 2, "two pages must stay while typing")
        XCTAssertGreaterThanOrEqual(toggle("Explain").frame.minY, 0)
        XCTAssertEqual(field.value as? String, "Who is Filby?"); inSight()
        app.terminate(); app.launch(); sleep(3); shot("30-pad-library"); see("Continue reading")
        turn(.portrait); shot("31-pad-library-portrait")
    }

    private func openAnyBook() {
        for t in ["Continue reading", "Start reading", "The Time Machine"] where button(t).exists { button(t).tap(); break }
        see("in this chapter", within: 20); sleep(2)
        if button("Just read").exists { button("Just read").tap(); sleep(1) }
    }
}
