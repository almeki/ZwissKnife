(function () {
    var cs = new CSInterface();
    var node = null;
    var fs = null;
    var path = null;
    var cp = null;
    var os = null;

    var els = {
        rootName: document.getElementById("rootName"),
        rootSub: document.getElementById("rootSub"),
        srcFile: document.getElementById("srcFile"),
        srcComp: document.getElementById("srcComp"),
        fileRow: document.getElementById("fileRow"),
        compRow: document.getElementById("compRow"),
        btnFile: document.getElementById("btnFile"),
        fileName: document.getElementById("fileName"),
        compName: document.getElementById("compName"),
        btnRefresh: document.getElementById("btnRefresh"),
        meta: document.getElementById("meta"),
        mb: document.getElementById("mb"),
        kbps: document.getElementById("kbps"),
        outName: document.getElementById("outName"),
        btnOut: document.getElementById("btnOut"),
        btnReveal: document.getElementById("btnReveal"),
        audioWrap: document.getElementById("audioWrap"),
        keepAudio: document.getElementById("keepAudio"),
        meter: document.getElementById("meter"),
        meterBar: document.getElementById("meterBar"),
        btnAlpha: document.getElementById("btnAlpha"),
        btnRun: document.getElementById("btnRun"),
        btnReload: document.getElementById("btnReload"),
        status: document.getElementById("status"),
        statusDot: document.getElementById("statusDot"),
        sizes: document.getElementById("sizes")
    };

    var state = {
        mode: "comp",
        mac: true,
        ffmpeg: "",
        ffprobe: "",
        info: null,
        presets: null,
        picked: "standard",
        output: "",
        outputExplicit: false,
        busy: false,
        measuring: false,
        measureGen: 0,
        measureChild: null,
        measured: {},
        sourceMovie: "",
        job: null,
        tempDir: ""
    };

    function nodeRequire(name) {
        var req = (window.cep_node && window.cep_node.require) || (typeof require === "function" ? require : null);
        if (!req) return null;
        try { return req(name); } catch (e) { return null; }
    }

    function setStatus(text, kind) {
        els.status.textContent = text || "";
        els.status.title = text || "";
        els.status.className = "status" + (kind ? " " + kind : "");
    }

    function setConnected(on) {
        if (!els.statusDot) return;
        els.statusDot.className = "dot" + (on ? " ok" : "");
        els.statusDot.title = on ? "Connected to After Effects" : "Not connected";
    }

    function paint(done) {
        window.setTimeout(done, 60);
    }

    function waitingForAlpha() {
        return !!(state.info && state.info.kind === "comp" && !(state.sourceMovie && fs.existsSync(state.sourceMovie)));
    }

    function lock(on) {
        var wait = waitingForAlpha();
        els.btnAlpha.disabled = on || !state.info || state.info.kind !== "comp";
        els.btnFile.disabled = on || wait;
        els.btnRefresh.disabled = on || wait;
        els.kbps.disabled = on || wait || !state.presets;
        els.mb.disabled = wait;
        els.btnOut.disabled = on || !state.info;
        els.keepAudio.disabled = on || wait;
        setSizeButtons();
        if (!on) syncRun();
    }

    function callAE(fn, payload) {
        return new Promise(function (resolve) {
            var script = payload === undefined
                ? fn + "()"
                : fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")";
            cs.evalScript(script, function (res) {
                var out;
                var linked = true;
                try { out = JSON.parse(res); }
                catch (e) {
                    linked = false;
                    out = { ok: false, error: String(res || "After Effects did not answer.") };
                }
                setConnected(linked && !!out);
                resolve(out);
            });
        });
    }

    function procEnv() {
        var proc = typeof process !== "undefined" ? process : null;
        if (!proc) proc = nodeRequire("process");
        return proc;
    }

    function findBin(name) {
        var list = [
            "/opt/homebrew/bin/" + name,
            "/usr/local/bin/" + name,
            "/usr/bin/" + name
        ];
        var proc = procEnv();
        var env = (proc && proc.env && proc.env.PATH) || "";
        var parts = env.split(":");
        var i, p;
        for (i = 0; i < parts.length; i++) {
            if (parts[i]) list.push(parts[i] + "/" + name);
        }
        for (i = 0; i < list.length; i++) {
            p = list[i];
            try { if (fs.existsSync(p)) return p; } catch (e) {}
        }
        return "";
    }

    function extPath() {
        var root = "";
        try { root = cs.getSystemPath("extension") || ""; } catch (e) {}
        return String(root).replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function baseName(file) {
        if (!path || !file) return file || "";
        return path.basename(file);
    }

    function setHead(name, sub) {
        els.rootName.textContent = name || "Alpha HEVC";
        els.rootSub.textContent = sub || "";
    }

    function setMeter(pct) {
        if (pct == null) {
            els.meter.hidden = true;
            els.meterBar.style.width = "0";
            return;
        }
        els.meter.hidden = false;
        els.meterBar.style.width = Math.max(0, Math.min(100, pct)) + "%";
    }

    function sizeButtons() {
        return els.sizes.querySelectorAll(".size");
    }

    function setSizeButtons() {
        var buttons = sizeButtons();
        var i, id, on;
        for (i = 0; i < buttons.length; i++) {
            id = buttons[i].getAttribute("data-tier");
            on = state.picked === id;
            if (on) buttons[i].classList.add("on");
            else buttons[i].classList.remove("on");
            buttons[i].disabled = state.busy || waitingForAlpha() || !state.presets;
        }
    }

    function sizeKey(kbps, alpha, audio) {
        return Math.round(Number(kbps)) + ":" + Number(alpha).toFixed(2) + ":" + (audio ? "a" : "v");
    }

    function audioOn() {
        return !!(state.info && state.info.audio && els.keepAudio.checked);
    }

    function currentRate() {
        if (state.picked !== "custom" && state.presets && state.presets[state.picked]) {
            return {
                kbps: state.presets[state.picked].kbps,
                alpha: state.presets[state.picked].alpha
            };
        }
        return { kbps: AlphaQuote.parseKbps(els.kbps.value), alpha: 0.75 };
    }

    function measuredMb(bytes) {
        if (!(bytes > 0)) return "";
        return AlphaQuote.formatMb(bytes / (1024 * 1024));
    }

    function paintSizes() {
        var ids = ["smaller", "standard", "high"];
        var slot = { smaller: "mbSmall", standard: "mbStandard", high: "mbHigh" };
        var i, preset, rec, cur, key;
        if (!state.presets) {
            for (i = 0; i < ids.length; i++) document.getElementById(slot[ids[i]]).textContent = "—";
            els.mb.value = "";
            els.kbps.value = "";
            return;
        }
        for (i = 0; i < ids.length; i++) {
            preset = state.presets[ids[i]];
            rec = state.measured[sizeKey(preset.kbps, preset.alpha, audioOn())];
            document.getElementById(slot[ids[i]]).textContent = rec
                ? AlphaQuote.formatBytes(rec.bytes)
                : (AlphaQuote.formatMb(preset.mb) + " MB");
        }
        cur = currentRate();
        if (state.picked !== "custom") els.kbps.value = AlphaQuote.formatKbps(cur.kbps);
        key = cur.kbps ? sizeKey(cur.kbps, cur.alpha, audioOn()) : "";
        rec = key ? state.measured[key] : null;
        els.mb.value = rec
            ? measuredMb(rec.bytes)
            : AlphaQuote.formatMb(AlphaQuote.mbFromKbps(cur.kbps, state.info && state.info.duration));
    }

    function showTiers() {
        paintSizes();
        els.kbps.disabled = state.busy || state.measuring || waitingForAlpha() || !state.presets;
        els.mb.disabled = waitingForAlpha();
        setSizeButtons();
    }

    function cancelMeasure() {
        state.measureGen += 1;
        state.measuring = false;
        if (state.measureChild) {
            try { state.measureChild.kill("SIGKILL"); } catch (e) {}
            state.measureChild = null;
        }
    }

    function measureDir() {
        return path.join(os.tmpdir(), "alpha-hevc-sizes");
    }

    function clearMeasureFiles() {
        var dir = measureDir();
        var names, i;
        try { names = fs.readdirSync(dir); } catch (e) { return; }
        for (i = 0; i < names.length; i++) removeFile(path.join(dir, names[i]));
    }

    function encodeSize(input, kbps, alpha, audio, cb) {
        var key = sizeKey(kbps, alpha, audio);
        var dir = measureDir();
        var out, built, child, err;
        try { fs.mkdirSync(dir); } catch (e0) {}
        out = path.join(dir, key.replace(/[^a-z0-9]+/gi, "_") + ".mov");
        if (fs.existsSync(out)) {
            try {
                var st = fs.statSync(out);
                if (st.size > 0) return cb(null, { bytes: st.size, file: out });
            } catch (e1) {}
        }
        built = AlphaQuote.encodeArgs({
            input: input,
            output: out,
            kbps: kbps,
            alpha: alpha,
            keepAudio: audio
        });
        err = "";
        child = cp.spawn(state.ffmpeg, built.args);
        state.measureChild = child;
        child.stderr.on("data", function (b) {
            err += String(b);
            if (err.length > 4000) err = err.slice(-4000);
        });
        child.on("error", function () { cb("Could not start ffmpeg."); });
        child.on("close", function (code) {
            var bytes = 0;
            if (state.measureChild === child) state.measureChild = null;
            if (code !== 0) {
                removeFile(out);
                return cb(trimErr(err) || "Could not measure the size.");
            }
            try { bytes = fs.statSync(out).size; } catch (e2) {}
            if (!(bytes > 0)) return cb("Could not measure the size.");
            cb(null, { bytes: bytes, file: out });
        });
    }

    function beginMeasure() {
        var gen, info, audio;
        cancelMeasure();
        gen = state.measureGen;
        info = state.info;
        state.measured = {};
        state.sourceMovie = "";
        paintSizes();
        if (!info || !info.alpha || !state.presets || !state.mac || !state.ffmpeg) return;
        audio = audioOn();
        clearMeasureFiles();
        state.measuring = true;
        syncRun();
        function jobs() {
            return [
                state.presets.smaller,
                state.presets.standard,
                state.presets.high
            ];
        }
        function runQueue(input) {
            var list = jobs();
            var names = ["Smaller", "Standard", "High"];
            function step(i) {
                var item, key;
                if (gen !== state.measureGen) return;
                if (i >= list.length) return finishCustom(gen, input);
                item = list[i];
                key = sizeKey(item.kbps, item.alpha, audio);
                if (state.measured[key]) {
                    paintSizes();
                    return step(i + 1);
                }
                setStatus("Measuring " + names[i] + "…");
                encodeSize(input, item.kbps, item.alpha, audio, function (err, rec) {
                    if (gen !== state.measureGen) return;
                    if (err) {
                        state.measuring = false;
                        setStatus(err, "err");
                        syncRun();
                        return;
                    }
                    state.measured[key] = rec;
                    paintSizes();
                    step(i + 1);
                });
            }
            step(0);
        }
        function finishCustom(token, input) {
            var cur, key;
            if (token !== state.measureGen) return;
            cur = currentRate();
            key = cur.kbps ? sizeKey(cur.kbps, cur.alpha, audio) : "";
            if (key && !state.measured[key]) {
                setStatus("Measuring size…");
                encodeSize(input, cur.kbps, cur.alpha, audio, function (err, rec) {
                    if (token !== state.measureGen) return;
                    state.measuring = false;
                    if (err) {
                        setStatus(err, "err");
                        syncRun();
                        return;
                    }
                    state.measured[key] = rec;
                    paintSizes();
                    setStatus("");
                    syncRun();
                });
                return;
            }
            state.measuring = false;
            setStatus("");
            syncRun();
        }
        if (info.kind === "file") {
            state.sourceMovie = info.path;
            setStatus("Measuring Smaller…");
            return runQueue(info.path);
        }
        setStatus("Rendering a temporary movie…");
        prepareInput({
            input: "",
            compId: info.compId,
            keepAudio: audio,
            duration: info.duration
        }, function (err, input, tempDir) {
            if (gen !== state.measureGen) {
                cleanupTemp(tempDir);
                return;
            }
            if (err) {
                state.measuring = false;
                setStatus(err, "err");
                syncRun();
                return;
            }
            state.tempDir = tempDir;
            state.sourceMovie = input;
            runQueue(input);
        });
    }

    function showOutput() {
        if (!state.output) {
            els.outName.textContent = "Where to save";
            els.outName.title = "";
        } else {
            els.outName.textContent = baseName(state.output);
            els.outName.title = state.output;
        }
        var exists = false;
        try { exists = !!(state.output && fs && fs.existsSync(state.output)); } catch (e) {}
        els.btnReveal.disabled = state.busy || waitingForAlpha() || !exists;
        els.btnOut.disabled = state.busy || !state.info;
    }

    function suggestOutput() {
        var info = state.info;
        var dir, stem, name;
        if (!info || !path || !fs) return "";
        if (info.kind === "file") {
            dir = path.dirname(info.path);
            stem = path.basename(info.path);
        } else if (info.projectPath) {
            dir = path.dirname(info.projectPath);
            stem = info.name;
        } else {
            return "";
        }
        name = AlphaQuote.freeAlphaName(stem, function (fileName) {
            return fs.existsSync(path.join(dir, fileName));
        });
        return path.join(dir, name);
    }

    function avoidExisting(filePath) {
        var dir, ext, stem, match, prefix, n, candidate;
        if (!filePath || !fs || !path || !fs.existsSync(filePath)) return filePath;
        dir = path.dirname(filePath);
        ext = path.extname(filePath) || ".mov";
        stem = path.basename(filePath, ext);
        match = /^(.*)-alpha-(\d+)$/i.exec(stem);
        if (match) {
            prefix = match[1] + "-alpha-";
            n = Number(match[2]) + 1;
        } else if (/-alpha$/i.test(stem)) {
            prefix = stem + "-";
            n = 2;
        } else if ((match = /^(.*)-(\d+)$/.exec(stem))) {
            prefix = match[1] + "-";
            n = Number(match[2]) + 1;
        } else {
            prefix = stem + "-";
            n = 2;
        }
        while (n < 1000) {
            candidate = path.join(dir, prefix + n + ext);
            if (!fs.existsSync(candidate)) return candidate;
            n += 1;
        }
        return filePath;
    }

    function showAlphaButton() {
        var comp = !!(state.info && state.info.kind === "comp");
        var wait = comp && !(state.sourceMovie && fs.existsSync(state.sourceMovie));
        var app = document.querySelector(".app");
        els.btnAlpha.hidden = !comp;
        els.btnAlpha.disabled = state.busy || !comp;
        if (app) app.classList.toggle("need-alpha", wait);
    }

    function syncRun() {
        var plan = readPlan(true);
        els.btnRun.disabled = state.busy || state.measuring || !plan;
        if (!state.busy) els.btnRun.textContent = "Compress";
    }

    function showInfo(info) {
        var bits, label;
        state.info = info;
        state.presets = null;
        state.picked = "standard";
        state.outputExplicit = false;
        cancelMeasure();
        state.measured = {};
        state.sourceMovie = "";
        if (!info) {
            setHead("Alpha HEVC", "");
            els.fileName.textContent = "";
            els.fileName.title = "";
            els.compName.textContent = "No composition";
            els.meta.textContent = "";
            els.meta.className = "meta";
            els.audioWrap.hidden = true;
            showTiers();
            state.output = "";
            showOutput();
            showAlphaButton();
            syncRun();
            return;
        }
        setHead(info.name, AlphaQuote.formatFps(info.fps) + " fps");
        if (info.kind === "file") {
            els.fileName.textContent = info.name;
            els.fileName.title = info.path;
        } else {
            els.compName.textContent = info.name;
            els.compName.title = info.projectPath || "";
        }
        if (!info.alpha) {
            els.meta.textContent = "This file has no alpha. It needs a movie with transparency.";
            els.meta.className = "meta warn";
            els.audioWrap.hidden = !info.audio;
            showTiers();
            state.output = "";
            showOutput();
            showAlphaButton();
            syncRun();
            return;
        }
        state.presets = AlphaQuote.presets(info.width, info.height, info.fps, info.duration);
        bits = [
            info.width + "×" + info.height,
            AlphaQuote.formatFps(info.fps) + " fps",
            AlphaQuote.formatSec(info.duration) + " s" + (info.workArea ? " · work area" : "")
        ];
        label = AlphaQuote.codecLabel(info.codec, info.profile);
        if (label) bits.push(label);
        bits.push("alpha");
        if (info.sizeBytes) bits.push(AlphaQuote.formatBytes(info.sizeBytes));
        els.meta.textContent = bits.join(" · ");
        els.meta.className = "meta";
        els.audioWrap.hidden = !info.audio;
        showTiers();
        state.output = suggestOutput();
        showOutput();
        if (!state.output) setStatus("Save the project, or choose where to put the file.");
        else setStatus("");
        showAlphaButton();
        syncRun();
        if (info.kind === "comp") setStatus("Create alpha, then choose a size.");
    }

    function createAlpha() {
        var job, oldDir;
        if (state.busy || state.job) return;
        if (!state.info || state.info.kind !== "comp") return;
        if (!state.mac) return setStatus("HEVC with alpha encodes on Mac only.", "err");
        sweepTemps(state.tempDir);
        oldDir = state.tempDir;
        state.busy = true;
        lock(true);
        setStatus("Rendering alpha…");
        job = {
            input: "",
            compId: state.info.compId,
            keepAudio: audioOn(),
            duration: state.info.duration
        };
        prepareInput(job, function (err, input, tempDir) {
            if (err) return fail(err, tempDir, !!tempDir && /Temporary movie/.test(err));
            if (oldDir && oldDir !== tempDir) cleanupTemp(oldDir);
            state.sourceMovie = input;
            state.tempDir = tempDir;
            if (job.duration > 0) state.info.duration = job.duration;
            state.busy = false;
            lock(false);
            showAlphaButton();
            setStatus("Alpha is ready. Choose a size, then compress.", "ok");
            syncRun();
        });
    }

    function readPlan(silent) {
        var info = state.info;
        var mb, kbps, alpha, output;
        if (!state.mac) {
            if (!silent) setStatus("HEVC with alpha encodes on Mac only.", "err");
            return null;
        }
        if (!state.ffmpeg) {
            if (!silent) setStatus("ffmpeg was not found. Looked in /opt/homebrew/bin and /usr/local/bin.", "err");
            return null;
        }
        if (!info || !info.alpha) return null;
        if (info.kind === "comp" && !(state.sourceMovie && fs.existsSync(state.sourceMovie))) {
            if (!silent) setStatus("Create alpha first.", "err");
            return null;
        }
        output = state.outputExplicit ? state.output : (state.output || suggestOutput());
        if (!output) {
            if (!silent) setStatus("Choose where to save the file.", "err");
            return null;
        }
        if (!silent) {
            output = avoidExisting(output);
            if (output !== state.output) {
                state.output = output;
                state.outputExplicit = true;
                showOutput();
            }
        }
        if (state.picked !== "custom" && state.presets && state.presets[state.picked]) {
            kbps = state.presets[state.picked].kbps;
            alpha = state.presets[state.picked].alpha;
        } else {
            kbps = AlphaQuote.parseKbps(els.kbps.value);
            if (!(kbps > 0)) {
                mb = AlphaQuote.parseMb(els.mb.value);
                kbps = AlphaQuote.kbpsFromMb(mb, info.duration);
            }
            if (!(kbps > 0)) {
                if (!silent) setStatus("Enter a bitrate.", "err");
                return null;
            }
            alpha = 0.75;
        }
        return {
            input: info.kind === "file" ? info.path : state.sourceMovie,
            compId: info.compId || 0,
            output: output,
            partial: output.replace(/\.mov$/i, "") + ".partial.mov",
            kbps: kbps,
            alpha: alpha,
            keepAudio: !!(info.audio && els.keepAudio.checked),
            duration: info.duration
        };
    }

    function probeFile(file, cb) {
        var child = cp.spawn(state.ffprobe, ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]);
        var out = "";
        var err = "";
        child.stdout.on("data", function (b) { out += b; });
        child.stderr.on("data", function (b) { err += b; });
        child.on("error", function () { cb("Could not start ffprobe."); });
        child.on("close", function (code) {
            var parsed;
            if (code !== 0 && !out) return cb(trimErr(err) || "ffprobe could not read the file.");
            try { parsed = AlphaQuote.fromProbe(JSON.parse(out)); }
            catch (e) { return cb("ffprobe did not return JSON."); }
            if (!parsed.ok) return cb(parsed.error);
            cb(null, parsed);
        });
    }

    function trimErr(text) {
        var lines = String(text || "").replace(/^\s+|\s+$/g, "").split(/\n/);
        var i;
        for (i = lines.length - 1; i >= 0; i--) {
            if (lines[i] && lines[i].indexOf("frame=") !== 0) return lines[i];
        }
        return "";
    }

    function pickOpen() {
        return new Promise(function (resolve) {
            var cep = window.cep && window.cep.fs;
            var res, data;
            if (cep && cep.showOpenDialogEx) {
                try {
                    res = cep.showOpenDialogEx(false, false, "Movie with alpha", "", ["mov", "mp4", "m4v"]);
                    data = res && res.data ? res.data : res;
                    if (data && data.length) return resolve(String(data[0]));
                    return resolve("");
                } catch (e) {}
            }
            callAE("ahvPickFile").then(function (out) {
                if (out && out.ok && out.path) resolve(out.path);
                else resolve("");
            });
        });
    }

    function pickSave(initial) {
        return new Promise(function (resolve) {
            var cep = window.cep && window.cep.fs;
            var dir = "";
            var name = "alpha.mov";
            var res, data;
            if (initial && path) {
                dir = path.dirname(initial);
                name = path.basename(initial);
            }
            if (cep && cep.showSaveDialogEx) {
                try {
                    res = cep.showSaveDialogEx("Save as", dir, ["mov"], name);
                    data = res && res.data != null ? res.data : res;
                    if (data && typeof data !== "object") return resolve(String(data));
                    if (data && data.length) return resolve(String(data));
                    return resolve("");
                } catch (e) {}
            }
            resolve("");
        });
    }

    function loadFile(file) {
        if (!file) return;
        setStatus("Reading the file…");
        probeFile(file, function (err, probed) {
            if (err) {
                showInfo(null);
                setStatus(err, "err");
                return;
            }
            probed.kind = "file";
            probed.path = file;
            probed.name = baseName(file);
            showInfo(probed);
        });
    }

    function loadComp() {
        setStatus("Reading the composition…");
        callAE("ahvComp").then(function (out) {
            if (!out || !out.ok) {
                showInfo(null);
                els.compName.textContent = "No composition";
                setStatus((out && out.error) || "Composition was not found.", "err");
                return;
            }
            showInfo({
                kind: "comp",
                name: out.name,
                compId: out.compId,
                projectPath: out.projectPath || "",
                width: out.width,
                height: out.height,
                fps: out.fps,
                duration: out.duration,
                workArea: !!out.workArea,
                alpha: true,
                audio: true,
                codec: "",
                profile: "",
                sizeBytes: 0
            });
            if (!state.mac) setStatus("HEVC with alpha encodes on Mac only.", "err");
            else if (!state.ffmpeg || !state.ffprobe) {
                setStatus("ffmpeg was not found. Looked in /opt/homebrew/bin and /usr/local/bin.", "err");
            }
        });
    }

    function setMode(mode) {
        if (state.busy) return;
        state.mode = mode;
        els.srcFile.classList.toggle("on", mode === "file");
        els.srcComp.classList.toggle("on", mode === "comp");
        els.fileRow.hidden = mode !== "file";
        els.compRow.hidden = mode !== "comp";
        showInfo(null);
        setStatus("");
        if (mode === "comp") loadComp();
    }

    function pickTier(id) {
        if (state.busy || !state.presets || !state.presets[id]) return;
        state.picked = id;
        els.kbps.value = AlphaQuote.formatKbps(state.presets[id].kbps);
        paintSizes();
        setSizeButtons();
        syncRun();
    }

    function matchTier(kind, text) {
        var ids = ["smaller", "standard", "high"];
        var i, preset, shown;
        if (!state.presets) return "";
        for (i = 0; i < ids.length; i++) {
            preset = state.presets[ids[i]];
            shown = kind === "kbps" ? AlphaQuote.formatKbps(preset.kbps) : AlphaQuote.formatMb(preset.mb);
            if (shown === text) return ids[i];
        }
        return "";
    }

    function onKbpsInput() {
        var text = String(els.kbps.value || "").replace(",", ".").replace(/^\s+|\s+$/g, "");
        var kbps = AlphaQuote.parseKbps(text);
        var hit = matchTier("kbps", text);
        state.picked = hit || "custom";
        paintSizes();
        setSizeButtons();
        syncRun();
    }

    function measureCustom(kbps, alpha) {
        var gen, audio, key;
        if (!state.sourceMovie || !(kbps > 0) || state.measuring || state.busy) return;
        audio = audioOn();
        key = sizeKey(kbps, alpha, audio);
        if (state.measured[key]) {
            paintSizes();
            return;
        }
        gen = state.measureGen;
        state.measuring = true;
        syncRun();
        setStatus("Measuring size…");
        encodeSize(state.sourceMovie, kbps, alpha, audio, function (err, rec) {
            if (gen !== state.measureGen) return;
            state.measuring = false;
            if (err) {
                setStatus(err, "err");
                syncRun();
                return;
            }
            state.measured[key] = rec;
            paintSizes();
            setStatus("");
            syncRun();
        });
    }

    function onMbInput() {
        var text = String(els.mb.value || "").replace(",", ".").replace(/^\s+|\s+$/g, "");
        var mb = AlphaQuote.parseMb(text);
        var hit = matchTier("mb", text);
        state.picked = hit || "custom";
        if (mb && state.info) els.kbps.value = AlphaQuote.formatKbps(AlphaQuote.kbpsFromMb(mb, state.info.duration));
        setSizeButtons();
        syncRun();
    }

    function ensureMov(file) {
        if (!file) return "";
        if (!/\.mov$/i.test(file)) return file + ".mov";
        return file;
    }

    function progressFrom(chunk, duration) {
        var us = /out_time_us=(\d+)/.exec(chunk);
        var ms = /out_time_ms=(\d+)/.exec(chunk);
        var t = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(chunk);
        var sec = 0;
        if (us) sec = Number(us[1]) / 1000000;
        else if (ms) sec = Number(ms[1]) / 1000000;
        else if (t) sec = Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3]);
        if (!(sec > 0) || !(duration > 0)) return null;
        return Math.max(0, Math.min(99, Math.round(sec / duration * 100)));
    }

    function removeFile(file) {
        try { if (file && fs.existsSync(file)) fs.unlinkSync(file); } catch (e) {}
    }

    function moveOver(from, to) {
        try {
            fs.renameSync(from, to);
        } catch (e) {
            fs.copyFileSync(from, to);
            fs.unlinkSync(from);
        }
    }

    function cleanupTemp(dir) {
        if (!dir) return;
        try {
            if (fs.rmSync) fs.rmSync(dir, { recursive: true, force: true });
            else fs.rmdirSync(dir);
        } catch (e) {}
        if (state.tempDir === dir) state.tempDir = "";
    }

    function sweepTemps(keepDir) {
        var root, names, i, dir, kept;
        if (!fs || !path || !os) return;
        root = os.tmpdir();
        kept = keepDir ? path.resolve(keepDir) : "";
        try { names = fs.readdirSync(root); } catch (e) { return; }
        for (i = 0; i < names.length; i++) {
            if (!/^alpha-hevc-\d+$/.test(names[i])) continue;
            dir = path.join(root, names[i]);
            if (kept && path.resolve(dir) === kept) continue;
            cleanupTemp(dir);
        }
    }

    function fail(message, tempDir, keepTemp) {
        state.job = null;
        state.busy = false;
        setMeter(null);
        lock(false);
        showOutput();
        if (!keepTemp) cleanupTemp(tempDir);
        setStatus(message || "Failed.", "err");
        els.btnRun.textContent = "Compress";
    }

    function succeed(plan, report, actual) {
        var msg;
        state.job = null;
        state.busy = false;
        setMeter(100);
        window.setTimeout(function () { setMeter(null); }, 600);
        lock(false);
        state.output = plan.output;
        showOutput();
        try {
            var bytes = fs.statSync(plan.output).size;
            state.measured[sizeKey(plan.kbps, plan.alpha, plan.keepAudio)] = { bytes: bytes, file: plan.output };
            if (!actual) actual = AlphaQuote.formatBytes(bytes);
        } catch (e) {}
        paintSizes();
        msg = actual + ". ";
        if (!report) msg += "Saved, but alpha could not be checked.";
        else if (!report.contains) msg += "Alpha was not found in the file.";
        else if (report.sampled && report.transparent) msg += "Alpha is intact.";
        else if (report.sampled) msg += "The alpha channel is there. The frames checked were solid.";
        else msg += "The alpha channel is there.";
        setStatus(msg, report && report.contains ? "ok" : "err");
        els.btnRun.textContent = "Compress";
        syncRun();
    }

    function checkAlpha(file, cb) {
        var script = extPath() + "/scripts/check-alpha.swift";
        var child, out, err;
        if (!fs.existsSync(script) || !fs.existsSync("/usr/bin/swift")) return cb(null);
        setStatus("Checking alpha…");
        out = "";
        err = "";
        child = cp.spawn("/usr/bin/swift", [script, file]);
        child.stdout.on("data", function (b) { out += b; });
        child.stderr.on("data", function (b) { err += b; });
        child.on("error", function () { cb(null); });
        child.on("close", function () {
            var lines = String(out || "").split("\n");
            var line = "";
            var i;
            for (i = lines.length - 1; i >= 0; i--) {
                if (String(lines[i]).replace(/^\s+|\s+$/g, "")) {
                    line = lines[i];
                    break;
                }
            }
            try { cb(JSON.parse(line)); }
            catch (e) { cb(null); }
        });
    }

    function runFfmpeg(plan, input, cb) {
        var built = AlphaQuote.encodeArgs({
            input: input,
            output: plan.partial,
            kbps: plan.kbps,
            alpha: plan.alpha,
            keepAudio: plan.keepAudio
        });
        var child = cp.spawn(state.ffmpeg, built.args);
        var err = "";
        state.job = child;
        els.btnRun.disabled = false;
        els.btnRun.textContent = "Stop";
        setStatus("Compressing…");
        setMeter(0);
        function take(buf) {
            var pct = progressFrom(String(buf), plan.duration);
            err += String(buf);
            if (err.length > 8000) err = err.slice(-8000);
            if (pct != null) {
                setMeter(pct);
                setStatus("Compressing… " + pct + "%");
            }
        }
        child.stdout.on("data", take);
        child.stderr.on("data", take);
        child.on("error", function () { cb("Could not start ffmpeg."); });
        child.on("close", function (code) {
            state.job = null;
            if (code !== 0) {
                removeFile(plan.partial);
                return cb(trimErr(err) || "ffmpeg stopped.");
            }
            cb(null);
        });
    }

    function prepareInput(plan, cb) {
        var dir, file;
        if (plan.input) return cb(null, plan.input, "");
        dir = path.join(os.tmpdir(), "alpha-hevc-" + Date.now());
        file = path.join(dir, "src.mov");
        try { fs.mkdirSync(dir); } catch (e) { return cb("Could not create the temporary folder."); }
        state.tempDir = dir;
        callAE("ahvRender", { compId: plan.compId, dir: dir, file: file }).then(function (out) {
            if (!out || !out.ok) {
                cleanupTemp(dir);
                return cb((out && out.error) || "Render failed.");
            }
            probeFile(out.path, function (err, probed) {
                if (err) return cb(err + " Temporary movie: " + out.path, null, dir);
                if (!probed.alpha) {
                    return cb("Temporary movie has no alpha (" + (out.template || "template") + "). " + out.path, null, dir);
                }
                plan.duration = probed.duration;
                plan.keepAudio = plan.keepAudio && probed.audio;
                cb(null, out.path, dir);
            });
        });
    }

    function encode() {
        var plan;
        if (state.job) {
            try { state.job.kill("SIGKILL"); } catch (e) {}
            return;
        }
        if (state.busy) return;
        plan = readPlan(false);
        if (!plan) return;
        if (state.measuring) return;
        state.output = plan.output;
        showOutput();
        if (saveMeasured(plan)) return;
        state.busy = true;
        lock(true);
        els.btnRun.disabled = true;
        setStatus(plan.input ? "Compressing…" : "Rendering a temporary movie with alpha…");
        paint(function () {
            prepareInput(plan, function (err, input, tempDir) {
                if (err) return fail(err, tempDir, !!tempDir && /Temporary movie/.test(err));
                runFfmpeg(plan, input, function (err2) {
                    if (err2) {
                        var keep = !plan.input && !!tempDir;
                        var msg = err2;
                        if (keep) msg += " Temporary movie: " + path.join(tempDir, "src.mov");
                        return fail(msg, tempDir, keep);
                    }
                    try { moveOver(plan.partial, plan.output); }
                    catch (e3) { return fail("Could not write the file.", tempDir, true); }
                    cleanupTemp(tempDir);
                    checkAlpha(plan.output, function (report) {
                        var actual = "";
                        try { actual = AlphaQuote.formatBytes(fs.statSync(plan.output).size); } catch (e4) {}
                        succeed(plan, report, actual || "Done");
                    });
                });
            });
        });
    }

    function saveMeasured(plan) {
        var rec = state.measured[sizeKey(plan.kbps, plan.alpha, plan.keepAudio)];
        if (!rec || !rec.file || !fs.existsSync(rec.file)) return false;
        state.busy = true;
        lock(true);
        els.btnRun.disabled = true;
        setStatus("Saving…");
        paint(function () {
            try { fs.copyFileSync(rec.file, plan.output); }
            catch (e) { return fail("Could not write the file."); }
            checkAlpha(plan.output, function (report) {
                var actual = "";
                try { actual = AlphaQuote.formatBytes(fs.statSync(plan.output).size); } catch (e4) {}
                succeed(plan, report, actual || "Done");
            });
        });
        return true;
    }

    function reveal() {
        if (!state.output || !fs.existsSync(state.output)) return;
        cp.spawn("open", ["-R", state.output]);
    }

    function reloadPanel() {
        if (state.busy) return;
        var jsx = extPath();
        var base = String(window.location.href).split("?")[0];
        function go() { window.location.replace(base + "?v=" + Date.now()); }
        if (jsx) {
            cs.evalScript("try { $.evalFile(" + JSON.stringify(jsx + "/host/index.jsx") + "); \"ok\"; } catch (e) { String(e); }", go);
            window.setTimeout(go, 1200);
        } else {
            go();
        }
    }

    function wire() {
        els.srcFile.addEventListener("click", function () { setMode("file"); });
        els.srcComp.addEventListener("click", function () { setMode("comp"); });
        els.btnFile.addEventListener("click", function () {
            pickOpen().then(function (file) { if (file) loadFile(file); });
        });
        els.btnRefresh.addEventListener("click", loadComp);
        els.sizes.addEventListener("click", function (event) {
            var btn = event.target.closest ? event.target.closest(".size") : null;
            if (!btn && event.target.parentNode && event.target.parentNode.classList.contains("size")) {
                btn = event.target.parentNode;
            }
            if (btn) pickTier(btn.getAttribute("data-tier"));
        });
        els.kbps.addEventListener("input", onKbpsInput);
        els.mb.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.keyCode === 13) encode();
        });
        els.kbps.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.keyCode === 13) encode();
        });
        els.btnOut.addEventListener("click", function () {
            var seed = state.output || suggestOutput() || "";
            pickSave(seed).then(function (file) {
                file = ensureMov(file);
                if (!file) return;
                state.output = file;
                state.outputExplicit = true;
                showOutput();
                syncRun();
            });
        });
        els.btnReveal.addEventListener("click", reveal);
        els.keepAudio.addEventListener("change", syncRun);
        els.btnAlpha.addEventListener("click", createAlpha);
        els.btnRun.addEventListener("click", encode);
        els.btnReload.addEventListener("click", reloadPanel);
    }

    function init() {
        fs = nodeRequire("fs");
        path = nodeRequire("path");
        cp = nodeRequire("child_process");
        os = nodeRequire("os");
        var proc = procEnv();
        state.mac = !proc || proc.platform === "darwin";
        if (!fs || !cp || !path) {
            setStatus("The panel cannot see Node. Reinstall it and restart After Effects.", "err");
            return;
        }
        state.ffmpeg = findBin("ffmpeg");
        state.ffprobe = findBin("ffprobe");
        wire();
        sweepTemps("");
        showTiers();
        showOutput();
        loadComp();
    }

    init();
})();
