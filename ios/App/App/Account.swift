import AuthenticationServices
import Capacitor
import Security
#if canImport(UIKit)
import UIKit
#endif

/// Signing in, for web/native.js: the system's own sign-in window, and a safe place for what the server gives back.
@objc(AccountPlugin)
final class AccountPlugin: CAPInstancePlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    let identifier = "AccountPlugin"
    let jsName = "GlossAccount"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "token", returnType: CAPPluginReturnPromise)
    ]
    private var session: ASWebAuthenticationSession?

    /// Google does not allow its sign-in page inside an app's own web view. iOS shows it in a window that the app cannot read, and only the last address comes back.
    @objc func signIn(_ call: CAPPluginCall) {
        guard let url = URL(string: call.getString("url", "")), url.scheme == "https" || url.host == "localhost" else { return call.reject("bad address", "failed") }
        DispatchQueue.main.async {
            guard self.session == nil else { return call.reject("already open", "cancelled") }
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "gloss") { back, error in
                DispatchQueue.main.async { self.session = nil }
                if let back { return call.resolve(["url": back.absoluteString]) }
                let closed = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                call.reject(error?.localizedDescription ?? "no answer", closed ? "cancelled" : "failed")
            }
            session.presentationContextProvider = self
            self.session = session
            if !session.start() { self.session = nil; call.reject("could not open", "failed") }
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { webView?.window ?? ASPresentationAnchor() }

    /// Reads the session for a server. With `value` it is saved first, and an empty value removes it.
    @objc func token(_ call: CAPPluginCall) {
        let server = call.getString("server", "")
        if let value = call.getString("value"), !Keychain.save(value, for: server) { return call.reject("the keychain refused", "failed") }
        call.resolve(["value": Keychain.read(server) ?? ""])
    }
}

/// One entry for each server. It never leaves this device, not even in a backup.
private enum Keychain {
    private static func entry(_ server: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "com.stevmolina.gloss.session", kSecAttrAccount: server]
    }

    static func read(_ server: String) -> String? {
        var item: CFTypeRef?
        let status = SecItemCopyMatching(entry(server).merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 } as CFDictionary, &item)
        if status == errSecSuccess, let data = item as? Data { return String(data: data, encoding: .utf8) }
        #if targetEnvironment(simulator)
        return UserDefaults.standard.string(forKey: "session " + server)
        #else
        return nil
        #endif
    }

    static func save(_ value: String, for server: String) -> Bool {
        SecItemDelete(entry(server) as CFDictionary)
        #if targetEnvironment(simulator)
        UserDefaults.standard.removeObject(forKey: "session " + server)
        #endif
        if value.isEmpty { return true }
        let status = SecItemAdd(entry(server).merging([kSecValueData: Data(value.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
        #if targetEnvironment(simulator)
        // The checks build the app without a signature, and then the simulator has no keychain for it.
        if status == errSecMissingEntitlement { UserDefaults.standard.set(value, forKey: "session " + server); return true }
        #endif
        return status == errSecSuccess
    }
}
