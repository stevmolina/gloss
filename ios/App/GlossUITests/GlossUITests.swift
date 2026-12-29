import XCTest

/// Drives the real app on a simulator with real touches. scripts/ios.sh starts the local server it talks to.
final class GlossUITests: XCTestCase {
    private let app = XCUIApplication()
    private let env = ProcessInfo.processInfo.environment

    override func setUp() { continueAfterFailure = false }

    private func shot(_ name: String) {
        let name = name.hasPrefix("plan-") && UIDevice.current.userInterfaceIdiom == .pad ? "pad-" + name : name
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

    /// The state of sync is the name of the avatar.
    private func seeSynced(_ s: TimeInterval, _ line: UInt = #line) {
        let there = app.buttons["Profile, Synced"].waitForExistence(timeout: s)
        if !there { shot("failed-\(line)"); print(app.debugDescription) }
        XCTAssertTrue(there, "never synced", line: line)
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
        let below = expectation(for: NSPredicate { _, _ in self.app.buttons["Add a book"].firstMatch.frame.minY > bar }, evaluatedWith: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [below], timeout: 8), .completed, "the page must start below the status bar")
        sleep(1)
    }

    func test1ReadHoldAndAsk() {
        app.launch()
        // The first simulator launch can precede local networking. Retry an offline launch once.
        if !has("Continue with Google").waitForExistence(timeout: 40) {
            if has("You’re offline").exists {
                app.terminate()
                app.launch()
            }
        }
        see("Continue with Google", within: 25)
        sleep(2); shot("00-welcome")
        app.buttons["Read without an account"].tap()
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

        toggle("Explain").tap()
        see("Sign in to ChatGPT")
        shot("04-local-reading")
    }

    private func providerMode(_ mode: String, renewals: Int? = nil, replies: Int? = nil) {
        let done = expectation(description:"Stand-in ready")
        var request = URLRequest(url:URL(string:"http://127.0.0.1:19191/mode")!)
        request.httpMethod = "POST"
        request.httpBody = Data(mode.utf8)
        URLSession.shared.dataTask(with:request) { data, response, _ in
            defer { done.fulfill() }
            guard let data, let counts = try? JSONDecoder().decode([String:Int].self, from:data) else {
                XCTFail("Missing stand-in counts")
                return
            }
            if let renewals { XCTAssertEqual(counts["renewed"], renewals) }
            if let replies { XCTAssertEqual(counts["replies"], replies) }
            XCTAssertEqual((response as? HTTPURLResponse)?.statusCode,200)
        }.resume()
        wait(for:[done],timeout:6)
    }

    private func connectPlan(_ label: String) {
        let button = app.buttons["Sign in to ChatGPT"].firstMatch
        XCTAssertTrue(button.waitForExistence(timeout:10))
        button.tap()
        let spring = XCUIApplication(bundleIdentifier:"com.apple.springboard")
        for _ in 0..<18 {
            if has(label).waitForExistence(timeout:1) { return }
            for target in [spring,app] {
                let allow = target.buttons["Continue"].firstMatch
                if allow.exists && allow.isHittable { allow.tap() }
            }
        }
        shot("plan-error")
        XCTFail("No expected plan state: " + label)
    }


    private func localReader() {
        app.launchEnvironment["GLOSS_PLAN_TEST"] = "1"
        app.launch()
        see("Read without an account", within: 40)
        sleep(2)
        app.buttons["Read without an account"].tap()
        see("Read anything.")
        pageReady()
        app.buttons["Profile, Sign in"].firstMatch.tap()
        openRow("Answers")
        XCTAssertTrue(app.buttons["Sign in to ChatGPT"].waitForExistence(timeout: 10))
        sleep(1)
    }

    private func explainWithPlan(_ mode: String) {
        connectPlan("Signed in")
        see("Gloss sends your question")
        see("Usage")
        see("Sign out")
        shot("plan-connected")
        providerMode(mode)
        // Narrow screens dismiss this sheet by tapping the backdrop.
        let close = app.buttons["Close"].firstMatch
        if close.exists && close.isHittable { close.tap() } else { at(0.1, 0.1).tap() }
        XCTAssertTrue(app.buttons["Usage"].waitForNonExistence(timeout: 5))
        sleep(1)
        openFirstBook()
        app.swipeLeft(); sleep(1); app.swipeLeft(); sleep(1)
        at(0.5, 0.35).press(forDuration: 1.6)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5))
        toggle("Explain").tap()
    }

    func testPlanAnswer() {
        localReader()
        shot("plan-before")
        providerMode("decline")
        connectPlan("You didn’t allow it")
        shot("plan-declined")
        providerMode("wrongNonce")
        connectPlan("Couldn’t check that sign-in")
        providerMode("noScope")
        connectPlan("You didn’t allow it")
        providerMode("short")
        explainWithPlan("ok")
        see("The guests doubt the messenger")
        sleep(1)
        shot("plan-answer")
        providerMode("limit", renewals: 1, replies: 1)
        toggle("Translate").tap()
        see("reached your ChatGPT limit")
        shot("plan-limit")
    }

    func testPlanRevoked() {
        localReader()
        providerMode("ok")
        explainWithPlan("revoked")
        see("Sign in to ChatGPT again")
        shot("plan-revoked")
        providerMode("ok", renewals: 0, replies: 0)
    }

    func test2SkipPersists() {
        app.launch(); see("The Time Machine")
        XCTAssertFalse(app.buttons["Read without an account"].exists)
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
        openRow("Profile"); openRow("Reading"); openRow("Look"); shot("11-looks")
        toggle("Dark").tap(); sleep(1)
        app.terminate(); app.launch(); shot("12-dark-launch")
        // The library can still be blank after the app reports idle on relaunch.
        let read = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Start reading' OR label BEGINSWITH 'Continue reading'")).firstMatch
        let ready = expectation(for: NSPredicate { _, _ in
            read.exists && read.isHittable
        }, evaluatedWith: read)
        guard XCTWaiter.wait(for: [ready], timeout: 20) == .completed else {
            shot("failed-dark-library")
            XCTFail("No reading button became tappable after dark-mode relaunch")
            return
        }
        shot("13-dark-library")
        read.tap()
        see("pages left", within: 20); sleep(2) // A first page has "About this chapter" next to it.
        if button("Just read").exists { button("Just read").tap(); sleep(1) }
        at(0.5, 0.4).tap(); sleep(1); shot("14-dark-controls")
        button("Listen").tap(); sleep(3); shot("15-listening")
        XCTAssertFalse(has("can’t read aloud").exists)
        app.buttons["Done"].tap()
        XCUIDevice.shared.orientation = .landscapeLeft; sleep(3); shot("16-landscape")
        XCUIDevice.shared.orientation = .portrait; sleep(2)
    }

    func test4ListeningAndSleepTimer() {
        app.launch(); pageReady()
        let read = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Start reading' OR label BEGINSWITH 'Continue reading'")).firstMatch
        let ready = expectation(for: NSPredicate { _, _ in read.exists && read.isHittable }, evaluatedWith: read)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 20), .completed, "no reading button")
        read.tap()
        see("left", within: 20); sleep(2)
        if button("Just read").exists { button("Just read").tap(); sleep(1) }
        at(0.5, 0.4).tap(); sleep(1)
        button("Listen").tap()
        XCTAssertTrue(app.buttons["Pause"].waitForExistence(timeout: 15), "not reading")
        app.buttons["Sleep timer, off"].tap()
        XCTAssertTrue(toggle("15 min").waitForExistence(timeout: 5))
        toggle("15 min").tap()
        XCTAssertTrue(button("minutes left").waitForExistence(timeout: 10), "no timer")
        shot("18-listening-with-timer")
        app.buttons["Done"].tap()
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
        app.buttons["Profile, Sign in"].firstMatch.tap(); see("Your books on every device"); sleep(1); shot("40-sign-in")

        // Closing the system's window is quiet and leaves everything as it was.
        app.buttons["Continue with Google"].tap()
        XCTAssertTrue(system.buttons["Cancel"].waitForExistence(timeout: 15)); shot("41-google-asks"); system.buttons["Cancel"].tap()
        sleep(2); XCTAssertTrue(app.buttons["Continue with Google"].isHittable); XCTAssertFalse(has("That didn’t work").exists)

        app.buttons["Continue with Google"].tap()
        XCTAssertTrue(system.buttons["Continue"].waitForExistence(timeout: 15)); system.buttons["Continue"].tap()
        openAccount(); see("owner@example.com"); see("Synced just now", within: 40); shot("42-signed-in")
        openRow("Data"); see("no limit", within: 25); app.buttons["Profile"].firstMatch.tap(); sleep(1)

        app.buttons["Sign out"].tap(); see("Your books and notes are still here.")
        XCTAssertTrue(button("The Time Machine").exists || has("The Time Machine").exists, "signing out must keep the books"); sleep(4)
        app.buttons["Profile, Sign in"].firstMatch.tap()
        signInWithPassword(); openAccount(); see("Synced just now", within: 40); sleep(1); shot("43-password-signed-in")
        openRow("Data"); see("no limit", within: 25)
        app.terminate(); app.launch(); sleep(3); openAccount(); button("password").tap(); see("Sync now"); shot("44-still-signed-in-after-a-restart")
    }

    private func openAccount() {
        XCTAssertTrue(app.buttons["Profile, Synced"].waitForExistence(timeout: 40))
        app.buttons["Profile, Synced"].firstMatch.tap()
    }

    /// A row in Profile is one button, named by its title and its value.
    private func openRow(_ name: String) {
        let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 10)); row.tap(); sleep(1)
    }

    private func signInWithPassword() {
        let field = app.secureTextFields.firstMatch
        // From Profile the password is one link further.
        if !field.waitForExistence(timeout: 3) { app.buttons["Other ways to sign in"].firstMatch.tap() }
        XCTAssertTrue(field.waitForExistence(timeout: 10)); field.tap(); field.typeText("correct horse battery\n")
    }

    private func assertReadingButtonVisible() {
        let read = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Start reading' OR label BEGINSWITH 'Continue reading'")).firstMatch
        XCTAssertTrue(read.waitForExistence(timeout: 10))
        let frame = read.frame
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        XCTAssertFalse(frame.isEmpty)
        XCTAssertTrue(app.frame.contains(frame), "Reading button \(frame) outside \(app.frame)")
        XCTAssertTrue(read.isHittable)
    }

    /// iPad only, after the iPhone: a new device signs in, gets the books, opens one at the same place, and answers work without a code.
    func testPadSignIn() {
        XCUIDevice.shared.orientation = .landscapeLeft
        app.launch(); see("Continue with Google"); sleep(2); shot("50-pad-new-device")
        app.buttons["Other ways to sign in"].tap(); see("Sign in with a password"); sleep(1); shot("51-pad-sign-in")
        signInWithPassword(); seeSynced(40)
        see("Frankenstein", within: 40); see("Meditations"); sleep(4); shot("52-pad-library-arrived")
        assertReadingButtonVisible()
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
        app.launch(); see("Continue with Google"); sleep(2); shot("20-pad-first-start")
        app.buttons["Other ways to sign in"].tap(); signInWithPassword(); seeSynced(40); sleep(2)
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
        assertReadingButtonVisible()
        turn(.portrait); shot("31-pad-library-portrait")
    }

    private func openAnyBook() {
        for t in ["Continue reading", "Start reading", "The Time Machine"] where button(t).exists { button(t).tap(); break }
        see("pages left", within: 20); sleep(2) // A first page has "About this chapter" next to it.
        if button("Just read").exists { button("Just read").tap(); sleep(1) }
    }
}

extension GlossUITests {
    // The test-only page allows connections to bundled files only.
    func testGraphOffline() {
        let pad = UIDevice.current.userInterfaceIdiom == .pad
        XCUIDevice.shared.orientation = pad ? .landscapeLeft : .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        let prefix = pad ? "graphPad-" : "graphPhone-"
        func tap(_ name: String) {
            let b = button(name)
            XCTAssertTrue(b.waitForExistence(timeout: 10), name)
            b.tap()
            sleep(1)
        }
        app.launch()
        see("Kept")
        sleep(2)
        tap("Kept")
        shot(prefix + "list")
        let search = has("Search highlights and notes")
        search.tap()
        search.typeText("believed")
        tap("More")
        tap("Practice (1)")
        see("Complete the passage")
        tap("Show answer")
        see("Who gets believed?")
        shot(prefix + "filtered")
        tap("Done")
        tap("Clear")
        tap("Knowledge graph")
        see("Search graph")
        shot(prefix + "map")
        tap("As a list")
        shot(prefix + "focus")
        tap("Links to")
        see("Backlink")
        shot(prefix + "backlink")
        tap("Practice connection")
        see("How do these two passages differ")
        shot(prefix + "practice")
        tap("Show answer")
        see("same demonstration")
        shot(prefix + "answer")
        tap("Done")
        // WebKit can auto-scroll Export to y=0, under the status bar.
        let exportButton = button("Export")
        XCTAssertTrue(exportButton.waitForExistence(timeout: 5))
        let top: CGFloat = pad ? 80 : 64
        if exportButton.frame.minY < top || !exportButton.isHittable {
            at(0.10, 0.35).press(forDuration: 0.05, thenDragTo: at(0.10, 0.78))
        }
        let visible = expectation(for: NSPredicate { _, _ in
            exportButton.frame.minY >= top && exportButton.isHittable
        }, evaluatedWith: exportButton)
        XCTAssertEqual(XCTWaiter.wait(for: [visible], timeout: 5), .completed, "Export must clear the top bars")
        shot(prefix + "export-ready")
        exportButton.tap()
        // The export sheet now shows a summary. test/graph.mjs checks
        // both directions in the copied Markdown without reading a device clipboard.
        see("as linked notes")
        tap("Another way to take them")
        tap("One long note")
        tap("Copy")
        see("Copied")
        shot(prefix + "export")
        app.terminate()
        app.launch()
        see("Kept")
        sleep(2)
        tap("Kept")
        tap("Knowledge graph")
        tap("As a list")
        tap("Links to")
        tap("Open in book")
        see("Highlight")
        see("The fact is, the Time Traveller")
        sleep(1)
        shot(prefix + "source")
    }

    func testStudySync() {
        let pad = UIDevice.current.userInterfaceIdiom == .pad
        let prefix = pad ? "studyPad-" : "studyPhone-"
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        if pad {
            see("Other ways to sign in", within: 40)
            sleep(2)
            app.buttons["Other ways to sign in"].tap()
        } else {
            XCTAssertTrue(app.buttons["Profile, Sign in"].firstMatch.waitForExistence(timeout: 40))
            sleep(2)
            app.buttons["Profile, Sign in"].firstMatch.tap()
        }
        signInWithPassword()
        seeSynced(60)
        sleep(3)
        app.buttons["Kept"].firstMatch.tap()
        button("More").tap()
        see("Ask Kept", within: 30)
        button("Ask Kept").tap()
        let picks = app.descendants(matching: .any).matching(NSPredicate(format: "elementType == %d OR elementType == %d", XCUIElement.ElementType.checkBox.rawValue, XCUIElement.ElementType.switch.rawValue))
        XCTAssertTrue(picks.element(boundBy: 1).waitForExistence(timeout: 10))
        for i in 0...1 { picks.element(boundBy: i).tap() }
        let question = app.textViews.firstMatch
        question.tap()
        question.typeText("Who would be believed?")
        button("Ask about 2").tap()
        see("Filby would be believed.", within: 25)
        see("The guests distrust the traveller.")
        shot(prefix + "answer")
        for i in 1...2 {
            button("[\(i)] The Time Machine").tap()
            see("Back to answer")
            sleep(2)
            shot(prefix + "source-\(i)")
            button("Back to answer").tap()
            see("Practice answer")
        }
        button("Back to passages").tap()
        button("Close").tap()
        app.buttons["Library"].firstMatch.tap()
        openAccount()
        app.buttons["Sign out"].tap()
        see("Your books and notes are still here.")
        app.buttons["Kept"].firstMatch.tap()
        button("More").tap()
        see("Ask Kept")
        button("Ask Kept").tap()
        see("AI is unavailable for this account")
        shot(prefix + "signed-out")
    }
}
