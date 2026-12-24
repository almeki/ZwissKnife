/* Shared helpers for kit Modeless windows. */
(function (root) {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;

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

    function status(id, text, kind) {
        var el = $(id);
        if (!el) return;
        el.textContent = text || "";
        el.className = "status dup-status" + (kind ? " " + kind : "");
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

    function checked(id) {
        var el = $(id);
        return !!(el && el.checked);
    }

    function fill(id, value) {
        var el = $(id);
        if (el && value != null) el.value = value;
    }

    function fillCheck(id, value) {
        var el = $(id);
        if (el) el.checked = !!value;
    }

    function saveJson(key, data) {
        try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
    }

    function loadJson(key) {
        try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
    }

    function loadHost() {
        var rootPath = "";
        if (!cs || !cs.getSystemPath) return;
        try { rootPath = cs.getSystemPath("extension"); } catch (e) { rootPath = ""; }
        if (!rootPath) return;
        cs.evalScript('$.evalFile("' + String(rootPath).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/index.jsx")', function () {});
    }

    root.KitWin = {
        $: $,
        evalAE: evalAE,
        status: status,
        num: num,
        val: val,
        checked: checked,
        fill: fill,
        fillCheck: fillCheck,
        saveJson: saveJson,
        loadJson: loadJson,
        loadHost: loadHost
    };
})(window);
