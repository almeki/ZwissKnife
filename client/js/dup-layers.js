(function () {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;
    var busy = false;
    var DUP_KEY = "zwissKnife.duplicate";

    function $(id) { return document.getElementById(id); }

    function status(text, kind) {
        var el = $("dupStatus");
        if (!el) return;
        el.textContent = text || "";
        el.className = "status dup-status" + (kind ? " " + kind : "");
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

    function num(id, fallback) {
        var el = $(id);
        var n = el ? parseFloat(el.value) : NaN;
        return isNaN(n) ? fallback : n;
    }

    function val(id) {
        var el = $(id);
        return el ? String(el.value || "") : "";
    }

    function fill(id, value) {
        var el = $(id);
        if (el && value != null) el.value = value;
    }

    function fillCheck(id, value) {
        var el = $(id);
        if (el) el.checked = !!value;
    }

    function saveJson(data) {
        try { localStorage.setItem(DUP_KEY, JSON.stringify(data)); } catch (e) {}
    }

    function loadJson() {
        try { return JSON.parse(localStorage.getItem(DUP_KEY) || "null"); } catch (e) { return null; }
    }

    function spec() {
        var out = {
            count: num("dupCount", 1),
            x: num("dupX", 0),
            y: num("dupY", 0),
            z: num("dupZ", 0),
            rotation: num("dupRot", 0),
            scale: num("dupScale", 0),
            opacity: num("dupOpacity", 0),
            frames: num("dupFrames", 0),
            parenting: parseInt(val("dupParent"), 10) || 0,
            above: !!($("dupAbove") && $("dupAbove").checked)
        };
        saveJson(out);
        return out;
    }

    function reset() {
        fill("dupCount", 1);
        fill("dupX", 0);
        fill("dupY", 0);
        fill("dupZ", 0);
        fill("dupRot", 0);
        fill("dupScale", 0);
        fill("dupOpacity", 0);
        fill("dupFrames", 0);
        fill("dupParent", 0);
        fillCheck("dupAbove", false);
    }

    function restore() {
        var dup = loadJson();
        if (!dup) return;
        fill("dupCount", dup.count);
        fill("dupX", dup.x);
        fill("dupY", dup.y);
        fill("dupZ", dup.z);
        fill("dupRot", dup.rotation);
        fill("dupScale", dup.scale);
        fill("dupOpacity", dup.opacity);
        fill("dupFrames", dup.frames);
        fill("dupParent", dup.parenting);
        fillCheck("dupAbove", dup.above);
    }

    function setBusy(on) {
        busy = !!on;
        if ($("dupApply")) $("dupApply").disabled = busy;
        if ($("dupReset")) $("dupReset").disabled = busy;
    }

    function loadHost() {
        var root = "";
        if (!cs || !cs.getSystemPath) return;
        try { root = cs.getSystemPath("extension"); } catch (e) { root = ""; }
        if (!root) return;
        cs.evalScript('$.evalFile("' + String(root).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/index.jsx")', function () {});
    }

    $("dupReset").addEventListener("click", reset);
    $("dupApply").addEventListener("click", function () {
        if (busy) return;
        setBusy(true);
        status("Working…");
        evalAE("swissKitDuplicate(" + JSON.stringify(JSON.stringify(spec())) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                status((res && res.error) || "Failed", "err");
                return;
            }
            status(res.message || "Done", "ok");
        });
    });

    restore();
    loadHost();
})();
