(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var shotFolder = "";
    var lastShotPath = "";
    var SHOT_KEY = "zwissKnife.screenshot";

    function withShots(base) {
        var sep;
        base = String(base || "").replace(/[\\\/]+$/, "");
        if (!base) return "";
        if (/(^|[\\\/])скриншоты$/.test(base)) base = base.replace(/скриншоты$/, "Screenshots");
        if (/(^|[\\\/])Screenshots$/.test(base)) return base;
        sep = base.indexOf("\\") >= 0 && base.indexOf("/") < 0 ? "\\" : "/";
        return base + sep + "Screenshots";
    }

    function showFolder(base) {
        shotFolder = String(base || "").replace(/[\\\/]+$/, "");
        if (/(^|[\\\/])(Screenshots|скриншоты)$/.test(shotFolder)) shotFolder = shotFolder.replace(/[\\\/](Screenshots|скриншоты)$/, "");
        W.fill("shotFolder", withShots(shotFolder));
    }

    function spec() {
        return {
            folder: withShots(shotFolder || W.val("shotFolder")),
            format: W.val("shotFormat"),
            resolution: parseInt(W.val("shotRes"), 10) || 0,
            scope: W.val("shotScope"),
            pattern: W.val("shotPattern") || "$comp_$frame",
            increment: W.checked("shotInc")
        };
    }

    function restore() {
        var shot = W.loadJson(SHOT_KEY);
        if (!shot) return;
        W.fill("shotFormat", shot.format);
        W.fill("shotRes", shot.resolution);
        W.fill("shotScope", shot.scope);
        W.fill("shotPattern", shot.pattern);
        W.fillCheck("shotInc", shot.increment !== false);
        if (shot.folder) showFolder(shot.folder);
    }

    function useProjectFolder() {
        if (shotFolder) return;
        W.evalAE("swissKitShotFolder()").then(function (res) {
            if (shotFolder) return;
            if (!res || !res.ok) {
                if (res && res.error && res.error !== "Not connected") W.status("shotStatus", res.error, "err");
                return;
            }
            showFolder(res.path);
        });
    }

    function setReveal(on) {
        var btn = W.$("shotReveal");
        var active = !!on && !busy;
        if (!btn) return;
        btn.disabled = !active;
        if (active) btn.classList.add("is-on");
        else btn.classList.remove("is-on");
    }

    function setBusy(on) {
        busy = !!on;
        if (W.$("shotApply")) W.$("shotApply").disabled = busy;
        if (W.$("shotFolderBtn")) W.$("shotFolderBtn").disabled = busy;
        setReveal(!!lastShotPath);
    }

    function runShot(data) {
        if (busy) return;
        if (!data.folder) {
            W.status("shotStatus", "Choose a folder", "err");
            return;
        }
        setBusy(true);
        W.status("shotStatus", "Working…");
        W.evalAE("swissKitScreenshot(" + JSON.stringify(JSON.stringify(data)) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                W.status("shotStatus", (res && res.error) || "Failed", "err");
                return;
            }
            lastShotPath = res.path || res.folder || data.folder;
            setReveal(true);
            W.status("shotStatus", res.message || "Done", "ok");
        });
    }

    W.$("shotFolderBtn").addEventListener("click", function () {
        W.evalAE("swissKitPickFolder()").then(function (res) {
            if (!res || !res.ok) {
                if (res && res.error && res.error !== "Cancelled") W.status("shotStatus", res.error, "err");
                return;
            }
            showFolder(res.path);
        });
    });

    W.$("shotApply").addEventListener("click", function (e) {
        var data;
        if (e.metaKey || e.ctrlKey) {
            data = W.loadJson(SHOT_KEY);
            if (!data) data = spec();
        } else {
            data = spec();
            W.saveJson(SHOT_KEY, data);
        }
        runShot(data);
    });

    W.$("shotReveal").addEventListener("click", function () {
        if (busy || !lastShotPath) return;
        W.evalAE("swissKitRevealFolder(" + JSON.stringify(lastShotPath) + ")").then(function (res) {
            if (!res || !res.ok) W.status("shotStatus", (res && res.error) || "Could not open folder", "err");
        });
    });

    setReveal(false);
    restore();
    useProjectFolder();
    W.loadHost();
})();
