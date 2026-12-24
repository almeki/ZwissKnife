import AVFoundation
import CoreMedia
import CoreVideo
import Foundation

func emit(_ obj: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: obj),
          let s = String(data: data, encoding: .utf8) else { return }
    print(s)
}

let path = CommandLine.arguments.dropFirst().first ?? ""
if path.isEmpty {
    emit(["ok": false, "error": "no file"])
    exit(0)
}

let url = URL(fileURLWithPath: path)
let asset = AVURLAsset(url: url)
let sem = DispatchSemaphore(value: 0)

Task {
    do {
        let tracks = try await asset.loadTracks(withMediaType: .video)
        guard let track = tracks.first else {
            emit(["ok": false, "error": "no video"])
            sem.signal()
            return
        }
        let descs = try await track.load(.formatDescriptions)
        var contains = false
        var mode = ""
        if let d = descs.first {
            let ext = CMFormatDescriptionGetExtensions(d) as NSDictionary?
            if let n = ext?["ContainsAlphaChannel"] as? NSNumber, n.intValue != 0 { contains = true }
            if let m = ext?["AlphaChannelMode"] { mode = "\(m)" }
        }

        var seenClear = false
        var seenSolid = false
        var sampled = false
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        output.alwaysCopiesSampleData = false
        reader.add(output)
        if reader.startReading() {
            var n = 0
            while n < 240, let sample = output.copyNextSampleBuffer() {
                n += 1
                guard let pb = CMSampleBufferGetImageBuffer(sample) else { continue }
                CVPixelBufferLockBaseAddress(pb, .readOnly)
                let w = CVPixelBufferGetWidth(pb)
                let h = CVPixelBufferGetHeight(pb)
                let stride = CVPixelBufferGetBytesPerRow(pb)
                if let base = CVPixelBufferGetBaseAddress(pb) {
                    let bytes = base.assumingMemoryBound(to: UInt8.self)
                    let step = 16
                    var y = 0
                    while y < h && !(seenClear && seenSolid) {
                        let row = bytes.advanced(by: y * stride)
                        var x = 0
                        while x < w {
                            let a = row[x * 4 + 3]
                            if a == 0 { seenClear = true }
                            else { seenSolid = true }
                            if seenClear && seenSolid { break }
                            x += step
                        }
                        y += step
                    }
                    sampled = true
                }
                CVPixelBufferUnlockBaseAddress(pb, .readOnly)
                if seenClear && seenSolid { break }
            }
        }

        emit([
            "ok": contains,
            "contains": contains,
            "mode": mode,
            "sampled": sampled,
            "transparent": seenClear,
            "opaque": seenSolid
        ])
    } catch {
        emit(["ok": false, "error": "\(error)"])
    }
    sem.signal()
}

sem.wait()
