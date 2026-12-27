(function () {
    "use strict";

    var W = window.KitWin;
    var KEY = "zwissKnife.card";
    var busy = false;

    function loadCard() {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (!root) return "";
        return '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/card.jsx");';
    }

    function clampThick(n) {
        n = parseFloat(n);
        if (isNaN(n)) n = 10;
        if (n < 1) n = 1;
        if (n > 80) n = 80;
        return Math.round(n);
    }

    function paintThick() {
        var range = W.$("cdThick");
        var num = W.$("cdThickNum");
        var v = clampThick(range ? range.value : 10);
        if (range) {
            range.value = String(v);
            range.style.setProperty("--p", ((v - 1) / 79 * 100) + "%");
        }
        if (num && document.activeElement !== num) num.value = String(v);
        return v;
    }

    function fillSources(sources, keep) {
        var sel = W.$("cdBack");
        var i, opt, id;
        if (!sel) return;
        sel.innerHTML = "";
        opt = document.createElement("option");
        opt.value = "0";
        opt.textContent = "Same as front";
        sel.appendChild(opt);
        sources = sources || [];
        for (i = 0; i < sources.length; i++) {
            opt = document.createElement("option");
            opt.value = String(sources[i].id);
            opt.textContent = sources[i].name;
            sel.appendChild(opt);
        }
        id = keep != null ? String(keep) : "0";
        sel.value = id;
        if (sel.value !== id) sel.value = "0";
    }

    function checked(id, fallback) {
        var el = W.$(id);
        if (!el) return fallback;
        return !!el.checked;
    }

    function spec() {
        var out = {
            thickness: paintThick(),
            backId: parseInt(W.val("cdBack"), 10) || 0,
            backFlip: checked("cdBackFlip", true),
            flipVertical: checked("cdFlipV", false)
        };
        W.saveJson(KEY, out);
        return out;
    }

    function restore() {
        var saved = W.loadJson(KEY);
        if (!saved) return;
        if (W.$("cdThick")) W.$("cdThick").value = String(clampThick(saved.thickness));
        paintThick();
        fillSources([], saved.backId);
        if (W.$("cdBackFlip")) W.$("cdBackFlip").checked = saved.backFlip !== false && saved.backFlip !== 0;
        if (W.$("cdFlipV")) W.$("cdFlipV").checked = saved.flipVertical === true || saved.flipVertical === 1;
    }

    function refresh() {
        W.evalAE(loadCard() + "swissCardInfo()").then(function (res) {
            var name = W.$("cdLayer");
            var saved = W.loadJson(KEY) || {};
            if (!res || !res.ok) {
                if (name) name.textContent = (res && res.error) || "Open a composition";
                return;
            }
            if (name) name.textContent = res.layerName ? res.layerName : "Select the front layer";
            fillSources(res.sources, saved.backId);
        });
    }

    function apply() {
        if (busy) return;
        busy = true;
        W.status("cdStatus", "Working…");
        window.ZKVolume.apply(W.evalAE, loadCard, spec()).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("cdStatus", (res && res.error) || "Failed", "err");
                return;
            }
            W.status("cdStatus", res.message || "Done", "ok");
            refresh();
        }).catch(function (err) {
            busy = false;
            W.status("cdStatus", (err && err.message) || "Failed", "err");
        });
    }

    restore();
    paintThick();
    W.$("cdThick").addEventListener("input", function () {
        paintThick();
        spec();
    });
    W.$("cdThickNum").addEventListener("change", function () {
        W.$("cdThick").value = String(clampThick(W.$("cdThickNum").value));
        paintThick();
        spec();
    });
    W.$("cdBack").addEventListener("change", spec);
    W.$("cdBackFlip").addEventListener("change", spec);
    W.$("cdFlipV").addEventListener("change", spec);
    W.$("cdApply").addEventListener("click", apply);
    W.loadHost();
    refresh();
    setInterval(refresh, 1200);
})();
