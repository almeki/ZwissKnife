(function () {
    var STORE = "zwissknife.markers.v1";
    var STORE_OLD = "zwissknife.markerstagger.v1";
    var cs = new CSInterface();
    var inHost = typeof window.__adobe_cep__ !== "undefined";
    var pane = document.getElementById("tabMarkers");

    var framesEl = document.getElementById("frames");
    var stepEl = document.getElementById("step");
    var statusEl = document.getElementById("sizeStatus");
    var orderButtons = pane.querySelectorAll("#orderSeg .preset");
    var scopeButtons = pane.querySelectorAll("#scopeSeg .preset");
    var actionButtons = pane.querySelectorAll(".act");

    var state = { frames: 5, step: 1, order: 0, nudge: 1, scope: "all", slot: 0, names: defaultNames() };
    var busy = false;
    var assignArmed = false;
    var assignName = "";
    var renameMode = "";
    var renameSlot = -1;
    var nudgeEl = document.getElementById("nudge");
    var slotNameEl = document.getElementById("slotName");
    var markButtons = pane.querySelectorAll("#marks .mark");

    function defaultNames() {
        var names = [];
        var i;
        for (i = 0; i < 10; i++) names.push(String(i + 1));
        return names;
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

    function cleanPath(p) {
        p = String(p || "").replace(/\\/g, "/").replace(/^file:\/\//i, "");
        if (/^\/[A-Za-z]:\//.test(p)) p = p.slice(1);
        return p.replace(/\/+$/, "");
    }

    function userDataBase() {
        var base = "";
        try { base = cleanPath(cs.getSystemPath("userData")); } catch (e) {}
        return base;
    }

    function storeFile() {
        var base = userDataBase();
        return base ? base + "/ZwissKnife/data/markers/settings.json" : "";
    }

    function legacyStoreFile() {
        return "";
    }

    function readStoreFile(path) {
        var p = path || storeFile();
        var r;
        var text;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.readFile) return null;
        r = cepResult(window.cep.fs.readFile(p, "UTF-8"));
        if (!r || r.err !== 0) r = cepResult(window.cep.fs.readFile(p));
        if (!r || r.err !== 0 || r.data == null) return null;
        text = r.data;
        if (typeof text !== "string") return null;
        if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
        try { return JSON.parse(text); } catch (e2) { return null; }
    }

    function writeStoreFile(data) {
        var p = storeFile();
        var dir;
        var body;
        var w;
        var st;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.writeFile) return false;
        dir = p.slice(0, p.lastIndexOf("/"));
        if (window.cep.fs.stat) {
            st = cepResult(window.cep.fs.stat(dir));
            if (!st || st.err !== 0) {
                if (!window.cep.fs.makedir) return false;
                w = cepResult(window.cep.fs.makedir(dir));
                if (!w || w.err !== 0) return false;
            }
        }
        body = JSON.stringify(data);
        w = cepResult(window.cep.fs.writeFile(p, body, "UTF-8"));
        if (!w || w.err !== 0) w = cepResult(window.cep.fs.writeFile(p, body));
        return !!(w && w.err === 0);
    }

    function snapshot() {
        return {
            frames: state.frames,
            step: state.step,
            order: state.order,
            nudge: state.nudge,
            scope: state.scope,
            slot: state.slot,
            names: state.names
        };
    }

    function applySaved(saved) {
        var n;
        var slot;
        var names;
        var i;
        if (!saved) return;
        n = parseFloat(saved.frames);
        if (!isNaN(n) && n !== 0) state.frames = n;
        n = parseInt(saved.step, 10);
        if (!isNaN(n) && n >= 1) state.step = n;
        n = parseFloat(saved.nudge);
        if (!isNaN(n) && n !== 0) state.nudge = Math.abs(n);
        if (parseInt(saved.order, 10) === 1) state.order = 1;
        state.scope = saved.scope === "work" ? "work" : "all";
        slot = parseInt(saved.slot, 10);
        if (slot >= 0 && slot < 10) state.slot = slot;
        if (!saved.names || !saved.names.length) return;
        names = defaultNames();
        for (i = 0; i < 10 && i < saved.names.length; i++) {
            names[i] = String(saved.names[i] == null ? "" : saved.names[i]);
        }
        state.names = names;
    }

    function load() {
        var disk = readStoreFile();
        var legacyDisk = null;
        var mem = null;
        var legacyMem = null;
        if (!disk) legacyDisk = readStoreFile(legacyStoreFile());
        try { mem = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) {}
        if (!mem) {
            try { legacyMem = JSON.parse(localStorage.getItem(STORE_OLD) || "null"); } catch (eOld) {}
        }
        if (disk) applySaved(disk);
        else if (legacyDisk) applySaved(legacyDisk);
        else applySaved(mem || legacyMem);
        if (!disk && (legacyDisk || mem || legacyMem)) save();
    }

    function save() {
        var data = snapshot();
        try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {}
        writeStoreFile(data);
    }

    function paint() {
        framesEl.value = String(state.frames);
        if (document.activeElement !== stepEl) stepEl.value = String(state.step);
        if (document.activeElement !== nudgeEl) nudgeEl.value = String(state.nudge);
        var i;
        for (i = 0; i < orderButtons.length; i++) {
            orderButtons[i].classList.toggle("on", parseInt(orderButtons[i].getAttribute("data-order"), 10) === state.order);
        }
        document.getElementById("actions").classList.toggle("is-bottom", state.order === 1);
        for (i = 0; i < scopeButtons.length; i++) {
            scopeButtons[i].classList.toggle("on", scopeButtons[i].getAttribute("data-scope") === state.scope);
        }
        document.getElementById("assign").classList.toggle("on", assignArmed);
        slotNameEl.placeholder = renameMode === "edit" ? "name" : "Rename";
        document.getElementById("marks").classList.toggle("armed", assignArmed || renameMode === "pick" || renameMode === "edit");
        document.getElementById("nameRow").classList.toggle("armed", renameMode === "pick" || renameMode === "edit");
        document.getElementById("nameOk").disabled = renameMode !== "edit";
        slotNameEl.readOnly = renameMode !== "edit";
        paintMarks();
    }

    function paintMarks() {
        var i;
        var name;
        for (i = 0; i < markButtons.length; i++) {
            name = String(state.names[i] == null ? "" : state.names[i]);
            markButtons[i].textContent = name === "" ? String(i + 1) : name;
        }
    }

    function readFrames() {
        return parseFloat(String(framesEl.value).replace(",", "."));
    }

    function commitFrames() {
        var n = readFrames();
        if (isNaN(n) || n === 0) {
            framesEl.value = String(state.frames);
            return state.frames;
        }
        state.frames = n;
        framesEl.value = String(n);
        save();
        return n;
    }

    function stepFrames(dir) {
        var n = readFrames();
        if (isNaN(n)) n = state.frames;
        n = Math.round(n) + dir;
        if (n === 0) n = dir < 0 ? -1 : 1;
        state.frames = n;
        framesEl.value = String(n);
        save();
    }

    function readStep() {
        return parseInt(String(stepEl.value).replace(",", "."), 10);
    }

    function commitStep() {
        var n = readStep();
        if (isNaN(n) || n < 1) {
            stepEl.value = String(state.step);
            return state.step;
        }
        state.step = n;
        stepEl.value = String(n);
        save();
        return n;
    }

    function stepGroup(dir) {
        var n = readStep();
        if (isNaN(n)) n = state.step;
        n = Math.round(n) + dir;
        if (n < 1) n = 1;
        state.step = n;
        stepEl.value = String(n);
        save();
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.title = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function mark() {}

    function setBusy(on) {
        busy = on;
        var i;
        for (i = 0; i < actionButtons.length; i++) actionButtons[i].disabled = on;
        for (i = 0; i < markButtons.length; i++) markButtons[i].disabled = on;
        document.getElementById("assign").disabled = on;
        document.getElementById("delMarker").disabled = on;
        document.getElementById("nudgeLeft").disabled = on;
        document.getElementById("nudgeRight").disabled = on;
        document.getElementById("wand").disabled = on;
        if (!on) refreshInside();
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                var out;
                try { out = JSON.parse(res); }
                catch (e) { out = { ok: false, error: String(res || "Bad response from AE") }; }
                resolve(out);
            });
        });
    }

    function callAE(fn, payload) {
        if (payload === undefined) return evalAE(fn + "()");
        return evalAE(fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    function hostPath() {
        var root = "";
        try { root = cs.getSystemPath("extension") || ""; } catch (e) {}
        if (!root) return "";
        return String(root).replace(/\\/g, "/").replace(/\/+$/, "") + "/host/index.jsx";
    }

    function doneText(res) {
        if (!res.moved) return "Nothing moved. Those times are already taken.";
        var verb = res.mode === "line" ? "Lined up" : "Moved";
        var word = res.moved === 1 ? "marker" : "markers";
        var text = verb + " " + res.moved + " " + word;
        if (res.mode !== "line" && res.step > 1) text += " · groups of " + res.step;
        if (res.skipped) text += ", skipped " + res.skipped;
        return text;
    }

    function run(mode) {
        if (busy) return;
        cancelAssign();
        cancelRename();
        var frames = commitFrames();
        var step = commitStep();
        if (!inHost) {
            setStatus("Preview. The panel runs inside After Effects.", "err");
            return;
        }
        setBusy(true);
        setStatus("Moving markers…");
        callAE("markerDeckRun", { frames: frames, step: step, order: state.order, mode: mode }).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Failed", "err");
                return;
            }
            setStatus(doneText(res), "ok");
        });
    }

    function reloadPanel() {
        if (busy) return;
        setBusy(true);
        setStatus("Reloading panel…");
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            var base = String(window.location.href).split("?")[0];
            window.location.replace(base + "?v=" + Date.now());
        }
        var jsx = hostPath();
        if (jsx) {
            cs.evalScript("try { $.evalFile(" + JSON.stringify(jsx) + "); 'ok' } catch (e) { String(e) }", finish);
        } else {
            finish();
        }
        setTimeout(finish, 1200);
    }

    function bindTips() {
        var wait = null;
        var tip = document.getElementById("tip");

        function owner(node) {
            if (!node || !node.closest) return null;
            return node.closest("[data-tip]");
        }

        function hide() {
            if (wait) clearTimeout(wait);
            wait = null;
            tip.hidden = true;
        }

        function place(el) {
            var text = el.getAttribute("data-tip");
            if (!text) return;
            tip.textContent = text;
            tip.hidden = false;
            var box = el.getBoundingClientRect();
            var width = tip.offsetWidth;
            var height = tip.offsetHeight;
            var x = box.left + (box.width - width) / 2;
            var y = box.top - height - 6;
            if (y < 6) y = box.bottom + 6;
            if (x < 6) x = 6;
            if (x + width > window.innerWidth - 6) x = window.innerWidth - 6 - width;
            tip.style.left = Math.round(x) + "px";
            tip.style.top = Math.round(y) + "px";
        }

        document.body.addEventListener("mouseover", function (e) {
            var el = owner(e.target);
            if (el && el === owner(e.relatedTarget)) return;
            hide();
            if (!el || !el.getAttribute("data-tip")) return;
            wait = setTimeout(function () { place(el); }, 700);
        });
        document.body.addEventListener("mouseout", function (e) {
            var el = owner(e.target);
            if (!el || owner(e.relatedTarget) === el) return;
            hide();
        });
        document.addEventListener("mousedown", hide);
    }

    function commitNudge() {
        var n = parseFloat(String(nudgeEl.value).replace(",", "."));
        if (isNaN(n) || n === 0) {
            nudgeEl.value = String(state.nudge);
            return state.nudge;
        }
        state.nudge = Math.abs(n);
        nudgeEl.value = String(state.nudge);
        save();
        return state.nudge;
    }

    function nudgeMarkers(dir) {
        var frames;
        if (busy) return;
        cancelAssign();
        cancelRename();
        frames = commitNudge();
        if (!inHost) {
            setStatus("Preview. The panel runs inside After Effects.", "err");
            return;
        }
        setBusy(true);
        setStatus("Moving markers…");
        callAE("markerDeckNudge", { frames: frames, dir: dir, scope: state.scope }).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Failed", "err");
                return;
            }
            var way = dir < 0 ? "earlier" : "later";
            var text = "Moved " + res.moved + " " + (res.moved === 1 ? "marker" : "markers") + " " + way;
            if (state.scope === "work") text += " in the work area";
            if (res.skipped) text += ", skipped " + res.skipped;
            setStatus(text, "ok");
        });
    }

    document.getElementById("framesDown").addEventListener("click", function () { stepFrames(-1); });
    document.getElementById("framesUp").addEventListener("click", function () { stepFrames(1); });
    framesEl.addEventListener("change", commitFrames);
    framesEl.addEventListener("keydown", function (e) {
        var n;
        var dir;
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            n = readFrames();
            if (isNaN(n)) n = state.frames;
            dir = e.key === "ArrowUp" ? 1 : -1;
            n = Math.round(n) + dir * (e.shiftKey ? 10 : 1);
            if (n === 0) n = dir < 0 ? -1 : 1;
            state.frames = n;
            framesEl.value = String(n);
            save();
            return;
        }
        if (e.key === "Enter") {
            commitFrames();
            framesEl.blur();
        }
    });
    document.getElementById("stepDown").addEventListener("click", function () { stepGroup(-1); });
    document.getElementById("stepUp").addEventListener("click", function () { stepGroup(1); });
    stepEl.addEventListener("change", commitStep);
    stepEl.addEventListener("keydown", function (e) {
        var n;
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            n = readStep();
            if (isNaN(n)) n = state.step;
            n = Math.round(n) + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1);
            if (n < 1) n = 1;
            state.step = n;
            stepEl.value = String(n);
            save();
            return;
        }
        if (e.key === "Enter") {
            commitStep();
            stepEl.blur();
        }
    });
    document.getElementById("nudgeLeft").addEventListener("click", function () { nudgeMarkers(-1); });
    document.getElementById("nudgeRight").addEventListener("click", function () { nudgeMarkers(1); });
    nudgeEl.addEventListener("change", commitNudge);
    nudgeEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
            commitNudge();
            nudgeEl.blur();
        }
    });

    var i;
    for (i = 0; i < orderButtons.length; i++) {
        orderButtons[i].addEventListener("click", function () {
            state.order = parseInt(this.getAttribute("data-order"), 10) === 1 ? 1 : 0;
            save();
            paint();
        });
    }
    for (i = 0; i < scopeButtons.length; i++) {
        scopeButtons[i].addEventListener("click", function () {
            state.scope = this.getAttribute("data-scope") === "work" ? "work" : "all";
            save();
            paint();
        });
    }
    for (i = 0; i < actionButtons.length; i++) {
        actionButtons[i].addEventListener("click", function () {
            run(this.getAttribute("data-mode"));
        });
    }

    for (i = 0; i < markButtons.length; i++) {
        markButtons[i].addEventListener("click", function () {
            var slot = parseInt(this.getAttribute("data-slot"), 10);
            if (assignArmed) commitAssign(slot);
            else if (renameMode === "pick" || renameMode === "edit") pickRename(slot);
            else placeMarker(slot);
        });
    }
    slotNameEl.addEventListener("mousedown", function (e) {
        var original;
        if (!renameMode) return;
        original = renameMode === "edit" ? String(state.names[renameSlot] || "") : "";
        if (slotNameEl.value !== original) return;
        e.preventDefault();
        cancelRename();
        setStatus("Rename cancelled");
        slotNameEl.blur();
    });
    slotNameEl.addEventListener("focus", function () {
        if (renameMode === "pick" || renameMode === "edit") return;
        startRename();
    });
    slotNameEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter") commitRename();
        if (e.key === "Escape") {
            cancelRename();
            slotNameEl.blur();
            setStatus("Rename cancelled");
        }
    });
    document.getElementById("nameOk").addEventListener("click", commitRename);
    document.getElementById("assign").addEventListener("click", assignMarker);
    document.getElementById("delMarker").addEventListener("click", deleteMarker);

    function flashMark(slot) {
        var btn = markButtons[slot];
        if (!btn) return;
        btn.classList.remove("flash");
        void btn.offsetWidth;
        btn.classList.add("flash");
    }

    function flashSaved(slot) {
        var btn = markButtons[slot];
        if (!btn) return;
        btn.classList.remove("saved");
        void btn.offsetWidth;
        btn.classList.add("saved");
    }

    function placeMarker(slot) {
        if (busy || isNaN(slot)) return;
        state.slot = slot;
        save();
        paint();
        flashMark(slot);
        if (!inHost) {
            setStatus("Preview. The panel runs inside After Effects.", "err");
            return;
        }
        setBusy(true);
        setStatus("Adding marker…");
        callAE("markerDeckAdd", { name: state.names[slot] || "" }).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Failed", "err");
                return;
            }
            var where = res.comp ? "the composition" : (res.count === 1 ? "1 layer" : res.count + " layers");
            var label = state.names[slot] ? "“" + state.names[slot] + "”" : "marker";
            setStatus("Added " + label + " on " + where, "ok");
        });
    }

    function cancelAssign() {
        if (!assignArmed) return;
        assignArmed = false;
        assignName = "";
        paint();
    }

    function cancelRename() {
        if (!renameMode) return;
        renameMode = "";
        renameSlot = -1;
        slotNameEl.value = "";
        paint();
    }

    function startRename() {
        if (busy) return;
        cancelAssign();
        renameMode = "pick";
        renameSlot = -1;
        slotNameEl.value = "";
        var n;
        for (n = 0; n < markButtons.length; n++) markButtons[n].classList.remove("saved");
        paint();
        setStatus("Click a marker button to rename");
    }

    function pickRename(slot) {
        if (isNaN(slot)) return;
        renameMode = "edit";
        renameSlot = slot;
        state.slot = slot;
        slotNameEl.value = state.names[slot] || "";
        paint();
        slotNameEl.focus();
        setStatus("Type a name, then confirm button " + (slot + 1));
    }

    function commitRename() {
        var slot;
        var name;
        if (renameMode !== "edit" || renameSlot < 0) {
            setStatus("Click a marker button to rename");
            return;
        }
        slot = renameSlot;
        name = slotNameEl.value;
        state.names[slot] = name;
        state.slot = slot;
        renameMode = "";
        renameSlot = -1;
        slotNameEl.value = "";
        save();
        paint();
        flashSaved(slot);
        setStatus(name ? "Named button " + (slot + 1) + " “" + name + "”" : "Cleared the name on button " + (slot + 1), "ok");
    }

    function assignMarker() {
        if (busy) return;
        if (renameMode) cancelRename();
        if (assignArmed) {
            cancelAssign();
            setStatus("Assign cancelled");
            return;
        }
        if (!inHost) {
            setStatus("Preview. The panel runs inside After Effects.", "err");
            return;
        }
        setBusy(true);
        setStatus("Reading marker…");
        callAE("markerDeckRead").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Failed", "err");
                return;
            }
            assignName = res.name || "";
            assignArmed = true;
            for (var n = 0; n < markButtons.length; n++) markButtons[n].classList.remove("saved");
            paint();
            setStatus(assignName ? "Click a button to save “" + assignName + "”" : "Click a button to save an unnamed marker");
        });
    }

    function commitAssign(slot) {
        if (busy || isNaN(slot)) return;
        state.slot = slot;
        state.names[slot] = assignName;
        assignArmed = false;
        assignName = "";
        save();
        paint();
        flashSaved(slot);
        var which = "button " + (slot + 1);
        var saved = state.names[slot];
        setStatus(saved ? "Saved “" + saved + "” to " + which : "Saved an unnamed marker to " + which, "ok");
    }

    function deleteMarker() {
        if (busy) return;
        cancelAssign();
        cancelRename();
        if (!inHost) {
            setStatus("Preview. The panel runs inside After Effects.", "err");
            return;
        }
        setBusy(true);
        setStatus("Deleting marker…");
        callAE("markerDeckDelete").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Failed", "err");
                return;
            }
            var where = res.comp ? "the composition" : (res.count === 1 ? "1 layer" : res.count + " layers");
            setStatus("Removed the nearest marker on " + where, "ok");
        });
    }

    var insideEl = document.getElementById("inside");
    var insideTitle = document.getElementById("insideTitle");

    function renderInside(res) {
        var block = document.getElementById("insideBlock");
        var items = (res && res.items) ? res.items : [];
        var i;
        var btn;
        var label;
        var show = !!(res && res.nested);
        var counts = pane.querySelectorAll(".sel-n");
        var selN = (res && typeof res.sel === "number") ? res.sel : 0;
        var selLabel = selN === 1 ? "1 layer" : selN + " layers";
        var c;
        block.classList.toggle("is-hidden", !show);
        document.getElementById("wand").classList.toggle("pending", show && !res.applied);
        for (c = 0; c < counts.length; c++) counts[c].textContent = selLabel;
        if (!show) return;
        insideEl.innerHTML = "";
        insideTitle.textContent = res.from || "In comp";
        if (res.precomps > 1) return;
        if (!items.length) {
            insideEl.innerHTML = '<span class="empty">No markers</span>';
            return;
        }
        for (i = 0; i < items.length; i++) {
            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "chip";
            label = items[i].n ? String(items[i].n) : String(items[i].f);
            btn.textContent = label;
            btn.setAttribute("data-tip", "Place on the selection");
            btn.setAttribute("data-name", items[i].n ? String(items[i].n) : "");
            btn.addEventListener("click", function () {
                var name = this.getAttribute("data-name") || "";
                if (busy || !inHost) return;
                setBusy(true);
                setStatus("Adding marker…");
                callAE("markerDeckAdd", { name: name }).then(function (addRes) {
                    setBusy(false);
                    if (!addRes || !addRes.ok) {
                        setStatus((addRes && addRes.error) || "Failed", "err");
                        return;
                    }
                    setStatus(name ? "Added “" + name + "” on the selected layer" : "Added a marker on the selected layer", "ok");
                });
            });
            insideEl.appendChild(btn);
        }
    }

    var insideWait = false;

    function refreshInside() {
        if (!inHost) {
            renderInside({ items: [] });
            return;
        }
        if (insideWait) return;
        insideWait = true;
        callAE("markerDeckList").then(function (res) {
            insideWait = false;
            if (!res || !res.ok) return;
            renderInside(res);
        });
    }


    document.getElementById("insideHead").addEventListener("click", refreshInside);
    document.getElementById("wand").addEventListener("click", function (e) {
        e.stopPropagation();
        if (busy || !inHost) return;
        setBusy(true);
        setStatus("Setting up remap…");
        callAE("markerDeckWand").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Failed", "err");
                return;
            }
            var text;
            if (!res.done && res.skipped) {
                setStatus(res.skipped === 1 ? "Already applied" : "Already applied on " + res.skipped + " compositions", "ok");
                return;
            }
            if (res.done > 1) text = "Applied remap to " + res.done + " compositions";
            else text = res.created ? "Added Control and the remap expression" : "Updated the remap expression";
            if (res.copied) text += ". Markers on Control: " + res.copied;
            if (res.skipped) text += ". Skipped " + res.skipped + " already set up";
            setStatus(text, "ok");
        });
    });

    load();
    paint();

    var markerTimer = null;
    function markerPing() {
        if (!inHost) return;
        callAE("markerDeckPing").then(function (pong) {
            if (!pong || !pong.ok) setStatus((pong && pong.error) || "Host did not answer", "err");
            else refreshInside();
        });
    }
    window.markerOnShow = function () {
        markerPing();
        if (markerTimer) clearInterval(markerTimer);
        markerTimer = setInterval(refreshInside, 1500);
    };
    window.markerOnHide = function () {
        if (markerTimer) clearInterval(markerTimer);
        markerTimer = null;
    };
})();
