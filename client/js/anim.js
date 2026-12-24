/* Animation tools row: bend, delayer, fader, blink, spin, bounce, stop motion, connect. */
(function () {
    "use strict";

    var KEY = "zwissKnife.delayer";
    var WIN_ID = "com.zwissknife.delayer";
    var BOUNCE_KEY = "zwissKnife.bounce";
    var BOUNCE_WIN = "com.zwissknife.bounce";
    var cs = window.CSInterface ? new CSInterface() : null;
    var busy = false;

    var RUN = {
        bend: "swissAnimBend()",
        fader: "swissAnimAutoFader()",
        blink: "swissAnimBlinker()",
        spin: "swissAnimSpin()",
        stop: "swissAnimStopMotion()",
        connect: "swissAnimConnect()"
    };

    function loadBounce() {
        var ext = extensionPath();
        return ext ? (
            '$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/anim.jsx");' +
            '$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/bounce.jsx");'
        ) : "";
    }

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

    function loadAnim() {
        var ext = extensionPath();
        return ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/anim.jsx");') : "";
    }

    function loadJson(key) {
        try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
    }

    function run(script) {
        if (busy) return;
        busy = true;
        status("Working…");
        evalAE(loadAnim() + script).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                status((res && res.error) || "Failed", "err");
                return;
            }
            status(res.message || "Done", "ok");
        });
    }

    function openWin(id, file, name, w, h) {
        function open() {
            cs.requestOpenExtension(id, "");
        }
        if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
            try {
                open();
                setTimeout(open, 80);
                return;
            } catch (eOpen) {}
        }
        window.open(file, name, "width=" + w + ",height=" + h);
    }

    function openDelayer() {
        openWin(WIN_ID, "./delayer.html", "swissDelayer", 320, 360);
    }

    function openBounce() {
        openWin(BOUNCE_WIN, "./bounce.html", "swissBounce", 320, 430);
    }

    function bind() {
        document.addEventListener("click", function (e) {
            var btn = e.target && e.target.closest ? e.target.closest("[data-anim]") : null;
            var kind, saved;
            if (!btn || busy) return;
            kind = btn.getAttribute("data-anim");
            if (kind === "delayer") {
                if (e.metaKey || e.ctrlKey) {
                    saved = loadJson(KEY);
                    if (!saved) {
                        status("Open Delayer once to save settings", "err");
                        return;
                    }
                    run("swissAnimDelayer(" + JSON.stringify(JSON.stringify(saved)) + ")");
                    return;
                }
                openDelayer();
                return;
            }
            if (kind === "bounce") {
                if (e.metaKey || e.ctrlKey) {
                    saved = loadJson(BOUNCE_KEY);
                    if (!saved) {
                        status("Open Bounce once to save settings", "err");
                        return;
                    }
                    if (busy) return;
                    busy = true;
                    status("Working…");
                    evalAE(loadBounce() + "swissAnimBounce(" + JSON.stringify(JSON.stringify(saved)) + ")").then(function (res) {
                        busy = false;
                        if (!res || !res.ok) {
                            status((res && res.error) || "Failed", "err");
                            return;
                        }
                        status(res.message || "Done", "ok");
                    });
                    return;
                }
                openBounce();
                return;
            }
            if (RUN[kind]) run(RUN[kind]);
        });
    }

    bind();
})();
