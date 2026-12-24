(function () {
    "use strict";

    var W = window.KitWin;
    var KEY = "zwissKnife.splitText";
    var busy = false;

    function evalHost(payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/text.jsx");';
        return W.evalAE(load + "swissTextSplit(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    function save() {
        W.saveJson(KEY, {
            deleteOriginal: W.checked("splitDelete"),
            convert: W.checked("splitConvert"),
            removeAnimators: W.checked("splitAnim")
        });
    }

    function restore() {
        var saved = W.loadJson(KEY) || {};
        W.fillCheck("splitDelete", !!saved.deleteOriginal);
        W.fillCheck("splitConvert", !!saved.convert);
        W.fillCheck("splitAnim", !!saved.removeAnimators);
    }

    function run(mode) {
        if (busy) return;
        busy = true;
        save();
        W.status("splitStatus", "Splitting…");
        evalHost({
            mode: mode,
            deleteOriginal: W.checked("splitDelete"),
            convert: W.checked("splitConvert"),
            removeAnimators: W.checked("splitAnim")
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("splitStatus", (res && res.error) || "Split failed", "err");
                return;
            }
            W.status("splitStatus", res.message || "Done", "ok");
        });
    }

    restore();
    document.querySelector(".split-actions").addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-split]") : null;
        if (btn) run(btn.getAttribute("data-split"));
    });
    W.$("splitDelete").addEventListener("change", save);
    W.$("splitConvert").addEventListener("change", save);
    W.$("splitAnim").addEventListener("change", save);
    W.loadHost();
})();
