/*
 * Sizes for HEVC with alpha.
 * Smaller, Standard and High are fixed: 1200, 4000 and 7000 kb/s
 * (1.2, 4 and 7 Mbit/s). The MB on the button is that rate times
 * the duration. VideoToolbox may still write a smaller file.
 */
var AlphaQuote = (function () {
    var MIN_KBPS = 200;
    var MAX_KBPS = 80000;

    function trim(s) {
        return String(s == null ? "" : s).replace(/^\s+|\s+$/g, "");
    }

    function parseRate(s) {
        var p = String(s || "").split("/");
        var n = Number(p[0]);
        var d = Number(p[1] || 1);
        if (!isFinite(n) || !isFinite(d) || d === 0 || n <= 0) return 0;
        return n / d;
    }

    function hasAlpha(pix, codec, profile) {
        pix = String(pix || "").toLowerCase();
        if (pix.indexOf("yuva") !== -1) return true;
        if (pix.indexOf("rgba") !== -1 || pix.indexOf("bgra") !== -1) return true;
        if (pix.indexOf("argb") !== -1 || pix.indexOf("abgr") !== -1) return true;
        if (pix.indexOf("gbrap") !== -1 || pix.indexOf("gbra") !== -1) return true;
        if (pix === "ya8" || pix === "ya16" || pix.indexOf("alpha") !== -1) return true;
        if (/4444/.test(String(profile || "")) && /prores/i.test(String(codec || ""))) return true;
        return false;
    }

    function fromProbe(json) {
        var streams = json && json.streams ? json.streams : [];
        var format = json && json.format ? json.format : {};
        var video = null;
        var audio = false;
        var i;
        for (i = 0; i < streams.length; i++) {
            if (!video && streams[i].codec_type === "video") video = streams[i];
            if (streams[i].codec_type === "audio") audio = true;
        }
        if (!video) return { ok: false, error: "This file has no video." };
        var fps = parseRate(video.r_frame_rate);
        var duration = Number(video.duration);
        if (!(duration > 0)) duration = Number(format.duration);
        var frames = Number(video.nb_frames);
        if (!(duration > 0) && frames > 0 && fps > 0) duration = frames / fps;
        if (!(duration > 0.05) || !(fps > 0)) {
            return { ok: false, error: "Could not read the duration." };
        }
        var width = Number(video.width);
        var height = Number(video.height);
        if (!(width > 0) || !(height > 0)) {
            return { ok: false, error: "Could not read the frame size." };
        }
        return {
            ok: true,
            width: width,
            height: height,
            fps: fps,
            duration: duration,
            alpha: hasAlpha(video.pix_fmt, video.codec_name, video.profile),
            audio: audio,
            codec: String(video.codec_name || ""),
            profile: String(video.profile || ""),
            pixFmt: String(video.pix_fmt || ""),
            sizeBytes: Number(format.size) || 0
        };
    }

    function clampKbps(k) {
        if (k < MIN_KBPS) return MIN_KBPS;
        if (k > MAX_KBPS) return MAX_KBPS;
        return k;
    }

    function tier(id, label, kbps, alpha, duration) {
        var k = clampKbps(kbps);
        return {
            id: id,
            label: label,
            kbps: k,
            alpha: alpha,
            mb: k * duration / 8 / 1024,
            capped: k !== kbps
        };
    }

    function presets(width, height, fps, duration) {
        return {
            smaller: tier("smaller", "Smaller", 1200, 0.6, duration),
            standard: tier("standard", "Standard", 4000, 0.75, duration),
            high: tier("high", "High", 7000, 0.9, duration)
        };
    }

    function kbpsFromMb(mb, duration) {
        if (!(mb > 0) || !(duration > 0)) return 0;
        return clampKbps(mb * 1024 * 8 / duration);
    }

    function mbFromKbps(kbps, duration) {
        if (!(kbps > 0) || !(duration > 0)) return 0;
        return kbps * duration / 8 / 1024;
    }

    function formatKbps(kbps) {
        if (!(kbps > 0) || !isFinite(kbps)) return "";
        return String(Math.round(kbps));
    }

    function parseKbps(text) {
        var n = Number(trim(text).replace(",", "."));
        if (!(n > 0) || !isFinite(n)) return 0;
        return clampKbps(n);
    }

    function formatMb(mb) {
        var n;
        if (!(mb > 0) || !isFinite(mb)) return "";
        n = Math.round(mb * 10) / 10;
        if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
        return n.toFixed(1);
    }

    function formatSec(s) {
        var n = Math.round(Number(s) * 10) / 10;
        if (!isFinite(n)) return "";
        if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
        return n.toFixed(1);
    }

    function formatFps(fps) {
        var r = Math.round(fps);
        if (Math.abs(fps - r) < 0.01) return String(r);
        return String(Math.round(fps * 100) / 100);
    }

    function formatBytes(n) {
        var mb = Number(n) / (1024 * 1024);
        if (!(n > 0)) return "";
        if (mb >= 10) return String(Math.round(mb)) + " MB";
        if (mb >= 0.1) return formatMb(mb) + " MB";
        return String(Math.max(1, Math.round(n / 1024))) + " KB";
    }

    function codecLabel(codec, profile) {
        if (/prores/i.test(codec || "") && profile) return "ProRes " + profile;
        return codec || "";
    }

    function safeStem(name) {
        var s = String(name || "movie").replace(/\.[^.\/\\]+$/, "");
        s = s.replace(/[\/\\:*?"<>|]/g, "-").replace(/\s+/g, " ");
        s = trim(s).replace(/-alpha(-\d+)?$/i, "");
        return s || "movie";
    }

    function freeAlphaName(stem, exists) {
        var base = safeStem(stem);
        var name = base + "-alpha.mov";
        var n = 2;
        while (exists(name)) {
            name = base + "-alpha-" + n + ".mov";
            n += 1;
            if (n > 999) break;
        }
        return name;
    }

    function parseMb(text) {
        var n = Number(trim(text).replace(",", "."));
        if (!(n > 0) || !isFinite(n)) return 0;
        return n;
    }

    function encodeArgs(opts) {
        var kbps = Math.round(clampKbps(opts.kbps));
        var alpha = Number(opts.alpha);
        if (!(alpha > 0)) alpha = 0.75;
        if (alpha > 1) alpha = 1;
        var args = [
            "-hide_banner", "-y", "-i", opts.input,
            "-map", "0:v:0"
        ];
        if (opts.keepAudio) args.push("-map", "0:a:0", "-c:a", "aac", "-b:a", "192k");
        else args.push("-an");
        args.push(
            "-dn",
            "-c:v", "hevc_videotoolbox",
            "-allow_sw", "1",
            "-alpha_quality", alpha.toFixed(2),
            "-b:v", kbps + "k",
            "-pix_fmt", "bgra",
            "-tag:v", "hvc1",
            "-movflags", "+faststart",
            "-progress", "pipe:1",
            "-nostats",
            "-f", "mov",
            opts.output
        );
        return { args: args, kbps: kbps, alpha: Number(alpha.toFixed(2)) };
    }

    return {
        fromProbe: fromProbe,
        presets: presets,
        kbpsFromMb: kbpsFromMb,
        mbFromKbps: mbFromKbps,
        formatKbps: formatKbps,
        parseKbps: parseKbps,
        formatMb: formatMb,
        formatSec: formatSec,
        formatFps: formatFps,
        formatBytes: formatBytes,
        codecLabel: codecLabel,
        safeStem: safeStem,
        freeAlphaName: freeAlphaName,
        parseMb: parseMb,
        encodeArgs: encodeArgs
    };
})();

if (typeof module === "object" && module && module.exports) module.exports = AlphaQuote;
