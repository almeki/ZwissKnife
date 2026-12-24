(function () {
    var STORE = "zwissknife.wiggle.v1";
    var cs = new CSInterface();
    var pane = document.getElementById("tabWiggle");
    var preview = new WigglePreview(document.getElementById("wiggleStage"));

    var loopRow = document.getElementById("wiggleLoopRow");
    var loopBtn = document.getElementById("wiggleLoopBtn");
    var stepRow = document.getElementById("wiggleStepRow");
    var stepBtn = document.getElementById("wiggleStepBtn");
    var xBtn = document.getElementById("wiggleX");
    var yBtn = document.getElementById("wiggleY");
    var zBtn = document.getElementById("wiggleZ");
    var allBtn = document.getElementById("wiggleAll");
    var applyBtn = document.getElementById("wiggleApply");
    var removeBtn = document.getElementById("wiggleRemove");
    var statusEl = document.getElementById("sizeStatus");
    var kindBtns = pane.querySelectorAll(".kind");

    var KINDS = ["pos", "scale", "rot", "opac", "anchor"];

    var DEFAULTS = { freq: 1, amp: 20, loopDur: 10, stepFps: 12 };

    var state = {
        freq: DEFAULTS.freq,
        amp: DEFAULTS.amp,
        loopDur: 10,
        looping: false,
        stepFps: DEFAULTS.stepFps,
        stepping: false,
        xOn: false,
        yOn: false,
        zOn: false,
        targets: { pos: false, scale: false, rot: false, opac: false, anchor: false }
    };

    var live = {};
    var selectedKinds = {};

    /* The slider range is the comfortable range; typed values may go past it up to max. */
    var FIELDS = {
        freq: { slider: "wiggleFreq", input: "wiggleFreqVal", min: 0, max: 1000, step: 0.1, decimals: 2, fallback: DEFAULTS.freq },
        amp: { slider: "wiggleAmp", input: "wiggleAmpVal", min: 0, max: 100000, step: 1, decimals: 2, fallback: DEFAULTS.amp },
        loopDur: { slider: "wiggleLoopDur", input: "wiggleLoopVal", min: 0.1, max: 3600, step: 1, decimals: 2, fallback: 10 },
        stepFps: { slider: "wiggleStepFps", input: "wiggleStepVal", min: 1, max: 120, step: 1, decimals: 2, fallback: DEFAULTS.stepFps }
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
            state.looping = !!saved.looping;
            state.stepping = !!saved.stepping;
            state.xOn = !!saved.xOn;
            state.yOn = !!saved.yOn;
            state.zOn = !!saved.zOn;
            if (saved.targets) {
                for (var i = 0; i < KINDS.length; i++) state.targets[KINDS[i]] = !!saved.targets[KINDS[i]];
            }
        } catch (e) {}
    }

    function renderKinds() {
        var channels = {};
        var any = false;
        for (var i = 0; i < kindBtns.length; i++) {
            var btn = kindBtns[i];
            var kind = btn.getAttribute("data-kind");
            var cls = "kind";
            if (state.targets[kind]) cls += " target";
            if (selectedKinds[kind]) cls += " sel";
            if (live[kind]) cls += " live";
            btn.className = cls;
            btn.setAttribute("aria-pressed", state.targets[kind] ? "true" : "false");
            if (state.targets[kind] || selectedKinds[kind] || live[kind]) {
                channels[kind] = true;
                any = true;
            }
        }
        if (!any) channels.pos = true;
        preview.setChannels(channels);
    }

    function save() {
        try {
            localStorage.setItem(STORE, JSON.stringify(state));
        } catch (e) {}
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function syncField(key, skipInput) {
        var f = FIELDS[key];
        var slider = document.getElementById(f.slider);
        var input = document.getElementById(f.input);
        var sMin = Number(slider.min);
        var sMax = Number(slider.max);
        slider.value = String(Math.min(sMax, Math.max(sMin, state[key])));
        slider.style.setProperty("--p", ((Number(slider.value) - sMin) / (sMax - sMin) * 100) + "%");
        if (!skipInput) input.value = String(round(state[key], f.decimals));
        input.classList.remove("bad");
    }

    function sync(skipKey) {
        var key;
        for (key in FIELDS) {
            if (FIELDS.hasOwnProperty(key)) syncField(key, key === skipKey);
        }
        loopBtn.classList.toggle("on", state.looping);
        xBtn.classList.toggle("on", state.xOn);
        yBtn.classList.toggle("on", state.yOn);
        zBtn.classList.toggle("on", state.zOn);
        allBtn.classList.toggle("on", !state.xOn && !state.yOn && !state.zOn);
        loopBtn.setAttribute("aria-pressed", state.looping ? "true" : "false");
        xBtn.setAttribute("aria-pressed", state.xOn ? "true" : "false");
        yBtn.setAttribute("aria-pressed", state.yOn ? "true" : "false");
        zBtn.setAttribute("aria-pressed", state.zOn ? "true" : "false");
        loopRow.classList.toggle("dim", !state.looping);
        document.getElementById("wiggleLoopDur").disabled = !state.looping;
        document.getElementById("wiggleLoopVal").disabled = !state.looping;
        stepBtn.classList.toggle("on", state.stepping);
        stepBtn.setAttribute("aria-pressed", state.stepping ? "true" : "false");
        stepRow.classList.toggle("dim", !state.stepping);
        document.getElementById("wiggleStepFps").disabled = !state.stepping;
        document.getElementById("wiggleStepVal").disabled = !state.stepping;
        preview.set(state);
        renderKinds();
        save();
    }

    function bindField(key) {
        var f = FIELDS[key];
        var slider = document.getElementById(f.slider);
        var input = document.getElementById(f.input);

        slider.addEventListener("input", function () {
            state[key] = clamp(slider.value, f.min, f.max, f.fallback);
            sync();
        });

        input.addEventListener("focus", function () {
            input.select();
        });

        input.addEventListener("input", function () {
            var n = parseTyped(input.value);
            if (isNaN(n)) {
                input.classList.add("bad");
                return;
            }
            state[key] = clamp(n, f.min, f.max, f.fallback);
            sync(key);
        });

        function commit() {
            var n = parseTyped(input.value);
            if (!isNaN(n)) state[key] = clamp(n, f.min, f.max, f.fallback);
            sync();
        }

        input.addEventListener("change", commit);
        input.addEventListener("blur", commit);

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
                sync();
                input.select();
                e.preventDefault();
            }
        });
    }

    function stripComments(src) {
        return String(src || "")
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/\/\/[^\n\r]*/g, "");
    }

    function readVar(src, names) {
        for (var i = 0; i < names.length; i++) {
            var re = new RegExp("(?:^|[;\\s])(?:var|let|const)?\\s*" + names[i] + "\\s*=\\s*(-?\\d*\\.?\\d+)\\s*(?:;|$|\\n)", "m");
            var m = src.match(re);
            if (m) return parseFloat(m[1]);
        }
        return NaN;
    }

    function splitTopLevel(s) {
        var out = [];
        var depth = 0;
        var cur = "";
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i);
            if (c === "(" || c === "[") depth++;
            else if (c === ")" || c === "]") depth--;
            if (c === "," && depth === 0) {
                out.push(cur);
                cur = "";
            } else {
                cur += c;
            }
        }
        out.push(cur);
        return out;
    }

    /* Reads this panel's expressions, older spring expressions, and a plain wiggle(f, a). */
    function parseWiggleExpr(expr) {
        var src = stripComments(expr);
        var out = {};

        var freq = readVar(src, ["freq", "howFast"]);
        var amp = readVar(src, ["amp", "howMuch"]);
        var loopDur = readVar(src, ["loopDur"]);
        var steps = readVar(src, ["steps"]);
        var post = src.match(/posterizeTime\s*\(\s*(-?\d*\.?\d+)\s*\)/);
        if (isNaN(steps) && post) steps = parseFloat(post[1]);

        var call = src.match(/wiggle\s*\(\s*([^,()]+)\s*,\s*([^,()]+)/);
        if (call) {
            var f = parseFloat(call[1]);
            var a = parseFloat(call[2]);
            if (isNaN(freq) && /^\s*-?\d*\.?\d+\s*$/.test(call[1])) freq = f;
            if (isNaN(amp) && /^\s*-?\d*\.?\d+\s*$/.test(call[2])) amp = a;
        }

        if (!isNaN(freq)) out.freq = freq;
        if (!isNaN(amp)) out.amp = amp;
        if (!isNaN(loopDur)) out.loopDur = loopDur;
        out.looping = /-\s*loopDur/.test(src);
        out.stepping = /posterizeTime\s*\(/.test(src);
        if (out.stepping && !isNaN(steps)) out.stepFps = steps;

        out.xOn = false;
        out.yOn = false;
        out.zOn = false;
        var lines = src.split(/[\r\n]+/);
        var last = "";
        for (var i = lines.length - 1; i >= 0; i--) {
            if (/\S/.test(lines[i])) {
                last = lines[i];
                break;
            }
        }
        var arr = last.match(/^\s*\[([\s\S]*)\]/);
        if (arr) {
            var parts = splitTopLevel(arr[1]);
            var on = [];
            for (var j = 0; j < parts.length && j < 3; j++) {
                var part = parts[j];
                on.push(!(/value\s*\[/.test(part) && !/wiggle/i.test(part)));
            }
            var all = true;
            var any = false;
            for (var k = 0; k < on.length; k++) {
                if (!on[k]) all = false;
                else any = true;
            }
            if (any && !all) {
                out.xOn = !!on[0];
                out.yOn = !!on[1];
                out.zOn = !!on[2];
            }
        }
        return out;
    }

    function isEditing() {
        if (pointerDown) return true;
        var a = document.activeElement;
        var typing = !!(a && pane.contains(a) && a.tagName === "INPUT" && a.type === "text");
        return typing && document.hasFocus();
    }

    var pointerDown = false;
    var lastSelKey = null;

    /* After a reset the panel keeps its defaults for the current selection
       instead of reading that property's wiggle back in. Nothing in the
       project is touched by a reset. */
    var RESET_FLAG = "zwissknife.wiggle.reset";
    var keepDefaults = false;
    try {
        keepDefaults = sessionStorage.getItem(RESET_FLAG) === "1";
        sessionStorage.removeItem(RESET_FLAG);
    } catch (eFlag) {}

    function loadFromExpr(expr, label) {
        var p = parseWiggleExpr(expr);
        var before = JSON.stringify(state);
        var key;
        for (key in FIELDS) {
            if (FIELDS.hasOwnProperty(key) && typeof p[key] === "number") {
                var f = FIELDS[key];
                state[key] = clamp(p[key], f.min, f.max, f.fallback);
            }
        }
        state.looping = !!p.looping;
        state.stepping = !!p.stepping;
        state.xOn = !!p.xOn;
        state.yOn = !!p.yOn;
        state.zOn = !!p.zOn;
        if (JSON.stringify(state) === before) return;
        sync();
        setStatus("Showing " + (label || "selected property"));
    }

    var lastFlags = null;

    function setKindFlags(flags) {
        if (flags === lastFlags) return;
        lastFlags = flags;
        live = {};
        selectedKinds = {};
        var items = flags ? flags.split(",") : [];
        for (var i = 0; i < items.length; i++) {
            var pair = items[i].split("=");
            var kind = pair[0];
            var marks = pair[1] || "";
            if (marks.indexOf("w") !== -1) live[kind] = true;
            if (marks.indexOf("s") !== -1) selectedKinds[kind] = true;
        }
        renderKinds();
    }

    function targetList() {
        var out = [];
        for (var i = 0; i < KINDS.length; i++) {
            if (state.targets[KINDS[i]]) out.push(KINDS[i]);
        }
        return out.join(",");
    }

    function poll() {
        var script = "wiggleGetSelection()";
        if (!pane.classList.contains("is-on")) return;
        cs.evalScript(script, function (res) {
            res = String(res || "");
            var linked = res === "none" || res.indexOf("sel|~|") === 0;
            if (!linked) {
                if (!poll.warned) {
                    poll.warned = true;
                    setStatus("Reload the panel to use Wiggle", "err");
                }
                return;
            }

            if (res === "none") {
                lastSelKey = "none";
                setKindFlags("");
                return;
            }
            var parts = res.split("|~|");
            var selKey = parts[1] || "";
            var label = parts[2] || "";
            setKindFlags(parts[3] || "");
            var expr = parts.slice(4).join("|~|");
            var fullKey = selKey + "\n" + expr;
            if (fullKey === lastSelKey) return;
            lastSelKey = fullKey;
            if (keepDefaults) {
                keepDefaults = false;
                return;
            }
            if (!expr || isEditing()) return;
            loadFromExpr(expr, label);
        });
    }

    function esString(s) {
        return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    }

    function hostCall(script, done) {
        cs.evalScript(script, function (res) {
            if (res && String(res).indexOf("EvalScript error") === 0) {
                var ext = "";
                try { ext = cs.getSystemPath("extension"); } catch (ePath) { ext = ""; }
                ext = String(ext || "").replace(/\\/g, "/");
                if (!ext) {
                    done(res);
                    return;
                }
                cs.evalScript('$.evalFile("' + esString(ext + "/host/index.jsx") + '")', function () {
                    cs.evalScript(script, done);
                });
                return;
            }
            done(res);
        });
    }

    function apply() {
        if (applyBtn.disabled) return;
        var active = document.activeElement;
        if (active && active.tagName === "INPUT" && active.type === "text") active.blur();
        applyBtn.disabled = true;
        setStatus("Applying…", "ok");
        var script = "applyWiggle(" +
            state.freq + "," +
            state.amp + "," +
            state.loopDur + "," +
            (state.looping ? "true" : "false") + "," +
            (state.xOn ? "true" : "false") + "," +
            (state.yOn ? "true" : "false") + "," +
            (state.zOn ? "true" : "false") + "," +
            '"' + targetList() + '",' +
            (state.stepping ? "true" : "false") + "," +
            state.stepFps + ")";
        hostCall(script, function (res) {
            applyBtn.disabled = false;
            if (String(res || "").indexOf("ok|") === 0) {
                for (var i = 0; i < KINDS.length; i++) state.targets[KINDS[i]] = false;
                sync();
            }
            showResult(res);
            if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        });
    }

    function showResult(res) {
        res = String(res || "");
        if (res.indexOf("ok|") === 0) setStatus(res.slice(3), "ok");
        else if (res.indexOf("err|") === 0) setStatus(res.slice(4), "err");
        else if (res.indexOf("EvalScript error") === 0) setStatus("After Effects did not answer. Restart the panel.", "err");
        else setStatus(res || "No response from After Effects", "err");
    }

    function removeWiggles() {
        if (removeBtn.disabled) return;
        removeBtn.disabled = true;
        setStatus("Removing…", "ok");
        hostCall("removeWiggle()", function (res) {
            removeBtn.disabled = false;
            showResult(res);
        });
    }

    bindField("freq");
    bindField("amp");
    bindField("loopDur");
    bindField("stepFps");

    loopBtn.addEventListener("click", function () {
        state.looping = !state.looping;
        sync();
    });
    stepBtn.addEventListener("click", function () {
        state.stepping = !state.stepping;
        sync();
    });
    xBtn.addEventListener("click", function () {
        state.xOn = !state.xOn;
        sync();
    });
    yBtn.addEventListener("click", function () {
        state.yOn = !state.yOn;
        sync();
    });
    zBtn.addEventListener("click", function () {
        state.zOn = !state.zOn;
        sync();
    });
    allBtn.addEventListener("click", function () {
        state.xOn = false;
        state.yOn = false;
        state.zOn = false;
        sync();
    });
    applyBtn.addEventListener("click", apply);
    removeBtn.addEventListener("click", removeWiggles);

    for (var kb = 0; kb < kindBtns.length; kb++) {
        kindBtns[kb].addEventListener("click", function () {
            var kind = this.getAttribute("data-kind");
            state.targets[kind] = !state.targets[kind];
            sync();
        });
    }

    var pollTimer = null;

    load();
    sync();
    document.addEventListener("mousedown", function () { pointerDown = true; }, true);
    window.addEventListener("mouseup", function () { pointerDown = false; }, true);
    window.addEventListener("blur", function () { pointerDown = false; });

    window.wiggleOnShow = function () {
        preview.startLoop();
        poll();
        if (!pollTimer) pollTimer = setInterval(poll, 700);
    };

    window.wiggleOnHide = function () {
        preview.stop();
        if (!pollTimer) return;
        clearInterval(pollTimer);
        pollTimer = null;
    };
})();
