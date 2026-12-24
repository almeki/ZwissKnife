/* Filter — panel */
(function () {
    "use strict";

    var cs = new CSInterface();
    var queue = Promise.resolve();
    var lastSync = 0;
    var nameTimer = null;

    var state = {
        tab: localStorage.getItem("filter.tab") || "type",
        mode: localStorage.getItem("filter.mode") === "all" ? "all" : "any",
        autoSelect: localStorage.getItem("filter.autoSelect") !== "0",
        active: {},
        name: ""
    };

    var appEl = document.getElementById("app");
    var tabsEl = document.getElementById("tabs");
    var modeEl = document.getElementById("mode");
    var chipsEl = document.getElementById("chips");
    var actionsEl = document.getElementById("actions");
    var labelActionsEl = document.getElementById("labelActions");
    var nameInput = document.getElementById("nameInput");
    var autoSelectEl = document.getElementById("autoSelect");
    var statusEl = document.getElementById("status");
    var tipEl = document.getElementById("tip");

    /* ---------- host bridge ---------- */

    function esString(s) {
        return '"' + String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    }

    function setConnected(on) {
        var dot = document.getElementById("statusDot");
        dot.className = "dot" + (on ? " ok" : "");
        dot.title = on ? "Connected to After Effects" : "Not connected";
    }

    // evalScript calls are chained so a recount never overlaps an action.
    function callHost(fn, payload) {
        var script = fn + "(" + (payload === undefined ? "" : esString(JSON.stringify(payload))) + ")";
        var next = queue.then(function () {
            return new Promise(function (resolve) {
                cs.evalScript(script, function (res) {
                    var out;
                    try {
                        out = JSON.parse(res);
                        setConnected(true);
                    } catch (e) {
                        setConnected(false);
                        out = { ok: false, error: String(res || "Bad response from AE") };
                    }
                    resolve(out);
                });
            });
        });
        queue = next;
        return next;
    }

    /* ---------- state helpers ---------- */

    function keyOf(item) {
        return item.cb + (item.arg === undefined ? "" : ":" + item.arg);
    }

    function currentFilters() {
        var list = [];
        Object.keys(state.active).forEach(function (k) { list.push(state.active[k]); });
        if (state.name) list.push({ cb: "name", arg: state.name, not: false });
        return list;
    }

    function payload(extra) {
        var p = { mode: state.mode, filters: currentFilters() };
        Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k]; });
        return p;
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function countText(res) {
        return res.count + " of " + res.total + " layers match";
    }

    function showCount(res, prefix) {
        if (!res.ok) return setStatus(res.error, "err");
        if (!res.comp) return setStatus("No active composition", "err");
        setStatus((prefix || "") + countText(res), res.count ? "ok" : "");
    }

    /* ---------- sync & actions ---------- */

    function sync() {
        lastSync = Date.now();
        if (!currentFilters().length) {
            setStatus("Turn on a filter");
            return Promise.resolve(null);
        }
        var fn = state.autoSelect ? "filterRun" : "filterFind";
        var extra = state.autoSelect ? { action: "select" } : null;
        return callHost(fn, payload(extra)).then(function (res) {
            showCount(res);
            return res;
        });
    }

    function syncSoon() {
        if (Date.now() - lastSync > 400) sync();
    }

    function runAction(spec, arg) {
        if (!currentFilters().length) {
            setStatus("Turn on a filter first", "err");
            return;
        }
        setStatus(spec.label + "…");
        callHost("filterRun", payload({ action: spec.action, arg: arg })).then(function (res) {
            if (!res.ok) return setStatus(res.error, "err");
            if (res.message) return setStatus(spec.label + ": " + res.message);
            var done = spec.label + ": " + res.count + " layers · ";
            return callHost("filterFind", payload()).then(function (now) {
                showCount(now, done + "now ");
            });
        });
    }

    /* ---------- rendering ---------- */

    function tabById(id) {
        for (var i = 0; i < TA_TABS.length; i++) {
            if (TA_TABS[i].id === id) return TA_TABS[i];
        }
        return TA_TABS[0];
    }

    function tabHasActive(tab) {
        return tab.items.some(function (item) { return !!state.active[keyOf(item)]; });
    }

    function renderTabs() {
        tabsEl.innerHTML = "";
        TA_TABS.forEach(function (tab) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tab" + (tab.id === state.tab ? " is-on" : "") + (tabHasActive(tab) ? " has-active" : "");
            btn.textContent = tab.name;
            btn.setAttribute("data-tab", tab.id);
            tabsEl.appendChild(btn);
        });
    }

    function renderChips() {
        var tab = tabById(state.tab);
        chipsEl.innerHTML = "";
        chipsEl.className = "chips" + (tab.layout === "list" ? " is-list" : "");
        if (tab.layout === "list") return renderList(tab);
        tab.items.forEach(function (item, i) {
            var f = state.active[keyOf(item)];
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "chip" + (item.icon ? " icon-chip" : "") + (f ? (f.not ? " is-out" : " is-in") : "");
            btn.setAttribute("data-index", i);
            if (item.icon) {
                btn.setAttribute("data-tip", item.label + ": " + item.tip + ". Alt-click to exclude");
                btn.setAttribute("aria-label", item.label);
                btn.innerHTML = TA_ICONS[item.icon];
                chipsEl.appendChild(btn);
                return;
            }
            btn.setAttribute("data-tip", item.tip + ". Alt-click to exclude");
            if (item.color !== undefined) {
                var sw = document.createElement("span");
                sw.className = "swatch";
                sw.style.background = item.color || "transparent";
                if (!item.color) sw.style.border = "1px solid #555";
                btn.appendChild(sw);
            }
            btn.appendChild(document.createTextNode(item.label));
            chipsEl.appendChild(btn);
        });
    }

    // Compact menu-style rows, grouped like the After Effects blend mode menu.
    function renderList(tab) {
        var cols = document.createElement("div");
        var groupEl = null;
        var lastGroup = null;
        cols.className = "list-cols";
        chipsEl.appendChild(cols);
        tab.items.forEach(function (item, i) {
            var f = state.active[keyOf(item)];
            if (item.group !== lastGroup) {
                groupEl = document.createElement("div");
                groupEl.className = "list-group";
                cols.appendChild(groupEl);
                lastGroup = item.group;
            }
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "list-item" + (f ? (f.not ? " is-out" : " is-in") : "");
            btn.setAttribute("data-index", i);
            btn.setAttribute("data-tip", item.tip + ". Alt-click to exclude");
            btn.textContent = item.label;
            groupEl.appendChild(btn);
        });
    }

    function renderMode() {
        Array.prototype.forEach.call(modeEl.querySelectorAll("button"), function (b) {
            b.className = b.getAttribute("data-mode") === state.mode ? "is-on" : "";
        });
    }

    function renderActions() {
        actionsEl.innerHTML = "";
        TA_ACTION_LIST.forEach(function (spec, i) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "act" + (spec.icon ? " icon-act" : "") + (spec.danger ? " danger" : "");
            btn.setAttribute("data-index", i);
            if (spec.icon) {
                btn.innerHTML = TA_ICONS[spec.icon];
                btn.setAttribute("aria-label", spec.label);
                btn.setAttribute("data-tip", spec.label + ": " + spec.tip);
            } else {
                btn.textContent = spec.label;
                btn.setAttribute("data-tip", spec.tip);
            }
            actionsEl.appendChild(btn);
        });
    }

    function renderAll() {
        renderTabs();
        renderChips();
        renderMode();
    }

    function applyLabels(colors, names) {
        var items = [{ cb: "label", arg: 0, label: "None", color: "", tip: "Layers without a label" }];
        var i, color, name;
        labelActionsEl.innerHTML = "";
        for (i = 0; i < 16; i++) {
            color = (colors && colors[i]) || TA_DEFAULT_LABEL_COLORS[i];
            name = (names && names[i]) || TA_DEFAULT_LABEL_NAMES[i];
            items.push({ cb: "label", arg: i + 1, label: name, color: color, tip: "Layers with the " + name + " label" });
        }
        tabById("label").items = items;

        items.forEach(function (item) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "swatch-btn" + (item.arg === 0 ? " none" : "");
            if (item.color) btn.style.background = item.color;
            btn.setAttribute("data-arg", item.arg);
            btn.setAttribute("data-tip", item.arg === 0 ? "Remove the label" : "Set label to " + item.label);
            labelActionsEl.appendChild(btn);
        });
        renderAll();
    }

    /* ---------- events ---------- */

    function closestWith(el, attr) {
        while (el && el !== document) {
            if (el.hasAttribute && el.hasAttribute(attr)) return el;
            el = el.parentNode;
        }
        return null;
    }

    tabsEl.addEventListener("click", function (e) {
        var btn = closestWith(e.target, "data-tab");
        if (!btn) return;
        state.tab = btn.getAttribute("data-tab");
        localStorage.setItem("filter.tab", state.tab);
        renderAll();
    });

    modeEl.addEventListener("click", function (e) {
        var btn = closestWith(e.target, "data-mode");
        if (!btn) return;
        state.mode = btn.getAttribute("data-mode");
        localStorage.setItem("filter.mode", state.mode);
        renderMode();
        sync();
    });

    chipsEl.addEventListener("click", function (e) {
        var btn = closestWith(e.target, "data-index");
        if (!btn) return;
        var item = tabById(state.tab).items[+btn.getAttribute("data-index")];
        var key = keyOf(item);
        var cur = state.active[key];
        var exclude = e.altKey;
        if (cur && cur.not === exclude) {
            delete state.active[key];
        } else {
            state.active[key] = { cb: item.cb, arg: item.arg, not: exclude };
        }
        renderAll();
        sync();
    });

    actionsEl.addEventListener("click", function (e) {
        var btn = closestWith(e.target, "data-index");
        if (btn) runAction(TA_ACTION_LIST[+btn.getAttribute("data-index")]);
    });

    labelActionsEl.addEventListener("click", function (e) {
        var btn = closestWith(e.target, "data-arg");
        if (btn) runAction({ action: "label", label: "Label" }, +btn.getAttribute("data-arg"));
    });

    nameInput.addEventListener("input", function () {
        clearTimeout(nameTimer);
        nameTimer = setTimeout(function () {
            state.name = nameInput.value.trim();
            nameInput.className = state.name ? "is-on" : "";
            sync();
        }, 250);
    });

    autoSelectEl.checked = state.autoSelect;
    autoSelectEl.addEventListener("change", function () {
        state.autoSelect = autoSelectEl.checked;
        localStorage.setItem("filter.autoSelect", state.autoSelect ? "1" : "0");
        sync();
    });

    document.getElementById("clearBtn").addEventListener("click", function () {
        state.active = {};
        state.name = "";
        nameInput.value = "";
        nameInput.className = "";
        renderAll();
        sync();
    });

    document.getElementById("recountBtn").addEventListener("click", sync);

    var reloadBtn = document.getElementById("panelReload");
    var reloading = false;

    // Re-evaluates the host script first so edits to host/index.jsx are picked up too.
    function reloadPanel() {
        if (reloading) return;
        reloading = true;
        reloadBtn.disabled = true;
        setStatus("Reloading…");

        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (e) { ext = ""; }
        ext = String(ext || "").replace(/\\/g, "/");

        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try {
                window.location.reload();
            } catch (e) {
                reloading = false;
                reloadBtn.disabled = false;
                setStatus("Could not reload panel", "err");
            }
        }

        if (ext) {
            cs.evalScript("$.evalFile(" + esString(ext + "/host/index.jsx") + ")", finish);
        } else {
            finish();
        }
        setTimeout(finish, 1200);
    }

    reloadBtn.addEventListener("click", reloadPanel);

    appEl.addEventListener("mouseenter", syncSoon);
    window.addEventListener("focus", syncSoon);

    /* ---------- tooltips ---------- */

    var tipTimer = null;

    function hideTip() {
        clearTimeout(tipTimer);
        tipEl.className = "tip";
    }

    document.addEventListener("mouseover", function (e) {
        var el = closestWith(e.target, "data-tip");
        hideTip();
        if (!el) return;
        tipTimer = setTimeout(function () {
            var r = el.getBoundingClientRect();
            tipEl.textContent = el.getAttribute("data-tip");
            tipEl.className = "tip on";
            var w = tipEl.offsetWidth;
            var h = tipEl.offsetHeight;
            var left = Math.max(4, Math.min(r.left, window.innerWidth - w - 4));
            var top = r.bottom + 6;
            if (top + h > window.innerHeight - 4) top = r.top - h - 6;
            tipEl.style.left = left + "px";
            tipEl.style.top = Math.max(4, top) + "px";
        }, 450);
    });

    document.addEventListener("mousedown", hideTip);
    document.addEventListener("mouseleave", hideTip);

    /* ---------- init ---------- */

    renderActions();
    applyLabels(null, null);
    callHost("filterLabels").then(function (res) {
        if (res.ok) applyLabels(res.colors, res.names);
    });
    sync();
})();
