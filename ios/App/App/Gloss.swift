import AVFAudio
import Capacitor
import UIKit

// The native half of web/native.js.

/// Shows the reader. A plain view in the last page colour covers it until the first page is drawn, so nothing white flashes.
final class GlossViewController: CAPBridgeViewController {
    private static let saved = "page"
    private let cover = UIView()

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GlossPlugin())
        bridge?.registerPluginInstance(AccountPlugin())
        bridge?.registerPluginInstance(ChatPlanPlugin())
        bridge?.registerPluginInstance(ListeningPlugin())
        // Reading aloud is heard with the phone on silent, as in other book apps.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    }

    override func viewDidLoad() {
        let last = UserDefaults.standard.string(forKey: Self.saved).flatMap { UIColor.capacitor.color(fromHex: $0) }
        fill(last ?? UIColor(named: "Launch") ?? .systemBackground)
        cover.frame = view.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(cover)
        super.viewDidLoad()
        // If the page never answers, show whatever is there.
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.uncover() }
    }

    /// The window's style colours the status bar, the keyboard and menus to match the theme.
    /// With a theme that follows the system, the window is left to the system: forcing a style would hide its changes from the page.
    func paint(_ hex: String, dark: Bool, auto: Bool) {
        guard let color = UIColor.capacitor.color(fromHex: hex) else { return }
        // Before the next start the system may change, so the launch colour, which has both, covers that one.
        if auto { UserDefaults.standard.removeObject(forKey: Self.saved) } else { UserDefaults.standard.set(hex, forKey: Self.saved) }
        fill(color)
        view.window?.overrideUserInterfaceStyle = auto ? .unspecified : dark ? .dark : .light
    }

    func uncover() {
        guard cover.superview != nil else { return }
        UIView.animate(withDuration: 0.15, animations: { self.cover.alpha = 0 }, completion: { _ in self.cover.removeFromSuperview() })
    }

    private func fill(_ color: UIColor) {
        cover.backgroundColor = color
        webView?.backgroundColor = color
        webView?.scrollView.backgroundColor = color
        view.window?.backgroundColor = color
    }
}

@objc(GlossPlugin)
final class GlossPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "GlossPlugin"
    let jsName = "Gloss"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "paint", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ready", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tap", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "define", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "done", returnType: CAPPluginReturnPromise)
    ]
    private var page: GlossViewController? { bridge?.viewController as? GlossViewController }

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(opened(_:)), name: .capacitorOpenURL, object: nil)
        guard UIDevice.current.userInterfaceIdiom == .pad else { return }
        // The second one counts after a turn, when the page has its new size.
        for name in [UIResponder.keyboardWillChangeFrameNotification, UIResponder.keyboardDidChangeFrameNotification, UIResponder.keyboardWillHideNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(keyboard(_:)), name: name, object: nil)
        }
    }

    /// How much of the page the keyboard covers. A floating keyboard covers nothing: the person can move it.
    @objc private func keyboard(_ note: Notification) {
        guard let view = webView, let screen = view.window?.screen, let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let keys = view.convert(end, from: screen.coordinateSpace), docked = keys.maxY >= view.bounds.height - 1
        let hidden = note.name == UIResponder.keyboardWillHideNotification || !docked
        notifyListeners("keyboard", data: ["height": hidden ? 0 : max(0, view.bounds.height - keys.minY)])
    }

    /// A gloss:// link or a book from another app. It waits until the page asks for it, so a cold start loses nothing.
    @objc private func opened(_ note: Notification) {
        guard let url = (note.object as? [String: Any])?["url"] as? URL else { return }
        notifyListeners("open", data: ["url": url.absoluteString], retainUntilConsumed: true)
    }

    @objc func paint(_ call: CAPPluginCall) {
        let hex = call.getString("bg", "#ffffff"), dark = call.getBool("dark", false), auto = call.getBool("auto", false)
        DispatchQueue.main.async { self.page?.paint(hex, dark: dark, auto: auto); call.resolve() }
    }

    @objc func ready(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.page?.uncover(); call.resolve() }
    }

    @objc func tap(_ call: CAPPluginCall) {
        DispatchQueue.main.async { UIImpactFeedbackGenerator(style: .light).impactOccurred(); call.resolve() }
    }

    /// Apple's own dictionary, over the page. It also opens without the word, where dictionaries can be added.
    @objc func define(_ call: CAPPluginCall) {
        let word = call.getString("word", "")
        DispatchQueue.main.async {
            guard !word.isEmpty, let page = self.bridge?.viewController, page.presentedViewController == nil else { return call.resolve(["found": false]) }
            let dictionary = UIReferenceLibraryViewController(term: word)
            // A sheet on the iPad, not the whole screen. The iPhone does the same with it either way.
            dictionary.modalPresentationStyle = .formSheet
            page.present(dictionary, animated: true)
            call.resolve(["found": UIReferenceLibraryViewController.dictionaryHasDefinition(forTerm: word)])
        }
    }

    /// iOS hands over a copy of the file. Once it is in the library, the copy goes.
    @objc func done(_ call: CAPPluginCall) {
        if let url = URL(string: call.getString("url", "")), url.isFileURL, url.deletingLastPathComponent().lastPathComponent.hasSuffix("Inbox") {
            try? FileManager.default.removeItem(at: url)
        }
        call.resolve()
    }
}
