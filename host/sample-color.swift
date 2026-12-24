import AppKit

final class Eyedropper: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        if #available(macOS 14.0, *) {
            NSApp.activate()
        } else {
            NSApp.activate(ignoringOtherApps: true)
        }
        let sampler = NSColorSampler()
        sampler.show { color in
            guard let color = color else {
                exit(2)
            }
            let rgb = color.usingColorSpace(.sRGB) ?? color
            let r = Int((rgb.redComponent * 255.0).rounded())
            let g = Int((rgb.greenComponent * 255.0).rounded())
            let b = Int((rgb.blueComponent * 255.0).rounded())
            let hex = String(format: "#%02X%02X%02X", r, g, b)
            FileHandle.standardOutput.write(Data((hex + "\n").utf8))
            fflush(stdout)
            exit(0)
        }
    }
}

let app = NSApplication.shared
let eyedropper = Eyedropper()
app.delegate = eyedropper
app.run()
