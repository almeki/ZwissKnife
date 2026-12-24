(function () {
    "use strict";

    var W = window.KitWin;
    var KEY = "zwissKnife.replaceFonts";
    var busy = false;
    var installed = [];
    var fonts = [];
    var rows = [];

    function evalHost(fn, payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/text.jsx");';
        var call = payload ? (fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")") : (fn + "()");
        return W.evalAE(load + call);
    }

    function fillSelect(id, items, value) {
        var el = W.$(id);
        var i, opt, found = false;
        if (!el) return;
        el.innerHTML = "";
        for (i = 0; i < items.length; i++) {
            opt = document.createElement("option");
            opt.value = items[i].value;
            opt.textContent = items[i].label;
            el.appendChild(opt);
            if (value && items[i].value === value) found = true;
        }
        if (found) el.value = value;
        else if (items.length) el.selectedIndex = 0;
    }

    function families() {
        var seen = {};
        var out = [];
        var i;
        for (i = 0; i < installed.length; i++) {
            if (!installed[i].family || seen[installed[i].family]) continue;
            seen[installed[i].family] = true;
            out.push({ value: installed[i].family, label: installed[i].family });
        }
        out.sort(function (a, b) { return a.label < b.label ? -1 : (a.label > b.label ? 1 : 0); });
        return out;
    }

    function stylesFor(family) {
        var out = [];
        var i;
        for (i = 0; i < installed.length; i++) {
            if (installed[i].family !== family) continue;
            out.push({ value: installed[i].post, label: installed[i].style || installed[i].post });
        }
        out.sort(function (a, b) { return a.label < b.label ? -1 : (a.label > b.label ? 1 : 0); });
        return out;
    }

    function currentFont() {
        var post = W.val("fontFind");
        var i;
        for (i = 0; i < fonts.length; i++) if (fonts[i].post === post) return fonts[i];
        return null;
    }

    function save() {
        W.saveJson(KEY, {
            scope: W.val("fontScope") || "comp",
            nested: W.checked("fontNested"),
            font: W.val("fontFind"),
            family: W.val("fontFamily"),
            style: W.val("fontStyle")
        });
    }

    function restore() {
        var saved = W.loadJson(KEY) || {};
        W.fill("fontScope", saved.scope || "comp");
        W.fillCheck("fontNested", saved.nested !== false);
        return saved;
    }

    function refreshStyles(keep) {
        fillSelect("fontStyle", stylesFor(W.val("fontFamily")), keep || "");
    }

    function render() {
        var box = W.$("fontHits");
        var i, row, item;
        if (!box) return;
        box.innerHTML = "";
        if (!rows.length) {
            box.innerHTML = '<div class="kit-empty">No layers use this font</div>';
            return;
        }
        for (i = 0; i < rows.length; i++) {
            row = rows[i];
            item = document.createElement("button");
            item.type = "button";
            item.className = "fonts-line" + (row.locked ? " is-locked" : "");
            item.innerHTML = "<span></span><span></span><span></span>";
            item.children[0].textContent = row.comp;
            item.children[1].textContent = row.name;
            item.children[2].textContent = row.locked ? (row.where + " · locked") : row.where;
            item.addEventListener("dblclick", (function (hit) {
                return function () { evalHost("swissTextShowLayer", { compId: hit.compId, layer: hit.layer }); };
            })(row));
            box.appendChild(item);
        }
    }

    function statusForFont(override) {
        var font = currentFont();
        var n, text;
        if (override) {
            W.status("fontStatus", override, "ok");
            return;
        }
        if (!font) {
            W.status("fontStatus", fonts.length ? "Pick the font to find" : "No text fonts in this search", "");
            return;
        }
        n = font.count || 0;
        text = font.label + " in " + n + (n === 1 ? " layer" : " layers");
        if (font.locked) text += " · " + font.locked + " locked";
        W.status("fontStatus", text, n ? "ok" : "");
    }

    function scan(keepFont, doneMessage) {
        if (busy) return;
        busy = true;
        if (!doneMessage) W.status("fontStatus", "Reading fonts…");
        evalHost("swissTextFontScan", {
            scope: W.val("fontScope") || "comp",
            nested: W.checked("fontNested"),
            font: keepFont || ""
        }).then(function (res) {
            var items, i, chosen;
            busy = false;
            if (!res || !res.ok) {
                fonts = [];
                rows = [];
                fillSelect("fontFind", []);
                render();
                W.status("fontStatus", (res && res.error) || "Find failed", "err");
                return;
            }
            fonts = res.fonts || [];
            fonts.sort(function (a, b) { return a.label < b.label ? -1 : (a.label > b.label ? 1 : 0); });
            items = [];
            for (i = 0; i < fonts.length; i++) {
                items.push({ value: fonts[i].post, label: fonts[i].label + " (" + fonts[i].count + ")" });
            }
            fillSelect("fontFind", items, keepFont || "");
            chosen = W.val("fontFind");
            if (chosen && chosen !== (keepFont || "")) {
                scan(chosen, doneMessage);
                return;
            }
            rows = res.rows || [];
            render();
            statusForFont(doneMessage);
            save();
        });
    }

    function replace() {
        var font = W.val("fontFind");
        var to = W.val("fontStyle");
        if (busy) return;
        if (!font) {
            W.status("fontStatus", "Pick the font to find", "err");
            return;
        }
        if (!to) {
            W.status("fontStatus", "Pick the replacement font", "err");
            return;
        }
        busy = true;
        W.status("fontStatus", "Replacing…");
        evalHost("swissTextFontReplace", {
            scope: W.val("fontScope") || "comp",
            nested: W.checked("fontNested"),
            font: font,
            replace: to
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("fontStatus", (res && res.error) || "Replace failed", "err");
                return;
            }
            scan("", res.message || "Done");
        });
    }

    var saved = restore();
    fillSelect("fontFamily", []);
    evalHost("swissTextFontList").then(function (res) {
        installed = (res && res.fonts) || [];
        fillSelect("fontFamily", families(), saved.family || "");
        refreshStyles(saved.style || "");
        scan(saved.font || "");
    });

    W.$("fontFamily").addEventListener("change", function () {
        refreshStyles("");
        save();
    });
    W.$("fontStyle").addEventListener("change", save);
    W.$("fontFind").addEventListener("change", function () { scan(W.val("fontFind")); });
    W.$("fontScope").addEventListener("change", function () { scan(""); });
    W.$("fontNested").addEventListener("change", function () { scan(W.val("fontFind")); });
    W.$("fontReplaceBtn").addEventListener("click", replace);
    W.loadHost();
})();
