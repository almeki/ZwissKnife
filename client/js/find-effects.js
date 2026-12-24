(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var findRows = [];
    var findPick = {};
    var FIND_KEY = "zwissKnife.findEffects";

    function spec() {
        var out = {
            search: W.val("findSearch"),
            scope: parseInt(W.val("findScope"), 10) || 0,
            filter: parseInt(W.val("findFilter"), 10) || 0,
            matchCase: W.checked("findCase"),
            wholeWord: W.checked("findWord")
        };
        W.saveJson(FIND_KEY, out);
        return out;
    }

    function restore() {
        var saved = W.loadJson(FIND_KEY);
        if (!saved) return;
        W.fill("findSearch", saved.search);
        W.fill("findScope", saved.scope);
        W.fill("findFilter", saved.filter);
        W.fillCheck("findCase", saved.matchCase);
        W.fillCheck("findWord", saved.wholeWord);
    }

    function setBusy(on) {
        var ids = ["findSearchBtn", "findAll", "findNone", "findEnable", "findDisable", "findDelete", "findReveal"];
        var i;
        busy = !!on;
        for (i = 0; i < ids.length; i++) if (W.$(ids[i])) W.$(ids[i]).disabled = busy;
    }

    function renderFind() {
        var box = W.$("findList");
        var i, row, item, on;
        if (!box) return;
        box.innerHTML = "";
        if (!findRows.length) {
            box.innerHTML = '<div class="kit-empty">No effects</div>';
            return;
        }
        for (i = 0; i < findRows.length; i++) {
            row = findRows[i];
            on = !!findPick[row.key];
            item = document.createElement("label");
            item.className = "kit-item" + (on ? " is-on" : "");
            item.innerHTML = '<input type="checkbox"' + (on ? " checked" : "") + " />" +
                "<div><strong></strong><span></span></div>";
            item.querySelector("strong").textContent = row.effectName + (row.missing ? " · missing" : (row.enabled ? "" : " · off"));
            item.querySelector("span").textContent = row.compName + " / " + row.layerName;
            item.querySelector("input").setAttribute("data-key", row.key);
            box.appendChild(item);
        }
    }

    function setFindPick(all) {
        var i;
        findPick = {};
        if (all) {
            for (i = 0; i < findRows.length; i++) findPick[findRows[i].key] = true;
        }
        renderFind();
    }

    function selectedFindKeys() {
        var keys = [];
        var i;
        for (i = 0; i < findRows.length; i++) {
            if (findPick[findRows[i].key]) {
                keys.push({
                    compId: findRows[i].compId,
                    layerIndex: findRows[i].layerIndex,
                    effectIndex: findRows[i].effectIndex
                });
            }
        }
        return keys;
    }

    function sameEffect(a, b) {
        return a && b &&
            a.compId === b.compId &&
            a.layerIndex === b.layerIndex &&
            a.effectIndex === b.effectIndex &&
            a.matchName === b.matchName &&
            a.effectName === b.effectName;
    }

    function keepFindPick(prevRows, prevPick) {
        var next = {};
        var i, j, oldRow, row;
        for (i = 0; i < prevRows.length; i++) {
            oldRow = prevRows[i];
            if (!prevPick[oldRow.key]) continue;
            for (j = 0; j < findRows.length; j++) {
                row = findRows[j];
                if (sameEffect(oldRow, row)) {
                    next[row.key] = true;
                    break;
                }
            }
        }
        findPick = next;
    }

    function searchEffects(keepPick) {
        var prevRows = findRows.slice();
        var prevPick = findPick;
        if (busy) return;
        setBusy(true);
        W.status("findStatus", "Searching…");
        W.evalAE("swissKitFindEffects(" + JSON.stringify(JSON.stringify(spec())) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                W.status("findStatus", (res && res.error) || "Search failed", "err");
                return;
            }
            findRows = res.rows || [];
            if (keepPick) keepFindPick(prevRows, prevPick);
            else findPick = {};
            renderFind();
            W.status("findStatus", findRows.length + (findRows.length === 1 ? " effect" : " effects"), "ok");
        });
    }

    function findAction(action, keys) {
        if (!keys.length) {
            W.status("findStatus", "Select effects in the list", "err");
            return;
        }
        if (busy) return;
        setBusy(true);
        W.status("findStatus", "Working…");
        W.evalAE("swissKitFindAction(" + JSON.stringify(JSON.stringify({ action: action, keys: keys })) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                W.status("findStatus", (res && res.error) || "Failed", "err");
                return;
            }
            W.status("findStatus", res.message || "Done", "ok");
            searchEffects(true);
        });
    }

    W.$("findSearchBtn").addEventListener("click", function () { searchEffects(false); });
    W.$("findSearch").addEventListener("keydown", function (e) {
        if (e.key === "Enter") searchEffects();
    });
    W.$("findAll").addEventListener("click", function () { if (!busy) setFindPick(true); });
    W.$("findNone").addEventListener("click", function () { if (!busy) setFindPick(false); });
    W.$("findEnable").addEventListener("click", function () { findAction("enable", selectedFindKeys()); });
    W.$("findDisable").addEventListener("click", function () { findAction("disable", selectedFindKeys()); });
    W.$("findDelete").addEventListener("click", function () { findAction("delete", selectedFindKeys()); });
    W.$("findReveal").addEventListener("click", function () { findAction("reveal", selectedFindKeys()); });
    W.$("findList").addEventListener("change", function (e) {
        var input = e.target;
        var key = input && input.getAttribute ? input.getAttribute("data-key") : "";
        if (!key) return;
        findPick[key] = !!input.checked;
        renderFind();
    });
    W.$("findList").addEventListener("dblclick", function (e) {
        var item = e.target && e.target.closest ? e.target.closest(".kit-item") : null;
        var input = item ? item.querySelector("input") : null;
        var key = input ? input.getAttribute("data-key") : "";
        var i, row;
        if (!key) return;
        for (i = 0; i < findRows.length; i++) {
            if (findRows[i].key === key) row = findRows[i];
        }
        if (!row) return;
        findAction("reveal", [{ compId: row.compId, layerIndex: row.layerIndex, effectIndex: row.effectIndex }]);
    });

    restore();
    W.loadHost();
})();
