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

    // The page measures the notch once, so it is told when the safe area changes.
    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        webView?.evaluateJavaScript("dispatchEvent(new Event('resize'))", completionHandler: nil)
    }

    /// The window's style colours the status bar, the keyboard and menus to match the theme.
    func paint(_ hex: String, dark: Bool) {
        guard let color = UIColor.capacitor.color(fromHex: hex) else { return }
        UserDefaults.standard.set(hex, forKey: Self.saved)
        fill(color)
        view.window?.overrideUserInterfaceStyle = dark ? .dark : .light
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
        CAPPluginMethod(name: "done", returnType: CAPPluginReturnPromise)
    ]
    private var page: GlossViewController? { bridge?.viewController as? GlossViewController }

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(opened(_:)), name: .capacitorOpenURL, object: nil)
    }

    /// A gloss:// link or a book from another app. It waits until the page asks for it, so a cold start loses nothing.
    @objc private func opened(_ note: Notification) {
        guard let url = (note.object as? [String: Any])?["url"] as? URL else { return }
        notifyListeners("open", data: ["url": url.absoluteString], retainUntilConsumed: true)
    }

    @objc func paint(_ call: CAPPluginCall) {
        let hex = call.getString("bg", "#ffffff"), dark = call.getBool("dark", false)
        DispatchQueue.main.async { self.page?.paint(hex, dark: dark); call.resolve() }
    }

    @objc func ready(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.page?.uncover(); call.resolve() }
    }

    @objc func tap(_ call: CAPPluginCall) {
        DispatchQueue.main.async { UIImpactFeedbackGenerator(style: .light).impactOccurred(); call.resolve() }
    }

    /// iOS hands over a copy of the file. Once it is in the library, the copy goes.
    @objc func done(_ call: CAPPluginCall) {
        if let url = URL(string: call.getString("url", "")), url.isFileURL, url.deletingLastPathComponent().lastPathComponent.hasSuffix("Inbox") {
            try? FileManager.default.removeItem(at: url)
        }
        call.resolve()
    }
}
