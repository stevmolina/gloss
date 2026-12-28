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
        #if targetEnvironment(simulator)
        if let mode = ProcessInfo.processInfo.environment["LOOPBACK"] {
            DispatchQueue.main.asyncAfter(deadline: .now()+3) { LoopbackProbe.shared.start(self, mode: mode) }
        }
        #endif
        // If the page never answers, show whatever is there.
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.uncover() }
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

#if targetEnvironment(simulator)
import Network
import SafariServices
import AuthenticationServices

final class LoopbackProbe: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = LoopbackProbe()
    var listener: NWListener?
    var auth: ASWebAuthenticationSession?
    weak var owner: UIViewController?
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        owner!.view.window!
    }
    func start(_ vc: UIViewController, mode: String) {
        owner = vc
        let config = NWParameters.tcp
        config.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        let server = try! NWListener(using: config)
        listener = server
        let state = UUID().uuidString
        server.newConnectionHandler = { connection in
            connection.start(queue: .main)
            connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { data, _, _, _ in
                let request = String(decoding: data ?? Data(), as: UTF8.self)
                let ok = request.hasPrefix("GET /auth/callback?code=example&state=\(state) HTTP/")
                let response = "HTTP/1.1 \(ok ? "200 OK" : "400 Bad Request")\r\nConnection: close\r\nContent-Length: 2\r\n\r\nok"
                connection.send(content: Data(response.utf8), completion: .contentProcessed { _ in
                    connection.cancel()
                    guard ok else { return }
                    server.cancel()
                    self.auth?.cancel()
                    vc.dismiss(animated: false)
                    let label = UILabel(frame: CGRect(x: 24,y: 160,width: 330,height: 60))
                    label.text = "Loopback verified " + mode
                    label.backgroundColor = .systemBackground
                    vc.view.addSubview(label)
                })
            }
        }
        server.stateUpdateHandler = { status in
            guard case .ready = status, let port = server.port else { return }
            let url = URL(string:"http://127.0.0.1:19191/authorize?port=\(port.rawValue)&state=\(state)")!
            if mode == "session" {
                let session = ASWebAuthenticationSession(url: url, callbackURLScheme: nil) { _,_ in }
                session.presentationContextProvider = self
                self.auth = session
                _ = session.start()
            } else {
                vc.present(SFSafariViewController(url: url), animated: true)
            }
        }
        server.start(queue: .main)
    }
}
#endif
