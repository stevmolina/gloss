import AVFAudio
import Capacitor
import MediaPlayer
#if canImport(UIKit)
import UIKit
#endif

// The native half of web/listen.js. The page hands over sentences, and ready audio while it is awake.
// The phone reads them on its own, so reading goes on when the screen is locked and the page is asleep.

@objc(ListeningPlugin)
final class ListeningPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "ListeningPlugin"
    let jsName = "GlossListen"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "add", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clip", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "back", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tune", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "timer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "place", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "voices", returnType: CAPPluginReturnPromise)
    ]
    /// Used on the main queue only.
    private lazy var reader = Reader { [weak self] event in self?.notifyListeners("listen", data: event) }

    private func onMain(_ call: CAPPluginCall, _ work: @escaping (Reader) -> Void) {
        DispatchQueue.main.async {
            work(self.reader)
            call.resolve()
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        onMain(call) { $0.start(call) }
    }

    @objc func add(_ call: CAPPluginCall) {
        onMain(call) { $0.add(call) }
    }

    @objc func clip(_ call: CAPPluginCall) {
        onMain(call) { $0.clip(call) }
    }

    @objc func play(_ call: CAPPluginCall) {
        onMain(call) { $0.play() }
    }

    @objc func pause(_ call: CAPPluginCall) {
        onMain(call) { $0.pause() }
    }

    @objc func back(_ call: CAPPluginCall) {
        onMain(call) { $0.move(-1) }
    }

    @objc func tune(_ call: CAPPluginCall) {
        onMain(call) { $0.tune(call.getDouble("rate", 1)) }
    }

    @objc func timer(_ call: CAPPluginCall) {
        onMain(call) { $0.choose(minutes: call.getInt("minutes", 0)) }
    }

    @objc func stop(_ call: CAPPluginCall) {
        onMain(call) { $0.stop() }
    }

    @objc func state(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.reader.now()) }
    }

    /// The place last read, once. It is kept on the phone for when the page was gone.
    @objc func place(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let saved = UserDefaults.standard.dictionary(forKey: Reader.placeKey) ?? [:]
            UserDefaults.standard.removeObject(forKey: Reader.placeKey)
            call.resolve(saved)
        }
    }

    /// The phone's voices, the best first.
    @objc func voices(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["voices": Reader.installed().map { ["id": $0.identifier, "name": $0.name, "lang": $0.language] }])
        }
    }
}

private struct Sentence {
    let s: Int, a: Int, z: Int, chapter: Int
    let text: String, lang: String

    init?(_ value: JSValue) {
        guard let item = value as? JSObject,
              let s = (item["s"] as? NSNumber)?.intValue, let a = (item["a"] as? NSNumber)?.intValue,
              let z = (item["z"] as? NSNumber)?.intValue, let text = item["text"] as? String else { return nil }
        self.s = s
        self.a = a
        self.z = z
        self.text = text
        chapter = (item["c"] as? NSNumber)?.intValue ?? 0
        lang = item["lang"] as? String ?? "en"
    }
}

/// Ready audio for the sentences `first` to `last`.
private struct Clip {
    let first: Int, last: Int
    let wave: Data

    init?(_ value: JSObject) {
        guard let first = (value["first"] as? NSNumber)?.intValue, let last = (value["last"] as? NSNumber)?.intValue,
              let text = value["pcm"] as? String, let pcm = Data(base64Encoded: text), !pcm.isEmpty, first >= 0, last >= first else { return nil }
        self.first = first
        self.last = last
        wave = Clip.wav(pcm)
    }

    /// 16 bit mono at 24 kHz, with the header a player needs.
    private static func wav(_ pcm: Data) -> Data {
        var data = Data()
        func text(_ value: String) { data.append(contentsOf: Array(value.utf8)) }
        func long(_ value: UInt32) { withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) } }
        func short(_ value: UInt16) { withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) } }
        text("RIFF")
        long(UInt32(36 + pcm.count))
        text("WAVE")
        text("fmt ")
        long(16)
        short(1)
        short(1)
        long(24000)
        long(48000)
        short(2)
        short(16)
        text("data")
        long(UInt32(pcm.count))
        data.append(pcm)
        return data
    }
}

/// One queue and one state. Everything here happens on the main queue.
private final class Reader: NSObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    static let placeKey = "listening.place"
    private enum State: String { case idle, playing, paused, ended }

    private let send: ([String: Any]) -> Void
    private let synthesizer = AVSpeechSynthesizer()
    private var state = State.idle
    private var session = ""
    private var book = ""
    private var title = ""
    private var author = ""
    private var chapters: [String] = []
    private var artwork: MPMediaItemArtwork?
    private var items: [Sentence] = []
    private var clips: [Clip] = []
    private var index = 0
    private var rate = 1.0
    private var voiceID = ""
    // What is sounding now: a clip in a player, or an utterance.
    private var player: AVAudioPlayer?
    private var playing: Clip?
    private var utterance: AVSpeechUtterance?
    /// Where the utterance starts in its sentence, and the last word it reached, so pause goes on from that word.
    private var spokenFrom = 0
    private var word = 0
    // The sleep timer: minutes chosen, -1 for the end of the chapter, 0 for off.
    private var minutes = 0
    private var left: TimeInterval = 0
    private var chapterEnd: (s: Int, chapter: Int)?
    private var fading = false
    private var clock: Timer?
    private var ticked = Date()
    private var interrupted = false
    private var controlled = false
    private var best: [String: AVSpeechSynthesisVoice] = [:]

    init(send: @escaping ([String: Any]) -> Void) {
        self.send = send
        super.init()
        synthesizer.delegate = self
        // A Mac has no audio session: nothing takes the sound away from an app there.
        #if os(iOS)
        NotificationCenter.default.addObserver(self, selector: #selector(interruption(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(routeChanged(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        #endif
    }

    static func installed() -> [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { !$0.voiceTraits.contains(.isNoveltyVoice) }
            .sorted { $0.quality.rawValue > $1.quality.rawValue }
    }

    // MARK: - What the page asks for

    func start(_ call: CAPPluginCall) {
        discard()
        session = call.getString("session", "")
        book = call.getString("book", "")
        title = call.getString("title", "")
        author = call.getString("author", "")
        chapters = (call.getArray("chapters") ?? []).map { $0 as? String ?? "" }
        items = (call.getArray("items") ?? []).compactMap { Sentence($0) }
        clips = (call.getArray("clips") ?? []).compactMap { ($0 as? JSObject).flatMap { Clip($0) } }
        index = min(max(0, call.getInt("index", 0)), max(0, items.count - 1))
        rate = call.getDouble("rate", 1)
        voiceID = call.getString("voice", "")
        artwork = nil
        if let text = call.getString("cover"), let data = Data(base64Encoded: text), let image = UIImage(data: data) {
            artwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        }
        // Without a choice, the timer that is running goes on.
        if let chosen = call.getInt("timer") { setTimer(chosen) }
        state = .paused
        best = [:]
        play()
    }

    func add(_ call: CAPPluginCall) {
        guard call.getString("session", "") == session else { return }
        items.append(contentsOf: (call.getArray("items") ?? []).compactMap { Sentence($0) })
    }

    /// Used from the next sentence that starts.
    func clip(_ call: CAPPluginCall) {
        guard call.getString("session", "") == session else { return }
        let value: JSObject = call.jsObjectRepresentation
        guard let clip = Clip(value) else { return }
        // One run already heard stays, so Back keeps the same voice.
        while clips.count > 1, clips[1].last < index { clips.removeFirst() }
        clips.append(clip)
    }

    func play() {
        guard state == .paused, index < items.count else { return }
        interrupted = false
        #if os(iOS)
        let audio = AVAudioSession.sharedInstance()
        // Recording a question can leave another category behind.
        try? audio.setCategory(.playback, mode: .spokenAudio)
        do { try audio.setActive(true) } catch { return emit("state") }
        #endif
        state = .playing
        takeControls()
        startClock()
        if let player {
            player.rate = Float(rate)
            player.play()
        } else {
            output()
        }
        showOnLockScreen()
        emit("sentence")
    }

    func pause() {
        interrupted = false
        guard state == .playing else { return }
        halt()
        showOnLockScreen()
        emit("state")
    }

    func move(_ step: Int) {
        guard state == .playing || state == .paused, !items.isEmpty else { return }
        let next = index + step
        guard next >= 0, next < items.count else { return }
        silence()
        index = next
        word = 0
        if state == .playing { output() } else { remember() }
        showOnLockScreen()
        emit("sentence")
    }

    func tune(_ value: Double) {
        rate = value
        if let player {
            player.rate = Float(value)
        } else if state == .playing {
            // A sentence being spoken keeps its speed, so it starts again from the word it was at.
            silence()
            output()
        }
    }

    func choose(minutes chosen: Int) {
        setTimer(chosen)
        emit("state")
    }

    func stop() {
        discard()
        setTimer(0)
        state = .idle
        session = ""
        items = []
        handBack()
    }

    func now() -> [String: Any] {
        var event: [String: Any] = ["session": session, "book": book, "state": state.rawValue, "id": index,
                                    "timer": ["minutes": minutes, "left": Int(left.rounded(.up))]]
        if index < items.count {
            event["s"] = items[index].s
            event["a"] = items[index].a
        }
        return event
    }

    // MARK: - Reading

    private func emit(_ type: String) {
        var event = now()
        event["type"] = type
        send(event)
    }

    /// Starts the sentence at `index`: with its audio when that is here, else with the phone's own voice.
    private func output() {
        guard index < items.count else { return finish() }
        let item = items[index]
        remember()
        if let clip = clips.last(where: { $0.first <= index && index <= $0.last && $0.last < items.count }),
           let sound = try? AVAudioPlayer(data: clip.wave) {
            sound.delegate = self
            sound.enableRate = true
            sound.prepareToPlay()
            sound.rate = Float(rate)
            // There are no word times, so the place in the audio goes by the length of the text.
            let from = items[clip.first].a
            let length = max(1, items[clip.last].z - from)
            sound.currentTime = sound.duration * Double(max(0, item.a - from)) / Double(length)
            if fading {
                sound.volume = Float(min(1, left / 5))
                sound.setVolume(0, fadeDuration: left)
            }
            if sound.play() {
                player = sound
                playing = clip
                return
            }
        }
        speak(item)
    }

    private func speak(_ item: Sentence) {
        let text = item.text as NSString
        spokenFrom = word < text.length ? word : 0
        let next = AVSpeechUtterance(string: text.substring(from: spokenFrom))
        next.voice = voice(for: item.lang)
        next.rate = utteranceRate
        if fading { next.volume = Float(min(1, left / 5)) }
        utterance = next
        synthesizer.speak(next)
    }

    /// The speeds in the player, on the system's own scale, where 0.5 is normal and small steps count for a lot.
    private var utteranceRate: Float {
        let normal = AVSpeechUtteranceDefaultSpeechRate
        if rate < 0.9 { return normal * 0.88 }
        if rate < 1.1 { return normal }
        if rate < 1.35 { return normal * 1.07 }
        if rate < 1.65 { return normal * 1.14 }
        return normal * 1.2
    }

    /// The chosen voice when this phone has it and it speaks the book's language, else the best one for that language.
    private func voice(for lang: String) -> AVSpeechSynthesisVoice? {
        let language = String(lang.prefix(2)).lowercased()
        if !voiceID.isEmpty, let chosen = AVSpeechSynthesisVoice(identifier: voiceID), chosen.language.lowercased().hasPrefix(language) {
            return chosen
        }
        if let known = best[language] { return known }
        let all = Reader.installed().filter { $0.language.lowercased().hasPrefix(language) }
        let here = AVSpeechSynthesisVoice.currentLanguageCode()
        let usual = AVSpeechSynthesisVoice(language: here.lowercased().hasPrefix(language) ? here : lang)
        let found = all.first(where: { $0.quality != .default }) ?? usual ?? all.first
        best[language] = found
        return found
    }

    private func advance(to next: Int) {
        guard state == .playing else { return }
        guard next < items.count else { return finish() }
        index = next
        word = 0
        let item = items[next]
        if minutes < 0, let end = chapterEnd, item.s > end.s || (item.s == end.s && item.chapter > end.chapter) {
            halt()
            setTimer(0)
            remember()
        } else {
            output()
        }
        showOnLockScreen()
        emit("sentence")
    }

    /// The end of what the page handed over.
    private func finish() {
        discard()
        setTimer(0)
        state = .ended
        emit("state")
        handBack()
    }

    /// Stops the sound and keeps the place. A clip stays where it is, speech goes on from its last word.
    private func halt() {
        state = .paused
        stopClock()
        player?.pause()
        if utterance != nil {
            utterance = nil
            synthesizer.stopSpeaking(at: .immediate)
        }
    }

    /// Drops whatever is sounding.
    private func silence() {
        player?.stop()
        player = nil
        playing = nil
        if utterance != nil {
            utterance = nil
            synthesizer.stopSpeaking(at: .immediate)
        }
    }

    private func discard() {
        silence()
        stopClock()
        clips = []
        word = 0
        interrupted = false
    }

    /// The place, for a page that is gone by the time it comes back.
    private func remember() {
        guard index < items.count else { return }
        let place: [String: Any] = ["book": book, "s": items[index].s, "a": items[index].a, "at": Int(Date().timeIntervalSince1970 * 1000)]
        UserDefaults.standard.set(place, forKey: Reader.placeKey)
    }

    // MARK: - Sleep timer and following a clip

    private func setTimer(_ chosen: Int) {
        minutes = chosen
        left = chosen > 0 ? TimeInterval(chosen * 60) : 0
        chapterEnd = chosen < 0 && index < items.count ? (s: items[index].s, chapter: items[index].chapter) : nil
        fading = false
        // Also ends a fade that is still going.
        player?.setVolume(1, fadeDuration: 0)
    }

    private func startClock() {
        stopClock()
        ticked = Date()
        let timer = Timer(timeInterval: 0.2, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(timer, forMode: .common)
        clock = timer
    }

    private func stopClock() {
        clock?.invalidate()
        clock = nil
    }

    private func tick() {
        let time = Date()
        let passed = time.timeIntervalSince(ticked)
        ticked = time
        guard state == .playing else { return }
        if minutes > 0 {
            left = max(0, left - passed)
            if left == 0 {
                halt()
                setTimer(0)
                showOnLockScreen()
                emit("state")
                return
            }
            if left <= 5 && !fading {
                fading = true
                player?.setVolume(0, fadeDuration: left)
            }
        }
        guard let player, let clip = playing, player.duration > 0, clip.last < items.count else { return }
        let from = items[clip.first].a
        let reached = Double(from) + player.currentTime / player.duration * Double(items[clip.last].z - from)
        while index < clip.last && Double(items[index + 1].a) <= reached {
            index += 1
            remember()
            showOnLockScreen()
            emit("sentence")
        }
    }

    // MARK: - The players report

    func audioPlayerDidFinishPlaying(_ finished: AVAudioPlayer, successfully flag: Bool) {
        guard finished === player, let clip = playing else { return }
        player = nil
        playing = nil
        advance(to: clip.last + 1)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish finished: AVSpeechUtterance) {
        DispatchQueue.main.async {
            // One that was dropped says nothing.
            guard finished === self.utterance else { return }
            self.utterance = nil
            self.advance(to: self.index + 1)
        }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange, utterance spoken: AVSpeechUtterance) {
        DispatchQueue.main.async {
            guard spoken === self.utterance, self.index < self.items.count else { return }
            self.word = self.spokenFrom + range.location
            // Nobody sees the words while the screen is off.
            guard UIApplication.shared.applicationState == .active else { return }
            let item = self.items[self.index]
            self.send(["type": "word", "session": self.session, "s": item.s, "a": item.a, "from": self.word, "length": range.length])
        }
    }

    // MARK: - Calls, headphones and the lock screen

    #if os(iOS)
    @objc private func interruption(_ note: Notification) {
        guard let value = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: value) else { return }
        let options = AVAudioSession.InterruptionOptions(rawValue: note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
        DispatchQueue.main.async {
            if type == .began {
                guard self.state == .playing else { return }
                self.pause()
                self.interrupted = true
            } else if self.interrupted {
                self.interrupted = false
                // Only when the system says so, for example after a call that was declined.
                if options.contains(.shouldResume) { self.play() }
            }
        }
    }

    @objc private func routeChanged(_ note: Notification) {
        guard let value = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              AVAudioSession.RouteChangeReason(rawValue: value) == .oldDeviceUnavailable else { return }
        // Headphones out: nothing plays aloud by surprise.
        DispatchQueue.main.async { self.pause() }
    }
    #endif

    private func takeControls() {
        guard !controlled else { return }
        controlled = true
        let commands = MPRemoteCommandCenter.shared()
        on(commands.playCommand) { $0.play() }
        on(commands.pauseCommand) { $0.pause() }
        on(commands.togglePlayPauseCommand) { $0.state == .playing ? $0.pause() : $0.play() }
        on(commands.previousTrackCommand) { $0.move(-1) }
        on(commands.nextTrackCommand) { $0.move(1) }
    }

    private func on(_ command: MPRemoteCommand, _ action: @escaping (Reader) -> Void) {
        command.isEnabled = true
        command.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            action(self)
            return .success
        }
    }

    private func showOnLockScreen() {
        guard index < items.count else { return }
        let c = items[index].chapter
        let chapter = c >= 0 && c < chapters.count ? chapters[c] : ""
        // No length and no time passed: nothing true could be said about either.
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: [chapter, author].filter { !$0.isEmpty }.joined(separator: " · "),
            MPMediaItemPropertyAlbumTitle: chapter,
            MPNowPlayingInfoPropertyIsLiveStream: false,
            MPNowPlayingInfoPropertyPlaybackRate: state == .playing ? 1.0 : 0.0
        ]
        if let artwork { info[MPMediaItemPropertyArtwork] = artwork }
        let center = MPNowPlayingInfoCenter.default()
        center.nowPlayingInfo = info
        center.playbackState = state == .playing ? .playing : .paused
    }

    /// Gives the lock screen and the sound back.
    private func handBack() {
        guard controlled else { return }
        controlled = false
        let commands = MPRemoteCommandCenter.shared()
        for command in [commands.playCommand, commands.pauseCommand, commands.togglePlayPauseCommand, commands.previousTrackCommand, commands.nextTrackCommand] {
            command.removeTarget(nil)
            command.isEnabled = false
        }
        let center = MPNowPlayingInfoCenter.default()
        center.nowPlayingInfo = nil
        center.playbackState = .stopped
        #if os(iOS)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        #endif
    }
}
