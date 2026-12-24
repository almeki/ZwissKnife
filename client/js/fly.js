(function () {
    var STORE = "zwissknife.fly.v1";
    var cs = new CSInterface();
    var preview = new FlyPreview(document.getElementById("flyStage"));

    var addBtn = document.getElementById("flyAdd");
    var clearBtn = document.getElementById("flyClear");
    var flyBtn = document.getElementById("flyGo");
    var flyLabel = document.getElementById("flyLabel");
    var removeBtn = document.getElementById("flyRemove");
    var statusEl = document.getElementById("sizeStatus");
    var statusDot = document.getElementById("statusDot");
    var binEmpty = document.getElementById("flyBinEmpty");
    var binList = document.getElementById("flyBinList");
    var binCap = document.getElementById("flyBinCap");

    var DEFAULTS = {
        count: 8,
        flight: 30,
        delay: 2,
        curve: 200,
        vary: 150,
        scaleIn: 5,
        scaleOut: 5,
        size: 100
    };

    var FIELDS = {
        count: { input: "flyCountVal", range: "flyCountRange", min: 1, rangeMax: 100, max: 5000, step: 1, decimals: 0, fallback: 8 },
        size: { input: "flySizeVal", range: "flySizeRange", min: 1, rangeMin: 10, rangeMax: 200, max: 400, step: 1, decimals: 0, fallback: 100 }
    };

    var state = {
        count: DEFAULTS.count,
        flight: DEFAULTS.flight,
        delay: DEFAULTS.delay,
        curve: DEFAULTS.curve,
        vary: DEFAULTS.vary,
        scaleIn: DEFAULTS.scaleIn,
        scaleOut: DEFAULTS.scaleOut,
        size: DEFAULTS.size,
        bin: [],
        boundCtrl: 0,
        boundName: "",
        watchSig: "",
        holdSig: "",
        busy: false
    };

    function clamp(n, min, max, fallback) {
        n = Number(n);
        if (isNaN(n) || !isFinite(n)) return fallback;
        if (n < min) return min;
        if (n > max) return max;
        return n;
    }

    function round(n, decimals) {
        var k = Math.pow(10, decimals);
        return Math.round(n * k) / k;
    }

    function parseTyped(text) {
        text = String(text || "").replace(/\s+/g, "").replace(",", ".");
        if (!text || !/^-?(\d+\.?\d*|\.\d+)$/.test(text)) return NaN;
        return parseFloat(text);
    }

    function load() {
        try {
            var raw = localStorage.getItem(STORE);
            if (!raw) return;
            var saved = JSON.parse(raw);
            var key;
            for (key in FIELDS) {
                if (FIELDS.hasOwnProperty(key)) {
                    var f = FIELDS[key];
                    state[key] = clamp(saved[key], f.min, f.max, f.fallback);
                }
            }
            if (saved.bin && saved.bin.length) {
                state.bin = [];
                for (var i = 0; i < saved.bin.length; i++) {
                    var item = saved.bin[i];
                    if (!item || !item.id || item.kind !== "item") continue;
                    state.bin.push({
                        kind: "item",
                        compId: item.compId || 0,
                        id: item.id,
                        name: String(item.name || "Layer"),
                        thumb: String(item.thumb || ""),
                        count: parseInt(item.count, 10) > 0 ? parseInt(item.count, 10) : 0,
                        size: parseInt(item.size, 10) > 0 ? parseInt(item.size, 10) : 100
                    });
                }
            }
            if (state.bin.length) {
                var missingCount = false;
                for (var b = 0; b < state.bin.length; b++) {
                    if (!(state.bin[b].count > 0)) missingCount = true;
                }
                if (missingCount) distribute(state.count);
                else state.count = layerSum();
            }
        } catch (e) {}
    }

    function save() {
        try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function setConnected(on) {
        statusDot.className = "dot" + (on ? " ok" : "");
        statusDot.title = on ? "Connected to After Effects" : "Not connected";
    }

    function syncField(key, skipInput) {
        var f = FIELDS[key];
        var input = document.getElementById(f.input);
        if (!skipInput) {
            if (key === "size" && state.sizeMixed) input.value = "–";
            else input.value = String(round(state[key], f.decimals));
        }
        input.classList.remove("bad");
        if (f.range) {
            var range = document.getElementById(f.range);
            var rangeMax = f.rangeMax || f.max;
            var rangeMin = f.rangeMin != null ? f.rangeMin : f.min;
            var shown = state[key];
            if (shown < rangeMin) shown = rangeMin;
            if (shown > rangeMax) shown = rangeMax;
            range.value = String(shown);
            var span = rangeMax - rangeMin;
            var p = span ? ((shown - rangeMin) / span) * 100 : 0;
            range.style.setProperty("--p", p + "%");
        }
    }

    function esc(s) {
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function fileUrl(path) {
        if (!path) return "";
        var p = String(path).replace(/\\/g, "/");
        if (p.indexOf("file:") === 0) return p;
        var parts = p.split("/");
        for (var i = 0; i < parts.length; i++) {
            if (parts[i]) parts[i] = encodeURIComponent(parts[i]);
        }
        var joined = parts.join("/");
        if (joined.charAt(0) !== "/") joined = "/" + joined;
        return "file://" + joined;
    }

    function initials(name) {
        var parts = String(name || "").replace(/[_\-.]+/g, " ").split(/\s+/);
        var a = "";
        for (var i = 0; i < parts.length && a.length < 2; i++) {
            if (parts[i]) a += parts[i].charAt(0);
        }
        return (a || "?").toUpperCase();
    }

    function hasProjectItems() {
        for (var i = 0; i < state.bin.length; i++) {
            if (state.bin[i].kind === "item") return true;
        }
        return false;
    }

    function layerSum() {
        var sum = 0;
        for (var i = 0; i < state.bin.length; i++) sum += state.bin[i].count || 0;
        return sum;
    }

    function distribute(total) {
        var n = state.bin.length;
        if (!n) return;
        total = Math.round(Number(total));
        if (isNaN(total) || total < n) total = n;
        var cap = n * 500;
        if (total > cap) total = cap;
        var base = Math.floor(total / n);
        var extra = total - base * n;
        for (var i = 0; i < n; i++) {
            var c = base + (i < extra ? 1 : 0);
            if (c < 1) c = 1;
            if (c > 500) c = 500;
            state.bin[i].count = c;
        }
        state.count = layerSum();
    }

    function renderBin() {
        var cap = state.boundName || "";
        if (hasProjectItems()) cap = cap ? (cap + " + new") : "Not on the timeline yet";
        binCap.textContent = cap;
        binCap.style.display = cap ? "" : "none";
        if (!state.bin.length) {
            binEmpty.style.display = "";
            binList.innerHTML = "";
            flyLabel.textContent = "Fly";
            return;
        }
        binEmpty.style.display = "none";
        var multi = state.bin.length > 1;
        var html = "";
        for (var i = 0; i < state.bin.length; i++) {
            var item = state.bin[i];
            var url = fileUrl(item.thumb);
            var face = url ? '<img src="' + esc(url) + '" alt="" />' : "";
            var phStyle = url ? ' style="display:none"' : "";
            html += '<div class="bin-item' + (multi ? " has-count" : "") + '" title="' + esc(item.name) + '">' +
                '<div class="bin-face">' +
                face +
                '<span class="bin-ph"' + phStyle + ">" + esc(initials(item.name)) + "</span>" +
                '<button type="button" class="bin-x" data-i="' + i + '" title="Remove from the list" aria-label="Remove">×</button>' +
                "</div>";
            if (multi) {
                html += '<input class="bin-count" data-i="' + i + '" value="' + (item.count || 1) + '" title="Copies of this layer" />';
                html += '<input class="bin-size" data-i="' + i + '" value="' + (item.size || 100) + '" title="Size of this one, percent" />';
            }
            html += "</div>";
        }
        binList.innerHTML = html;
        var imgs = binList.getElementsByTagName("img");
        for (var n = 0; n < imgs.length; n++) {
            imgs[n].addEventListener("error", function () {
                this.style.display = "none";
                var ph = this.nextElementSibling;
                if (ph) ph.style.display = "flex";
            });
        }
        var counts = binList.getElementsByClassName("bin-count");
        for (var c = 0; c < counts.length; c++) {
            counts[c].addEventListener("mousedown", function (e) { e.stopPropagation(); });
            counts[c].addEventListener("click", function (e) { e.stopPropagation(); });
            counts[c].addEventListener("focus", function () { this.select(); });
            counts[c].addEventListener("change", onLayerCount);
            counts[c].addEventListener("keydown", function (e) {
                if (e.key === "Enter") {
                    onLayerCount({ target: this });
                    this.blur();
                    e.preventDefault();
                }
            });
        }
        var sizes = binList.getElementsByClassName("bin-size");
        for (var z = 0; z < sizes.length; z++) {
            sizes[z].addEventListener("mousedown", function (e) { e.stopPropagation(); });
            sizes[z].addEventListener("click", function (e) { e.stopPropagation(); });
            sizes[z].addEventListener("focus", function () { this.select(); });
            sizes[z].addEventListener("change", onLayerSize);
            sizes[z].addEventListener("keydown", function (e) {
                if (e.key === "Enter") {
                    onLayerSize({ target: this });
                    this.blur();
                    e.preventDefault();
                }
            });
        }
        flyLabel.textContent = state.bin.length === 1 ? "Fly" : ("Fly " + state.bin.length);
    }

    function onLayerCount(e) {
        var el = e.target;
        if (!el) return;
        var idx = parseInt(el.getAttribute("data-i"), 10);
        if (isNaN(idx) || !state.bin[idx]) return;
        var n = parseTyped(el.value);
        if (isNaN(n)) n = state.bin[idx].count || 1;
        state.bin[idx].count = clamp(Math.round(n), 1, 500, 1);
        var sum = layerSum();
        state.count = clamp(sum, 1, 5000, sum);
        sync();
    }

    function applySizeToAll() {
        state.sizeMixed = false;
        var n = Math.round(state.size) || 100;
        for (var i = 0; i < state.bin.length; i++) state.bin[i].size = n;
    }

    function refreshSizeMaster() {
        if (!state.bin.length) {
            state.sizeMixed = false;
            return;
        }
        var s = state.bin[0].size || 100;
        for (var i = 1; i < state.bin.length; i++) {
            if ((state.bin[i].size || 100) !== s) {
                state.sizeMixed = true;
                return;
            }
        }
        state.sizeMixed = false;
        state.size = s;
    }

    function onLayerSize(e) {
        var el = e.target;
        if (!el) return;
        var idx = parseInt(el.getAttribute("data-i"), 10);
        if (isNaN(idx) || !state.bin[idx]) return;
        var n = parseTyped(el.value);
        if (isNaN(n)) n = state.bin[idx].size || 100;
        state.bin[idx].size = clamp(Math.round(n), 1, 400, 100);
        refreshSizeMaster();
        sync();
        pushSize();
    }

    function pushSize() {
        var parts = [];
        for (var i = 0; i < state.bin.length; i++) {
            if (state.bin[i].kind === "item") continue;
            parts.push({
                kind: "layer",
                id: state.bin[i].id,
                size: state.bin[i].size || state.size || 100
            });
        }
        if (!parts.length) return;
        call("flyResize('" + esString(JSON.stringify({ parts: parts })) + "')", function (res) {
            if (String(res == null ? "" : res).indexOf("err|") === 0) showResult(res);
        });
    }

    function sync(skipKey) {
        var key;
        for (key in FIELDS) {
            if (FIELDS.hasOwnProperty(key)) syncField(key, key === skipKey);
        }
        renderBin();
        preview.set(state);
        save();
    }

    function bindField(key) {
        var f = FIELDS[key];
        var input = document.getElementById(f.input);

        input.addEventListener("focus", function () { input.select(); });

        input.addEventListener("input", function () {
            var n = parseTyped(input.value);
            if (isNaN(n)) {
                input.classList.add("bad");
                return;
            }
            state[key] = clamp(n, f.min, f.max, f.fallback);
            if (key === "count") distribute(state.count);
            if (key === "size") applySizeToAll();
            sync(key);
        });

        function commit() {
            var n = parseTyped(input.value);
            if (!isNaN(n)) {
                state[key] = clamp(n, f.min, f.max, f.fallback);
                if (key === "count") distribute(state.count);
                if (key === "size") applySizeToAll();
            }
            sync();
            if (key === "size" && !isNaN(n)) pushSize();
        }

        input.addEventListener("change", commit);
        input.addEventListener("blur", commit);

        if (f.range) {
            var range = document.getElementById(f.range);
            range.addEventListener("input", function (e) {
                state[key] = clamp(Number(e.target.value), f.min, f.max, f.fallback);
                if (key === "count") distribute(state.count);
                if (key === "size") applySizeToAll();
                sync();
            });
            range.addEventListener("change", function () {
                if (key === "size") pushSize();
            });
        }

        input.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                commit();
                input.blur();
                e.preventDefault();
            } else if (e.key === "Escape") {
                sync();
                input.blur();
                e.preventDefault();
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                var dir = e.key === "ArrowUp" ? 1 : -1;
                var step = f.step * (e.shiftKey ? 10 : 1);
                state[key] = clamp(round(state[key] + dir * step, f.decimals), f.min, f.max, f.fallback);
                if (key === "count") distribute(state.count);
                if (key === "size") applySizeToAll();
                sync();
                if (key === "size") pushSize();
                input.select();
                e.preventDefault();
            }
        });
    }

    function esString(s) {
        return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    }

    function showResult(res) {
        res = String(res == null ? "" : res);
        var linked = res.indexOf("ok|") === 0 || res.indexOf("err|") === 0 || res.indexOf("{") === 0;
        if (linked) setConnected(true);
        if (res.charAt(0) === "{") {
            try {
                var data = JSON.parse(res);
                if (data.ok) {
                    if (data.layers && (data.ctrlId || data.message)) adopt(data, false);
                    setStatus(data.message || "Done", "ok");
                } else {
                    setStatus(data.error || "Error", "err");
                }
            } catch (e) {
                setStatus(res, "err");
            }
            return;
        }
        if (res.indexOf("ok|") === 0) setStatus(res.slice(3), "ok");
        else if (res.indexOf("err|") === 0) setStatus(res.slice(4), "err");
        else if (res === "" || res.indexOf("EvalScript error") === 0) setStatus("After Effects did not answer. Restart the panel.", "err");
        else setStatus(res || "No response from After Effects", "err");
    }

    function entryFrom(raw, compId) {
        return {
            kind: raw.kind === "item" ? "item" : "layer",
            compId: compId || 0,
            id: raw.id,
            name: String(raw.name || "Layer"),
            thumb: String(raw.thumb || ""),
            count: parseInt(raw.count, 10) > 0 ? parseInt(raw.count, 10) : 0,
            size: parseInt(raw.size, 10) > 0 ? parseInt(raw.size, 10) : 0
        };
    }

    function adopt(data, keepStaged) {
        var staged = [];
        if (keepStaged) {
            for (var s = 0; s < state.bin.length; s++) {
                if (state.bin[s].kind === "item") staged.push(state.bin[s]);
            }
        }
        var layers = data.layers || [];
        state.bin = [];
        for (var i = 0; i < layers.length; i++) state.bin.push(entryFrom(layers[i], data.compId));
        for (var k = 0; k < staged.length; k++) {
            var already = false;
            for (var j = 0; j < state.bin.length; j++) {
                if (state.bin[j].kind === "item" && state.bin[j].id === staged[k].id) already = true;
            }
            if (!already) state.bin.push(staged[k]);
        }
        state.boundCtrl = data.ctrlId || 0;
        state.boundName = data.ctrlName || "";
        state.holdSig = "";
        if (!keepStaged) state.watchSig = "";
        var sum = 0;
        var missing = false;
        for (var c = 0; c < state.bin.length; c++) {
            if (state.bin[c].count > 0) sum += state.bin[c].count;
            else missing = true;
        }
        if (state.bin.length && missing) distribute(state.count);
        else if (sum > 0) state.count = clamp(sum, 1, 5000, sum);
        applyLook(data.look);
        refreshSizeMaster();
        sync();
    }

    function payload() {
        var ids = [];
        var items = [];
        var parts = [];
        for (var i = 0; i < state.bin.length; i++) {
            var partCount = state.bin[i].count || 1;
            parts.push({
                kind: state.bin[i].kind === "item" ? "item" : "layer",
                id: state.bin[i].id,
                count: partCount,
                size: state.bin[i].size || state.size || 100
            });
            if (state.bin[i].kind === "item") items.push(state.bin[i].id);
            else ids.push(state.bin[i].id);
        }
        var fromBin = !!(state.boundCtrl || state.bin.length);
        return {
            ids: ids,
            items: items,
            fromBin: fromBin ? 1 : 0,
            ctrlId: fromBin ? (state.boundCtrl || 0) : 0,
            parts: parts,
            count: state.count,
            size: state.size,
            flight: state.flight,
            delay: state.delay,
            stagger: 1,
            curve: state.curve,
            vary: state.vary,
            scaleIn: state.scaleIn,
            scaleOut: state.scaleOut
        };
    }

    function call(script, done) {
        cs.evalScript(script, function (res) { done(res); });
    }

    function addSelected() {
        if (addBtn.disabled || state.busy) return;
        state.busy = true;
        addBtn.disabled = true;
        setStatus("Adding…");
        call("flyPick()", function (res) {
            state.busy = false;
            addBtn.disabled = false;
            res = String(res == null ? "" : res);
            if (res.indexOf("err|") === 0 || res.indexOf("ok|") === 0) {
                showResult(res);
                return;
            }
            var data = null;
            try { data = JSON.parse(res); } catch (e) { data = null; }
            if (!data || !data.ok) {
                showResult(res);
                return;
            }
            setConnected(true);
            var added = 0;
            var layers = data.layers || [];
            for (var i = 0; i < layers.length; i++) {
                var ly = entryFrom(layers[i], data.compId);
                var found = false;
                for (var j = 0; j < state.bin.length; j++) {
                    if (state.bin[j].id === ly.id && state.bin[j].kind === ly.kind) {
                        state.bin[j].name = ly.name;
                        state.bin[j].thumb = ly.thumb || state.bin[j].thumb;
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    if (!(ly.size > 0)) ly.size = Math.round(state.size) || 100;
                    state.bin.push(ly);
                    added++;
                }
            }
            if (added) distribute(state.count);
            sync();
            var where = data.from === "project" ? " from the project" : "";
            setStatus(added ? ("Added " + added + where) : "Already in the list", "ok");
        });
    }

    function fly() {
        if (flyBtn.disabled || state.busy) return;
        var active = document.activeElement;
        if (active && active.tagName === "INPUT") active.blur();
        state.busy = true;
        flyBtn.disabled = true;
        setStatus("Flying…");
        call("flyBuild('" + esString(JSON.stringify(payload())) + "')", function (res) {
            state.busy = false;
            flyBtn.disabled = false;
            showResult(res);
        });
    }

    function removeFly() {
        if (removeBtn.disabled || state.busy) return;
        state.busy = true;
        removeBtn.disabled = true;
        setStatus("Removing…");
        call("flyRemove('" + esString(JSON.stringify(payload())) + "')", function (res) {
            state.busy = false;
            removeBtn.disabled = false;
            showResult(res);
            if (String(res == null ? "" : res).indexOf("ok|") === 0) {
                state.bin = [];
                state.boundCtrl = 0;
                state.boundName = "";
                state.holdSig = state.watchSig;
                sync();
            }
        });
    }

    function applyLook(look) {
        if (!look) return;
        function num(v, fallback) {
            v = Number(v);
            if (isNaN(v) || !isFinite(v)) return fallback;
            return v;
        }
        state.flight = Math.max(1, num(look.flight, DEFAULTS.flight));
        state.delay = Math.max(0, num(look.gap, DEFAULTS.delay));
        state.scaleIn = Math.max(0, num(look.scaleIn, DEFAULTS.scaleIn));
        state.scaleOut = Math.max(0, num(look.scaleOut, DEFAULTS.scaleOut));
        state.curve = num(look.curve, DEFAULTS.curve);
        state.vary = Math.max(0, num(look.vary, DEFAULTS.vary));
        state.seed = Math.max(0, num(look.seed, 1));
        state.shift = num(look.shift, 50);
        state.shiftVar = Math.max(0, num(look.shiftVar, 25));
        state.spreadX = Math.max(0, num(look.spreadX, 150));
        state.spreadY = Math.max(0, num(look.spreadY, 150));
    }

    function resetLook() {
        state.flight = DEFAULTS.flight;
        state.delay = DEFAULTS.delay;
        state.curve = DEFAULTS.curve;
        state.vary = DEFAULTS.vary;
        state.scaleIn = DEFAULTS.scaleIn;
        state.scaleOut = DEFAULTS.scaleOut;
        state.seed = 1;
        state.shift = 50;
        state.shiftVar = 25;
        state.spreadX = 150;
        state.spreadY = 150;
    }

    function hideFlown() {
        var staged = [];
        var hadFlown = !!state.boundCtrl;
        for (var i = 0; i < state.bin.length; i++) {
            if (state.bin[i].kind === "item") staged.push(state.bin[i]);
            else hadFlown = true;
        }
        if (!hadFlown) return;
        state.bin = staged;
        state.boundCtrl = 0;
        state.boundName = "";
        resetLook();
        if (staged.length && layerSum() > 0) state.count = layerSum();
        sync();
    }

    function poll() {
        if (state.busy) return;
        call('flyWatch("' + esString(state.watchSig) + '")', function (res) {
            res = String(res == null ? "" : res);
            if (res === "ok|same") {
                setConnected(true);
                return;
            }
            if (res.charAt(0) !== "{") {
                setConnected(res.indexOf("ok|") === 0);
                return;
            }
            var data = null;
            try { data = JSON.parse(res); } catch (e) { data = null; }
            if (!data || !data.ok) {
                setConnected(false);
                return;
            }
            setConnected(true);
            if (data.lookOnly) {
                if (data.sig) state.watchSig = data.sig;
                applyLook(data.look);
                preview.set(state);
                return;
            }
            if (!data.ctrlId) {
                if (data.sig) state.watchSig = data.sig;
                state.holdSig = "";
                if (!data.sig || data.sig === "none" || data.sig.indexOf("none:") === 0) hideFlown();
                return;
            }
            state.watchSig = data.sig || state.watchSig;
            if (state.holdSig && data.sig === state.holdSig) return;
            if (state.boundCtrl !== data.ctrlId) adopt(data, true);
        });
    }

    var key;
    for (key in FIELDS) {
        if (FIELDS.hasOwnProperty(key)) bindField(key);
    }

    addBtn.addEventListener("click", addSelected);
    clearBtn.addEventListener("click", function () {
        state.bin = [];
        state.boundCtrl = 0;
        state.boundName = "";
        state.holdSig = state.watchSig;
        sync();
        setStatus("List cleared");
    });

    binList.addEventListener("click", function (e) {
        var btn = e.target;
        if (!btn || !btn.getAttribute) return;
        if (String(btn.className || "").indexOf("bin-count") !== -1) return;
        if (String(btn.className || "").indexOf("bin-size") !== -1) return;
        var idx = btn.getAttribute("data-i");
        if (idx == null) return;
        state.bin.splice(Number(idx), 1);
        if (state.bin.length) distribute(state.count);
        sync();
    });

    flyBtn.addEventListener("click", fly);
    removeBtn.addEventListener("click", removeFly);

    load();
    sync();

    var flyTimer = null;
    window.flyOnShow = function () {
        preview.set(state);
        preview.start();
        poll();
        if (flyTimer) clearInterval(flyTimer);
        flyTimer = setInterval(poll, 1200);
    };
    window.flyOnHide = function () {
        preview.stop();
        if (flyTimer) clearInterval(flyTimer);
        flyTimer = null;
    };
})();
