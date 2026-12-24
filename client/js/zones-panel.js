(function () {
    var STORE = "zwissknife.zones.v4";
    var cs = new CSInterface();
    var inHost = typeof window.__adobe_cep__ !== "undefined";
    var pane = document.getElementById("tabZones");
    if (!pane || typeof ZONES === "undefined") return;

    var state = { id: "stories", guide: true, lock: false };
    var defaults = {};
    var saved = null;
    var ready = false;
    var busy = false;
    var statusEl = document.getElementById("sizeStatus");
    var sub = document.getElementById("znSub");
    var frame = document.getElementById("znFrame");
    var barTop = document.getElementById("znBarTop");
    var barBottom = document.getElementById("znBarBottom");
    var barLeft = document.getElementById("znBarLeft");
    var barRight = document.getElementById("znBarRight");
    var barLow = document.getElementById("znBarLow");
    var timer = null;

    function el(id) { return document.getElementById(id); }

    function readStore(key) {
        try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
    }

    function load() {
        saved = readStore(STORE);
        if (!saved) {
            var old = readStore("zwissknife.zones.v3");
            if (old) saved = { id: old.id, guide: old.guide, lock: old.lock };
        }
        if (!saved) return;
        if (saved.id && ZONES.preset(saved.id)) state.id = saved.id;
        if (saved.guide != null) state.guide = !!saved.guide;
        if (saved.lock != null) state.lock = !!saved.lock;
        if (saved.defaults && typeof saved.defaults === "object") defaults = saved.defaults;
    }

    function fieldsNow() {
        return {
            top: el("znTop").value,
            bottom: el("znBottom").value,
            left: el("znLeft").value,
            right: el("znRight").value,
            below: el("znBelow").value,
            buttons: el("znButtons").value,
            column: el("znColumn").checked
        };
    }

    function applyFields(snap) {
        if (!snap) return;
        el("znTop").value = snap.top;
        el("znBottom").value = snap.bottom;
        el("znLeft").value = snap.left;
        el("znRight").value = snap.right;
        el("znBelow").value = snap.below;
        el("znButtons").value = snap.buttons;
        el("znColumn").checked = !!snap.column;
    }

    function factorySnap(p) {
        return {
            top: ZONES.formatPercent(p.top),
            bottom: ZONES.formatPercent(p.bottom),
            left: ZONES.formatPercent(p.left),
            right: ZONES.formatPercent(p.right),
            below: ZONES.formatPercent(p.step || { n: 44, d: 100 }),
            buttons: ZONES.formatPercent(p.rightBelow || { n: 28, d: 100 }),
            column: !!p.column
        };
    }

    function baseline(p) {
        var snap = defaults[p.id];
        if (snap && snap.top != null) return snap;
        return factorySnap(p);
    }

    function sameSnap(a, b) {
        if (!a || !b) return false;
        return a.top === b.top && a.bottom === b.bottom && a.left === b.left && a.right === b.right &&
            a.below === b.below && a.buttons === b.buttons && !!a.column === !!b.column;
    }

    function markSave() {
        var btn = el("znSave");
        var p = ZONES.preset(state.id);
        if (!btn || !p) return;
        btn.className = sameSnap(fieldsNow(), baseline(p)) ? "save-btn" : "save-btn is-dirty";
    }

    function fieldEdge(id, exact, max) {
        var text = String(el(id).value).replace(",", ".").replace(/^\s+|\s+$/g, "");
        if (exact && ZONES.formatPercent(exact) === text) return exact;
        return ZONES.edgeFromPercent(text, max);
    }

    function extPath() {
        var ext = "";
        try { ext = String(cs.getSystemPath("extension") || ""); } catch (e) {}
        return ext.replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function currentRaw() {
        var p = ZONES.preset(state.id) || ZONES.presets[0];
        return {
            ext: extPath(),
            id: p.id,
            name: p.name,
            ratioW: p.ratioW,
            ratioH: p.ratioH,
            top: fieldEdge("znTop", p.top, 80),
            bottom: fieldEdge("znBottom", p.bottom, 80),
            left: fieldEdge("znLeft", p.left, 80),
            right: fieldEdge("znRight", p.right, 80),
            step: fieldEdge("znBelow", p.step || { n: 44, d: 100 }, 95),
            rightBelow: fieldEdge("znButtons", p.rightBelow || { n: 28, d: 100 }, 80),
            column: el("znColumn").checked,
            swatch: p.labelIndex || 1,
            color: "#ff3b4e",
            opacity: 35,
            guide: el("znGuide").checked,
            lock: el("znLock").checked
        };
    }

    function save() {
        var data = {
            id: state.id,
            guide: el("znGuide").checked,
            lock: el("znLock").checked,
            defaults: defaults
        };
        state.guide = data.guide;
        state.lock = data.lock;
        try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {}
    }

    function rgba(hex, opacity) {
        var n = String(hex || "#ff3b4e").replace("#", "");
        if (n.length !== 6) n = "ff3b4e";
        return "rgba(" + parseInt(n.substring(0, 2), 16) + "," + parseInt(n.substring(2, 4), 16) + "," + parseInt(n.substring(4, 6), 16) + "," + (opacity / 100) + ")";
    }

    function draw() {
        var raw = currentRaw();
        var b = ZONES.bars(raw);
        var tint = rgba(raw.color, raw.opacity);
        var bars = [barTop, barBottom, barLeft, barRight, barLow];
        var i;
        frame.style.aspectRatio = raw.ratioW + " / " + raw.ratioH;
        for (i = 0; i < bars.length; i++) bars[i].style.background = tint;
        barTop.style.height = b.top + "%";
        barBottom.style.height = b.bottom + "%";
        barLeft.style.top = b.top + "%";
        barLeft.style.bottom = b.bottom + "%";
        barLeft.style.width = b.left + "%";
        barRight.style.width = b.right + "%";
        if (b.column) {
            barRight.style.top = b.top + "%";
            barRight.style.bottom = "auto";
            barRight.style.height = Math.max(0, b.step - b.top) + "%";
            barLow.hidden = false;
            barLow.style.top = b.step + "%";
            barLow.style.bottom = b.bottom + "%";
            barLow.style.height = "auto";
            barLow.style.width = b.rightBelow + "%";
        } else {
            barRight.style.top = b.top + "%";
            barRight.style.height = "auto";
            barRight.style.bottom = b.bottom + "%";
            barLow.hidden = true;
        }
        el("znColumnRow").hidden = !el("znColumn").checked;
        markSave();
    }

    function renderPresets() {
        var box = el("znPresets");
        var i, p, btn;
        for (i = 0; i < ZONES.presets.length; i++) {
            p = ZONES.presets[i];
            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "preset";
            btn.textContent = p.label || p.name;
            btn.setAttribute("data-id", p.id);
            btn.setAttribute("data-tip", p.tip);
            box.appendChild(btn);
        }
    }

    function markPreset() {
        var buttons = pane.querySelectorAll("#znPresets .preset");
        var i;
        for (i = 0; i < buttons.length; i++) {
            buttons[i].className = buttons[i].getAttribute("data-id") === state.id ? "preset on" : "preset";
        }
    }

    function showPreset(p) {
        applyFields(baseline(p));
    }

    function select(id) {
        var p = ZONES.preset(id);
        if (!p) return;
        if (ready && state.id === id) return;
        state.id = p.id;
        showPreset(p);
        markPreset();
        draw();
        ready = true;
    }

    function setStatus(text, bad) {
        if (!statusEl) return;
        statusEl.textContent = text || "";
        statusEl.className = "status" + (bad ? " err" : (text ? " ok" : ""));
        statusEl.title = text || "";
    }

    function setBusy(on) {
        busy = on;
        el("znAdd").disabled = on;
        el("znRemove").disabled = on;
        el("znClear").disabled = on;
    }

    function call(fn, extra, done) {
        var payload = currentRaw();
        var text, k;
        if (extra) {
            for (k in extra) if (extra.hasOwnProperty(k)) payload[k] = extra[k];
        }
        text = JSON.stringify(payload);
        cs.evalScript(fn + "(" + JSON.stringify(text) + ")", function (res) {
            var data;
            try { data = JSON.parse(res); } catch (e) {
                data = { ok: false, message: String(res || "No answer from After Effects") };
            }
            done(data);
        });
    }

    function run(fn, extra) {
        if (busy) return;
        if (!inHost) {
            setStatus("Open this panel in After Effects", true);
            return;
        }
        setBusy(true);
        setStatus("");
        call(fn, extra, function (data) {
            setBusy(false);
            setStatus(data.message || (data.ok ? "" : "Failed"), !data.ok);
            peek();
            save();
        });
    }

    function peek() {
        if (!inHost || busy) return;
        call("zonesPeek", null, function (data) {
            if (!data || !data.ok) return;
            if (data.width && data.height) {
                sub.textContent = data.width + "×" + data.height;
                if (data.zones && data.zones.length) sub.textContent += " · " + data.zones.join(", ");
            } else {
                sub.textContent = "";
            }
        });
    }

    load();
    renderPresets();
    select(state.id);
    el("znGuide").checked = state.guide;
    el("znLock").checked = state.lock;
    draw();

    el("znPresets").addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest(".preset") : null;
        if (!btn) return;
        select(btn.getAttribute("data-id"));
        save();
    });

    ["znTop", "znBottom", "znLeft", "znRight", "znBelow", "znButtons"].forEach(function (id) {
        el(id).addEventListener("input", draw);
    });
    el("znColumn").addEventListener("change", draw);
    el("znGuide").addEventListener("change", save);
    el("znLock").addEventListener("change", save);
    el("znReset").addEventListener("click", function () {
        var p = ZONES.preset(state.id);
        if (!p) return;
        showPreset(p);
        draw();
    });
    el("znSave").addEventListener("click", function () {
        if (!state.id) return;
        defaults[state.id] = fieldsNow();
        save();
        markSave();
        setStatus("Saved");
    });
    el("znAdd").addEventListener("click", function () { run("zonesApply"); });
    el("znRemove").addEventListener("click", function () { run("zonesRemove", { all: false }); });
    el("znClear").addEventListener("click", function () { run("zonesRemove", { all: true }); });

    window.zonesOnShow = function () {
        peek();
        if (timer) clearInterval(timer);
        timer = setInterval(peek, 1000);
    };
    window.zonesOnHide = function () {
        if (timer) clearInterval(timer);
        timer = null;
    };
})();
