(function () {
    "use strict";

    var W = window.KitWin;
    var KEY = "zwissKnife.bounce";
    var busy = false;

    function loadBounce() {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (!root) return "";
        return '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/anim.jsx");' +
            '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/bounce.jsx");';
    }

    function clamp100(n) {
        n = parseFloat(n);
        if (isNaN(n)) n = 0;
        if (n < 0) n = 0;
        if (n > 100) n = 100;
        return Math.round(n);
    }

    function pair(rangeId, numId, fallback) {
        var range = W.$(rangeId);
        var num = W.$(numId);
        function paint() {
            var v = clamp100(range ? range.value : fallback);
            if (range) {
                range.value = String(v);
                range.style.setProperty("--p", v + "%");
            }
            if (num && document.activeElement !== num) num.value = String(v);
        }
        if (range) range.addEventListener("input", paint);
        if (num) {
            num.addEventListener("change", function () {
                if (range) range.value = String(clamp100(num.value));
                paint();
            });
        }
        paint();
        return {
            get: function () { return clamp100(range ? range.value : fallback); },
            set: function (v) {
                if (range) range.value = String(clamp100(v));
                paint();
            }
        };
    }

    var gravity = pair("bnGravity", "bnGravityNum", 50);
    var amount = pair("bnAmount", "bnAmountNum", 50);
    var duration = pair("bnDuration", "bnDurationNum", 50);
    var chaos = pair("bnChaos", "bnChaosNum", 0);

    function syncSquash() {
        var on = W.checked("bnAddSquash");
        var rows = document.querySelectorAll("[data-squash]");
        var i;
        for (i = 0; i < rows.length; i++) rows[i].classList.toggle("is-off", !on);
    }

    function spec() {
        var out = {
            gravity: gravity.get(),
            addSquash: W.checked("bnAddSquash"),
            squashAmount: amount.get(),
            squashDuration: duration.get(),
            squashChaos: chaos.get(),
            subframeAccuracy: W.checked("bnSubframe"),
            workAreaOnly: W.checked("bnWorkArea"),
            preserveApexX: !W.checked("bnApex")
        };
        W.saveJson(KEY, out);
        return out;
    }

    function restore() {
        var saved = W.loadJson(KEY);
        if (!saved) return;
        gravity.set(saved.gravity);
        amount.set(saved.squashAmount);
        duration.set(saved.squashDuration);
        chaos.set(saved.squashChaos);
        W.fillCheck("bnAddSquash", saved.addSquash !== false);
        W.fillCheck("bnSubframe", saved.subframeAccuracy);
        W.fillCheck("bnWorkArea", saved.workAreaOnly);
        W.fillCheck("bnApex", saved.preserveApexX === false || saved.preserveApexX == null);
    }

    function apply() {
        if (busy) return;
        busy = true;
        W.status("bnStatus", "Working…");
        W.evalAE(loadBounce() + "swissAnimBounce(" + JSON.stringify(JSON.stringify(spec())) + ")").then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("bnStatus", (res && res.error) || "Failed", "err");
                return;
            }
            W.status("bnStatus", res.message || "Done", "ok");
        });
    }

    restore();
    syncSquash();
    ["bnAddSquash", "bnSubframe", "bnWorkArea", "bnApex"].forEach(function (id) {
        W.$(id).addEventListener("change", function () {
            if (id === "bnAddSquash") syncSquash();
            spec();
        });
    });
    W.$("bnApply").addEventListener("click", apply);
    W.loadHost();
})();
