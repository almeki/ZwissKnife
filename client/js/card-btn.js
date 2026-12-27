/* Card button: thickness and a back image for a flat layer. */
(function () {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;
    var KEY = "zwissKnife.card";
    var WIN = "com.zwissknife.card";
    var busy = false;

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

    function loadCard() {
        var ext = extensionPath();
        return ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/card.jsx");') : "";
    }

    function loadJson(key) {
        try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
    }

    function openWin() {
        function open() {
            cs.requestOpenExtension(WIN, "");
        }
        if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
            try {
                open();
                setTimeout(open, 80);
                return;
            } catch (eOpen) {}
        }
        window.open("./card.html", "swissCard", "width=320,height=318");
    }

    function runSaved() {
        var saved = loadJson(KEY);
        if (!saved) {
            status("Open Card once to save settings", "err");
            return;
        }
        if (busy) return;
        busy = true;
        status("Working…");
        window.ZKVolume.apply(evalAE, loadCard, saved).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                status((res && res.error) || "Failed", "err");
                return;
            }
            status(res.message || "Done", "ok");
        }).catch(function (err) {
            busy = false;
            status((err && err.message) || "Failed", "err");
        });
    }

    function bind() {
        var btn = $("cardApply");
        if (!btn) return;
        btn.addEventListener("click", function (e) {
            if (e.metaKey || e.ctrlKey) {
                runSaved();
                return;
            }
            openWin();
        });
    }

    bind();
})();
