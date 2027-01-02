// The Mac half of web/native.js and web/mac.js. The iPhone's is ios/App/App/Gloss.swift.
import AppKit
import Capacitor
import CoreServices
import WebKit

@objc(GlossPlugin)
final class GlossPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "GlossPlugin"
    let jsName = "Gloss"
    let pluginMethods: [CAPPluginMethod] = ["paint", "ready", "tap", "define", "save", "browse"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private static let saved = "page"

    override func load() {
        // The window has the last page colour before the page draws, so nothing white flashes.
        if let hex = UserDefaults.standard.string(forKey: Self.saved), let color = Self.color(hex) { fill(color) }
    }

    private static func color(_ hex: String) -> NSColor? {
        guard hex.count == 7, hex.hasPrefix("#"), let n = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        return NSColor(srgbRed: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
    }

    private func fill(_ color: NSColor) {
        webView?.window?.backgroundColor = color
        webView?.underPageBackgroundColor = color
    }

    /// The window's appearance colours its buttons, menus and panels to match the theme.
    /// With a theme that follows the system, the window is left to the system.
    @objc func paint(_ call: CAPPluginCall) {
        let hex = call.getString("bg", "#ffffff"), dark = call.getBool("dark", false), auto = call.getBool("auto", false)
        DispatchQueue.main.async {
            if let color = Self.color(hex) {
                if auto { UserDefaults.standard.removeObject(forKey: Self.saved) } else { UserDefaults.standard.set(hex, forKey: Self.saved) }
                self.fill(color)
                self.webView?.window?.appearance = auto ? nil : NSAppearance(named: dark ? .darkAqua : .aqua)
            }
            call.resolve()
        }
    }

    @objc func ready(_ call: CAPPluginCall) { call.resolve() }

    /// The small tap of a trackpad, where there is one.
    @objc func tap(_ call: CAPPluginCall) {
        NSHapticFeedbackManager.defaultPerformer.perform(.generic, performanceTime: .now)
        call.resolve()
    }

    /// The Mac's own Look Up panel, by the pointer.
    @objc func define(_ call: CAPPluginCall) {
        let word = call.getString("word", "")
        DispatchQueue.main.async {
            guard !word.isEmpty, let view = self.webView, let window = view.window else { return call.resolve(["found": false]) }
            var point = view.convert(window.mouseLocationOutsideOfEventStream, from: nil)
            if !view.bounds.contains(point) { point = NSPoint(x: view.bounds.midX, y: view.bounds.midY) }
            view.showDefinition(for: NSAttributedString(string: word), at: point)
            let range = CFRange(location: 0, length: (word as NSString).length)
            call.resolve(["found": DCSCopyTextDefinition(nil, word as CFString, range) != nil])
        }
    }

    /// Where an iPhone shows its share sheet, a Mac asks where to save.
    @objc func save(_ call: CAPPluginCall) {
        guard let text = call.getString("data"), let data = Data(base64Encoded: text) else { return call.reject("no file", "failed") }
        let name = call.getString("name", "Gloss file")
        DispatchQueue.main.async {
            guard let window = self.webView?.window else { return call.reject("no window", "failed") }
            let panel = NSSavePanel()
            panel.nameFieldStringValue = (name as NSString).lastPathComponent
            panel.canCreateDirectories = true
            panel.beginSheetModal(for: window) { response in
                guard response == .OK, let url = panel.url else { return call.resolve(["saved": false]) }
                do {
                    try data.write(to: url, options: .atomic)
                    call.resolve(["saved": true, "name": url.lastPathComponent])
                } catch { call.reject(error.localizedDescription, "failed") }
            }
        }
    }

    /// Links that leave the app open in the person's browser. Only web and mail addresses.
    @objc func browse(_ call: CAPPluginCall) {
        guard let url = URL(string: call.getString("url", "")), ["https", "http", "mailto"].contains(url.scheme?.lowercased() ?? "") else {
            return call.reject("bad address", "failed")
        }
        NSWorkspace.shared.open(url)
        call.resolve()
    }
}
