(function () {
    "use strict";

    var W = window.KitWin;
    var KEY = "zwissKnife.delayer";
    var busy = false;
    var seed = 1;

    function loadAnim() {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (!root) return "";
        return '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/anim.jsx");';
    }

    function spec(order) {
        var out = {
            mode: W.val("delayMode") || "follow",
            leader: W.val("delayLeader") || "",
            delay: parseFloat(W.val("delayFrames")) || 0,
            offset: W.checked("delayOffset"),
            order: order || "ascending",
            seed: seed
        };
        W.saveJson(KEY, out);
        return out;
    }

    function restore() {
        var saved = W.loadJson(KEY);
        if (!saved) return;
        W.fill("delayMode", saved.mode);
        W.fill("delayFrames", saved.delay);
        W.fillCheck("delayOffset", saved.offset);
        if (saved.seed) seed = saved.seed;
    }

    function syncMode() {
        var follow = W.val("delayMode") === "follow";
        if (W.$("delayLeaderRow")) W.$("delayLeaderRow").hidden = !follow;
        if (W.$("delayOffsetRow")) W.$("delayOffsetRow").hidden = !follow;
    }

    function bumpDelay(step) {
        var el = W.$("delayFrames");
        var n = parseFloat(el && el.value);
        if (isNaN(n)) n = 0;
        n = Math.max(0, n + step);
        if (el) el.value = String(n);
    }

    function fillLeaders(names, current) {
        var sel = W.$("delayLeader");
        var i, opt;
        if (!sel) return;
        sel.innerHTML = "";
        for (i = 0; i < names.length; i++) {
            opt = document.createElement("option");
            opt.value = names[i];
            opt.textContent = names[i];
            sel.appendChild(opt);
        }
        if (current) W.fill("delayLeader", current);
    }

    function refresh() {
        W.evalAE(loadAnim() + "swissAnimDelayerInfo()").then(function (res) {
            var names = (res && res.layers) || [];
            fillLeaders(names, W.val("delayLeader") || names[0] || "");
            if (res && res.mode && !W.loadJson(KEY)) W.fill("delayMode", res.mode);
            syncMode();
            if (!res || !res.ok) {
                W.status("delayStatus", (res && res.error) || "Select two or more layers", "err");
                return;
            }
            W.status("delayStatus", "");
        });
    }

    function apply(order) {
        if (busy) return;
        if (order === "random") seed = (seed % 97) + 1;
        busy = true;
        W.status("delayStatus", "Working…");
        W.evalAE(loadAnim() + "swissAnimDelayer(" + JSON.stringify(JSON.stringify(spec(order))) + ")").then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("delayStatus", (res && res.error) || "Failed", "err");
                return;
            }
            W.status("delayStatus", res.message || "Done", "ok");
        });
    }

    W.$("delayMode").addEventListener("change", syncMode);
    W.$("delayUp").addEventListener("click", function () { bumpDelay(1); });
    W.$("delayDown").addEventListener("click", function () { bumpDelay(-1); });
    W.$("delayFrames").addEventListener("change", function () { spec(W.loadJson(KEY) && W.loadJson(KEY).order); });
    document.querySelector(".kit-order").addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-order]") : null;
        if (btn) apply(btn.getAttribute("data-order"));
    });

    restore();
    syncMode();
    W.loadHost();
    refresh();
    window.addEventListener("focus", refresh);
})();
