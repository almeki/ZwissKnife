/* Text tools row: find, fonts, split, typewriter, box, limiter, wiggly, reveal, highlight. */
(function () {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;
    var busy = false;

    var WINDOWS = {
        find: { id: "com.zwissknife.findtext", file: "./find-replace-text.html", name: "swissFindText", w: 400, h: 580 },
        fonts: { id: "com.zwissknife.fonts", file: "./replace-fonts.html", name: "swissReplaceFonts", w: 420, h: 560 },
        split: { id: "com.zwissknife.splittext", file: "./split-text.html", name: "swissSplitText", w: 460, h: 188 },
        reveal: { id: "com.zwissknife.reveal", file: "./text-reveal.html", name: "swissTextReveal", w: 300, h: 500 },
        highlight: { id: "com.zwissknife.highlight", file: "./highlight-text.html", name: "swissHighlight", w: 430, h: 214 }
    };

    var RUN = {
        type: "swissTextTypewriter()",
        box: "swissTextBox()",
        limit: "swissTextLimiter()",
        wiggly: "swissTextWiggly()"
    };

    function $(id) { return document.getElementById(id); }

    function status(text, kind) {
        var foot = $("sizeStatus");
        if (!foot) return;
        foot.textContent = text || "";
        foot.className = "status" + (kind ? " " + kind : "");
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            if (!cs || !cs.evalScript) {
                resolve({ ok: false, error: "Not connected" });
                return;
            }
            cs.evalScript(script, function (res) {
                var out;
                try { out = JSON.parse(res); }
                catch (e) { out = { ok: false, error: String(res || "Bad response from AE") }; }
                resolve(out);
            });
        });
    }

    function extensionPath() {
        var ext = "";
        try { ext = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { ext = ""; }
        return String(ext || "").replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function loadText() {
        var ext = extensionPath();
        return ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/text.jsx");') : "";
    }

    function run(script) {
        if (busy) return;
        busy = true;
        status("Working…");
        evalAE(loadText() + script).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                status((res && res.error) || "Failed", "err");
                return;
            }
            status(res.message || "Done", "ok");
        });
    }

    function openWindow(kind) {
        var win = WINDOWS[kind];
        function open() { cs.requestOpenExtension(win.id, ""); }
        if (!win) return;
        if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
            try {
                open();
                setTimeout(open, 80);
                return;
            } catch (eOpen) {}
        }
        window.open(win.file, win.name, "width=" + win.w + ",height=" + win.h);
    }

    function bind() {
        document.addEventListener("click", function (e) {
            var btn = e.target && e.target.closest ? e.target.closest("[data-text]") : null;
            var kind;
            if (!btn || busy) return;
            kind = btn.getAttribute("data-text");
            if (WINDOWS[kind]) {
                openWindow(kind);
                return;
            }
            if (RUN[kind]) run(RUN[kind]);
        });
    }

    bind();

    var createBtn = $("createObjectBtn");
    if (createBtn) {
        createBtn.addEventListener("click", function () {
            var id = "com.zwissknife.objects";
            function open() { cs.requestOpenExtension(id, ""); }
            if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
                try {
                    open();
                    setTimeout(open, 80);
                    return;
                } catch (eOpen) {}
            }
            window.open("./create-object.html", "swissCreateObject", "width=500,height=390");
        });
    }
})();
