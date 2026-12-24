(function () {
    "use strict";

    var cs = new CSInterface();
    var STORE_KEY = "tween.v1";
    var POLL_MS = 1000;
    var CALL_TIMEOUT_MS = 60000;
    var FLASH_MS = 4000;
    var MAX_COUNT = 200;

    var FAMILIES = [
        { name: "Sine", ease: [[0.47, 0, 0.745, 0.715], [0.39, 0.575, 0.565, 1], [0.445, 0.05, 0.55, 0.95]] },
        { name: "Quad", ease: [[0.55, 0.085, 0.68, 0.53], [0.25, 0.46, 0.45, 0.94], [0.455, 0.03, 0.515, 0.955]] },
        { name: "Cubic", ease: [[0.55, 0.055, 0.675, 0.19], [0.215, 0.61, 0.355, 1], [0.645, 0.045, 0.355, 1]] },
        { name: "Quart", ease: [[0.895, 0.03, 0.685, 0.22], [0.165, 0.84, 0.44, 1], [0.77, 0, 0.175, 1]] },
        { name: "Quint", ease: [[0.755, 0.05, 0.855, 0.06], [0.23, 1, 0.32, 1], [0.86, 0, 0.07, 1]] },
        { name: "Expo", ease: [[0.95, 0.05, 0.795, 0.035], [0.19, 1, 0.22, 1], [1, 0, 0, 1]] },
        { name: "Circ", ease: [[0.6, 0.04, 0.98, 0.335], [0.075, 0.82, 0.165, 1], [0.785, 0.135, 0.15, 0.86]] }
    ];
    var EASE_KINDS = ["In", "Out", "In-Out"];

    /* Mac and Windows key codes for digits, keypad digits, Backspace, Escape, Return. */
    var KEY_CODES = [29, 18, 19, 20, 21, 23, 22, 26, 28, 25, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 51, 53, 36, 76,
        48, 49, 50, 52, 54, 55, 56, 57, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 8, 27, 13];

    var QUICK = [
        { name: "Linear", curve: window.KaCurve.LINEAR },
        { name: "In", curve: [0, 0, 0.55, 0.055, 0.675, 0.19, 1, 1] },
        { name: "Out", curve: [0, 0, 0.215, 0.61, 0.355, 1, 1, 1] },
        { name: "In-Out", curve: [0, 0, 0.645, 0.045, 0.355, 1, 1, 1] }
    ];

    var settings = {
        mode: "keys",
        curve: window.KaCurve.LINEAR.slice(),
        countNext: 1,
        countBetween: 1
    };

    var state = {
        connected: null,
        busy: false,
        polling: false,
        sig: "",
        hasComp: false,
        sel: 0,
        pairs: 0,
        copies: 0,
        flash: null,
        flashTimer: null,
        pendingRebuild: false
    };

    var pointerDown = false;
    var lastForced = 0;
    var hovered = null;

    var pane = document.getElementById("tabTween");
    var stub = function () {
        return {
            className: "",
            disabled: false,
            classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} },
            addEventListener: function () {}
        };
    };
    var $ = function (id) {
        if (id === "status") return document.getElementById("sizeStatus");
        if (id === "panelReload" || id === "statusDot") return stub();
        return pane.querySelector("#" + id) || document.getElementById(id);
    };
    var nextBtn = $("nextBtn");
    var betweenBtn = $("betweenBtn");
    var rebuildBtn = $("rebuildBtn");
    var doneBtn = $("doneBtn");
    var sessionEl = $("session");
    var statusEl = $("status");
    var statusDot = $("statusDot");
    var presetPop = $("presetPop");

    /* ---------- storage ---------- */

    function load() {
        try {
            var raw = window.localStorage.getItem(STORE_KEY);
            if (!raw) return;
            var s = JSON.parse(raw);
            if (s.mode === "keys" || s.mode === "time") settings.mode = s.mode;
            if (s.curve && s.curve.length === 8) settings.curve = s.curve;
            if (s.countNext > 0) settings.countNext = s.countNext;
            if (s.countBetween > 0) settings.countBetween = s.countBetween;
        } catch (e) {}
    }

    function save() {
        try { window.localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) {}
    }

    /* ---------- status ---------- */

    function setConnected(on) {
        if (state.connected === on) return;
        state.connected = on;
        statusDot.className = "dot" + (on ? " ok" : "");
        statusDot.title = on ? "Connected to After Effects" : "No answer from After Effects — press reload";
        renderStatus();
    }

    function flash(text, kind) {
        clearTimeout(state.flashTimer);
        if (!text) {
            state.flash = null;
            renderStatus();
            return;
        }
        state.flash = { text: text, kind: kind || "" };
        renderStatus();
        state.flashTimer = setTimeout(function () {
            state.flash = null;
            renderStatus();
        }, kind === "err" ? FLASH_MS * 1.5 : FLASH_MS);
    }

    function infoText() {
        if (state.connected === false) return { text: "No answer from After Effects — press reload", kind: "err" };
        if (state.pairs > 0) {
            return { text: state.copies + (state.copies === 1 ? " in-between" : " in-betweens"), kind: "live" };
        }
        if (!state.hasComp) return { text: "Open a composition", kind: "" };
        if (!state.sel) return { text: "Select a layer and its edited copy", kind: "" };
        return { text: state.sel + (state.sel === 1 ? " layer selected" : " layers selected"), kind: "" };
    }

    function renderStatus() {
        if (!pane.classList.contains("is-on")) return;
        var s = state.flash || infoText();
        var kind = s.kind === "err" ? "err" : "ok";
        statusEl.textContent = s.text;
        statusEl.title = s.text;
        statusEl.className = "status " + kind;
    }

    function renderSession() {
        var on = state.pairs > 0;
        sessionEl.classList.toggle("off", !on);
        nextBtn.disabled = on;
        $("nextStep").classList.toggle("off", on);
        betweenBtn.classList.toggle("on", on);
        renderStatus();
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

    /* Re-loads the host once when its functions are gone, then retries. */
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

    function run(fnName, args, btn, done) {
        if (state.busy) return false;
        state.busy = true;
        if (btn) btn.classList.add("busy");
        hostCall(guarded(fnName, args), function (res) {
            state.busy = false;
            if (btn) btn.classList.remove("busy");
            showResult(res);
            if (done) done(res);
            poll(true);
            if (state.pendingRebuild) {
                state.pendingRebuild = false;
                rebuild();
            }
        });
        return true;
    }

    function showResult(res) {
        res = String(res || "");
        if (res.indexOf("ok|") === 0) {
            setConnected(true);
            if (res.length > 3) flash(res.slice(3), "ok");
        } else if (res.indexOf("err|") === 0) {
            setConnected(true);
            flash(res.slice(4), "err");
        } else if (res === "timeout") {
            flash("After Effects is busy — try again in a moment", "err");
        } else {
            setConnected(false);
            flash(res || "No answer from After Effects — press reload", "err");
        }
    }

    function reloadPanel() {
        var btn = $("panelReload");
        if (btn.disabled) return;
        btn.disabled = true;
        flash("Reloading…");
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try { window.location.reload(); } catch (e) {
                btn.disabled = false;
                flash("Could not reload the panel", "err");
            }
        }
        var jsx = hostPath();
        if (jsx) cs.evalScript('$.evalFile("' + esString(jsx) + '")', finish);
        else finish();
        setTimeout(finish, 1200);
    }

    /* ---------- polling ---------- */

    function poll(force) {
        if (!pane.classList.contains("is-on")) return;
        if (state.polling) return;
        if (!force && (state.busy || pointerDown)) return;
        state.polling = true;
        hostCall(guarded("kaScan", ""), function (res) {
            state.polling = false;
            if (res === "timeout") return;
            if (res === "none") {
                setConnected(true);
                applyScan("none", false, 0, 0, 0);
                return;
            }
            if (res.indexOf("st|") === 0) {
                setConnected(true);
                var p = res.split("|");
                applyScan(res, true, parseInt(p[2], 10) || 0, parseInt(p[3], 10) || 0, parseInt(p[4], 10) || 0, p[1]);
                return;
            }
            if (res.indexOf("err|") === 0) {
                setConnected(true);
                return;
            }
            setConnected(false);
        });
    }

    function applyScan(sig, hasComp, sel, pairs, copies, compName) {
        if (sig === state.sig) return;
        state.sig = sig;
        state.hasComp = hasComp && compName !== "";
        state.sel = sel;
        state.pairs = pairs;
        state.copies = copies;
        renderSession();
    }

    /* ---------- actions ---------- */

    function useKeys() {
        return settings.mode === "keys" ? "true" : "false";
    }

    function curveArg() {
        return "[" + settings.curve.join(",") + "]";
    }

    function makeNext(n) {
        if (nextBtn.disabled) return;
        if (!run("kaNext", n + "," + useKeys(), nextBtn)) flash("Still working on the previous step…");
    }

    function makeBetween(n) {
        if (!run("kaBetween", n + "," + curveArg() + "," + useKeys(), betweenBtn)) flash("Still working on the previous step…");
    }

    function rebuild() {
        if (state.pairs < 1) return;
        if (state.busy) {
            state.pendingRebuild = true;
            return;
        }
        run("kaBetween", "0," + curveArg() + "," + useKeys(), rebuildBtn, function (res) {
            if (String(res).indexOf("ok|") === 0) flash("");
        });
    }

    function finishSession() {
        run("kaDone", "", doneBtn, function () {
            state.pairs = 0;
            state.copies = 0;
            renderSession();
        });
    }

    /* ---------- copy steppers ---------- */

    /* The action button runs with the stepper's count. − / + step it; scroll or
       type digits while hovering the row. AE's CEP host delivers mouse events
       only, and the first press on an unfocused panel arrives as mousedown, blur,
       focus, mouseup, click, so actions hang on click. */
    function Stepper(row, key, onRun) {
        var btn = row.querySelector(".act");
        var step = row.querySelector(".step");
        var num = step.querySelector(".num");
        var typed = "";
        var wheel = 0;

        function clampN(v) { return Math.max(1, Math.min(MAX_COUNT, v)); }

        function get() { return clampN(parseInt(settings[key], 10) || 1); }

        function set(v, keepTyping) {
            settings[key] = clampN(v);
            if (!keepTyping) typed = "";
            render();
            save();
        }

        function render() {
            num.textContent = String(get());
            step.classList.toggle("typing", !!typed);
        }

        var api = {
            key: function (e) {
                var k = e.key;
                if (/^[0-9]$/.test(k)) {
                    typed = (typed + k).replace(/^0+/, "").slice(0, 3);
                    set(parseInt(typed, 10) || 1, true);
                    return true;
                }
                if (k === "Backspace") {
                    typed = typed.slice(0, -1);
                    set(parseInt(typed, 10) || 1, true);
                    return true;
                }
                if (k === "Escape" || k === "Enter") {
                    typed = "";
                    render();
                    if (k === "Enter") onRun(get());
                    return true;
                }
                return false;
            },
            render: render
        };

        row.addEventListener("mouseenter", function () { hovered = api; });
        row.addEventListener("mouseleave", function () {
            if (hovered === api) hovered = null;
            if (typed) {
                typed = "";
                render();
            }
        });

        btn.addEventListener("click", function (e) {
            if (e.button !== 0 || btn.disabled) return;
            typed = "";
            render();
            onRun(get());
        });

        var steps = step.querySelectorAll("button");
        for (var i = 0; i < steps.length; i++) {
            steps[i].addEventListener("click", function () {
                set(get() + parseInt(this.getAttribute("data-d"), 10));
            });
        }

        row.addEventListener("wheel", function (e) {
            e.preventDefault();
            if (btn.disabled) return;
            wheel += e.deltaY || e.deltaX;
            if (Math.abs(wheel) < 24) return;
            set(get() + (wheel < 0 ? 1 : -1));
            wheel = 0;
        }, { passive: false });

        render();
        return api;
    }

    /* ---------- presets ---------- */

    function presetCurve(e4) {
        return [0, 0, e4[0], e4[1], e4[2], e4[3], 1, 1];
    }

    function presetButton(curve, title, extraClass) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "preset" + (extraClass ? " " + extraClass : "");
        b.title = title;
        b.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' + window.KaCurve.pathD(curve) + '"/></svg>';
        b.addEventListener("click", function () {
            hidePresets();
            setCurve(curve);
        });
        return b;
    }

    function buildPresets() {
        for (var row = 0; row < EASE_KINDS.length; row++) {
            var lbl = document.createElement("span");
            lbl.className = "lbl";
            lbl.textContent = EASE_KINDS[row];
            presetPop.appendChild(lbl);
            for (var f = 0; f < FAMILIES.length; f++) {
                var fam = FAMILIES[f];
                presetPop.appendChild(presetButton(presetCurve(fam.ease[row]), "Ease " + EASE_KINDS[row] + " " + fam.name));
            }
            if (row === 0) presetPop.appendChild(presetButton(window.KaCurve.LINEAR, "Linear", "tall"));
        }
    }

    function showPresets(e) {
        presetPop.classList.remove("hidden");
        var w = presetPop.offsetWidth, h = presetPop.offsetHeight;
        var x = Math.max(4, Math.min(e.clientX, window.innerWidth - w - 4));
        var y = Math.max(4, Math.min(e.clientY, window.innerHeight - h - 4));
        presetPop.style.left = x + "px";
        presetPop.style.top = y + "px";
    }

    function hidePresets() {
        presetPop.classList.add("hidden");
    }

    /* ---------- curve ---------- */

    function setCurve(v) {
        curve.set(v);
        onCurve(curve.get());
    }

    function onCurve(v) {
        settings.curve = v;
        save();
        renderChips();
        rebuild();
    }

    function sameCurve(a, b) {
        for (var i = 0; i < 8; i++) if (Math.abs(a[i] - b[i]) > 0.002) return false;
        return true;
    }

    function buildChips() {
        var box = $("chips");
        QUICK.forEach(function (q) {
            var b = document.createElement("button");
            b.type = "button";
            b.className = "chip";
            b.textContent = q.name;
            b.title = q.name === "Linear" ? "Even spacing" : "Ease " + q.name;
            b.addEventListener("click", function () { setCurve(q.curve); });
            box.appendChild(b);
        });
        renderChips();
    }

    function renderChips() {
        var cs2 = pane.querySelectorAll("#chips .chip");
        for (var i = 0; i < cs2.length; i++) cs2[i].classList.toggle("on", sameCurve(settings.curve, QUICK[i].curve));
    }

    /* ---------- mode ---------- */

    function renderMode() {
        var bs = pane.querySelectorAll("#mode button");
        for (var i = 0; i < bs.length; i++) bs[i].classList.toggle("on", bs[i].getAttribute("data-mode") === settings.mode);
    }

    /* ---------- wiring ---------- */

    load();

    var curve = new window.KaCurve($("curve"), {
        value: settings.curve,
        onChange: onCurve,
        onMenu: showPresets
    });

    var steppers = [
        Stepper($("nextRow"), "countNext", makeNext),
        Stepper($("betweenRow"), "countBetween", makeBetween)
    ];

    /* Back to defaults, then reconnect. An open session is rebuilt on the
       linear curve first so its copies match what the panel shows. */
    function resetAll() {
        settings.countNext = 1;
        settings.countBetween = 1;
        settings.mode = "keys";
        settings.curve = window.KaCurve.LINEAR.slice();
        save();
        steppers.forEach(function (s) { s.render(); });
        curve.set(settings.curve);
        renderChips();
        renderMode();
        if (state.pairs > 0 && !state.busy) {
            run("kaBetween", "0," + curveArg() + "," + useKeys(), $("panelReload"), reloadPanel);
        } else {
            reloadPanel();
        }
    }
    buildPresets();
    buildChips();
    renderMode();

    rebuildBtn.addEventListener("click", function () { setCurve(window.KaCurve.LINEAR); });
    doneBtn.addEventListener("click", finishSession);
    $("panelReload").addEventListener("click", resetAll);

    var modeBtns = pane.querySelectorAll("#mode button");
    for (var mi = 0; mi < modeBtns.length; mi++) {
        modeBtns[mi].addEventListener("click", function () {
            settings.mode = this.getAttribute("data-mode");
            save();
            renderMode();
            flash(settings.mode === "keys" ? "Affects all keyframes" : "Affects the current time only");
        });
    }

    function keysInterest(on) {
        try {
            cs.registerKeyEventsInterest(on
                ? JSON.stringify(KEY_CODES.map(function (k) { return { keyCode: k }; }))
                : "[]");
        } catch (eKeys) {}
    }

    document.addEventListener("keydown", function (e) {
        if (!pane.classList.contains("is-on")) return;
        if (e.key === "Escape" && !presetPop.classList.contains("hidden")) {
            hidePresets();
            return;
        }
        if (hovered && hovered.key(e)) e.preventDefault();
    });

    document.addEventListener("mousedown", function (e) {
        pointerDown = true;
        if (!presetPop.contains(e.target)) hidePresets();
    }, true);
    window.addEventListener("mouseup", function () { pointerDown = false; }, true);
    window.addEventListener("blur", function () {
        pointerDown = false;
        hidePresets();
    });
    document.documentElement.addEventListener("mouseenter", function () {
        var now = Date.now();
        if (now - lastForced < 1000) return;
        lastForced = now;
        poll(true);
    });

    renderSession();
    var tweenTimer = null;
    window.tweenOnShow = function () {
        keysInterest(true);
        poll(true);
        if (tweenTimer) clearInterval(tweenTimer);
        tweenTimer = setInterval(function () { poll(false); }, POLL_MS);
    };
    window.tweenOnHide = function () {
        keysInterest(false);
        if (tweenTimer) clearInterval(tweenTimer);
        tweenTimer = null;
        if (statusEl) {
            statusEl.className = "status";
            statusEl.textContent = "";
            statusEl.title = "";
        }
    };
})();
