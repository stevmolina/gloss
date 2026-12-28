// Insert in GlossUITests, on an isolated simulator install with the loopback fixture running.
    private func providerMode(_ mode: String) {
        let done = expectation(description:"Stand-in ready")
        var request = URLRequest(url:URL(string:"http://127.0.0.1:19191/mode")!)
        request.httpMethod = "POST"
        request.httpBody = Data(mode.utf8)
        URLSession.shared.dataTask(with:request) { _, response, _ in
            XCTAssertEqual((response as? HTTPURLResponse)?.statusCode,200)
            done.fulfill()
        }.resume()
        wait(for:[done],timeout:6)
    }

    private func connectPlan(_ label: String) {
        let button = app.buttons["Continue with ChatGPT"].firstMatch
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

    func testPersonalPlan() {
        app.launchEnvironment["GLOSS_PLAN_TEST"] = "1"
        app.launch()
        see("Read without an account")
        sleep(1)
        app.buttons["Read without an account"].tap()
        pageReady()
        app.buttons["Sign in"].firstMatch.tap()
        see("Continue with ChatGPT")
        shot("plan-before")
        providerMode("decline")
        connectPlan("Permission declined")
        providerMode("wrongNonce")
        connectPlan("Couldn’t verify")
        providerMode("noScope")
        connectPlan("Permission declined")
        providerMode("short")
        connectPlan("Got it")
        shot("plan-welcome")
        app.buttons["Got it"].tap()
        see("Using ChatGPT plan")
        shot("plan-connected")
        providerMode("ok")
        app.buttons["Close"].firstMatch.tap()
        openFirstBook()
        app.swipeLeft(); sleep(1); app.swipeLeft(); sleep(1)
        at(0.5, 0.35).press(forDuration: 1.6)
        XCTAssertTrue(toggle("Explain").waitForExistence(timeout: 5))
        toggle("Explain").tap()
        see("The guests doubt the messenger")
        shot("plan-answer")
    }
