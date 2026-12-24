(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var exportFolder = "";
    var EXPORT_KEY = "zwissKnife.exportComps";

    function spec() {
        var out = {
            folder: exportFolder || W.val("expFolder"),
            mode: W.val("expMode"),
            pattern: W.val("expPattern") || "$comp",
            linked: W.checked("expLinked"),
            collect: W.checked("expCollect"),
            saveFirst: W.checked("expSave"),
            collectRev: 2
        };
        W.saveJson(EXPORT_KEY, out);
        return out;
    }

    function restore() {
        var exp = W.loadJson(EXPORT_KEY);
        if (!exp) return;
        W.fill("expMode", exp.mode);
        W.fill("expPattern", exp.pattern);
        W.fillCheck("expLinked", exp.linked !== false);
        W.fillCheck("expCollect", exp.collectRev === 2 ? exp.collect : true);
        W.fillCheck("expSave", exp.saveFirst !== false);
        if (exp.folder) {
            exportFolder = exp.folder;
            W.fill("expFolder", exp.folder);
        }
    }

    function setBusy(on) {
        busy = !!on;
        if (W.$("expApply")) W.$("expApply").disabled = busy;
        if (W.$("expFolderBtn")) W.$("expFolderBtn").disabled = busy;
    }

    W.$("expFolderBtn").addEventListener("click", function () {
        W.evalAE("swissKitPickFolder()").then(function (res) {
            if (!res || !res.ok) {
                if (res && res.error && res.error !== "Cancelled") W.status("expStatus", res.error, "err");
                return;
            }
            exportFolder = res.path;
            W.fill("expFolder", res.path);
        });
    });

    W.$("expApply").addEventListener("click", function () {
        var data = spec();
        if (busy) return;
        if (!data.folder) {
            W.status("expStatus", "Choose a folder", "err");
            return;
        }
        setBusy(true);
        W.status("expStatus", "Working…");
        W.evalAE("swissKitExportComps(" + JSON.stringify(JSON.stringify(data)) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                W.status("expStatus", (res && res.error) || "Failed", "err");
                return;
            }
            W.status("expStatus", res.message || "Done", "ok");
        });
    });

    restore();
    W.loadHost();
})();
