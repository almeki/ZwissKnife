(function () {
    "use strict";

    var W = window.KitWin;
    var KEY = "zwissKnife.pictures";
    var BG_KEY = "zwissKnife.bgColor";
    var busy = false;
    var fps = 30;

    function status(text, kind) {
        W.status("picStatus", text, kind);
    }

    function setBusy(on) {
        var ids = ["fitComps", "zoomApply", "sendApply", "clearApply", "removeApply", "batchIndex", "picW", "picH"];
        var presets = document.querySelectorAll("#picPresets .preset");
        var i, el;
        busy = !!on;
        for (i = 0; i < ids.length; i++) {
            el = W.$(ids[i]);
            if (el) el.disabled = busy;
        }
        for (i = 0; i < presets.length; i++) presets[i].disabled = busy;
    }

    function markPreset() {
        var presets = document.querySelectorAll("#picPresets .preset");
        var w = parseSize(W.val("picW"));
        var h = parseSize(W.val("picH"));
        var i, btn, match;
        for (i = 0; i < presets.length; i++) {
            btn = presets[i];
            match = Number(btn.getAttribute("data-w")) === w && Number(btn.getAttribute("data-h")) === h;
            if (match) btn.classList.add("on");
            else btn.classList.remove("on");
        }
    }

    function applyPreset(btn) {
        if (!btn || busy) return;
        W.fill("picW", btn.getAttribute("data-w"));
        W.fill("picH", btn.getAttribute("data-h"));
        markPreset();
        remember();
    }

    function parseSize(raw) {
        var n = parseInt(String(raw || "").replace(",", ".").trim(), 10);
        return isFinite(n) ? n : NaN;
    }

    function batchIndex() {
        var raw = String(W.val("batchIndex") || "").replace(/^\s+|\s+$/g, "");
        var n;
        if (!raw) return 1;
        if (!/^\d+$/.test(raw)) return NaN;
        n = parseInt(raw, 10);
        if (!(n >= 1) || n > 9999) return NaN;
        return n;
    }

    function bgHex() {
        var saved = "";
        try { saved = String(localStorage.getItem(BG_KEY) || "").replace(/^#/, "").toUpperCase(); } catch (e) { saved = ""; }
        return /^[0-9A-F]{6}$/.test(saved) ? saved : "000000";
    }

    function remember() {
        W.saveJson(KEY, {
            w: W.val("picW"),
            h: W.val("picH"),
            idx: W.val("batchIndex")
        });
    }

    function restore() {
        var saved = W.loadJson(KEY);
        W.fill("picW", saved && saved.w ? saved.w : "1080");
        W.fill("picH", saved && saved.h ? saved.h : "1920");
        if (saved && saved.idx) W.fill("batchIndex", saved.idx);
        markPreset();
    }

    function resolveSize() {
        var wEl = W.$("picW");
        var hEl = W.$("picH");
        var wRaw = String(W.val("picW") || "").replace(/^\s+|\s+$/g, "");
        var hRaw = String(W.val("picH") || "").replace(/^\s+|\s+$/g, "");
        var w, h;
        if ((wRaw && !hRaw) || (!wRaw && hRaw)) return { error: "Enter both width and height" };
        w = parseSize(wRaw || "1080");
        h = parseSize(hRaw || "1920");
        if (!isFinite(w) || !isFinite(h)) return { error: "Enter width and height" };
        return { w: w, h: h };
    }

    function run(script, waitText, failText, done) {
        if (busy) return;
        setBusy(true);
        status(waitText);
        W.evalAE(script).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                status((res && res.error) || failText, "err");
                return;
            }
            status(done(res), res.failed ? "err" : "ok");
        });
    }

    function fitComps() {
        var size = resolveSize();
        var batch;
        if (size.error) {
            status(size.error, "err");
            return;
        }
        batch = batchIndex();
        if (!(batch >= 1)) {
            status("Index starts at 1", "err");
            return;
        }
        remember();
        run(
            "swissFitComps(" + [String(size.w), String(size.h), String(fps > 0 ? fps : 30), "0", "null", "0", JSON.stringify(bgHex()), String(batch)].join(",") + ")",
            "Creating comps…",
            "Could not create compositions",
            function (res) {
                var n = res.count || 0;
                var range = res.first && res.last && res.first !== res.last ? (res.first + "–" + res.last) : (res.first || "");
                var text = (n === 1 ? "1 comp" : n + " comps");
                if (range) text += " · " + range;
                text += " · " + res.width + "×" + res.height;
                if (res.replaced) text += " · replaced " + res.replaced;
                if (res.skipped) text += " · skipped " + res.skipped;
                if (res.failed) text += " · failed " + res.failed;
                return text;
            }
        );
    }

    function zoomComps() {
        run("swissZoomComps(100,105)", "Linking transform…", "Could not transform those pictures", function (res) {
            var text = "Transform " + res.from + "–" + res.to +
                " · " + res.layers + (res.layers === 1 ? " picture" : " pictures") +
                " · " + res.comps + (res.comps === 1 ? " comp" : " comps");
            if (res.master) text += " · controls in " + res.master;
            if (res.failed) text += " · failed " + res.failed;
            return text;
        });
    }

    function sendLayers() {
        run("swissSendLayers()", "Sending layers…", "Could not send those layers", function (res) {
            var what = res.name ? res.name : (res.layers + (res.layers === 1 ? " layer" : " layers"));
            var text = what + " → " + res.comps + (res.comps === 1 ? " comp" : " comps");
            if (res.master) text += " · follows " + res.master;
            if (res.failed) text += " · failed " + res.failed;
            return text;
        });
    }

    function clearPictures() {
        run("swissClearPictures()", "Clearing…", "Could not clear those pictures", function (res) {
            return "Cleaned " + res.layers + (res.layers === 1 ? " picture" : " pictures") +
                " · " + res.comps + (res.comps === 1 ? " comp" : " comps");
        });
    }

    function removeLayers() {
        run("swissRemoveLayers()", "Removing…", "Could not remove those layers", function (res) {
            var what = res.name ? res.name : (res.layers + (res.layers === 1 ? " layer" : " layers"));
            return what + " removed · " + res.comps + (res.comps === 1 ? " comp" : " comps");
        });
    }

    function onIndexKey(e) {
        var cur, next, big;
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        cur = batchIndex();
        if (!(cur >= 1)) cur = 1;
        big = e.shiftKey ? 10 : 1;
        next = e.key === "ArrowUp" ? cur + big : cur - big;
        if (next < 1) next = 1;
        if (next > 9999) next = 9999;
        W.fill("batchIndex", String(next));
        remember();
        try { W.$("batchIndex").select(); } catch (eSel) {}
    }

    function seedSize() {
        W.evalAE("swissGetCompInfo()").then(function (res) {
            if (!res || !res.ok) return;
            if (res.fps > 0) fps = res.fps;
        });
    }

    restore();
    W.loadHost();
    seedSize();
    if (window.CSInterface) {
        try { new CSInterface().resizeContent(420, 184); } catch (eResize) {}
    }
    if (W.$("batchIndex")) W.$("batchIndex").addEventListener("keydown", onIndexKey);
    if (W.$("fitComps")) W.$("fitComps").addEventListener("click", fitComps);
    if (W.$("zoomApply")) W.$("zoomApply").addEventListener("click", zoomComps);
    if (W.$("sendApply")) W.$("sendApply").addEventListener("click", sendLayers);
    if (W.$("clearApply")) W.$("clearApply").addEventListener("click", clearPictures);
    if (W.$("removeApply")) W.$("removeApply").addEventListener("click", removeLayers);
    if (W.$("picW")) {
        W.$("picW").addEventListener("input", markPreset);
        W.$("picW").addEventListener("change", remember);
    }
    if (W.$("picH")) {
        W.$("picH").addEventListener("input", markPreset);
        W.$("picH").addEventListener("change", remember);
    }
    (function () {
        var presets = document.querySelectorAll("#picPresets .preset");
        var i;
        for (i = 0; i < presets.length; i++) {
            presets[i].addEventListener("click", function () { applyPreset(this); });
        }
    })();
})();
