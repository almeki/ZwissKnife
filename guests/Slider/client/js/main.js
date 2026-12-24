(function () {
    var STORE = "zwissknife.slider.v2";
    var cs = new CSInterface();
    var inHost = typeof window.__adobe_cep__ !== "undefined";

    var sub = document.getElementById("sub");
    var board = document.getElementById("board");
    var statusEl = document.getElementById("status");
    var dot = document.getElementById("dot");
    var placeBtn = document.getElementById("place");
    var addBtn = document.getElementById("add");
    var subBtn = document.getElementById("less");
    var removeBtn = document.getElementById("remove");
    var earlierBtn = document.getElementById("earlier");
    var laterBtn = document.getElementById("later");
    var tip = document.getElementById("tip");

    var FIELDS = {
        radius: { min: 1, max: 20000, fallback: 5000, digits: 1 },
        span: { min: 0, max: 360, fallback: 38, digits: 2 },
        scroll: { min: 1, max: 10000, fallback: 1, digits: 3 },
        tilt: { min: -400, max: 400, fallback: 100, digits: 1 },
        depth: { min: 0, max: 100, fallback: 10, digits: 1 },
        z: { min: -4000, max: 4000, fallback: 0, digits: 1 },
        back: { min: -4000, max: 4000, fallback: 0, digits: 1 },
        turnX: { min: -180, max: 180, fallback: 0, digits: 1 },
        turnY: { min: -180, max: 180, fallback: 0, digits: 1 },
        grow: { min: 0, max: 200, fallback: 20, digits: 1 },
        spread: { min: 0, max: 100, fallback: 8, digits: 1 },
        lift: { min: -100, max: 100, fallback: 10, digits: 1 },
        sat: { min: -100, max: 100, fallback: 0, digits: 1 },
        blur: { min: 0, max: 100, fallback: 0, digits: 1 },
        outlineW: { min: 0, max: 64, fallback: 8, digits: 1 },
        glowRadius: { min: 0, max: 500, fallback: 40, digits: 0 },
        glowExposure: { min: 0, max: 5, fallback: 1, digits: 2 },
        lag: { min: 0, max: 60, fallback: 2, digits: 1 },
        fade: { min: 0, max: 900, fallback: 10, digits: 0 },
        hold: { min: 0, max: 900, fallback: 0, digits: 0 },
        move: { min: 1, max: 900, fallback: 30, digits: 0 },
        from: { min: 1, max: 10000, fallback: 1, digits: 0 },
        to: { min: 1, max: 10000, fallback: 1, digits: 0 },
        steps: { min: 1, max: 500, fallback: 1, digits: 0 }
    };

    var state = {
        radius: 5000,
        span: 38,
        scroll: 1,
        tilt: 100,
        depth: 10,
        z: 0,
        back: 0,
        turnX: 0,
        turnY: 0,
        solid: false,
        play: false,
        grow: 20,
        spread: 8,
        lift: 10,
        sat: 0,
        blur: 0,
        outline: false,
        outlineW: 8,
        outlineColor: "#ffffff",
        glow: false,
        glowRadius: 40,
        glowExposure: 1,
        lag: 2,
        fade: 10,
        hold: 0,
        move: 30,
        from: 1,
        to: 1,
        steps: 1,
        rush: "steps",
        run: false,
        fx: false,
        bend: "hill",
        fps: 0
    };
    var holdLocal = false;
    var moveLocal = false;

    var live = {
        hasComp: false,
        comp: "",
        selected: 0,
        rigged: 0,
        hasRig: false,
        count: 0,
        links: []
    };

    var busy = false;
    var silent = false;
    var colorDrag = false;
    var hsv = { h: 0, s: 0, v: 1 };
    var pushTimer = 0;
    var dirty = {};
    var sending = {};
    var extPath = "";
    var bendHoldUntil = 0;

    function clamp(n, min, max, fallback) {
        n = Number(n);
        if (isNaN(n) || !isFinite(n)) return fallback;
        if (n < min) return min;
        if (n > max) return max;
        return n;
    }

    function roundTo(n, digits) {
        var p = Math.pow(10, digits);
        return Math.round(n * p) / p;
    }

    function readNum(id) {
        var spec = FIELDS[id];
        var raw = document.getElementById(id).value.replace(",", ".").replace(/[^\d.+-]/g, "");
        return roundTo(clamp(parseFloat(raw), spec.min, spec.max, spec.fallback), spec.digits);
    }

    function cepResult(raw) {
        var r = raw;
        if (raw == null) return { err: 1, data: null };
        if (typeof r === "string") {
            try { r = JSON.parse(r); } catch (e) { return { err: 1, data: null }; }
        }
        if (!r || typeof r !== "object") return { err: 1, data: null };
        return { err: r.err, data: r.data };
    }

    function cepOk(r) {
        return !!(r && Number(r.err) === 0);
    }

    function defaultsFile() {
        var base = "";
        try { base = String(cs.getSystemPath("userData") || ""); } catch (e) { base = ""; }
        base = base.replace(/\\/g, "/").replace(/^file:\/\//i, "");
        if (/^\/[A-Za-z]:\//.test(base)) base = base.slice(1);
        base = base.replace(/\/+$/, "");
        return base ? base + "/ZwissKnife/data/slider/defaults.json" : "";
    }

    function readDefaults() {
        var p = defaultsFile();
        var r;
        var text;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.readFile) return null;
        r = cepResult(window.cep.fs.readFile(p, "UTF-8"));
        if (!cepOk(r)) r = cepResult(window.cep.fs.readFile(p));
        if (!cepOk(r) || r.data == null) return null;
        text = r.data;
        if (typeof text !== "string") return null;
        if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
        try { return JSON.parse(text); } catch (e2) { return null; }
    }

    function writeDefaults(data) {
        var p = defaultsFile();
        var dir;
        var body;
        var w;
        var st;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.writeFile) return false;
        dir = p.slice(0, p.lastIndexOf("/"));
        if (window.cep.fs.stat) {
            st = cepResult(window.cep.fs.stat(dir));
            if (!cepOk(st)) {
                if (!window.cep.fs.makedir) return false;
                w = cepResult(window.cep.fs.makedir(dir));
                if (!cepOk(w)) return false;
            }
        }
        body = JSON.stringify(data);
        w = cepResult(window.cep.fs.writeFile(p, body, "UTF-8"));
        if (!cepOk(w)) w = cepResult(window.cep.fs.writeFile(p, body));
        return cepOk(w);
    }

    function applySaved(saved) {
        var key;
        if (!saved) return false;
        for (key in FIELDS) {
            if (!FIELDS.hasOwnProperty(key)) continue;
            if (saved[key] != null) state[key] = clamp(saved[key], FIELDS[key].min, FIELDS[key].max, FIELDS[key].fallback);
        }
        state.run = saved.run === true;
        state.fx = saved.fx === true;
        state.solid = saved.solid === true;
        state.play = saved.play === true;
        state.outline = saved.outline === true;
        if (typeof saved.outlineColor === "string" && saved.outlineColor.charAt(0) === "#") state.outlineColor = saved.outlineColor;
        state.glow = saved.glow === true;
        if (saved.fps > 0) state.fps = saved.fps;
        if (saved.rush === "range" || saved.rush === "steps") state.rush = saved.rush;
        else if (saved.rush === "from" || saved.rush === "to") state.rush = "range";
        if (saved.bend === "valley" || saved.bend === "right" || saved.bend === "left" || saved.bend === "hill") state.bend = saved.bend;
        return true;
    }

    function snapshot() {
        return {
            radius: state.radius,
            span: state.span,
            tilt: state.tilt,
            depth: state.depth,
            z: state.z,
            back: state.back,
            turnX: state.turnX,
            turnY: state.turnY,
            solid: state.solid,
            play: state.play,
            grow: state.grow,
            spread: state.spread,
            lift: state.lift,
            sat: state.sat,
            blur: state.blur,
            outline: state.outline,
            outlineW: state.outlineW,
            outlineColor: state.outlineColor,
            glow: state.glow,
            glowRadius: state.glowRadius,
            glowExposure: state.glowExposure,
            lag: state.lag,
            fade: state.fade,
            hold: state.hold,
            move: state.move,
            from: state.from,
            to: state.to,
            steps: state.steps,
            rush: state.rush,
            run: state.run,
            fx: state.fx,
            bend: state.bend,
            fps: state.fps
        };
    }

    function load() {
        var migrated = false;
        var saved = null;
        try {
            saved = readDefaults();
            if (saved) {
                applySaved(saved);
                return true;
            }
            saved = JSON.parse(localStorage.getItem(STORE) || "null");
            if (!saved) return false;
            applySaved(saved);
            if (saved.centerDefault !== 1) {
                if (state.grow === 0 && state.spread === 0 && state.lift === 0) {
                    state.grow = 20;
                    state.spread = 8;
                    state.lift = 10;
                }
                state.fx = false;
                fxHold = true;
                migrated = true;
            }
        } catch (e) {}
        return migrated;
    }

    function save() {
        try {
            var data = snapshot();
            data.scroll = state.scroll;
            data.centerDefault = 1;
            localStorage.setItem(STORE, JSON.stringify(data));
        } catch (e) {}
    }

    function put(id, value, keepFocus) {
        var el = document.getElementById(id);
        if (!el) return;
        if (keepFocus && document.activeElement === el) return;
        el.value = String(value);
    }

    function fill(keepFocus) {
        silent = true;
        put("radius", state.radius, keepFocus);
        put("span", state.span, keepFocus);
        put("scroll", state.scroll, keepFocus);
        put("tilt", state.tilt, keepFocus);
        put("depth", state.depth, keepFocus);
        put("z", state.z, keepFocus);
        put("back", state.back, keepFocus);
        put("turnX", state.turnX, keepFocus);
        put("turnY", state.turnY, keepFocus);
        put("grow", state.grow, keepFocus);
        put("spread", state.spread, keepFocus);
        put("lift", state.lift, keepFocus);
        put("sat", state.sat, keepFocus);
        put("blur", state.blur, keepFocus);
        put("outlineW", state.outlineW, keepFocus);
        put("glowRadius", state.glowRadius, keepFocus);
        put("glowExposure", state.glowExposure, keepFocus);
        paintSwatch();
        put("lag", state.lag, keepFocus);
        put("fade", state.fade, keepFocus);
        put("hold", state.hold, keepFocus);
        put("move", state.move, keepFocus);
        put("from", state.from, keepFocus);
        put("to", state.to, keepFocus);
        put("steps", state.steps, keepFocus);
        paintCards();
        markSeg("#bendSeg", "bend", state.bend);
        labelSwipe();
        silent = false;
    }

    function paintCards() {
        paintToggle("fxToggle", state.fx);
        paintToggle("runToggle", state.run);
        paintToggle("solidToggle", state.solid);
        paintToggle("playToggle", state.play);
        paintToggle("outlineToggle", state.outline);
        var glowBtn = document.getElementById("glowToggle");
        var outlineBody = document.getElementById("outlineBody");
        if (glowBtn) {
            glowBtn.className = "radio" + (state.glow ? " on" : "");
            glowBtn.disabled = !state.outline;
            glowBtn.setAttribute("aria-pressed", state.glow ? "true" : "false");
        }
        if (outlineBody) outlineBody.className = "outline-body" + (state.outline ? "" : " off") + (state.outline && !state.glow ? " glow-idle" : "");
        if (!state.outline) closeColorPop();
        paintRadios();
        markGate("z", !state.solid);
        markGate("back", !state.solid);
        markGate("turnX", !state.solid);
        markGate("turnY", !state.solid);
        markGate("fade", !state.play);
        markGate("grow", !state.fx);
        markGate("spread", !state.fx);
        markGate("lift", !state.fx);
        markGate("sat", !state.fx);
        markGate("blur", !state.fx);
        markUse("steps", state.rush === "steps", (state.rush === "steps"
            ? "Used. The arrows move this many slides from the current one."
            : "Not used. From and To are selected.") + " Up and Down step by 1, Shift by 10.");
        markUse("from", state.rush === "range", (state.rush === "range"
            ? "Used. The arrows ride from this slide to To."
            : "Not used. Steps is selected.") + " Up and Down step by 1, Shift by 10.");
        markUse("to", state.rush === "range", (state.rush === "range"
            ? "Used. The arrows ride from From to this slide."
            : "Not used. Steps is selected.") + " Up and Down step by 1, Shift by 10.");
    }

    function paintRadios() {
        var buttons = document.querySelectorAll(".radio[data-rush]");
        var i;
        var on;
        for (i = 0; i < buttons.length; i++) {
            on = state.run && buttons[i].getAttribute("data-rush") === state.rush;
            buttons[i].className = "radio" + (on ? " on" : "");
            buttons[i].disabled = !state.run;
            buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
        }
    }

    function paintToggle(id, on) {
        var button = document.getElementById(id);
        if (!button) return;
        button.className = "run-toggle" + (on ? " on" : "");
        button.setAttribute("aria-pressed", on ? "true" : "false");
    }

    function markGate(id, off) {
        var input = document.getElementById(id);
        var label = input && input.parentNode;
        if (!label) return;
        label.className = "gate" + (off ? " off" : "");
    }

    function markUse(id, live, tip) {
        var input = document.getElementById(id);
        if (!input) return;
        input.disabled = false;
        input.setAttribute("data-tip", tip);
        var pick = input.parentNode;
        var wide = "";
        var dim = !state.run ? " off" : (live ? "" : " idle");
        while (pick && String(pick.className || "").indexOf("pick") !== 0) pick = pick.parentNode;
        if (!pick) return;
        wide = pick.className.indexOf("wide") >= 0 ? " wide" : "";
        pick.className = "pick" + wide + dim;
    }

    function shownFx() {
        return state.fx
            ? { grow: state.grow, spread: state.spread, lift: state.lift, sat: state.sat, blur: state.blur }
            : { grow: 0, spread: 0, lift: 0, sat: 0, blur: 0 };
    }

    function labelSwipe() {
        var vertical = state.bend === "left" || state.bend === "right";
        var rush = state.run ? state.rush : "";
        var lo = Math.min(state.from, state.to);
        var hi = Math.max(state.from, state.to);
        var ranged = rush === "range";
        var counted = rush === "steps";
        var icons = {
            left: "M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z",
            right: "M4,11V13H16L10.5,18.5L11.92,19.92L19.84,12L11.92,4.08L10.5,5.5L16,11H4Z",
            up: "M13,20H11V8L5.5,13.5L4.08,12.08L12,4.16L19.92,12.08L18.5,13.5L13,8V20Z",
            down: "M11,4H13V16L18.5,10.5L19.92,11.92L12,19.84L4.08,11.92L5.5,10.5L11,16V4Z"
        };
        var labels = { left: "Left", right: "Right", up: "Up", down: "Down" };
        var backDir = vertical ? "up" : "left";
        var forwardDir = vertical ? "down" : "right";
        paintSwipe(document.getElementById("swipeBack"), icons[backDir], labels[backDir], ranged
            ? "From the playhead, key slides " + lo + " to " + hi + ". Stops at the last real slide."
            : (counted
                ? "From the current slide, move " + state.steps + " slides this way."
                : (vertical
                    ? "From the playhead, move one step up after the hold."
                    : "From the playhead, move one step to the left after the hold.")));
        paintSwipe(document.getElementById("swipe"), icons[forwardDir], labels[forwardDir], ranged
            ? "From the playhead, key slides " + hi + " to " + lo + ". Stops at the last real slide."
            : (counted
                ? "From the current slide, move " + state.steps + " slides this way."
                : (vertical
                    ? "From the playhead, move one step down after the hold."
                    : "From the playhead, move one step to the right after the hold.")));
    }

    function paintSwipe(button, path, label, tip) {
        var node = button && button.querySelector("path");
        if (node) node.setAttribute("d", path);
        if (!button) return;
        button.setAttribute("aria-label", label);
        button.setAttribute("data-tip", tip);
    }

    function markSeg(sel, attr, value) {
        var buttons = document.querySelectorAll(sel + " button");
        var i;
        for (i = 0; i < buttons.length; i++) {
            buttons[i].className = buttons[i].getAttribute("data-" + attr) === value
                ? buttons[i].className.replace(/\bon\b/, "").replace(/\s+/g, " ").trim() + " on"
                : buttons[i].className.replace(/\bon\b/, "").replace(/\s+/g, " ").trim();
        }
    }

    function payload() {
        return {
            radius: state.radius,
            span: state.span,
            scroll: state.scroll,
            tilt: state.tilt,
            depth: state.depth,
            grow: shownFx().grow,
            spread: shownFx().spread,
            lift: shownFx().lift,
            sat: shownFx().sat,
            blur: shownFx().blur,
            lag: state.lag,
            fade: state.fade,
            z: state.z,
            back: state.back,
            turnX: state.turnX,
            turnY: state.turnY,
            solid: state.solid,
            play: state.play,
            outline: state.outline,
            outlineW: state.outlineW,
            outlineColor: state.outlineColor,
            glow: state.glow,
            glowRadius: state.glowRadius,
            glowExposure: state.glowExposure,
            bend: state.bend,
            ext: extPath
        };
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.title = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function markDot(ok) {
        dot.className = "dot" + (ok ? " on" : " bad");
        dot.title = ok ? "Connected" : "Not connected";
    }

    function buttons() {
        if (placeBtn) placeBtn.disabled = busy || !inHost || !live.hasComp || live.selected < 1;
        if (addBtn) addBtn.disabled = busy || !inHost || !live.hasRig;
        if (subBtn) subBtn.disabled = busy || !inHost || !live.hasRig;
        if (removeBtn) removeBtn.disabled = busy || !inHost || !live.hasRig;
        if (earlierBtn) earlierBtn.disabled = busy || !inHost || !live.hasRig;
        if (laterBtn) laterBtn.disabled = busy || !inHost || !live.hasRig;
        var linkBtn = document.getElementById("linkFx");
        var sidesBtn = document.getElementById("linkSides");
        var swipe = document.getElementById("swipe");
        var swipeBack = document.getElementById("swipeBack");
        if (linkBtn) linkBtn.disabled = busy || !inHost || !live.hasRig;
        if (sidesBtn) sidesBtn.disabled = busy || !inHost || !live.hasRig;
        if (swipe) swipe.disabled = busy || !inHost || !live.hasRig;
        if (swipeBack) swipeBack.disabled = busy || !inHost || !live.hasRig;
    }

    function subtitle() {
        if (!inHost) {
            sub.textContent = "preview";
            return;
        }
        if (!live.hasComp) {
            sub.textContent = "no comp";
            return;
        }
        var bits = [];
        if (live.selected) bits.push(live.selected + (live.selected === 1 ? " selected" : " selected"));
        else bits.push("nothing selected");
        if (live.comp) bits.push(live.comp);
        sub.textContent = bits.join(" · ");
    }

    function draw() {
        var count = live.rigged || live.count || live.selected || 5;
        if (count < 1) count = 5;
        if (count > 24) count = 24;
        var reach = Math.max(Math.abs(state.span), 8);
        var margin = Math.max(reach * 0.12, 8);
        var a0 = -(reach + margin);
        var a1 = reach + margin;
        var i;
        var ang;
        var pt;
        var slides = [];
        var samples = [];
        for (i = 0; i <= 56; i++) {
            ang = a0 + (a1 - a0) * i / 56;
            samples.push(sliderPoint(state.bend, state.radius, ang));
        }
        var fx = shownFx();
        for (i = 0; i < count; i++) {
            ang = sliderAngle(i, count, state.span, state.scroll, 0);
            var placed = sliderSpreadAngle(ang, state.span, count, fx.spread);
            var lift = sliderLift(state.bend, state.radius, placed, ang, state.span, fx.lift, count);
            pt = sliderPoint(state.bend, state.radius, placed);
            slides.push({
                x: pt.x + lift.x,
                y: pt.y + lift.y,
                rot: pt.rot * (state.tilt / 100),
                k: sliderScale(state.depth, ang, state.span, fx.grow, count),
                ang: ang
            });
        }
        var minX = 1e9;
        var minY = 1e9;
        var maxX = -1e9;
        var maxY = -1e9;
        for (i = 0; i < samples.length; i++) {
            pt = samples[i];
            if (pt.x < minX) minX = pt.x;
            if (pt.y < minY) minY = pt.y;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.y > maxY) maxY = pt.y;
        }
        var spanX = Math.max(1, maxX - minX);
        var spanY = Math.max(1, maxY - minY);
        var cardW = Math.max(spanX, spanY) * 0.09;
        var cardH = cardW * 1.35;
        var reach = Math.sqrt(cardW * cardW + cardH * cardH);
        minX -= reach;
        maxX += reach;
        minY -= reach;
        maxY += reach;
        board.setAttribute("viewBox", minX + " " + minY + " " + (maxX - minX) + " " + (maxY - minY));
        var d = "";
        for (i = 0; i < samples.length; i++) {
            d += (i ? "L" : "M") + samples[i].x.toFixed(2) + " " + samples[i].y.toFixed(2);
        }
        var stroke = Math.max(spanX, spanY) * 0.012;
        var front = 0;
        for (i = 1; i < slides.length; i++) {
            if (Math.abs(slides[i].ang) < Math.abs(slides[front].ang)) front = i;
        }
        var paint = slides.slice().sort(function (a, b) { return Math.abs(b.ang) - Math.abs(a.ang); });
        var html = '<path d="' + d + '" fill="none" stroke="#3a3a3a" stroke-width="' + stroke + '" stroke-linecap="round"/>';
        for (i = 0; i < paint.length; i++) {
            pt = paint[i];
            var w = cardW * pt.k;
            var h = cardH * pt.k;
            var frontCard = pt === slides[front];
            html += '<rect x="' + (pt.x - w / 2) + '" y="' + (pt.y - h / 2) + '" width="' + w + '" height="' + h
                + '" rx="' + (Math.min(w, h) * 0.14) + '" fill="' + (frontCard ? "#d7e8ff" : "#8c8c8c")
                + '" transform="rotate(' + pt.rot.toFixed(2) + " " + pt.x.toFixed(2) + " " + pt.y.toFixed(2) + ')"/>';
        }
        board.innerHTML = html;
    }

    function refresh() {
        subtitle();
        buttons();
        renderLinks();
        draw();
    }

    function frameField(kind, value) {
        var spec = FIELDS[kind];
        return clamp(Math.round(value), spec.min, spec.max, spec.fallback);
    }

    function syncTiming(info) {
        var fps = Number(info.fps);
        var focus;
        var ratio;
        var next;
        var changed = false;
        var fpsChanged;
        if (!(fps > 0)) return false;
        focus = focusedId();
        fpsChanged = state.fps > 0 && Math.abs(fps - state.fps) > 0.01;
        ratio = state.fps > 0 ? fps / state.fps : 1;
        if (state.rush !== "steps" && info.holdFrames != null && !holdLocal && focus !== "hold" && !held("hold")) {
            next = frameField("hold", info.holdFrames);
            if (state.hold !== next) { state.hold = next; changed = true; }
        } else if (state.rush !== "steps" && fpsChanged && focus !== "hold" && !held("hold")) {
            next = frameField("hold", state.hold * ratio);
            if (state.hold !== next) { state.hold = next; changed = true; }
            holdLocal = false;
        }
        if (info.moveFrames != null && !moveLocal && focus !== "move" && !held("move")) {
            next = frameField("move", info.moveFrames);
            if (state.move !== next) { state.move = next; changed = true; }
        } else if (fpsChanged && focus !== "move" && !held("move")) {
            next = frameField("move", state.move * ratio);
            if (state.move !== next) { state.move = next; changed = true; }
            moveLocal = false;
        }
        if (state.fps !== fps) {
            state.fps = fps;
            changed = true;
        }
        return changed;
    }

    function pull(info) {
        if (!info) return;
        live.hasComp = !!info.hasComp;
        live.comp = info.comp || "";
        live.selected = info.selected || 0;
        live.rigged = info.rigged || 0;
        live.hasRig = !!info.hasRig;
        live.count = info.count || info.rigged || 0;
        live.links = info.hasRig && info.links ? info.links : [];
        if (!info.hasRig) fxHold = false;
        if (info.hasRig) {
            var focus = focusedId();
            var changed = false;
            function take(key, value) {
                if (value == null || key === focus || held(key)) return;
                if (state[key] === value) return;
                state[key] = value;
                changed = true;
            }
            take("radius", info.radius);
            take("span", info.span);
            take("scroll", info.scroll);
            take("tilt", info.tilt);
            take("depth", info.depth);
            if (info.solid === true || info.solid === false) {
                if (state.solid !== info.solid) {
                    state.solid = info.solid === true;
                    changed = true;
                }
            }
            if (info.play === true || info.play === false) {
                if (state.play !== info.play) {
                    state.play = info.play === true;
                    changed = true;
                }
            }
            if (state.solid) {
                take("z", info.z);
                take("back", info.back);
                take("turnX", info.turnX);
                take("turnY", info.turnY);
            }
            if (info.outline === true || info.outline === false) {
                if (state.outline !== (info.outline === true)) {
                    state.outline = info.outline === true;
                    changed = true;
                }
            }
            if (info.glow === true || info.glow === false) {
                if (state.glow !== (info.glow === true)) {
                    state.glow = info.glow === true;
                    changed = true;
                }
            }
            take("glowRadius", info.glowRadius);
            take("glowExposure", info.glowExposure);
            if (state.outline) {
                take("outlineW", info.outlineW);
                if (info.outlineColor) {
                    var hex = String(info.outlineColor);
                    if (hex.charAt(0) !== "#") hex = "#" + hex;
                    if (hex !== state.outlineColor && focus !== "colorHex" && !colorDrag && !picking && Date.now() > colorHoldUntil && !held("outlineColor")) {
                        state.outlineColor = hex;
                        changed = true;
                    }
                }
            }
            if (state.fx) {
                take("grow", info.grow);
                take("spread", info.spread);
                take("lift", info.lift);
                take("sat", info.sat);
                take("blur", info.blur);
            } else {
                var liveFx = (info.grow || 0) !== 0 || (info.spread || 0) !== 0 || (info.lift || 0) !== 0 || (info.sat || 0) !== 0 || (info.blur || 0) !== 0;
                if (fxHold) {
                    if (!liveFx) fxHold = false;
                    else if (!held("grow") && !held("spread") && !held("lift") && !held("sat") && !held("blur")) pushCenter();
                } else if (liveFx && !held("grow") && !held("spread") && !held("lift") && !held("sat") && !held("blur")) {
                    state.fx = true;
                    changed = true;
                    take("grow", info.grow);
                    take("spread", info.spread);
                    take("lift", info.lift);
                    take("sat", info.sat);
                    take("blur", info.blur);
                }
            }
            take("lag", info.lag);
            if (state.play) take("fade", info.fade);
            if (Date.now() > bendHoldUntil) take("bend", info.bend);
            if (info.count >= 1 && focus !== "from" && focus !== "to" && !held("from") && !held("to")) {
                var nSlides = Math.round(info.count);
                var nextFrom = Math.max(1, Math.min(nSlides, state.from));
                var nextTo = Math.max(1, Math.min(nSlides, state.to));
                if (state.from !== nextFrom) { state.from = nextFrom; changed = true; }
                if (state.to !== nextTo) { state.to = nextTo; changed = true; }
            }
            if (syncTiming(info)) changed = true;
            if (changed) {
                fill(true);
                save();
            }
        } else if (syncTiming(info)) {
            fill(true);
            save();
        }
        refresh();
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                var out;
                try { out = JSON.parse(res); }
                catch (e) { out = { ok: false, error: String(res || "No answer from After Effects") }; }
                resolve(out);
            });
        });
    }

    function callAE(fn, body) {
        if (body === undefined) return evalAE(fn + "()");
        return evalAE(fn + "(" + JSON.stringify(JSON.stringify(body)) + ")");
    }

    function rememberExt() {
        try { extPath = String(cs.getSystemPath("extension") || "").replace(/\\/g, "/").replace(/\/+$/, ""); }
        catch (e) { extPath = ""; }
    }

    var booted = !inHost;
    var fxHold = false;

    function peek() {
        if (!inHost || busy) return;
        callAE("sliderPeek", { ext: extPath, span: state.span, bend: state.bend }).then(function (res) {
            booted = true;
            if (!res || res.ok === false) {
                markDot(false);
                if (res && res.error) setStatus(res.error, "bad");
                return;
            }
            markDot(true);
            pull(res);
        });
    }

    function focusedId() {
        var el = document.activeElement;
        if (!el || !el.tagName || el.tagName !== "INPUT") return "";
        return el.id || "";
    }

    function held(key) {
        return Object.prototype.hasOwnProperty.call(dirty, key) || Object.prototype.hasOwnProperty.call(sending, key);
    }

    function push(key) {
        if (!booted || silent || !inHost || !live.hasRig || busy || !key) return;
        dirty[key] = state[key];
        save();
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    }

    function flushPush() {
        var body = { ext: extPath };
        var key;
        var any = false;
        for (key in dirty) {
            if (!Object.prototype.hasOwnProperty.call(dirty, key)) continue;
            sending[key] = dirty[key];
            body[key] = dirty[key];
            any = true;
        }
        dirty = {};
        if (!any) return;
        callAE("sliderSet", body).then(function (res) {
            var sent;
            for (sent in body) {
                if (sent === "ext") continue;
                if (!Object.prototype.hasOwnProperty.call(dirty, sent)) delete sending[sent];
            }
            if (res && res.ok === false) setStatus(res.error || "Couldn't update the arc", "bad");
            else if (res && res.hasRig === false) setStatus(res.where ? "The circle is in " + res.where + ". Open that comp." : "Create the circle in this comp first.", "bad");
            else if (res && res.bend && body.bend) {
                state.bend = res.bend;
                bendHoldUntil = Date.now() + 800;
                fill();
                refresh();
            }
            if (Object.keys(dirty).length) flushPush();
        });
    }

    function readForm() {
        state.radius = readNum("radius");
        state.span = readNum("span");
        state.tilt = readNum("tilt");
        state.depth = readNum("depth");
        state.z = readNum("z");
        state.back = readNum("back");
        state.turnX = readNum("turnX");
        state.turnY = readNum("turnY");
        state.grow = readNum("grow");
        state.spread = readNum("spread");
        state.lift = readNum("lift");
        state.sat = readNum("sat");
        state.blur = readNum("blur");
        state.outlineW = readNum("outlineW");
        state.glowRadius = readNum("glowRadius");
        state.glowExposure = readNum("glowExposure");
        state.lag = readNum("lag");
        state.fade = readNum("fade");
        fill();
        save();
        refresh();
    }

    function onField(id) {
        if (silent) return;
        if (id === "hold" || id === "move" || id === "from" || id === "to" || id === "steps") {
            if (id === "from" || id === "to") state.rush = "range";
            else if (id === "steps") state.rush = "steps";
            if (id === "hold") holdLocal = true;
            if (id === "move") moveLocal = true;
            state[id] = readNum(id);
            fill();
            save();
            return;
        }
        readForm();
        if (!state.fx && (id === "grow" || id === "spread" || id === "lift" || id === "sat" || id === "blur")) return;
        if (!state.solid && (id === "z" || id === "back" || id === "turnX" || id === "turnY")) return;
        if (!state.play && id === "fade") return;
        if (!state.outline && (id === "outlineW" || id === "glowRadius" || id === "glowExposure")) return;
        if (!state.glow && (id === "glowRadius" || id === "glowExposure")) return;
        push(id);
    }

    if (load()) save();
    fill();
    refresh();
    rememberExt();

    var fieldIds = ["radius", "span", "tilt", "depth", "z", "back", "turnX", "turnY", "grow", "spread", "lift", "sat", "blur", "outlineW", "glowRadius", "glowExposure", "lag", "fade", "hold", "move", "from", "to", "steps"];
    fieldIds.forEach(function (id) {
        document.getElementById(id).addEventListener("change", function () { onField(id); });
        document.getElementById(id).addEventListener("keydown", function (event) {
            var spec;
            var dir;
            var step;
            if (event.key === "Enter") {
                event.target.blur();
                onField(id);
                return;
            }
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            spec = FIELDS[id];
            dir = event.key === "ArrowUp" ? 1 : -1;
            step = event.shiftKey ? 10 : 1;
            state[id] = clamp(roundTo(readNum(id) + dir * step, spec.digits), spec.min, spec.max, spec.fallback);
            if (id === "from" || id === "to") state.rush = "range";
            else if (id === "steps") state.rush = "steps";
            fill();
            save();
            if (id === "hold") holdLocal = true;
            if (id === "move") moveLocal = true;
            if (id === "hold" || id === "move" || id === "from" || id === "to" || id === "steps") return;
            if ((id === "z" || id === "back" || id === "turnX" || id === "turnY") && !state.solid) return;
            if (id === "fade" && !state.play) return;
            if ((id === "outlineW" || id === "glowRadius" || id === "glowExposure") && !state.outline) return;
            if ((id === "glowRadius" || id === "glowExposure") && !state.glow) return;
            if ((id === "grow" || id === "spread" || id === "lift" || id === "sat" || id === "blur") && !state.fx) return;
            push(id);
        });
    });

    Array.prototype.forEach.call(document.querySelectorAll(".step"), function (button) {
        button.addEventListener("click", function () {
            var name = button.getAttribute("data-step") || "scroll";
            var spec = FIELDS[name];
            if (!spec) return;
            var dir = parseFloat(button.getAttribute("data-dir"));
            if (isNaN(dir) || dir === 0) dir = 1;
            dir = dir < 0 ? -1 : 1;
            var base = dir > 0 ? Math.floor(state[name] + 1e-6) : Math.ceil(state[name] - 1e-6);
            state[name] = clamp(base + dir, spec.min, spec.max, spec.fallback);
            fill();
            save();
            refresh();
            push(name);
        });
    });

    Array.prototype.forEach.call(document.querySelectorAll("#bendSeg button"), function (button) {
        button.addEventListener("click", function () {
            var names = {
                hill: "middle on top of the circle",
                valley: "middle at the bottom",
                right: "middle on the right",
                left: "middle on the left"
            };
            state.bend = button.getAttribute("data-bend");
            bendHoldUntil = Date.now() + 2500;
            fill();
            save();
            refresh();
            push("bend");
            setStatus("Arc: " + (names[state.bend] || state.bend));
        });
    });

    function rushAfterCreate(baseMsg) {
        state.hold = readNum("hold");
        state.move = readNum("move");
        state.from = readNum("from");
        state.to = readNum("to");
        state.steps = readNum("steps");
        save();
        if (state.rush === "steps") {
            if (state.steps <= 1) {
                busy = false;
                setStatus(baseMsg, "ok");
                peek();
                return;
            }
            setStatus("Keying slides…");
            callAE("sliderRun", {
                ext: extPath,
                mode: "steps",
                dir: 1,
                steps: state.steps,
                frames: state.move,
                hold: state.hold
            }).then(function (res) {
                if (!res || res.ok === false) {
                    busy = false;
                    setStatus(baseMsg + " " + ((res && res.error) || "Couldn't key the run"), "bad");
                    buttons();
                    peek();
                    return;
                }
                finishRun(res, baseMsg);
            });
            return;
        }
        if (state.from === state.to) {
            busy = false;
            setStatus(baseMsg + " From and To are the same slide.", "bad");
            buttons();
            peek();
            return;
        }
        setStatus("Keying slides…");
        callAE("sliderRun", {
            ext: extPath,
            mode: "range",
            from: state.from,
            to: state.to,
            frames: state.move,
            hold: state.hold
        }).then(function (res) {
            if (!res || res.ok === false) {
                busy = false;
                setStatus(baseMsg + " " + ((res && res.error) || "Couldn't key the run"), "bad");
                buttons();
                peek();
                return;
            }
            finishRun(res, baseMsg);
        });
    }

    placeBtn.addEventListener("click", function () {
        if (placeBtn.disabled) return;
        readForm();
        busy = true;
        buttons();
        setStatus("Creating…");
        callAE("sliderApply", payload()).then(function (res) {
            if (!res || res.ok === false) {
                busy = false;
                setStatus((res && res.error) || "Couldn't place the slides", "bad");
                buttons();
                return;
            }
            if (res.span != null) state.span = res.span;
            if (res.scroll != null) state.scroll = res.scroll;
            fill();
            save();
            var msg = !res.added && !res.created
                ? "Already on the circle."
                : (res.appended
                    ? "Added " + res.added + ". The others stayed put."
                    : "Placed " + res.count + (res.count === 1 ? " slide." : " slides."));
            if (res.added || res.created) msg += " Middle is at the comp center.";
            if (res.skipped) msg += " Skipped " + res.skipped + ".";
            if (state.run) {
                rushAfterCreate(msg);
                return;
            }
            busy = false;
            setStatus(msg, "ok");
            peek();
        });
    });

    addBtn.addEventListener("click", function () {
        if (addBtn.disabled) return;
        busy = true;
        buttons();
        setStatus("Adding…");
        callAE("sliderAddOne", { ext: extPath }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't add a slide", "bad");
                buttons();
                return;
            }
            if (res.span != null) state.span = res.span;
            fill();
            save();
            setStatus("Added " + res.added + ". " + res.count + " slides now. Scroll keys were left as they are.", "ok");
            peek();
        });
    });

    subBtn.addEventListener("click", function () {
        if (subBtn.disabled) return;
        busy = true;
        buttons();
        setStatus("Removing…");
        callAE("sliderRemove", { ext: extPath }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't remove the slide", "bad");
                buttons();
                return;
            }
            if (res.span != null) state.span = res.span;
            if (res.scroll != null) state.scroll = res.scroll;
            fill();
            save();
            if (!res.count) {
                live.hasRig = false;
                live.rigged = 0;
            }
            var msg = "Removed " + res.removed + (res.removed === 1 ? " slide." : " slides.");
            if (res.count) msg += " " + res.count + " left.";
            else msg += " The circle is gone.";
            if (res.missed) msg += " " + res.missed + " had no saved original, so they stayed.";
            setStatus(msg, res.missed ? "bad" : "ok");
            refresh();
            peek();
        });
    });

    removeBtn.addEventListener("click", function () {
        if (removeBtn.disabled) return;
        busy = true;
        buttons();
        setStatus("Clearing…");
        callAE("sliderRelease", { ext: extPath }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't clear the circle", "bad");
                buttons();
                return;
            }
            if (res.cleared) {
                live.hasRig = false;
                live.rigged = 0;
            }
            var msg = res.missed
                ? "Cleared the circle. " + res.missed + " had no saved original, so only the rig came off."
                : "Cleared the circle. The slides are back to how they were.";
            setStatus(msg, res.missed ? "bad" : "ok");
            refresh();
            peek();
        });
    });

    function finishRun(res, prefix) {
        busy = false;
        if (!res || res.ok === false) {
            setStatus((prefix ? prefix + " " : "") + ((res && res.error) || "Couldn't key the run"), "bad");
            buttons();
            return;
        }
        state.scroll = res.scroll;
        fill();
        var text = "Keys from slide " + res.from + " to slide " + res.scroll + ". ";
        if (res.clamped) text += "Only " + res.count + " slides, so it stops at the edge. ";
        text += res.hold
            ? "Pause " + res.hold + " frames, then travel " + res.frames + " frames, on each step."
            : "Each step travels " + res.frames + " frames.";
        if (prefix) text = prefix + " " + text;
        setStatus(text, "ok");
        holdLocal = false;
        moveLocal = false;
        peek();
    }

    function swipe(dir) {
        if (!inHost || !live.hasRig || busy) return;
        state.hold = readNum("hold");
        state.move = readNum("move");
        state.from = readNum("from");
        state.to = readNum("to");
        state.steps = readNum("steps");
        save();
        busy = true;
        buttons();
        if (!state.run || state.rush === "steps") {
            if (!state.run || state.steps <= 1) {
                setStatus("Keying swipe…");
                callAE("sliderSwipe", { ext: extPath, dir: dir, frames: state.move, hold: state.hold }).then(function (res) {
                    busy = false;
                    if (!res || res.ok === false) {
                        setStatus((res && res.error) || "Couldn't key the move", "bad");
                        buttons();
                        return;
                    }
                    var vertical = state.bend === "left" || state.bend === "right";
                    var way = vertical ? (dir > 0 ? "up" : "down") : (dir > 0 ? "left" : "right");
                    var text = "From the playhead, slides move " + way + " over " + res.frames + " frames.";
                    if (res.hold) text = "Hold " + res.hold + " frames, then " + text.charAt(0).toLowerCase() + text.slice(1);
                    setStatus(text, "ok");
                    holdLocal = false;
                    moveLocal = false;
                    peek();
                });
                return;
            }
            setStatus("Keying slides…");
            callAE("sliderRun", {
                ext: extPath,
                mode: "steps",
                dir: dir,
                steps: state.steps,
                frames: state.move,
                hold: state.hold
            }).then(finishRun);
            return;
        }
        var lo = Math.min(state.from, state.to);
        var hi = Math.max(state.from, state.to);
        if (lo === hi) {
            busy = false;
            buttons();
            setStatus("From and To are the same slide.", "bad");
            return;
        }
        setStatus("Keying slides…");
        callAE("sliderRun", {
            ext: extPath,
            mode: "range",
            from: dir > 0 ? lo : hi,
            to: dir > 0 ? hi : lo,
            frames: state.move,
            hold: state.hold
        }).then(finishRun);
    }

    function pushCenter() {
        var fx = shownFx();
        if (!booted || !inHost || !live.hasRig || busy) return;
        dirty.grow = fx.grow;
        dirty.spread = fx.spread;
        dirty.lift = fx.lift;
        dirty.sat = fx.sat;
        dirty.blur = fx.blur;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    }

    document.getElementById("outlineToggle").addEventListener("click", function () {
        state.outline = !state.outline;
        if (state.outline && state.outlineW <= 0) state.outlineW = 8;
        fill();
        save();
        if (!booted || !inHost || !live.hasRig || busy) return;
        dirty.outline = state.outline;
        dirty.outlineW = state.outlineW;
        dirty.outlineColor = state.outlineColor;
        if (state.outline) {
            dirty.glow = state.glow;
            if (state.glow) {
                dirty.glowRadius = state.glowRadius;
                dirty.glowExposure = state.glowExposure;
            }
        }
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    });

    document.getElementById("outlineColor").addEventListener("click", function () {
        if (!state.outline) return;
        if (document.getElementById("colorPop").hasAttribute("hidden")) openColorPop();
        else closeColorPop();
    });

    document.getElementById("glowToggle").addEventListener("click", function () {
        if (!state.outline) return;
        state.glow = !state.glow;
        fill();
        save();
        if (!booted || !inHost || !live.hasRig || busy) return;
        dirty.glow = state.glow;
        if (state.glow) {
            dirty.glowRadius = state.glowRadius;
            dirty.glowExposure = state.glowExposure;
        }
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    });

    document.getElementById("solidToggle").addEventListener("click", function () {
        state.solid = !state.solid;
        fill();
        save();
        if (!booted || !inHost || !live.hasRig || busy) return;
        dirty.solid = state.solid;
        dirty.z = state.z;
        dirty.back = state.back;
        dirty.turnX = state.turnX;
        dirty.turnY = state.turnY;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    });

    document.getElementById("playToggle").addEventListener("click", function () {
        state.play = !state.play;
        fill();
        save();
        if (!booted || !inHost || !live.hasRig || busy) return;
        dirty.play = state.play;
        if (state.play) dirty.fade = state.fade;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    });

    document.getElementById("runToggle").addEventListener("click", function () {
        state.run = !state.run;
        fill();
        save();
    });

    document.getElementById("keep").addEventListener("click", function () {
        var ids = ["radius", "span", "tilt", "depth", "z", "back", "turnX", "turnY", "grow", "spread", "lift", "sat", "blur", "outlineW", "glowRadius", "glowExposure", "lag", "fade", "hold", "move", "from", "to", "steps"];
        var i;
        for (i = 0; i < ids.length; i++) state[ids[i]] = readNum(ids[i]);
        fill();
        save();
        if (writeDefaults(snapshot())) setStatus("Saved. These values come back after a restart.", "ok");
        else setStatus("Couldn't save the defaults.", "bad");
    });

    Array.prototype.forEach.call(document.querySelectorAll(".radio[data-rush]"), function (button) {
        button.addEventListener("click", function (event) {
            event.preventDefault();
            if (!state.run) return;
            state.rush = button.getAttribute("data-rush") || "steps";
            fill();
            save();
        });
    });

    function esc(text) {
        return String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    }

    function renderLinks() {
        var box = document.getElementById("fxChips");
        var html = "";
        var i;
        var link;
        var label;
        if (!box) return;
        if (!live.links.length) {
            box.className = "fx-chips off";
            box.innerHTML = '<span class="empty">None</span>';
            return;
        }
        box.className = "fx-chips";
        for (i = 0; i < live.links.length; i++) {
            link = live.links[i] || {};
            label = link.prop && link.prop !== link.name ? link.name + " · " + link.prop : (link.name || "Effect");
            if (link.mode === "sides") label += " · sides";
            html += '<span class="fx-chip"><span>' + esc(label) + '</span><button type="button" data-name="' + esc(link.name) + '" data-prop="' + esc(link.prop) + '" aria-label="Remove ' + esc(label) + '">×</button></span>';
        }
        box.innerHTML = html;
    }

    function linkEffect(mode) {
        var button = document.getElementById(mode === "sides" ? "linkSides" : "linkFx");
        if (!button || button.disabled) return;
        busy = true;
        buttons();
        setStatus("Adding the effect…");
        callAE("sliderLink", { ext: extPath, mode: mode }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't add the effect", "bad");
                buttons();
                return;
            }
            setStatus(mode === "sides"
                ? res.name + " stays off the center slide. The others keep it."
                : res.name + " follows the center slide. The other slides let it go.", "ok");
            peek();
        });
    }

    function unlinkEffect(name, prop) {
        if (!inHost || !live.hasRig || busy) return;
        busy = true;
        buttons();
        setStatus("Removing the effect…");
        callAE("sliderUnlink", { ext: extPath, name: name, prop: prop }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't remove the effect", "bad");
                buttons();
                return;
            }
            setStatus("Removed " + (res.name || "the effect") + " from the slides.", "ok");
            peek();
        });
    }

    document.getElementById("fxToggle").addEventListener("click", function () {
        state.fx = !state.fx;
        fxHold = !state.fx;
        fill();
        save();
        refresh();
        pushCenter();
    });

    document.getElementById("linkFx").addEventListener("click", function () { linkEffect("center"); });
    document.getElementById("linkSides").addEventListener("click", function () { linkEffect("sides"); });
    document.getElementById("fxChips").addEventListener("click", function (event) {
        var node = event.target;
        while (node && node.id !== "fxChips") {
            if (node.tagName === "BUTTON") {
                unlinkEffect(node.getAttribute("data-name"), node.getAttribute("data-prop"));
                return;
            }
            node = node.parentNode;
        }
    });

    function moveSlides(dir) {
        var button = dir < 0 ? earlierBtn : laterBtn;
        if (!button || button.disabled) return;
        busy = true;
        buttons();
        setStatus(dir < 0 ? "Moving earlier…" : "Moving later…");
        callAE("sliderOrder", { ext: extPath, dir: dir }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't move the slides", "bad");
                buttons();
                return;
            }
            setStatus(dir < 0
                ? "Moved earlier. Scroll keys still point at the same places in the chain."
                : "Moved later. Scroll keys still point at the same places in the chain.", "ok");
            peek();
        });
    }

    if (earlierBtn) earlierBtn.addEventListener("click", function () { moveSlides(-1); });
    if (laterBtn) laterBtn.addEventListener("click", function () { moveSlides(1); });

    document.getElementById("swipe").addEventListener("click", function () { swipe(-1); });
    document.getElementById("swipeBack").addEventListener("click", function () { swipe(1); });

    document.getElementById("reload").addEventListener("click", function () {
        window.location.reload();
    });

    var tipTimer = 0;
    var tipNode = null;

    function tipHost(node) {
        while (node && node !== document.body) {
            if (node.getAttribute && node.getAttribute("data-tip")) return node;
            node = node.parentNode;
        }
        return null;
    }

    document.addEventListener("mouseover", function (event) {
        var host = tipHost(event.target);
        if (host && host === tipNode) return;
        clearTimeout(tipTimer);
        tip.hidden = true;
        tipNode = host;
        if (!host) return;
        var text = host.getAttribute("data-tip");
        var x = event.clientX + 10;
        var y = event.clientY + 14;
        tipTimer = setTimeout(function () {
            if (tipNode !== host) return;
            tip.textContent = text;
            if (x + 200 > window.innerWidth) x = Math.max(8, window.innerWidth - 210);
            if (y + 48 > window.innerHeight) y = Math.max(8, event.clientY - 40);
            tip.style.left = x + "px";
            tip.style.top = y + "px";
            tip.hidden = false;
        }, 600);
    });
    document.addEventListener("mouseout", function (event) {
        if (tipNode && event.relatedTarget && tipNode.contains(event.relatedTarget)) return;
        clearTimeout(tipTimer);
        tip.hidden = true;
        tipNode = null;
    });

    function hexByte(v) {
        var s = Math.round(Math.max(0, Math.min(255, v))).toString(16);
        return s.length < 2 ? "0" + s : s;
    }

    function hexToRgb(hex) {
        var s = String(hex || "").replace("#", "");
        var n;
        if (s.length < 6) s = "ffffff";
        n = parseInt(s.substring(0, 6), 16);
        if (isNaN(n)) n = 0xffffff;
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    function hsvToHex(h, s, v) {
        var c = v * s;
        var x = c * (1 - Math.abs((h / 60) % 2 - 1));
        var m = v - c;
        var r = 0;
        var g = 0;
        var b = 0;
        if (h < 60) { r = c; g = x; }
        else if (h < 120) { r = x; g = c; }
        else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; }
        else if (h < 300) { r = x; b = c; }
        else { r = c; b = x; }
        return "#" + hexByte((r + m) * 255) + hexByte((g + m) * 255) + hexByte((b + m) * 255);
    }

    function rgbToHsv(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;
        var max = Math.max(r, g, b);
        var min = Math.min(r, g, b);
        var d = max - min;
        var h = 0;
        if (d > 0) {
            if (max === r) h = ((g - b) / d) % 6;
            else if (max === g) h = (b - r) / d + 2;
            else h = (r - g) / d + 4;
            h *= 60;
            if (h < 0) h += 360;
        }
        return { h: h, s: max === 0 ? 0 : d / max, v: max };
    }

    function paintSwatch() {
        var el = document.getElementById("outlineColor");
        var pop = document.getElementById("colorPop");
        if (el) el.style.background = state.outlineColor || "#ffffff";
        if (pop && !pop.hasAttribute("hidden")) paintColorPop();
    }

    function paintColorPop() {
        var rgb = hexToRgb(state.outlineColor);
        var sv = document.getElementById("colorSv");
        var dot = document.getElementById("colorDot");
        var hue = document.getElementById("colorHue");
        var hex = document.getElementById("colorHex");
        if (!colorDrag) hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        sv.style.background = "linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, hsl(" + Math.round(hsv.h) + ",100%,50%))";
        dot.style.left = (hsv.s * 100) + "%";
        dot.style.top = ((1 - hsv.v) * 100) + "%";
        if (document.activeElement !== hue) hue.value = String(Math.round(hsv.h));
        if (document.activeElement !== hex) hex.value = state.outlineColor || "#ffffff";
    }

    function placeColorPop() {
        var sw = document.getElementById("outlineColor");
        var pop = document.getElementById("colorPop");
        var rect = sw.getBoundingClientRect();
        var left = rect.right - 168;
        var top = rect.bottom + 6;
        if (left < 8) left = 8;
        if (top + 180 > window.innerHeight) top = Math.max(8, rect.top - 180);
        pop.style.left = left + "px";
        pop.style.top = top + "px";
    }

    function openColorPop() {
        var rgb = hexToRgb(state.outlineColor);
        var pop = document.getElementById("colorPop");
        hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        pop.removeAttribute("hidden");
        placeColorPop();
        paintColorPop();
    }

    function closeColorPop() {
        var pop = document.getElementById("colorPop");
        if (pop) pop.setAttribute("hidden", "");
        colorDrag = false;
    }

    function useColor(hex) {
        state.outlineColor = hex;
        paintSwatch();
        save();
        if (!state.outline || !booted || !inHost || !live.hasRig || busy) return;
        dirty.outlineColor = hex;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    }

    function pickSv(event) {
        var box = document.getElementById("colorSv");
        var rect = box.getBoundingClientRect();
        var s = (event.clientX - rect.left) / Math.max(rect.width, 1);
        var v = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1);
        hsv.s = Math.max(0, Math.min(1, s));
        hsv.v = Math.max(0, Math.min(1, v));
        colorDrag = true;
        useColor(hsvToHex(hsv.h, hsv.s, hsv.v));
    }

    document.getElementById("colorSv").addEventListener("mousedown", function (event) {
        event.preventDefault();
        pickSv(event);
    });
    document.addEventListener("mousemove", function (event) {
        if (!colorDrag) return;
        pickSv(event);
    });
    document.addEventListener("mouseup", function () {
        colorDrag = false;
    });
    document.getElementById("colorHue").addEventListener("input", function () {
        hsv.h = Number(this.value) || 0;
        colorDrag = true;
        useColor(hsvToHex(hsv.h, hsv.s, hsv.v));
        colorDrag = false;
    });
    var picking = false;
    var colorHoldUntil = 0;
    document.getElementById("colorPick").addEventListener("click", function () {
        var req = (typeof window !== "undefined" && window.cep_node && window.cep_node.require) || (typeof require === "function" ? require : null);
        var root;
        var script;
        var fs;
        var cp;
        if (picking) return;
        rememberExt();
        root = extPath;
        script = root ? (root + "/host/sample-color.swift") : "";
        if (req && script) {
            try {
                fs = req("fs");
                cp = req("child_process");
            } catch (eReq) {
                fs = null;
                cp = null;
            }
        }
        if (cp && fs && fs.existsSync(script) && fs.existsSync("/usr/bin/swift")) {
        picking = true;
        setStatus("Click a color on screen.");
        cp.execFile("/usr/bin/swift", [script], { timeout: 120000 }, function (err, stdout) {
            var hex = String(stdout || "").trim().split(/\s+/).pop();
            var rgb;
            picking = false;
            if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
                rgb = hexToRgb(hex);
                hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
                colorHoldUntil = Date.now() + 1500;
                colorDrag = true;
                useColor(hex.toLowerCase());
                colorDrag = false;
                setStatus("");
                return;
            }
            if (err && Number(err.code) === 2) {
                setStatus("");
                return;
            }
            setStatus("Couldn't pick a color.", "bad");
        });
            return;
        }
        if (!script) {
            setStatus("Missing the color sampler.", "bad");
            return;
        }
        picking = true;
        setStatus("Click a color on screen.");
        callAE("sliderPickScreen", { ext: extPath }).then(function (res) {
            var hex = res && res.color ? String(res.color) : "";
            var rgb;
            picking = false;
            if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
                rgb = hexToRgb(hex);
                hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
                colorHoldUntil = Date.now() + 1500;
                colorDrag = true;
                useColor(hex.toLowerCase());
                colorDrag = false;
                setStatus("");
                return;
            }
            if (res && res.cancel) {
                setStatus("");
                return;
            }
            setStatus((res && res.error) || "Couldn't pick a color.", "bad");
        });
    });
    document.getElementById("colorHex").addEventListener("input", function () {
        var text = String(this.value || "").trim();
        if (text.charAt(0) !== "#") text = "#" + text;
        if (!/^#[0-9a-fA-F]{6}$/.test(text)) return;
        hsv = rgbToHsv(hexToRgb(text).r, hexToRgb(text).g, hexToRgb(text).b);
        colorDrag = true;
        useColor(text.toLowerCase());
        colorDrag = false;
    });
    document.addEventListener("mousedown", function (event) {
        var pop = document.getElementById("colorPop");
        if (!pop || pop.hasAttribute("hidden")) return;
        if (pop.contains(event.target) || event.target.id === "outlineColor" || event.target.id === "colorPick") return;
        closeColorPop();
    });

    if (inHost) {
        markDot(false);
        var boot = extPath
            ? "try { $.evalFile(" + JSON.stringify(extPath + "/host/index.jsx") + "); if (!SLIDER_ROOT) SLIDER_ROOT = new File(" + JSON.stringify(extPath) + ").fsName; 'ok' } catch (e) { 'err:' + e.toString() }"
            : "'err:no path'";
        cs.evalScript(boot, function () {
            cs.evalScript("sliderPlant()", function () {
                peek();
                setInterval(peek, 400);
            });
        });
    } else {
        sub.textContent = "preview";
        setStatus("Open this panel in After Effects.");
    }
})();
