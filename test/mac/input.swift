// Real mouse and keyboard input for the checks of the Mac app, and where its window is.
// The events go through macOS like a person's, so the app cannot tell the difference.
import AppKit

let args = Array(CommandLine.arguments.dropFirst())
func die(_ text: String) -> Never { FileHandle.standardError.write(Data((text + "\n").utf8)); exit(1) }
func number(_ i: Int) -> Double { guard i < args.count, let v = Double(args[i]) else { die("missing number") }; return v }
func point(_ i: Int) -> CGPoint { CGPoint(x: number(i), y: number(i + 1)) }
let source = CGEventSource(stateID: .hidSystemState)
func pause(_ ms: Int) { usleep(useconds_t(ms * 1000)) }
func mouse(_ type: CGEventType, _ at: CGPoint, _ button: CGMouseButton = .left, clicks: Int64 = 1, flags: CGEventFlags = []) {
    guard let e = CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: at, mouseButton: button) else { die("no event") }
    e.setIntegerValueField(.mouseEventClickState, value: clicks)
    e.flags = flags
    e.post(tap: .cghidEventTap)
}
func key(_ code: CGKeyCode, _ flags: CGEventFlags) {
    for down in [true, false] {
        guard let e = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down) else { die("no event") }
        e.flags = flags
        e.post(tap: .cghidEventTap)
        pause(30)
    }
}
func glide(_ from: CGPoint, _ to: CGPoint, dragging: Bool) {
    for i in 1...20 {
        let t = Double(i) / 20
        mouse(dragging ? .leftMouseDragged : .mouseMoved, CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t))
        pause(16)
    }
}

switch args.first ?? "" {
case "trusted": print(AXIsProcessTrusted())
case "window":
    // The biggest window on screen that belongs to the process: id, x, y, width, height.
    let pid = Int(number(1))
    let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    let mine = list.filter { ($0[kCGWindowOwnerPID as String] as? Int) == pid && ($0[kCGWindowLayer as String] as? Int) == 0 }
        .compactMap { w -> (Int, CGRect)? in
            guard let id = w[kCGWindowNumber as String] as? Int, let b = w[kCGWindowBounds as String] as? NSDictionary,
                  let r = CGRect(dictionaryRepresentation: b) else { return nil }
            return (id, r)
        }
        .max { $0.1.width * $0.1.height < $1.1.width * $1.1.height }
    guard let (id, r) = mine else { die("no window") }
    print(id, Int(r.minX), Int(r.minY), Int(r.width), Int(r.height))
case "move": mouse(.mouseMoved, point(1))
case "click":
    let p = point(1), count = args.count > 3 ? Int(number(3)) : 1
    mouse(.mouseMoved, p); pause(60)
    for n in 1...count { mouse(.leftMouseDown, p, clicks: Int64(n)); pause(40); mouse(.leftMouseUp, p, clicks: Int64(n)); pause(60) }
case "right":
    let p = point(1)
    mouse(.mouseMoved, p); pause(60)
    mouse(.rightMouseDown, p, .right); pause(60); mouse(.rightMouseUp, p, .right)
case "drag":
    // x1 y1 x2 y2, and how long the button is held before it moves
    let a = point(1), b = point(3), hold = args.count > 5 ? Int(number(5)) : 60
    mouse(.mouseMoved, a); pause(60)
    mouse(.leftMouseDown, a); pause(hold)
    glide(a, b, dragging: true); pause(80)
    mouse(.leftMouseUp, b)
case "hold":
    let p = point(1)
    mouse(.mouseMoved, p); pause(60)
    mouse(.leftMouseDown, p); pause(Int(number(3))); mouse(.leftMouseUp, p)
case "wheel":
    // Two fingers sideways on a trackpad: x y, then how far.
    mouse(.mouseMoved, point(1)); pause(80)
    for _ in 0..<6 {
        guard let e = CGEvent(scrollWheelEvent2Source: source, units: .pixel, wheelCount: 2, wheel1: 0, wheel2: Int32(number(3)) / 6, wheel3: 0) else { die("no event") }
        e.post(tap: .cghidEventTap); pause(16)
    }
case "key":
    // A key code, then any of cmd shift ctrl alt.
    var flags: CGEventFlags = []
    for m in args.dropFirst(2) {
        flags.insert(m == "cmd" ? .maskCommand : m == "shift" ? .maskShift : m == "ctrl" ? .maskControl : .maskAlternate)
    }
    key(CGKeyCode(number(1)), flags)
case "type":
    for c in args[1].utf16 {
        var unit = c
        for down in [true, false] {
            guard let e = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: down) else { die("no event") }
            e.keyboardSetUnicodeString(stringLength: 1, unicodeString: &unit)
            e.post(tap: .cghidEventTap)
            pause(12)
        }
    }
default: die("unknown command")
}
pause(40)
