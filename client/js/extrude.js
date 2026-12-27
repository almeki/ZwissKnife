/* Extrude button: apply the ZK Extrude effect to the selected layer. */
(function () {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;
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

    function loadExtrude() {
        var ext = extensionPath();
        return ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/extrude.jsx");') : "";
    }

    function run() {
        if (busy) return;
        busy = true;
        status("Working…");
        evalAE(loadExtrude() + "swissExtrude()").then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                status((res && res.error) || "Failed", "err");
                return;
            }
            status(res.message || "Done", "ok");
        });
    }

    function bind() {
        var btn = $("extrudeApply");
        if (!btn) return;
        btn.addEventListener("click", run);
    }

    bind();
})();
