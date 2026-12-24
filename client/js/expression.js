/* Separate window for adding and editing a custom expression. */
(function () {
    "use strict";

    var KEY = "zwissKnife.customExpr";
    var EDIT_KEY = "zwissKnife.exprEdit";
    var OPEN_EVT = "com.zwissknife.exprOpen";
    var CHANGE_EVT = "com.zwissknife.exprChanged";
    var cs = window.CSInterface ? new CSInterface() : null;
    var editing = "";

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

    function status(text, kind) {
        var el = $("exprStatus");
        if (!el) return;
        el.textContent = text || "";
        el.className = "status dup-status" + (kind ? " " + kind : "");
    }

    function find(id) {
        var list = load();
        var i;
        for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
        return null;
    }

    function notify(list) {
        var event;
        store(list);
        if (!cs || !window.__adobe_cep__ || typeof CSEvent !== "function" || !cs.dispatchEvent) return;
        event = new CSEvent(CHANGE_EVT, "APPLICATION");
        event.data = JSON.stringify(list);
        try { cs.dispatchEvent(event); } catch (e) {}
    }

    function fill(item) {
        editing = item ? item.id : "";
        $("exprName").value = item ? item.name : "";
        $("exprLabel").value = item && item.label ? item.label : "";
        $("exprProp").value = item && item.prop ? item.prop : "selected";
        $("exprBody").value = item ? item.expression : "";
        $("exprDelete").hidden = !item;
        status("");
        $("exprName").focus();
    }

    function openId(id) {
        fill(id ? find(id) : null);
    }

    function eventData(evt) {
        var data = evt;
        if (evt && typeof evt === "object" && "data" in evt) data = evt.data;
        return data == null ? "" : String(data);
    }

    $("exprEdit").addEventListener("submit", function (event) {
        var list = load();
        var name = $("exprName").value.replace(/^\s+|\s+$/g, "");
        var label = cleanLabel($("exprLabel").value);
        var body = $("exprBody").value.replace(/^\s+|\s+$/g, "");
        var prop = $("exprProp").value;
        var i, item;
        event.preventDefault();
        if (!name) {
            status("Name the expression", "err");
            return;
        }
        if (!body) {
            status("Write an expression", "err");
            return;
        }
        item = { id: editing || ("e" + Date.now()), name: name.slice(0, 24), label: label, prop: prop, expression: body };
        if (editing) {
            for (i = 0; i < list.length; i++) if (list[i].id === editing) list[i] = item;
        } else {
            list.push(item);
            editing = item.id;
            $("exprDelete").hidden = false;
        }
        notify(list);
        status("Saved " + item.name, "ok");
    });

    $("exprDelete").addEventListener("click", function () {
        var list = load();
        var next = [];
        var i, name = "";
        if (!editing) return;
        for (i = 0; i < list.length; i++) {
            if (list[i].id === editing) name = list[i].name;
            else next.push(list[i]);
        }
        notify(next);
        fill(null);
        if (name) status("Deleted " + name, "ok");
    });

    if (cs && cs.addEventListener) {
        cs.addEventListener(OPEN_EVT, function (evt) {
            openId(eventData(evt));
        });
    }

    try { openId(localStorage.getItem(EDIT_KEY) || ""); } catch (eOpen) { openId(""); }
})();
