(function () {
    "use strict";

    var cs = new CSInterface();
    var R = window.SPRING_RANGES;
    var STORE_KEY = "spring.v1";
    var POLL_MS = 800;
    var CALL_TIMEOUT_MS = 30000;
    var PRESETS = [
        { name: "Butter", bounce: 0.15, freedom: 0.65 },
        { name: "Jelly", bounce: 0.8, freedom: 0.6 },
        { name: "Springy", bounce: 1, freedom: 0.63 },
        { name: "Sturdy", bounce: 0.9, freedom: 0.25 }
    ];
    var SPRUNG = { on: true, off: true };

    var settings = {
        bounce: 0.31,
        freedom: 0.56,
        variation: true,
        workArea: true,
        liveDrag: false,
        mix: 1,
        cascade: 0
    };

    var state = {
        connected: null,
        compId: null,
        comp: "",
        targets: [],
        open: {},
        busy: false,
        polling: false,
        jitter: [],
        sig: ""
    };

    var pointerDown = false;
    var lastForced = 0;
    var liveTimer = null;

    var pane = document.getElementById("tabSpring");
    var $ = function (id) {
        if (id === "status") return document.getElementById("sizeStatus");
        return document.getElementById("n" + id.charAt(0).toUpperCase() + id.slice(1));
    };
    var rowsEl = $("rows");
    var selInfo = $("selInfo");
    var statusEl = $("status");
    var springBtn = $("springBtn");
    var confirmBar = $("confirmBar");
    var menuPop = $("menuPop");

    /* ---------- utils ---------- */

    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function r2(v) { return Math.round(v * 100) / 100; }
    function pct(v) { return String(Math.round(v * 100)); }
    function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
        });
    }

    /* Range tracks fill up to the thumb via the --p custom property. */
    function paintRange(el) {
        var min = parseFloat(el.min) || 0, max = parseFloat(el.max) || 100;
        var p = max > min ? (parseFloat(el.value) - min) / (max - min) * 100 : 0;
        el.style.setProperty("--p", clamp(p, 0, 100) + "%");
    }

    function paintRanges() {
        var rs = pane.querySelectorAll('input[type="range"]');
        for (var i = 0; i < rs.length; i++) paintRange(rs[i]);
    }

    function load() {
        try {
            var raw = window.localStorage.getItem(STORE_KEY);
            if (!raw) return;
            var s = JSON.parse(raw);
            for (var k in s) if (s.hasOwnProperty(k) && settings.hasOwnProperty(k)) settings[k] = s[k];
        } catch (e) {}
    }

    function save() {
        try { window.localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) {}
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function setConnected(on) {
        state.connected = on;
    }

    /* ---------- host bridge ---------- */

    function esString(s) {
        return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
    }

    function hostPath() {
        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (e) { ext = ""; }
        ext = String(ext || "").replace(/\\/g, "/");
        return ext ? ext + "/host/index.jsx" : "";
    }

    function hostCall(script, done) {
        var finished = false;
        var timer = setTimeout(function () {
            if (finished) return;
            finished = true;
            done("timeout");
        }, CALL_TIMEOUT_MS);

        function finish(res) {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            done(String(res == null ? "" : res));
        }

        cs.evalScript(script, function (res) {
            res = String(res == null ? "" : res);
            if (res.indexOf("EvalScript error") === 0 || res === "missing") {
                var jsx = hostPath();
                if (!jsx) {
                    finish(res);
                    return;
                }
                cs.evalScript('$.evalFile("' + esString(jsx) + '")', function () {
                    cs.evalScript(script, finish);
                });
                return;
            }
            finish(res);
        });
    }

    function guarded(fnName, args) {
        return "typeof " + fnName + " === 'function' ? " + fnName + "(" + (args || "") + ") : 'missing'";
    }

    function run(fnName, args, label, done) {
        if (state.busy) {
            setStatus("Still working on the previous step…");
            return;
        }
        state.busy = true;
        springBtn.classList.add("busy");
        if (label) setStatus(label);
        hostCall(guarded(fnName, args), function (res) {
            state.busy = false;
            springBtn.classList.remove("busy");
            showResult(res);
            if (done) done(res);
            poll(true);
        });
    }

    function showResult(res) {
        res = String(res || "");
        if (res.indexOf("ok|") === 0) {
            setConnected(true);
            setStatus(res.slice(3), "ok");
        } else if (res.indexOf("err|") === 0) {
            setConnected(true);
            setStatus(res.slice(4), "err");
        } else if (res === "timeout") {
            setStatus("After Effects is busy — try again in a moment", "err");
        } else {
            setConnected(false);
            setStatus(res || "No answer from After Effects — press reload", "err");
        }
    }

    function reloadPanel() {
        var btn = $("panelReload");
        if (btn.disabled) return;
        btn.disabled = true;
        setStatus("Reloading…");
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try { window.location.reload(); } catch (e) {
                btn.disabled = false;
                setStatus("Could not reload the panel", "err");
            }
        }
        var jsx = hostPath();
        if (jsx) cs.evalScript('$.evalFile("' + esString(jsx) + '")', finish);
        else finish();
        setTimeout(finish, 1200);
    }

    /* ---------- selection ---------- */

    function poll(force) {
        if (!pane.classList.contains("is-on")) return;
        if (state.polling) return;
        if (!force && (state.busy || pointerDown || isEditing())) return;
        state.polling = true;
        hostCall(guarded("naScan", force ? "true" : "false"), function (res) {
            state.polling = false;
            if (res === "same") {
                setConnected(true);
                return;
            }
            if (res === "none") {
                setConnected(true);
                setTargets(null);
                return;
            }
            if (res.indexOf("sel|") === 0) {
                setConnected(true);
                var data = null;
                try { data = JSON.parse(res.slice(4)); } catch (e) { data = null; }
                if (data) setTargets(data);
                return;
            }
            if (res.indexOf("err|") === 0) {
                setConnected(true);
                return;
            }
            if (res !== "timeout") setConnected(false);
        });
    }

    function isEditing() {
        var a = document.activeElement;
        return !!(a && pane.contains(a) && a.tagName === "INPUT" && a.type === "text");
    }

    function autoWeights(n, closed) {
        if (!n || n < 1) return [1];
        if (n === 1) return [1];
        if (n === 2) return [0, 1];
        var out = [];
        for (var i = 0; i < n; i++) {
            var u = closed ? i / n : i / (n - 1);
            out.push(r2(Math.sqrt(Math.max(0, Math.sin(Math.PI * u)))));
        }
        return out;
    }

    function defaultParams(t) {
        return {
            bounce: settings.bounce,
            freedom: settings.freedom,
            mix: settings.mix,
            smooth: 0,
            fade: 0.3,
            inherit: true,
            forceQ: -1,
            method: 0,
            weights: t.type === "path" ? autoWeights(t.verts, t.closed) : [1]
        };
    }

    function normalizeParams(src, t) {
        var d = defaultParams(t);
        var p = {};
        for (var k in d) if (d.hasOwnProperty(k)) p[k] = d[k];
        if (!src) return p;
        ["bounce", "freedom", "mix", "smooth", "fade"].forEach(function (key) {
            var v = parseFloat(src[key]);
            if (!isNaN(v)) p[key] = r2(v);
        });
        if (src.inherit === false) p.inherit = false;
        var fq = parseInt(src.forceQ, 10);
        if (!isNaN(fq) && fq >= 0 && fq <= 6) p.forceQ = fq;
        var m = parseInt(src.method, 10);
        if (!isNaN(m) && m >= 0 && m <= 2) p.method = m;
        if (t.type === "path") {
            var w = src.weights;
            if (w && w.length && (!t.verts || w.length === t.verts)) p.weights = w.map(function (x) { return r2(clamp(parseFloat(x) || 0, 0, 1)); });
        }
        return p;
    }

    function setTargets(data) {
        var sig = data ? JSON.stringify([data.compId, data.targets]) : "none";
        if (sig === state.sig) return;
        state.sig = sig;
        if (!data) {
            state.compId = null;
            state.comp = "";
            state.targets = [];
            renderRows();
            syncPad();
            return;
        }
        var prev = {};
        state.targets.forEach(function (t) { prev[t.id] = t; });
        state.compId = data.compId;
        state.comp = data.comp;
        state.targets = (data.targets || []).map(function (t) {
            var old = prev[t.id];
            if (t.params) t.p = normalizeParams(t.params, t);
            else if (old && old.p && !old.params) t.p = old.p;
            else t.p = defaultParams(t);
            return t;
        });
        renderRows();
        syncPad();
    }

    function syncPad() {
        var first = state.targets[0];
        var b = first ? first.p.bounce : settings.bounce;
        var f = first ? first.p.freedom : settings.freedom;
        pad.setValue(b, f);
        syncGlobals();
        var ps = pane.querySelectorAll("#nPresets .kind");
        for (var i = 0; i < ps.length; i++) {
            var pr = PRESETS[i];
            ps[i].classList.toggle("target", Math.abs(pr.bounce - b) < 0.011 && Math.abs(pr.freedom - f) < 0.011);
        }
    }

    /* ---------- applying ---------- */

    function askConfirm(text, onYes, onNo) {
        $("confirmText").textContent = text;
        confirmBar.classList.remove("hidden");
        $("confirmYes").onclick = function () {
            confirmBar.classList.add("hidden");
            onYes();
        };
        $("confirmNo").onclick = function () {
            confirmBar.classList.add("hidden");
            if (onNo) onNo();
        };
    }

    function applyTargets(list, override) {
        list = list || state.targets;
        if (!list.length || !state.compId) {
            setStatus("Select a layer or properties first", "err");
            return;
        }
        var others = list.filter(function (t) { return t.state === "other"; });
        if (others.length && override === undefined) {
            var what = others.length === 1 ? "“" + others[0].name + "” already has an expression." : others.length + " properties already have expressions.";
            askConfirm(what + " Replace?", function () { applyTargets(list, true); }, function () { applyTargets(list, false); });
            return;
        }
        var ranks = cascadeRanks();
        var payload = {
            compId: state.compId,
            override: !!override,
            items: list.map(function (t) {
                var p = {};
                for (var k in t.p) if (t.p.hasOwnProperty(k)) p[k] = t.p[k];
                p.cascade = settings.cascade;
                p.rank = ranks[t.layer] || 0;
                return { id: t.id, p: p };
            })
        };
        run("naApply", JSON.stringify(payload), "Applying…");
    }

    /* Order for Cascade across the whole selection: layers that parent other
       selected layers lead, the rest follow in timeline order. */
    function cascadeRanks() {
        var parentOf = {};
        state.targets.forEach(function (t) { parentOf[t.layer] = t.parent || 0; });
        var leads = {};
        Object.keys(parentOf).forEach(function (k) {
            var par = parentOf[k];
            if (par && parentOf.hasOwnProperty(par)) leads[par] = true;
        });
        var order = Object.keys(parentOf).map(Number).sort(function (a, b) {
            return ((leads[a] ? 0 : 1) - (leads[b] ? 0 : 1)) || (a - b);
        });
        var ranks = {};
        order.forEach(function (layer, i) { ranks[layer] = i; });
        return ranks;
    }

    function springdIds() {
        return state.targets.filter(function (t) { return SPRUNG[t.state]; }).map(function (t) { return t.id; });
    }

    function idsPayload(ids, extra) {
        var p = { compId: state.compId, ids: ids };
        if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) p[k] = extra[k];
        return JSON.stringify(p);
    }

    function setEnabled(ids, on) {
        if (!ids.length) {
            setStatus("No springs in the selection", "err");
            return;
        }
        run("naSetEnabled", idsPayload(ids) + "," + (on ? "true" : "false"), on ? "Turning on…" : "Turning off…");
    }

    function removeSprings(ids) {
        if (!ids.length) {
            setStatus("No springs in the selection", "err");
            return;
        }
        run("naRemove", idsPayload(ids), "Removing…");
    }

    function bake(flip) {
        var ids = state.targets.filter(function (t) { return SPRUNG[t.state] && t.enabled; }).map(function (t) { return t.id; });
        if (!ids.length) {
            setStatus("No active springs to bake", "err");
            return;
        }
        var workArea = flip ? !settings.workArea : settings.workArea;
        run("naBake", idsPayload(ids, { workArea: workArea }), "Baking" + (workArea ? " inside the work area" : "") + "…", function (res) {
            if (String(res).indexOf("ok|") === 0) setStatus(res.slice(3) + " · Cmd+Z to undo", "ok");
        });
    }

    /* ---------- pad, presets, +/- ---------- */

    function spreadToTargets(b, f, jitter) {
        settings.bounce = b;
        settings.freedom = f;
        state.targets.forEach(function (t, i) {
            var j = (jitter && jitter[i]) || [0, 0];
            t.p.bounce = r2(clamp(b + j[0], 0, 1));
            t.p.freedom = r2(clamp(f + j[1], 0, 1));
        });
        refreshRowValues();
    }

    var GLOBALS = [
        { key: "bounce", label: "Bounce", max: 100, tip: "Spring strength" },
        { key: "freedom", label: "Freedom", max: 100, tip: "Swing length" },
        { key: "mix", label: "Mix", max: 200, tip: "Blend. 200% doubles" },
        { key: "cascade", label: "Cascade", max: 100, tip: "Delay each layer" }
    ];
    var globalInputs = {};

    function globalValue(key) {
        if (key === "cascade") return settings.cascade;
        var first = state.targets[0];
        return first ? first.p[key] : settings[key];
    }

    function setAll(key, v, jitter) {
        settings[key] = v;
        if (key === "cascade") return;
        state.targets.forEach(function (t, i) {
            var j = 0;
            if (jitter && jitter[i]) j = key === "bounce" ? jitter[i][0] : (key === "freedom" ? jitter[i][1] : 0);
            t.p[key] = r2(clamp(v + j, 0, key === "mix" ? 3 : 1));
        });
        refreshRowValues();
        if (key !== "mix") pad.setValue(globalValue("bounce"), globalValue("freedom"));
    }

    function syncGlobals() {
        GLOBALS.forEach(function (g) {
            var el = globalInputs[g.key];
            if (!el) return;
            var v = globalValue(g.key);
            if (document.activeElement !== el.range) el.range.value = String(Math.min(Math.round(v * 100), g.max));
            if (document.activeElement !== el.num) el.num.value = pct(v);
        });
        paintRanges();
    }

    function buildGlobals() {
        var box = $("globalSliders");
        GLOBALS.forEach(function (g) {
            var row = document.createElement("div");
            row.className = "gslider";
            row.title = g.tip;
            var name = document.createElement("span");
            name.className = "slider-name";
            name.textContent = g.label;
            var range = document.createElement("input");
            range.type = "range";
            range.min = "0";
            range.max = String(g.max);
            range.step = "1";
            var num = document.createElement("input");
            num.type = "text";
            num.className = "num";
            globalInputs[g.key] = { range: range, num: num };

            range.addEventListener("mousedown", function () { state.jitter = makeJitter(); });
            range.addEventListener("input", function () {
                var v = r2(parseFloat(this.value) / 100);
                num.value = this.value;
                setAll(g.key, v, state.jitter);
            });
            range.addEventListener("change", function () {
                save();
                syncPad();
                if (state.targets.length) applyTargets();
            });
            num.addEventListener("keydown", function (e) {
                if (e.key === "Enter") this.blur();
                if (e.key === "Escape") {
                    this.value = pct(globalValue(g.key));
                    this.blur();
                }
            });
            num.addEventListener("change", function () {
                var v = parseFloat(String(this.value).replace(",", "."));
                if (isNaN(v)) {
                    this.value = pct(globalValue(g.key));
                    return;
                }
                v = clamp(v, 0, g.key === "mix" ? 300 : 100);
                this.value = String(Math.round(v));
                setAll(g.key, r2(v / 100), null);
                save();
                syncPad();
                if (state.targets.length) applyTargets();
            });

            row.appendChild(name);
            row.appendChild(range);
            row.appendChild(num);
            box.appendChild(row);
        });
    }

    function makeJitter() {
        return state.targets.map(function (t, i) {
            if (i === 0 || !settings.variation) return [0, 0];
            return [r2(rand(-0.05, 0.05)), r2(rand(-0.05, 0.05))];
        });
    }

    var pad = new window.SpringPad($("pad"), {
        onStart: function () {
            state.jitter = makeJitter();
        },
        onInput: function (b, f) {
            spreadToTargets(b, f, state.jitter);
            syncGlobals();
            if (settings.liveDrag && state.targets.length) {
                if (liveTimer) return;
                liveTimer = setTimeout(function () {
                    liveTimer = null;
                    if (!state.busy) applyTargets(state.targets, false);
                }, 180);
            }
        },
        onCommit: function () {
            save();
            syncPad();
            if (state.targets.length) {
                if (liveTimer) {
                    clearTimeout(liveTimer);
                    liveTimer = null;
                }
                var tries = 0;
                var go = function () {
                    if (state.busy && tries++ < 40) {
                        setTimeout(go, 100);
                        return;
                    }
                    applyTargets();
                };
                go();
            }
        }
    });

    function buildPresets() {
        var box = $("presets");
        PRESETS.forEach(function (pr) {
            var b = document.createElement("button");
            b.type = "button";
            b.className = "kind";
            b.textContent = pr.name;
            b.title = "Bounce " + pct(pr.bounce) + " · Freedom " + pct(pr.freedom);
            b.addEventListener("click", function () {
                spreadToTargets(pr.bounce, pr.freedom, makeJitter());
                save();
                syncPad();
                if (state.targets.length) applyTargets();
            });
            box.appendChild(b);
        });
    }

    /* ---------- rows ---------- */

    var SLIDERS = [
        { key: "bounce", label: "Bounce", max: 100, tip: "Spring strength" },
        { key: "freedom", label: "Freedom", max: 100, tip: "Swing length" },
        { key: "mix", label: "Mix", max: 200, tip: "Blend. 200% doubles" },
        { key: "smooth", label: "Smooth", max: 100, tip: "Smooth first" },
        { key: "fade", label: "Warm-up", max: 100, tip: "No pop at the start" }
    ];

    function rowTitle(t) {
        return "<b>" + esc(t.layerName) + "</b> · " + esc(t.name);
    }

    function badgeFor(t) {
        if (t.state === "other") return '<span class="badge other" title="Another expression. Spring asks first">expr</span>';
        return "";
    }

    function stateClass(t) {
        if (t.state === "on") return t.enabled ? "on" : "off";
        if (t.state === "off") return "off";
        if (t.state === "other") return "other";
        return "";
    }

    function shortValues(t) {
        return pct(t.p.bounce) + " / " + pct(t.p.freedom);
    }

    rowsEl.addEventListener("click", function (e) {
        var head = e.target.closest ? e.target.closest(".item-head") : null;
        if (!head) return;
        var row = head.parentNode;
        var t = state.targets[parseInt(row.getAttribute("data-index"), 10)];
        if (!t) return;
        state.open[t.id] = !state.open[t.id];
        row.classList.toggle("open", !!state.open[t.id]);
        if (state.open[t.id]) {
            var wc = row.querySelector(".weights canvas");
            if (wc) drawWeights(wc, t);
        }
    });

    function renderRows() {
        var n = state.targets.length;
        if (!state.compId) selInfo.textContent = "Open a composition";
        else if (!n) selInfo.textContent = state.comp + " · select a layer or properties";
        else selInfo.textContent = state.comp + " · " + n + (n === 1 ? " property" : " properties");

        rowsEl.innerHTML = "";
        if (!n) {
            var empty = document.createElement("div");
            empty.className = "empty";
            empty.innerHTML = "Select layers or properties in the timeline.<br>A layer alone uses its springs, shape paths, puppet pins or position.";
            rowsEl.appendChild(empty);
            return;
        }
        state.targets.forEach(function (t, i) { rowsEl.appendChild(buildRow(t, i)); });
        paintRanges();
    }

    function buildRow(t, index) {
        var row = document.createElement("div");
        row.className = "item" + (state.open[t.id] ? " open" : "");
        row.setAttribute("data-index", index);

        var head = document.createElement("div");
        head.className = "item-head";
        head.innerHTML = '<span class="kdot ' + stateClass(t) + '"></span>' +
            '<span class="iname" title="' + esc(t.layer + ". " + t.layerName + " · " + (t.group ? t.group + " · " : "") + t.name) + '">' + rowTitle(t) + "</span>" +
            badgeFor(t) +
            '<span class="ivals" title="Bounce / Freedom">' + shortValues(t) + "</span>" +
            '<svg class="caret" viewBox="0 0 10 10"><path d="M3 2l4 3-4 3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
        row.appendChild(head);

        var body = document.createElement("div");
        body.className = "item-body";

        var sliders = document.createElement("div");
        sliders.className = "item-sliders";
        SLIDERS.forEach(function (s) { sliders.appendChild(buildSlider(t, index, s)); });
        body.appendChild(sliders);

        if (t.type === "rot" || t.type === "rotx" || t.type === "roty" || t.type === "scale") {
            var opts = document.createElement("div");
            opts.className = "opts";
            var inh = document.createElement("label");
            inh.title = "Add the parent's motion";
            inh.innerHTML = '<input type="checkbox"' + (t.p.inherit ? " checked" : "") + " /> Inherit parent";
            inh.querySelector("input").addEventListener("change", function () {
                t.p.inherit = this.checked;
                applyTargets([t]);
            });
            opts.appendChild(inh);
            body.appendChild(opts);
        }

        if (t.type === "path") body.appendChild(buildPathTools(t));

        var actions = document.createElement("div");
        actions.className = "item-actions";
        if (SPRUNG[t.state]) {
            var tog = document.createElement("button");
            tog.type = "button";
            tog.textContent = t.enabled ? "Turn off" : "Turn on";
            tog.addEventListener("click", function () { setEnabled([t.id], !t.enabled); });
            actions.appendChild(tog);
            var rm = document.createElement("button");
            rm.type = "button";
            rm.textContent = "Remove";
            rm.addEventListener("click", function () { removeSprings([t.id]); });
            actions.appendChild(rm);
        }
        var ap = document.createElement("button");
        ap.type = "button";
        ap.textContent = "Apply";
        ap.addEventListener("click", function () { applyTargets([t]); });
        actions.appendChild(ap);
        sliders.appendChild(actions);

        row.appendChild(body);
        return row;
    }

    function buildSlider(t, index, s) {
        var wrap = document.createElement("div");
        wrap.className = "slider";
        wrap.title = s.tip;
        var lab = document.createElement("span");
        lab.className = "slider-name";
        lab.textContent = s.label;
        var range = document.createElement("input");
        range.type = "range";
        range.min = "0";
        range.max = String(s.max);
        range.step = "1";
        range.value = pct(t.p[s.key]);
        range.setAttribute("data-key", s.key);
        var num = document.createElement("input");
        num.type = "text";
        num.className = "num";
        num.value = pct(t.p[s.key]);
        num.setAttribute("data-key", s.key);

        range.addEventListener("input", function () {
            t.p[s.key] = r2(parseFloat(this.value) / 100);
            num.value = this.value;
            updateMini(index);
            if (index === 0 && (s.key === "bounce" || s.key === "freedom")) {
                settings[s.key] = t.p[s.key];
                syncPad();
            }
        });
        range.addEventListener("change", function () {
            save();
            applyTargets([t]);
        });
        num.addEventListener("keydown", function (e) {
            if (e.key === "Enter") this.blur();
            if (e.key === "Escape") {
                this.value = pct(t.p[s.key]);
                this.blur();
            }
        });
        num.addEventListener("change", function () {
            var v = parseFloat(String(this.value).replace(",", "."));
            if (isNaN(v)) {
                this.value = pct(t.p[s.key]);
                return;
            }
            var top = s.key === "mix" ? 300 : 100;
            v = clamp(v, 0, top);
            t.p[s.key] = r2(v / 100);
            this.value = String(Math.round(v));
            range.value = String(Math.min(v, s.max));
            updateMini(index);
            if (index === 0) syncPad();
            applyTargets([t]);
        });

        var numWrap = document.createElement("span");
        numWrap.className = "num-wrap";
        var unit = document.createElement("span");
        unit.className = "unit";
        unit.textContent = "%";
        numWrap.appendChild(num);
        numWrap.appendChild(unit);
        wrap.appendChild(lab);
        wrap.appendChild(range);
        wrap.appendChild(numWrap);
        return wrap;
    }

    function updateMini(index) {
        var row = rowsEl.querySelector('.item[data-index="' + index + '"]');
        var t = state.targets[index];
        if (!row || !t) return;
        var vals = row.querySelector(".ivals");
        if (vals) vals.textContent = shortValues(t);
    }

    function refreshRowValues() {
        state.targets.forEach(function (t, i) {
            var row = rowsEl.querySelector('.item[data-index="' + i + '"]');
            if (!row) return;
            var inputs = row.querySelectorAll("input[data-key]");
            for (var k = 0; k < inputs.length; k++) inputs[k].value = pct(t.p[inputs[k].getAttribute("data-key")]);
            updateMini(i);
        });
        paintRanges();
    }

    /* ---------- path weight map ---------- */

    function buildPathTools(t) {
        var box = document.createElement("div");
        box.className = "weights";

        var opts = document.createElement("div");
        opts.className = "opts";
        opts.innerHTML = 'Method <span class="seg">' +
            '<button type="button" data-m="0" title="Move points">Points</button>' +
            '<button type="button" data-m="1" title="Bend tangents">Tangents</button>' +
            '<button type="button" data-m="2" title="Points and tangents">Both</button></span>' +
            '<span style="margin-left:auto">' + (t.verts || 0) + " vertices</span>";
        var segBtns = opts.querySelectorAll(".seg button");
        function syncSeg() {
            for (var i = 0; i < segBtns.length; i++) segBtns[i].classList.toggle("on", parseInt(segBtns[i].getAttribute("data-m"), 10) === t.p.method);
        }
        for (var i = 0; i < segBtns.length; i++) {
            segBtns[i].addEventListener("click", function () {
                t.p.method = parseInt(this.getAttribute("data-m"), 10);
                syncSeg();
                applyTargets([t]);
            });
        }
        syncSeg();
        box.appendChild(opts);

        var canvas = document.createElement("canvas");
        canvas.title = "Drag bars. 0 holds, 100 swings";
        box.appendChild(canvas);
        bindWeights(canvas, t);

        var tools = document.createElement("div");
        tools.className = "wtools";
        var defs = [
            ["Auto", "Guess weights from the path", function (n) { return autoWeights(n, t.closed); }],
            ["Rise", "Heavier toward the end", function (n) { return seq(n, function (u) { return u; }); }],
            ["Fall", "Heavier at the start", function (n) { return seq(n, function (u) { return 1 - u; }); }],
            ["Center", "Heaviest in the middle", function (n) { return seq(n, function (u) { return Math.sin(Math.PI * u); }); }],
            ["Invert", "Swap light and heavy", function () { return t.p.weights.map(function (w) { return r2(1 - w); }); }],
            ["Flip", "Reverse the order", function () { return t.p.weights.slice().reverse(); }]
        ];
        defs.forEach(function (d) {
            var b = document.createElement("button");
            b.type = "button";
            b.textContent = d[0];
            b.title = d[1];
            b.addEventListener("click", function () {
                t.p.weights = d[2](vertsOf(t));
                drawWeights(canvas, t);
                applyTargets([t]);
            });
            tools.appendChild(b);
        });
        box.appendChild(tools);
        if (state.open[t.id]) setTimeout(function () { drawWeights(canvas, t); }, 0);
        return box;
    }

    function vertsOf(t) {
        return Math.max(1, t.verts || t.p.weights.length || 1);
    }

    function seq(n, fn) {
        var out = [];
        for (var i = 0; i < n; i++) out.push(r2(clamp(fn(n > 1 ? i / (n - 1) : 0), 0, 1)));
        return out;
    }

    function fullWeights(t) {
        var n = vertsOf(t);
        var w = t.p.weights && t.p.weights.length ? t.p.weights : [1];
        var out = [];
        for (var i = 0; i < n; i++) out.push(w[i % w.length]);
        return out;
    }

    function drawWeights(canvas, t) {
        var dpr = window.devicePixelRatio || 1;
        var r = canvas.getBoundingClientRect();
        if (!r.width) return;
        canvas.width = Math.round(r.width * dpr);
        canvas.height = Math.round(r.height * dpr);
        var ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var w = r.width, h = r.height;
        ctx.clearRect(0, 0, w, h);
        var ws = fullWeights(t);
        var n = ws.length;
        var gap = n > 40 ? 1 : 3;
        var bw = Math.max(1, (w - 8 - gap * (n - 1)) / n);
        for (var i = 0; i < n; i++) {
            var x = 4 + i * (bw + gap);
            var bh = Math.max(1.5, ws[i] * (h - 10));
            ctx.fillStyle = ws[i] > 0 ? "rgba(61,158,255," + (0.35 + ws[i] * 0.6) + ")" : "#343434";
            ctx.fillRect(x, h - 5 - bh, bw, bh);
        }
    }

    function bindWeights(canvas, t) {
        var active = false;
        function setAt(e) {
            var r = canvas.getBoundingClientRect();
            var ws = fullWeights(t);
            var n = ws.length;
            var i = clamp(Math.floor((e.clientX - r.left) / r.width * n), 0, n - 1);
            ws[i] = r2(clamp(1 - (e.clientY - r.top - 5) / (r.height - 10), 0, 1));
            t.p.weights = ws;
            drawWeights(canvas, t);
        }
        function move(e) { if (active) setAt(e); }
        function end() {
            if (!active) return;
            active = false;
            window.removeEventListener("mousemove", move, true);
            window.removeEventListener("mouseup", end, true);
            applyTargets([t]);
        }
        /* AE's CEP host delivers mouse events only, no pointer events. */
        canvas.addEventListener("mousedown", function (e) {
            if (e.button !== 0) return;
            e.preventDefault();
            active = true;
            window.addEventListener("mousemove", move, true);
            window.addEventListener("mouseup", end, true);
            setAt(e);
        });
    }

    /* ---------- wiring ---------- */

    function bindMenu() {
        var map = { optVariation: "variation", optWorkArea: "workArea", optAutoApply: "liveDrag" };
        Object.keys(map).forEach(function (id) {
            var el = $(id);
            el.checked = !!settings[map[id]];
            el.addEventListener("change", function () {
                settings[map[id]] = this.checked;
                save();
            });
        });
        $("menuBtn").addEventListener("click", function (e) {
            e.stopPropagation();
            var r = this.getBoundingClientRect();
            menuPop.style.top = Math.round(r.bottom + 4) + "px";
            menuPop.style.right = Math.round(window.innerWidth - r.right) + "px";
            menuPop.classList.toggle("hidden");
        });
        document.addEventListener("click", function (e) {
            if (!menuPop.contains(e.target)) menuPop.classList.add("hidden");
        });
    }

    load();
    buildPresets();
    buildGlobals();
    bindMenu();

    springBtn.addEventListener("click", function () { applyTargets(); });
    $("onBtn").addEventListener("click", function () { setEnabled(springdIds(), true); });
    $("offBtn").addEventListener("click", function () { setEnabled(springdIds(), false); });
    $("removeBtn").addEventListener("click", function () { removeSprings(springdIds()); });
    $("bakeBtn").addEventListener("click", function (e) { bake(e.shiftKey); });

    document.addEventListener("mousedown", function () { pointerDown = true; }, true);
    window.addEventListener("mouseup", function () { pointerDown = false; }, true);
    pane.addEventListener("input", function (e) {
        if (e.target && e.target.type === "range") paintRange(e.target);
    }, true);
    window.addEventListener("blur", function () { pointerDown = false; });

    renderRows();
    syncPad();

    var pollTimer = null;
    window.springOnShow = function () {
        if (pad && pad.resize) pad.resize();
        poll(true);
        if (!pollTimer) pollTimer = setInterval(function () { poll(false); }, POLL_MS);
    };
    window.springOnHide = function () {
        if (!pollTimer) return;
        clearInterval(pollTimer);
        pollTimer = null;
    };
})();
