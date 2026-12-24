/* Layers tools: duplicate, find effects, export, screenshot, trim. */
(function () {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;
    var busy = false;
    var SHOT_KEY = "zwissKnife.screenshot";

    var WINDOWS = {
        duplicate: { id: "com.zwissknife.duplayers", file: "./dup-layers.html", name: "swissDupLayers", w: 292, h: 248 },
        find: { id: "com.zwissknife.findeffects", file: "./find-effects.html", name: "swissFindEffects", w: 400, h: 520 },
        export: { id: "com.zwissknife.exportcomps", file: "./export-comps.html", name: "swissExportComps", w: 320, h: 292 },
        shot: { id: "com.zwissknife.screenshot", file: "./save-screenshot.html", name: "swissSaveScreenshot", w: 320, h: 312 },
        pictures: { id: "com.zwissknife.pictures", file: "./pictures.html", name: "swissPictures", w: 420, h: 184 }
    };

    function $(id) { return document.getElementById(id); }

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

    function status(text, kind) {
        var foot = $("sizeStatus");
        if (foot) {
            foot.textContent = text || "";
            foot.className = "status" + (kind ? " " + kind : "");
        }
    }

    function setBusy(on) {
        busy = !!on;
        var launch = $("kitLaunch");
        var buttons = [];
        var i;
        if (launch) buttons = buttons.concat([].slice.call(launch.querySelectorAll("button")));
        if ($("dupOpen")) buttons.push($("dupOpen"));
        for (i = 0; i < buttons.length; i++) buttons[i].disabled = busy;
    }

    function run(script, okText) {
        if (busy) return Promise.resolve(null);
        setBusy(true);
        status("Working…");
        return evalAE(script).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                status((res && res.error) || "Failed", "err");
                return res;
            }
            status(res.message || okText || "Done", "ok");
            return res;
        });
    }

    function loadJson(key) {
        try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
    }

    function openKitWindow(kind) {
        var win = WINDOWS[kind];
        function open() {
            cs.requestOpenExtension(win.id, "");
        }
        if (!win) return;
        if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
            try {
                open();
                /* Modeless loads hidden on the first requestOpenExtension; the next call shows it. */
                setTimeout(open, 80);
                return;
            } catch (eOpen) {}
        }
        window.open(win.file, win.name, "width=" + win.w + ",height=" + win.h);
    }

    function withShots(base) {
        var sep;
        base = String(base || "").replace(/[\\\/]+$/, "");
        if (!base) return "";
        if (/(^|[\\\/])скриншоты$/.test(base)) base = base.replace(/скриншоты$/, "Screenshots");
        if (/(^|[\\\/])Screenshots$/.test(base)) return base;
        sep = base.indexOf("\\") >= 0 && base.indexOf("/") < 0 ? "\\" : "/";
        return base + sep + "Screenshots";
    }

    function shotNow(spec) {
        if (spec && spec.folder) {
            spec.folder = withShots(spec.folder);
            run("swissKitScreenshot(" + JSON.stringify(JSON.stringify(spec)) + ")");
            return;
        }
        evalAE("swissKitShotFolder()").then(function (res) {
            if (!res || !res.ok || !res.path) {
                openKitWindow("shot");
                return;
            }
            spec = spec || {};
            spec.folder = withShots(res.path);
            run("swissKitScreenshot(" + JSON.stringify(JSON.stringify(spec)) + ")");
        });
    }

    function bindOpen(el) {
        if (!el) return;
        el.addEventListener("click", function (e) {
            var kind = el.getAttribute("data-kit-open");
            e.stopPropagation();
            if (kind === "shot" && (e.metaKey || e.ctrlKey)) {
                shotNow(loadJson(SHOT_KEY));
                return;
            }
            openKitWindow(kind);
        });
    }

    function bind() {
        var opens = document.querySelectorAll("[data-kit-open]");
        var i;
        for (i = 0; i < opens.length; i++) bindOpen(opens[i]);
        if ($("trimApply")) {
            $("trimApply").addEventListener("click", function () {
                run("swissKitTrimPaths()");
            });
        }
    }

    bind();
})();
