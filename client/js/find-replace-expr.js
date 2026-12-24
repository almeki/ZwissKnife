(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var rows = [];
    var KEY = "zwissKnife.findReplaceExpr";

    function spec() {
        var out = {
            search: W.val("exprFind"),
            replace: W.val("exprReplace"),
            scope: W.val("exprScope") || "layers",
            filter: W.val("exprFilter") || "all",
            matchCase: W.checked("exprCase"),
            notInside: W.checked("exprWord")
        };
        W.saveJson(KEY, out);
        return out;
    }

    function restore() {
        var saved = W.loadJson(KEY);
        if (!saved) return;
        W.fill("exprFind", saved.search);
        W.fill("exprReplace", saved.replace);
        W.fill("exprScope", saved.scope);
        W.fill("exprFilter", saved.filter);
        W.fillCheck("exprCase", saved.matchCase);
        W.fillCheck("exprWord", saved.notInside);
    }

    function setBusy(on) {
        busy = !!on;
        if (W.$("exprFindBtn")) W.$("exprFindBtn").disabled = busy;
        if (W.$("exprReplaceAll")) W.$("exprReplaceAll").disabled = busy;
    }

    function clip(text) {
        text = String(text || "").replace(/\s+/g, " ");
        if (text.length > 140) return text.slice(0, 140) + "…";
        return text;
    }

    function render() {
        var box = W.$("exprHits");
        var i, row, item;
        if (!box) return;
        box.innerHTML = "";
        if (!rows.length) {
            box.innerHTML = '<div class="kit-empty">No expressions</div>';
            return;
        }
        for (i = 0; i < rows.length; i++) {
            row = rows[i];
            item = document.createElement("div");
            item.className = "kit-item expr-hit";
            item.innerHTML = "<div><strong></strong><span></span><span class=\"expr-now\"></span><span class=\"expr-new\"></span></div>";
            item.querySelector("strong").textContent = row.propName + (row.error ? " · error" : (row.enabled ? "" : " · off"));
            item.querySelector("span").textContent = row.compName + " / " + row.layerName;
            item.querySelector(".expr-now").textContent = clip(row.current);
            item.querySelector(".expr-new").textContent = clip(row.next);
            box.appendChild(item);
        }
    }

    function evalHost(fn, payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/tools.jsx");';
        return W.evalAE(load + fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    function preview() {
        if (busy) return;
        setBusy(true);
        W.status("exprFindStatus", "Searching…");
        evalHost("swissFindReplacePreview", spec()).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                rows = [];
                render();
                W.status("exprFindStatus", (res && res.error) || "Search failed", "err");
                return;
            }
            rows = res.rows || [];
            render();
            W.status("exprFindStatus", rows.length + (rows.length === 1 ? " expression" : " expressions"), "ok");
        });
    }

    function replaceAll() {
        if (busy) return;
        setBusy(true);
        W.status("exprFindStatus", "Working…");
        evalHost("swissFindReplaceApply", spec()).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                W.status("exprFindStatus", (res && res.error) || "Replace failed", "err");
                return;
            }
            W.status("exprFindStatus", res.message || "Done", "ok");
            preview();
        });
    }

    function findOnModEnter(e) {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            preview();
        }
    }

    W.$("exprFindBtn").addEventListener("click", preview);
    W.$("exprFind").addEventListener("keydown", findOnModEnter);
    W.$("exprReplace").addEventListener("keydown", findOnModEnter);
    W.$("exprReplaceAll").addEventListener("click", replaceAll);

    restore();
    W.loadHost();
})();
