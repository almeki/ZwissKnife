/* ZwissKnife — panel logic */
(function () {
    "use strict";

    var SIZE_PRESETS = [
        { w: 1080, h: 1920, name: "9x16" },
        { w: 1080, h: 1080, name: "1x1" },
        { w: 1080, h: 1350, name: "4x5" },
        { w: 1920, h: 1080, name: "16x9" }
    ];

    var BG_DEFAULT = "000000";
    var BG_KEY = "zwissKnife.bgColor";
    var EASE_LIMIT = 24;

    var EASE_BUILTIN = [
        { id: "linear", name: "Linear", inLinear: true, outLinear: true, inInfluence: 0, outInfluence: 0, inSpeed: 0, outSpeed: 0, tip: "Linear" },
        { id: "soft", name: "Soft", inLinear: false, outLinear: false, inInfluence: 70, outInfluence: 70, inSpeed: 0, outSpeed: 0, tip: "Soft, 70% in and out" },
        { id: "in", name: "In", inLinear: false, outLinear: false, inInfluence: 100, outInfluence: 33.3, inSpeed: 0, outSpeed: 0, tip: "100% in, 33% out" },
        { id: "out", name: "Out", inLinear: false, outLinear: false, inInfluence: 33.3, outInfluence: 100, inSpeed: 0, outSpeed: 0, tip: "33% in, 100% out" }
    ];

    var KEY_MOTION = [
        { tool: "bounce", name: "Bounce", tip: "Bounce" },
        { tool: "elastic", name: "Elastic", tip: "Elastic" }
    ];

    var cs = new CSInterface();
    var busy = false;
    var unloadQuiet = false;
    var bgHex = BG_DEFAULT;
    var bgHsv = { h: 0, s: 0, v: 0 };
    var bgDrag = false;
    var bgGesture = BG_DEFAULT;
    var bgWantApply = false;
    var bgSampling = false;
    var bgIgnoreUntil = 0;
    var lastInfo = null;
    var durDirty = false;
    var easeCustom = [];
    var easeDraft = { inSpeed: 0, outSpeed: 0 };
    var easeLoadGen = 0;
    var easeApplied = { bounce: false, elastic: false, ease: null };

    var els = {
        w: document.getElementById("sizeW"),
        h: document.getElementById("sizeH"),
        fps: document.getElementById("sizeFps"),
        dur: document.getElementById("sizeDur"),
        durUnit: document.getElementById("sizeDurUnit"),
        apply: document.getElementById("sizeApply"),
        unprecomp: document.getElementById("unprecompApply"),
        nullBind: document.getElementById("nullBind"),
        lksPrecomp: document.getElementById("lksPrecomp"),
        lksUnprecomp: document.getElementById("lksUnprecomp"),
        lksNullBind: document.getElementById("lksNullBind"),
        reset: document.getElementById("sizeReset"),
        bg: document.getElementById("sizeBg"),
        bgSwatch: document.getElementById("sizeBgSwatch"),
        fpsNested: document.getElementById("fpsNested"),
        bgAll: document.getElementById("bgAll"),
        status: document.getElementById("sizeStatus"),
        compInfo: document.getElementById("compInfo"),
        presets: document.querySelectorAll("#tabMain .preset"),
        nameFields: document.getElementById("nameFields"),
        nameApply: document.getElementById("nameApply"),
        nameSave: document.getElementById("nameSave"),
        nameAdd: document.getElementById("nameAdd"),
        nameEdit: document.getElementById("nameEdit"),
        namePreview: document.getElementById("namePreview"),
        nameStatus: document.getElementById("sizeStatus"),
        orgApply: document.getElementById("orgApply"),
        reduceApply: document.getElementById("reduceApply"),
        collectApply: document.getElementById("collectApply"),
        easeGrid: document.getElementById("easeGrid"),
        layerNum: document.getElementById("layerNum"),
        layerStep: document.getElementById("layerStep"),
        layerReverse: document.getElementById("layerReverse"),
        layerInfo: document.getElementById("layerInfo"),
        batchIndex: document.getElementById("batchIndex"),
        fitComps: document.getElementById("fitComps"),
        zoomApply: document.getElementById("zoomApply"),
        sendApply: document.getElementById("sendApply"),
        removeApply: document.getElementById("removeApply"),
        clearApply: document.getElementById("clearApply"),
        easeToggle: document.getElementById("easeToggle"),
        easeForm: document.getElementById("easeForm"),
        easeName: document.getElementById("easeName"),
        easeIn: document.getElementById("easeIn"),
        easeOut: document.getElementById("easeOut"),
        easeAdd: document.getElementById("easeAdd"),
        easeGrab: document.getElementById("easeGrab"),
        keyRow: document.getElementById("keyRow"),
        orgStatus: document.getElementById("sizeStatus"),
        reload: document.getElementById("panelReload"),
        modal: document.getElementById("modal"),
        modalTitle: document.getElementById("modalTitle"),
        modalText: document.getElementById("modalText"),
        modalList: document.getElementById("modalList"),
        modalCancel: document.getElementById("modalCancel"),
        modalOk: document.getElementById("modalOk")
    };

    var modalDone = null;

    function evalAE(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                var out;
                var linked = true;
                try { out = JSON.parse(res); }
                catch (e) {
                    linked = false;
                    out = { ok: false, error: String(res || "Bad response from AE") };
                }
                setConnected(linked && !!out);
                resolve(out);
            });
        });
    }

    function setConnected(on) {
        var dot = document.getElementById("statusDot");
        if (!dot) return;
        dot.className = "dot" + (on ? " ok" : "");
        dot.setAttribute("data-tip", on ? "Connected to After Effects" : "Not connected");
    }

    function esString(s) {
        return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    }

    function reloadPanel() {
        if (reloadPanel.busy) return;
        unloadQuiet = true;
        reloadPanel.busy = true;
        if (els.reload) els.reload.disabled = true;
        setStatus(els.status, "Reloading…");

        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (ePath) { ext = ""; }
        ext = String(ext || "").replace(/\\/g, "/");
        var jsx = ext ? (ext + "/host/index.jsx") : "";

        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try { window.location.reload(); } catch (eReload) {
                reloadPanel.busy = false;
                if (els.reload) els.reload.disabled = false;
                setStatus(els.status, "Could not reload panel", "err");
            }
        }

        if (jsx) {
            cs.evalScript('$.evalFile("' + esString(jsx) + '")', finish);
        } else {
            finish();
        }
        setTimeout(finish, 1200);
    }

    function gcd(a, b) {
        a = Math.abs(Math.round(a));
        b = Math.abs(Math.round(b));
        while (b) {
            var t = b;
            b = a % b;
            a = t;
        }
        return a || 1;
    }

    function ratioFromSize(w, h) {
        var i;
        for (i = 0; i < SIZE_PRESETS.length; i++) {
            if (SIZE_PRESETS[i].w === w && SIZE_PRESETS[i].h === h) return SIZE_PRESETS[i].name;
        }
        if (!(w > 0 && h > 0)) return "";
        var r = w / h;
        var named = [
            { r: 9 / 16, name: "9x16" },
            { r: 1, name: "1x1" },
            { r: 4 / 5, name: "4x5" },
            { r: 16 / 9, name: "16x9" }
        ];
        for (i = 0; i < named.length; i++) {
            if (Math.abs(r - named[i].r) < 0.02) return named[i].name;
        }
        var g = gcd(w, h);
        return Math.round(w / g) + "x" + Math.round(h / g);
    }

    function cleanPart(s) {
        return String(s || "")
            .replace(/_/g, "")
            .replace(/[\\/:*?"<>|]/g, "")
            .replace(/^\s+|\s+$/g, "");
    }

    function setStatus(el, text, kind) {
        el.textContent = text || "";
        el.className = "status" + (kind ? " " + kind : "");
    }

    function setCompInfo(text, title) {
        if (!els.compInfo) return;
        els.compInfo.textContent = text || "";
        els.compInfo.title = title || text || "";
    }

    function setLayerInfo(count, kind) {
        if (!els.layerInfo) return;
        if (count == null || count < 0) {
            els.layerInfo.textContent = "";
            els.layerInfo.title = "";
            return;
        }
        var n = Math.round(Number(count)) || 0;
        var items = kind === "items";
        var word = items ? (n === 1 ? "item" : "items") : (n === 1 ? "layer" : "layers");
        var text = n + " " + word;
        var num = document.createElement("span");
        num.className = "layer-count" + (n === 0 ? " is-zero" : "");
        num.textContent = String(n);
        els.layerInfo.textContent = "";
        els.layerInfo.appendChild(num);
        els.layerInfo.appendChild(document.createTextNode(" " + word));
        els.layerInfo.title = text;
    }

    function applySelectionInfo(res) {
        if (!res || res.selectionCount == null) {
            setLayerInfo(null);
            return;
        }
        setLayerInfo(res.selectionCount, res.selectionKind || "layers");
    }

    function setBusy(on) {
        busy = on;
        els.apply.disabled = on;
        if (els.unprecomp) els.unprecomp.disabled = on;
        if (els.nullBind) els.nullBind.disabled = on;
        if (els.lksPrecomp) els.lksPrecomp.disabled = on;
        if (els.lksUnprecomp) els.lksUnprecomp.disabled = on;
        if (els.lksNullBind) els.lksNullBind.disabled = on;
        if (els.reset) els.reset.disabled = on;
        if (els.bg) els.bg.disabled = on;
        els.nameApply.disabled = on;
        if (els.nameSave) els.nameSave.disabled = on;
        if (els.nameAdd) els.nameAdd.disabled = on;
        if (els.nameEdit) els.nameEdit.disabled = on;
        if (els.orgApply) els.orgApply.disabled = on;
        if (els.reduceApply) els.reduceApply.disabled = on;
        if (els.collectApply) els.collectApply.disabled = on;
        if (els.easeAdd) els.easeAdd.disabled = on;
        if (els.easeGrab) els.easeGrab.disabled = on;
        if (els.easeGrid) {
            var easeBtns = els.easeGrid.querySelectorAll("button");
            for (var e = 0; e < easeBtns.length; e++) easeBtns[e].disabled = on;
        }
        if (els.keyRow) {
            var keyBtns = els.keyRow.querySelectorAll("button");
            for (var kb = 0; kb < keyBtns.length; kb++) keyBtns[kb].disabled = on;
        }
        var keyBlock = document.getElementById("lksKeyBlock");
        if (keyBlock) {
            var blockBtns = keyBlock.querySelectorAll("button");
            for (var bb = 0; bb < blockBtns.length; bb++) blockBtns[bb].disabled = on;
        }
        var layerBtns = document.querySelectorAll(".layer-modes button");
        for (var lb = 0; lb < layerBtns.length; lb++) layerBtns[lb].disabled = on;
        if (els.batchIndex) els.batchIndex.disabled = on;
        if (els.fitComps) els.fitComps.disabled = on;
        if (els.zoomApply) els.zoomApply.disabled = on;
        if (els.sendApply) els.sendApply.disabled = on;
        if (els.removeApply) els.removeApply.disabled = on;
        if (els.clearApply) els.clearApply.disabled = on;
        var toolBtns = document.querySelectorAll("#toolRow button, .anchor-grid button");
        for (var tb = 0; tb < toolBtns.length; tb++) toolBtns[tb].disabled = on;
        for (var i = 0; i < els.presets.length; i++) {
            els.presets[i].disabled = on;
        }
    }

    function nameFieldFocused() {
        var a = document.activeElement;
        if (!a || !a.classList) return false;
        return (a.classList.contains("name-part") && !a.classList.contains("name-ratio") && !a.readOnly) ||
            a.classList.contains("name-label-edit");
    }

    function parseSize(raw) {
        var n = parseInt(String(raw || "").replace(",", ".").trim(), 10);
        return isFinite(n) ? n : NaN;
    }

    function parseFps(raw) {
        var s = String(raw || "").replace(",", ".").trim();
        if (!s) return null;
        var n = parseFloat(s);
        return isFinite(n) ? n : NaN;
    }

    function pad2(n) {
        n = Math.round(Math.abs(Number(n) || 0));
        return (n < 10 ? "0" : "") + n;
    }

    function formatTimecode(sec, fps) {
        if (!(fps > 0)) fps = 30;
        var fpsR = Math.round(fps);
        if (fpsR < 1) fpsR = 30;
        var total = Math.round(Number(sec) * fps);
        if (!(total >= 0)) total = 0;
        var ff = total % fpsR;
        var rest = Math.floor(total / fpsR);
        var ss = rest % 60;
        rest = Math.floor(rest / 60);
        var mm = rest % 60;
        var hh = Math.floor(rest / 60);
        return hh + ":" + pad2(mm) + ":" + pad2(ss) + ":" + pad2(ff);
    }

    function parseTimecodeToSeconds(raw, fps) {
        var s = String(raw || "").replace(/^\s+|\s+$/g, "");
        if (!s) return null;
        if (s.indexOf(":") < 0) {
            var plain = parseFloat(s.replace(",", "."));
            return isFinite(plain) ? plain : NaN;
        }
        var bits = s.split(":");
        var h = 0, m = 0, sec = 0, f = 0;
        if (bits.length === 4) {
            h = parseInt(bits[0], 10);
            m = parseInt(bits[1], 10);
            sec = parseInt(bits[2], 10);
            f = parseInt(bits[3], 10);
        } else if (bits.length === 3) {
            m = parseInt(bits[0], 10);
            sec = parseInt(bits[1], 10);
            f = parseInt(bits[2], 10);
        } else if (bits.length === 2) {
            sec = parseInt(bits[0], 10);
            f = parseInt(bits[1], 10);
        } else {
            return NaN;
        }
        if (![h, m, sec, f].every(function (x) { return isFinite(x) && x >= 0; })) return NaN;
        if (!(fps > 0)) fps = 30;
        return h * 3600 + m * 60 + sec + (f / fps);
    }

    function parseDurInput() {
        if (!els.dur) return null;
        var raw = String(els.dur.value || "").replace(/^\s+|\s+$/g, "");
        if (!raw) return null;
        if (durIsFrames()) {
            var n = parseFloat(raw.replace(",", "."));
            return isFinite(n) ? n : NaN;
        }
        return parseTimecodeToSeconds(raw, currentFps());
    }

    function currentFps() {
        var f = parseFps(els.fps.value);
        if (f && isFinite(f) && f > 0) return f;
        if (lastInfo && isFinite(lastInfo.fps) && lastInfo.fps > 0) return lastInfo.fps;
        return 30;
    }

    function durIsFrames() {
        return !!(els.durUnit && els.durUnit.getAttribute("data-mode") === "f");
    }

    function syncDurUnit(info) {
        if (!els.dur || !els.durUnit) return;
        var frames = !!(info && info.timeFrames);
        var next = frames ? "f" : "s";
        var prev = els.durUnit.getAttribute("data-mode") || "s";
        var fps = (info && isFinite(info.fps) && info.fps > 0) ? info.fps : currentFps();
        if (next !== prev && durDirty) {
            var raw = String(els.dur.value || "").replace(/^\s+|\s+$/g, "");
            if (raw) {
                if (prev === "s" && next === "f") {
                    var sec = parseTimecodeToSeconds(raw, fps);
                    if (sec && isFinite(sec) && sec > 0) els.dur.value = String(Math.round(sec * fps));
                } else if (prev === "f" && next === "s") {
                    var fr = parseFloat(raw.replace(",", "."));
                    if (isFinite(fr) && fr > 0) els.dur.value = formatTimecode(fr / fps, fps);
                }
            }
        }
        els.durUnit.textContent = next;
        els.durUnit.setAttribute("data-mode", next);
        els.dur.placeholder = frames ? "300" : "0:00:15:00";
        els.dur.title = frames ? "Duration in frames" : "Duration as 0:00:00:00";
    }

    function durLiveText(info) {
        if (!info || !info.ok || info.durationMixed) return "";
        if (!isFinite(info.duration) || info.duration < 0) return "";
        var fps = (isFinite(info.fps) && info.fps > 0) ? info.fps : 30;
        if (durIsFrames()) return String(Math.round(info.duration * fps));
        return formatTimecode(info.duration, fps);
    }

    function setDurDirty(on) {
        durDirty = !!on;
        var field = els.dur && els.dur.parentNode;
        if (field && field.classList) {
            if (durDirty) field.classList.add("is-dirty");
            else field.classList.remove("is-dirty");
        }
        syncApplyReady();
    }

    function sizeChanged() {
        var info = lastInfo && lastInfo.ok ? lastInfo : null;
        var w = String(els.w.value || "").replace(/^\s+|\s+$/g, "");
        var h = String(els.h.value || "").replace(/^\s+|\s+$/g, "");
        var f = String(els.fps.value || "").replace(/^\s+|\s+$/g, "");
        if (w && (!info || parseSize(w) !== info.width)) return true;
        if (h && (!info || parseSize(h) !== info.height)) return true;
        if (f && (!info || !(Math.abs(parseFps(f) - info.fps) < 0.001))) return true;
        return durDirty;
    }

    var renameSeq = 0;
    var renameTimer = null;

    function setRenameReady(ready) {
        if (!els.nameApply) return;
        els.nameApply.classList.toggle("is-quiet", !ready);
    }

    function syncRenameReady() {
        var seq = ++renameSeq;
        var payload = JSON.stringify(JSON.stringify(nameSpec()));
        var call = "typeof swissNamePending === 'function' ? swissNamePending(" + payload + ") : '{\"ok\":false}'";
        evalAE(call).then(function (res) {
            if (seq !== renameSeq) return;
            setRenameReady(!!(res && res.ok && res.changed > 0));
        });
    }

    function queueRenameReady() {
        if (renameTimer) clearTimeout(renameTimer);
        renameTimer = setTimeout(function () {
            renameTimer = null;
            syncRenameReady();
        }, 120);
    }

    function syncApplyReady() {
        if (!els.apply) return;
        if (sizeChanged()) els.apply.classList.remove("is-quiet");
        else els.apply.classList.add("is-quiet");
    }

    function showLiveDur(info) {
        if (!els.dur || durDirty) return;
        els.dur.value = durLiveText(info);
        setDurDirty(false);
    }

    function onDurInput() {
        if (!els.dur) return;
        var live = durLiveText(lastInfo);
        var raw = String(els.dur.value || "").replace(/^\s+|\s+$/g, "");
        setDurDirty(raw !== live);
    }

    function onDurBlur() {
        if (!els.dur) return;
        var raw = String(els.dur.value || "").replace(/^\s+|\s+$/g, "");
        if (!raw || raw === durLiveText(lastInfo)) {
            setDurDirty(false);
            showLiveDur(lastInfo);
        }
    }

    function editedDuration() {
        if (!durDirty) return null;
        return parseDurInput();
    }

    function markPreset(w, h) {
        for (var i = 0; i < els.presets.length; i++) {
            var btn = els.presets[i];
            var match = Number(btn.getAttribute("data-w")) === w &&
                Number(btn.getAttribute("data-h")) === h;
            if (match) btn.classList.add("on");
            else btn.classList.remove("on");
        }
    }

    var NAME_FACTORY = [
        { label: "num", value: "000", role: "" },
        { label: "p000", value: "p001", role: "pcode" },
        { label: "app", value: "", role: "" },
        { label: "size", value: "", role: "size" },
        { label: "lang", value: "EN", role: "" },
        { label: "UGC", value: "", role: "" },
        { label: "ver", value: "", role: "" },
        { label: "M", value: "M", role: "" },
        { label: "tag", value: "", role: "" },
        { label: "mus", value: "", role: "" },
        { label: "time", value: "15s", role: "" }
    ];
    var NAME_LIMIT = 18;
    var NAME_KEY = "zwissknife.nameDefaults";
    var nameLoadGen = 0;
    var pUserValue = null;
    var nameLayoutEdit = false;

    function noteNameEdit() {
        nameLoadGen++;
    }

    function rememberNameDefaults(spec) {
        try {
            window.localStorage.setItem(NAME_KEY, JSON.stringify({
                parts: spec.parts || [],
                labels: spec.labels || [],
                roles: spec.roles || []
            }));
        } catch (eRemember) {}
    }

    function readLocalNameDefaults() {
        var raw = "";
        var data;
        try { raw = window.localStorage.getItem(NAME_KEY) || ""; } catch (eRead) { raw = ""; }
        if (!raw) return null;
        try { data = JSON.parse(raw); } catch (eParse) { return null; }
        if (!data || !data.parts || !data.parts.length) return null;
        return data;
    }

    function cleanLabel(s) {
        return String(s || "").replace(/^\s+|\s+$/g, "").replace(/\s+/g, "").slice(0, 8);
    }

    function nameInputs() {
        if (!els.nameFields) return [];
        return els.nameFields.querySelectorAll(".name-part");
    }

    function nameInputByRole(role) {
        var inputs = nameInputs();
        var i;
        for (i = 0; i < inputs.length; i++) {
            if ((inputs[i].getAttribute("data-role") || "") === role) return inputs[i];
        }
        return null;
    }

    function createNameField(spec) {
        var field = document.createElement("div");
        var input = document.createElement("input");
        var hint = document.createElement("span");
        var remove = document.createElement("button");
        field.className = "name-field";
        input.className = "name-part" + (spec.role === "size" ? " name-ratio" : "");
        input.setAttribute("autocomplete", "off");
        input.setAttribute("spellcheck", "false");
        input.setAttribute("data-tip", "Name an empty field");
        if (spec.role) input.setAttribute("data-role", spec.role);
        input.value = spec.role === "size" ? (spec.value || "9x16") : (spec.value || "");
        if (spec.role === "size") {
            input.readOnly = true;
            input.tabIndex = -1;
        }
        hint.textContent = spec.label || "tag";
        remove.type = "button";
        remove.className = "name-x";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove field");
        remove.setAttribute("data-tip", "Remove this field");
        field.appendChild(input);
        field.appendChild(hint);
        field.appendChild(remove);
        if (cleanPart(input.value)) field.classList.add("is-filled");
        return field;
    }

    function fieldsFromSaved(parts, labels, roles) {
        var out = [];
        var i, role, label;
        if (!parts) {
            for (i = 0; i < NAME_FACTORY.length; i++) {
                out.push({ label: NAME_FACTORY[i].label, value: NAME_FACTORY[i].value, role: NAME_FACTORY[i].role });
            }
            return out;
        }
        for (i = 0; i < parts.length && i < 24; i++) {
            role = (roles && roles.length) ? String(roles[i] || "") : (i < NAME_FACTORY.length ? NAME_FACTORY[i].role : "");
            label = (labels && labels[i]) ? cleanLabel(labels[i]) : (i < NAME_FACTORY.length ? NAME_FACTORY[i].label : "tag");
            out.push({
                label: label || "tag",
                value: parts[i] != null ? String(parts[i]) : "",
                role: role
            });
        }
        return out.length ? out : fieldsFromSaved(null);
    }

    function renderNameFields(fields) {
        var box = els.nameFields;
        var i;
        if (!box) return;
        box.innerHTML = "";
        for (i = 0; i < fields.length; i++) box.appendChild(createNameField(fields[i]));
        if (lastInfo) fillNameFields(lastInfo);
        else updateNamePreview();
        syncNameLayoutMode();
        queueRenameReady();
    }

    function editNameLabel(field) {
        var hint, editor, done;
        if (!field || field.classList.contains("is-naming")) return;
        hint = field.querySelector("span");
        if (!hint) return;
        editor = document.createElement("input");
        editor.className = "name-label-edit";
        editor.setAttribute("maxlength", "8");
        editor.setAttribute("aria-label", "Field label");
        editor.value = hint.textContent || "";
        done = false;
        field.classList.add("is-naming");
        field.insertBefore(editor, hint);
        editor.focus();
        editor.select();
        function commit(cancel) {
            var next, input;
            if (done) return;
            done = true;
            next = cancel ? (cleanLabel(hint.textContent) || "tag") : (cleanLabel(editor.value) || "tag");
            if (!cancel) noteNameEdit();
            hint.textContent = next;
            field.classList.remove("is-naming");
            if (editor.parentNode) editor.parentNode.removeChild(editor);
            input = field.querySelector(".name-part");
            if (input) syncNameHint(input);
        }
        editor.addEventListener("keydown", function (e) {
            e.stopPropagation();
            if (e.key === "Enter") {
                e.preventDefault();
                commit(false);
            } else if (e.key === "Escape") {
                e.preventDefault();
                commit(true);
            }
        });
        editor.addEventListener("blur", function () { commit(false); });
    }

    function addNameField() {
        var field;
        if (nameInputs().length >= NAME_LIMIT) {
            setStatus(els.nameStatus, NAME_LIMIT + " fields is the limit", "err");
            return;
        }
        noteNameEdit();
        field = createNameField({ label: "tag", value: "", role: "" });
        els.nameFields.appendChild(field);
        syncNameLayoutMode();
        updateNamePreview();
        editNameLabel(field);
    }

    function removeNameField(field) {
        if (!nameLayoutEdit) return;
        if (!field || nameInputs().length <= 1) {
            setStatus(els.nameStatus, "Keep at least one field", "err");
            return;
        }
        noteNameEdit();
        if (field.parentNode) field.parentNode.removeChild(field);
        updateNamePreview();
        queueRenameReady();
    }

    function syncNameLayoutMode() {
        var tip, inputs, i, input, locked;
        if (els.nameFields) {
            if (nameLayoutEdit) els.nameFields.classList.add("is-editing");
            else els.nameFields.classList.remove("is-editing");
        }
        if (els.nameEdit) {
            if (nameLayoutEdit) els.nameEdit.classList.add("on");
            else els.nameEdit.classList.remove("on");
            els.nameEdit.setAttribute("aria-pressed", nameLayoutEdit ? "true" : "false");
            els.nameEdit.setAttribute(
                "data-tip",
                nameLayoutEdit
                    ? "Done editing"
                    : "Edit the fields"
            );
        }
        tip = nameLayoutEdit
            ? "Drag reorders. Double-click renames"
            : "Name this field";
        inputs = nameInputs();
        for (i = 0; i < inputs.length; i++) {
            input = inputs[i];
            input.setAttribute("data-tip", tip);
            if (nameLayoutEdit) {
                input.readOnly = true;
                input.tabIndex = -1;
            } else {
                locked = (input.getAttribute("data-role") || "") === "size" || input.classList.contains("mixed");
                input.readOnly = locked;
                if (locked) input.tabIndex = -1;
                else input.removeAttribute("tabIndex");
            }
        }
        if (!nameLayoutEdit && nameDrag) endNameDrag(false);
    }

    function setNameLayoutEdit(on) {
        nameLayoutEdit = !!on;
        syncNameLayoutMode();
        if (els.nameEdit && els.nameEdit.blur) els.nameEdit.blur();
    }

    function toggleNameLayoutEdit() {
        if (busy) return;
        setNameLayoutEdit(!nameLayoutEdit);
    }

    var nameDrag = null;

    function nameFieldFromNode(node) {
        while (node && node !== els.nameFields) {
            if (node.classList && node.classList.contains("name-field")) return node;
            node = node.parentNode;
        }
        return null;
    }

    function nearestNameField(x, y, skip) {
        var fields = els.nameFields.querySelectorAll(".name-field");
        var best = null;
        var bestD = 1e15;
        var i, r, dx, dy, d;
        for (i = 0; i < fields.length; i++) {
            if (fields[i] === skip) continue;
            r = fields[i].getBoundingClientRect();
            dx = x - (r.left + r.width / 2);
            dy = y - (r.top + r.height / 2);
            d = dx * dx + dy * dy;
            if (d < bestD) {
                bestD = d;
                best = fields[i];
            }
        }
        return best;
    }

    function clearNameDropMark() {
        var nodes, i;
        if (!els.nameFields) return;
        nodes = els.nameFields.querySelectorAll(".is-drop-before, .is-drop-after");
        for (i = 0; i < nodes.length; i++) {
            nodes[i].classList.remove("is-drop-before");
            nodes[i].classList.remove("is-drop-after");
        }
    }

    function nameDropAt(x, y) {
        var over = nearestNameField(x, y, nameDrag.field);
        var rect;
        if (!over) return null;
        rect = over.getBoundingClientRect();
        return { field: over, after: x > rect.left + rect.width / 2 };
    }

    function markNameDrop(x, y) {
        var hit, ref;
        clearNameDropMark();
        hit = nameDropAt(x, y);
        if (!hit) {
            nameDrag.ref = nameDrag.field;
            return;
        }
        ref = hit.after ? hit.field.nextSibling : hit.field;
        nameDrag.ref = ref;
        if (ref === nameDrag.field || nameDrag.field.nextSibling === ref) return;
        hit.field.classList.add(hit.after ? "is-drop-after" : "is-drop-before");
    }

    function beginNameDrag() {
        nameDrag.on = true;
        nameDrag.field.classList.add("is-dragging");
        document.documentElement.classList.add("is-name-sorting");
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    function commitNameDrag() {
        var field = nameDrag.field;
        var ref = nameDrag.ref;
        if (!field || ref === field || field.nextSibling === ref) return false;
        els.nameFields.insertBefore(field, ref || null);
        return true;
    }

    function swallowNameDragClick(e) {
        var t = e.target;
        if (t && (t === els.nameEdit || (els.nameEdit && els.nameEdit.contains(t)) ||
            t === els.nameAdd || (els.nameAdd && els.nameAdd.contains(t)) ||
            t === els.nameSave || (els.nameSave && els.nameSave.contains(t)) ||
            t === els.nameApply || (els.nameApply && els.nameApply.contains(t)))) {
            document.removeEventListener("click", swallowNameDragClick, true);
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        document.removeEventListener("click", swallowNameDragClick, true);
    }

    function endNameDrag(swallowClick) {
        var moved, wasOn;
        if (!nameDrag) return;
        wasOn = nameDrag.on;
        moved = swallowClick && wasOn ? commitNameDrag() : false;
        document.removeEventListener("mousemove", onNameDragMove);
        document.removeEventListener("mouseup", onNameDragUp);
        window.removeEventListener("blur", onNameDragBlur);
        document.documentElement.classList.remove("is-name-sorting");
        if (nameDrag.field) nameDrag.field.classList.remove("is-dragging");
        clearNameDropMark();
        nameDrag = null;
        if (swallowClick && wasOn) document.addEventListener("click", swallowNameDragClick, true);
        if (moved) {
            noteNameEdit();
            updateNamePreview();
            queueRenameReady();
        }
    }

    function onNameDragMove(e) {
        var dx, dy;
        if (!nameDrag) return;
        dx = e.clientX - nameDrag.x;
        dy = e.clientY - nameDrag.y;
        if (!nameDrag.on) {
            if (dx * dx + dy * dy < 16) return;
            beginNameDrag();
        }
        e.preventDefault();
        markNameDrop(e.clientX, e.clientY);
    }

    function onNameDragUp() {
        endNameDrag(true);
    }

    function onNameDragBlur() {
        endNameDrag(false);
    }

    function onNameDragDown(e) {
        var t, field;
        if (!nameLayoutEdit || e.button !== 0 || nameDrag) return;
        t = e.target;
        if (!t || !t.classList) return;
        if (t.classList.contains("name-x") || t.classList.contains("name-label-edit")) return;
        field = nameFieldFromNode(t);
        if (!field || field.classList.contains("is-naming")) return;
        nameDrag = { field: field, x: e.clientX, y: e.clientY, on: false, moved: false };
        document.addEventListener("mousemove", onNameDragMove);
        document.addEventListener("mouseup", onNameDragUp);
        window.addEventListener("blur", onNameDragBlur);
    }

    function applyNameDefaults(parts, labels, roles) {
        renderNameFields(fieldsFromSaved(parts, labels, roles));
    }

    function partsForSave() {
        var parts = getNameParts();
        var roles = getNameRoles();
        var labels = getNameLabels();
        var i;
        for (i = 0; i < roles.length; i++) {
            if (roles[i] === "size") parts[i] = "";
        }
        var pInput = nameInputByRole("pcode");
        if (pInput && pInput.classList.contains("mixed") && pUserValue != null) {
            for (i = 0; i < roles.length; i++) {
                if (roles[i] === "pcode") parts[i] = cleanPart(pUserValue);
            }
        }
        return { parts: parts, labels: labels, roles: roles };
    }

    function loadNameDefaults() {
        var gen = ++nameLoadGen;
        var local = readLocalNameDefaults();
        if (local) applyNameDefaults(local.parts, local.labels, local.roles);
        else applyNameDefaults(null);
        evalAE("swissLoadNameDefaults()").then(function (res) {
            if (gen !== nameLoadGen) return;
            if (local) return;
            if (res && res.ok && res.parts && res.parts.length) {
                applyNameDefaults(res.parts, res.labels, res.roles);
                rememberNameDefaults({ parts: res.parts, labels: res.labels || [], roles: res.roles || [] });
            }
        });
    }

    function saveNameDefaults() {
        if (busy) return;
        var spec = partsForSave();
        noteNameEdit();
        rememberNameDefaults(spec);
        setBusy(true);
        evalAE("swissSaveNameDefaults(" + JSON.stringify(JSON.stringify(spec)) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.nameStatus, (res && res.error) || "Could not save defaults", "err");
                return;
            }
            applyNameDefaults(spec.parts, spec.labels, spec.roles);
            setStatus(els.nameStatus, "Defaults saved", "ok");
        });
    }

    function getNameParts() {
        var inputs = nameInputs();
        var out = [];
        var i;
        for (i = 0; i < inputs.length; i++) out[i] = cleanPart(inputs[i].value);
        return out;
    }

    function getNameRoles() {
        var inputs = nameInputs();
        var out = [];
        var i;
        for (i = 0; i < inputs.length; i++) out[i] = inputs[i].getAttribute("data-role") || "";
        return out;
    }

    function getNameLabels() {
        var fields = els.nameFields ? els.nameFields.querySelectorAll(".name-field") : [];
        var out = [];
        var i, span;
        for (i = 0; i < fields.length; i++) {
            span = fields[i].querySelector("span");
            out[i] = span ? (cleanLabel(span.textContent) || "tag") : "tag";
        }
        return out;
    }

    function nameSpec() {
        return { parts: getNameParts(), roles: getNameRoles() };
    }

    function buildName(parts, ratio, pKeep) {
        var roles = getNameRoles();
        var bits = [];
        var i, role, bit;
        for (i = 0; i < parts.length; i++) {
            role = roles[i] || "";
            if (role === "size") bit = ratio;
            else if (role === "pcode" && pKeep) bit = pKeep;
            else bit = parts[i] || "";
            if (bit) bits.push(bit);
        }
        return bits.join("_");
    }

    function ratioLabel(info) {
        if (info && info.ratios && info.ratios.length > 1) return "{size}";
        if (info && info.ratio) return info.ratio;
        if (info) return ratioFromSize(info.width, info.height);
        return "9x16";
    }

    function syncNameHint(input) {
        var field = input.parentNode;
        if (!field || !field.classList) return;
        if (String(input.value || "").replace(/^\s+|\s+$/g, "")) field.classList.add("is-filled");
        else field.classList.remove("is-filled");
    }

    function syncAllNameHints() {
        var inputs = nameInputs();
        var i;
        for (i = 0; i < inputs.length; i++) syncNameHint(inputs[i]);
    }

    function updateNamePreview() {
        var size = nameInputByRole("size");
        var pInput = nameInputByRole("pcode");
        var ratio = size ? (cleanPart(size.value) || "9x16") : "";
        var pKeep = (pInput && pInput.classList.contains("mixed")) ? "{p000}" : "";
        var name = buildName(getNameParts(), ratio, pKeep);
        els.namePreview.textContent = name || "000_p001_9x16_EN_M_15s";
        els.namePreview.title = els.namePreview.textContent;
        syncAllNameHints();
    }

    function setLockedRatio(ratio) {
        var input = nameInputByRole("size");
        if (!input) {
            updateNamePreview();
            return;
        }
        input.value = ratio || "9x16";
        if (ratio === "{size}") input.classList.add("mixed");
        else input.classList.remove("mixed");
        updateNamePreview();
    }

    function setPMixed(mixed) {
        var input = nameInputByRole("pcode");
        if (!input) return;
        if (mixed) {
            if (!input.classList.contains("mixed")) pUserValue = input.value;
            input.value = "{p000}";
            input.classList.add("mixed");
        } else if (input.classList.contains("mixed")) {
            input.value = pUserValue != null ? pUserValue : "";
            input.classList.remove("mixed");
        }
        syncNameLayoutMode();
        updateNamePreview();
    }

    function fillNameFields(info) {
        if (!info || !info.ok) return;
        setLockedRatio(ratioLabel(info));
        setPMixed(!!(info.pcodes && info.pcodes.length > 1));
    }

    function nestedFpsOn() {
        return !!(els.fpsNested && els.fpsNested.checked);
    }

    function syncNestedWarn() {
        syncHotCheck(els.fpsNested);
    }

    function bgAllOn() {
        return !!(els.bgAll && els.bgAll.checked);
    }

    function syncHotCheck(input) {
        var lab = input && input.parentNode;
        if (!lab || !lab.classList) return;
        if (input.checked) lab.classList.add("is-hot");
        else lab.classList.remove("is-hot");
    }

    function setSizeHints(info) {
        var ok = !!(info && info.ok);
        els.w.placeholder = ok && info.width ? String(info.width) : "1080";
        els.h.placeholder = ok && info.height ? String(info.height) : "1920";
        els.fps.placeholder = ok && isFinite(info.fps) && info.fps > 0 ? formatFps(info.fps) : "30";
    }

    function fillFields(info) {
        if (!info || !info.ok) return;
        setSizeHints(info);
        markPreset(info.width, info.height);
        fillNameFields(info);
        syncDurUnit(info);
        showLiveDur(info);
        syncApplyReady();
    }

    function formatFps(n) {
        if (!isFinite(n)) return "";
        var s = (Math.round(n * 1000) / 1000).toString();
        return s;
    }

    function applySize(w, h, fps, dur, durFrames) {
        if (busy) return;
        var hasW = isFinite(w);
        var hasH = isFinite(h);
        var hasFps = fps !== null && isFinite(fps);
        var hasDur = dur !== null && isFinite(dur) && dur > 0;

        if ((hasW && !hasH) || (!hasW && hasH)) {
            setStatus(els.status, "Enter both width and height", "err");
            return;
        }
        if (!hasW && !hasH && !hasFps && !hasDur) {
            setStatus(els.status, "Enter size, FPS or duration", "err");
            return;
        }

        var nested = hasFps && nestedFpsOn() ? "1" : "0";
        var args = [
            hasW ? String(w) : "null",
            hasH ? String(h) : "null",
            hasFps ? String(fps) : "null",
            nested,
            hasDur ? String(dur) : "null",
            hasDur && durFrames ? "1" : "0"
        ];

        setBusy(true);
        evalAE("swissApplySize(" + args.join(",") + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not apply size", "err");
                return;
            }
            lastInfo = res;
            els.w.value = "";
            els.h.value = "";
            els.fps.value = "";
            if (hasDur) setDurDirty(false);
            fillFields(res);
            var bits = [];
            if (hasW && hasH) bits.push(res.width + "×" + res.height);
            if (hasFps) bits.push(formatFps(res.fps) + " fps");
            if (hasDur) {
                if (durFrames) bits.push(Math.round(dur) + " f");
                else bits.push(formatTimecode(dur, (res && res.fps) || currentFps()));
            }
            var n = res.count || 0;
            var extra = (hasFps && nested === "1") ? " · inside" : "";
            setStatus(els.status, (n === 1 ? "1 comp" : n + " comps") + " → " + bits.join(" · ") + extra, "ok");
        });
    }

    function bindNulls() {
        if (busy) return;
        setBusy(true);
        evalAE("swissBindNulls()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not add nulls", "err");
                return;
            }
            var n = res.count || 0;
            var text = res.removed
                ? (n === 1 ? "1 null removed" : n + " nulls removed")
                : (n === 1 ? "1 null" : n + " nulls") + " → Essential Graphics";
            if (res.comp) text += " · " + res.comp;
            if (res.egFailed) text += " · failed " + res.egFailed;
            setStatus(els.status, text, res.egFailed ? "err" : "ok");
        });
    }

    function setBgColor(hex, save) {
        var s = String(hex || "").replace(/^#/, "").toUpperCase();
        if (!/^[0-9A-F]{6}$/.test(s)) s = BG_DEFAULT;
        bgHex = s;
        if (els.bgSwatch) els.bgSwatch.style.background = "#" + s;
        if (els.bg) els.bg.setAttribute("data-tip", "Background #" + s);
        if (save) {
            try { window.localStorage.setItem(BG_KEY, s); } catch (eSave) {}
        }
        paintColorPop();
    }

    function loadBgColor() {
        var saved = null;
        try { saved = window.localStorage.getItem(BG_KEY); } catch (eLoad) {}
        setBgColor(saved || BG_DEFAULT, false);
    }

    function hexByte(v) {
        var s = Math.round(Math.max(0, Math.min(255, v))).toString(16);
        return s.length < 2 ? "0" + s : s;
    }

    function hexToRgb(hex) {
        var s = String(hex || "").replace("#", "");
        var n;
        if (s.length < 6) s = "000000";
        n = parseInt(s.substring(0, 6), 16);
        if (isNaN(n)) n = 0;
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
        return hexByte((r + m) * 255) + hexByte((g + m) * 255) + hexByte((b + m) * 255);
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

    function colorPop() {
        return document.getElementById("colorPop");
    }

    function paintColorPop() {
        var pop = colorPop();
        var sv = document.getElementById("colorSv");
        var dot = document.getElementById("colorDot");
        var hue = document.getElementById("colorHue");
        var hex = document.getElementById("colorHex");
        var rgb;
        if (!pop || pop.hasAttribute("hidden") || !sv || !dot || !hue || !hex) return;
        if (!bgDrag) {
            rgb = hexToRgb(bgHex);
            bgHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        }
        sv.style.background = "linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, hsl(" + Math.round(bgHsv.h) + ",100%,50%))";
        dot.style.left = (bgHsv.s * 100) + "%";
        dot.style.top = ((1 - bgHsv.v) * 100) + "%";
        if (document.activeElement !== hue) hue.value = String(Math.round(bgHsv.h));
        if (document.activeElement !== hex) hex.value = "#" + (bgHex || BG_DEFAULT);
    }

    function placeColorPop() {
        var pop = colorPop();
        if (!pop || !els.bg) return;
        var rect = els.bg.getBoundingClientRect();
        var left = rect.right - 168;
        var top = rect.bottom + 6;
        if (left < 8) left = 8;
        if (top + 180 > window.innerHeight) top = Math.max(8, rect.top - 186);
        pop.style.left = left + "px";
        pop.style.top = top + "px";
    }

    function openColorPop() {
        var pop = colorPop();
        var rgb = hexToRgb(bgHex);
        if (!pop) return;
        bgHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        bgGesture = bgHex;
        pop.removeAttribute("hidden");
        placeColorPop();
        paintColorPop();
    }

    function closeColorPop() {
        var pop = colorPop();
        if (pop) pop.setAttribute("hidden", "");
        bgDrag = false;
    }

    function applyBg() {
        var hex;
        bgWantApply = true;
        if (busy) return;
        bgWantApply = false;
        hex = bgHex;
        setBusy(true);
        setBgColor(hex, true);
        evalAE("swissApplyBg(" + JSON.stringify(hex) + "," + (bgAllOn() ? "1" : "0") + ")").then(function (out) {
            setBusy(false);
            if (!out || !out.ok) {
                setStatus(els.status, (out && out.error) || "Could not set background", "err");
            } else {
                var n = out.count || 0;
                var who = (out.all ? "all " : "") + n + (n === 1 ? " comp" : " comps");
                setStatus(els.status, who + " → bg #" + bgHex, "ok");
            }
            if (bgWantApply || bgHex !== hex) applyBg();
        });
    }

    function showBg(hex) {
        bgDrag = true;
        setBgColor(hex, false);
        bgDrag = false;
    }

    function commitBg(hex) {
        var next = String(hex || "").replace(/^#/, "").toUpperCase();
        if (!/^[0-9A-F]{6}$/.test(next)) return;
        showBg(next);
        if (next === bgGesture) return;
        bgGesture = next;
        applyBg();
    }

    function pickSv(event) {
        var box = document.getElementById("colorSv");
        var rect;
        var s;
        var v;
        if (!box) return;
        rect = box.getBoundingClientRect();
        s = (event.clientX - rect.left) / Math.max(rect.width, 1);
        v = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1);
        bgHsv.s = Math.max(0, Math.min(1, s));
        bgHsv.v = Math.max(0, Math.min(1, v));
        bgDrag = true;
        setBgColor(hsvToHex(bgHsv.h, bgHsv.s, bgHsv.v), false);
    }

    function extensionPath() {
        var ext = "";
        try { ext = String(cs.getSystemPath("extension") || ""); } catch (eExt) { ext = ""; }
        return ext.replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function nodeRequire() {
        if (typeof window !== "undefined" && window.cep_node && window.cep_node.require) return window.cep_node.require;
        if (typeof require === "function") return require;
        return null;
    }

    function useSampled(hex) {
        var rgb = hexToRgb(hex);
        bgIgnoreUntil = Date.now() + 600;
        bgHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        commitBg(hex);
    }

    function sampleBg() {
        var req;
        var root;
        var script;
        var cp;
        var fs;
        if (busy || bgSampling) return;
        req = nodeRequire();
        root = extensionPath();
        script = root ? (root + "/host/sample-color.swift") : "";
        if (!req || !script) {
            setStatus(els.status, "Eyedropper is unavailable in this panel.", "err");
            return;
        }
        try {
            fs = req("fs");
            cp = req("child_process");
        } catch (eReq) {
            setStatus(els.status, "Eyedropper is unavailable in this panel.", "err");
            return;
        }
        if (!fs.existsSync(script)) {
            setStatus(els.status, "Missing the color sampler.", "err");
            return;
        }
        if (!fs.existsSync("/usr/bin/swift")) {
            setStatus(els.status, "Install Xcode Command Line Tools: xcode-select --install", "err");
            return;
        }
        bgSampling = true;
        setStatus(els.status, "Click a color on screen.");
        cp.execFile("/usr/bin/swift", [script], { timeout: 120000 }, function (err, stdout) {
            var hex = String(stdout || "").trim().split(/\s+/).pop();
            bgSampling = false;
            if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
                useSampled(hex);
                return;
            }
            if (err && Number(err.code) === 2) {
                setStatus(els.status, "");
                return;
            }
            setStatus(els.status, "Couldn't pick a color.", "err");
        });
    }

    function bindColorPop() {
        var sv = document.getElementById("colorSv");
        var hue = document.getElementById("colorHue");
        var hex = document.getElementById("colorHex");
        var pick = document.getElementById("colorPick");
        if (els.bg) els.bg.addEventListener("click", function () {
            var pop;
            if (busy) return;
            pop = colorPop();
            if (!pop) return;
            if (pop.hasAttribute("hidden")) openColorPop();
            else closeColorPop();
        });
        if (sv) sv.addEventListener("mousedown", function (event) {
            if (Date.now() < bgIgnoreUntil) return;
            event.preventDefault();
            bgGesture = bgHex;
            pickSv(event);
        });
        document.addEventListener("mousemove", function (event) {
            if (!bgDrag || Date.now() < bgIgnoreUntil) return;
            pickSv(event);
        });
        document.addEventListener("mouseup", function () {
            if (!bgDrag) return;
            bgDrag = false;
            if (bgHex !== bgGesture) {
                bgGesture = bgHex;
                applyBg();
            }
        });
        if (hue) {
            hue.addEventListener("input", function () {
                bgHsv.h = Number(this.value) || 0;
                showBg(hsvToHex(bgHsv.h, bgHsv.s, bgHsv.v));
            });
            hue.addEventListener("change", function () {
                commitBg(hsvToHex(bgHsv.h, bgHsv.s, bgHsv.v));
            });
        }
        if (hex) hex.addEventListener("input", function () {
            var text = String(this.value || "").trim();
            var rgb;
            if (text.charAt(0) !== "#") text = "#" + text;
            if (!/^#[0-9a-fA-F]{6}$/.test(text)) return;
            rgb = hexToRgb(text);
            bgHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
            commitBg(text);
        });
        if (pick) pick.addEventListener("click", sampleBg);
        document.addEventListener("mousedown", function (event) {
            var pop = colorPop();
            if (!pop || pop.hasAttribute("hidden")) return;
            if (pop.contains(event.target)) return;
            if (els.bg && (event.target === els.bg || els.bg.contains(event.target))) return;
            closeColorPop();
        });
        window.addEventListener("scroll", function () {
            var pop = colorPop();
            if (pop && !pop.hasAttribute("hidden")) placeColorPop();
        }, true);
    }

    function resetSizeFields() {
        els.w.value = "";
        els.h.value = "";
        els.fps.value = "";
        setDurDirty(false);
        showLiveDur(lastInfo);
        markPreset(-1, -1);
        els.w.focus();
    }

    function applyFromFields() {
        var wRaw = String(els.w.value || "").replace(/^\s+|\s+$/g, "");
        var hRaw = String(els.h.value || "").replace(/^\s+|\s+$/g, "");
        var fpsRaw = String(els.fps.value || "").replace(/^\s+|\s+$/g, "");
        var durRaw = durDirty && els.dur ? String(els.dur.value || "").replace(/^\s+|\s+$/g, "") : "";
        var sizeOn = !!(wRaw || hRaw);
        var w = sizeOn ? parseSize(els.w.value) : NaN;
        var h = sizeOn ? parseSize(els.h.value) : NaN;
        var fps = fpsRaw ? parseFps(els.fps.value) : null;
        var dur = durRaw ? editedDuration() : null;
        if (durDirty && durRaw && !(dur && isFinite(dur) && dur > 0)) {
            setStatus(els.status, durIsFrames() ? "Duration: enter frames" : "Duration: use 0:00:00:00", "err");
            return;
        }
        applySize(w, h, fps, dur, durIsFrames());
    }

    function applyName() {
        if (busy) return;
        var parts = getNameParts();
        var size = nameInputByRole("size");
        var ratio = ratioLabel(lastInfo) || (size ? cleanPart(size.value) : "") || "9x16";
        var preview = buildName(parts, ratio);
        if (!preview) {
            setStatus(els.nameStatus, "Enter name parts", "err");
            return;
        }
        setBusy(true);
        evalAE("swissApplyName(" + JSON.stringify(JSON.stringify(nameSpec())) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.nameStatus, (res && res.error) || "Could not rename", "err");
                return;
            }
            lastInfo = res;
            fillNameFields(res);
            syncRenameReady();
            var n = res.count || 0;
            var mixedSize = res.ratios && res.ratios.length > 1;
            var mixedP = res.pcodes && res.pcodes.length > 1;
            var shown = (mixedSize || mixedP)
                ? buildName(parts, mixedSize ? "{size}" : (ratioLabel(res) || ratio), mixedP ? "{p000}" : "")
                : (res.name || preview);
            setStatus(els.nameStatus, (n === 1 ? "1 comp" : n + " comps") + " → " + shown, "ok");
        });
    }

    function mainTabOn() {
        var pane = document.getElementById("tabMain");
        return !!(pane && pane.classList.contains("is-on"));
    }

    function anchorToken(v) {
        var steps = [0, 0.25, 0.5, 0.75, 1];
        var labels = ["0", "0.25", "0.5", "0.75", "1"];
        var i, d, best, bestD;
        v = Number(v);
        best = -1;
        bestD = 0.02;
        if (v !== v) return "";
        for (i = 0; i < steps.length; i++) {
            d = Math.abs(v - steps[i]);
            if (d < bestD) {
                bestD = d;
                best = i;
            }
        }
        return best < 0 ? "" : labels[best];
    }

    function markAnchor(fx, fy) {
        var dots = document.querySelectorAll(".anchor-dot");
        var grid = document.querySelector(".anchor-grid");
        var tx = "";
        var ty = "";
        var key = "";
        var i;
        if (fx != null && fy != null) {
            tx = anchorToken(fx);
            ty = anchorToken(fy);
            if (tx && ty) key = tx + "," + ty;
        }
        for (i = 0; i < dots.length; i++) {
            if (key && dots[i].getAttribute("data-anchor") === key) dots[i].classList.add("is-mid");
            else dots[i].classList.remove("is-mid");
        }
        if (grid) {
            if (key) grid.classList.add("is-set");
            else grid.classList.remove("is-set");
        }
    }

    function refreshAnchorMark() {
        if (busy) return;
        evalAE("swissAnchorPeek()").then(function (res) {
            if (!res || !res.ok || res.fx == null || res.fy == null) {
                markAnchor(null, null);
                return;
            }
            markAnchor(res.fx, res.fy);
        });
    }

    function refreshInfo() {
        if (busy || nameFieldFocused()) return;
        refreshAnchorMark();
        evalAE("swissGetCompInfo()").then(function (res) {
            var idle = mainTabOn() && !els.status.classList.contains("ok") && !els.status.classList.contains("err");
            if (!res || !res.ok) {
                lastInfo = null;
                markPreset(-1, -1);
                if (res) syncDurUnit(res);
                showLiveDur(null);
                setSizeHints(null);
                syncApplyReady();
                renameSeq++;
                setRenameReady(false);
                setCompInfo("");
                applySelectionInfo(res);
                if (idle) setStatus(els.status, res && res.error ? res.error : "Select compositions in the active window");
                return;
            }
            lastInfo = res;
            fillFields(res);
            if (!nameFieldFocused()) syncRenameReady();
            var n = res.count || 0;
            setCompInfo((n === 1 ? "1 comp" : n + " comps") + " · " + res.width + "×" + res.height + " · " + formatFps(res.fps) + " fps",
                n === 1 ? (res.name || "") : "");
            applySelectionInfo(res);
            if (idle) setStatus(els.status, n === 1 ? (res.name || "1 comp") : n + " comps selected");
        });
    }

    function onPresetClick() {
        var w = Number(this.getAttribute("data-w"));
        var h = Number(this.getAttribute("data-h"));
        els.w.value = String(w);
        els.h.value = String(h);
        markPreset(w, h);
        setLockedRatio(this.getAttribute("data-ratio") || ratioFromSize(w, h));
        applySize(w, h, parseFps(els.fps.value), editedDuration(), durIsFrames());
    }

    function onFieldKey(e) {
        if (e.key === "Enter") {
            e.preventDefault();
            applyFromFields();
        }
    }

    function onNameKey(e) {
        if (e.key === "Enter") {
            e.preventDefault();
            applyName();
        }
    }

    function fillModalList(names) {
        var box = els.modalList;
        if (!box) return;
        box.innerHTML = "";
        if (!names || !names.length) {
            box.classList.add("hidden");
            return;
        }
        box.classList.remove("hidden");
        for (var i = 0; i < names.length; i++) {
            var li = document.createElement("li");
            li.textContent = names[i];
            li.title = names[i];
            box.appendChild(li);
        }
    }

    function closeModal(ok) {
        if (!els.modal) return;
        els.modal.classList.add("hidden");
        els.modal.setAttribute("aria-hidden", "true");
        fillModalList([]);
        var done = modalDone;
        modalDone = null;
        if (done) done(!!ok);
    }

    function showConfirm(title, html) {
        return new Promise(function (resolve) {
            if (!els.modal) {
                resolve(false);
                return;
            }
            modalDone = resolve;
            els.modalTitle.textContent = title || "Confirm";
            els.modalText.innerHTML = html || "";
            els.modal.classList.remove("hidden");
            els.modal.setAttribute("aria-hidden", "false");
        });
    }

    function reduceProject() {
        if (busy) return;
        setBusy(true);
        evalAE("swissReducePreview()").then(function (preview) {
            if (!preview || !preview.ok) {
                setBusy(false);
                setStatus(els.orgStatus, (preview && preview.error) || "Could not reduce project", "err");
                return;
            }
            var unused = preview.unused || 0;
            var kept = preview.kept || 0;
            if (unused === 0) {
                setBusy(false);
                setStatus(els.orgStatus, "Nothing to delete · " + kept + (kept === 1 ? " comp" : " comps") + " already use the project items", "ok");
                return;
            }
            var itemWord = unused === 1 ? "item" : "items";
            var compWord = kept === 1 ? "composition" : "compositions";
            var html = "<p>This will delete <b>" + unused + " unused " + itemWord + "</b>.</p>" +
                "<p>" + kept + " " + compWord + " and what they use will be kept.</p>";
            fillModalList(preview.names || []);
            showConfirm("Reduce Project", html).then(function (ok) {
                if (!ok) {
                    setBusy(false);
                    setStatus(els.orgStatus, "Reduce Project cancelled");
                    return;
                }
                evalAE("swissReduceProject()").then(function (res) {
                    setBusy(false);
                    if (!res || !res.ok) {
                        setStatus(els.orgStatus, (res && res.error) || "Could not reduce project", "err");
                        return;
                    }
                    var removed = res.removed || 0;
                    setStatus(els.orgStatus, "Kept " + (res.kept || kept) + (kept === 1 ? " comp" : " comps") + " · removed " + removed + (removed === 1 ? " item" : " items"), "ok");
                });
            });
        });
    }

    function collectProject() {
        if (busy) return;
        setBusy(true);
        evalAE("swissCollectFiles()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.orgStatus, (res && res.error) || "Could not collect files", "err");
                return;
            }
            setStatus(els.orgStatus, "Collect Files", "ok");
        });
    }

    function organizeProject() {
        if (busy) return;
        setBusy(true);
        evalAE("swissOrganizeProject()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.orgStatus, (res && res.error) || "Could not organize", "err");
                return;
            }
            var n = res.moved || 0;
            var where = res.folder || "folder";
            setStatus(els.orgStatus, n + (n === 1 ? " item" : " items") + " → " + where, "ok");
        });
    }

    function bindTips() {
        var wait = null;
        var tip = document.createElement("div");
        tip.className = "tip";
        tip.setAttribute("role", "tooltip");
        tip.hidden = true;
        document.body.appendChild(tip);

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
            tip.innerHTML = String(text)
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/\b(Cmd\/Ctrl|Option|Shift|Cmd|Ctrl)\b/g, "<b class=\"tip-key\">$1</b>");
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
        window.addEventListener("scroll", hide, true);
    }

    function cleanEaseName(s) {
        return String(s || "").replace(/^\s+|\s+$/g, "").replace(/\s+/g, " ").slice(0, 18);
    }

    function formatNum(n) {
        var v = Number(n);
        if (!isFinite(v)) return "";
        var r = Math.round(v * 1000) / 1000;
        var tenth = Math.round(r * 10) / 10;
        if (Math.abs(r - tenth) < 0.001) {
            if (Math.abs(tenth - Math.round(tenth)) < 0.001) return String(Math.round(tenth));
            return String(tenth);
        }
        return String(r);
    }

    function parseEaseSide(raw) {
        var s = String(raw || "").replace(",", ".").replace(/^\s+|\s+$/g, "").toLowerCase();
        if (!s || s === "-" || s === "—" || s === "lin" || s === "linear") return { linear: true, influence: 0 };
        var n = parseFloat(s);
        if (!isFinite(n)) return null;
        if (n <= 0) return { linear: true, influence: 0 };
        if (n < 0.1) n = 0.1;
        if (n > 100) n = 100;
        return { linear: false, influence: Math.round(n * 1000) / 1000 };
    }

    function easeBuiltinName(name) {
        var want = String(name || "").toLowerCase();
        var i;
        if (want === "bounce" || want === "elastic") return true;
        for (i = 0; i < EASE_BUILTIN.length; i++) {
            if (EASE_BUILTIN[i].name.toLowerCase() === want) return true;
        }
        return false;
    }

    function normalizeEasePreset(p, index) {
        if (!p || typeof p !== "object") return null;
        var name = cleanEaseName(p.name);
        if (!name || easeBuiltinName(name)) return null;
        var inn = p.inLinear ? { linear: true, influence: 0 } : parseEaseSide(p.inInfluence);
        var out = p.outLinear ? { linear: true, influence: 0 } : parseEaseSide(p.outInfluence);
        if (!inn || !out) return null;
        var inSpeed = inn.linear ? 0 : Number(p.inSpeed);
        var outSpeed = out.linear ? 0 : Number(p.outSpeed);
        return {
            id: cleanEaseName(p.id) || ("c" + index),
            name: name,
            inLinear: !!inn.linear,
            outLinear: !!out.linear,
            inInfluence: inn.influence,
            outInfluence: out.influence,
            inSpeed: isFinite(inSpeed) ? inSpeed : 0,
            outSpeed: isFinite(outSpeed) ? outSpeed : 0
        };
    }

    function easeSideText(linear, influence, speed) {
        if (linear) return "linear";
        var text = formatNum(influence) + "%";
        if (speed && Math.abs(Number(speed)) > 0.001) text += ", speed " + formatNum(speed);
        return text;
    }

    function easeTip(preset) {
        if (preset.tip) return preset.tip;
        return "In " + easeSideText(preset.inLinear, preset.inInfluence, preset.inSpeed) +
            " · out " + easeSideText(preset.outLinear, preset.outInfluence, preset.outSpeed);
    }

    function findEase(id) {
        var i;
        for (i = 0; i < EASE_BUILTIN.length; i++) {
            if (EASE_BUILTIN[i].id === id) return EASE_BUILTIN[i];
        }
        for (i = 0; i < easeCustom.length; i++) {
            if (easeCustom[i].id === id) return easeCustom[i];
        }
        return null;
    }

    function easePayload(preset) {
        return {
            inLinear: !!preset.inLinear,
            outLinear: !!preset.outLinear,
            inInfluence: preset.inLinear ? 0 : Number(preset.inInfluence) || 0,
            outInfluence: preset.outLinear ? 0 : Number(preset.outInfluence) || 0,
            inSpeed: preset.inLinear ? 0 : Number(preset.inSpeed) || 0,
            outSpeed: preset.outLinear ? 0 : Number(preset.outSpeed) || 0
        };
    }

    function easeCurvePath(preset) {
        var x0 = 4.6;
        var y0 = 12.4;
        var x1 = 19.2;
        var y1 = 3.6;
        var w = x1 - x0;
        var h = y0 - y1;
        function num(v) {
            return Math.round(v * 10) / 10;
        }
        if (preset.inLinear && preset.outLinear) {
            return "M" + x0 + " " + y0 + " L" + x1 + " " + y1;
        }
        function side(linear, influence) {
            if (linear) return 0;
            var n = Number(influence);
            if (!isFinite(n)) n = 33;
            if (n < 0) n = 0;
            if (n > 100) n = 100;
            return n / 100;
        }
        var outI = side(preset.outLinear, preset.outInfluence);
        var inI = side(preset.inLinear, preset.inInfluence);
        var c1x = x0 + w * outI;
        var c1y = y0;
        var c2x = x1 - w * inI;
        var c2y = y1;
        if (preset.outLinear) {
            c1x = x0 + w * 0.35;
            c1y = y0 - h * 0.35;
        }
        if (preset.inLinear) {
            c2x = x1 - w * 0.35;
            c2y = y1 + h * 0.35;
        }
        return "M" + x0 + " " + y0 + " C" + num(c1x) + " " + num(c1y) + " " + num(c2x) + " " + num(c2y) + " " + x1 + " " + y1;
    }

    function easeSvg() {
        var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "ease-ico");
        svg.setAttribute("viewBox", "0 0 26 16");
        svg.setAttribute("aria-hidden", "true");
        return svg;
    }

    function easeNode(svg, name, attrs) {
        var el = document.createElementNS("http://www.w3.org/2000/svg", name);
        var key;
        for (key in attrs) {
            if (Object.prototype.hasOwnProperty.call(attrs, key)) el.setAttribute(key, attrs[key]);
        }
        svg.appendChild(el);
        return el;
    }

    function easeStroke(svg, d, cls) {
        return easeNode(svg, "path", {
            d: d,
            "class": cls,
            fill: "none",
            "stroke-width": "1",
            "stroke-linecap": "round",
            "stroke-linejoin": "round"
        });
    }

    function easeDiamond(svg, cx, cy) {
        var r = 1.8;
        return easeNode(svg, "polygon", {
            points: [cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy].join(" "),
            fill: "currentColor"
        });
    }

    function easeKey(svg, x, y) {
        return easeDiamond(svg, x + 1.7, y + 1.7);
    }

    function easeEnds(svg) {
        easeKey(svg, 1.1, 11.2);
        easeKey(svg, 21.5, 1.2);
    }

    function easeLinearIcon() {
        var svg = easeSvg();
        easeStroke(svg, "M2.8 13 L23.2 3", "key-line");
        easeDiamond(svg, 2.8, 13);
        easeDiamond(svg, 23.2, 3);
        return svg;
    }

    function easeMark(svg, cx, cy) {
        return easeDiamond(svg, cx, cy);
    }

    function easeCircle(svg, cx, cy, r) {
        return easeNode(svg, "circle", {
            cx: String(cx),
            cy: String(cy),
            r: String(r == null ? 1.8 : r),
            fill: "currentColor"
        });
    }

    function easeGuide(svg, d) {
        return easeNode(svg, "path", {
            d: d,
            "class": "key-line",
            fill: "none",
            "stroke-width": "0.7",
            "stroke-linecap": "round"
        });
    }

    function easeBaseKeys(svg) {
        easeMark(svg, 2.6, 13.2);
        easeMark(svg, 23.4, 13.2);
    }

    function easeSoftIcon() {
        var svg = easeSvg();
        easeStroke(svg, "M4.2 13.2 C9.2 13.2 12.2 2.4 13 2.4 C13.8 2.4 16.8 13.2 21.8 13.2", "key-line");
        easeStroke(svg, "M11 6.2 C12 4.1 12.7 2.4 13 2.4 C13.3 2.4 14 4.1 15 6.2", "key-accent");
        easeBaseKeys(svg);
        return svg;
    }

    function easeInIcon() {
        var svg = easeSvg();
        easeStroke(svg, "M4.2 13.2 C4.2 6.2 5.2 2.4 6.6 2.4 C9.2 2.4 14.8 13.2 21.8 13.2", "key-line");
        easeStroke(svg, "M4.2 13.2 C4.2 6.2 5.2 2.4 6.6 2.4", "key-accent");
        easeBaseKeys(svg);
        return svg;
    }

    function easeOutIcon() {
        var svg = easeSvg();
        easeStroke(svg, "M4.2 13.2 C11.2 13.2 16.8 2.4 19.4 2.4 C20.8 2.4 21.8 6.2 21.8 13.2", "key-line");
        easeStroke(svg, "M19.4 2.4 C20.8 2.4 21.8 6.2 21.8 13.2", "key-accent");
        easeBaseKeys(svg);
        return svg;
    }

    function easeIcon(preset) {
        if (preset.id === "linear") return easeLinearIcon();
        if (preset.id === "soft") return easeSoftIcon();
        if (preset.id === "in") return easeInIcon();
        if (preset.id === "out") return easeOutIcon();
        var svg = easeSvg();
        var eased = !(preset.inLinear && preset.outLinear);
        easeStroke(svg, easeCurvePath(preset), eased ? "key-accent" : "key-line");
        easeKey(svg, 1.2, 10.6);
        easeKey(svg, 21.2, 1.8);
        return svg;
    }

    function easeRoundPoly(pts, round) {
        var d = "M" + pts[0][0] + " " + pts[0][1];
        var i, a, b, c, lab, lbc, ta, tc;
        for (i = 1; i < pts.length - 1; i++) {
            a = pts[i - 1];
            b = pts[i];
            c = pts[i + 1];
            lab = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
            lbc = Math.sqrt((c[0] - b[0]) * (c[0] - b[0]) + (c[1] - b[1]) * (c[1] - b[1]));
            ta = Math.min(round, lab * 0.42) / lab;
            tc = Math.min(round, lbc * 0.42) / lbc;
            d += " L" + (b[0] - (b[0] - a[0]) * ta).toFixed(2) + " " + (b[1] - (b[1] - a[1]) * ta).toFixed(2);
            d += " Q" + b[0] + " " + b[1] + " " + (b[0] + (c[0] - b[0]) * tc).toFixed(2) + " " + (b[1] + (c[1] - b[1]) * tc).toFixed(2);
        }
        d += " L" + pts[pts.length - 1][0] + " " + pts[pts.length - 1][1];
        return d;
    }

    function motionIcon(tool) {
        var svg = easeSvg();
        if (tool === "elastic") {
            easeGuide(svg, "M1 8 H25");
            easeStroke(svg, easeRoundPoly([
                [1.8, 8], [5.2, 1.6], [9.2, 14.4], [13.2, 2.6], [17, 13], [20.4, 5.2], [23, 9.6], [24.4, 8]
            ], 1.7), "key-accent");
            easeCircle(svg, 24.4, 8);
        } else {
            easeGuide(svg, "M1 14 H25");
            easeStroke(svg, "M1.8 13 C3.6 13 5 3.4 7 3.4 C9 3.4 10.6 13 12.4 13 C14 13 15 7.4 16.6 7.4 C18.2 7.4 19 13 20.4 13 C21.4 13 21.8 10.8 22.6 10.8 C23.4 10.8 23.8 13 25 13", "key-accent");
            easeCircle(svg, 24.4, 13, 2.1);
        }
        return svg;
    }

    function easeChip(preset, custom) {
        var chip = document.createElement("div");
        chip.className = "ease-chip" + (custom ? " is-custom" : "");
        chip.setAttribute("data-id", preset.id);
        chip.setAttribute("data-lks", preset.id);
        chip.setAttribute("data-home", "ease");
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ease-btn";
        btn.appendChild(easeIcon(preset));
        var label = document.createElement("span");
        label.className = "ease-name";
        label.textContent = preset.name;
        btn.appendChild(label);
        btn.setAttribute("data-tip", easeTip(preset));
        btn.disabled = busy;
        chip.appendChild(btn);
        if (custom) {
            var x = document.createElement("button");
            x.type = "button";
            x.className = "ease-x";
            x.textContent = "×";
            x.disabled = busy;
            x.setAttribute("aria-label", "Remove " + preset.name);
            x.setAttribute("data-tip", "Remove this preset");
            chip.appendChild(x);
        }
        return chip;
    }

    function motionChip(item) {
        var chip = document.createElement("div");
        chip.className = "ease-chip";
        chip.setAttribute("data-tool", item.tool);
        chip.setAttribute("data-lks", item.tool);
        chip.setAttribute("data-home", "ease");
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ease-btn";
        btn.appendChild(motionIcon(item.tool));
        var label = document.createElement("span");
        label.className = "ease-name";
        label.textContent = item.name;
        btn.appendChild(label);
        btn.setAttribute("data-tip", item.tip);
        btn.setAttribute("aria-label", item.name);
        btn.disabled = busy;
        chip.appendChild(btn);
        return chip;
    }

    function renderEaseGrid() {
        var grid = els.easeGrid;
        if (!grid) return;
        grid.innerHTML = "";
        var i;
        for (i = 0; i < KEY_MOTION.length; i++) grid.appendChild(motionChip(KEY_MOTION[i]));
        for (i = 0; i < EASE_BUILTIN.length; i++) grid.appendChild(easeChip(EASE_BUILTIN[i], false));
        for (i = 0; i < easeCustom.length; i++) grid.appendChild(easeChip(easeCustom[i], true));
        lksApply(lksLoad());
        markEaseApplied();
    }

    function easeNear(a, b) {
        return Math.abs(Number(a) - Number(b)) < 0.2;
    }

    function easeMatches(preset, sig) {
        if (!preset || !sig) return false;
        if (!!preset.inLinear !== !!sig.inLinear || !!preset.outLinear !== !!sig.outLinear) return false;
        if (!preset.inLinear && !easeNear(preset.inInfluence, sig.inInfluence)) return false;
        if (!preset.outLinear && !easeNear(preset.outInfluence, sig.outInfluence)) return false;
        if (!preset.inLinear && !easeNear(preset.inSpeed || 0, sig.inSpeed || 0)) return false;
        if (!preset.outLinear && !easeNear(preset.outSpeed || 0, sig.outSpeed || 0)) return false;
        return true;
    }

    function markEaseApplied() {
        var grid = els.easeGrid;
        var chips, i, chip, tool, on, preset;
        if (!grid) return;
        chips = grid.querySelectorAll(".ease-chip");
        for (i = 0; i < chips.length; i++) {
            chip = chips[i];
            tool = chip.getAttribute("data-tool");
            on = false;
            if (tool === "bounce") on = !!easeApplied.bounce;
            else if (tool === "elastic") on = !!easeApplied.elastic;
            else {
                preset = findEase(chip.getAttribute("data-id"));
                on = easeMatches(preset, easeApplied.ease);
            }
            if (on) chip.classList.add("is-applied");
            else chip.classList.remove("is-applied");
        }
    }

    function refreshEaseMark() {
        if (busy) return;
        evalAE("swissEasePeek()").then(function (res) {
            if (busy) return;
            if (!res || !res.ok) {
                easeApplied = { bounce: false, elastic: false, ease: null };
            } else {
                easeApplied = {
                    bounce: !!res.bounce,
                    elastic: !!res.elastic,
                    ease: res.ease || null
                };
            }
            markEaseApplied();
        });
    }

    function easeResultText(name, keys, skipped) {
        var text = name + " on " + keys + (keys === 1 ? " key" : " keys");
        if (skipped) text += ", " + skipped + " skipped";
        return text;
    }

    function applyKeyTool(mode) {
        if (busy || !mode) return;
        setBusy(true);
        setStatus(els.status, "Keys…");
        evalAE("swissApplyKeyTool(" + JSON.stringify(mode) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not set those keys", "err");
                return;
            }
            setStatus(els.status, res.message || "Done", "ok");
            refreshEaseMark();
        });
    }

    function applyEase(preset) {
        if (busy || !preset) return;
        setBusy(true);
        setStatus(els.status, "Easing…");
        evalAE("swissApplyEase(" + JSON.stringify(JSON.stringify(easePayload(preset))) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not ease keys", "err");
                return;
            }
            setStatus(els.status, easeResultText(preset.name, res.keys || 0, res.skipped || 0), "ok");
            refreshEaseMark();
        });
    }

    function persistEase(next, okMsg, done) {
        easeLoadGen++;
        setBusy(true);
        evalAE("swissSaveEasePresets(" + JSON.stringify(JSON.stringify({ presets: next })) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not save presets", "err");
                return;
            }
            easeCustom = next;
            renderEaseGrid();
            setStatus(els.status, okMsg, "ok");
            if (done) done();
        });
    }

    function suggestEaseName(res) {
        if (res.inLinear && res.outLinear) return "Linear copy";
        if (res.inLinear) return cleanEaseName("Out " + formatNum(res.outInfluence));
        if (res.outLinear) return cleanEaseName("In " + formatNum(res.inInfluence));
        return cleanEaseName(formatNum(res.inInfluence) + "-" + formatNum(res.outInfluence));
    }

    function addEasePreset() {
        if (busy) return;
        var name = cleanEaseName(els.easeName && els.easeName.value);
        if (!name) {
            setStatus(els.status, "Name the preset", "err");
            if (els.easeName) els.easeName.focus();
            return;
        }
        if (easeBuiltinName(name)) {
            setStatus(els.status, "That name is already built in", "err");
            return;
        }
        var inn = parseEaseSide(els.easeIn && els.easeIn.value);
        var out = parseEaseSide(els.easeOut && els.easeOut.value);
        if (!inn || !out) {
            setStatus(els.status, "Influence is a percent, or empty for linear", "err");
            return;
        }
        var preset = {
            id: "",
            name: name,
            inLinear: !!inn.linear,
            outLinear: !!out.linear,
            inInfluence: inn.influence,
            outInfluence: out.influence,
            inSpeed: inn.linear ? 0 : (Number(easeDraft.inSpeed) || 0),
            outSpeed: out.linear ? 0 : (Number(easeDraft.outSpeed) || 0)
        };
        var next = easeCustom.slice();
        var replaced = false;
        var i;
        for (i = 0; i < next.length; i++) {
            if (next[i].name.toLowerCase() === name.toLowerCase()) {
                preset.id = next[i].id;
                next[i] = preset;
                replaced = true;
                break;
            }
        }
        if (!replaced) {
            if (next.length >= EASE_LIMIT) {
                setStatus(els.status, "Remove a preset first", "err");
                return;
            }
            preset.id = "c" + Date.now().toString(36);
            next.push(preset);
        }
        persistEase(next, replaced ? "Preset updated" : "Preset saved", function () {
            if (els.easeName) els.easeName.value = "";
        });
    }

    function removeEase(preset) {
        if (busy || !preset) return;
        var next = [];
        var i;
        for (i = 0; i < easeCustom.length; i++) {
            if (easeCustom[i].id !== preset.id) next.push(easeCustom[i]);
        }
        persistEase(next, "Preset removed");
    }

    function onEaseGridClick(e) {
        var target = e.target;
        if (!target || !target.closest) return;
        var remove = target.closest(".ease-x");
        var chip = target.closest(".ease-chip");
        if (!chip) return;
        var btn = target.closest(".ease-btn");
        if (btn && btn.blur) btn.blur();
        var tool = chip.getAttribute("data-tool");
        if (tool) {
            applyKeyTool(tool);
            return;
        }
        var preset = findEase(chip.getAttribute("data-id"));
        if (!preset) return;
        if (remove) {
            e.preventDefault();
            removeEase(preset);
            return;
        }
        applyEase(preset);
    }

    function grabEase() {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Reading ease…");
        evalAE("swissReadEase()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not read that key", "err");
                return;
            }
            if (els.easeIn) els.easeIn.value = res.inLinear ? "" : formatNum(res.inInfluence);
            if (els.easeOut) els.easeOut.value = res.outLinear ? "" : formatNum(res.outInfluence);
            easeDraft.inSpeed = res.inLinear ? 0 : (Number(res.inSpeed) || 0);
            easeDraft.outSpeed = res.outLinear ? 0 : (Number(res.outSpeed) || 0);
            if (els.easeName && !cleanEaseName(els.easeName.value)) els.easeName.value = suggestEaseName(res);
            var msg = "Read from " + (res.property || "key");
            if (res.mixed) msg += " (first channel)";
            setStatus(els.status, msg, "ok");
            if (els.easeName) els.easeName.focus();
        });
    }

    function onEaseInfInput() {
        easeDraft.inSpeed = 0;
        easeDraft.outSpeed = 0;
    }

    function onEaseKey(e) {
        if (e.key === "Enter") {
            e.preventDefault();
            addEasePreset();
        }
    }

    function loadEasePresets() {
        var gen = ++easeLoadGen;
        evalAE("swissLoadEasePresets()").then(function (res) {
            if (gen !== easeLoadGen) return;
            if (!res || !res.ok) return;
            var next = [];
            if (res.presets && res.presets.length) {
                var i, one;
                for (i = 0; i < res.presets.length && next.length < EASE_LIMIT; i++) {
                    one = normalizeEasePreset(res.presets[i], i);
                    if (one) next.push(one);
                }
            }
            easeCustom = next;
            renderEaseGrid();
        });
    }

    function parseLayerFrames(raw, fallback) {
        var s = String(raw == null ? "" : raw).replace(",", ".").replace(/^\s+|\s+$/g, "");
        if (!s) return fallback;
        var n = parseFloat(s);
        if (!isFinite(n)) return null;
        return Math.round(n);
    }

    function layerFrames() {
        var numEl = document.getElementById("layerNum") || els.layerNum;
        var stepEl = document.getElementById("layerStep") || els.layerStep;
        var num = parseLayerFrames(numEl && numEl.value, 1);
        var step = parseLayerFrames(stepEl && stepEl.value, 1);
        if (num == null || step == null) return null;
        return { num: num, step: step };
    }

    function onLayerFrameKey(e) {
        var input, cur, next, big;
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        input = e.target;
        if (!input) return;
        e.preventDefault();
        cur = parseLayerFrames(input.value, 1);
        if (cur == null) cur = 1;
        big = e.shiftKey ? 10 : 1;
        next = e.key === "ArrowUp" ? cur + big : cur - big;
        if (input.id === "layerStep") {
            if (next < 1) next = 1;
        } else if (next < 0) {
            next = 0;
        }
        input.value = String(next);
        try { input.select(); } catch (eSel) {}
    }

    function movedLabel(res) {
        if (res && res.keys) {
            var n = res.keys;
            return n + (n === 1 ? " key" : " keys");
        }
        var layers = (res && res.layers) || 0;
        return layers + (layers === 1 ? " layer" : " layers");
    }

    function resolveFitSize() {
        var wRaw = String(els.w.value || "").replace(/^\s+|\s+$/g, "");
        var hRaw = String(els.h.value || "").replace(/^\s+|\s+$/g, "");
        if ((wRaw && !hRaw) || (!wRaw && hRaw)) return { error: "Enter both width and height" };
        var w = parseSize(wRaw || (els.w && els.w.placeholder));
        var h = parseSize(hRaw || (els.h && els.h.placeholder));
        if (!isFinite(w) || !isFinite(h)) return { error: "Enter width and height above" };
        return { w: w, h: h };
    }

    function batchIndex() {
        var raw = els.batchIndex ? String(els.batchIndex.value || "").replace(/^\s+|\s+$/g, "") : "";
        var n;
        if (!raw) return 1;
        if (!/^\d+$/.test(raw)) return NaN;
        n = parseInt(raw, 10);
        if (!(n >= 1) || n > 9999) return NaN;
        return n;
    }

    function onBatchIndexKey(e) {
        var cur, next, big;
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        cur = batchIndex();
        if (!(cur >= 1)) cur = 1;
        big = e.shiftKey ? 10 : 1;
        next = e.key === "ArrowUp" ? cur + big : cur - big;
        if (next < 1) next = 1;
        if (next > 9999) next = 9999;
        if (els.batchIndex) els.batchIndex.value = String(next);
        try { if (els.batchIndex) els.batchIndex.select(); } catch (eSel) {}
    }

    function fitComps() {
        if (busy) return;
        var size = resolveFitSize();
        if (size.error) {
            setStatus(els.status, size.error, "err");
            return;
        }
        var fpsRaw = String(els.fps.value || "").replace(/^\s+|\s+$/g, "");
        var fpsSet = !!fpsRaw;
        var fps = fpsSet ? parseFps(fpsRaw) : currentFps();
        if (fpsSet && (!(fps > 0) || fps > 999)) {
            setStatus(els.status, "FPS out of range", "err");
            return;
        }
        if (!(fps > 0)) fps = 30;
        var dur = null;
        var durRaw = durDirty && els.dur ? String(els.dur.value || "").replace(/^\s+|\s+$/g, "") : "";
        if (durDirty && durRaw) {
            dur = editedDuration();
            if (!(dur && isFinite(dur) && dur > 0)) {
                setStatus(els.status, durIsFrames() ? "Duration: enter frames" : "Duration: use 0:00:00:00", "err");
                return;
            }
        }
        var batch = batchIndex();
        if (!(batch >= 1)) {
            setStatus(els.status, "Index starts at 1", "err");
            return;
        }
        setBusy(true);
        setStatus(els.status, "Creating comps…");
        var args = [
            String(size.w),
            String(size.h),
            String(fps),
            fpsSet ? "1" : "0",
            dur != null ? String(dur) : "null",
            dur != null && durIsFrames() ? "1" : "0",
            JSON.stringify(bgHex || BG_DEFAULT),
            String(batch)
        ];
        evalAE("swissFitComps(" + args.join(",") + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not create compositions", "err");
                return;
            }
            var n = res.count || 0;
            var range = res.first && res.last && res.first !== res.last ? (res.first + "–" + res.last) : (res.first || "");
            var text = (n === 1 ? "1 comp" : n + " comps");
            if (range) text += " · " + range;
            text += " · " + res.width + "×" + res.height;
            if (res.replaced) text += " · replaced " + res.replaced;
            if (res.skipped) text += " · skipped " + res.skipped;
            if (res.failed) text += " · failed " + res.failed;
            setStatus(els.status, text, res.failed ? "err" : "ok");
        });
    }

    function zoomComps() {
        if (busy) return;
        var from = 100;
        var to = 105;
        setBusy(true);
        setStatus(els.status, "Linking transform…");
        evalAE("swissZoomComps(" + from + "," + to + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not transform those pictures", "err");
                return;
            }
            var text = "Transform " + res.from + "–" + res.to +
                " · " + res.layers + (res.layers === 1 ? " picture" : " pictures") +
                " · " + res.comps + (res.comps === 1 ? " comp" : " comps");
            if (res.master) text += " · controls in " + res.master;
            if (res.failed) text += " · failed " + res.failed;
            setStatus(els.status, text, res.failed ? "err" : "ok");
        });
    }

    function sendLayers() {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Sending layers…");
        evalAE("swissSendLayers()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not send those layers", "err");
                return;
            }
            var what = res.name ? res.name : (res.layers + (res.layers === 1 ? " layer" : " layers"));
            var text = what + " → " + res.comps + (res.comps === 1 ? " comp" : " comps");
            if (res.master) text += " · follows " + res.master;
            if (res.failed) text += " · failed " + res.failed;
            setStatus(els.status, text, res.failed ? "err" : "ok");
        });
    }

    function removeLayers() {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Removing…");
        evalAE("swissRemoveLayers()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not remove those layers", "err");
                return;
            }
            var what = res.name ? res.name : (res.layers + (res.layers === 1 ? " layer" : " layers"));
            var text = what + " removed · " + res.comps + (res.comps === 1 ? " comp" : " comps");
            setStatus(els.status, text, "ok");
        });
    }

    function clearPictures() {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Clearing…");
        evalAE("swissClearPictures()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not clear those pictures", "err");
                return;
            }
            var text = "Cleaned " + res.layers + (res.layers === 1 ? " picture" : " pictures") +
                " · " + res.comps + (res.comps === 1 ? " comp" : " comps");
            setStatus(els.status, text, "ok");
        });
    }

    function reverseLayers() {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Reversing…");
        evalAE("swissReverseLayers()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not reverse layers", "err");
                return;
            }
            var n = res.layers || 0;
            setStatus(els.status, "Reversed " + n + (n === 1 ? " layer" : " layers"), "ok");
        });
    }

    function arrangeLayers(mode, dir) {
        if (busy) return;
        var frames = layerFrames();
        if (!frames) {
            setStatus(els.status, "Num is frames, Step is layers per group", "err");
            return;
        }
        if (mode !== "align" && frames.step < 1) {
            setStatus(els.status, "Step must be at least 1", "err");
            return;
        }
        setBusy(true);
        setStatus(els.status, "Arranging…");
        var d = dir || 1;
        evalAE(
            "swissArrangeLayers(" +
                JSON.stringify(String(mode)) + "," +
                frames.num + "," +
                frames.step + "," +
                d +
            ")"
        ).then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not arrange layers", "err");
                return;
            }
            var noun = movedLabel(res);
            var usedNum = (res && res.num != null) ? res.num : frames.num;
            var usedStep = (res && res.step != null) ? res.step : frames.step;
            var groupText = "groups of " + usedStep;
            var text = "Layers arranged";
            if (mode === "align") text = "Moved to current time · " + noun;
            else if (mode === "chain") text = (res.keys ? "Sequenced · " : "Sequenced from the bottom · ") + noun +
                " · " + groupText + " (butt, Num ignored)";
            else if (mode === "stagger" || mode === "staggerUp") {
                text = (mode === "stagger" ? "Staggered from the top · " : "Staggered from the bottom · ") +
                    groupText + ", " + usedNum + " " + (usedNum === 1 ? "frame" : "frames");
            } else if (mode === "random") text = "Scattered within " + usedNum + " " + (usedNum === 1 ? "frame" : "frames") +
                " · " + groupText;
            else text = "Moved " + noun + " by " + usedNum + (usedNum === 1 ? " frame" : " frames") +
                " · " + groupText;
            setStatus(els.status, text, "ok");
        });
    }

    function toolButton(node) {
        while (node && node !== document.body) {
            if (node.tagName === "BUTTON") return node;
            node = node.parentNode;
        }
        return null;
    }

    function runAnchor(fx, fy) {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Anchor…");
        evalAE("swissAnchor(" + fx + "," + fy + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not move the anchor", "err");
                return;
            }
            markAnchor(fx, fy);
            setStatus(els.status, res.message || "Anchor", "ok");
        });
    }

    function runTool(action, alt, shift) {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Working…");
        // The panel keeps the host in memory. Load the file from disk first,
        // or a Counter click puts back the widths measured for the previous font.
        var toolsFile = extensionPath();
        var loadTools = toolsFile ? ('$.evalFile("' + esString(toolsFile + "/host/tools.jsx") + '");') : "";
        var loadCam = toolsFile ? ('$.evalFile("' + esString(toolsFile + "/host/camrig.jsx") + '");') : "";
        evalAE(loadTools + loadCam + "swissTool(" + JSON.stringify(action) + "," + (alt ? 1 : 0) + "," + (shift ? 1 : 0) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not run the tool", "err");
                return;
            }
            setStatus(els.status, res.message || "Done", "ok");
        });
    }

    function bindTools() {
        var roots = [document.getElementById("toolRow"), document.getElementById("exprRow"), document.getElementById("kitLaunch"), document.querySelector(".anchor-grid")];
        var r;
        function onToolClick(event) {
            var btn = toolButton(event.target);
            var pair, fx, fy;
            if (!btn || busy) return;
            if (btn.getAttribute("data-anchor")) {
                pair = String(btn.getAttribute("data-anchor")).split(",");
                fx = parseFloat(pair[0]);
                fy = parseFloat(pair[1]);
                if (fx !== fx || fy !== fy) return;
                runAnchor(fx, fy);
                return;
            }
            if (btn.getAttribute("data-tool")) {
                runTool(btn.getAttribute("data-tool"), event.altKey, event.shiftKey);
            }
        }
        for (r = 0; r < roots.length; r++) {
            if (roots[r]) roots[r].addEventListener("click", onToolClick);
        }
    }

    function unprecompSelection() {
        if (busy) return;
        setBusy(true);
        setStatus(els.status, "Unprecomp…");
        evalAE("swissUnprecomp()").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not unprecomp", "err");
                return;
            }
            setStatus(els.status, res.message || "Unprecomp", "ok");
        });
    }

    function precompSelection(event) {
        var together = !!(event && event.altKey);
        if (busy) return;
        setBusy(true);
        setStatus(els.status, together ? "Precomp…" : "Precomp each…");
        evalAE("swissPrecomp(" + (together ? 1 : 0) + ")").then(function (res) {
            setBusy(false);
            if (!res || !res.ok) {
                setStatus(els.status, (res && res.error) || "Could not precomp", "err");
                return;
            }
            setStatus(els.status, res.message || "Precomp", "ok");
        });
    }

    function init() {
        setupTabs();
        applyDetachedBlock();
        bindTips();
        if (els.reload) els.reload.addEventListener("click", reloadPanel);
        els.apply.addEventListener("click", applyFromFields);
        if (els.unprecomp) els.unprecomp.addEventListener("click", unprecompSelection);
        if (els.nullBind) els.nullBind.addEventListener("click", bindNulls);
        if (els.lksPrecomp) els.lksPrecomp.addEventListener("click", precompSelection);
        if (els.lksUnprecomp) els.lksUnprecomp.addEventListener("click", unprecompSelection);
        if (els.lksNullBind) els.lksNullBind.addEventListener("click", bindNulls);
        bindTools();
        els.reset.addEventListener("click", resetSizeFields);
        bindColorPop();
        loadBgColor();
        els.w.addEventListener("keydown", onFieldKey);
        els.w.addEventListener("input", syncApplyReady);
        els.h.addEventListener("input", syncApplyReady);
        els.fps.addEventListener("input", syncApplyReady);
        els.h.addEventListener("keydown", onFieldKey);
        els.fps.addEventListener("keydown", onFieldKey);
        if (els.dur) {
            els.dur.addEventListener("keydown", onFieldKey);
            els.dur.addEventListener("input", onDurInput);
            els.dur.addEventListener("blur", onDurBlur);
        }
        for (var i = 0; i < els.presets.length; i++) {
            els.presets[i].addEventListener("click", onPresetClick);
        }
        els.nameApply.addEventListener("click", applyName);
        els.nameSave.addEventListener("click", saveNameDefaults);
        els.orgApply.addEventListener("click", organizeProject);
        els.reduceApply.addEventListener("click", reduceProject);
        els.collectApply.addEventListener("click", collectProject);
        if (els.fpsNested) {
            els.fpsNested.addEventListener("change", syncNestedWarn);
            syncNestedWarn();
        }
        if (els.bgAll) {
            els.bgAll.addEventListener("change", function () { syncHotCheck(els.bgAll); });
            syncHotCheck(els.bgAll);
        }
        els.modalCancel.addEventListener("click", function () { closeModal(false); });
        els.modalOk.addEventListener("click", function () { closeModal(true); });
        els.modal.addEventListener("click", function (e) {
            if (e.target === els.modal) closeModal(false);
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && els.modal && !els.modal.classList.contains("hidden")) {
                closeModal(false);
            }
        });
        if (els.nameFields) {
            els.nameFields.addEventListener("input", function (e) {
                if (!e.target || !e.target.classList || !e.target.classList.contains("name-part")) return;
                noteNameEdit();
                updateNamePreview();
                queueRenameReady();
            });
            els.nameFields.addEventListener("keydown", function (e) {
                if (!e.target || !e.target.classList || !e.target.classList.contains("name-part")) return;
                onNameKey(e);
            });
            els.nameFields.addEventListener("click", function (e) {
                var t = e.target;
                if (!t || !t.classList || !t.classList.contains("name-x")) return;
                e.preventDefault();
                removeNameField(t.parentNode);
            });
            els.nameFields.addEventListener("mousedown", onNameDragDown);
            els.nameFields.addEventListener("dblclick", function (e) {
                var t = e.target;
                var field, input;
                if (!t || !t.classList || t.classList.contains("name-x")) return;
                field = t.parentNode;
                if (!field || !field.classList || !field.classList.contains("name-field")) return;
                input = field.querySelector(".name-part");
                if (!input || field.classList.contains("is-naming")) return;
                if (nameLayoutEdit || input.readOnly || !cleanPart(input.value)) editNameLabel(field);
            });
        }
        if (els.nameAdd) els.nameAdd.addEventListener("click", addNameField);
        if (els.nameEdit) els.nameEdit.addEventListener("click", toggleNameLayoutEdit);
        loadNameDefaults();
        if (els.layerNum) els.layerNum.addEventListener("keydown", onLayerFrameKey);
        if (els.layerStep) els.layerStep.addEventListener("keydown", onLayerFrameKey);
        if (els.batchIndex) els.batchIndex.addEventListener("keydown", onBatchIndexKey);
        if (els.fitComps) els.fitComps.addEventListener("click", fitComps);
        if (els.zoomApply) els.zoomApply.addEventListener("click", zoomComps);
        if (els.sendApply) els.sendApply.addEventListener("click", sendLayers);
        if (els.removeApply) els.removeApply.addEventListener("click", removeLayers);
        if (els.clearApply) els.clearApply.addEventListener("click", clearPictures);
        if (els.layerReverse) els.layerReverse.addEventListener("click", reverseLayers);
        var layerModes = [
            ["layerAlign", "align", 0],
            ["layerStagger", "stagger", 0],
            ["layerStaggerUp", "staggerUp", 0],
            ["layerRandom", "random", 0],
            ["layerChain", "chain", 0],
            ["layerLeft", "nudge", -1],
            ["layerRight", "nudge", 1]
        ];
        for (var lm = 0; lm < layerModes.length; lm++) {
            (function (id, mode, dir) {
                var btn = document.getElementById(id);
                if (!btn) return;
                btn.addEventListener("click", function () { arrangeLayers(mode, dir); });
            })(layerModes[lm][0], layerModes[lm][1], layerModes[lm][2]);
        }
        renderEaseGrid();
        setupLks();
        if (els.easeToggle) els.easeToggle.addEventListener("click", function () {
            if (!els.easeForm) return;
            var open = els.easeForm.hasAttribute("hidden");
            if (open) els.easeForm.removeAttribute("hidden");
            else els.easeForm.setAttribute("hidden", "");
            els.easeToggle.classList.toggle("is-open", open);
            els.easeToggle.setAttribute("aria-expanded", open ? "true" : "false");
        });
        if (els.easeGrid) els.easeGrid.addEventListener("click", onEaseGridClick);
        function onKeyRowClick(e) {
            var btn = e.target && e.target.closest ? e.target.closest("button") : null;
            var host = e.currentTarget;
            if (!btn || !host || !host.contains(btn)) return;
            if (btn.blur) btn.blur();
            applyKeyTool(btn.getAttribute("data-tool"));
        }
        if (els.keyRow) els.keyRow.addEventListener("click", onKeyRowClick);
        if (document.getElementById("lksKeyBlock")) document.getElementById("lksKeyBlock").addEventListener("click", onKeyRowClick);
        if (els.easeAdd) els.easeAdd.addEventListener("click", addEasePreset);
        if (els.easeGrab) els.easeGrab.addEventListener("click", grabEase);
        if (els.easeIn) els.easeIn.addEventListener("input", onEaseInfInput);
        if (els.easeOut) els.easeOut.addEventListener("input", onEaseInfInput);
        if (els.easeName) els.easeName.addEventListener("keydown", onEaseKey);
        if (els.easeIn) els.easeIn.addEventListener("keydown", onEaseKey);
        if (els.easeOut) els.easeOut.addEventListener("keydown", onEaseKey);
        loadEasePresets();
        updateNamePreview();
        setupLoop();
        // Workspace reset reloads every docked panel inside one PlugPlug call.
        // Talking to After Effects from that call aborts the app, so wait until
        // the reload has finished.
        setTimeout(function () {
            var hostFile = extensionPath();
            if (hostFile && window.__adobe_cep__) {
                cs.evalScript('$.evalFile("' + esString(hostFile + "/host/index.jsx") + '")', function () {});
            }
            refreshInfo();
            refreshEaseMark();
            setInterval(function () {
                refreshInfo();
                refreshEaseMark();
                if (!forcedTool()) applyDetachedTabs(document.getElementById("tabs"));
                lksMaybeReload();
            }, 900);
        }, 1000);
    }

    var LKS_KEY = "zwissKnife.lksLayout";
    var LKS_ROW = { modes: "layerModes", link: "linkRow", tools: "toolRow", acts: "kitLaunch", keys: "keyRow", ease: "easeGrid" };
    var LKS_GROUPS = { time: "modes", selects: "tools", strokes: "tools", actions: "acts" };
    var LKS_FACTORY = {
        modes: ["@time", "left", "right", "reverse", "chain"],
        time: ["align", "stagger", "staggerUp", "random"],
        link: ["fit", "transform", "send", "clear", "remove"],
        tools: ["stroke", "@strokes", "@selects", "vector", "artboard", "trim", "path", "crop", "limb", "parent"],
        selects: ["selectStroke", "selectFill", "selectPath"],
        strokes: ["extract", "merge"],
        vectors: ["vector", "artboard", "trim"],
        acts: ["@actions"],
        actions: ["duplicate", "counter"],
        keys: ["linear", "ease", "continuous", "hold", "roving", "freeze", "spatialLinear", "spatialBezier", "nearest", "fixSpatial", "speed", "overlap"],
        ease: ["bounce", "elastic", "linear", "soft", "in", "out"],
        hidden: []
    };
    var LKS_BUTTON_HOME = {};
    var lksEditing = false;
    var lksDrag = null;
    var lksTear = null;
    var lksSeen = "";

    function lksIndexButtons() {
        var rows = ["modes", "link", "tools", "keys", "acts"];
        var groups = ["time", "selects", "strokes", "actions"];
        var i, j, token;
        for (i = 0; i < rows.length; i++) {
            for (j = 0; j < LKS_FACTORY[rows[i]].length; j++) {
                token = LKS_FACTORY[rows[i]][j];
                if (token.charAt(0) !== "@") LKS_BUTTON_HOME[token] = rows[i];
            }
        }
        for (i = 0; i < groups.length; i++) {
            for (j = 0; j < LKS_FACTORY[groups[i]].length; j++) {
                LKS_BUTTON_HOME[LKS_FACTORY[groups[i]][j]] = LKS_GROUPS[groups[i]];
            }
        }
    }

    function lksCopyFactory() {
        var out = { hidden: [] };
        var k, i;
        for (k in LKS_FACTORY) {
            if (!Object.prototype.hasOwnProperty.call(LKS_FACTORY, k) || k === "hidden") continue;
            out[k] = [];
            for (i = 0; i < LKS_FACTORY[k].length; i++) out[k].push(LKS_FACTORY[k][i]);
        }
        return out;
    }

    function lksKnown(home, token) {
        if (!token || !LKS_ROW[home]) return false;
        if (token.charAt(0) === "@") return LKS_GROUPS[token.slice(1)] === home;
        if (home === "ease") return token.indexOf("/") === -1;
        return LKS_BUTTON_HOME[token] === home;
    }

    function lksVectorOrder(saved) {
        var order = ["vector", "artboard", "trim"];
        var src = saved && saved.vectors;
        var next = [];
        var seen = {};
        var i, token;
        if (!src || typeof src.length !== "number") return order;
        for (i = 0; i < src.length; i++) {
            token = String(src[i] || "");
            if ((token === "vector" || token === "artboard" || token === "trim") && !seen[token]) {
                seen[token] = true;
                next.push(token);
            }
        }
        for (i = 0; i < order.length; i++) if (!seen[order[i]]) next.push(order[i]);
        return next;
    }

    function lksSplitVectorsLayout(saved) {
        var order, tools, hidden, i, token, item, home, key, next;
        if (!saved) return saved;
        order = lksVectorOrder(saved);
        if (saved.tools && typeof saved.tools.length === "number") {
            tools = [];
            for (i = 0; i < saved.tools.length; i++) {
                token = String(saved.tools[i] || "");
                if (token === "@vectors") {
                    for (key = 0; key < order.length; key++) tools.push(order[key]);
                } else tools.push(token);
            }
            saved.tools = tools;
        }
        if (saved.hidden && typeof saved.hidden.length === "number") {
            hidden = [];
            for (i = 0; i < saved.hidden.length; i++) {
                item = String(saved.hidden[i] || "");
                home = item.split("/")[0];
                key = item.slice(home.length + 1);
                if (key === "@vectors") {
                    for (next = 0; next < order.length; next++) hidden.push(home + "/" + order[next]);
                } else hidden.push(item);
            }
            saved.hidden = hidden;
        }
        return saved;
    }

    function lksSplitStrokeLayout(saved) {
        var tools, hidden, strokes, i, token, item, home, key, hadStroke;
        if (!saved) return saved;
        hadStroke = false;
        if (saved.strokes && typeof saved.strokes.length === "number") {
            strokes = [];
            for (i = 0; i < saved.strokes.length; i++) {
                token = String(saved.strokes[i] || "");
                if (token === "stroke") hadStroke = true;
                else if (token) strokes.push(token);
            }
            saved.strokes = strokes;
        }
        if (saved.tools && typeof saved.tools.length === "number") {
            tools = [];
            for (i = 0; i < saved.tools.length; i++) {
                token = String(saved.tools[i] || "");
                if (token === "stroke") continue;
                if (token === "@strokes") {
                    tools.push("stroke");
                    tools.push("@strokes");
                } else tools.push(token);
            }
            if (tools.indexOf("stroke") < 0 && (hadStroke || tools.indexOf("@strokes") < 0)) tools.unshift("stroke");
            saved.tools = tools;
        }
        if (saved.hidden && typeof saved.hidden.length === "number") {
            hidden = [];
            for (i = 0; i < saved.hidden.length; i++) {
                item = String(saved.hidden[i] || "");
                home = item.split("/")[0];
                key = item.slice(home.length + 1);
                if (key === "@strokes") {
                    hidden.push(home + "/stroke");
                    hidden.push(item);
                } else hidden.push(item);
            }
            saved.hidden = hidden;
        }
        return saved;
    }

    function lksMerge(saved) {
        var out = lksCopyFactory();
        var placed = {};
        var buckets = ["time", "selects", "strokes", "actions", "modes", "link", "tools", "acts", "keys", "ease"];
        var homes = { time: "modes", selects: "tools", strokes: "tools", actions: "acts", modes: "modes", link: "link", tools: "tools", acts: "acts", keys: "keys", ease: "ease" };
        var i, item, home, key, stamp;
        out.hidden = [];
        function claim(bucket, itemHome, token) {
            stamp = itemHome + "/" + token;
            if (!lksKnown(itemHome, token) || placed[stamp]) return;
            placed[stamp] = true;
            out[bucket].push(bucket === "hidden" ? stamp : token);
        }
        if (saved && saved.hidden && typeof saved.hidden.length === "number") {
            for (i = 0; i < saved.hidden.length; i++) {
                item = String(saved.hidden[i] || "");
                home = item.split("/")[0];
                key = item.slice(home.length + 1);
                claim("hidden", home, key);
            }
        }
        function take(bucket) {
            var src = saved && saved[bucket];
            var j, token;
            out[bucket] = [];
            if (!src || typeof src.length !== "number") return;
            for (j = 0; j < src.length; j++) {
                token = String(src[j] || "");
                claim(bucket, homes[bucket], token);
            }
        }
        function addMissing(bucket) {
            var list = LKS_FACTORY[bucket] || [];
            var j;
            for (j = 0; j < list.length; j++) claim(bucket, homes[bucket], list[j]);
        }
        for (i = 0; i < buckets.length; i++) out[buckets[i]] = [];
        for (i = 0; i < buckets.length; i++) take(buckets[i]);
        for (i = 0; i < buckets.length; i++) addMissing(buckets[i]);
        if (out.modes.join(",") === "@time,chain,reverse,left,right") {
            out.modes = ["@time", "left", "right", "reverse", "chain"];
        }
        if (saved && !lksSavedToken(saved, "keys", "freeze")) lksMoveAfter(out.keys, "freeze", "roving");
        return out;
    }

    function lksSavedToken(saved, bucket, token) {
        var src, j, item, home, key;
        src = saved[bucket];
        if (src && typeof src.length === "number") {
            for (j = 0; j < src.length; j++) if (src[j] === token) return true;
        }
        src = saved.hidden;
        if (!src || typeof src.length !== "number") return false;
        for (j = 0; j < src.length; j++) {
            item = String(src[j] || "");
            home = item.split("/")[0];
            key = item.slice(home.length + 1);
            if (home === bucket && (key === token || key === "@" + token)) return true;
        }
        return false;
    }

    function lksMoveAfter(list, token, anchor) {
        var from = -1;
        var to = -1;
        var j;
        if (!list) return;
        for (j = 0; j < list.length; j++) {
            if (list[j] === token) from = j;
            if (list[j] === anchor) to = j;
        }
        if (from < 0 || to < 0 || from === to + 1) return;
        list.splice(from, 1);
        if (from < to) to--;
        list.splice(to + 1, 0, token);
    }

    function lksLoad() {
        var raw = "";
        try { raw = localStorage.getItem(LKS_KEY) || ""; } catch (e) { return lksCopyFactory(); }
        if (!raw) return lksCopyFactory();
        try {
            var layout = lksMerge(lksSplitStrokeLayout(lksSplitVectorsLayout(JSON.parse(raw))));
            lksSeen = raw;
            return layout;
        } catch (eP) { return lksCopyFactory(); }
    }

    function lksSave(layout) {
        var text = "";
        try { text = JSON.stringify(layout); } catch (eJson) { return; }
        lksSeen = text;
        try { localStorage.setItem(LKS_KEY, text); } catch (eStore) {}
    }

    function lksFind(home, key, wantGroup) {
        var nodes = document.querySelectorAll("#lksBlock [data-lks]");
        var i, el, group;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            if (el.getAttribute("data-lks") !== key) continue;
            group = !!el.getAttribute("data-group");
            if (wantGroup !== group) continue;
            if (home && el.getAttribute("data-home") !== home) continue;
            return el;
        }
        return null;
    }

    function lksPlaceList(parent, home, tokens, layout) {
        var i, token, groupName, el, children;
        if (!parent || !tokens) return;
        for (i = 0; i < tokens.length; i++) {
            token = tokens[i];
            if (token.charAt(0) === "@") {
                groupName = token.slice(1);
                el = lksFind(home, groupName, true);
                if (!el) continue;
                parent.appendChild(el);
                children = layout[groupName] || LKS_FACTORY[groupName] || [];
                lksPlaceList(el, home, children, layout);
            } else {
                el = lksFind(home, token, false);
                if (!el) continue;
                parent.appendChild(el);
            }
        }
    }

    function lksDedupeEase() {
        var nodes = document.querySelectorAll("#lksBlock [data-home='ease']");
        var seen = {};
        var i, el, key;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            if (el.getAttribute("data-group")) continue;
            key = el.getAttribute("data-lks");
            if (!key) continue;
            if (seen[key] && el.parentNode) el.parentNode.removeChild(el);
            else seen[key] = true;
        }
    }

    function lksEaseTail(layout) {
        var grid = document.getElementById("easeGrid");
        var listed = {};
        var nodes, i, key;
        if (!grid || !layout) return;
        for (i = 0; i < layout.ease.length; i++) listed[layout.ease[i]] = true;
        for (i = 0; i < layout.hidden.length; i++) {
            if (layout.hidden[i].indexOf("ease/") === 0) listed[layout.hidden[i].slice(5)] = true;
        }
        nodes = [];
        for (i = 0; i < grid.children.length; i++) nodes.push(grid.children[i]);
        for (i = 0; i < nodes.length; i++) {
            if (!nodes[i].getAttribute) continue;
            key = nodes[i].getAttribute("data-lks");
            if (key && !listed[key]) grid.appendChild(nodes[i]);
        }
    }

    function lksPlaceHidden(layout) {
        var bin = document.getElementById("lksBin");
        var i, item, home, key, el, groupName;
        if (!bin) return;
        for (i = 0; i < layout.hidden.length; i++) {
            item = String(layout.hidden[i] || "");
            home = item.split("/")[0];
            key = item.slice(home.length + 1);
            if (!key) continue;
            if (key.charAt(0) === "@") {
                groupName = key.slice(1);
                el = lksFind(home, groupName, true);
                if (!el) continue;
                bin.appendChild(el);
                lksPlaceList(el, home, layout[groupName] || [], layout);
            } else {
                el = lksFind(home, key, false);
                if (!el) continue;
                bin.appendChild(el);
            }
        }
    }

    function lksEmptyGroups() {
        var groups = document.querySelectorAll("#lksBlock [data-group]");
        var i, g, c, n;
        for (i = 0; i < groups.length; i++) {
            g = groups[i];
            if (g.id === "exprRow") {
                g.classList.remove("is-empty");
                continue;
            }
            n = 0;
            for (c = 0; c < g.children.length; c++) {
                if (g.children[c].getAttribute && g.children[c].getAttribute("data-lks")) n++;
            }
            if (n) g.classList.remove("is-empty");
            else g.classList.add("is-empty");
        }
    }

    function lksApply(layout) {
        var rows = [
            ["modes", "layerModes", "modes"],
            ["link", "linkRow", "link"],
            ["tools", "toolRow", "tools"],
            ["acts", "kitLaunch", "acts"],
            ["keys", "keyRow", "keys"],
            ["ease", "easeGrid", "ease"]
        ];
        var i, row;
        if (lksDrag || !layout || !document.getElementById("lksBlock")) return;
        lksDedupeEase();
        for (i = 0; i < rows.length; i++) {
            row = document.getElementById(rows[i][1]);
            lksPlaceList(row, rows[i][2], layout[rows[i][0]], layout);
        }
        lksPlaceHidden(layout);
        lksEaseTail(layout);
        lksEmptyGroups();
        pinFuncRow();
        lksPinDup();
        lksPlaceEaseBlock();
        lksArrangeApply();
    }

    function lksPinDup() {
        var row = document.getElementById("toolRow");
        var dup = document.getElementById("lksDup");
        var br = document.getElementById("lksSixBreak");
        var vectorBr = document.getElementById("lksVectorBreak");
        var vector = null;
        var path = null;
        var i;
        if (!row) return;
        for (i = 0; i < row.children.length; i++) {
            if (!row.children[i].getAttribute) continue;
            if (row.children[i].getAttribute("data-lks") === "vector") vector = row.children[i];
            if (row.children[i].getAttribute("data-lks") === "path") path = row.children[i];
        }
        if (vectorBr && vector) row.insertBefore(vectorBr, vector);
        if (br && path) row.insertBefore(br, path);
        if (dup) row.appendChild(dup);
        lksPinKit();
        lksFreeDup();
        lksSyncAnchor();
    }

    function lksPinKeys() {
        var row = document.getElementById("toolRow");
        var keys = document.getElementById("keyRow");
        var block = document.getElementById("lksKeyBlock");
        var trim = document.querySelector('#toolRow [data-lks="trim"]');
        var names = { linear: 1, ease: 1, hold: 1, continuous: 1, roving: 1, freeze: 1 };
        var found = [];
        var parents = [block, keys];
        var p, c, el, tool;
        if (!lksLayers() || !row || !keys || !block || !trim) return;
        for (p = 0; p < parents.length; p++) {
            if (!parents[p]) continue;
            for (c = 0; c < parents[p].children.length; c++) {
                el = parents[p].children[c];
                tool = el.getAttribute ? el.getAttribute("data-tool") : "";
                if (names[tool]) found.push(el);
            }
        }
        for (c = 0; c < found.length; c++) block.appendChild(found[c]);
        block.classList.remove("is-empty");
        if (trim.nextSibling !== block) row.insertBefore(block, trim.nextSibling);
    }

    function lksPinKit() {
        var row = document.getElementById("toolRow");
        var kitBr = document.getElementById("lksKitBreak");
        var kitBr2 = document.getElementById("lksKitBreak2");
        var kitBr3 = document.getElementById("lksKitBreak3");
        var kitBr4 = document.getElementById("lksKitBreak4");
        var sixBr = document.getElementById("lksSixBreak");
        var block = document.getElementById("lksKeyBlock");
        var buttons = [
            document.querySelector('[data-kit-open="find"]'),
            document.querySelector('#toolRow [data-lks="counter"], #kitLaunch [data-lks="counter"], #lksBin [data-lks="counter"]'),
            document.getElementById("dupOpen"),
            document.querySelector('[data-kit-open="export"]'),
            document.querySelector('[data-kit-open="shot"]'),
            document.getElementById("strokeApply")
        ];
        var pictures = document.getElementById("picturesOpen");
        var connect = document.querySelector('[data-anim="connect"]');
        var extras = [
            document.querySelector('[data-anim="bend"]'),
            document.querySelector('[data-anim="delayer"]'),
            document.querySelector('[data-anim="fader"]'),
            document.querySelector('[data-anim="blink"]'),
            document.querySelector('[data-anim="spin"]'),
            document.querySelector('[data-anim="bounce"]'),
            document.querySelector('[data-anim="stop"]'),
            document.querySelector('[data-text="find"]'),
            document.querySelector('[data-text="fonts"]'),
            document.querySelector('[data-text="split"]'),
            document.querySelector('[data-text="type"]'),
            document.querySelector('[data-text="box"]'),
            document.querySelector('[data-text="limit"]'),
            document.querySelector('[data-text="wiggly"]'),
            document.querySelector('[data-text="reveal"]'),
            document.querySelector('[data-text="highlight"]')
        ];
        var extraBreaks = [kitBr3, kitBr4];
        var pathBtns = [
            document.querySelector('#toolRow [data-lks="path"]'),
            document.querySelector('#toolRow [data-lks="crop"]'),
            document.querySelector('#toolRow [data-lks="limb"]'),
            document.querySelector('#toolRow [data-lks="parent"]'),
            document.getElementById("lksPrecomp"),
            document.getElementById("lksUnprecomp"),
            document.getElementById("lksNullBind")
        ];
        var i;
        var btn;
        var anchor;
        if (!lksLayers() || !row || !connect) return;
        if (!kitBr) {
            kitBr = document.createElement("div");
            kitBr.id = "lksKitBreak";
            kitBr.className = "lks-six-break";
        }
        if (!kitBr2) {
            kitBr2 = document.createElement("div");
            kitBr2.id = "lksKitBreak2";
            kitBr2.className = "lks-six-break";
        }
        if (!kitBr3) {
            kitBr3 = document.createElement("div");
            kitBr3.id = "lksKitBreak3";
            kitBr3.className = "lks-six-break";
        }
        if (!kitBr4) {
            kitBr4 = document.createElement("div");
            kitBr4.id = "lksKitBreak4";
            kitBr4.className = "lks-six-break";
        }
        if (!sixBr) {
            sixBr = document.createElement("div");
            sixBr.id = "lksSixBreak";
            sixBr.className = "lks-six-break";
        }
        extraBreaks = [kitBr3, kitBr4];
        for (i = 0; i < buttons.length; i++) {
            btn = buttons[i];
            if (!btn) return;
            btn.classList.add("lks-kit");
            btn.classList.remove("lks-kit-fill");
        }
        for (i = 0; i < extras.length; i++) {
            if (!extras[i]) return;
            extras[i].classList.add("lks-kit");
        }
        connect.classList.add("lks-kit");
        lksPinKeys();
        var factoryHead = [
            document.querySelector('#toolRow [data-lks="stroke"]'),
            document.querySelector('#toolRow [data-lks="strokes"]'),
            document.querySelector('#toolRow [data-lks="selects"]'),
            document.getElementById("lksVectorBreak"),
            document.querySelector('#toolRow [data-lks="vector"]'),
            document.querySelector('#toolRow [data-lks="artboard"]'),
            document.querySelector('#toolRow [data-lks="trim"]'),
            block
        ];
        for (i = 0; i < factoryHead.length; i++) {
            if (factoryHead[i]) row.appendChild(factoryHead[i]);
        }
        anchor = block && block.parentNode === row ? block : kitBr;
        row.insertBefore(kitBr, anchor.nextSibling);
        anchor = kitBr;
        for (i = 0; i < 6; i++) {
            row.insertBefore(buttons[i], anchor.nextSibling);
            anchor = buttons[i];
        }
        row.insertBefore(sixBr, anchor.nextSibling);
        anchor = sixBr;
        for (i = 0; i < pathBtns.length; i++) {
            if (!pathBtns[i]) continue;
            if (pathBtns[i].parentNode !== row && pathBtns[i].parentNode && pathBtns[i].parentNode.id !== "lksDup") continue;
            row.insertBefore(pathBtns[i], anchor.nextSibling);
            anchor = pathBtns[i];
        }
        row.insertBefore(kitBr2, anchor.nextSibling);
        row.insertBefore(connect, kitBr2.nextSibling);
        anchor = connect;
        var placed = 1;
        var breakAt = 0;
        for (i = 0; i < extras.length; i++) {
            if (placed === 6) {
                row.insertBefore(extraBreaks[breakAt], anchor.nextSibling);
                anchor = extraBreaks[breakAt];
                breakAt++;
                placed = 0;
            }
            row.insertBefore(extras[i], anchor.nextSibling);
            anchor = extras[i];
            placed++;
        }
        if (pictures) {
            pictures.classList.add("lks-kit");
            if (pictures.parentNode !== row) row.appendChild(pictures);
        }
    }

    var lksSyncQueued = false;

    function lksSyncAnchor() {
        if (!lksLayers() || lksSyncQueued) return;
        lksSyncQueued = true;
        requestAnimationFrame(function () {
            lksSyncQueued = false;
            lksApplyAnchorWidth();
        });
    }

    function lksApplyAnchorWidth() {
        var row = document.getElementById("toolRow");
        var top = document.querySelector("#lksBlock .lks-top");
        var width = 0;
        var segs = 0;
        var i;
        var c;
        var el;
        var n;
        var token;
        var gap = lksRowGap();
        var rowGap = gap;
        var six = 33.67;
        var anchorSize;
        var modesSize;
        if (!row || !top || !lksLayers()) return;
        anchorSize = six * 3 + gap * 2;
        modesSize = six * 4 + gap * 3;
        width = anchorSize + gap + modesSize;
        top.style.gridTemplateColumns = anchorSize + "px " + modesSize + "px";
        top.style.width = width + "px";
        if (top.parentNode && top.parentNode.id === "lksBlock") {
            if (lksArrangeCols() > LKS_BASE_COLS) top.parentNode.style.width = "";
            else top.parentNode.style.width = width + "px";
        }
        el = document.querySelector(".foot");
        if (el && document.documentElement.classList.contains("lks-on")) el.style.width = width + "px";
        row.style.setProperty("--lks-six", six + "px");
    }

    function lksRowGap() {
        var raw = "";
        var n;
        try { raw = getComputedStyle(document.documentElement).getPropertyValue("--lks-row-gap"); } catch (eGap) { raw = ""; }
        n = parseFloat(raw);
        return n > 0 ? n : 4;
    }

    function lksSizeSix(row, width, rowGap) {
        var loose = 0;
        var dupCount = 0;
        var dup = document.getElementById("lksDup");
        var i;
        var el;
        var count;
        var each;
        for (i = 0; i < row.children.length; i++) {
            el = row.children[i];
            if (!el.classList || !el.classList.contains("icon-btn")) continue;
            if (el.classList.contains("lks-kit")) continue;
            loose++;
        }
        if (dup) {
            for (i = 0; i < dup.children.length; i++) {
                el = dup.children[i];
                if (el.classList && el.classList.contains("icon-btn")) dupCount++;
            }
        }
        count = loose + dupCount;
        if (lksLayers()) count = 6;
        if (count < 1) return;
        each = (width - (count - 1) * rowGap) / count;
        if (each < 8) return;
        row.style.setProperty("--lks-six", each + "px");
    }

    function lksTake(el, layout, into, asHidden) {
        var i, child, key, home, token;
        for (i = 0; i < el.children.length; i++) {
            child = el.children[i];
            if (!child.getAttribute) continue;
            key = child.getAttribute("data-lks");
            if (!key) continue;
            home = child.getAttribute("data-home") || "";
            if (child.getAttribute("data-group")) {
                token = "@" + key;
                into.push(asHidden ? home + "/" + token : token);
                layout[key] = [];
                lksTake(child, layout, layout[key], false);
            } else {
                into.push(asHidden ? home + "/" + key : key);
            }
        }
    }

    function lksRead() {
        var layout = { hidden: [] };
        var homes = ["modes", "link", "tools", "acts", "keys", "ease"];
        var h, row, bin;
        for (h = 0; h < homes.length; h++) {
            layout[homes[h]] = [];
            if (homes[h] === "keys") {
                row = document.getElementById("lksKeyBlock");
                if (row) lksTake(row, layout, layout.keys, false);
            }
            row = document.getElementById(LKS_ROW[homes[h]]);
            if (row) lksTake(row, layout, layout[homes[h]], false);
        }
        bin = document.getElementById("lksBin");
        if (bin) lksTake(bin, layout, layout.hidden, true);
        return layout;
    }

    function lksPlaceEaseBlock() {
        var grid = document.getElementById("easeGrid");
        var keys = document.getElementById("keyRow");
        var top = document.querySelector("#lksBlock .lks-top");
        if (!grid || !keys || !keys.parentNode) return;
        if (lksLayers() && top) {
            if (grid.parentNode !== top) top.appendChild(grid);
            return;
        }
        if (keys.nextSibling !== grid) keys.parentNode.insertBefore(grid, keys.nextSibling);
    }

    function lksHitEaseBlock(y) {
        var keys = document.getElementById("keyRow");
        var grid = document.getElementById("easeGrid");
        var rect, after, before;
        if (!keys || !grid || !keys.parentNode) return null;
        rect = keys.getBoundingClientRect();
        after = y > rect.top + rect.height / 2;
        before = after ? keys.nextSibling : keys;
        if (before === grid) before = grid.nextSibling;
        return { parent: keys.parentNode, before: before, mark: keys, after: after };
    }

    function lksMaybeReload() {
        var raw = "";
        if (lksEditing || lksDrag) return;
        try { raw = localStorage.getItem(LKS_KEY) || ""; } catch (eRead) { return; }
        if (raw === lksSeen) return;
        lksSeen = raw;
        lksApply(lksLoad());
    }

    function parkKitLaunch() {
        var row = document.getElementById("kitLaunch");
        var block = document.getElementById("lksBlock");
        var shell = document.getElementById("kitBlock");
        if (!row || !block) return;
        if (row.parentNode !== block) block.appendChild(row);
        if (shell && shell.parentNode) shell.parentNode.removeChild(shell);
        pinFuncRow();
    }

    function pinFuncRow() {
        var row = document.getElementById("kitLaunch");
        var bin = document.getElementById("lksBin");
        var find = row ? row.querySelector('[data-kit-open="find"]') : null;
        var dup = document.getElementById("dupOpen");
        var counter = document.querySelector('[data-lks="counter"]');
        if (!row || !find) return;
        if (dup && dup.parentNode !== bin) row.insertBefore(dup, find);
        if (counter && counter.parentNode !== bin) row.insertBefore(counter, find);
    }

    function applyDetachedBlock() {
        var block = document.getElementById("lksBlock");
        var detached;
        if (!block || forcedTool()) return;
        detached = !!detachedSet().layers;
        parkKitLaunch();
        if (detached) block.setAttribute("hidden", "");
        else block.removeAttribute("hidden");
    }

    function lksClearMarks() {
        var nodes, i;
        nodes = document.querySelectorAll("#lksBlock .is-drop-before, #lksBlock .is-drop-after");
        for (i = 0; i < nodes.length; i++) {
            nodes[i].classList.remove("is-drop-before");
            nodes[i].classList.remove("is-drop-after");
        }
        nodes = document.getElementById("lksBin");
        if (nodes) nodes.classList.remove("is-drop");
    }

    function lksBundle(el) {
        var node = el;
        while (node && node.id !== "lksBlock") {
            if (node.getAttribute && node.getAttribute("data-group")) return node;
            node = node.parentNode;
        }
        return el;
    }

    function lksHit(x, y, dragEl) {
        var bin = document.getElementById("lksBin");
        var home;
        if (dragEl && dragEl.id === "easeGrid") return lksHitEaseBlock(y);
        home = dragEl.getAttribute("data-home");
        var row = document.getElementById(LKS_ROW[home] || "");
        var probe, item, parent, rect, after;
        probe = document.elementFromPoint(x, y);
        if (!probe) return null;
        if (bin && probe.closest && probe.closest("#lksBin")) return { bin: true };
        if (!row || !probe.closest || !probe.closest("#" + row.id)) return null;
        item = probe.closest("[data-lks]");
        if (item) item = lksBundle(item);
        if (!item || item === dragEl || dragEl.contains(item) || !row.contains(item)) return { parent: row, before: null };
        while (item.parentNode && item.parentNode !== row) item = item.parentNode;
        if (!item || item === dragEl) return { parent: row, before: null };
        parent = item.parentNode;
        rect = item.getBoundingClientRect();
        after = x > rect.left + rect.width / 2;
        return { parent: parent, before: after ? item.nextSibling : item, mark: item, after: after };
    }

    function lksCommit(el, hit) {
        var bin;
        if (!el || !hit) return false;
        if (hit.bin) {
            bin = document.getElementById("lksBin");
            if (!bin || el.parentNode === bin) return false;
            bin.appendChild(el);
            return true;
        }
        if (!hit.parent || hit.parent === el || el.contains(hit.parent)) return false;
        if (hit.before === el) return false;
        if (el.parentNode === hit.parent && (hit.before || null) === el.nextSibling) return false;
        hit.parent.insertBefore(el, hit.before || null);
        return true;
    }

    function lksEndDrag(commit) {
        var el, moved;
        if (!lksDrag) return;
        el = lksDrag.el;
        moved = commit && lksDrag.on ? lksCommit(el, lksDrag.hit) : false;
        document.removeEventListener("mousemove", onLksMove);
        document.removeEventListener("mouseup", onLksUp);
        window.removeEventListener("blur", onLksBlur);
        if (el) {
            el.style.pointerEvents = "";
            el.classList.remove("is-dragging");
        }
        lksClearMarks();
        lksDrag = null;
        if (moved) {
            lksEmptyGroups();
            lksSave(lksRead());
        }
    }

    function onLksMove(e) {
        var dx, dy, hit;
        if (!lksDrag) return;
        dx = e.clientX - lksDrag.x;
        dy = e.clientY - lksDrag.y;
        if (!lksDrag.on) {
            if (dx * dx + dy * dy < 16) return;
            lksDrag.on = true;
            lksDrag.el.classList.add("is-dragging");
            lksDrag.el.style.pointerEvents = "none";
        }
        e.preventDefault();
        lksClearMarks();
        hit = lksHit(e.clientX, e.clientY, lksDrag.el);
        lksDrag.hit = hit;
        if (!hit) return;
        if (hit.bin) {
            hit = document.getElementById("lksBin");
            if (hit) hit.classList.add("is-drop");
            return;
        }
        if (hit.mark) hit.mark.classList.add(hit.after ? "is-drop-after" : "is-drop-before");
    }

    function onLksUp() { lksEndDrag(true); }

    function onLksBlur() { lksEndDrag(false); }

    function onLksDown(e) {
        var el;
        if (!lksEditing || e.button !== 0 || lksDrag) return;
        if (!e.target || !e.target.closest) return;
        if (e.target.closest("#lksEdit, #lksReset, #easeToggle, #easeForm, input, textarea")) return;
        if (e.target.closest("#easeGrid")) el = document.getElementById("easeGrid");
        else el = lksBundle(e.target.closest("[data-lks]"));
        if (!el || !document.getElementById("lksBlock").contains(el)) return;
        lksDrag = { el: el, x: e.clientX, y: e.clientY, on: false, hit: null };
        document.addEventListener("mousemove", onLksMove);
        document.addEventListener("mouseup", onLksUp);
        window.addEventListener("blur", onLksBlur);
    }

    function lksGuardClick(e) {
        var t;
        if (!lksEditing) return;
        t = e.target;
        if (!t || !t.closest || !t.closest("#lksBlock")) return;
        if (t.closest("#lksEdit, #lksReset, #easeToggle, #easeForm, #lksDup, input, textarea")) return;
        e.preventDefault();
        e.stopPropagation();
    }

    function lksSetEditing(on) {
        var block = document.getElementById("lksBlock");
        var edit = document.getElementById("lksEdit");
        lksEditing = !!on;
        if (!lksEditing && lksDrag) lksEndDrag(false);
        if (!lksEditing && lksArrangeDrag) lksArrangeEnd(false);
        if (block) block.classList.toggle("is-editing", lksEditing);
        if (edit) {
            edit.classList.toggle("on", lksEditing);
            edit.setAttribute("aria-pressed", lksEditing ? "true" : "false");
            edit.setAttribute("data-tip", lksEditing ? "Done arranging" : "Rearrange. Click a button to mark it");
        }
        if (lksLayers()) {
            lksHideDecorate();
            lksArrangePack();
        }
    }

    function lksAway(x, y) {
        var block = document.getElementById("lksBlock");
        var rect, pad;
        if (!block) return false;
        rect = block.getBoundingClientRect();
        pad = 28;
        return x < rect.left - pad || x > rect.right + pad || y < rect.top - pad || y > rect.bottom + pad;
    }

    function lksEndTear(commit) {
        var block, tear, noted, prior;
        if (!lksTear) return;
        block = document.getElementById("lksBlock");
        tear = !!(commit && lksTear.on && lksTear.tear);
        noted = lksTear.noted;
        prior = lksTear.status || "";
        document.removeEventListener("mousemove", onLksGripMove);
        document.removeEventListener("mouseup", onLksGripUp);
        window.removeEventListener("blur", onLksGripBlur);
        if (block) block.classList.remove("is-tearing");
        lksTear = null;
        if (tear) detachTab("layers");
        else if (noted && els.status) setStatus(els.status, prior);
    }

    function onLksGripMove(e) {
        var dx, dy, away, block;
        if (!lksTear) return;
        dx = e.clientX - lksTear.x;
        dy = e.clientY - lksTear.y;
        if (!lksTear.on) {
            if (dx * dx + dy * dy < 16) return;
            lksTear.on = true;
        }
        e.preventDefault();
        away = lksAway(e.clientX, e.clientY);
        lksTear.tear = away;
        block = document.getElementById("lksBlock");
        if (block) block.classList.toggle("is-tearing", away);
        if (away && els.status && !lksTear.noted) {
            lksTear.noted = true;
            lksTear.status = els.status.textContent;
            setStatus(els.status, "Release to open a panel");
        } else if (!away && lksTear.noted && els.status) {
            lksTear.noted = false;
            setStatus(els.status, lksTear.status || "");
        }
    }

    function onLksGripUp() { lksEndTear(true); }

    function onLksGripBlur() { lksEndTear(false); }

    function onLksGripDown(e) {
        if (e.button !== 0 || lksEditing || lksTear || forcedTool()) return;
        e.preventDefault();
        lksTear = { x: e.clientX, y: e.clientY, on: false, tear: false, noted: false, status: "" };
        document.addEventListener("mousemove", onLksGripMove);
        document.addEventListener("mouseup", onLksGripUp);
        window.addEventListener("blur", onLksGripBlur);
    }

    var LKS_ARRANGE_KEY = "zwissKnife.layersArrange";
    var lksArrangeDrag = null;
    var lksArrangeReady = false;
    var lksArrangeHeldRows = null;
    var lksArrangeColCount = 7;
    var lksArrangeHead = null;
    var LKS_BASE_COLS = 7;
    var LKS_BLOCK = 7;
    var LKS_LEAD_ROWS = 5;
    var LKS_MAX_COLS = 24;

    function lksArrangeCols() {
        return lksArrangeColCount;
    }

    function lksArrangeHalfOk(col) {
        return col % 3 === 0;
    }

    function lksArrangeBlockOk(col) {
        return col % LKS_BLOCK === 0;
    }

    function lksArrangeSetCols(n) {
        n = parseInt(n, 10);
        if (!(n >= LKS_BASE_COLS)) n = LKS_BASE_COLS;
        if (n > LKS_MAX_COLS) n = LKS_MAX_COLS;
        lksArrangeColCount = n;
    }

    function lksArrangeColsFromSaved(saved) {
        var n = LKS_BASE_COLS;
        var r, len;
        if (saved && saved.cols >= LKS_BASE_COLS) n = parseInt(saved.cols, 10) || n;
        else if (saved && saved.zones > 1) n = (parseInt(saved.zones, 10) || 1) * LKS_BASE_COLS;
        if (saved && saved.toolRows && saved.toolRows.length) {
            for (r = 0; r < saved.toolRows.length; r++) {
                len = (saved.toolRows[r] || []).length;
                if (len > n) n = len;
            }
        }
        if (saved && saved.headRows && saved.headRows.length) {
            for (r = 0; r < saved.headRows.length; r++) {
                len = (saved.headRows[r] || []).length;
                if (len > n) n = len;
            }
        }
        lksArrangeSetCols(n);
    }

    function lksArrangePadTokenRows(rows) {
        var cols = lksArrangeCols();
        var r, row;
        for (r = 0; r < (rows || []).length; r++) {
            row = rows[r] || [];
            while (row.length < cols) row.push("");
            if (row.length > cols) row = row.slice(0, cols);
            rows[r] = row;
        }
        return rows;
    }

    function lksArrangeGridWidth() {
        var six = 33.67;
        var gap = 4;
        var cols = lksArrangeCols();
        return cols * six + (cols - 1) * gap;
    }

    function lksArrangeSyncWidth() {
        var block = document.getElementById("lksBlock");
        var row = document.getElementById("toolRow");
        var wide = lksArrangeCols() > LKS_BASE_COLS;
        if (block) {
            block.classList.toggle("is-wide", wide);
            block.setAttribute("data-lks-cols", String(lksArrangeCols()));
        }
        if (row) row.style.width = wide ? (lksArrangeGridWidth() + "px") : "";
        if (block) {
            if (wide) {
                block.style.width = "";
                block.style.minWidth = "";
            } else {
                block.style.width = "";
            }
        }
    }

    function lksArrangeMakePad(col) {
        var el = document.createElement("div");
        el.className = "lks-col-pad";
        el.setAttribute("data-col", String(col));
        el.setAttribute("aria-hidden", "true");
        return el;
    }

    function lksLayers() {
        var tool = forcedTool();
        return !tool || tool === "layers";
    }

    function syncLayersUi(id) {
        var on = id === "layers" || forcedTool() === "layers";
        var foot = document.querySelector(".foot");
        document.documentElement.classList.toggle("lks-on", on);
        if (!on) {
            if (foot) foot.style.width = "";
            return;
        }
        if (!lksLayers()) return;
        lksSyncAnchor();
        lksFitSingleIcons();
    }

    function lksFreeDup() {
        var dup = document.getElementById("lksDup");
        var row = document.getElementById("toolRow");
        var kids, i;
        if (!lksLayers() || !dup || !row) return;
        kids = [];
        for (i = 0; i < dup.children.length; i++) kids.push(dup.children[i]);
        for (i = 0; i < kids.length; i++) row.insertBefore(kids[i], dup);
        dup.hidden = true;
    }

    function lksArrangeMark(el, kind) {
        if (!el) return;
        el.setAttribute("data-arrange", kind);
    }

    function lksArrangeStamp() {
        var row = document.getElementById("toolRow");
        var modes = document.getElementById("layerModes");
        var ease = document.getElementById("easeGrid");
        var keys = document.getElementById("keyRow");
        var expr = document.getElementById("exprRow");
        var block = document.getElementById("lksKeyBlock");
        var i, el, token;
        var singles = [
            ['[data-kit-open="find"]', "kitFind"],
            ['[data-kit-open="export"]', "kitExport"],
            ['[data-kit-open="shot"]', "kitShot"],
            ["#strokeApply", "kitStroke"],
            ["#picturesOpen", "kitPictures"],
            ["#lksPrecomp", "precomp"],
            ["#lksUnprecomp", "unprecomp"],
            ["#lksNullBind", "nullBind"],
            ['[data-anim="connect"]', "animConnect"],
            ['[data-anim="bend"]', "animBend"],
            ['[data-anim="delayer"]', "animDelayer"],
            ['[data-anim="fader"]', "animFader"],
            ['[data-anim="blink"]', "animBlink"],
            ['[data-anim="spin"]', "animSpin"],
            ['[data-anim="bounce"]', "animBounce"],
            ["#extrudeApply", "extrude"],
            ["#cardApply", "card"],
            ['[data-anim="stop"]', "animStop"],
            ['[data-text="find"]', "textFind"],
            ['[data-text="fonts"]', "textFonts"],
            ['[data-text="split"]', "textSplit"],
            ['[data-text="type"]', "textType"],
            ['[data-text="box"]', "textBox"],
            ['[data-text="limit"]', "textLimit"],
            ['[data-text="wiggly"]', "textWiggly"],
            ['[data-text="reveal"]', "textReveal"],
            ['[data-text="highlight"]', "textHighlight"]
        ];
        if (!lksLayers()) return;
        for (i = 0; i < singles.length; i++) {
            el = document.querySelector(singles[i][0]);
            if (!el) continue;
            if (!el.getAttribute("data-lks")) el.setAttribute("data-lks", singles[i][1]);
            lksArrangeMark(el, "one");
        }
        if (row) {
            for (i = 0; i < row.children.length; i++) {
                el = row.children[i];
                if (!el.getAttribute) continue;
                token = el.getAttribute("data-lks");
                if (el.getAttribute("data-group") && token) lksArrangeMark(el, token === "strokes" ? "pair" : "half");
                else if (token && el.classList && el.classList.contains("icon-btn")) lksArrangeMark(el, "one");
            }
        }
        el = document.getElementById("picturesOpen");
        if (el) {
            el.setAttribute("data-lks", "kitPictures");
            lksArrangeMark(el, "pair");
        }
        if (block) {
            block.setAttribute("data-lks", "interp");
            block.setAttribute("data-group", "1");
            lksArrangeMark(block, "half");
        }
        if (modes) {
            for (i = 0; i < modes.children.length; i++) {
                el = modes.children[i];
                if (!el.getAttribute || !el.getAttribute("data-lks")) continue;
                lksArrangeMark(el, el.getAttribute("data-group") ? "half" : "one");
            }
        }
        if (ease) {
            for (i = 0; i < ease.children.length; i++) {
                el = ease.children[i];
                if (el.getAttribute && el.getAttribute("data-lks")) lksArrangeMark(el, "one");
            }
        }
        if (keys) {
            keys.setAttribute("data-lks", "spatial");
            keys.setAttribute("data-group", "1");
            lksArrangeMark(keys, "block");
        }
        if (expr) {
            expr.setAttribute("data-lks", "expr");
            expr.setAttribute("data-group", "1");
            expr.classList.remove("is-empty");
            lksArrangeMark(expr, "block");
        }
        el = document.getElementById("objectRow");
        if (el) {
            el.setAttribute("data-lks", "object");
            lksArrangeMark(el, "block");
        }
        lksArrangeStampInners();
    }

    function lksArrangeInnerToken(el) {
        if (!el || !el.getAttribute) return "";
        return el.getAttribute("data-lks") || el.getAttribute("data-tool") || el.id || "";
    }

    function lksArrangeGroupNodes() {
        return [
            document.querySelector('#lksBlock [data-lks="time"][data-group]'),
            document.querySelector('#lksBlock [data-lks="strokes"][data-group]'),
            document.querySelector('#lksBlock [data-lks="selects"][data-group]'),
            document.getElementById("lksKeyBlock"),
            document.getElementById("keyRow"),
            document.getElementById("exprRow")
        ];
    }

    function lksArrangeInnerList(group) {
        var out = [];
        var i, el;
        if (!group) return out;
        for (i = 0; i < group.children.length; i++) {
            el = group.children[i];
            if (!el.getAttribute || el.hidden) continue;
            if (el.getAttribute("data-arrange") === "in") out.push(el);
        }
        return out;
    }

    function lksArrangeStampInners() {
        var groups = lksArrangeGroupNodes();
        var g, i, el, token, group;
        for (g = 0; g < groups.length; g++) {
            group = groups[g];
            if (!group) continue;
            for (i = 0; i < group.children.length; i++) {
                el = group.children[i];
                if (!el.getAttribute || el.tagName !== "BUTTON") continue;
                if (el.hidden) {
                    el.removeAttribute("data-arrange");
                    continue;
                }
                token = lksArrangeInnerToken(el);
                if (!token) continue;
                if (!el.getAttribute("data-lks")) el.setAttribute("data-lks", token);
                lksArrangeMark(el, "in");
            }
        }
    }

    function lksArrangeReadGroups() {
        var groups = lksArrangeGroupNodes();
        var out = {};
        var g, group, kids, i, name;
        for (g = 0; g < groups.length; g++) {
            group = groups[g];
            if (!group) continue;
            name = lksArrangeToken(group);
            if (!name) continue;
            kids = lksArrangeInnerList(group);
            out[name] = [];
            for (i = 0; i < kids.length; i++) out[name].push(lksArrangeToken(kids[i]));
        }
        return out;
    }

    function lksArrangeApplyGroups(saved) {
        var groups = lksArrangeGroupNodes();
        var g, group, name, tokens, kids, map, used, i, token, el, mark;
        if (!saved) return;
        for (g = 0; g < groups.length; g++) {
            group = groups[g];
            if (!group) continue;
            name = lksArrangeToken(group);
            tokens = saved[name];
            if (!name || !tokens || !tokens.length) continue;
            kids = lksArrangeInnerList(group);
            map = {};
            used = {};
            for (i = 0; i < kids.length; i++) map[lksArrangeToken(kids[i])] = kids[i];
            for (i = 0; i < tokens.length; i++) {
                token = String(tokens[i] || "");
                el = map[token];
                if (!el || used[token]) continue;
                used[token] = true;
                group.appendChild(el);
            }
            for (i = 0; i < kids.length; i++) {
                token = lksArrangeToken(kids[i]);
                if (!used[token]) group.appendChild(kids[i]);
            }
            mark = null;
            for (i = 0; i < group.children.length; i++) {
                if (group.children[i].classList && group.children[i].classList.contains("lks-hide-x")) {
                    mark = group.children[i];
                    break;
                }
            }
            if (mark) group.appendChild(mark);
        }
    }

    function lksArrangeToken(el) {
        if (!el || !el.getAttribute) return "";
        return el.getAttribute("data-lks") || "";
    }

    function lksArrangeIsGap(el) {
        return !!(el && el.classList && el.classList.contains("lks-slot") && el.getAttribute("data-lks"));
    }

    function lksArrangeGapId(map) {
        var n = 1;
        while ((map && map["gap" + n]) || document.querySelector('[data-lks="gap' + n + '"]')) n++;
        return "gap" + n;
    }

    function lksArrangeMakeGap(id) {
        var el = document.createElement("div");
        el.className = "lks-slot";
        el.setAttribute("data-lks", id);
        el.setAttribute("data-arrange", "one");
        el.setAttribute("data-tip", "Empty block");
        el.setAttribute("aria-hidden", "true");
        lksArrangeDecorateGap(el);
        return el;
    }

    function lksArrangeDecorateGap(el) {
        var mark;
        if (!el || el.querySelector(".lks-slot-x")) return;
        mark = document.createElement("span");
        mark.className = "lks-slot-x";
        mark.textContent = "×";
        el.appendChild(mark);
    }

    function lksArrangeTokenSpan(token, map) {
        var el = map && map[token];
        if (el) return lksArrangeSpan(el);
        if (token === "spatial" || token === "expr") return LKS_BLOCK;
        if (token === "selects" || token === "interp") return 3;
        if (token === "strokes") return 2;
        if (token === "kitPictures") return 2;
        return 1;
    }

    function lksArrangeList(parent, skipBreaks) {
        var out = [];
        var i, el;
        if (!parent) return out;
        for (i = 0; i < parent.children.length; i++) {
            el = parent.children[i];
            if (!el.getAttribute) continue;
            if (skipBreaks && el.classList && el.classList.contains("lks-six-break")) continue;
            if (el.id === "lksDup" || el.id === "kitLaunch") continue;
            if (el.getAttribute("data-arrange")) out.push(el);
        }
        return out;
    }

    function lksArrangeToolItems() {
        var items = lksArrangeList(document.getElementById("toolRow"), true);
        var extra = lksArrangeList(document.getElementById("lksColRail"), true);
        var i;
        for (i = 0; i < extra.length; i++) items.push(extra[i]);
        return items;
    }

    var LKS_SHADE_FACTORY = ["modes/reverse", "modes/chain", "tools/stroke", "tools/parent", "kitShot", "precomp", "unprecomp", "tools/crop", "nullBind", "acts/duplicate", "kitStroke", "kitPictures", "ease/bounce", "ease/elastic", "ease/linear", "ease/soft", "ease/in", "ease/out"];
    var LKS_ARRANGE_FACTORY = {
        tools: ["stroke", "strokes", "selects", "parent", "interp", "trim", "kitShot", "precomp", "unprecomp", "vector", "artboard", "animBend", "animSpin", "limb", "crop", "nullBind", "kitFind", "textFonts", "path", "animFader", "kitExport", "duplicate", "kitStroke", "textFind", "animConnect", "animStop", "animDelayer", "pathPro", "kitPictures", "textBox", "textLimit", "textWiggly", "animBlink", "extrude", "animBounce", "card", "textHighlight", "textSplit", "textType", "textReveal", "camRig", "counter", "spatial", "expr"],
        modes: ["time", "left", "right", "reverse", "chain"],
        ease: ["bounce", "elastic", "linear", "soft", "in", "out"],
        sections: ["objectRow"],
        shade: ["modes/reverse", "modes/chain", "tools/stroke", "tools/parent", "kitShot", "precomp", "unprecomp", "tools/crop", "nullBind", "acts/duplicate", "kitStroke", "kitPictures", "ease/bounce", "ease/elastic", "ease/linear", "ease/soft", "ease/in", "ease/out"],
        plain: [],
        hidden: [],
        cols: 7,
        toolRows: [
            ["stroke", "strokes", "", "selects", "", "", "parent"],
            ["interp", "", "", "trim", "kitShot", "precomp", "unprecomp"],
            ["vector", "artboard", "animBend", "animSpin", "limb", "crop", "nullBind"],
            ["kitFind", "textFonts", "path", "animFader", "kitExport", "duplicate", "kitStroke"],
            ["textFind", "animConnect", "animStop", "animDelayer", "pathPro", "kitPictures", ""],
            ["textBox", "textLimit", "textWiggly", "animBlink", "extrude", "animBounce", "card"],
            ["textHighlight", "textSplit", "textType", "textReveal", "camRig", "counter", ""],
            ["spatial", "", "", "", "", "", ""],
            ["expr", "", "", "", "", "", ""]
        ],
        groups: {
            time: ["align", "stagger", "staggerUp", "random"],
            strokes: ["merge", "extract"],
            selects: ["selectFill", "selectStroke", "selectPath"],
            interp: ["linear", "ease", "continuous", "hold", "roving", "freeze"],
            spatial: ["spatialLinear", "spatialBezier", "nearest", "fixSpatial", "speed", "overlap"],
            expr: ["remap", "tilt", "pulse", "exprRemove", "exprFindReplace", "exprAdd"]
        }
    };

    function lksArrangeFactory() {
        return JSON.parse(JSON.stringify(LKS_ARRANGE_FACTORY));
    }

    function lksShadeToken(el) {
        var key, home;
        if (!el || !el.getAttribute) return "";
        key = el.getAttribute("data-lks") || "";
        home = el.getAttribute("data-home") || "";
        if (!key) return "";
        return home ? home + "/" + key : key;
    }

    function lksShadeHost(el) {
        if (!el) return null;
        if (el.classList && el.classList.contains("ease-btn") && el.parentNode) return el.parentNode;
        return el;
    }

    function lksShadeButton(node) {
        var block = document.getElementById("lksBlock");
        var host;
        while (node && node !== block) {
            if (node.getAttribute && node.tagName === "BUTTON") {
                host = lksShadeHost(node);
                if (host && lksShadeToken(host)) return host;
            }
            node = node.parentNode;
        }
        return null;
    }

    function lksShadeList() {
        var block = document.getElementById("lksBlock");
        var nodes, i, el, out, seen;
        out = [];
        seen = {};
        if (!block) return out;
        nodes = block.querySelectorAll("button[data-lks], .ease-chip[data-lks]");
        for (i = 0; i < nodes.length; i++) {
            el = lksShadeHost(nodes[i]);
            if (!el || !lksShadeToken(el) || seen[lksShadeToken(el)]) continue;
            if (el.closest && el.closest("#lksBin")) continue;
            seen[lksShadeToken(el)] = true;
            out.push(el);
        }
        return out;
    }

    function lksShadeFactory(token) {
        var i;
        for (i = 0; i < LKS_SHADE_FACTORY.length; i++) {
            if (LKS_SHADE_FACTORY[i] === token) return true;
        }
        return false;
    }

    function lksShadeCssDark(el) {
        return !!(el && el.classList && el.classList.contains("ease-chip"));
    }

    function lksShadeIsDark(el) {
        if (!el || !el.classList) return false;
        if (el.classList.contains("is-shade")) return true;
        if (el.classList.contains("is-plain")) return false;
        return lksShadeCssDark(el) || lksShadeFactory(lksShadeToken(el));
    }

    function lksShadePaint(el, dark) {
        var token;
        if (!el || !el.classList) return;
        token = lksShadeToken(el);
        el.classList.toggle("is-shade", !!dark);
        el.classList.toggle("is-plain", !dark && (lksShadeCssDark(el) || lksShadeFactory(token)));
    }

    function lksShadeRead() {
        var nodes = lksShadeList();
        var shade = [];
        var plain = [];
        var i, el, token;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            token = lksShadeToken(el);
            if (!token) continue;
            if (el.classList.contains("is-shade")) shade.push(token);
            else if (el.classList.contains("is-plain")) plain.push(token);
        }
        return { shade: shade, plain: plain };
    }

    function lksShadeApply(saved) {
        var nodes = lksShadeList();
        var shade = {};
        var plain = {};
        var custom = !!(saved && (saved.shade || saved.plain));
        var i, el, token, dark;
        var shadeList = custom ? (saved.shade || []) : LKS_SHADE_FACTORY;
        var plainList = custom ? (saved.plain || []) : [];
        for (i = 0; i < shadeList.length; i++) shade[String(shadeList[i] || "")] = true;
        for (i = 0; i < plainList.length; i++) plain[String(plainList[i] || "")] = true;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            token = lksShadeToken(el);
            if (!token) continue;
            if (shade[token]) dark = true;
            else if (plain[token]) dark = false;
            else if (!custom) dark = lksShadeFactory(token) || lksShadeCssDark(el);
            else dark = lksShadeCssDark(el);
            lksShadePaint(el, dark);
        }
    }

    function lksShadeToggle(el) {
        if (!el) return;
        lksShadePaint(el, !lksShadeIsDark(el));
        lksArrangeSave();
    }


    function lksHideToken(el) {
        var key, home;
        if (!el || !el.getAttribute || lksArrangeIsGap(el)) return "";
        key = el.getAttribute("data-lks") || "";
        home = el.getAttribute("data-home") || "";
        if (!key) return "";
        return home ? home + "/" + key : key;
    }

    function lksHideHost(node) {
        var block = document.getElementById("lksBlock");
        while (node && node !== block) {
            if (node.getAttribute && node.getAttribute("data-lks") && !lksArrangeIsGap(node) && !node.hidden) return node;
            node = node.parentNode;
        }
        return null;
    }

    function lksHideRestoreTarget(node) {
        var block = document.getElementById("lksBlock");
        var el = lksHideHost(node);
        var pick = null;
        while (el && el !== block) {
            if (el.classList && el.classList.contains("is-lks-hidden")) pick = el;
            el = lksHideHost(el.parentNode);
        }
        return pick;
    }

    function lksHideList() {
        var block = document.getElementById("lksBlock");
        var nodes, i, el, out, seen, token;
        out = [];
        seen = {};
        if (!block) return out;
        nodes = block.querySelectorAll("[data-lks]");
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            if (!el || el.hidden || lksArrangeIsGap(el)) continue;
            if (el.closest && el.closest("#lksBin")) continue;
            token = lksHideToken(el);
            if (!token || seen[token]) continue;
            seen[token] = true;
            out.push(el);
        }
        return out;
    }

    function lksHideMatch(el, token) {
        var hide = lksHideToken(el);
        var key = el && el.getAttribute ? (el.getAttribute("data-lks") || "") : "";
        token = String(token || "");
        return !!(token && (token === hide || token === key));
    }

    function lksHideRead() {
        var nodes = lksHideList();
        var hidden = [];
        var i, token;
        for (i = 0; i < nodes.length; i++) {
            if (!nodes[i].classList.contains("is-lks-hidden")) continue;
            token = lksHideToken(nodes[i]);
            if (token) hidden.push(token);
        }
        return hidden;
    }

    function lksHideGroupButtons(group) {
        var out = [];
        var i, el;
        if (!group) return out;
        for (i = 0; i < group.children.length; i++) {
            el = group.children[i];
            if (!el.getAttribute || el.hidden) continue;
            if (el.tagName !== "BUTTON" && !(el.classList && el.classList.contains("icon-btn"))) continue;
            if (!el.getAttribute("data-lks")) continue;
            out.push(el);
        }
        return out;
    }

    function lksHideSyncGroups() {
        var groups = document.querySelectorAll("#lksBlock [data-group]");
        var g, group, kids, i, vis;
        for (g = 0; g < groups.length; g++) {
            group = groups[g];
            kids = lksHideGroupButtons(group);
            vis = 0;
            for (i = 0; i < kids.length; i++) {
                if (!kids[i].classList.contains("is-lks-hidden")) vis++;
            }
            group.setAttribute("data-lks-vis", String(vis));
            if (kids.length && !vis) group.classList.add("is-lks-empty");
            else group.classList.remove("is-lks-empty");
        }
    }

    function lksHideDecorate() {
        var nodes = lksHideList();
        var i, c, el, mark, hidden;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            mark = null;
            for (c = 0; c < el.children.length; c++) {
                if (el.children[c].classList && el.children[c].classList.contains("lks-hide-x")) {
                    mark = el.children[c];
                    break;
                }
            }
            if (!mark) {
                mark = document.createElement("span");
                mark.className = "lks-hide-x";
                mark.setAttribute("aria-hidden", "true");
                el.appendChild(mark);
            }
            hidden = el.classList.contains("is-lks-hidden");
            mark.textContent = hidden ? "+" : "\u2212";
            mark.setAttribute("data-tip", hidden ? "Show this button" : "Hide this button");
        }
        lksHideSyncGroups();
    }

    function lksHideApply(saved) {
        var nodes = lksHideList();
        var list = saved && saved.hidden && typeof saved.hidden.length === "number" ? saved.hidden : [];
        var i, j, el, on;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            on = false;
            for (j = 0; j < list.length; j++) {
                if (lksHideMatch(el, list[j])) {
                    on = true;
                    break;
                }
            }
            el.classList.toggle("is-lks-hidden", on);
        }
        lksHideDecorate();
    }

    function lksHideToggle(el) {
        if (!el || !el.classList) return;
        el.classList.toggle("is-lks-hidden");
        lksHideDecorate();
        lksArrangeSave();
        lksFitSingleIcons();
        lksSyncAnchor();
    }

    function lksArrangeRead() {
        var tools = lksArrangeToolItems();
        var modes = lksArrangeList(document.getElementById("layerModes"), false);
        var ease = lksArrangeList(document.getElementById("easeGrid"), false);
        var sections = [];
        var block = document.getElementById("lksBlock");
        var marks = lksShadeRead();
        var i, el, id;
        var order = { tools: [], modes: [], ease: [], sections: [], shade: marks.shade, plain: marks.plain, hidden: lksHideRead() };
        for (i = 0; i < tools.length; i++) order.tools.push(lksArrangeToken(tools[i]));
        order.toolRows = lksArrangeDropEmptyTokenRows(lksArrangeRowTokens(lksArrangeCurrentRows()));
        for (i = 0; i < modes.length; i++) order.modes.push(lksArrangeToken(modes[i]));
        for (i = 0; i < ease.length; i++) order.ease.push(lksArrangeToken(ease[i]));
        if (block) {
            for (i = 0; i < block.children.length; i++) {
                el = block.children[i];
                id = el.id || "";
                if (id === "keyRow" || id === "exprRow" || id === "objectRow") sections.push(id);
            }
        }
        order.sections = sections;
        order.groups = lksArrangeReadGroups();
        order.cols = lksArrangeCols();
        order.headRows = lksArrangeHeadTokens();
        return order;
    }

    function lksArrangeSave(order) {
        try { localStorage.setItem(LKS_ARRANGE_KEY, JSON.stringify(order || lksArrangeRead())); } catch (eSave) {}
    }

    function lksArrangeSplitVectors(saved) {
        var order = ["vector", "artboard", "trim"];
        var src, next, i, r, token, row, skip, key;
        if (!saved) return saved;
        src = saved.groups && saved.groups.vectors;
        if (src && src.length) {
            next = [];
            for (i = 0; i < src.length; i++) {
                token = String(src[i] || "");
                if ((token === "vector" || token === "artboard" || token === "trim") && next.indexOf(token) < 0) next.push(token);
            }
            for (i = 0; i < order.length; i++) if (next.indexOf(order[i]) < 0) next.push(order[i]);
            order = next;
        }
        if (saved.tools && saved.tools.length) {
            next = [];
            for (i = 0; i < saved.tools.length; i++) {
                token = String(saved.tools[i] || "");
                if (token === "vectors") {
                    for (key = 0; key < order.length; key++) next.push(order[key]);
                } else next.push(token);
            }
            saved.tools = next;
        }
        if (saved.toolRows && saved.toolRows.length) {
            next = [];
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                src = [];
                for (i = 0; i < row.length; i++) {
                    token = String(row[i] || "");
                    if (token === "vectors") {
                        for (key = 0; key < order.length; key++) src.push(order[key]);
                        skip = 0;
                        while (skip < 2 && i + 1 < row.length && !row[i + 1]) {
                            i++;
                            skip++;
                        }
                    } else src.push(row[i]);
                }
                next.push(src);
            }
            saved.toolRows = next;
        }
        return saved;
    }

    function lksArrangeHasToken(saved, token) {
        var i, r, row;
        if (!saved) return false;
        if (saved.tools && saved.tools.indexOf(token) >= 0) return true;
        if (saved.toolRows && saved.toolRows.length) {
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                for (i = 0; i < row.length; i++) if (String(row[i] || "") === token) return true;
            }
        }
        return false;
    }

    function lksArrangeSplitStroke(saved) {
        var next, i, r, token, row, src, skip, group;
        if (!saved) return saved;
        if (lksArrangeHasToken(saved, "stroke")) return saved;
        if (saved.tools && saved.tools.length) {
            next = [];
            for (i = 0; i < saved.tools.length; i++) {
                token = String(saved.tools[i] || "");
                if (token === "stroke") continue;
                if (token === "strokes") {
                    next.push("stroke");
                    next.push("strokes");
                } else next.push(token);
            }
            saved.tools = next;
        }
        if (saved.toolRows && saved.toolRows.length) {
            next = [];
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                src = [];
                for (i = 0; i < row.length; i++) {
                    token = String(row[i] || "");
                    if (token === "stroke") continue;
                    if (token === "strokes") {
                        src.push("stroke");
                        src.push("strokes");
                        if (row.length === 6) {
                            src.push("");
                            skip = 0;
                            while (skip < 2 && i + 1 < row.length && !row[i + 1]) {
                                i++;
                                skip++;
                            }
                        }
                    } else src.push(row[i]);
                }
                next.push(src);
            }
            saved.toolRows = next;
        }
        group = saved.groups && saved.groups.strokes;
        if (group && group.length) {
            next = [];
            for (i = 0; i < group.length; i++) {
                token = String(group[i] || "");
                if (token && token !== "stroke") next.push(token);
            }
            saved.groups.strokes = next;
        }
        return saved;
    }

    function lksArrangeInsertPrecomp(saved) {
        var next, i, token, had;
        if (!saved) return saved;
        had = false;
        if (saved.tools && saved.tools.length) {
            for (i = 0; i < saved.tools.length; i++) {
                if (String(saved.tools[i] || "") === "precomp") had = true;
            }
            if (!had) {
                next = [];
                for (i = 0; i < saved.tools.length; i++) {
                    token = String(saved.tools[i] || "");
                    if (token === "unprecomp") next.push("precomp");
                    next.push(token);
                }
                if (next.indexOf("precomp") < 0) {
                    next = [];
                    for (i = 0; i < saved.tools.length; i++) {
                        next.push(saved.tools[i]);
                        if (String(saved.tools[i] || "") === "kitShot") next.push("precomp");
                    }
                }
                saved.tools = next;
                saved.toolRows = [];
            }
        }
        if (saved.shade && saved.shade.length) {
            had = false;
            for (i = 0; i < saved.shade.length; i++) {
                if (String(saved.shade[i] || "") === "precomp") had = true;
            }
            if (!had) {
                next = [];
                for (i = 0; i < saved.shade.length; i++) {
                    token = String(saved.shade[i] || "");
                    if (token === "unprecomp") next.push("precomp");
                    next.push(token);
                }
                saved.shade = next;
            }
        }
        return saved;
    }

    function lksArrangeInsertPathPro(saved) {
        var next, i, r, token, row, had;
        if (!saved) return saved;
        had = false;
        if (saved.tools && saved.tools.length) {
            for (i = 0; i < saved.tools.length; i++) {
                if (String(saved.tools[i] || "") === "pathPro") had = true;
            }
            if (!had) {
                next = [];
                for (i = 0; i < saved.tools.length; i++) {
                    token = String(saved.tools[i] || "");
                    next.push(token);
                    if (token === "animBounce") next.push("pathPro");
                }
                if (next.indexOf("pathPro") < 0) next.push("pathPro");
                saved.tools = next;
            }
        }
        if (saved.toolRows && saved.toolRows.length) {
            had = false;
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                for (i = 0; i < row.length; i++) {
                    if (String(row[i] || "") === "pathPro") had = true;
                }
            }
            if (!had) {
                next = [];
                for (r = 0; r < saved.toolRows.length; r++) {
                    row = (saved.toolRows[r] || []).slice();
                    if (!had) {
                        for (i = 0; i < row.length; i++) {
                            if (String(row[i] || "") !== "animBounce") continue;
                            if (i + 1 < row.length && !row[i + 1]) {
                                row[i + 1] = "pathPro";
                                had = true;
                            }
                            break;
                        }
                    }
                    next.push(row);
                }
                if (!had) next.push(["pathPro", "", "", "", "", ""]);
                saved.toolRows = next;
            }
        }
        return saved;
    }

    function lksArrangeInsertCamRig(saved) {
        var next, i, r, token, row, had;
        if (!saved) return saved;
        had = false;
        if (saved.tools && saved.tools.length) {
            for (i = 0; i < saved.tools.length; i++) {
                if (String(saved.tools[i] || "") === "camRig") had = true;
            }
            if (!had) {
                next = [];
                for (i = 0; i < saved.tools.length; i++) {
                    token = String(saved.tools[i] || "");
                    next.push(token);
                    if (token === "pathPro") next.push("camRig");
                }
                if (next.indexOf("camRig") < 0) next.push("camRig");
                saved.tools = next;
            }
        }
        if (saved.toolRows && saved.toolRows.length) {
            had = false;
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                for (i = 0; i < row.length; i++) {
                    if (String(row[i] || "") === "camRig") had = true;
                }
            }
            if (!had) {
                next = [];
                for (r = 0; r < saved.toolRows.length; r++) {
                    row = (saved.toolRows[r] || []).slice();
                    if (!had) {
                        for (i = 0; i < row.length; i++) {
                            if (String(row[i] || "") !== "pathPro") continue;
                            if (i + 1 < row.length && !row[i + 1]) {
                                row[i + 1] = "camRig";
                                had = true;
                            }
                            break;
                        }
                    }
                    next.push(row);
                }
                if (!had) next.push(["camRig", "", "", "", "", ""]);
                saved.toolRows = next;
            }
        }
        return saved;
    }

    function lksArrangeInsertExtrude(saved) {
        var next, i, r, token, row, had;
        if (!saved) return saved;
        had = false;
        if (saved.tools && saved.tools.length) {
            for (i = 0; i < saved.tools.length; i++) {
                if (String(saved.tools[i] || "") === "extrude") had = true;
            }
            if (!had) {
                next = [];
                for (i = 0; i < saved.tools.length; i++) {
                    token = String(saved.tools[i] || "");
                    next.push(token);
                    if (token === "camRig") next.push("extrude");
                }
                if (next.indexOf("extrude") < 0) next.push("extrude");
                saved.tools = next;
            }
        }
        if (saved.toolRows && saved.toolRows.length) {
            had = false;
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                for (i = 0; i < row.length; i++) {
                    if (String(row[i] || "") === "extrude") had = true;
                }
            }
            if (!had) {
                next = [];
                for (r = 0; r < saved.toolRows.length; r++) {
                    row = (saved.toolRows[r] || []).slice();
                    if (!had) {
                        for (i = 0; i < row.length; i++) {
                            if (String(row[i] || "") !== "camRig") continue;
                            if (i + 1 < row.length && !row[i + 1]) {
                                row[i + 1] = "extrude";
                                had = true;
                            }
                            break;
                        }
                    }
                    next.push(row);
                }
                if (!had) next.push(["extrude", "", "", "", "", ""]);
                saved.toolRows = next;
            }
        }
        return saved;
    }

    function lksArrangeInsertCard(saved) {
        var next, i, r, token, row, had;
        if (!saved) return saved;
        had = false;
        if (saved.tools && saved.tools.length) {
            for (i = 0; i < saved.tools.length; i++) {
                if (String(saved.tools[i] || "") === "card") had = true;
            }
            if (!had) {
                next = [];
                for (i = 0; i < saved.tools.length; i++) {
                    token = String(saved.tools[i] || "");
                    next.push(token);
                    if (token === "extrude") next.push("card");
                }
                if (next.indexOf("card") < 0) next.push("card");
                saved.tools = next;
            }
        }
        if (saved.toolRows && saved.toolRows.length) {
            had = false;
            for (r = 0; r < saved.toolRows.length; r++) {
                row = saved.toolRows[r] || [];
                for (i = 0; i < row.length; i++) {
                    if (String(row[i] || "") === "card") had = true;
                }
            }
            if (!had) {
                next = [];
                for (r = 0; r < saved.toolRows.length; r++) {
                    row = (saved.toolRows[r] || []).slice();
                    if (!had) {
                        for (i = 0; i < row.length; i++) {
                            if (String(row[i] || "") !== "extrude") continue;
                            if (i + 1 < row.length && !row[i + 1]) {
                                row[i + 1] = "card";
                                had = true;
                            }
                            break;
                        }
                    }
                    next.push(row);
                }
                if (!had) next.push(["card", "", "", "", "", ""]);
                saved.toolRows = next;
            }
        }
        return saved;
    }

    function lksArrangeLoad() {
        var raw = "";
        try { raw = localStorage.getItem(LKS_ARRANGE_KEY) || ""; } catch (eLoad) { return lksArrangeFactory(); }
        if (!raw) return lksArrangeFactory();
        try {
            var saved = lksArrangeInsertCard(lksArrangeInsertExtrude(lksArrangeInsertCamRig(lksArrangeInsertPathPro(lksArrangeInsertPrecomp(lksArrangeSplitStroke(lksArrangeSplitVectors(JSON.parse(raw))))))));
            if (saved && saved.modes && saved.modes.join(",") === "time,chain,reverse,left,right") {
                saved.modes = ["time", "left", "right", "reverse", "chain"];
            }
            lksArrangeColsFromSaved(saved);
            if (saved && saved.toolRows) {
                lksArrangePadTokenRows(saved.toolRows);
                saved.toolRows = lksArrangeDropEmptyTokenRows(saved.toolRows);
            }
            return saved;
        } catch (eParse) { return lksArrangeFactory(); }
    }

    function lksArrangePlace(parent, tokens, nodes) {
        var map = {};
        var used = {};
        var i, token, el;
        if (!parent || !tokens) return;
        for (i = 0; i < nodes.length; i++) map[lksArrangeToken(nodes[i])] = nodes[i];
        for (i = 0; i < tokens.length; i++) {
            token = String(tokens[i] || "");
            el = map[token];
            if (!el || used[token]) continue;
            used[token] = true;
            parent.appendChild(el);
        }
        for (i = 0; i < nodes.length; i++) {
            token = lksArrangeToken(nodes[i]);
            if (!used[token]) parent.appendChild(nodes[i]);
        }
    }

    function lksArrangeSpan(el) {
        var kind = el && el.getAttribute ? el.getAttribute("data-arrange") : "";
        if (kind === "block") return LKS_BLOCK;
        if (kind === "half") return 3;
        if (kind === "pair") return 2;
        return 1;
    }

    function lksArrangeDropCol(x, rect, span) {
        var m = lksArrangeMetrics();
        var pitch = Math.max(1, m.pitch || 1);
        var grab = lksArrangeDrag && typeof lksArrangeDrag.grabDX === "number" ? lksArrangeDrag.grabDX : 0;
        var col = Math.round((x - grab - (rect ? rect.left : 0)) / pitch);
        if (col < 0) col = 0;
        if (span < 1) span = 1;
        if (col > lksArrangeCols() - span) col = Math.max(0, lksArrangeCols() - span);
        if (span === 3) col = col - (col % 3);
        if (span === LKS_BLOCK) col = col - (col % LKS_BLOCK);
        return col;
    }

    function lksArrangePlan(items) {
        var rows = [];
        var row = [];
        var col = 0;
        var cols = lksArrangeCols();
        var queue = items.slice();
        var el, span;
        function flush() {
            if (row.length) rows.push(row);
            row = [];
            col = 0;
        }
        while (queue.length) {
            el = queue.shift();
            span = lksArrangeSpan(el);
            if (span === 3 && col % 3 !== 0) {
                while (col % 3 !== 0 && col < cols && queue.length && lksArrangeSpan(queue[0]) === 1) {
                    row.push(queue.shift());
                    col += 1;
                }
            }
            if (col !== 0 && (span === LKS_BLOCK || col + span > cols || (span === 3 && !lksArrangeHalfOk(col)))) flush();
            row.push(el);
            col += span;
            if (col >= cols) flush();
        }
        flush();
        return rows;
    }

    function lksArrangeAdoptBlocks() {
        var row = document.getElementById("toolRow");
        var keys = document.getElementById("keyRow");
        var expr = document.getElementById("exprRow");
        if (!row) return;
        if (keys && keys.parentNode !== row) row.appendChild(keys);
        if (expr && expr.parentNode !== row) row.appendChild(expr);
    }

    function lksArrangeRowSpan(row) {
        var n = 0;
        var i;
        for (i = 0; i < row.length; i++) n += lksArrangeSpan(row[i]);
        return n;
    }


    function lksArrangeRowsCopy(rows) {
        var out = [];
        var r;
        for (r = 0; r < (rows || []).length; r++) out.push(rows[r].slice());
        return out;
    }

    var LKS_TAIL = { tail: true };

    function lksArrangeIsTail(cell) {
        return cell === LKS_TAIL;
    }

    function lksArrangeRowsMatch(rows, items) {
        var flat = lksArrangeRowsFlat(rows);
        var i;
        if (!rows || flat.length !== items.length) return false;
        for (i = 0; i < items.length; i++) if (flat[i] !== items[i]) return false;
        return true;
    }

    function lksArrangeRowsFlat(rows) {
        var flat = [];
        var r, i, cell;
        for (r = 0; r < (rows || []).length; r++) {
            for (i = 0; i < rows[r].length; i++) {
                cell = rows[r][i];
                if (!cell || lksArrangeIsTail(cell)) continue;
                flat.push(cell);
            }
        }
        return flat;
    }

    function lksArrangeEmptySlots() {
        var slots = [];
        var i;
        for (i = 0; i < lksArrangeCols(); i++) slots.push(null);
        return slots;
    }

    function lksArrangeSlotsFromItems(items) {
        var slots = lksArrangeEmptySlots();
        var col = 0;
        var i, k, el, span;
        for (i = 0; i < (items || []).length; i++) {
            el = items[i];
            if (!el || lksArrangeIsTail(el)) continue;
            span = lksArrangeSpan(el);
            if (span === 3 && !lksArrangeHalfOk(col)) col += 3 - (col % 3);
            if (span === LKS_BLOCK && !lksArrangeBlockOk(col)) col += LKS_BLOCK - (col % LKS_BLOCK);
            if (col + span > lksArrangeCols()) break;
            slots[col] = el;
            for (k = 1; k < span; k++) slots[col + k] = LKS_TAIL;
            col += span;
        }
        return slots;
    }

    function lksArrangeSlotRows(rows) {
        var out = [];
        var r, row, slots;
        for (r = 0; r < (rows || []).length; r++) {
            row = rows[r] || [];
            if (row.length === lksArrangeCols()) {
                slots = row.slice();
                out.push(slots);
            } else out.push(lksArrangeSlotsFromItems(row));
        }
        return out;
    }

    function lksArrangeRowTokens(rows) {
        var out = [];
        var r, i, row, slots;
        rows = lksArrangeSlotRows(rows);
        for (r = 0; r < rows.length; r++) {
            slots = rows[r];
            row = [];
            for (i = 0; i < lksArrangeCols(); i++) row.push(slots[i] && !lksArrangeIsTail(slots[i]) ? lksArrangeToken(slots[i]) : "");
            out.push(row);
        }
        return out;
    }

    function lksArrangePlaceSlot(slots, col, el) {
        var span = lksArrangeSpan(el);
        var k;
        if (col < 0 || col + span > lksArrangeCols()) return false;
        slots[col] = el;
        for (k = 1; k < span; k++) slots[col + k] = LKS_TAIL;
        return true;
    }

    function lksArrangeClearGaps() {
        var row = document.getElementById("toolRow");
        var i, el;
        if (!row) return;
        for (i = row.children.length - 1; i >= 0; i--) {
            el = row.children[i];
            if (el.classList && el.classList.contains("lks-slot")) row.removeChild(el);
        }
    }

    function lksArrangeMigrateRows(tokenRows, items) {
        var map = {};
        var out = [];
        var r, i, row, token, span, last, next;
        for (i = 0; i < (items || []).length; i++) map[lksArrangeToken(items[i])] = items[i];
        for (r = 0; r < (tokenRows || []).length; r++) {
            row = tokenRows[r] || [];
            if (row.length < 6) {
                next = [];
                for (i = 0; i < row.length; i++) if (row[i]) next.push(String(row[i]));
                if (next.length) out.push(next);
                continue;
            }
            span = 0;
            last = -1;
            for (i = 0; i < row.length; i++) {
                token = String(row[i] || "");
                if (span > 0) { span--; continue; }
                if (!token) continue;
                span = lksArrangeTokenSpan(token, map) - 1;
                last = i + span;
            }
            if (last < 0) {
                out.push(row.slice());
                continue;
            }
            next = [];
            span = 0;
            for (i = 0; i < row.length; i++) {
                token = String(row[i] || "");
                if (span > 0) {
                    span--;
                    next.push("");
                    continue;
                }
                if (token) {
                    next.push(token);
                    span = lksArrangeTokenSpan(token, map) - 1;
                    continue;
                }
                if (i <= last) {
                    token = lksArrangeGapId(map);
                    map[token] = true;
                    next.push(token);
                } else next.push("");
            }
            out.push(next);
        }
        return out;
    }

    function lksArrangeRowsFromTokens(tokenRows, items) {
        var map = {};
        var used = {};
        var rows = [];
        var r, i, token, el, row, slots, col, span, placed;
        for (i = 0; i < items.length; i++) map[lksArrangeToken(items[i])] = items[i];
        for (r = 0; r < (tokenRows || []).length; r++) {
            row = tokenRows[r] || [];
            if (row.length >= 6) {
                slots = lksArrangeEmptySlots();
                placed = false;
                span = 0;
                col = -1;
                for (i = 0; i < row.length; i++) {
                    token = String(row[i] || "");
                    if (span > 0) { span--; continue; }
                    if (!token) continue;
                    span = lksArrangeTokenSpan(token, map) - 1;
                    col = i + span;
                }
                span = 0;
                for (i = 0; i < row.length && i < lksArrangeCols(); i++) {
                    token = String(row[i] || "");
                    if (span > 0) { span--; continue; }
                    if (!token) continue;
                    if (/^gap\d+$/.test(token)) {
                        el = map[token] || document.querySelector('[data-lks="' + token + '"]') || lksArrangeMakeGap(token);
                        map[token] = el;
                    } else el = map[token];
                    if (!el || used[token]) continue;
                    span = lksArrangeSpan(el);
                    if (span === 3 && !lksArrangeHalfOk(i)) continue;
                    if (span === LKS_BLOCK && !lksArrangeBlockOk(i)) continue;
                    if (i + span > lksArrangeCols()) continue;
                    used[token] = true;
                    lksArrangePlaceSlot(slots, i, el);
                    placed = true;
                    span = span - 1;
                }
                rows.push(slots);
            } else {
                row = [];
                for (i = 0; i < tokenRows[r].length; i++) {
                    token = String(tokenRows[r][i] || "");
                    el = map[token];
                    if (!el || used[token]) continue;
                    used[token] = true;
                    row.push(el);
                }
                if (row.length) rows.push(lksArrangeSlotsFromItems(row));
            }
        }
        for (i = 0; i < items.length; i++) {
            token = lksArrangeToken(items[i]);
            if (used[token]) continue;
            el = items[i];
            span = lksArrangeSpan(el);
            placed = false;
            for (r = 0; r < rows.length && !placed; r++) {
                slots = rows[r];
                for (col = 0; col <= lksArrangeCols() - span; col++) {
                    if (span === 3 && !lksArrangeHalfOk(col)) continue;
                    if (span === LKS_BLOCK && !lksArrangeBlockOk(col)) continue;
                    if (!lksArrangeSlotOpen(slots, col, span)) continue;
                    lksArrangePlaceSlot(slots, col, el);
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                slots = lksArrangeEmptySlots();
                lksArrangePlaceSlot(slots, 0, el);
                rows.push(slots);
            }
            used[token] = true;
        }
        return rows;
    }

    function lksArrangeSlotOpen(slots, col, span) {
        var i;
        if (!slots || col < 0 || col + span > lksArrangeCols()) return false;
        for (i = 0; i < span; i++) if (slots[col + i]) return false;
        return true;
    }

    function lksArrangeCurrentRows() {
        var items = lksArrangeToolItems();
        var kept = [];
        var n;
        for (n = 0; n < items.length; n++) if (!lksArrangeHeadHas(items[n])) kept.push(items[n]);
        items = kept;
        if (lksArrangeHeldRows && lksArrangeRowsMatch(lksArrangeHeldRows, items)) return lksArrangeSlotRows(lksArrangeHeldRows);
        return lksArrangeSlotRows(lksArrangePlan(items));
    }

    function lksArrangeRemoveItem(rows, el) {
        var r, i, k, span;
        for (r = 0; r < rows.length; r++) {
            i = rows[r].indexOf(el);
            if (i < 0) continue;
            span = lksArrangeSpan(el);
            for (k = 0; k < span && i + k < rows[r].length; k++) rows[r][i + k] = null;
            return { index: r, col: i, removed: false };
        }
        return { index: -1, col: -1, removed: false };
    }

    function lksArrangeClearSlots(slots, col, span) {
        var i;
        for (i = 0; i < span; i++) slots[col + i] = null;
    }

    function lksArrangeSlotItems(slots, col, span) {
        var out = [];
        var i, cell, start;
        for (i = 0; i < span; i++) {
            cell = slots[col + i];
            if (!cell) continue;
            if (lksArrangeIsTail(cell)) {
                start = col + i;
                while (start > 0 && lksArrangeIsTail(slots[start])) start--;
                cell = slots[start];
            }
            if (cell && !lksArrangeIsTail(cell) && out.indexOf(cell) < 0) out.push(cell);
        }
        return out;
    }

    function lksArrangeFillRows(rows, from, to) {
        var r, next, item, span, room;
        if (from < 0) from = 0;
        r = from;
        while (r <= to && r < rows.length) {
            if (!rows[r].length) {
                rows.splice(r, 1);
                to--;
                continue;
            }
            while (r < to && r + 1 < rows.length && lksArrangeRowSpan(rows[r]) < lksArrangeCols()) {
                next = rows[r + 1];
                if (!next.length) {
                    rows.splice(r + 1, 1);
                    to--;
                    continue;
                }
                item = next[0];
                span = lksArrangeSpan(item);
                room = lksArrangeCols() - lksArrangeRowSpan(rows[r]);
                if (span > room) break;
                if (span === 3 && !lksArrangeHalfOk(lksArrangeRowSpan(rows[r]))) break;
                rows[r].push(next.shift());
                if (!next.length) {
                    rows.splice(r + 1, 1);
                    to--;
                }
            }
            r++;
        }
        return rows;
    }

    function lksArrangeSplitRows(rows, from) {
        var r, row, keep, overflow, used, i, span;
        for (r = from; r < rows.length; r++) {
            row = rows[r];
            keep = [];
            overflow = [];
            used = 0;
            for (i = 0; i < row.length; i++) {
                span = lksArrangeSpan(row[i]);
                if (used !== 0 && (span === LKS_BLOCK || used + span > lksArrangeCols() || (span === 3 && !lksArrangeHalfOk(used)))) {
                    overflow = row.slice(i);
                    break;
                }
                keep.push(row[i]);
                used += span;
                if (used >= lksArrangeCols()) {
                    overflow = row.slice(i + 1);
                    break;
                }
            }
            rows[r] = keep;
            if (!overflow.length) continue;
            if (r + 1 < rows.length) rows[r + 1] = overflow.concat(rows[r + 1]);
            else rows.push(overflow);
        }
        return rows;
    }

    function lksArrangeFindRow(rows, token) {
        var r, i;
        for (r = 0; r < rows.length; r++) {
            for (i = 0; i < rows[r].length; i++) {
                if (lksArrangeToken(rows[r][i]) === token) return r;
            }
        }
        return -1;
    }

    function lksArrangePack(rows) {
        var row = document.getElementById("toolRow");
        var items, breaks, slots, pads, i, r, el, br, need, slotNeed, cols, rendered;
        if (!row || !lksLayers()) return;
        lksArrangeAdoptBlocks();
        items = lksArrangeToolItems();
        for (i = 0; i < items.length; i++) lksArrangeClearRailStyle(items[i]);
        items = items.filter(function (el) { return !lksArrangeHeadHas(el); });
        if (rows && rows.length) rows = lksArrangeRowsCopy(rows);
        else if (lksArrangeHeldRows && lksArrangeRowsMatch(lksArrangeHeldRows, items)) rows = lksArrangeRowsCopy(lksArrangeHeldRows);
        else rows = lksArrangePlan(items);
        rows = lksArrangeSlotRows(rows);
        rows = lksArrangeTrimSlots(rows);
        lksArrangeHeldRows = lksArrangeRowsCopy(rows);
        breaks = [];
        slots = [];
        pads = [];
        cols = lksArrangeCols();
        lksArrangeSyncWidth();
        for (i = 0; i < row.children.length; i++) {
            el = row.children[i];
            if (el.classList && el.classList.contains("lks-six-break")) breaks.push(el);
            if (el.classList && el.classList.contains("lks-slot")) slots.push(el);
            if (el.classList && el.classList.contains("lks-col-pad")) pads.push(el);
        }
        need = 0;
        slotNeed = 0;
        rendered = 0;
        for (r = 0; r < rows.length; r++) {
            if (lksArrangeRowEmpty(rows[r])) continue;
            if (rendered > 0) {
                if (need >= breaks.length) {
                    br = document.createElement("div");
                    br.className = "lks-six-break";
                    br.setAttribute("aria-hidden", "true");
                    breaks.push(br);
                }
                row.appendChild(breaks[need]);
                need++;
            }
            for (i = 0; i < cols; i++) {
                el = rows[r][i];
                if (el && lksArrangeIsTail(el)) continue;
                if (!el) {
                    if (cols >= LKS_BASE_COLS || (lksEditing && lksArrangeRowEmpty(rows[r]))) {
                        el = pads.length ? pads.pop() : lksArrangeMakePad(i);
                        el.setAttribute("data-col", String(i));
                        el.setAttribute("data-row", String(r));
                        lksArrangeDecoratePad(el, r, i);
                        row.appendChild(el);
                    }
                    continue;
                }
                if (lksArrangeIsGap(el)) {
                    slotNeed++;
                    if (slots.indexOf(el) < 0) slots.push(el);
                    lksArrangeDecorateGap(el);
                }
                row.appendChild(el);
            }
            rendered++;
        }
        for (i = need; i < breaks.length; i++) row.appendChild(breaks[i]);
        for (i = 0; i < slots.length; i++) {
            if (!lksArrangeIsGap(slots[i])) {
                if (slots[i].parentNode) slots[i].parentNode.removeChild(slots[i]);
                continue;
            }
            if (!slots[i].parentNode || slots[i].parentNode !== row || !lksArrangeGapUsed(rows, slots[i])) {
                if (slots[i].parentNode) slots[i].parentNode.removeChild(slots[i]);
            }
        }
        for (i = 0; i < pads.length; i++) {
            if (pads[i].parentNode) pads[i].parentNode.removeChild(pads[i]);
        }
        for (i = 0; i < items.length; i++) lksArrangeClearRailStyle(items[i]);
        lksArrangePackLead();
    }

    function lksArrangeDecoratePad(el, rowIndex, col) {
        var mark;
        if (!el) return;
        mark = el.querySelector(".lks-slot-x");
        if (!lksEditing) {
            if (mark && mark.parentNode) mark.parentNode.removeChild(mark);
            return;
        }
        if (mark && mark.parentNode) mark.parentNode.removeChild(mark);
    }

    function lksArrangeMetrics() {
        var row = document.getElementById("toolRow");
        var cs = row ? getComputedStyle(row) : null;
        var six = cs ? parseFloat(cs.getPropertyValue("--lks-six")) : 0;
        var gap = cs ? parseFloat(cs.columnGap) : 0;
        if (!(six > 0)) six = 33.67;
        if (!(gap >= 0)) gap = 4;
        return { six: six, gap: gap, pitch: six + gap };
    }

    function lksArrangeEnsureHead() {
        var r, c, row;
        if (!lksArrangeHead) lksArrangeHead = [];
        while (lksArrangeHead.length < LKS_LEAD_ROWS) lksArrangeHead.push(lksArrangeEmptySlots());
        if (lksArrangeHead.length > LKS_LEAD_ROWS) lksArrangeHead.length = LKS_LEAD_ROWS;
        for (r = 0; r < lksArrangeHead.length; r++) {
            row = lksArrangeHead[r] || [];
            while (row.length < lksArrangeCols()) row.push(null);
            if (row.length > lksArrangeCols()) row = row.slice(0, lksArrangeCols());
            for (c = 0; c < LKS_BASE_COLS && c < row.length; c++) row[c] = null;
            lksArrangeHead[r] = row;
        }
        return lksArrangeHead;
    }

    function lksArrangeHeadTokens() {
        var rows = lksArrangeEnsureHead();
        var out = [];
        var r, i, row;
        if (lksArrangeCols() <= LKS_BASE_COLS) return out;
        for (r = 0; r < rows.length; r++) {
            row = [];
            for (i = 0; i < lksArrangeCols(); i++) row.push(rows[r][i] && !lksArrangeIsTail(rows[r][i]) ? lksArrangeToken(rows[r][i]) : "");
            out.push(row);
        }
        return out;
    }

    function lksArrangeHeadHas(el) {
        var rows = lksArrangeHead || [];
        var r, i;
        for (r = 0; r < rows.length; r++) {
            for (i = 0; i < rows[r].length; i++) if (rows[r][i] === el) return true;
        }
        return false;
    }

    function lksArrangeRemoveHead(el) {
        var rows = lksArrangeEnsureHead();
        var r, i, k, span;
        for (r = 0; r < rows.length; r++) {
            i = rows[r].indexOf(el);
            if (i < 0) continue;
            span = lksArrangeSpan(el);
            for (k = 0; k < span && i + k < rows[r].length; k++) rows[r][i + k] = null;
            return { index: r, col: i };
        }
        return { index: -1, col: -1 };
    }

    function lksArrangeHeadFromTokens(tokenRows, items) {
        var map = {};
        var used = {};
        var rows = [];
        var r, i, token, el, slots, span;
        for (i = 0; i < (items || []).length; i++) map[lksArrangeToken(items[i])] = items[i];
        for (r = 0; r < LKS_LEAD_ROWS; r++) {
            slots = lksArrangeEmptySlots();
            for (i = LKS_BASE_COLS; i < lksArrangeCols(); i++) {
                token = String((((tokenRows || [])[r] || [])[i]) || "");
                if (!token) continue;
                el = map[token];
                if (!el || used[token]) continue;
                span = lksArrangeSpan(el);
                if (span === 3 && !lksArrangeHalfOk(i)) continue;
                if (span === LKS_BLOCK && !lksArrangeBlockOk(i)) continue;
                if (i + span > lksArrangeCols()) continue;
                used[token] = true;
                lksArrangePlaceSlot(slots, i, el);
            }
            rows.push(slots);
        }
        lksArrangeHead = rows;
        return rows;
    }

    function lksArrangeRail() {
        var block = document.getElementById("lksBlock");
        var rail = document.getElementById("lksColRail");
        if (!block) return null;
        if (!rail) {
            rail = document.createElement("div");
            rail.id = "lksColRail";
            block.appendChild(rail);
        }
        return rail;
    }

    function lksArrangeClearRailStyle(el) {
        if (!el || !el.style) return;
        el.style.position = "";
        el.style.left = "";
        el.style.top = "";
        el.style.width = "";
        el.style.height = "";
        el.style.margin = "";
    }

    function lksArrangePackLead() {
        var rail = lksArrangeRail();
        var top = document.querySelector("#lksBlock .lks-top");
        var block = document.getElementById("lksBlock");
        var rows, m, r, c, el, span, cell, mark, colEmpty;
        if (!rail || !top || !block) return;
        rows = lksArrangeEnsureHead();
        m = lksArrangeMetrics();
        while (rail.firstChild) rail.removeChild(rail.firstChild);
        if (lksArrangeCols() <= LKS_BASE_COLS) {
            rail.hidden = true;
            return;
        }
        rail.hidden = false;
        rail.style.left = (top.offsetLeft + top.offsetWidth + m.gap) + "px";
        rail.style.top = top.offsetTop + "px";
        rail.style.width = ((lksArrangeCols() - LKS_BASE_COLS) * m.six + (lksArrangeCols() - LKS_BASE_COLS - 1) * m.gap) + "px";
        rail.style.height = (LKS_LEAD_ROWS * m.six + (LKS_LEAD_ROWS - 1) * m.gap) + "px";
        colEmpty = lksArrangeColEmpty(lksArrangeCols() - 1);
        for (r = 0; r < LKS_LEAD_ROWS; r++) {
            c = LKS_BASE_COLS;
            while (c < lksArrangeCols()) {
                el = rows[r][c];
                if (el && lksArrangeIsTail(el)) { c++; continue; }
                if (el) {
                    span = lksArrangeSpan(el);
                    el.style.position = "absolute";
                    el.style.left = ((c - LKS_BASE_COLS) * m.pitch) + "px";
                    el.style.top = (r * m.pitch) + "px";
                    el.style.width = (span * m.six + (span - 1) * m.gap) + "px";
                    el.style.height = m.six + "px";
                    el.style.margin = "0";
                    rail.appendChild(el);
                    c += span;
                    continue;
                }
                if (lksEditing) {
                    cell = lksArrangeMakePad(c);
                    cell.setAttribute("data-row", String(r));
                    cell.setAttribute("data-lead", "1");
                    cell.style.position = "absolute";
                    cell.style.left = ((c - LKS_BASE_COLS) * m.pitch) + "px";
                    cell.style.top = (r * m.pitch) + "px";
                    cell.style.width = m.six + "px";
                    cell.style.height = m.six + "px";
                    if (colEmpty && r === 0 && c === lksArrangeCols() - 1) {
                        mark = document.createElement("span");
                        mark.className = "lks-slot-x";
                        mark.textContent = "×";
                        cell.appendChild(mark);
                    }
                    rail.appendChild(cell);
                }
                c++;
            }
        }
    }

    function lksArrangeColEmpty(col) {
        var rows = lksArrangeSlotRows(lksArrangeHeldRows || []);
        var head = lksArrangeEnsureHead();
        var r, cell;
        if (!rows.length) rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        for (r = 0; r < rows.length; r++) {
            cell = rows[r][col];
            if (cell) return false;
        }
        for (r = 0; r < head.length; r++) {
            cell = head[r][col];
            if (cell) return false;
        }
        return true;
    }

    function lksArrangeAddCol() {
        var rows, r;
        if (lksArrangeCols() >= LKS_MAX_COLS) return;
        rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        lksArrangeSetCols(lksArrangeCols() + 1);
        for (r = 0; r < rows.length; r++) {
            while (rows[r].length < lksArrangeCols()) rows[r].push(null);
        }
        lksArrangeEnsureHead();
        lksArrangeHeldRows = null;
        lksArrangePack(rows);
        lksArrangeSave();
    }

    function lksArrangeRemoveCol() {
        var rows, r, col;
        if (lksArrangeCols() <= LKS_BASE_COLS) return;
        col = lksArrangeCols() - 1;
        if (!lksArrangeColEmpty(col)) return;
        rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        lksArrangeSetCols(col);
        for (r = 0; r < rows.length; r++) rows[r] = rows[r].slice(0, col);
        lksArrangeEnsureHead();
        lksArrangeHeldRows = null;
        lksArrangePack(rows);
        lksArrangeSave();
    }

    function lksArrangeDropHead(x, y, dragEl) {
        var rail = document.getElementById("lksColRail");
        var rect, m, row, col, span, rows, head, beforeHead, beforeRows;
        if (!rail || rail.hidden || lksArrangeCols() <= LKS_BASE_COLS || !dragEl) return false;
        rect = rail.getBoundingClientRect();
        if (x < rect.left - 4 || x > rect.right + 4 || y < rect.top - 4 || y > rect.bottom + 4) return false;
        m = lksArrangeMetrics();
        row = Math.floor((y - rect.top) / m.pitch);
        if (row < 0) row = 0;
        if (row >= LKS_LEAD_ROWS) row = LKS_LEAD_ROWS - 1;
        span = lksArrangeSpan(dragEl);
        col = lksArrangeDropCol(x, document.getElementById("toolRow").getBoundingClientRect(), span);
        if (col < LKS_BASE_COLS) col = LKS_BASE_COLS;
        if (col < LKS_BASE_COLS || col + span > lksArrangeCols()) return false;
        rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        head = lksArrangeEnsureHead();
        beforeRows = lksArrangeRowsCopy(rows);
        beforeHead = lksArrangeRowsCopy(head);
        lksArrangeRemoveItem(rows, dragEl);
        lksArrangeRemoveHead(dragEl);
        head = lksArrangeEnsureHead();
        if (!lksArrangeSlotOpen(head[row], col, span)) {
            lksArrangeHead = beforeHead;
            lksArrangeHeldRows = beforeRows;
            return false;
        }
        lksArrangePlaceSlot(head[row], col, dragEl);
        lksArrangeHead = head;
        lksArrangePack(rows);
        lksArrangeSave();
        return true;
    }

    function lksArrangeAddRow() {
        var rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        rows.push(lksArrangeEmptySlots());
        lksArrangeHeldRows = null;
        lksArrangePack(rows);
        lksArrangeSave();
    }

    function lksArrangePadRemove(pad) {
        var rowIndex, col;
        if (!pad) return;
        rowIndex = parseInt(pad.getAttribute("data-row"), 10);
        col = parseInt(pad.getAttribute("data-col"), 10);
        if (lksArrangeRowEmpty(lksArrangeSlotRows(lksArrangeCurrentRows())[rowIndex])) {
            lksArrangeRemoveRow(rowIndex);
            return;
        }
        if (pad.getAttribute("data-lead") === "1") lksArrangeRemoveCol();
    }

    function lksArrangeRemoveRow(index) {
        var rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        if (index < 0 || index >= rows.length) return;
        if (!lksArrangeRowEmpty(rows[index])) return;
        rows.splice(index, 1);
        lksArrangeHeldRows = null;
        lksArrangePack(rows);
        lksArrangeSave();
    }

    function lksArrangeGapUsed(rows, gap) {
        var r, i;
        for (r = 0; r < rows.length; r++) {
            for (i = 0; i < rows[r].length; i++) if (rows[r][i] === gap) return true;
        }
        return false;
    }

    function lksArrangeCollapseRows(rows) {
        var out = [];
        var r, i, items;
        rows = lksArrangeSlotRows(rows);
        for (r = 0; r < rows.length; r++) {
            items = [];
            for (i = 0; i < rows[r].length; i++) {
                if (rows[r][i] && !lksArrangeIsTail(rows[r][i])) items.push(rows[r][i]);
            }
            if (items.length) out.push(rows[r].slice());
        }
        return out;
    }

    function lksArrangeRowEmpty(slots) {
        var i;
        for (i = 0; i < (slots || []).length; i++) if (slots[i] && !lksArrangeIsTail(slots[i])) return false;
        return true;
    }

    function lksArrangeDropEmptyTokenRows(rows) {
        var out = [];
        var r, i, row, empty;
        for (r = 0; r < (rows || []).length; r++) {
            row = rows[r] || [];
            empty = true;
            for (i = 0; i < row.length; i++) {
                if (String(row[i] || "")) {
                    empty = false;
                    break;
                }
            }
            if (!empty) out.push(row);
        }
        return out;
    }

    function lksArrangeTrimSlots(rows) {
        return lksArrangeCollapseRows(rows);
    }

    function lksArrangeSections(ids) {
        var block = document.getElementById("lksBlock");
        var known = { keyRow: 1, exprRow: 1, objectRow: 1 };
        var i, el;
        if (!block || !ids || !ids.length) return;
        for (i = 0; i < ids.length; i++) {
            if (!known[ids[i]]) continue;
            el = document.getElementById(ids[i]);
            if (el && el.parentNode === block) block.appendChild(el);
        }
    }

    function lksArrangeApply() {
        var saved, tools, modes, ease;
        if (!lksLayers() || lksArrangeDrag) return;
        lksFreeDup();
        (function () {
            var row = document.getElementById("toolRow");
            var pictures = document.getElementById("picturesOpen");
            if (row && pictures && pictures.parentNode !== row) row.appendChild(pictures);
        })();
        lksArrangeStamp();
        lksArrangeAdoptBlocks();
        saved = lksArrangeLoad();
        if (!saved) lksArrangeSetCols(LKS_BASE_COLS);
        else lksArrangeColsFromSaved(saved);
        if (saved) {
            tools = lksArrangeList(document.getElementById("toolRow"), true);
            modes = lksArrangeList(document.getElementById("layerModes"), false);
            ease = lksArrangeList(document.getElementById("easeGrid"), false);
            lksArrangePlace(document.getElementById("toolRow"), saved.tools || [], tools);
            lksArrangePlace(document.getElementById("layerModes"), saved.modes || [], modes);
            lksArrangePlace(document.getElementById("easeGrid"), saved.ease || [], ease);
            lksArrangeSections(saved.sections || []);
            lksArrangeApplyGroups(saved.groups || null);
        }
        if (!saved || !saved.tools || !saved.tools.length) {
            lksArrangeAdoptBlocks();
            if (document.getElementById("keyRow")) document.getElementById("toolRow").appendChild(document.getElementById("keyRow"));
            if (document.getElementById("exprRow")) document.getElementById("toolRow").appendChild(document.getElementById("exprRow"));
        }
        lksArrangePinModes();
        if (saved && saved.toolRows && saved.toolRows.length) {
            lksArrangeClearGaps();
            lksArrangeHeadFromTokens(saved.headRows || [], lksArrangeToolItems());
            lksArrangePack(lksArrangeRowsFromTokens(lksArrangeMigrateRows(saved.toolRows, lksArrangeToolItems().filter(function (el) { return !lksArrangeHeadHas(el); })), lksArrangeToolItems().filter(function (el) { return !lksArrangeHeadHas(el); })));
        } else {
            lksArrangeHeldRows = null;
            lksArrangeHeadFromTokens([], lksArrangeToolItems());
            lksArrangePack();
        }
        lksShadeApply(saved);
        lksHideApply(saved);
        lksArrangeReady = true;
        lksFitSingleIcons();
        if (saved && saved.toolRows) lksArrangeSave();
    }

    function lksArrangePinModes() {
        var modes = document.getElementById("layerModes");
        var time = null;
        var buttons = [];
        var i, el;
        if (!modes) return;
        for (i = 0; i < modes.children.length; i++) {
            el = modes.children[i];
            if (!el.getAttribute) continue;
            if (el.getAttribute("data-lks") === "time") time = el;
            else if (el.getAttribute("data-lks")) buttons.push(el);
        }
        if (time) modes.insertBefore(time, modes.firstChild);
        for (i = 0; i < buttons.length; i++) modes.appendChild(buttons[i]);
    }

    function lksArrangeModeButton(el) {
        return !!(el && el.parentNode && el.parentNode.id === "layerModes" && el.getAttribute && el.getAttribute("data-arrange") === "one");
    }

    function lksArrangeTimeGroup(el) {
        return !!(el && el.getAttribute && el.getAttribute("data-lks") === "time" && el.getAttribute("data-group"));
    }

    function lksIconStroke(svg) {
        var nodes = svg.querySelectorAll("*");
        var max = 0;
        var i, el, stroke, width;
        stroke = svg.getAttribute("stroke");
        width = parseFloat(svg.getAttribute("stroke-width") || "0");
        if (stroke && stroke !== "none" && width > max) max = width;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            stroke = el.getAttribute("stroke") || svg.getAttribute("stroke") || "";
            if (!stroke || stroke === "none") continue;
            width = parseFloat(el.getAttribute("stroke-width") || svg.getAttribute("stroke-width") || "1");
            if (width > max) max = width;
        }
        return max;
    }

    function lksIconBox(svg) {
        var box = null;
        var nodes, i, part;
        try { box = svg.getBBox(); } catch (eBox) { box = null; }
        if (box && box.width > 0 && box.height > 0) return box;
        nodes = svg.querySelectorAll("path, rect, circle, ellipse, line, polyline, polygon, text");
        box = null;
        for (i = 0; i < nodes.length; i++) {
            try { part = nodes[i].getBBox(); } catch (ePart) { part = null; }
            if (!part || !(part.width > 0 || part.height > 0)) continue;
            if (!box) box = { x: part.x, y: part.y, width: part.width, height: part.height };
            else {
                var x2 = Math.max(box.x + box.width, part.x + part.width);
                var y2 = Math.max(box.y + box.height, part.y + part.height);
                box.x = Math.min(box.x, part.x);
                box.y = Math.min(box.y, part.y);
                box.width = x2 - box.x;
                box.height = y2 - box.y;
            }
        }
        return box;
    }

    var lksFitTries = 0;

    function lksFitSingleIcons() {
        var buttons = document.querySelectorAll("#toolRow > .icon-btn, #toolRow > .tool-seg .icon-btn, #layerModes .icon-btn, #exprRow > .icon-btn");
        var i, btn, svg, box, stroke, pad, side, inner, span, viewW, viewH, grouped, standalone, refBtn, drawW, drawH, maxW;
        var waiting = false;
        if (!lksLayers()) return;
        for (i = 0; i < buttons.length; i++) {
            btn = buttons[i];
            if (btn.hidden || btn.id === "picturesOpen") continue;
            if (btn.parentNode && btn.parentNode.getAttribute && btn.parentNode.getAttribute("data-lks") === "time") continue;
            svg = btn.querySelector("svg");
            if (!svg) continue;
            if (!svg.getAttribute("data-vb")) svg.setAttribute("data-vb", svg.getAttribute("viewBox") || "0 0 24 24");
            svg.setAttribute("viewBox", svg.getAttribute("data-vb"));
            side = Math.min(btn.clientWidth, btn.clientHeight);
            grouped = !!(btn.parentNode && btn.parentNode.classList && btn.parentNode.classList.contains("tool-seg") && btn.parentNode.parentNode && (btn.parentNode.parentNode.id === "toolRow" || btn.parentNode.parentNode.id === "layerModes"));
            standalone = !!(btn.parentNode && (btn.parentNode.id === "toolRow" || btn.parentNode.id === "layerModes"));
            if (grouped) {
                refBtn = document.querySelector("#toolRow > .icon-btn");
                if (refBtn) side = Math.min(refBtn.clientWidth, refBtn.clientHeight);
            }
            if (side < 8) { waiting = true; continue; }
            if (svg.getAttribute("data-lks-vb") === "keep") {
                var vbKeep = (svg.getAttribute("data-vb") || "0 0 18 18").split(/[\s,]+/);
                box = {
                    x: parseFloat(vbKeep[0]) || 0,
                    y: parseFloat(vbKeep[1]) || 0,
                    width: parseFloat(vbKeep[2]) || 18,
                    height: parseFloat(vbKeep[3]) || 18
                };
                stroke = 0;
                pad = 0;
            } else {
                box = lksIconBox(svg);
                stroke = lksIconStroke(svg);
                pad = stroke > 0 ? stroke / 2 + 0.35 : 0.2;
            }
            if (!box || !(box.width > 0) || !(box.height > 0)) continue;
            viewW = box.width + pad * 2;
            viewH = box.height + pad * 2;
            svg.setAttribute("viewBox", (box.x - pad) + " " + (box.y - pad) + " " + viewW + " " + viewH);
            svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
            inner = Math.max(8, side - 14);
            span = Math.max(viewW, viewH);
            if (btn.id === "exprRemove" || btn.id === "exprFindReplace") span = viewH;
            if ((grouped || standalone) && viewW > viewH) span = viewH;
            if (btn.getAttribute("data-tool") === "selectPath") span = viewW;
            drawW = inner * viewW / span;
            drawH = inner * viewH / span;
            if (grouped || standalone) {
                maxW = Math.max(8, btn.clientWidth - 4);
                if (drawW > maxW) {
                    drawH = drawH * maxW / drawW;
                    drawW = maxW;
                }
            }
            svg.style.width = drawW + "px";
            svg.style.height = drawH + "px";
        }
        if (waiting && lksFitTries < 8) {
            lksFitTries++;
            window.requestAnimationFrame(lksFitSingleIcons);
        } else {
            lksFitTries = 0;
        }
    }

    function lksArrangeClearMarks() {
        var nodes = document.querySelectorAll("#lksBlock .is-drop-before, #lksBlock .is-drop-after");
        var i;
        for (i = 0; i < nodes.length; i++) {
            nodes[i].classList.remove("is-drop-before");
            nodes[i].classList.remove("is-drop-after");
        }
    }

    function lksArrangeUnit(node) {
        var block = document.getElementById("lksBlock");
        while (node && node !== block) {
            if (node.getAttribute && node.getAttribute("data-arrange")) return node;
            node = node.parentNode;
        }
        return null;
    }

    function lksArrangeTop(node) {
        var block = document.getElementById("lksBlock");
        var found = null;
        while (node && node !== block) {
            if (node.getAttribute && node.getAttribute("data-arrange") && node.getAttribute("data-arrange") !== "in") found = node;
            node = node.parentNode;
        }
        return found;
    }

    function lksArrangeInner(el) {
        return !!(el && el.getAttribute && el.getAttribute("data-arrange") === "in");
    }

    function lksArrangeSection(el) {
        return !!(el && el.id === "objectRow");
    }

    function lksArrangeProbe(x, y, dragEl) {
        var block = document.getElementById("lksBlock");
        var stack = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
        var i, node, unit;
        for (i = 0; i < stack.length; i++) {
            node = stack[i];
            if (!node || !block || !block.contains(node)) continue;
            unit = lksArrangeInner(dragEl) ? lksArrangeUnit(node) : lksArrangeTop(node);
            if (unit && unit !== dragEl) return unit;
        }
        return null;
    }

    function lksArrangeNear(x, y, dragEl) {
        var parent, nodes, i, el, rect, dx, dy, dist, best, bestDist;
        if (!dragEl) return null;
        parent = lksArrangeSection(dragEl) ? document.getElementById("lksBlock") : dragEl.parentNode;
        if (!parent) return null;
        nodes = lksArrangeSection(dragEl)
            ? [document.getElementById("keyRow"), document.getElementById("exprRow"), document.getElementById("objectRow")]
            : lksArrangeInner(dragEl) ? lksArrangeInnerList(parent) : lksArrangeList(parent, parent.id === "toolRow");
        best = null;
        bestDist = 1e9;
        for (i = 0; i < nodes.length; i++) {
            el = nodes[i];
            if (!el || el === dragEl || !el.getAttribute || !el.getAttribute("data-arrange")) continue;
            rect = el.getBoundingClientRect();
            if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return el;
            dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
            dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
            dist = dx * dx + dy * dy;
            if (dist < bestDist) {
                bestDist = dist;
                best = el;
            }
        }
        return bestDist <= 28 * 28 ? best : null;
    }

    function lksArrangeHit(x, y, dragEl) {
        var item, rect, after;
        if (!dragEl) return null;
        item = lksArrangeProbe(x, y, dragEl) || lksArrangeNear(x, y, dragEl);
        if (!item || item === dragEl) return null;
        if (lksArrangeSection(dragEl)) {
            if (!lksArrangeSection(item)) return null;
            rect = item.getBoundingClientRect();
            after = y > rect.top + rect.height / 2;
            return { parent: item.parentNode, before: after ? item.nextSibling : item, mark: item, after: after };
        }
        if (item.parentNode !== dragEl.parentNode) return null;
        if (lksArrangeInner(dragEl) && !lksArrangeInner(item)) return null;
        if (lksArrangeTimeGroup(dragEl)) return null;
        if (lksArrangeModeButton(dragEl) && !lksArrangeModeButton(item)) return null;
        rect = item.getBoundingClientRect();
        after = item.getAttribute("data-arrange") === "block" ? y > rect.top + rect.height / 2 : x > rect.left + rect.width / 2;
        return { parent: item.parentNode, before: after ? item.nextSibling : item, mark: item, after: after };
    }

    function lksArrangeSlotIndex(x, y, box, count) {
        var col, row, cols;
        if (!box || count < 1) return 0;
        cols = count;
        col = Math.floor((x - box.left) / Math.max(1, box.width / cols));
        if (col < 0) col = 0;
        if (col > cols - 1) col = cols - 1;
        row = y < box.top ? 0 : 0;
        return col + row;
    }

    function lksArrangeMoveToIndex(el, nodes, index) {
        var rest = [];
        var i, ref;
        if (!el || !el.parentNode) return false;
        for (i = 0; i < nodes.length; i++) if (nodes[i] !== el) rest.push(nodes[i]);
        if (index < 0) index = 0;
        if (index > rest.length) index = rest.length;
        ref = index < rest.length ? rest[index] : null;
        if (ref === el.nextSibling || (!ref && !el.nextSibling)) return false;
        el.parentNode.insertBefore(el, ref);
        return true;
    }

    function lksArrangeBands(dragEl) {
        var row = document.getElementById("toolRow");
        var bands = [];
        var band = null;
        var rowIndex = 0;
        var i, el, box, usable;
        if (!row) return bands;
        function closeBand() {
            if (band) {
                band.mid = (band.top + band.bottom) / 2;
                bands.push(band);
            }
            band = null;
            rowIndex++;
        }
        for (i = 0; i < row.children.length; i++) {
            el = row.children[i];
            if (el.classList && el.classList.contains("lks-six-break")) {
                closeBand();
                continue;
            }
            usable = el === dragEl || (el.getAttribute && el.getAttribute("data-arrange")) || (el.classList && (el.classList.contains("lks-slot") || el.classList.contains("lks-col-pad")));
            if (!usable) continue;
            box = el.getBoundingClientRect();
            if (!band) band = { top: box.top, bottom: box.bottom, left: box.left, right: box.right, items: [], rowIndex: rowIndex };
            if (box.top < band.top) band.top = box.top;
            if (box.bottom > band.bottom) band.bottom = box.bottom;
            if (box.left < band.left) band.left = box.left;
            if (box.right > band.right) band.right = box.right;
            if (el !== dragEl && el.getAttribute && el.getAttribute("data-arrange")) band.items.push(el);
        }
        if (band) {
            band.mid = (band.top + band.bottom) / 2;
            bands.push(band);
        }
        return bands;
    }

    function lksArrangePickBand(bands, y) {
        var r, target = null;
        for (r = 0; r < bands.length; r++) {
            if (y >= bands[r].top - 3 && y <= bands[r].bottom + 3) target = bands[r];
        }
        if (!target && bands.length) {
            target = bands[0];
            for (r = 1; r < bands.length; r++) {
                if (Math.abs(y - bands[r].mid) < Math.abs(y - target.mid)) target = bands[r];
            }
        }
        return target;
    }

    function lksArrangeRowsSame(a, b) {
        var r, i;
        if (!a || !b || a.length !== b.length) return false;
        for (r = 0; r < a.length; r++) {
            if (a[r].length !== b[r].length) return false;
            for (i = 0; i < a[r].length; i++) if (a[r][i] !== b[r][i]) return false;
        }
        return true;
    }

    function lksArrangeInsertHalf(rows, index, side, block, fullBlock) {
        var row = index >= 0 && index < rows.length ? rows[index].slice() : [];
        var left = [];
        var overflow = [];
        var used = 0;
        var i;
        if (fullBlock || (row.length === 1 && lksArrangeSpan(row[0]) === LKS_BLOCK)) {
            rows.splice(side === "after" ? index + 1 : index, 0, [block]);
            return index;
        }
        if (!row.length) {
            rows.splice(Math.max(0, index), 0, [block]);
            return Math.max(0, index);
        }
        if (side === "left") {
            left.push(block);
            used = 3;
            for (i = 0; i < row.length; i++) {
                if (used + lksArrangeSpan(row[i]) <= lksArrangeCols()) {
                    left.push(row[i]);
                    used += lksArrangeSpan(row[i]);
                } else overflow.push(row[i]);
            }
            rows[index] = left;
        } else {
            i = 0;
            while (i < row.length && used < 3) {
                if (used + lksArrangeSpan(row[i]) > 3) break;
                left.push(row[i]);
                used += lksArrangeSpan(row[i]);
                i++;
            }
            overflow = row.slice(i);
            rows[index] = left.concat([block]);
        }
        if (overflow.length) {
            if (index + 1 < rows.length) rows[index + 1] = overflow.concat(rows[index + 1]);
            else rows.push(overflow);
        }
        return index;
    }

    function lksArrangeInsertOne(rows, index, slot, block, afterBlock) {
        var row = index >= 0 && index < rows.length ? rows[index].slice() : [];
        var at = 0;
        var used = 0;
        var i;
        var overflow = [];
        if (row.length === 1 && lksArrangeSpan(row[0]) === LKS_BLOCK) {
            rows.splice(afterBlock ? index + 1 : index, 0, [block]);
            return;
        }
        if (!row.length) {
            rows.splice(Math.max(0, index), 0, [block]);
            return;
        }
        for (i = 0; i < row.length; i++) {
            if (used >= slot) break;
            used += lksArrangeSpan(row[i]);
            at = i + 1;
        }
        row.splice(at, 0, block);
        while (lksArrangeRowSpan(row) > lksArrangeCols() && row.length) overflow.unshift(row.pop());
        rows[index] = row;
        if (overflow.length) {
            if (index + 1 < rows.length) rows[index + 1] = overflow.concat(rows[index + 1]);
            else rows.push(overflow);
        }
    }

    function lksArrangeDropTool(x, y, dragEl) {
        var row = document.getElementById("toolRow");
        var rect, bands, target, rows, before, span, col, gone, index, slots, hit, i, moved, sourceCol, sourceRow, placed;
        if (!row || !dragEl) return false;
        if (lksArrangeDropHead(x, y, dragEl)) return true;
        lksArrangeRemoveHead(dragEl);
        rect = row.getBoundingClientRect();
        if (x < rect.left - 8 || x > rect.right + 8 || y < rect.top - 8 || y > rect.bottom + 8) return false;
        bands = lksArrangeBands(dragEl);
        target = lksArrangePickBand(bands, y);
        if (!target) return false;
        rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        before = lksArrangeRowsCopy(rows);
        span = lksArrangeSpan(dragEl);
        gone = lksArrangeRemoveItem(rows, dragEl);
        index = target.rowIndex;
        if (index < 0) index = 0;
        if (index >= rows.length) index = rows.length - 1;
        col = lksArrangeDropCol(x, rect, span);
        if (span === LKS_BLOCK) {
            if (lksArrangeRowEmpty(rows[index]) || lksArrangeSlotOpen(rows[index], col, LKS_BLOCK)) {
                lksArrangePlaceSlot(rows[index], col, dragEl);
            } else {
                slots = lksArrangeEmptySlots();
                lksArrangePlaceSlot(slots, col, dragEl);
                rows.splice(y < target.mid ? index : index + 1, 0, slots);
            }
        } else {
            slots = rows[index];
            if (lksArrangeSlotOpen(slots, col, span)) {
                lksArrangePlaceSlot(slots, col, dragEl);
            } else {
                hit = lksArrangeSlotItems(slots, col, span);
                sourceRow = gone.index;
                sourceCol = gone.col;
                moved = [];
                for (i = 0; i < hit.length; i++) {
                    moved.push({ el: hit[i], span: lksArrangeSpan(hit[i]), col: slots.indexOf(hit[i]) });
                    lksArrangeClearSlots(slots, slots.indexOf(hit[i]), lksArrangeSpan(hit[i]));
                }
                lksArrangePlaceSlot(slots, col, dragEl);
                placed = sourceRow >= 0 && sourceCol >= 0;
                for (i = 0; i < moved.length && placed; i++) {
                    if (sourceRow === index) {
                        if (!lksArrangeSlotOpen(rows[sourceRow], sourceCol, moved[i].span)) placed = false;
                        else {
                            lksArrangePlaceSlot(rows[sourceRow], sourceCol, moved[i].el);
                            sourceCol += moved[i].span;
                        }
                    } else if (!lksArrangeSlotOpen(rows[sourceRow], moved[i].col >= 0 ? moved[i].col : sourceCol, moved[i].span) && moved[i].span !== 1) {
                        placed = false;
                    } else {
                        lksArrangePlaceSlot(rows[sourceRow], sourceCol, moved[i].el);
                        sourceCol += moved[i].span;
                    }
                }
                if (!placed) rows = before;
            }
        }
        rows = lksArrangeCollapseRows(rows);
        if (lksArrangeRowsSame(lksArrangeCollapseRows(before), rows)) return false;
        lksArrangePack(rows);
        return true;
    }

    function lksArrangeAddGap() {
        var rows = lksArrangeCollapseRows(lksArrangeCurrentRows());
        var gap = lksArrangeMakeGap(lksArrangeGapId());
        var r, col, placed = false;
        r = rows.length - 1;
        if (r >= 0) {
            for (col = 0; col < lksArrangeCols(); col++) {
                if (!lksArrangeSlotOpen(rows[r], col, 1)) continue;
                lksArrangePlaceSlot(rows[r], col, gap);
                placed = true;
                break;
            }
        }
        if (!placed) {
            rows.push(lksArrangeEmptySlots());
            lksArrangePlaceSlot(rows[rows.length - 1], 0, gap);
        }
        lksArrangePack(rows);
        lksArrangeSave();
    }

    function lksArrangeRemoveGap(gap) {
        var rows, gone;
        if (!lksArrangeIsGap(gap)) return;
        rows = lksArrangeSlotRows(lksArrangeCurrentRows());
        gone = lksArrangeRemoveItem(rows, gap);
        if (gone.index < 0) return;
        if (gap.parentNode) gap.parentNode.removeChild(gap);
        lksArrangePack(lksArrangeCollapseRows(rows));
        lksArrangeSave();
    }

    function lksArrangeLive(x, y) {
        var el, parent, nodes, box, index, before, i, rect;
        if (!lksArrangeDrag || !lksArrangeDrag.on) return;
        el = lksArrangeDrag.el;
        if (!el) return;
        if (lksArrangeTimeGroup(el)) return;
        if (lksArrangeInner(el) || lksArrangeModeButton(el)) {
            parent = el.parentNode;
            nodes = lksArrangeInner(el) ? lksArrangeInnerList(parent) : lksArrangeList(parent, false).filter(lksArrangeModeButton);
            box = parent.getBoundingClientRect();
            if (lksArrangeModeButton(el) && nodes.length) {
                box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
                for (i = 0; i < nodes.length; i++) {
                    rect = nodes[i].getBoundingClientRect();
                    if (rect.left < box.left) box.left = rect.left;
                    if (rect.right > box.right) box.right = rect.right;
                    if (rect.top < box.top) box.top = rect.top;
                    if (rect.bottom > box.bottom) box.bottom = rect.bottom;
                }
                box.width = box.right - box.left;
            }
            if (y < box.top - 8 || y > box.bottom + 8 || x < box.left - 8 || x > box.right + 8) return;
            index = lksArrangeSlotIndex(x, y, box, nodes.length);
            if (lksArrangeMoveToIndex(el, nodes, index)) {
                lksArrangeDrag.moved = true;
                if (lksArrangeModeButton(el)) lksArrangePinModes();
            }
            return;
        }
        if (el.parentNode && el.parentNode.id === "toolRow") {
            if (lksArrangeDropTool(x, y, el)) lksArrangeDrag.moved = true;
        }
    }

    function lksArrangeOutside(group, x, y) {
        var rect;
        if (!group) return false;
        rect = group.getBoundingClientRect();
        return x < rect.left - 8 || x > rect.right + 8 || y < rect.top - 8 || y > rect.bottom + 8;
    }

    function lksArrangePromote(drag) {
        var group;
        if (!drag || !lksArrangeInner(drag.el)) return;
        group = drag.el.parentNode;
        if (lksArrangeTimeGroup(group)) return;
        if (!group || !group.getAttribute || !group.getAttribute("data-arrange") || group.getAttribute("data-arrange") === "in") return;
        drag.el.classList.remove("is-dragging");
        drag.el.style.pointerEvents = "";
        drag.el = group;
        drag.promoted = true;
        drag.grabDX = drag.x - group.getBoundingClientRect().left;
        drag.shade = null;
        group.classList.add("is-dragging");
        group.style.pointerEvents = "none";
    }

    function lksArrangeCommit(el, hit) {
        if (!el || !hit || !hit.parent) return false;
        if (hit.parent === el || el.contains(hit.parent)) return false;
        if (hit.before === el) return false;
        if (el.parentNode === hit.parent && (hit.before || null) === el.nextSibling) return false;
        hit.parent.insertBefore(el, hit.before || null);
        return true;
    }

    function lksArrangeEnd(commit) {
        var el, moved, shade, hideRestore;
        if (!lksArrangeDrag) return;
        el = lksArrangeDrag.el;
        shade = lksArrangeDrag.shade;
        hideRestore = lksArrangeDrag.hideRestore;
        moved = !!(commit && lksArrangeDrag.on && lksArrangeDrag.moved);
        if (commit && lksArrangeDrag.on && el && el.parentNode && el.parentNode.id === "toolRow") {
            if (lksArrangeDropTool(lksArrangeDrag.lastX, lksArrangeDrag.lastY, el)) moved = true;
        } else if (commit && lksArrangeDrag.on && !moved) moved = lksArrangeCommit(el, lksArrangeDrag.hit);
        document.removeEventListener("mousemove", onLksArrangeMove);
        document.removeEventListener("mouseup", onLksArrangeUp);
        document.removeEventListener("pointermove", onLksArrangeMove);
        document.removeEventListener("pointerup", onLksArrangeUp);
        window.removeEventListener("blur", onLksArrangeBlur);
        if (el) {
            el.style.pointerEvents = "";
            el.classList.remove("is-dragging");
        }
        lksArrangeClearMarks();
        lksArrangeDrag = null;
        if (moved) {
            if (!lksArrangeInner(el)) lksArrangePack();
            lksArrangePinModes();
            lksArrangeSave();
            lksSyncAnchor();
        } else if (commit && el && lksArrangeIsGap(el)) {
            lksArrangeRemoveGap(el);
        } else if (commit && hideRestore) {
            lksHideToggle(hideRestore);
        } else if (commit && shade) {
            lksShadeToggle(shade);
        }
    }

    function onLksArrangeMove(e) {
        var dx, dy, hit;
        if (!lksArrangeDrag) return;
        dx = e.clientX - lksArrangeDrag.x;
        dy = e.clientY - lksArrangeDrag.y;
        if (!lksArrangeDrag.on) {
            if (dx * dx + dy * dy < 16) return;
            lksArrangeDrag.on = true;
            lksArrangeDrag.el.classList.add("is-dragging");
            lksArrangeDrag.el.style.pointerEvents = "none";
        }
        e.preventDefault();
        lksArrangeDrag.lastX = e.clientX;
        lksArrangeDrag.lastY = e.clientY;
        if (lksArrangeInner(lksArrangeDrag.el) && lksArrangeOutside(lksArrangeDrag.el.parentNode, e.clientX, e.clientY)) {
            lksArrangePromote(lksArrangeDrag);
        }
        lksArrangeClearMarks();
        lksArrangeLive(e.clientX, e.clientY);
        hit = lksArrangeHit(e.clientX, e.clientY, lksArrangeDrag.el);
        lksArrangeDrag.hit = hit;
    }

    function onLksArrangeUp(e) {
        var dx, dy;
        if (lksArrangeDrag && e && !lksArrangeDrag.on) {
            dx = e.clientX - lksArrangeDrag.x;
            dy = e.clientY - lksArrangeDrag.y;
            if (dx * dx + dy * dy >= 16) {
                lksArrangeDrag.on = true;
                lksArrangeDrag.el.classList.add("is-dragging");
                lksArrangeDrag.el.style.pointerEvents = "none";
                if (lksArrangeInner(lksArrangeDrag.el) && lksArrangeOutside(lksArrangeDrag.el.parentNode, e.clientX, e.clientY)) {
                    lksArrangePromote(lksArrangeDrag);
                }
                lksArrangeDrag.hit = lksArrangeHit(e.clientX, e.clientY, lksArrangeDrag.el);
            }
        } else if (lksArrangeDrag && e && lksArrangeDrag.on && !lksArrangeDrag.hit) {
            lksArrangeDrag.hit = lksArrangeHit(e.clientX, e.clientY, lksArrangeDrag.el);
        }
        if (lksArrangeDrag && e) {
            lksArrangeDrag.lastX = e.clientX;
            lksArrangeDrag.lastY = e.clientY;
        }
        lksArrangeEnd(true);
    }
    function onLksArrangeBlur() { lksArrangeEnd(!!(lksArrangeDrag && lksArrangeDrag.on)); }

    function onLksArrangeDown(e) {
        var el, hideEl;
        if (!lksLayers() || !lksEditing || e.button !== 0 || lksArrangeDrag) return;
        if (!e.target || !e.target.closest) return;
        if (e.target.closest("#lksEdit, #lksArrangeReset, #lksArrangeGap, #lksArrangeWide, #lksArrangeDown, #lksArrangeWideOff, input, textarea")) return;
        if (e.target.closest(".lks-col-pad .lks-slot-x")) {
            e.preventDefault();
            lksArrangePadRemove(e.target.closest(".lks-col-pad"));
            return;
        }
        if (e.target.closest(".lks-slot-x")) {
            e.preventDefault();
            lksArrangeRemoveGap(e.target.closest(".lks-slot"));
            return;
        }
        if (e.target.closest(".lks-hide-x")) {
            e.preventDefault();
            e.stopPropagation();
            hideEl = lksHideHost(e.target.closest(".lks-hide-x").parentNode);
            if (hideEl) lksHideToggle(hideEl);
            return;
        }
        el = lksArrangeUnit(e.target);
        if (!el || !document.getElementById("lksBlock").contains(el)) return;
        e.preventDefault();
        if (lksArrangeTimeGroup(el)) return;
        hideEl = lksHideRestoreTarget(e.target);
        lksArrangeDrag = { el: el, shade: lksShadeButton(e.target), hideRestore: hideEl, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, grabDX: e.clientX - el.getBoundingClientRect().left, on: false, hit: null, moved: false };
        document.addEventListener("mousemove", onLksArrangeMove);
        document.addEventListener("mouseup", onLksArrangeUp);
        document.addEventListener("pointermove", onLksArrangeMove);
        document.addEventListener("pointerup", onLksArrangeUp);
        window.addEventListener("blur", onLksArrangeBlur);
    }

    function onLksArrangeClick(e) {
        var t;
        if (!lksLayers() || !lksEditing) return;
        t = e.target;
        if (!t || !t.closest || !t.closest("#lksBlock")) return;
        if (t.closest("#lksEdit, #lksArrangeReset, #lksArrangeGap, #lksArrangeWide, #lksArrangeDown, #lksArrangeWideOff, input, textarea")) return;
        e.preventDefault();
        e.stopPropagation();
    }

    function lksArrangeReset() {
        if (!window.confirm("Are you sure?")) return;
        try { localStorage.removeItem(LKS_ARRANGE_KEY); } catch (eReset) {}
        try { localStorage.removeItem(LKS_KEY); } catch (eLks) {}
        lksArrangeHeldRows = null;
        lksArrangeHead = null;
        lksArrangeSetCols(LKS_BASE_COLS);
        lksApply(lksCopyFactory());
        lksHideApply(lksArrangeFactory());
    }

    function setupLks() {
        var block = document.getElementById("lksBlock");
        var grip = document.getElementById("lksGrip");
        var edit = document.getElementById("lksEdit");
        var reset = document.getElementById("lksArrangeReset");
        var gapAdd = document.getElementById("lksArrangeGap");
        if (!block) return;
        if (forcedTool()) {
            if (grip) grip.removeAttribute("data-tip");
        } else if (grip) {
            grip.addEventListener("mousedown", onLksGripDown);
        }
        lksApply(lksLoad());
        if (lksLayers()) {
            window.addEventListener("resize", function () {
                lksSyncAnchor();
                lksFitSingleIcons();
            });
            lksSyncAnchor();
            lksFitSingleIcons();
            if (edit) edit.addEventListener("click", function () { lksSetEditing(!lksEditing); });
            if (reset) reset.addEventListener("click", lksArrangeReset);
            if (gapAdd) gapAdd.addEventListener("click", function () {
                if (!lksEditing) return;
                lksArrangeAddGap();
            });
            if (document.getElementById("lksArrangeWide")) document.getElementById("lksArrangeWide").addEventListener("click", function () {
                if (!lksEditing) return;
                lksArrangeAddCol();
            });
            if (document.getElementById("lksArrangeWideOff")) document.getElementById("lksArrangeWideOff").addEventListener("click", function () {
                if (!lksEditing) return;
                lksArrangeRemoveCol();
            });
            if (document.getElementById("lksArrangeDown")) document.getElementById("lksArrangeDown").addEventListener("click", function () {
                if (!lksEditing) return;
                lksArrangeAddRow();
            });
            block.addEventListener("mousedown", onLksArrangeDown);
            block.addEventListener("dragstart", function (e) {
                if (!lksEditing) return;
                e.preventDefault();
            });
            document.addEventListener("click", onLksArrangeClick, true);
        }
    }

    lksIndexButtons();

    var TAB_KEY = "zwissKnife.tab";
    var TAB_ORDER_KEY = "zwissKnife.tabOrder";
    var DETACHED_KEY = "zwissKnife.detached";
    var TAB_EVT = "com.zwissknife.tabs";
    var DETACH_GEN = String(Date.now()) + "-" + Math.random().toString(36).slice(2);
    var liveDetached = {};
    var leaving = false;
    var TOOL_IDS = ["main", "layers", "markers", "grid", "zones", "loop", "wiggle", "spring", "rail", "tween", "fly", "align", "slider", "carousel", "hevc", "cards", "filter", "emoji", "captions", "dup", "sound"];
    var tabDrag = null;
    var tabClickSuppress = false;

    function aliasTool(id) {
        if (id === "noodle") return "spring";
        if (id === "kangaroo") return "tween";
        if (id === "taxon") return "filter";
        return id;
    }

    function knownTool(id) {
        var i;
        id = aliasTool(id);
        for (i = 0; i < TOOL_IDS.length; i++) if (TOOL_IDS[i] === id) return true;
        return false;
    }

    function toolExtensionId(id) {
        return "com.zwissknife." + id;
    }

    function forcedTool() {
        return document.documentElement.getAttribute("data-tool") || "";
    }

    function parseDetached(raw) {
        var data, out, i, key;
        out = {};
        if (!raw) return out;
        try { data = JSON.parse(raw); } catch (eParse) { return out; }
        if (data && typeof data.length === "number") {
            for (i = 0; i < data.length; i++) if (knownTool(data[i])) out[aliasTool(data[i])] = "legacy";
            return out;
        }
        if (data && typeof data === "object") {
            for (key in data) {
                if (Object.prototype.hasOwnProperty.call(data, key) && knownTool(key) && data[key]) out[aliasTool(key)] = String(data[key]);
            }
        }
        return out;
    }

    function detachedSet() {
        var raw = "";
        try { raw = localStorage.getItem(DETACHED_KEY) || ""; } catch (eRead) { raw = ""; }
        return parseDetached(raw);
    }

    function updateStored(key, mutator) {
        var cur, next;
        if (typeof window.zkStoreUpdate === "function") {
            window.zkStoreUpdate(key, mutator);
            return;
        }
        try { cur = localStorage.getItem(key); } catch (eRead) { cur = null; }
        next = mutator(cur);
        if (typeof next === "undefined") return;
        try {
            if (next == null) localStorage.removeItem(key);
            else localStorage.setItem(key, String(next));
        } catch (eWrite) {}
    }

    // fn(state) returns false when the file should stay as it is.
    function mutateDetached(fn) {
        updateStored(DETACHED_KEY, function (raw) {
            var state = parseDetached(raw);
            if (fn(state) === false) return;
            return JSON.stringify(state);
        });
    }

    function parseTabEvt(evt) {
        var data = evt;
        if (evt && typeof evt === "object" && "data" in evt) data = evt.data;
        if (typeof data === "string") {
            try { data = JSON.parse(data); } catch (e) { return null; }
        }
        if (!data || !data.op || !knownTool(data.tool)) return null;
        return data;
    }

    function dispatchTab(msg) {
        var event;
        if (!window.__adobe_cep__ || typeof CSEvent !== "function" || !cs.dispatchEvent) return;
        event = new CSEvent(TAB_EVT, "APPLICATION");
        event.extensionId = cs.getExtensionID ? cs.getExtensionID() : "";
        event.data = JSON.stringify(msg);
        try { cs.dispatchEvent(event); } catch (eSend) {}
    }

    function applyDetachedTabs(bar) {
        var set, buttons, i, id, shown, activeHidden;
        applyDetachedBlock();
        if (!bar || forcedTool()) return;
        set = detachedSet();
        buttons = bar.querySelectorAll(".tab");
        shown = 0;
        for (i = 0; i < buttons.length; i++) {
            if (!set[buttons[i].getAttribute("data-tab")]) shown++;
        }
        if (shown < 1) return;
        activeHidden = false;
        for (i = 0; i < buttons.length; i++) {
            id = buttons[i].getAttribute("data-tab");
            buttons[i].hidden = !!set[id];
            if (set[id] && buttons[i].classList.contains("is-on")) activeHidden = true;
        }
        if (!activeHidden) return;
        for (i = 0; i < buttons.length; i++) {
            if (!buttons[i].hidden) {
                showTab(buttons[i].getAttribute("data-tab"));
                return;
            }
        }
    }

    function runningDetachedTools() {
        var raw, list, i, id, out, prefix, ext;
        out = {};
        prefix = "com.zwissknife.";
        try {
            if (window.__adobe_cep__ && typeof window.__adobe_cep__.getExtensions === "function") {
                raw = window.__adobe_cep__.getExtensions("[]");
            } else if (cs && typeof cs.getExtensions === "function") {
                raw = cs.getExtensions([]);
            }
        } catch (eList) {
            return out;
        }
        if (typeof raw === "string") {
            try { list = JSON.parse(raw); } catch (eParse) { return out; }
        } else list = raw;
        if (!list || typeof list.length !== "number") return out;
        for (i = 0; i < list.length; i++) {
            ext = list[i];
            id = String((ext && (ext.id || ext.Id)) || "");
            if (id.indexOf(prefix) !== 0) continue;
            id = id.slice(prefix.length);
            if (knownTool(id)) out[id] = true;
        }
        return out;
    }

    function reclaimStaleDetached() {
        var bar = document.getElementById("tabs");
        var running;
        if (forcedTool() || !bar) return;
        running = runningDetachedTools();
        mutateDetached(function (state) {
            var key, changed;
            changed = false;
            for (key in state) {
                if (!Object.prototype.hasOwnProperty.call(state, key)) continue;
                if (liveDetached[key] || running[key]) continue;
                delete state[key];
                changed = true;
            }
            if (!changed) return false;
        });
        applyDetachedTabs(bar);
    }

    function visibleTabCount(bar) {
        var buttons = bar.querySelectorAll(".tab");
        var n = 0;
        var i;
        for (i = 0; i < buttons.length; i++) if (!buttons[i].hidden) n++;
        return n;
    }

    function detachTab(id) {
        var bar = document.getElementById("tabs");
        if (!knownTool(id) || !bar) return;
        if (id !== "layers" && visibleTabCount(bar) < 2) {
            if (els.status) setStatus(els.status, "Keep one tab in the panel", "err");
            return;
        }
        if (!window.__adobe_cep__ || !window.__adobe_cep__.requestOpenExtension) {
            if (els.status) setStatus(els.status, "Restart After Effects once, then drag the tab out again", "err");
            return;
        }
        dispatchTab({ op: "want", tool: id });
        try { cs.requestOpenExtension(toolExtensionId(id), ""); } catch (eOpen) {}
        setTimeout(function () {
            if (detachedSet()[id]) {
                applyDetachedTabs(document.getElementById("tabs"));
                if (els.status) setStatus(els.status, "Opened. Drag its title to dock it", "ok");
                return;
            }
            if (els.status) setStatus(els.status, "Restart After Effects once, then drag the tab out again", "err");
        }, 4000);
    }

    function giveBack() {
        var tool;
        if (giveBack.done) return;
        giveBack.done = true;
        leaving = true;
        if (unloadQuiet) return;
        tool = forcedTool();
        if (!tool) return;
        mutateDetached(function (state) {
            if (!state[tool]) return false;
            if (state[tool] !== DETACH_GEN && state[tool] !== "legacy") return false;
            delete state[tool];
        });
        dispatchTab({ op: "closed", tool: tool });
    }

    function claimTool(id, quiet) {
        if (leaving || !knownTool(id)) return;
        mutateDetached(function (state) {
            if (leaving || state[id] === DETACH_GEN) return false;
            state[id] = DETACH_GEN;
        });
        if (!quiet) dispatchTab({ op: "opened", tool: id });
    }

    function setupDetached(tool) {
        document.body.classList.add("is-detached");
        showTab(tool);
        claimTool(tool);
        setInterval(function () { claimTool(tool, true); }, 4000);
        window.addEventListener("beforeunload", giveBack);
        if (!window.__adobe_cep__ || !cs.addEventListener) return;
        cs.addEventListener("com.adobe.csxs.events.ApplicationBeforeQuit", function () { unloadQuiet = true; });
        cs.addEventListener("applicationBeforeQuit", function () { unloadQuiet = true; });
        cs.addEventListener(TAB_EVT, function (evt) {
            var msg = parseTabEvt(evt);
            if (msg && msg.op === "want" && msg.tool === tool) claimTool(tool);
        });
    }

    function showTab(id) {
        var panes = document.querySelectorAll(".tab-pane");
        var tabs = document.querySelectorAll("#tabs .tab");
        var i;
        id = aliasTool(id);
        if (!knownTool(id)) id = "main";
        for (i = 0; i < panes.length; i++) {
            panes[i].classList.toggle("is-on", panes[i].getAttribute("data-tab") === id);
        }
        for (i = 0; i < tabs.length; i++) {
            tabs[i].classList.toggle("is-on", tabs[i].getAttribute("data-tab") === id);
        }
        syncLayersUi(id);
        if (!document.documentElement.getAttribute("data-tool")) {
            try { localStorage.setItem(TAB_KEY, id); } catch (eStore) {}
        }
        if (id === "grid" && window.gridOnShow) window.gridOnShow();
        else if (window.gridOnHide) window.gridOnHide();
        if (id === "wiggle" && window.wiggleOnShow) window.wiggleOnShow();
        else if (window.wiggleOnHide) window.wiggleOnHide();
        if (id === "spring" && window.springOnShow) window.springOnShow();
        else if (window.springOnHide) window.springOnHide();
        if (id === "markers" && window.markerOnShow) window.markerOnShow();
        else if (window.markerOnHide) window.markerOnHide();
        if (id === "rail" && window.railOnShow) window.railOnShow();
        else if (window.railOnHide) window.railOnHide();
        if (id === "tween" && window.tweenOnShow) window.tweenOnShow();
        else if (window.tweenOnHide) window.tweenOnHide();
        if (id === "fly" && window.flyOnShow) window.flyOnShow();
        else if (window.flyOnHide) window.flyOnHide();
        if (id === "zones" && window.zonesOnShow) window.zonesOnShow();
        else if (window.zonesOnHide) window.zonesOnHide();
        if (window.mountGuestPane) window.mountGuestPane(id);
        if (window.pingGuestPane) window.pingGuestPane(id);
    }

    function tabButtons(bar) {
        return bar.querySelectorAll(".tab");
    }

    function tabOrderIds(bar) {
        var nodes = tabButtons(bar);
        var ids = [];
        var i;
        for (i = 0; i < nodes.length; i++) ids.push(nodes[i].getAttribute("data-tab"));
        return ids;
    }

    function applySavedTabOrder(bar) {
        var raw, saved, buttons, known, seen, frag, i, id, btn;
        try { raw = localStorage.getItem(TAB_ORDER_KEY); } catch (eRead) { return; }
        if (!raw) return;
        try { saved = JSON.parse(raw); } catch (eParse) { return; }
        if (!saved || typeof saved.length !== "number") return;
        buttons = tabButtons(bar);
        known = {};
        for (i = 0; i < buttons.length; i++) known[buttons[i].getAttribute("data-tab")] = buttons[i];
        frag = document.createDocumentFragment();
        seen = {};
        for (i = 0; i < saved.length; i++) {
            id = aliasTool(saved[i]);
            btn = known[id];
            if (!btn || seen[id]) continue;
            frag.appendChild(btn);
            seen[id] = true;
        }
        for (i = 0; i < buttons.length; i++) {
            id = buttons[i].getAttribute("data-tab");
            if (!seen[id]) frag.appendChild(buttons[i]);
        }
        bar.appendChild(frag);
        if (known.layers && !seen.layers) {
            btn = bar.querySelector('[data-tab="main"]');
            if (btn && btn.nextSibling !== known.layers) bar.insertBefore(known.layers, btn.nextSibling);
        }
    }

    function saveTabOrder(bar) {
        try { localStorage.setItem(TAB_ORDER_KEY, JSON.stringify(tabOrderIds(bar))); } catch (eStore) {}
    }

    function nearestTab(bar, x, y, skip) {
        var tabs = tabButtons(bar);
        var best = null;
        var bestD = 1e15;
        var i, r, dx, dy, d;
        for (i = 0; i < tabs.length; i++) {
            if (tabs[i] === skip || tabs[i].hidden) continue;
            r = tabs[i].getBoundingClientRect();
            if (r.width < 1 || r.height < 1) continue;
            dx = x - (r.left + r.width / 2);
            dy = y - (r.top + r.height / 2);
            d = dx * dx + dy * dy;
            if (d < bestD) {
                bestD = d;
                best = tabs[i];
            }
        }
        return best;
    }

    function clearTabDropMark(bar) {
        var nodes, i;
        nodes = bar.querySelectorAll(".is-drop-before, .is-drop-after");
        for (i = 0; i < nodes.length; i++) {
            nodes[i].classList.remove("is-drop-before");
            nodes[i].classList.remove("is-drop-after");
        }
    }

    function nextTabEl(node) {
        var n = node ? node.nextSibling : null;
        while (n && (n.nodeType !== 1 || n.hidden)) n = n.nextSibling;
        return n;
    }

    function tabDropAt(bar, x, y) {
        var over = nearestTab(bar, x, y, tabDrag.tab);
        var rect, after;
        if (!over) return null;
        rect = over.getBoundingClientRect();
        if (Math.abs(y - (rect.top + rect.height / 2)) > rect.height * 0.65) after = y > rect.top + rect.height / 2;
        else after = x > rect.left + rect.width / 2;
        return { tab: over, after: after };
    }

    function pointerOutsideTabs(bar, x, y) {
        var r = bar.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return false;
        return y > r.bottom + 20 || y < r.top - 20 || x > r.right + 36 || x < r.left - 36;
    }

    function markTabDrop(bar, x, y) {
        var hit, ref, dragged, outside;
        outside = pointerOutsideTabs(bar, x, y);
        tabDrag.tear = outside;
        if (outside) {
            clearTabDropMark(bar);
            tabDrag.tab.classList.add("is-tearing");
            tabDrag.ref = tabDrag.tab;
            if (els.status && !tabDrag.noted) {
                tabDrag.noted = true;
                tabDrag.status = els.status.textContent;
                setStatus(els.status, "Release to open a panel");
            }
            return;
        }
        if (tabDrag.tab) tabDrag.tab.classList.remove("is-tearing");
        if (tabDrag.noted && els.status) {
            tabDrag.noted = false;
            setStatus(els.status, tabDrag.status || "");
        }
        clearTabDropMark(bar);
        hit = tabDropAt(bar, x, y);
        dragged = tabDrag.tab;
        if (!hit) {
            tabDrag.ref = dragged;
            return;
        }
        ref = hit.after ? nextTabEl(hit.tab) : hit.tab;
        tabDrag.ref = ref;
        if (ref === dragged) return;
        if (hit.after && nextTabEl(hit.tab) === dragged) return;
        if (!hit.after && nextTabEl(dragged) === hit.tab) return;
        hit.tab.classList.add(hit.after ? "is-drop-after" : "is-drop-before");
    }

    function commitTabDrag(bar) {
        var tab = tabDrag.tab;
        var ref = tabDrag.ref;
        if (!tab || ref === tab || nextTabEl(tab) === ref) return false;
        bar.insertBefore(tab, ref);
        return true;
    }

    function endTabDrag(commit) {
        var bar, wasOn, moved, tear, id, tab, noted, prior;
        if (!tabDrag) return;
        bar = tabDrag.bar;
        tab = tabDrag.tab;
        wasOn = tabDrag.on;
        tear = !!(commit && wasOn && tabDrag.tear);
        noted = tabDrag.noted;
        prior = tabDrag.status || "";
        id = tab ? tab.getAttribute("data-tab") : "";
        moved = commit && wasOn && !tear ? commitTabDrag(bar) : false;
        document.removeEventListener("mousemove", onTabDragMove);
        document.removeEventListener("mouseup", onTabDragUp);
        window.removeEventListener("blur", onTabDragBlur);
        bar.classList.remove("is-sorting");
        if (tab) {
            tab.classList.remove("is-dragging");
            tab.classList.remove("is-tearing");
        }
        clearTabDropMark(bar);
        tabDrag = null;
        if (tear && id) detachTab(id);
        else if (moved) saveTabOrder(bar);
        else if (noted && els.status) setStatus(els.status, prior);
        if (commit && wasOn) {
            tabClickSuppress = true;
            setTimeout(function () { tabClickSuppress = false; }, 0);
        }
    }

    function onTabDragMove(e) {
        var dx, dy;
        if (!tabDrag) return;
        dx = e.clientX - tabDrag.x;
        dy = e.clientY - tabDrag.y;
        if (!tabDrag.on) {
            if (dx * dx + dy * dy < 16) return;
            tabDrag.on = true;
            tabDrag.tab.classList.add("is-dragging");
            tabDrag.bar.classList.add("is-sorting");
        }
        e.preventDefault();
        markTabDrop(tabDrag.bar, e.clientX, e.clientY);
    }

    function onTabDragUp() {
        endTabDrag(true);
    }

    function onTabDragBlur() {
        endTabDrag(false);
    }

    function setupTabs() {
        var bar = document.getElementById("tabs");
        var saved = "main";
        var tool = forcedTool();
        if (!bar) return;
        if (tool && knownTool(tool)) {
            setupDetached(tool);
            return;
        }
        applySavedTabOrder(bar);
        try { saved = localStorage.getItem(TAB_KEY) || "main"; } catch (eRead) { saved = "main"; }
        if (window.__adobe_cep__ && cs.addEventListener) {
            cs.addEventListener(TAB_EVT, function (evt) {
                var msg = parseTabEvt(evt);
                if (!msg) return;
                if (msg.op === "opened") {
                    liveDetached[msg.tool] = true;
                    if (els.status && els.status.textContent.indexOf("Restart After Effects") === 0) {
                        setStatus(els.status, "Opened. Drag its title to dock it", "ok");
                    }
                } else if (msg.op === "closed") {
                    delete liveDetached[msg.tool];
                } else return;
                applyDetachedTabs(document.getElementById("tabs"));
                if (window.pingGuestPane) window.pingGuestPane(msg.tool);
            });
        }
        bar.addEventListener("mousedown", function (e) {
            var btn;
            if (e.button !== 0 || tabDrag) return;
            btn = e.target && e.target.closest ? e.target.closest(".tab") : null;
            if (!btn || !bar.contains(btn)) return;
            tabDrag = { bar: bar, tab: btn, x: e.clientX, y: e.clientY, on: false, ref: btn };
            document.addEventListener("mousemove", onTabDragMove);
            document.addEventListener("mouseup", onTabDragUp);
            window.addEventListener("blur", onTabDragBlur);
        });
        bar.addEventListener("click", function (e) {
            var btn = e.target && e.target.closest ? e.target.closest("[data-tab]") : null;
            if (tabClickSuppress) {
                tabClickSuppress = false;
                return;
            }
            if (!btn || !bar.contains(btn)) return;
            showTab(btn.getAttribute("data-tab"));
        });
        showTab(saved);
        applyDetachedTabs(bar);
        setTimeout(reclaimStaleDetached, 4000);
    }

    function addLoopButtons(parent, items) {
        var i, spec, btn;
        for (i = 0; i < items.length; i++) {
            spec = items[i];
            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "loop-btn" + (spec.trash ? " trash" : "");
            btn.setAttribute("data-tip", spec.tip);
            if (spec.ping) btn.setAttribute("data-ping", "1");
            btn.setAttribute("data-op", spec.op);
            btn.innerHTML = spec.icon;
            parent.appendChild(btn);
        }
    }

    function onLoopButton(e, root) {
        var btn = e.target && e.target.closest ? e.target.closest("button") : null;
        var op, payload;
        if (!btn || !root.contains(btn)) return;
        op = btn.getAttribute("data-op");
        if (!op || busy) return;
        payload = { op: op, ping: btn.getAttribute("data-ping") === "1", alt: !!e.altKey };
        busy = true;
        setStatus(els.status, "Working…");
        evalAE("zkLoop(" + JSON.stringify(JSON.stringify(payload)) + ")").then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus(els.status, (res && res.error) || "Could not loop", "err");
                return;
            }
            setStatus(els.status, res.message || "Done", "ok");
        });
    }

    function setupLoop() {
        var rowA = document.getElementById("loopRowA");
        var rowB = document.getElementById("loopRowB");
        var pane = document.getElementById("tabLoop");
        var layers = document.getElementById("lksLoop");
        var icons = (typeof LM_ICONS !== "undefined") ? LM_ICONS : null;
        var panelIcons = (typeof LM_LKS_ICONS !== "undefined") ? LM_LKS_ICONS : icons;
        var top, bottom, picked;
        if (!icons || !panelIcons) return;
        top = [
            { op: "keys", tip: "Loop keys. Option removes", icon: icons.keys },
            { op: "keys", ping: true, tip: "Ping-pong keys. Option removes", icon: icons.keysPing },
            { op: "wiggle", tip: "Wiggle. Option removes", icon: icons.wiggle },
            { op: "wiggle3d", tip: "Wiggle in 3D. Option removes", icon: icons.wiggle3d },
            { op: "spin", tip: "Spin. Option removes", icon: icons.spin }
        ];
        bottom = [
            { op: "orbit", tip: "Orbit. Option removes", icon: icons.orbit },
            { op: "item", tip: "Loop the clip. Option restores", icon: icons.item },
            { op: "item", ping: true, tip: "Ping-pong the clip. Option restores", icon: icons.itemPing },
            { op: "markers", tip: "Loop markers. Option removes", icon: icons.marks },
            { op: "clear", trash: true, tip: "Remove all loops", icon: icons.trash }
        ];
        picked = [
            { op: "keys", tip: "Loop keys. Option: remove", icon: panelIcons.keys },
            { op: "keys", ping: true, tip: "Ping-pong keys. Option: remove", icon: panelIcons.keysPing },
            { op: "item", tip: "Loop clip. Option: restore", icon: panelIcons.item },
            { op: "item", ping: true, tip: "Ping-pong clip. Option: restore", icon: panelIcons.itemPing },
            { op: "wiggle", tip: "Wiggle. Option: remove", icon: panelIcons.wiggle },
            { op: "clear", trash: true, tip: "Clear loops", icon: panelIcons.trash }
        ];
        if (rowA && rowB && pane) {
            addLoopButtons(rowA, top);
            addLoopButtons(rowB, bottom);
            pane.addEventListener("click", function (e) { onLoopButton(e, pane); });
        }
        if (layers) {
            addLoopButtons(layers, picked);
            layers.addEventListener("click", function (e) { onLoopButton(e, layers); });
        }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
