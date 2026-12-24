(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;

    function closeWindow() {
        var cs = window.CSInterface ? new CSInterface() : null;
        try { if (cs && cs.closeExtension) cs.closeExtension(); } catch (eClose) {}
        try { window.close(); } catch (eWin) {}
    }

    function evalHost(payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/text.jsx");';
        return W.evalAE(load + "swissTextReveal(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    function syncEnable() {
        W.$("revDirIn").disabled = !W.checked("revIn");
        W.$("revEaseIn").disabled = !W.checked("revIn");
        W.$("revDirOut").disabled = !W.checked("revOut");
        W.$("revEaseOut").disabled = !W.checked("revOut");
    }

    W.$("revIn").addEventListener("change", syncEnable);
    W.$("revOut").addEventListener("change", syncEnable);
    syncEnable();

    W.$("revApply").addEventListener("click", function () {
        if (busy) return;
        busy = true;
        W.status("revStatus", "Applying…");
        evalHost({
            enableIn: W.checked("revIn"),
            enableOut: W.checked("revOut"),
            dirIn: parseInt(W.val("revDirIn"), 10) || 4,
            dirOut: parseInt(W.val("revDirOut"), 10) || 3,
            easeIn: parseInt(W.val("revEaseIn"), 10) || 5,
            easeOut: parseInt(W.val("revEaseOut"), 10) || 5,
            speed: 50,
            padding: 10,
            controller: W.checked("revCtrl")
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("revStatus", (res && res.error) || "Reveal failed", "err");
                return;
            }
            W.status("revStatus", res.message || "Done", "ok");
            if (W.checked("revClose")) closeWindow();
        });
    });
    W.loadHost();
})();
