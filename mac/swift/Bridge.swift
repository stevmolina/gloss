// The way from the Mac shell (mac/src/native.rs) to the Swift parts. A call comes in as a plugin name, a method and JSON,
// and its answer goes back with the same number. Number 0 is an event for the page.
import AppKit
import Capacitor
import WebKit

public typealias Reply = @convention(c) (UInt64, UnsafePointer<CChar>) -> Void

@MainActor private var plugins: [String: CAPInstancePlugin & CAPBridgedPlugin] = [:]
private var answer: Reply?

private func post(_ id: UInt64, _ value: [String: Any]) {
    let data = (try? JSONSerialization.data(withJSONObject: value)) ?? Data("{}".utf8)
    String(decoding: data, as: UTF8.self).withCString { answer?(id, $0) }
}

@_cdecl("gloss_init")
public func glossInit(_ reply: @escaping Reply, _ view: UnsafeMutableRawPointer) {
    answer = reply
    // Called on the main thread, from the web view that was just made.
    MainActor.assumeIsolated {
        let web = Unmanaged<WKWebView>.fromOpaque(view).takeUnretainedValue()
        let all: [CAPInstancePlugin & CAPBridgedPlugin] = [GlossPlugin(), AccountPlugin(), ChatPlanPlugin(), ListeningPlugin()]
        for plugin in all {
            let name = plugin.jsName
            plugin.webView = web
            plugin.send = { event, data, _ in post(0, ["plugin": name, "event": event, "data": data]) }
            plugin.load()
            plugins[name] = plugin
        }
    }
}

@_cdecl("gloss_call")
public func glossCall(_ id: UInt64, _ plugin: UnsafePointer<CChar>, _ method: UnsafePointer<CChar>, _ options: UnsafePointer<CChar>) {
    let name = String(cString: plugin), action = String(cString: method)
    let parsed = (try? JSONSerialization.jsonObject(with: Data(String(cString: options).utf8))) as? [String: Any] ?? [:]
    DispatchQueue.main.async {
        let call = CAPPluginCall(parsed) { result in
            switch result {
            case .success(let data): post(id, ["ok": data])
            case .failure(let error): post(id, ["err": ["message": error.message, "code": error.code ?? ""]])
            }
        }
        // Only the methods a plugin lists can be reached from the page.
        guard let target = plugins[name], target.pluginMethods.contains(where: { $0.name == action }) else {
            return call.reject("no such method", "unavailable")
        }
        target.perform(NSSelectorFromString(action + ":"), with: call)
    }
}
