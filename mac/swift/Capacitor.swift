// The few Capacitor types that ios/App/App/*.swift uses, so the Mac app compiles those files as they are:
// signing in, the keychain, the ChatGPT plan and reading aloud are the same code on iPhone, iPad and Mac.
// mac/swift/Bridge.swift plays the part of Capacitor's bridge.
import AppKit
import WebKit

public protocol JSValue {}
extension String: JSValue {}
extension Bool: JSValue {}
extension Int: JSValue {}
extension Double: JSValue {}
extension NSNumber: JSValue {}
extension NSNull: JSValue {}
extension Array: JSValue where Element == any JSValue {}
extension Dictionary: JSValue where Key == String, Value == any JSValue {}
public typealias JSObject = [String: any JSValue]
public typealias JSArray = [any JSValue]

private func js(_ value: Any) -> (any JSValue)? {
    switch value {
    case let number as NSNumber: return number
    case let text as String: return text
    case let list as [Any]: return list.compactMap { js($0) } as JSArray
    case let map as [String: Any]: return map.compactMapValues { js($0) } as JSObject
    case is NSNull: return NSNull()
    default: return nil
    }
}

// What UIKit calls these, for the shared files.
public typealias UIWindow = NSWindow
public typealias UIImage = NSImage
public final class UIApplication: @unchecked Sendable {
    public enum State { case active, inactive, background }
    public static let shared = UIApplication()
    // A Mac window is often in sight while another app is in front. Only a hidden app counts as away.
    public var applicationState: State { NSRunningApplication.current.isHidden ? .background : .active }
    public func open(_ url: URL) async -> Bool { NSWorkspace.shared.open(url) }
}

public let CAPPluginReturnPromise = "promise"
public final class CAPPluginMethod: NSObject {
    public let name: String
    public init(name: String, returnType: String) { self.name = name }
}
public protocol CAPBridgedPlugin {
    var identifier: String { get }
    var jsName: String { get }
    var pluginMethods: [CAPPluginMethod] { get }
}

public final class CAPPluginCall: NSObject {
    private let options: [String: Any]
    private let done: (Result<[String: Any], CAPError>) -> Void
    public init(_ options: [String: Any], _ done: @escaping (Result<[String: Any], CAPError>) -> Void) {
        self.options = options
        self.done = done
    }
    public var jsObjectRepresentation: JSObject { options.compactMapValues { js($0) } }
    public func getString(_ key: String) -> String? { options[key] as? String }
    public func getString(_ key: String, _ other: String) -> String { getString(key) ?? other }
    public func getInt(_ key: String) -> Int? { (options[key] as? NSNumber)?.intValue }
    public func getInt(_ key: String, _ other: Int) -> Int { getInt(key) ?? other }
    public func getDouble(_ key: String) -> Double? { (options[key] as? NSNumber)?.doubleValue }
    public func getDouble(_ key: String, _ other: Double) -> Double { getDouble(key) ?? other }
    public func getBool(_ key: String) -> Bool? { options[key] as? Bool }
    public func getBool(_ key: String, _ other: Bool) -> Bool { getBool(key) ?? other }
    public func getArray(_ key: String) -> JSArray? { options[key].flatMap { js($0) } as? JSArray }
    public func getObject(_ key: String) -> JSObject? { options[key].flatMap { js($0) } as? JSObject }
    public func resolve(_ data: [String: Any] = [:]) { done(.success(data)) }
    public func reject(_ message: String, _ code: String? = nil) { done(.failure(CAPError(message: message, code: code))) }
}
public struct CAPError: Error {
    public let message: String
    public let code: String?
}

open class CAPInstancePlugin: NSObject {
    public weak var webView: WKWebView?
    /// Set by the bridge. Sends an event to the page.
    public var send: ((String, [String: Any], Bool) -> Void)?
    public override init() { super.init() }
    open func load() {}
    public func notifyListeners(_ event: String, data: [String: Any]?, retainUntilConsumed: Bool = false) {
        send?(event, data ?? [:], retainUntilConsumed)
    }
}
