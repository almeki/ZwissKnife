(function () {
    var STORE = "zwissknife.grid.v2";
    var cs = new CSInterface();
    var inHost = typeof window.__adobe_cep__ !== "undefined";

    var pane = document.getElementById("tabGrid");
    var sub = document.getElementById("gridSub");
    var board = document.getElementById("gridBoard");
    var statusEl = document.getElementById("sizeStatus");
    var buildBtn = document.getElementById("gridBuild");
    var replaceBtn = document.getElementById("gridReplace");
    var staticBtn = document.getElementById("gridStatic");
    var egBtn = document.getElementById("gridEg");

    var FORMATS = [
        { id: "9x16", label: "9:16", w: 1080, h: 1920 },
        { id: "4x5", label: "4:5", w: 1080, h: 1350 },
        { id: "1x1", label: "1:1", w: 1080, h: 1080 },
        { id: "16x9", label: "16:9", w: 1920, h: 1080 }
    ];

    var FIELDS = {
        cols: { min: 1, max: 12, fallback: 2 },
        rows: { min: 1, max: 12, fallback: 2 },
        band: { min: 0, max: 400, fallback: 10 }
    };

    var state = {
        cols: 2,
        rows: 2,
        band: 10,
        essential: true,
        fit: "cover",
        fill: "across",
        source: "project",
        formats: [],
        skip: [],
        layout: "grid"
    };

    var peek = { count: 0, skipped: 0, hasComp: false, comp: "", width: 0, height: 0, names: [] };
    var busy = false;
    var egTouch = null;
    var egTouchFor = null;

    function clamp(n, min, max, fallback) {
        n = Number(n);
        if (isNaN(n) || !isFinite(n)) return fallback;
        if (n < min) return min;
        if (n > max) return max;
        return n;
    }

    function fieldId(id) {
        if (id === "cols") return "gridCols";
        if (id === "rows") return "gridRows";
        if (id === "band") return "gridBand";
        return id;
    }

    function readInt(id) {
        var spec = FIELDS[id];
        var raw = document.getElementById(fieldId(id)).value.replace(",", ".").replace(/[^\d.-]/g, "");
        return Math.round(clamp(parseFloat(raw), spec.min, spec.max, spec.fallback));
    }

    function load() {
        try {
            var saved = JSON.parse(localStorage.getItem(STORE) || "null");
            if (!saved) {
                saved = JSON.parse(localStorage.getItem("zwissknife.grid.v1") || "null");
                if (saved) saved.essential = true;
            }
            if (!saved) return;
            var key;
            for (key in FIELDS) {
                if (FIELDS.hasOwnProperty(key) && saved[key] != null) {
                    state[key] = clamp(saved[key], FIELDS[key].min, FIELDS[key].max, FIELDS[key].fallback);
                }
            }
            state.essential = saved.essential !== false;
            if (saved.fit === "fit") state.fit = "fit";
            if (saved.fill === "down") state.fill = "down";
            if (saved.source === "timeline") state.source = "timeline";
            state.formats = knownFormats(saved.formats);
            state.skip = cleanSkip(saved.skip);
            if (saved.layout === "pair" || saved.layout === "stack") state.layout = saved.layout;
        } catch (e) {}
    }

    function save() {
        try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
    }

    function cleanSkip(list) {
        var out = [];
        var i;
        var bits;
        var col;
        var row;
        var key;
        if (!list || !list.length) return out;
        for (i = 0; i < list.length; i++) {
            bits = String(list[i]).split(",");
            col = parseInt(bits[0], 10);
            row = parseInt(bits[1], 10);
            if (!(col >= 0) || !(row >= 0)) continue;
            key = col + "," + row;
            if (out.indexOf(key) < 0) out.push(key);
        }
        return out;
    }

    function cellTotal() {
        if (state.layout === "stack") return 3;
        return state.layout === "pair" ? 2 : state.cols * state.rows;
    }

    function pruneSkip() {
        var next = [];
        var i;
        var bits;
        var col;
        var row;
        var key;
        var total = cellTotal();
        var pair = state.layout === "pair";
        var stack = state.layout === "stack";
        for (i = 0; i < state.skip.length; i++) {
            bits = state.skip[i].split(",");
            col = parseInt(bits[0], 10);
            row = parseInt(bits[1], 10);
            if (pair) {
                if (!((col === 0 || col === 1) && row === 0)) continue;
            } else if (stack) {
                if (!((col === 0 || col === 1 || col === 2) && row === 0)) continue;
            } else if (!(col >= 0) || !(row >= 0) || col >= state.cols || row >= state.rows) continue;
            key = col + "," + row;
            if (next.indexOf(key) < 0) next.push(key);
        }
        if (next.length >= total) next = [];
        state.skip = next;
    }

    function keptCount() {
        pruneSkip();
        return cellTotal() - state.skip.length;
    }

    function paint() {
        pruneSkip();
        document.getElementById("gridCols").value = state.cols;
        document.getElementById("gridRows").value = state.rows;
        document.getElementById("gridBand").value = state.band;
        document.getElementById("gridEssential").checked = state.essential;
        markSeg("#gridFill", "fill", state.fill);
        markSeg("#gridFit", "fit", state.fit);
        markSeg("#gridLayout", "layout", state.layout);
        markFormats();
        pane.querySelector(".nums").classList.toggle("is-idle", state.layout !== "grid");
        document.getElementById("gridFill").classList.toggle("is-idle", state.layout !== "grid");
        draw();
        refreshCopy();
    }

    function knownFormats(list) {
        var out = [];
        var i;
        var id;
        if (!list || !list.length) return out;
        for (i = 0; i < FORMATS.length; i++) {
            id = FORMATS[i].id;
            if (list.indexOf(id) >= 0) out.push(id);
        }
        return out;
    }

    function selectedFormats() {
        var out = [];
        var i;
        if (liveGrid()) return out;
        for (i = 0; i < FORMATS.length; i++) {
            if (state.formats.indexOf(FORMATS[i].id) >= 0) out.push(FORMATS[i]);
        }
        return out;
    }

    function formatLabels() {
        var picked = selectedFormats();
        var labels = [];
        var i;
        for (i = 0; i < picked.length; i++) labels.push(picked[i].label);
        return labels;
    }

    function matchingFormat(w, h) {
        var i;
        for (i = 0; i < FORMATS.length; i++) {
            if (FORMATS[i].w === w && FORMATS[i].h === h) return FORMATS[i];
        }
        return null;
    }

    function liveGrid() {
        return !!(inHost && peek && (peek.eg === "on" || peek.eg === "off"));
    }

    function markFormats() {
        var buttons = document.querySelectorAll("#gridFormat button");
        var live = liveGrid();
        var current = live ? matchingFormat(peek.width, peek.height) : null;
        var i;
        var on;
        var id;
        var w;
        var h;
        for (i = 0; i < buttons.length; i++) {
            id = buttons[i].getAttribute("data-format");
            w = buttons[i].getAttribute("data-w");
            h = buttons[i].getAttribute("data-h");
            on = live ? !!(current && current.id === id) : state.formats.indexOf(id) >= 0;
            if (on) buttons[i].classList.add("on");
            else buttons[i].classList.remove("on");
            buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
            buttons[i].setAttribute("data-tip", live
                ? ("Resize this grid to " + w + "×" + h)
                : (w + "×" + h + ". Again clears"));
        }
    }

    function markSeg(sel, attr, value) {
        var buttons = document.querySelectorAll(sel + " button");
        var i;
        var on;
        for (i = 0; i < buttons.length; i++) {
            on = buttons[i].getAttribute("data-" + attr) === value;
            if (on) buttons[i].classList.add("on");
            else buttons[i].classList.remove("on");
            buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
        }
    }

    function compSize() {
        var picked = selectedFormats();
        if (picked.length) return { w: picked[0].w, h: picked[0].h };
        if (peek.width > 0 && peek.height > 0) return { w: peek.width, h: peek.height };
        return { w: 1080, h: 1920 };
    }

    function draw() {
        var size = compSize();
        var layout;
        board.innerHTML = "";
        board.style.background = "#0c0c0c";
        board.classList.remove("note");
        try {
            layout = state.layout === "pair" ? gridPair(size.w, size.h) : (state.layout === "stack" ? gridStack(size.w, size.h) : gridLayout({
                cols: state.cols,
                rows: state.rows,
                margin: 0,
                band: state.band,
                gap: 0,
                separate: false,
                stripes: true,
                compW: size.w,
                compH: size.h
            }));
        } catch (e) {
            board.textContent = "";
            return;
        }
        var aspect = size.w / size.h;
        var box = board.parentNode.getBoundingClientRect();
        var maxW = Math.max(40, box.width - 20);
        var maxH = Math.max(40, box.height - 20);
        var w = maxW;
        var h = w / aspect;
        if (h > maxH) {
            h = maxH;
            w = h * aspect;
        }
        board.style.width = w + "px";
        board.style.height = h + "px";
        if (!layout) {
            board.classList.add("note");
            board.textContent = "9:16 or 1:1";
            return;
        }
        var ordered = gridOrder(layout.cells, layout.cols, layout.rows, state.fill === "down");
        var i;
        var cell;
        var seam;
        var el;
        var number = 0;
        var off;
        var count = usableCount();
        for (i = 0; i < ordered.length; i++) {
            cell = ordered[i];
            off = state.skip.indexOf(cell.col + "," + cell.row) >= 0;
            el = document.createElement("div");
            el.className = "cell" + (off ? " off" : (count === 0 || number < count ? "" : " empty"));
            el.setAttribute("data-col", String(cell.col));
            el.setAttribute("data-row", String(cell.row));
            el.style.left = (100 * cell.x / layout.compW) + "%";
            el.style.top = (100 * cell.y / layout.compH) + "%";
            el.style.width = (100 * cell.w / layout.compW) + "%";
            el.style.height = (100 * cell.h / layout.compH) + "%";
            if (!off) {
                number++;
                el.textContent = String(number);
            }
            if (layout.pair || layout.stack) el.style.borderRadius = "11%";
            if (layout.stack) {
                el.style.zIndex = cell.front ? "2" : "1";
                if (!off) el.style.boxShadow = "inset 0 0 0 1px #fff";
            }
            board.appendChild(el);
            if (layout.pair && !off) {
                var pill = document.createElement("div");
                var span = cell.col === 0 ? 0.58 : 0.7;
                var lift = Math.max(2, h * 0.02);
                pill.className = "pill";
                pill.style.width = (100 * cell.w * span / layout.compW) + "%";
                pill.style.height = Math.max(3, h * 0.032) + "px";
                pill.style.left = (100 * (cell.x + cell.w / 2) / layout.compW) + "%";
                pill.style.top = (100 * cell.y / layout.compH) + "%";
                pill.style.transform = "translate(-50%, calc(-100% - " + lift + "px))";
                board.appendChild(pill);
            }
        }
        for (i = 0; i < layout.stripes.length; i++) {
            seam = layout.stripes[i];
            el = document.createElement("div");
            el.className = "seam";
            el.style.left = (100 * seam.x / layout.compW) + "%";
            el.style.top = (100 * seam.y / layout.compH) + "%";
            el.style.width = (100 * seam.w / layout.compW) + "%";
            el.style.height = (100 * seam.h / layout.compH) + "%";
            el.style.background = "#ffffff";
            board.appendChild(el);
        }
    }

    function layoutName() {
        return state.layout === "stack" ? "Stack" : "Pair";
    }

    function fromTimeline() {
        return peek.focus === "timeline";
    }

    function usableCount() {
        if (!inHost) return 4;
        return peek.count || 0;
    }

    function refreshCopy() {
        var cells = keptCount();
        var count = usableCount();
        var line;
        buildBtn.disabled = !!busy;
        replaceBtn.disabled = !!busy;
        staticBtn.disabled = !!busy;
        if (!inHost) {
            sub.textContent = state.layout === "grid" ? ("Preview · " + state.cols + "x" + state.rows) : ("Preview · " + layoutName());
            buildBtn.textContent = state.layout === "grid" ? ("Build " + state.cols + "×" + state.rows) : ("Build " + layoutName());
            egBtn.hidden = true;
            return;
        }
        var where = fromTimeline() ? "Composition" : "Project";
        var grid = state.layout === "grid" ? (state.cols + "×" + state.rows) : layoutName();
        if (cells < cellTotal()) grid += " · " + cells;
        var labels = formatLabels();
        var dest = labels.length ? labels.join(", ") : (peek.comp || "Open composition");
        if (count < 1) {
            if (fromTimeline() && (peek.selectedCount || 0) > 0) line = "Composition · selection has no video. Empty " + grid;
            else line = where + " · nothing selected. Empty " + grid;
            buildBtn.textContent = "Empty " + grid;
        } else {
            line = where + " · " + count + " videos · " + grid;
            if (count > cells) line += " · first " + cells;
            else if (count < cells) line += " · empty cells " + (cells - count);
            buildBtn.textContent = "Build " + grid;
        }
        line += " · " + dest;
        if (labels.length) buildBtn.textContent += " · " + dest;
        sub.textContent = line;
        markFormats();
        syncEg();
        syncStatic();
    }

    function syncEg() {
        var box = document.getElementById("gridEssential");
        var compName = peek.hasComp ? (peek.comp || "") : "";
        var isGrid = peek.eg === "on" || peek.eg === "off";
        var applied = peek.eg === "on";
        var mode = "";
        var want;
        if (egTouchFor !== compName) {
            egTouch = null;
            egTouchFor = compName;
        }
        if (egTouch !== null && egTouch === applied) egTouch = null;
        if (egTouch === null) {
            box.checked = applied;
            state.essential = applied;
        }
        box.disabled = !!busy || !isGrid;
        want = box.checked;
        if (!busy && isGrid && want && !applied) mode = "add";
        else if (!busy && isGrid && !want && applied) mode = "remove";
        egBtn.hidden = !mode;
        egBtn.disabled = !!busy;
        egBtn.textContent = mode === "remove" ? "Remove" : "Apply";
        egBtn.setAttribute("data-mode", mode || "");
        egBtn.setAttribute("data-tip", mode === "remove"
            ? "Remove from Essential"
            : "Add to Essential");
        box.parentNode.setAttribute("data-tip", !isGrid
            ? "Not a grid"
            : (applied
                ? "Essential on"
                : "Essential off"));
    }

    function syncStatic() {
        var on = peek.views === "on";
        var known = peek.views === "on" || peek.views === "off" || peek.views === "none";
        var isGrid = known ? peek.views !== "none" : (peek.eg === "on" || peek.eg === "off");
        var wrap = document.getElementById("gridStaticWrap");
        if (!busy) staticBtn.checked = on;
        staticBtn.disabled = !!busy || !isGrid;
        if (!wrap) return;
        wrap.setAttribute("data-tip", !isGrid
            ? "Not a grid"
            : (on ? "Turn off and remove the layers" : "Gradient, eye and a count on each cell"));
    }

    function pullInputs() {
        state.cols = readInt("cols");
        state.rows = readInt("rows");
        state.band = readInt("band");
        state.essential = document.getElementById("gridEssential").checked;
        pruneSkip();
    }

    function spec() {
        pullInputs();
        var picked = selectedFormats();
        var formats = [];
        var i;
        for (i = 0; i < picked.length; i++) formats.push({ label: picked[i].id, w: picked[i].w, h: picked[i].h });
        return {
            cols: state.cols,
            rows: state.rows,
            margin: 0,
            band: state.band,
            gap: 0,
            separate: false,
            stripes: true,
            essential: state.essential,
            fit: state.fit,
            fill: state.fill,
            focus: fromTimeline() ? "timeline" : "project",
            formats: formats,
            skip: skipList(),
            layout: state.layout
        };
    }

    function skipList() {
        var out = [];
        var i;
        var bits;
        pruneSkip();
        for (i = 0; i < state.skip.length; i++) {
            bits = state.skip[i].split(",");
            out.push({ col: parseInt(bits[0], 10), row: parseInt(bits[1], 10) });
        }
        return out;
    }

    function call(fn, payload, done) {
        var text = JSON.stringify(payload);
        cs.evalScript(fn + "(" + JSON.stringify(text) + ")", done);
    }

    function parse(res) {
        try { return JSON.parse(res); } catch (e) { return null; }
    }

    function say(text, kind) {
        if (!statusEl) return;
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    var linked = false;

    function mark(ok, detail) {
        if (ok) {
            linked = true;
            return;
        }
        if (!linked) say(detail || "Grid script did not load", "err");
    }

    function poll() {
        call("gridPeek", { source: state.source }, function (res) {
            var data = parse(res);
            if (!data || !data.ok) {
                mark(false, data && data.error ? data.error : (res ? String(res).slice(0, 180) : "Panel script did not load"));
                return;
            }
            peek = data;
            mark(true, peek.comp || "Connected");
            draw();
            refreshCopy();
        });
    }

    function build() {
        if (buildBtn.disabled) return;
        if (!inHost) {
            say("Open this panel in After Effects.");
            return;
        }
        var payload = spec();
        save();
        busy = true;
        buildBtn.disabled = true;
        replaceBtn.disabled = true;
        staticBtn.disabled = true;
        egBtn.disabled = true;
        say("Building…", "ok");
        call("gridBuild", payload, function (res) {
            busy = false;
            var data = parse(res);
            if (!data) say(res || "No response", "err");
            else if (!data.ok) say(data.error || "Failed", "err");
            else {
                say(data.message || "Done", "ok");
                if (state.formats.length) {
                    state.formats = [];
                    save();
                    markFormats();
                    draw();
                }
            }
            refreshCopy();
            poll();
        });
    }

    board.addEventListener("click", function (e) {
        var el = e.target.closest ? e.target.closest(".cell") : null;
        var col;
        var row;
        var key;
        var at;
        if (!el || !board.contains(el)) return;
        col = parseInt(el.getAttribute("data-col"), 10);
        row = parseInt(el.getAttribute("data-row"), 10);
        if (!(col >= 0) || !(row >= 0)) return;
        key = col + "," + row;
        at = state.skip.indexOf(key);
        if (at >= 0) state.skip.splice(at, 1);
        else if (state.skip.length + 1 < cellTotal()) state.skip.push(key);
        save();
        draw();
        refreshCopy();
    });

    buildBtn.addEventListener("click", build);
    replaceBtn.addEventListener("click", replace);
    staticBtn.addEventListener("change", staticViews);
    egBtn.addEventListener("click", applyEg);

    function hostFile() {
        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (e) {}
        ext = String(ext || "").replace(/\\/g, "/").replace(/\/+$/, "");
        return ext ? ext + "/host/index.jsx" : "";
    }

    function staticViews() {
        if (staticBtn.disabled) return;
        if (!inHost) {
            say("Open this panel in After Effects.");
            return;
        }
        var turnOn = !!staticBtn.checked;
        busy = true;
        buildBtn.disabled = true;
        replaceBtn.disabled = true;
        staticBtn.disabled = true;
        egBtn.disabled = true;
        say(turnOn ? "Adding counts…" : "Removing counts…", "ok");
        var jsx = hostFile();
        var run = function () {
            call("gridStatic", { on: turnOn }, function (res) {
                busy = false;
                var data = parse(res);
                if (data && data.ok) peek.views = turnOn ? "on" : "off";
                else staticBtn.checked = !turnOn;
                if (!data) say(res || "No response", "err");
                else if (!data.ok) say(data.error || "Failed", "err");
                else say(data.message || "Done", "ok");
                refreshCopy();
                poll();
            });
        };
        if (!jsx) run();
        else cs.evalScript("try { $.evalFile(" + JSON.stringify(jsx) + "); 'ok' } catch (e) { String(e) }", run);
    }

    function replace() {
        if (replaceBtn.disabled) return;
        if (!inHost) {
            say("Open this panel in After Effects.");
            return;
        }
        var payload = spec();
        save();
        busy = true;
        buildBtn.disabled = true;
        replaceBtn.disabled = true;
        staticBtn.disabled = true;
        egBtn.disabled = true;
        say("Replacing…", "ok");
        call("gridReplace", payload, function (res) {
            busy = false;
            var data = parse(res);
            if (!data) say(res || "No response", "err");
            else if (!data.ok) say(data.error || "Failed", "err");
            else say(data.message || "Done", "ok");
            refreshCopy();
            poll();
        });
    }

    function applyEg() {
        if (egBtn.hidden || egBtn.disabled) return;
        if (!inHost) {
            say("Open this panel in After Effects.");
            return;
        }
        var payload = spec();
        save();
        busy = true;
        buildBtn.disabled = true;
        replaceBtn.disabled = true;
        staticBtn.disabled = true;
        egBtn.disabled = true;
        say(payload.essential ? "Adding Essential Graphics…" : "Removing Essential Graphics…", "ok");
        call("gridEssential", payload, function (res) {
            busy = false;
            var data = parse(res);
            if (!data) say(res || "No response", "err");
            else if (!data.ok) say(data.error || "Failed", "err");
            else say(data.message || "Done", "ok");
            refreshCopy();
            poll();
        });
    }

    document.getElementById("gridFill").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        state.fill = btn.getAttribute("data-fill");
        save();
        paint();
    });
    document.getElementById("gridFit").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        state.fit = btn.getAttribute("data-fit");
        save();
        paint();
    });
    document.getElementById("gridLayout").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        state.layout = btn.getAttribute("data-layout");
        if (state.layout !== "pair" && state.layout !== "stack") state.layout = "grid";
        save();
        paint();
    });
    document.getElementById("gridFormat").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        var id;
        var at;
        var fmt;
        var i;
        if (!btn) return;
        id = btn.getAttribute("data-format");
        if (liveGrid()) {
            fmt = null;
            for (i = 0; i < FORMATS.length; i++) {
                if (FORMATS[i].id === id) fmt = FORMATS[i];
            }
            if (!fmt) return;
            if (peek.width === fmt.w && peek.height === fmt.h) return;
            reflow(fmt);
            return;
        }
        at = state.formats.indexOf(id);
        if (at >= 0) state.formats.splice(at, 1);
        else state.formats.push(id);
        save();
        paint();
    });

    function reflow(fmt) {
        if (busy) return;
        if (!inHost) {
            say("Open this panel in After Effects.");
            return;
        }
        busy = true;
        buildBtn.disabled = true;
        replaceBtn.disabled = true;
        staticBtn.disabled = true;
        egBtn.disabled = true;
        say("Resizing…", "ok");
        var run = function () {
            call("gridReflow", { formats: [{ label: fmt.id }] }, function (res) {
                busy = false;
                var data = parse(res);
                if (!data) say(res || "No response", "err");
                else if (!data.ok) say(data.error || "Failed", "err");
                else {
                    say(data.message || "Done", "ok");
                    peek.width = fmt.w;
                    peek.height = fmt.h;
                    draw();
                }
                refreshCopy();
                poll();
            });
        };
        var jsx = hostFile();
        if (!jsx) run();
        else cs.evalScript("try { $.evalFile(" + JSON.stringify(jsx) + "); 'ok' } catch (e) { String(e) }", run);
    }

    var steps = pane.querySelectorAll(".step");
    var s;
    for (s = 0; s < steps.length; s++) {
        steps[s].addEventListener("click", function (e) {
            var id = e.currentTarget.getAttribute("data-for");
            var delta = Number(e.currentTarget.getAttribute("data-step"));
            var spec = FIELDS[id];
            state[id] = clamp((state[id] || spec.fallback) + delta, spec.min, spec.max, spec.fallback);
            save();
            paint();
        });
    }

    var inputs = pane.querySelectorAll("input");
    var n;
    function noteEssential(e) {
        if (!e || !e.target || e.target.id !== "gridEssential") return;
        egTouch = !!e.target.checked;
        egTouchFor = peek.hasComp ? (peek.comp || "") : "";
    }
    for (n = 0; n < inputs.length; n++) {
        if (inputs[n].id === "gridStatic") continue;
        inputs[n].addEventListener("input", function (e) {
            noteEssential(e);
            pullInputs();
            save();
            draw();
            refreshCopy();
        });
        inputs[n].addEventListener("change", function (e) {
            noteEssential(e);
            pullInputs();
            save();
            paint();
        });
    }

    var pollTimer = null;

    load();
    paint();
    if (!inHost) {
        peek.count = 4;
        refreshCopy();
        draw();
    }

    window.addEventListener("resize", function () {
        if (pane.classList.contains("is-on")) draw();
    });

    window.gridOnShow = function () {
        draw();
        if (!inHost) return;
        var start = function () {
            poll();
            if (!pollTimer) pollTimer = setInterval(poll, 1200);
        };
        var jsx = hostFile();
        if (!jsx) start();
        else cs.evalScript("try { $.evalFile(" + JSON.stringify(jsx) + "); 'ok' } catch (e) { String(e) }", start);
    };

    window.gridOnHide = function () {
        if (!pollTimer) return;
        clearInterval(pollTimer);
        pollTimer = null;
    };
})();
