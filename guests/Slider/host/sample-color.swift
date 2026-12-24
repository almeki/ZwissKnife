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
            let line = hex + "\n"
            FileHandle.standardOutput.write(Data(line.utf8))
            fflush(stdout)
            if CommandLine.arguments.count > 1 {
                let url = URL(fileURLWithPath: CommandLine.arguments[1])
                try? line.write(to: url, atomically: true, encoding: .utf8)
            }
            exit(0)
        }
    }
}

let app = NSApplication.shared
let eyedropper = Eyedropper()
app.delegate = eyedropper
app.run()
