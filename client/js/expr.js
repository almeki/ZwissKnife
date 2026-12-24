/* Custom expressions for the Layers expression row. */
(function () {
    "use strict";

    var KEY = "zwissKnife.customExpr";
    var EDIT_KEY = "zwissKnife.exprEdit";
    var OPEN_EVT = "com.zwissknife.exprOpen";
    var CHANGE_EVT = "com.zwissknife.exprChanged";
    var WIN_ID = "com.zwissknife.expression";
    var cs = window.CSInterface ? new CSInterface() : null;
    var deleting = false;

    function $(id) { return document.getElementById(id); }

    function load() {
        var raw = [];
        var i, item, out = [];
        try { raw = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { raw = []; }
        if (!raw || typeof raw.length !== "number") return out;
        for (i = 0; i < raw.length; i++) {
            item = raw[i] || {};
            if (!item.id || !item.expression) continue;
            out.push({
                id: String(item.id),
                name: String(item.name || "Expression").slice(0, 24),
                label: item.label == null ? cleanLabel(item.name) : cleanLabel(item.label),
                prop: String(item.prop || "selected"),
                expression: String(item.expression)
            });
        }
        return out;
    }

    function store(list) {
        try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
    }

    function cleanLabel(value) {
        return String(value || "").replace(/[^A-Za-z0-9]+/g, "").slice(0, 2).toUpperCase();
    }

    function mark(item) {
        if (item && item.label) return item.label;
        return "FX";
    }

    function status(text, kind) {
        var foot = $("sizeStatus");
        if (!foot) return;
        foot.textContent = text || "";
        foot.className = "status" + (kind ? " " + kind : "");
    }

    function extensionPath() {
        var ext = "";
        try { ext = String(cs.getSystemPath("extension") || ""); } catch (e) { ext = ""; }
        return ext.replace(/\\/g, "/").replace(/\/+$/, "");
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

    function setDeleting(on) {
        var row = $("exprRow");
        var trash = $("exprTrash");
        deleting = !!on && load().length > 0;
        if (row) row.classList.toggle("is-deleting", deleting);
        if (trash) {
            trash.classList.toggle("is-on", deleting);
            trash.setAttribute("data-tip", deleting ? "Click an expression to delete" : "Delete an expression");
        }
    }

    function removeItem(id) {
        var list = load();
        var next = [];
        var i, name = "";
        for (i = 0; i < list.length; i++) {
            if (list[i].id === id) name = list[i].name;
            else next.push(list[i]);
        }
        store(next);
        if (!next.length) setDeleting(false);
        render();
        if (name) status("Deleted " + name, "ok");
    }

    function render() {
        var row = $("exprRow");
        var add = $("exprAdd");
        var trash = $("exprTrash");
        var list, i, old, btn, item;
        if (!row || !add) return;
        old = row.querySelectorAll("[data-expr-id]");
        for (i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
        list = load();
        if (trash) trash.hidden = !list.length;
        if (!list.length) setDeleting(false);
        for (i = 0; i < list.length; i++) {
            item = list[i];
            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "icon-btn expr-custom";
            btn.setAttribute("data-expr-id", item.id);
            btn.setAttribute("data-tip", item.name + ". Option: edit");
            btn.setAttribute("aria-label", item.name);
            btn.textContent = mark(item);
            row.insertBefore(btn, $("exprRemove") || trash || add);
        }
    }

    function openFindWindow() {
        var id = "com.zwissknife.findexpr";
        function open() {
            cs.requestOpenExtension(id, "");
        }
        if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
            try {
                open();
                setTimeout(open, 80);
                return;
            } catch (eOpen) {}
        }
        window.open("./find-replace-expr.html", "swissFindExpr", "width=400,height=580");
    }

    function removeExpressions() {
        var ext = extensionPath();
        var loadTools = ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/tools.jsx");') : "";
        status("Working…");
        evalAE(loadTools + "swissRemoveExpressions()").then(function (res) {
            if (!res || !res.ok) {
                status((res && res.error) || "Could not remove expressions", "err");
                return;
            }
            status(res.message || "Removed expressions", "ok");
        });
    }

    function openWindow(id) {
        function open() {
            cs.requestOpenExtension(WIN_ID, "");
        }
        try { localStorage.setItem(EDIT_KEY, id || ""); } catch (eStore) {}
        if (cs && window.__adobe_cep__ && typeof CSEvent === "function" && cs.dispatchEvent) {
            try {
                var event = new CSEvent(OPEN_EVT, "APPLICATION");
                event.data = id || "";
                cs.dispatchEvent(event);
            } catch (eSend) {}
        }
        if (cs && window.__adobe_cep__ && window.__adobe_cep__.requestOpenExtension) {
            try {
                open();
                setTimeout(open, 80);
                return;
            } catch (eOpen) {}
        }
        window.open("./expression.html", "swissExpression", "width=320,height=300");
    }

    function find(id) {
        var list = load();
        var i;
        for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
        return null;
    }

    function applyItem(item) {
        var ext = extensionPath();
        var loadTools = ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/tools.jsx");') : "";
        status("Working…");
        evalAE(loadTools + "swissCustomExpr(" + JSON.stringify(JSON.stringify(item)) + ")").then(function (res) {
            if (!res || !res.ok) {
                status((res && res.error) || "Could not apply the expression", "err");
                return;
            }
            status(res.message || item.name, "ok");
        });
    }

    function applyChanged(evt) {
        var data = evt;
        var list;
        if (evt && typeof evt === "object" && "data" in evt) data = evt.data;
        if (typeof data === "string" && data) {
            try { list = JSON.parse(data); } catch (e) { list = null; }
            if (list && typeof list.length === "number") store(list);
        }
        render();
    }

    function bind() {
        var row = $("exprRow");
        if (!row) return;
        render();
        row.addEventListener("click", function (event) {
            var btn = event.target && event.target.closest ? event.target.closest("[data-expr-id], #exprAdd, #exprTrash, #exprRemove, #exprFindReplace") : null;
            var item;
            if (!btn || !row.contains(btn)) return;
            event.stopPropagation();
            if (btn.id === "exprRemove") {
                setDeleting(false);
                removeExpressions();
                return;
            }
            if (btn.id === "exprFindReplace") {
                setDeleting(false);
                openFindWindow();
                return;
            }
            if (btn.id === "exprTrash") {
                setDeleting(!deleting);
                status(deleting ? "Click an expression to delete" : "");
                return;
            }
            if (btn.id === "exprAdd") {
                setDeleting(false);
                openWindow("");
                return;
            }
            item = find(btn.getAttribute("data-expr-id"));
            if (!item) return;
            if (deleting) {
                removeItem(item.id);
                return;
            }
            if (event.altKey) openWindow(item.id);
            else applyItem(item);
        });
        row.addEventListener("contextmenu", function (event) {
            var btn = event.target && event.target.closest ? event.target.closest("[data-expr-id]") : null;
            var item;
            if (!btn || !row.contains(btn)) return;
            event.preventDefault();
            event.stopPropagation();
            item = find(btn.getAttribute("data-expr-id"));
            if (!item) return;
            setDeleting(false);
            openWindow(item.id);
        });
        if (cs && cs.addEventListener) cs.addEventListener(CHANGE_EVT, applyChanged);
        window.addEventListener("focus", render);
    }

    bind();
})();
