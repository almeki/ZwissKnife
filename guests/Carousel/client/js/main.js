(function () {
    var STORE = "zwissknife.carousel.v1";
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
    var tip = document.getElementById("tip");

    var FIELDS = {
        radius: { min: 0, max: 20000, fallback: 150, digits: 1 },
        depth: { min: 0, max: 20000, fallback: 0, digits: 1 },
        pull: { min: -8000, max: 8000, fallback: 50, digits: 1 },
        turn: { min: -180, max: 180, fallback: 0, digits: 1 },
        grow: { min: 0, max: 200, fallback: 30, digits: 1 },
        opacity: { min: 0, max: 100, fallback: 100, digits: 1 },
        visible: { min: 1, max: 24, fallback: 3, digits: 0 },
        lag: { min: 0, max: 60, fallback: 0, digits: 1 },
        scroll: { min: -10000, max: 10000, fallback: 1, digits: 3 },
        hold: { min: 0, max: 900, fallback: 0, digits: 0 },
        move: { min: 1, max: 900, fallback: 24, digits: 0 },
        fade: { min: 0, max: 900, fallback: 10, digits: 0 },
        sat: { min: -100, max: 100, fallback: 0, digits: 1 },
        blur: { min: 0, max: 100, fallback: 0, digits: 1 }
    };

    var state = {
        radius: 150,
        depth: 0,
        pull: 50,
        turn: 0,
        grow: 30,
        opacity: 100,
        visible: 3,
        lag: 0,
        scroll: 1,
        hold: 0,
        move: 24,
        fade: 10,
        sat: 0,
        blur: 0,
        play: true,
        reset: true,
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
        count: 0
    };

    var busy = false;
    var peeking = false;
    var silent = false;
    var pushTimer = 0;
    var dirty = {};
    var sending = {};
    var extPath = "";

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
        return base ? base + "/ZwissKnife/data/carousel/defaults.json" : "";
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
        if (saved.opacity == null && saved.dim != null) {
            state.opacity = clamp(100 - saved.dim, FIELDS.opacity.min, FIELDS.opacity.max, FIELDS.opacity.fallback);
        }
        if (saved.fps > 0) state.fps = saved.fps;
        if (saved.play === true || saved.play === false) state.play = saved.play === true;
        if (saved.reset === true || saved.reset === false) state.reset = saved.reset === true;
        return true;
    }

    function snapshot() {
        return {
            radius: state.radius,
            depth: state.depth,
            pull: state.pull,
            turn: state.turn,
            grow: state.grow,
            opacity: state.opacity,
            visible: state.visible,
            lag: state.lag,
            hold: state.hold,
            move: state.move,
            fade: state.fade,
            sat: state.sat,
            blur: state.blur,
            play: state.play,
            reset: state.reset,
            fps: state.fps
        };
    }

    function load() {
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
        } catch (e) {}
        return false;
    }

    function save() {
        try {
            var data = snapshot();
            data.scroll = state.scroll;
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
        put("depth", state.depth, keepFocus);
        put("pull", state.pull, keepFocus);
        put("turn", state.turn, keepFocus);
        put("grow", state.grow, keepFocus);
        put("opacity", state.opacity, keepFocus);
        put("visible", state.visible, keepFocus);
        put("lag", state.lag, keepFocus);
        put("scroll", state.scroll, keepFocus);
        put("hold", state.hold, keepFocus);
        put("move", state.move, keepFocus);
        put("fade", state.fade, keepFocus);
        put("sat", state.sat, keepFocus);
        put("blur", state.blur, keepFocus);
        paintToggle("playToggle", state.play);
        paintToggle("resetToggle", state.reset);
        document.getElementById("resetToggle").classList.toggle("off", !state.play);
        markGate("fade", !state.play);
        silent = false;
    }

    function payload() {
        return {
            radius: state.radius,
            depth: state.depth,
            pull: state.pull,
            turn: state.turn,
            grow: state.grow,
            opacity: state.opacity,
            visible: state.visible,
            lag: state.lag,
            scroll: state.scroll,
            sat: state.sat,
            blur: state.blur,
            ext: extPath
        };
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.title = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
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

    function markDot(ok) {
        dot.className = "dot" + (ok ? " on" : " bad");
        dot.title = ok ? "Connected" : "Not connected";
    }

    function buttons() {
        if (placeBtn) placeBtn.disabled = busy || !inHost || !live.hasComp || live.selected < 1;
        if (addBtn) addBtn.disabled = busy || !inHost || !live.hasRig;
        if (subBtn) subBtn.disabled = busy || !inHost || !live.hasRig;
        if (removeBtn) removeBtn.disabled = busy || !inHost || !live.hasRig;
        var swipe = document.getElementById("swipe");
        var swipeBack = document.getElementById("swipeBack");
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
        if (live.hasRig && live.count) {
            bits.push("card " + Math.round(state.scroll) + " of " + live.count);
        } else if (live.selected) {
            bits.push(live.selected + (live.selected === 1 ? " selected" : " selected"));
        } else bits.push("nothing selected");
        if (live.comp) bits.push(live.comp);
        sub.textContent = bits.join(" · ");
    }

    function projectCard(pt) {
        var f = 520;
        var s = f / (f + Math.max(-200, pt.z));
        return {
            x: pt.x * s,
            y: 8 * (1 - s),
            z: pt.z,
            k: s * carouselScale(state.grow, pt.hero),
            rot: (pt.x < -0.001 ? -1 : (pt.x > 0.001 ? 1 : 0)) * (1 - pt.hero) * state.turn,
            hero: pt.hero,
            alpha: carouselBackOpacity(state.opacity, pt.hero) * (pt.show == null ? 1 : pt.show)
        };
    }

    function draw() {
        var count = live.selected || live.count || live.rigged || 5;
        if (count < 1) count = 5;
        if (count > 16) count = 16;
        var i;
        var pt;
        var slides = [];
        if (typeof carouselPoint !== "function") return;
        for (i = 0; i < count; i++) {
            try {
                pt = carouselPoint(i, count, state.scroll, state.radius, state.depth, state.pull, state.visible);
            } catch (ePt) {
                continue;
            }
            if (pt.show < 0.02) continue;
            slides.push(projectCard(pt));
        }
        var paint = slides.slice().sort(function (a, b) { return b.z - a.z; });
        var span = Math.max(state.radius * 1.2, 80);
        var cardW = span * 0.42;
        var cardH = cardW * 1.45;
        var html = "";
        var w;
        var h;
        var fillCol;
        for (i = 0; i < paint.length; i++) {
            pt = paint[i];
            w = cardW * pt.k;
            h = cardH * pt.k;
            fillCol = pt.hero > 0.55 ? "#d7e8ff" : "#8c8c8c";
            html += '<rect x="' + (pt.x - w / 2) + '" y="' + (pt.y - h / 2) + '" width="' + w + '" height="' + h
                + '" rx="' + (Math.min(w, h) * 0.12) + '" fill="' + fillCol + '" opacity="' + Math.max(0.18, pt.alpha).toFixed(2)
                + '" transform="rotate(' + pt.rot.toFixed(2) + " " + pt.x.toFixed(2) + " " + pt.y.toFixed(2) + ')"/>';
        }
        var minX = -span;
        var maxX = span;
        var minY = -cardH * 0.9;
        var maxY = cardH * 0.9;
        board.setAttribute("viewBox", minX + " " + minY + " " + (maxX - minX) + " " + (maxY - minY));
        board.innerHTML = html;
    }

    function refresh() {
        subtitle();
        buttons();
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
        if (info.holdFrames != null && !holdLocal && focus !== "hold" && !held("hold")) {
            next = frameField("hold", info.holdFrames);
            if (state.hold !== next) { state.hold = next; changed = true; }
        } else if (fpsChanged && focus !== "hold" && !held("hold")) {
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
            take("depth", info.depth);
            take("pull", info.pull);
            take("turn", info.turn);
            take("grow", info.grow);
            take("opacity", info.opacity);
            take("visible", info.visible);
            take("lag", info.lag);
            take("scroll", info.scroll);
            take("fade", info.fade);
            take("sat", info.sat);
            take("blur", info.blur);
            if (info.play === true || info.play === false) {
                if (state.play !== (info.play === true)) {
                    state.play = info.play === true;
                    changed = true;
                }
            }
            if (info.reset === true || info.reset === false) {
                if (state.reset !== (info.reset === true)) {
                    state.reset = info.reset === true;
                    changed = true;
                }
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

    function peek() {
        if (!inHost || busy || peeking) return;
        peeking = true;
        callAE("carouselPeek", { ext: extPath }).then(function (res) {
            peeking = false;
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
        callAE("carouselSet", body).then(function (res) {
            var sent;
            for (sent in body) {
                if (sent === "ext") continue;
                if (!Object.prototype.hasOwnProperty.call(dirty, sent)) delete sending[sent];
            }
            if (res && res.ok === false) setStatus(res.error || "Couldn't update the orbit", "bad");
            else if (res && res.hasRig === false) setStatus(res.where ? "The orbit is in " + res.where + ". Open that comp." : "Create the orbit in this comp first.", "bad");
            else if (Object.keys(dirty).length) flushPush();
        });
    }

    function readForm() {
        state.radius = readNum("radius");
        state.depth = readNum("depth");
        state.pull = readNum("pull");
        state.turn = readNum("turn");
        state.grow = readNum("grow");
        state.opacity = readNum("opacity");
        state.visible = readNum("visible");
        state.lag = readNum("lag");
        state.scroll = readNum("scroll");
        if (state.play) state.fade = readNum("fade");
        state.sat = readNum("sat");
        state.blur = readNum("blur");
        fill();
        save();
        refresh();
    }

    function onField(id) {
        if (silent) return;
        if (id === "hold" || id === "move") {
            if (id === "hold") holdLocal = true;
            if (id === "move") moveLocal = true;
            state[id] = readNum(id);
            fill();
            save();
            return;
        }
        if (id === "fade" && !state.play) return;
        readForm();
        push(id);
    }

    if (load()) save();
    fill();
    refresh();
    rememberExt();

    var fieldIds = ["radius", "depth", "pull", "turn", "grow", "opacity", "visible", "lag", "scroll", "hold", "move", "fade", "sat", "blur"];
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
            fill();
            save();
            refresh();
            if (id === "hold") holdLocal = true;
            if (id === "move") moveLocal = true;
            if (id === "hold" || id === "move") return;
            push(id);
        });
    });

    placeBtn.addEventListener("click", function () {
        if (placeBtn.disabled) return;
        readForm();
        busy = true;
        buttons();
        setStatus("Creating…");
        callAE("carouselApply", payload()).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't place the cards", "bad");
                buttons();
                return;
            }
            if (res.scroll != null) state.scroll = res.scroll;
            fill();
            save();
            var msg = !res.added && !res.created
                ? "Already on the orbit."
                : (res.appended
                    ? "Added " + res.added + ". The others stayed put."
                    : "Placed " + res.count + (res.count === 1 ? " card." : " cards."));
            if (res.added || res.created) msg += " Front is at the camera.";
            if (res.skipped) msg += " Skipped " + res.skipped + ".";
            setStatus(msg, "ok");
            peek();
        });
    });

    addBtn.addEventListener("click", function () {
        if (addBtn.disabled) return;
        busy = true;
        buttons();
        setStatus("Adding…");
        callAE("carouselAddOne", { ext: extPath }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't add a card", "bad");
                buttons();
                return;
            }
            setStatus("Added " + res.added + ". " + res.count + " cards now.", "ok");
            peek();
        });
    });

    subBtn.addEventListener("click", function () {
        if (subBtn.disabled) return;
        busy = true;
        buttons();
        setStatus("Removing…");
        callAE("carouselRemove", { ext: extPath }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't remove the card", "bad");
                buttons();
                return;
            }
            if (!res.count) {
                live.hasRig = false;
                live.rigged = 0;
            }
            var msg = "Removed " + res.removed + (res.removed === 1 ? " card." : " cards.");
            if (res.count) msg += " " + res.count + " left.";
            else msg += " The orbit is gone.";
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
        callAE("carouselRelease", { ext: extPath }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't clear the orbit", "bad");
                buttons();
                return;
            }
            if (res.cleared) {
                live.hasRig = false;
                live.rigged = 0;
            }
            var msg = res.missed
                ? "Cleared the orbit. " + res.missed + " had no saved original, so only the rig came off."
                : "Cleared the orbit. The cards are back to how they were.";
            setStatus(msg, res.missed ? "bad" : "ok");
            refresh();
            peek();
        });
    });

    function swipe(dir) {
        if (!inHost || !live.hasRig || busy) return;
        state.hold = readNum("hold");
        state.move = readNum("move");
        save();
        busy = true;
        buttons();
        setStatus("Keying turn…");
        callAE("carouselSwipe", { ext: extPath, dir: dir, frames: state.move, hold: state.hold }).then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Couldn't key the move", "bad");
                buttons();
                return;
            }
            var way = dir > 0 ? "next" : "previous";
            var text = "Turns to the " + way + " card over " + res.frames + " frames.";
            if (res.hold) text = "Hold " + res.hold + " frames, then " + text.charAt(0).toLowerCase() + text.slice(1);
            setStatus(text, "ok");
            holdLocal = false;
            moveLocal = false;
            peek();
        });
    }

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

    document.getElementById("resetToggle").addEventListener("click", function () {
        if (!state.play) return;
        state.reset = !state.reset;
        fill();
        save();
        if (!booted || !inHost || !live.hasRig || busy) return;
        dirty.reset = state.reset;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 80);
    });

    document.getElementById("keep").addEventListener("click", function () {
        var ids = ["radius", "depth", "pull", "turn", "grow", "opacity", "visible", "lag", "hold", "move", "fade", "sat", "blur"];
        var i;
        for (i = 0; i < ids.length; i++) state[ids[i]] = readNum(ids[i]);
        fill();
        save();
        if (writeDefaults(snapshot())) setStatus("Saved. These values come back after a restart.", "ok");
        else setStatus("Couldn't save the defaults.", "bad");
    });

    document.getElementById("swipe").addEventListener("click", function () { swipe(1); });
    document.getElementById("swipeBack").addEventListener("click", function () { swipe(-1); });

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

    if (inHost) {
        markDot(false);
        var boot = extPath
            ? "try { $.evalFile(" + JSON.stringify(extPath + "/host/index.jsx") + "); 'ok' } catch (e) { 'err:' + e.toString() }"
            : "'err:no path'";
        cs.evalScript(boot, function () {
            cs.evalScript("carouselPlant()", function () {
                peek();
                setInterval(peek, 400);
            });
        });
    } else {
        sub.textContent = "preview";
        setStatus("Open this panel in After Effects.");
    }
})();
