import Foundation
import Security
import CryptoKit
import Network
import AuthenticationServices
import Capacitor

private typealias ObjectMap = [String: Any]
private enum PlanFailure: String, Error {
    case unavailable, declined, reconnect, limit, cancelled, invalid, busy, storage, unsupported
}
private func base64url(_ data: Data) -> String {
    data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}
private func decode64(_ value: String) throws -> Data {
    let v = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    guard let d = Data(base64Encoded: v + String(repeating: "=", count: (4-v.count%4)%4)) else { throw PlanFailure.invalid }
    return d
}
private func object(_ data: Data) throws -> ObjectMap {
    guard let obj = try JSONSerialization.jsonObject(with: data) as? ObjectMap else { throw PlanFailure.invalid }
    return obj
}
private func randomText() throws -> String {
    var bytes = [UInt8](repeating: 0, count: 32)
    guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else { throw PlanFailure.unavailable }
    return base64url(Data(bytes))
}
private func form(_ fields: [String:String]) -> String {
    let allowed = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
    return fields.map { $0.key + "=" + ($0.value.addingPercentEncoding(withAllowedCharacters: allowed) ?? "") }.joined(separator: "&")
}

// Reject even same-origin redirects. Authentication and inference use fixed endpoints.
private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

private struct Registration: Codable {
    var host = "urn:uuid:" + UUID().uuidString.lowercased()
    var client: String?
    var subject: String?
    var profile: String?
    var access: String?
    var refresh: String?
    var expires: TimeInterval = 0
    var model: String?
    var welcomed = false
    mutating func clear() { let device = host; self = Registration(); host = device }
    mutating func rotate(_ tokens: ObjectMap, initial: Bool) throws {
        if initial || tokens["scope"] != nil {
            guard let scopes = tokens["scope"] as? String,
                  Set(scopes.split(separator: " ")).isSuperset(of: ["chatgpt.tokens.use.direct", "resource.invoke", "offline_access"]) else { throw PlanFailure.declined }
        }
        guard (tokens["token_type"] as? String)?.lowercased() == "bearer",
              let a = tokens["access_token"] as? String, !a.isEmpty,
              let r = tokens["refresh_token"] as? String, !r.isEmpty,
              let seconds = tokens["expires_in"] as? Double, seconds > 0 else { throw PlanFailure.invalid }
        access = a; refresh = r; expires = Date().timeIntervalSince1970 + seconds
    }
}

@MainActor private final class PlanStore {
    private let key: [CFString:Any] = [kSecClass:kSecClassGenericPassword, kSecAttrService:"com.stevmolina.gloss.plan", kSecAttrAccount:"registration", kSecAttrSynchronizable:false]
    #if (targetEnvironment(simulator) && DEBUG) || GLOSS_TEST
    private var memory = Registration()
    #endif
    func load() throws -> Registration {
        #if (targetEnvironment(simulator) && DEBUG) || GLOSS_TEST
        if fixture { return memory }
        #endif
        var item: CFTypeRef?
        var query = key
        query[kSecReturnData] = true
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecItemNotFound {
            let new = Registration()
            try save(new)
            return new
        }
        guard status == errSecSuccess, let bytes = item as? Data else { throw PlanFailure.storage }
        return try JSONDecoder().decode(Registration.self, from: bytes)
    }
    func save(_ value: Registration) throws {
        #if (targetEnvironment(simulator) && DEBUG) || GLOSS_TEST
        if fixture { memory = value; return }
        #endif
        let fields: [CFString:Any] = [kSecValueData:try JSONEncoder().encode(value), kSecAttrAccessible:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var status = SecItemUpdate(key as CFDictionary, fields as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(key.merging(fields) { _, rhs in rhs } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw PlanFailure.storage }
    }
}

// GLOSS_TEST is only set for the Mac build that the checks drive (scripts/mac.sh test), never for a release.
#if (targetEnvironment(simulator) && DEBUG) || GLOSS_TEST
private let fixture = ProcessInfo.processInfo.environment["GLOSS_PLAN_TEST"] == "1"
private let issuer = fixture ? "http://127.0.0.1:19191" : "https://auth.openai.com"
private let apiRoot = fixture ? "http://127.0.0.1:19191/v1" : "https://api.openai.com/v1"
#else
private let fixture = false
private let issuer = "https://auth.openai.com"
private let apiRoot = "https://api.openai.com/v1"
#endif

@MainActor private final class Authorization: NSObject, ASWebAuthenticationPresentationContextProviding {
    private let window: UIWindow
    private var browser: ASWebAuthenticationSession?
    private var server: NWListener?
    private var pending: CheckedContinuation<[String:String],Error>?
    private var timeout: Task<Void,Never>?
    init(_ window: UIWindow) { self.window = window }
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    func run(_ fields: [String:String]) async throws -> [String:String] {
        let config = NWParameters.tcp
        config.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        let listener = try NWListener(using: config)
        server = listener
        // Listener and browser closures only hold weak references while the sheet is open.
        defer { withExtendedLifetime(self) {} }
        return try await withCheckedThrowingContinuation { continuation in
            pending = continuation
            timeout = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 300_000_000_000)
                if !Task.isCancelled { self?.finish(.failure(PlanFailure.cancelled)) }
            }
            listener.stateUpdateHandler = { [weak self] state in
                DispatchQueue.main.async {
                    guard let self, self.pending != nil else { return }
                    if case .failed = state { self.finish(.failure(PlanFailure.unavailable)); return }
                    guard case .ready = state, let port = self.server?.port, self.browser == nil else { return }
                    var params = fields
                    params["redirect_uri"] = "http://127.0.0.1:\(port.rawValue)/auth/callback"
                    guard let url = URL(string: issuer + "/api/accounts/authorize?" + form(params)) else { self.finish(.failure(PlanFailure.invalid)); return }
                    let session = ASWebAuthenticationSession(url: url, callbackURLScheme: nil) { [weak self] _,_ in
                        DispatchQueue.main.async { self?.finish(.failure(PlanFailure.cancelled)) }
                    }
                    session.presentationContextProvider = self
                    self.browser = session
                    if !session.start() { self.finish(.failure(PlanFailure.unavailable)) }
                }
            }
            listener.newConnectionHandler = { [weak self] connection in
                DispatchQueue.main.async {
                    connection.start(queue: .main)
                    DispatchQueue.main.asyncAfter(deadline: .now()+5) { connection.cancel() }
                    self?.receive(connection, Data(), fields["state"]!)
                }
            }
            listener.start(queue: .main)
        }
    }

    private func receive(_ connection: NWConnection, _ buffer: Data, _ state: String) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16384) { [weak self] chunk,_,ended,error in
            DispatchQueue.main.async {
                guard let self, let chunk, error == nil, let port = self.server?.port else { connection.cancel(); return }
                let bytes = buffer + chunk
                guard bytes.count <= 16384 else { connection.cancel(); return }
                let raw = String(decoding: bytes, as: UTF8.self)
                if !raw.contains("\r\n\r\n") {
                    if ended { connection.cancel() } else { self.receive(connection, bytes, state) }
                    return
                }
                let lines = raw.components(separatedBy: "\r\n")
                let request = lines[0].components(separatedBy: " ")
                let host = "127.0.0.1:\(port.rawValue)"
                guard request.count == 3, request[0] == "GET", request[1].hasPrefix("/auth/callback?"),
                      lines.contains(where: { $0.lowercased() == "host: " + host }),
                      let items = URLComponents(string: request[1])?.queryItems else { connection.cancel(); return }
                var answer = [String:String]()
                for item in items {
                    guard answer[item.name] == nil else { connection.cancel(); return }
                    answer[item.name] = item.value ?? ""
                }
                guard answer["state"] == state else { connection.cancel(); return }
                answer["redirect_uri"] = "http://\(host)/auth/callback"
                let response = "HTTP/1.1 200 OK\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"
                connection.send(content: Data(response.utf8), completion: .contentProcessed { _ in connection.cancel() })
                if answer["error"] != nil { self.finish(.failure(PlanFailure.declined)) }
                else { self.finish(.success(answer)) }
            }
        }
    }
    private func finish(_ result: Result<[String:String],Error>) {
        guard let continuation = pending else { return }
        pending = nil; timeout?.cancel(); server?.cancel(); server = nil
        browser?.cancel(); browser = nil
        continuation.resume(with: result)
    }
}

@MainActor private final class DevicePlan {
    static let shared = DevicePlan()
    private let store = PlanStore()
    private let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForResource = 90
        return URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }()
    private var changing = false
    private var limitedUntil = Date.distantPast
    private var renewal: Task<Registration,Error>?
    private var generation = 0

    private func request(_ url: String, fields: [String:String]? = nil, access: String? = nil, body: ObjectMap? = nil) async throws -> Data {
        guard let endpoint = URL(string: url) else { throw PlanFailure.invalid }
        var req = URLRequest(url: endpoint)
        if let access { req.setValue("Bearer " + access, forHTTPHeaderField: "Authorization") }
        if let fields {
            req.httpMethod = "POST"
            req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
            req.httpBody = Data(form(fields).utf8)
        }
        if let body {
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw PlanFailure.unavailable }
        switch http.statusCode {
        case 200: return data
        case 429:
            limitedUntil = Date().addingTimeInterval(max(60,Double(http.value(forHTTPHeaderField:"Retry-After") ?? "") ?? 60))
            throw PlanFailure.limit
        case 401: throw PlanFailure.reconnect
        case 403: throw PlanFailure.unsupported
        default:
            let error = (try? object(data))?["error"]
            let code = error as? String ?? (error as? ObjectMap)?["code"] as? String ?? ""
            if ["invalid_grant","invalid_refresh_token","token_expired","refresh_token_expired","refresh_token_invalidated","refresh_token_reused"].contains(code) { throw PlanFailure.reconnect }
            throw PlanFailure.unavailable
        }
    }

    private func identity(_ token: String, client: String, nonce: String) async throws -> String {
        let parts = token.components(separatedBy: ".")
        guard parts.count == 3 else { throw PlanFailure.invalid }
        let header = try object(decode64(parts[0]))
        guard header["alg"] as? String == "RS256", let kid = header["kid"] as? String else { throw PlanFailure.invalid }
        let jwks = try object(await request(issuer + "/.well-known/jwks.json"))
        guard let keys = jwks["keys"] as? [ObjectMap],
              let key = keys.first(where: { $0["kid"] as? String == kid && $0["kty"] as? String == "RSA" }),
              let n = key["n"] as? String, let e = key["e"] as? String else { throw PlanFailure.invalid }
        // PKCS#1 public key: sequence of two unsigned RSA integers.
        func der(_ tag: UInt8, _ bytes: Data) -> Data {
            let count = bytes.count
            let length: [UInt8] = count < 128 ? [UInt8(count)] : count < 256 ? [129,UInt8(count)] : [130,UInt8(truncatingIfNeeded:count>>8),UInt8(truncatingIfNeeded:count)]
            return Data([tag]+length) + bytes
        }
        func integer(_ bytes: Data) -> Data { der(2, ((bytes.first ?? 0) >= 128 ? Data([0]) : Data()) + bytes) }
        let modulus = try decode64(n)
        let encoded = try der(48, integer(modulus) + integer(decode64(e)))
        let attrs: [CFString:Any] = [kSecAttrKeyType:kSecAttrKeyTypeRSA,kSecAttrKeyClass:kSecAttrKeyClassPublic,kSecAttrKeySizeInBits:modulus.count*8]
        guard modulus.count >= 256, let publicKey = SecKeyCreateWithData(encoded as CFData, attrs as CFDictionary,nil),
              SecKeyVerifySignature(publicKey,.rsaSignatureMessagePKCS1v15SHA256,Data((parts[0]+"."+parts[1]).utf8) as CFData,try decode64(parts[2]) as CFData,nil) else { throw PlanFailure.invalid }
        let claims = try object(decode64(parts[1]))
        let audiences = claims["aud"] as? [String] ?? [claims["aud"] as? String ?? ""]
        guard claims["iss"] as? String == issuer, audiences.contains(client),
              (claims["azp"] as? String == client || (claims["azp"] == nil && audiences.count == 1)),
              claims["nonce"] as? String == nonce, let expiry = claims["exp"] as? Double, expiry > Date().timeIntervalSince1970,
              let subject = claims["sub"] as? String, !subject.isEmpty else { throw PlanFailure.invalid }
        return subject
    }

    private func connect(_ window: UIWindow, profile: String) async throws -> Bool {
        guard !changing, renewal == nil else { throw PlanFailure.busy }
        changing = true; defer { changing = false }
        var saved = try store.load()
        guard saved.refresh == nil else { throw PlanFailure.busy }
        let verifier = try randomText(), nonce = try randomText()
        var fields = ["response_type":"code","client_id":saved.client ?? "dynamic_agent_client",
                      "state":try randomText(),"nonce":nonce,"ext_agent_host_id":saved.host,
                      "code_challenge_method":"S256","code_challenge":base64url(Data(SHA256.hash(data:Data(verifier.utf8)))),
                      "resource":"https://api.openai.com/v1","scope":"openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"]
        if saved.client == nil { fields["agent_name_hint"] = "Gloss" }
        let reply = try await Authorization(window).run(fields)
        guard let code = reply["code"], !code.isEmpty, let redirect = reply["redirect_uri"],
              let client = reply["client_id"] ?? saved.client, !client.isEmpty, client != "dynamic_agent_client",
              saved.client == nil || saved.client == client else { throw PlanFailure.invalid }
        let tokens = try object(await request(issuer+"/api/accounts/oauth/token",fields:[
            "grant_type":"authorization_code","client_id":client,"code":code,"code_verifier":verifier,
            "redirect_uri":redirect,"resource":"https://api.openai.com/v1"]))
        do {
            guard let jwt = tokens["id_token"] as? String else { throw PlanFailure.invalid }
            let subject = try await identity(jwt,client:client,nonce:nonce)
            guard saved.subject == nil || saved.subject == subject else { throw PlanFailure.invalid }
            saved.subject = subject; saved.client = client
            try saved.rotate(tokens, initial:true)
            let catalog = try object(await request(apiRoot+"/models",access:saved.access))
            let visible = (catalog["models"] as? [ObjectMap] ?? []).filter { $0["visibility"] as? String == "list" }.compactMap { $0["slug"] as? String }
            guard let model = visible.first(where: { $0.hasSuffix("-sol") }) ?? visible.first else { throw PlanFailure.unsupported }
            saved.model = model
            saved.profile = profile
            let first = !saved.welcomed
            saved.welcomed = true
            try store.save(saved)
            generation += 1
            return first
        } catch {
            if let refresh = tokens["refresh_token"] as? String {
                _ = try? await revoke(client, refresh)
            }
            throw error
        }
    }

    private func revoke(_ client: String, _ token: String) async throws {
        _ = try await request(issuer+"/api/accounts/oauth/revoke", fields:["token":token,"token_type_hint":"refresh_token","client_id":client])
    }

    private func valid() async throws -> Registration {
        guard !changing else { throw PlanFailure.busy }
        if let renewal { return try await renewal.value }
        var saved = try store.load()
        guard let client = saved.client, let refresh = saved.refresh else { throw PlanFailure.reconnect }
        if saved.expires > Date().timeIntervalSince1970 + 60 { return saved }
        let job = Task { @MainActor in
            defer { self.renewal = nil }
            do {
                let tokens = try object(await self.request(issuer+"/api/accounts/oauth/token", fields:[
                    "grant_type":"refresh_token","client_id":client,"refresh_token":refresh,"resource":"https://api.openai.com/v1"]))
                do {
                    try saved.rotate(tokens, initial:false)
                    try self.store.save(saved)
                    return saved
                } catch {
                    if let replacement = tokens["refresh_token"] as? String {
                        try? await self.revoke(client, replacement)
                    }
                    saved.clear()
                    try self.store.save(saved)
                    throw PlanFailure.reconnect
                }
            } catch let error as PlanFailure where error == .reconnect || error == .declined {
                saved.clear(); try self.store.save(saved); throw PlanFailure.reconnect
            }
        }
        renewal = job
        return try await job.value
    }

    private func answer(_ call: CAPPluginCall, version: Int, retry: Bool = true) async throws -> String {
        guard limitedUntil <= Date() else { throw PlanFailure.limit }
        guard let instructions = call.getString("instructions"), let input = call.getString("input") else { throw PlanFailure.invalid }
        guard generation == version, !changing else { throw PlanFailure.cancelled }
        let saved = try await valid()
        guard generation == version, !changing else { throw PlanFailure.cancelled }
        guard let access = saved.access, let model = saved.model else { throw PlanFailure.reconnect }
        var body: ObjectMap = ["model":model,"store":false,"stream":true,"instructions":instructions,
                               "input":[["role":"user","content":input]]]
        if let schema = call.getObject("schema") {
            body["text"] = ["format":["type":"json_schema","name":"reply","strict":false,"schema":schema] as ObjectMap]
        }
        let data: Data
        do { data = try await request(apiRoot+"/responses",access:access,body:body) }
        catch PlanFailure.reconnect {
            guard generation == version, !changing else { throw PlanFailure.cancelled }
            var latest = try store.load()
            if retry {
                if latest.access == access { latest.expires = 0; try store.save(latest) }
                return try await answer(call, version: version, retry: false)
            }
            if latest.access == access {
                latest.clear(); try store.save(latest)
                if let client = saved.client, let refresh = saved.refresh { try? await revoke(client, refresh) }
            }
            throw PlanFailure.reconnect
        }
        guard version == generation, !changing else { throw PlanFailure.cancelled }
        var result = ""
        for line in String(decoding:data,as:UTF8.self).split(whereSeparator:{ $0.isNewline }) where line.hasPrefix("data:") {
            let event = try object(Data(line.dropFirst(5).utf8))
            switch event["type"] as? String {
            case "response.output_text.delta": result += event["delta"] as? String ?? ""
            case "response.completed":
                if (event["response"] as? ObjectMap)?["status"] as? String == "completed", !result.isEmpty { return result }
                throw PlanFailure.unavailable
            case "response.failed","response.incomplete","error":
                let error = event["error"] as? ObjectMap ?? (event["response"] as? ObjectMap)?["error"] as? ObjectMap
                if error?["code"] as? String == "subscription_sharing_usage_limit_exceeded" {
                    limitedUntil = Date().addingTimeInterval(60); throw PlanFailure.limit
                }
                throw PlanFailure.unavailable
            default: break
            }
        }
        throw PlanFailure.unavailable
    }

    func handle(_ call: CAPPluginCall, window: UIWindow?) async {
        do {
            #if targetEnvironment(simulator)
            if ProcessInfo.processInfo.environment["GLOSS_PLAN_TEST"] == "1" && !fixture {
                throw PlanFailure.unavailable
            }
            #endif
            guard let profile = call.getString("profile") else { throw PlanFailure.invalid }
            switch call.getString("action") {
            case "status":
                let saved = try store.load()
                call.resolve(["connected":saved.refresh != nil && saved.profile == profile,
                              "occupied":saved.refresh != nil && saved.profile != profile])
            case "connect":
                guard let window else { throw PlanFailure.unavailable }
                let first = try await connect(window, profile:profile)
                call.resolve(["connected":true,"first":first])
            case "disconnect":
                guard renewal == nil, !changing else { throw PlanFailure.busy }
                changing = true; defer { changing = false }
                let saved = try store.load()
                guard saved.profile == profile else { throw PlanFailure.invalid }
                generation += 1
                var reset = Registration()
                reset.host = saved.host
                try store.save(reset)
                var revoked = true
                if let client = saved.client, let refresh = saved.refresh {
                    do { try await revoke(client, refresh) } catch { revoked = false }
                }
                call.resolve(["connected":false,"revoked":revoked])
            case "usage":
                guard await UIApplication.shared.open(URL(string:"https://chatgpt.com/settings/usage")!) else { throw PlanFailure.unavailable }
                call.resolve()
            case "answer":
                guard try store.load().profile == profile else { throw PlanFailure.reconnect }
                let text = try await answer(call, version: generation)
                call.resolve(["text":text])
            default: throw PlanFailure.invalid
            }
        } catch { call.reject("ChatGPT request failed", (error as? PlanFailure)?.rawValue ?? "unavailable") }
    }
}

@objc(ChatPlanPlugin)
final class ChatPlanPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "ChatPlanPlugin"
    let jsName = "GlossPlan"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name:"planAction",returnType:CAPPluginReturnPromise)]
    @objc func planAction(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard self.webView?.url?.scheme == "capacitor", self.webView?.url?.host == "localhost" else {
                call.reject("Unavailable","invalid"); return
            }
            await DevicePlan.shared.handle(call, window:self.webView?.window)
        }
    }
}
