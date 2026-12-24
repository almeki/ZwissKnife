(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var rows = [];
    var KEY = "zwissKnife.findReplaceText";

    function spec() {
        var out = {
            find: W.val("textFind"),
            replace: W.val("textReplace"),
            scope: W.val("textScope") || "layers",
            matchCase: W.checked("textCase"),
            notInside: W.checked("textWord")
        };
        W.saveJson(KEY, out);
        return out;
    }

    function restore() {
        var saved = W.loadJson(KEY);
        if (!saved) return;
        W.fill("textFind", saved.find);
        W.fill("textReplace", saved.replace);
        W.fill("textScope", saved.scope);
        W.fillCheck("textCase", saved.matchCase);
        W.fillCheck("textWord", saved.notInside);
    }

    function setBusy(on) {
        busy = !!on;
        if (W.$("textFindBtn")) W.$("textFindBtn").disabled = busy;
        if (W.$("textReplaceAll")) W.$("textReplaceAll").disabled = busy;
    }

    function clip(text) {
        text = String(text || "").replace(/\s+/g, " ");
        if (text.length > 140) return text.slice(0, 140) + "…";
        return text;
    }

    function render() {
        var box = W.$("textHits");
        var i, row, item;
        if (!box) return;
        box.innerHTML = "";
        if (!rows.length) {
            box.innerHTML = '<div class="kit-empty">No matches</div>';
            return;
        }
        for (i = 0; i < rows.length; i++) {
            row = rows[i];
            item = document.createElement("div");
            item.className = "kit-item expr-hit";
            item.innerHTML = "<div><strong></strong><span></span><span class=\"expr-now\"></span><span class=\"expr-new\"></span></div>";
            item.querySelector("strong").textContent = row.name;
            item.querySelector("span").textContent = row.comp;
            item.querySelector(".expr-now").textContent = clip(row.current);
            item.querySelector(".expr-new").textContent = clip(row.next);
            item.addEventListener("dblclick", (function (hit) {
                return function () {
                    evalHost("swissTextShowLayer", { compId: hit.compId, layer: hit.layer });
                };
            })(row));
            box.appendChild(item);
        }
    }

    function evalHost(fn, payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/text.jsx");';
        return W.evalAE(load + fn + "(" + JSON.stringify(JSON.stringify(payload || {})) + ")");
    }

    function preview() {
        if (busy) return;
        setBusy(true);
        W.status("textFindStatus", "Searching…");
        evalHost("swissTextFindPreview", spec()).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                rows = [];
                render();
                W.status("textFindStatus", (res && res.error) || "Find failed", "err");
                return;
            }
            rows = res.rows || [];
            render();
            W.status("textFindStatus", rows.length ? (rows.length + (rows.length === 1 ? " layer" : " layers")) : "No matches", rows.length ? "ok" : "");
        });
    }

    function replaceAll() {
        if (busy) return;
        setBusy(true);
        W.status("textFindStatus", "Replacing…");
        evalHost("swissTextFindReplace", spec()).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                W.status("textFindStatus", (res && res.error) || "Replace failed", "err");
                return;
            }
            W.status("textFindStatus", res.message || "Done", "ok");
            preview();
        });
    }

    W.$("textFindBtn").addEventListener("click", preview);
    W.$("textReplaceAll").addEventListener("click", replaceAll);
    restore();
    W.loadHost();
})();
