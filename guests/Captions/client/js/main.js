/* Captions — panel logic */
(function () {
    "use strict";

    var cs = new CSInterface();
    var STORE_PREFIX = "zwissknife.captions.";
    var nodeRequire =
        (typeof window !== "undefined" && window.cep_node && window.cep_node.require) ||
        (typeof require === "function" ? require : null);

    var PRESETS = {
        openai: { model: "whisper-1", endpoint: "https://api.openai.com/v1/audio/transcriptions" },
        groq: { model: "whisper-large-v3", endpoint: "https://api.groq.com/openai/v1/audio/transcriptions" },
        deepgram: { model: "nova-2", endpoint: "https://api.deepgram.com/v1/listen" },
        elevenlabs: { model: "scribe_v2", endpoint: "https://api.elevenlabs.io/v1/speech-to-text" },
        custom: { model: "", endpoint: "" }
    };

    var DEFAULTS = {
        provider: "openai",
        apiKey: "",
        model: PRESETS.openai.model,
        endpoint: PRESETS.openai.endpoint,
        language: "auto",
        wordLimit: "3",
        maxLines: "1",
        punctuation: "0",
        workArea: "0",
        replace: "0",
        layout: "single",
        customModel: "",
        customEndpoint: "",
        keyOpenai: "",
        keyGroq: "",
        keyDeepgram: "",
        keyElevenlabs: "",
        keyCustom: "",
        spellings: ""
    };

    var TEXT_IDS = [
        "language", "wordLimit", "maxLines", "layout", "spellings",
        "keyOpenai", "keyGroq", "keyDeepgram", "keyElevenlabs", "keyCustom",
        "customModel", "customEndpoint"
    ];

    var KEY_IDS = ["keyOpenai", "keyGroq", "keyDeepgram", "keyElevenlabs", "keyCustom"];
    var PROVIDER_ORDER = ["openai", "groq", "deepgram", "elevenlabs", "custom"];
    var CONNECT_TIMEOUT_MS = 15000;

    function noKeys(s) {
        var i;
        for (i = 0; i < KEY_IDS.length; i++) if (s[KEY_IDS[i]]) return false;
        return true;
    }

    var rawWords = [];
    var lastProbe = null;
    var running = false;

    function $(id) { return document.getElementById(id); }

    function log(msg, kind) {
        var el = $("logMsg");
        if (!el) return;
        el.className = kind || "";
        el.textContent = String(msg || "");
    }

    function providerLabel(id) {
        if (id === "openai") return "OpenAI";
        if (id === "groq") return "Groq";
        if (id === "deepgram") return "Deepgram";
        if (id === "elevenlabs") return "ElevenLabs";
        return "Custom";
    }

    function showStatus() {
        var el = $("logStatus");
        if (!el) return;
        var s = uiSettings();
        var key = String(s.apiKey || "").replace(/^\s+|\s+$/g, "");
        var model = String(s.model || "").replace(/^\s+|\s+$/g, "");
        var on = !!key;
        el.className = on ? "ok" : "err";
        el.textContent = providerLabel(s.provider) + (model ? " · " + model : "") + " · " + (on ? "API on" : "API off");
    }

    function jsArg(value) {
        return JSON.stringify(String(value));
    }

    function settingsDir() {
        if (!nodeRequire) return "";
        var os = nodeRequire("os");
        var path = nodeRequire("path");
        var proc = nodeRequire("process");
        var home = os.homedir();
        if (proc.platform === "win32") return path.join(proc.env.APPDATA || home, "ZwissKnife", "data", "captions");
        return path.join(home, "Library", "Application Support", "ZwissKnife", "data", "captions");
    }

    function settingsFilePath() {
        if (!nodeRequire) return "";
        return nodeRequire("path").join(settingsDir(), "settings.json");
    }

    function loadFileSettings() {
        try {
            if (!nodeRequire) return {};
            var fs = nodeRequire("fs");
            var p = settingsFilePath();
            if (p && fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8")) || {};
        } catch (e) {}
        return {};
    }

    function writeSettingsFile(s) {
        try {
            if (!nodeRequire) return;
            var fs = nodeRequire("fs");
            var dir = settingsDir();
            var p = settingsFilePath();
            if (!dir || !p) return;
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(p, JSON.stringify(s, null, 2), "utf8");
        } catch (e) {}
    }

    function getSettings() {
        var file = loadFileSettings();
        var s = {};
        var k;
        for (k in DEFAULTS) {
            if (!DEFAULTS.hasOwnProperty(k)) continue;
            var ls = window.localStorage.getItem(STORE_PREFIX + k);
            if (file[k] != null && String(file[k]) !== "") s[k] = String(file[k]);
            else if (ls !== null) s[k] = ls;
            else s[k] = DEFAULTS[k];
        }
        if (noKeys(s) && file.apiKey) {
            s[providerKeyId(file.provider || s.provider || "openai")] = String(file.apiKey);
        }
        return s;
    }

    function providerKeyId(id) {
        if (id === "groq") return "keyGroq";
        if (id === "deepgram") return "keyDeepgram";
        if (id === "elevenlabs") return "keyElevenlabs";
        if (id === "custom") return "keyCustom";
        return "keyOpenai";
    }

    function activeProvider() {
        var nodes = document.getElementsByName("providerPick");
        var i;
        for (i = 0; i < nodes.length; i++) {
            if (nodes[i].checked) return nodes[i].value;
        }
        return "deepgram";
    }

    function isKeyField(id) {
        return KEY_IDS.indexOf(id) >= 0;
    }

    function keyValue(id) {
        var el = $(id);
        if (!el) return "";
        if (isKeyField(id) && el.getAttribute("data-mask") === "1") return el.getAttribute("data-secret") || "";
        return el.value;
    }

    function maskKey(el) {
        if (!el) return;
        var secret = el.getAttribute("data-mask") === "1" ? (el.getAttribute("data-secret") || "") : el.value;
        if (!secret) {
            el.removeAttribute("data-secret");
            el.removeAttribute("data-mask");
            el.type = "password";
            el.value = "";
            return;
        }
        el.setAttribute("data-secret", secret);
        el.setAttribute("data-mask", "1");
        el.type = "text";
        el.value = "••••••••••••••••";
    }

    function unmaskKey(el) {
        if (!el || el.getAttribute("data-mask") !== "1") return;
        var secret = el.getAttribute("data-secret") || "";
        el.removeAttribute("data-mask");
        el.type = "password";
        el.value = secret;
    }

    function maskKeys() {
        var i;
        for (i = 0; i < KEY_IDS.length; i++) maskKey($(KEY_IDS[i]));
    }

    function uiSettings() {
        var s = {};
        var i;
        for (i = 0; i < TEXT_IDS.length; i++) s[TEXT_IDS[i]] = keyValue(TEXT_IDS[i]);
        s.punctuation = $("punctuation").checked ? "1" : "0";
        s.workArea = $("workArea").checked ? "1" : "0";
        s.replace = $("replace").checked ? "1" : "0";
        return withProvider(s, activeProvider());
    }

    function withProvider(base, id) {
        var s = {};
        var k;
        for (k in base) if (base.hasOwnProperty(k)) s[k] = base[k];
        s.provider = id;
        s.apiKey = String(s[providerKeyId(id)] || "").replace(/^\s+|\s+$/g, "");
        var preset = PRESETS[id];
        if (preset && id !== "custom") {
            s.model = preset.model;
            s.endpoint = preset.endpoint;
        } else {
            s.model = s.customModel || "";
            s.endpoint = String(s.customEndpoint || "").replace(/^\s+|\s+$/g, "");
        }
        return s;
    }

    function providerChain(settings) {
        var chain = [settings];
        var i;
        for (i = 0; i < PROVIDER_ORDER.length; i++) {
            if (PROVIDER_ORDER[i] === settings.provider) continue;
            var s = withProvider(settings, PROVIDER_ORDER[i]);
            if (s.apiKey && s.endpoint) chain.push(s);
        }
        return chain;
    }

    function syncCustomFields() {
        var box = $("customExtra");
        if (!box) return;
        box.className = activeProvider() === "custom" ? "custom-extra on" : "custom-extra";
    }

    function persist() {
        var s = uiSettings();
        var file = loadFileSettings();
        if (noKeys(s) && file.apiKey) {
            var keepId = providerKeyId(file.provider || s.provider || "deepgram");
            s[keepId] = String(file.apiKey);
            if (s.provider === (file.provider || s.provider)) s.apiKey = s[keepId];
            if ($(keepId)) $(keepId).value = s[keepId];
        }
        var n;
        for (n = 0; n < KEY_IDS.length; n++) {
            var kid = KEY_IDS[n];
            if (s[kid] === "••••••••••••••••" && file[kid]) s[kid] = String(file[kid]);
        }
        var k;
        for (k in s) {
            if (!s.hasOwnProperty(k)) continue;
            window.localStorage.setItem(STORE_PREFIX + k, s[k]);
        }
        writeSettingsFile(s);
        updateDot();
    }

    function fillUI(s) {
        var i;
        for (i = 0; i < TEXT_IDS.length; i++) {
            if (s[TEXT_IDS[i]] != null) $(TEXT_IDS[i]).value = s[TEXT_IDS[i]];
        }
        $("punctuation").checked = s.punctuation !== "0";
        $("workArea").checked = s.workArea !== "0";
        $("replace").checked = s.replace !== "0";
        var picks = document.getElementsByName("providerPick");
        var p;
        var chosen = s.provider || "deepgram";
        for (p = 0; p < picks.length; p++) picks[p].checked = picks[p].value === chosen;
        syncCustomFields();
        maskKeys();
        updateDot();
        syncLayoutSeg();
    }

    function syncLayoutSeg() {
        var value = $("layout").value;
        var buttons = $("layoutSeg").querySelectorAll("button");
        var i;
        for (i = 0; i < buttons.length; i++) {
            buttons[i].className = buttons[i].getAttribute("data-value") === value ? "on" : "";
        }
    }

    function updateDot() {
        var dot = $("statusDot");
        if (uiSettings().apiKey) {
            dot.className = "dot ok";
            dot.title = "API key set";
        } else {
            dot.className = "dot";
            dot.title = "API key not set";
        }
        showStatus();
    }

    function updatePlaceButtons() {
        var on = rawWords.length > 0 && !running;
        $("btnPlace").disabled = !on;
        $("btnSrt").disabled = !on;
        var tiles = document.querySelectorAll(".util-tile");
        var i;
        for (i = 0; i < tiles.length; i++) tiles[i].disabled = !!running;
    }

    function extensionRoot() {
        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (e1) {}
        if (!ext && window.location && window.location.pathname) {
            var loc = decodeURI(window.location.pathname || "");
            var idx = loc.lastIndexOf("/client/");
            if (idx >= 0) ext = loc.substring(0, idx);
        }
        ext = String(ext || "").replace(/\\/g, "/");
        if (/Win/i.test(navigator.platform || "")) ext = ext.replace(/^file:\/\/\//, "");
        else ext = ext.replace(/^file:\/\//, "");
        return ext;
    }

    function reloadPanel() {
        if (running || reloadPanel.busy) return;
        reloadPanel.busy = true;
        $("btnReload").disabled = true;
        log("Reloading…", "info");
        var ext = extensionRoot();
        var jsx = ext ? (ext + "/host/index.jsx") : "";
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try { window.location.reload(); }
            catch (eReload) {
                reloadPanel.busy = false;
                $("btnReload").disabled = false;
                log("Could not reload the panel.", "err");
            }
        }
        if (jsx) cs.evalScript("$.evalFile(" + jsArg(jsx) + ")", finish);
        else finish();
        setTimeout(finish, 1200);
    }

    function evalJSON(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                if (!res || res === "undefined" || /EvalScript error/i.test(String(res))) {
                    resolve({ error: "After Effects did not respond. " + (res || "") });
                    return;
                }
                try { resolve(JSON.parse(res)); }
                catch (e) { resolve({ error: String(res) }); }
            });
        });
    }

    function compRange(probe, useWorkArea) {
        var c0 = 0;
        var c1 = Number(probe.duration) || 0;
        if (useWorkArea && Number(probe.workDuration) > 0) {
            c0 = Number(probe.workStart) || 0;
            c1 = c0 + Number(probe.workDuration);
        }
        if (c0 < 0) c0 = 0;
        if (Number(probe.duration) > 0 && c1 > Number(probe.duration)) c1 = Number(probe.duration);
        return { comp0: c0, comp1: c1 };
    }

    function showProbe(probe) {
        var hint = $("selHint");
        if (!hint) return;
        var range = compRange(probe, $("workArea").checked);
        var sec = Math.max(0, range.comp1 - range.comp0);
        var n = (probe.hits && probe.hits.length) || Number(probe.layers) || 0;
        var noun = n === 1 ? "audio layer" : "audio layers";
        var where = "";
        if (probe.scope === "selection") where = " in the selection";
        if ($("workArea").checked) {
            where = where ? where + " · work area" : " in the work area";
            var full = Number(probe.duration) || 0;
            if (full > sec + 0.5) where += " · comp is " + full.toFixed(1) + "s";
        }
        $("selHint").textContent = n + " " + noun + " · " + sec.toFixed(1) + "s" + where;
    }

    function planClips(hits, comp0, comp1) {
        var clips = [];
        var i;
        for (i = 0; i < (hits ? hits.length : 0); i++) {
            var hit = hits[i] || {};
            if (!hit.path) continue;
            var a = Number(hit.inPoint) || 0;
            var b = Number(hit.outPoint) || 0;
            if (a < comp0) a = comp0;
            if (b > comp1) b = comp1;
            var sourceStart = a - (Number(hit.startTime) || 0);
            if (sourceStart < 0) {
                a += -sourceStart;
                sourceStart = 0;
            }
            if (!(b > a + 0.02)) continue;
            clips.push({
                path: hit.path,
                name: hit.name || "",
                sourceStart: sourceStart,
                sourceDur: b - a,
                delay: a - comp0,
                rate: 1
            });
        }
        return clips;
    }

    function dialogueClips(clips) {
        var long = [];
        var i;
        for (i = 0; i < clips.length; i++) {
            if (clips[i].sourceDur >= 0.7) long.push(clips[i]);
        }
        return long.length ? long : clips;
    }

    function extractClip(ffmpeg, clip, dir, index) {
        var path = nodeRequire("path");
        var fs = nodeRequire("fs");
        var out = path.join(dir, "clip-" + index + ".wav");
        var start = Math.round(Math.max(0, clip.sourceStart) * 1000) / 1000;
        var dur = Math.round(clip.sourceDur * 1000) / 1000;
        if (!(dur > 0.02)) dur = 0.02;
        return run(ffmpeg, [
            "-y", "-i", clip.path,
            "-ss", String(start),
            "-t", String(dur),
            "-vn", "-ac", "1", "-ar", "16000",
            "-c:a", "pcm_s16le",
            out
        ]).then(function () {
            if (!fs.existsSync(out) || fs.statSync(out).size < 1000) return null;
            return { path: out, offset: clip.delay };
        }).catch(function () {
            return null;
        });
    }

    function currentCues() {
        return CaptionsCues.build(rawWords, {
            wordLimit: $("wordLimit").value,
            maxLines: $("maxLines").value,
            punctuation: $("punctuation").checked,
            spellings: $("spellings") ? $("spellings").value : ""
        });
    }

    function clampCues(cues, duration) {
        var out = [];
        var i;
        for (i = 0; i < cues.length; i++) {
            var start = cues[i].start;
            var end = cues[i].end;
            if (start < 0) start = 0;
            if (duration > 0 && start >= duration) continue;
            if (duration > 0 && end > duration) end = duration;
            if (end < start + 0.04) end = start + 0.04;
            var spokenEnd = Number(cues[i].spokenEnd);
            if (!(spokenEnd > start)) spokenEnd = end;
            if (spokenEnd > end) spokenEnd = end;
            out.push({
                start: start,
                end: end,
                spokenEnd: spokenEnd,
                text: cues[i].text,
                rows: cues[i].rows
            });
        }
        return out;
    }

    function parsePreview() {
        var raw = String($("preview").value || "").replace(/^\s+|\s+$/g, "");
        if (!raw) return [];
        var parts = raw.split(/\n[ \t]*\n/);
        var out = [];
        var i;
        var timeLine = /^(\d+:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d+:\d{2}:\d{2}[.,]\d{1,3})$/;
        for (i = 0; i < parts.length; i++) {
            var block = parts[i].replace(/^\s+|\s+$/g, "");
            if (!block) continue;
            var lines = block.split("\n");
            var head = lines[0].replace(/^\s+|\s+$/g, "");
            var match = head.match(timeLine);
            if (!match) {
                out.push({ text: block, timed: false });
                continue;
            }
            out.push({
                start: CaptionsCues.parseClock(match[1]),
                end: CaptionsCues.parseClock(match[2]),
                text: lines.slice(1).join("\n").replace(/^\s+|\s+$/g, ""),
                timed: true
            });
        }
        return out;
    }

    function retimes(cue, start, end) {
        var oldStart = Number(cue.start) || 0;
        var oldEnd = Number(cue.end);
        if (!(oldEnd > oldStart)) oldEnd = oldStart + 0.04;
        var oldSpan = oldEnd - oldStart;
        var newSpan = end - start;
        var rows = cue.rows || [];
        var r;
        var k;
        for (r = 0; r < rows.length; r++) {
            var words = (rows[r] && rows[r].words) || [];
            for (k = 0; k < words.length; k++) {
                var w = words[k];
                var a = ((Number(w.start) || 0) - oldStart) / oldSpan;
                var b = ((Number(w.end) || 0) - oldStart) / oldSpan;
                if (!(a >= 0)) a = 0;
                if (a > 1) a = 1;
                if (!(b > a)) b = a;
                if (b > 1) b = 1;
                w.start = start + a * newSpan;
                w.end = start + b * newSpan;
            }
        }
        cue.start = start;
        cue.end = end;
        var spoken = Number(cue.spokenEnd);
        if (spoken > oldStart) {
            var s = (spoken - oldStart) / oldSpan;
            if (s < 0) s = 0;
            if (s > 1) s = 1;
            cue.spokenEnd = start + s * newSpan;
        } else {
            cue.spokenEnd = end;
        }
    }

    function cuesForOutput() {
        var duration = lastProbe && lastProbe.duration ? Number(lastProbe.duration) : 0;
        var cues = clampCues(currentCues(), duration);
        var blocks = parsePreview();
        if (!blocks.length) return { error: "The preview is empty." };
        if (blocks.length !== cues.length) {
            return {
                error: "Preview has " + blocks.length + " captions, timing has " + cues.length + ". Keep the timecode line and a blank line between captions."
            };
        }
        var i;
        for (i = 0; i < cues.length; i++) {
            var block = blocks[i];
            if (!block.timed || !(block.end > block.start)) {
                return { error: "Caption " + (i + 1) + " needs a time line: 00:00:01.200 --> 00:00:02.400" };
            }
            if (Math.abs(block.start - cues[i].start) > 0.0005 || Math.abs(block.end - cues[i].end) > 0.0005) {
                retimes(cues[i], block.start, block.end);
            }
            cues[i].text = block.text;
            var rows = rowsFromEditedText(block.text, cues[i]);
            if (rows.length) cues[i].rows = rows;
        }
        return { cues: clampCues(cues, duration) };
    }

    function renderPreview() {
        var el = $("preview");
        var countEl = $("previewCount");
        if (!rawWords.length) {
            el.value = "";
            el.placeholder = "No transcript yet.";
            el.readOnly = true;
            countEl.textContent = "";
            return;
        }
        var cues = currentCues();
        var blocks = [];
        var i;
        for (i = 0; i < cues.length; i++) {
            blocks.push(CaptionsCues.fmtClock(cues[i].start) + " --> " + CaptionsCues.fmtClock(cues[i].end) + "\n" + cues[i].text);
        }
        el.readOnly = false;
        el.placeholder = "";
        el.value = blocks.join("\n\n");
        countEl.textContent = cues.length + (cues.length === 1 ? " caption" : " captions") + ". The first line is the timecode. Edit the words and keep a blank line between captions.";
    }
    function rowsFromEditedText(text, cue) {
        var lines = String(text).split(/\n/);
        var parsed = [];
        var flat = [];
        var r;
        var k;
        for (r = 0; r < lines.length; r++) {
            var bits = lines[r].replace(/^\s+|\s+$/g, "").split(/\s+/);
            var row = [];
            for (k = 0; k < bits.length; k++) {
                if (!bits[k]) continue;
                row.push(bits[k]);
                flat.push(bits[k]);
            }
            if (row.length) parsed.push(row);
        }
        if (!parsed.length) return [];
        var old = [];
        var oldRows = cue.rows || [];
        for (r = 0; r < oldRows.length; r++) {
            var words = (oldRows[r] && oldRows[r].words) || [];
            for (k = 0; k < words.length; k++) old.push(words[k]);
        }
        var sameCount = old.length === flat.length;
        var span = (Number(cue.end) || 0) - (Number(cue.start) || 0);
        if (!(span > 0)) span = 0.2;
        var rows = [];
        var idx = 0;
        for (r = 0; r < parsed.length; r++) {
            var wordsOut = [];
            for (k = 0; k < parsed[r].length; k++) {
                var start = cue.start;
                var end = cue.end;
                if (sameCount) {
                    start = old[idx].start;
                    end = old[idx].end;
                } else {
                    start = cue.start + span * (idx / flat.length);
                    end = cue.start + span * ((idx + 1) / flat.length);
                }
                wordsOut.push({ text: parsed[r][k], start: start, end: end });
                idx++;
            }
            rows.push({ words: wordsOut });
        }
        return rows;
    }

    function tempDir() {
        var fs = nodeRequire("fs");
        var path = nodeRequire("path");
        var os = nodeRequire("os");
        var dir = path.join(os.tmpdir(), "zwissknife-captions");
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
        return dir;
    }

    function findFfmpeg() {
        var fs = nodeRequire("fs");
        var child = nodeRequire("child_process");
        var list = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"];
        var i;
        for (i = 0; i < list.length; i++) {
            if (fs.existsSync(list[i])) return list[i];
        }
        try {
            var cmd = nodeRequire("process").platform === "win32" ? "where" : "which";
            var out = child.execFileSync(cmd, ["ffmpeg"], { encoding: "utf8" });
            var line = String(out || "").split(/\r?\n/)[0].replace(/^\s+|\s+$/g, "");
            if (line) return line;
        } catch (e) {}
        return "";
    }

    function run(cmd, args) {
        return new Promise(function (resolve, reject) {
            var child = nodeRequire("child_process").spawn(cmd, args, { windowsHide: true });
            var err = "";
            child.stderr.on("data", function (buf) {
                err += buf.toString();
                if (err.length > 4000) err = err.substring(err.length - 4000);
            });
            child.on("error", function (e) { reject(e); });
            child.on("close", function (code) {
                if (code === 0) resolve();
                else reject(new Error(err || (cmd + " exited " + code)));
            });
        });
    }

    function parseUrl(url) {
        var m = String(url || "").match(/^(https?):\/\/([^\/:?#]+)(?::(\d+))?([^?#]*)(\?[^#]*)?/);
        if (!m) throw new Error("Endpoint URL is not valid.");
        return {
            protocol: m[1],
            hostname: m[2],
            port: m[3] ? parseInt(m[3], 10) : (m[1] === "https" ? 443 : 80),
            path: (m[4] || "/") + (m[5] || "")
        };
    }

    function httpPost(urlStr, headers, body) {
        var u = parseUrl(urlStr);
        var lib = nodeRequire(u.protocol === "https" ? "https" : "http");
        headers["Content-Length"] = body.length;
        return new Promise(function (resolve, reject) {
            var req = lib.request({
                hostname: u.hostname,
                port: u.port,
                path: u.path,
                method: "POST",
                headers: headers
            }, function (res) {
                var chunks = [];
                res.on("data", function (d) { chunks.push(d); });
                res.on("end", function () {
                    resolve({
                        status: res.statusCode,
                        body: nodeRequire("buffer").Buffer.concat(chunks).toString("utf8")
                    });
                });
            });
            req.on("error", reject);
            req.on("socket", function (sock) {
                if (sock.connecting === false) return;
                var timer = setTimeout(function () {
                    reject(new Error("Could not connect to " + u.hostname + "."));
                    req.destroy();
                }, CONNECT_TIMEOUT_MS);
                sock.once(u.protocol === "https" ? "secureConnect" : "connect", function () { clearTimeout(timer); });
                sock.once("close", function () { clearTimeout(timer); });
            });
            req.setTimeout(180000, function () {
                reject(new Error("The transcription request timed out."));
                req.destroy();
            });
            req.write(body);
            req.end();
        });
    }

    function extOf(filePath) {
        var parts = String(filePath || "").split(".");
        return String(parts[parts.length - 1] || "").toLowerCase();
    }

    function fileBase(filePath) {
        var parts = String(filePath || "").split(/[/\\]/);
        return parts[parts.length - 1] || "audio.wav";
    }

    function mimeFor(filePath) {
        var ext = extOf(filePath);
        if (ext === "mp3" || ext === "mpeg" || ext === "mpga") return "audio/mpeg";
        if (ext === "m4a" || ext === "mp4") return "audio/mp4";
        if (ext === "webm") return "audio/webm";
        if (ext === "ogg") return "audio/ogg";
        if (ext === "flac") return "audio/flac";
        return "audio/wav";
    }

    function multipartBody(fields, filePath) {
        var Buffer = nodeRequire("buffer").Buffer;
        var fs = nodeRequire("fs");
        var boundary = "----Captions" + Date.now();
        var chunks = [];
        var i;
        for (i = 0; i < fields.length; i++) {
            chunks.push(Buffer.from(
                "--" + boundary + "\r\n" +
                "Content-Disposition: form-data; name=\"" + fields[i][0] + "\"\r\n\r\n" +
                String(fields[i][1]) + "\r\n"
            ));
        }
        chunks.push(Buffer.from(
            "--" + boundary + "\r\n" +
            "Content-Disposition: form-data; name=\"file\"; filename=\"" + fileBase(filePath) + "\"\r\n" +
            "Content-Type: " + mimeFor(filePath) + "\r\n\r\n"
        ));
        chunks.push(fs.readFileSync(filePath));
        chunks.push(Buffer.from("\r\n--" + boundary + "--\r\n"));
        return { boundary: boundary, body: Buffer.concat(chunks) };
    }

    function apiErrorMessage(status, body) {
        var msg = "";
        try {
            var j = JSON.parse(body);
            if (j.error && j.error.message) msg = j.error.message;
            else if (typeof j.error === "string") msg = j.error;
            else if (j.err_msg) msg = j.err_msg;
            else if (j.message) msg = j.message;
        } catch (e) {}
        if (!msg) msg = String(body || "").replace(/\s+/g, " ").substring(0, 240);
        return "API " + status + ": " + msg;
    }

    function synthesizeWords(text, t0, t1) {
        var parts = String(text || "").split(/\s+/);
        var clean = [];
        var i;
        for (i = 0; i < parts.length; i++) if (parts[i]) clean.push(parts[i]);
        if (!clean.length) return [];
        var start = Number(t0) || 0;
        var end = Number(t1);
        if (!(end > start)) end = start + clean.length * 0.3;
        var weights = [];
        var sum = 0;
        for (i = 0; i < clean.length; i++) {
            var w = Math.max(1, clean[i].length);
            weights.push(w);
            sum += w;
        }
        var dur = end - start;
        var cursor = start;
        var out = [];
        for (i = 0; i < clean.length; i++) {
            var slice = dur * weights[i] / sum;
            out.push({ word: clean[i], start: cursor, end: cursor + slice });
            cursor += slice;
        }
        return out;
    }

    function wordsFromSegments(segments) {
        var out = [];
        var i, j;
        for (i = 0; i < segments.length; i++) {
            var seg = segments[i] || {};
            var words = seg.words;
            if (words && words.length) {
                for (j = 0; j < words.length; j++) {
                    out.push({
                        word: String(words[j].word || words[j].text || ""),
                        start: Number(words[j].start),
                        end: Number(words[j].end)
                    });
                }
            } else {
                var synth = synthesizeWords(seg.text, seg.start, seg.end);
                for (j = 0; j < synth.length; j++) out.push(synth[j]);
            }
        }
        return out;
    }

    function wordsFromWhisper(data) {
        var segments = data.segments || [];
        var top = data.words || [];
        if (!segments.length && (data.text || top.length)) {
            segments = [{
                start: top.length ? top[0].start : 0,
                end: top.length ? top[top.length - 1].end : 0,
                text: data.text || "",
                words: top
            }];
        }
        var i, j;
        for (i = 0; i < segments.length; i++) {
            if (segments[i].words && segments[i].words.length) continue;
            if (!top.length) continue;
            var next = (i + 1 < segments.length) ? Number(segments[i + 1].start) : Number(segments[i].end) + 0.001;
            var assigned = [];
            for (j = 0; j < top.length; j++) {
                var st = Number(top[j].start);
                if (st >= Number(segments[i].start) - 0.02 && st < next) assigned.push(top[j]);
            }
            segments[i].words = assigned;
        }
        return wordsFromSegments(segments);
    }

    function wordsFromDeepgram(data) {
        var channels = data && data.results && data.results.channels;
        var alt = channels && channels[0] && channels[0].alternatives && channels[0].alternatives[0];
        if (!alt) throw new Error("Deepgram returned no transcript.");
        var words = alt.words || [];
        if (!words.length) {
            var dur = data.metadata && data.metadata.duration ? Number(data.metadata.duration) : 0;
            return synthesizeWords(alt.transcript || "", 0, dur);
        }
        var out = [];
        var i;
        for (i = 0; i < words.length; i++) {
            out.push({
                word: String(words[i].punctuated_word || words[i].word || ""),
                start: Number(words[i].start),
                end: Number(words[i].end)
            });
        }
        return out;
    }

    function whisperRequest(filePath, settings, withWords) {
        var fields = [
            ["model", settings.model || "whisper-1"],
            ["response_format", "verbose_json"]
        ];
        if (withWords) {
            fields.push(["timestamp_granularities[]", "segment"]);
            fields.push(["timestamp_granularities[]", "word"]);
        }
        if (settings.language && settings.language !== "auto") fields.push(["language", settings.language]);
        var packed = multipartBody(fields, filePath);
        return httpPost(settings.endpoint, {
            "Authorization": "Bearer " + settings.apiKey,
            "Content-Type": "multipart/form-data; boundary=" + packed.boundary
        }, packed.body);
    }

    function deepgramUrl(settings) {
        var base = settings.endpoint || PRESETS.deepgram.endpoint;
        var q = "model=" + encodeURIComponent(settings.model || "nova-2");
        q += "&smart_format=true&punctuate=true";
        if (settings.language && settings.language !== "auto") q += "&language=" + encodeURIComponent(settings.language);
        else q += "&detect_language=true";
        return base + (base.indexOf("?") >= 0 ? "&" : "?") + q;
    }

    function keyterms(spellings) {
        var out = [];
        var lines = String(spellings || "").split(/\n/);
        var i;
        for (i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+|\s+$/g, "");
            if (!line || line.charAt(0) === "#") continue;
            var eq = line.indexOf("=");
            var name = (eq >= 0 ? line.substring(0, eq) : line).replace(/^\s+|\s+$/g, "");
            name = name.replace(/[<>{}\[\]\\]/g, "");
            if (!name || name.length >= 50 || name.split(/\s+/).length > 5) continue;
            if (out.indexOf(name) < 0) out.push(name);
            if (out.length >= 100) break;
        }
        return out;
    }

    function wordsFromElevenlabs(data) {
        var words = (data && data.words) || [];
        var out = [];
        var i;
        for (i = 0; i < words.length; i++) {
            if (words[i].type !== "word") continue;
            out.push({
                word: String(words[i].text || ""),
                start: Number(words[i].start),
                end: Number(words[i].end)
            });
        }
        return out;
    }

    function elevenlabsRequest(filePath, settings) {
        var fields = [
            ["model_id", settings.model || "scribe_v2"],
            ["timestamps_granularity", "word"],
            ["tag_audio_events", "false"]
        ];
        if (settings.language && settings.language !== "auto") fields.push(["language_code", settings.language]);
        var terms = keyterms(settings.spellings);
        var i;
        for (i = 0; i < terms.length; i++) fields.push(["keyterms", terms[i]]);
        var packed = multipartBody(fields, filePath);
        return httpPost(settings.endpoint || PRESETS.elevenlabs.endpoint, {
            "xi-api-key": settings.apiKey,
            "Content-Type": "multipart/form-data; boundary=" + packed.boundary
        }, packed.body).then(function (res) {
            if (res.status < 200 || res.status >= 300) throw new Error(apiErrorMessage(res.status, res.body));
            var words;
            try { words = wordsFromElevenlabs(JSON.parse(res.body)); }
            catch (e) { throw new Error("The API did not return JSON."); }
            if (!words.length) throw new Error("No speech detected.");
            return words;
        });
    }

    function transcribeFile(filePath, settings) {
        if (settings.provider === "elevenlabs") return elevenlabsRequest(filePath, settings);
        if (settings.provider === "deepgram") {
            var body = nodeRequire("fs").readFileSync(filePath);
            return httpPost(deepgramUrl(settings), {
                "Authorization": "Token " + settings.apiKey,
                "Content-Type": mimeFor(filePath)
            }, body).then(function (res) {
                if (res.status < 200 || res.status >= 300) throw new Error(apiErrorMessage(res.status, res.body));
                var words = wordsFromDeepgram(JSON.parse(res.body));
                if (!words.length) throw new Error("No speech detected.");
                return words;
            });
        }
        return whisperRequest(filePath, settings, true).then(function (res) {
            if (res.status === 400) return whisperRequest(filePath, settings, false);
            return res;
        }).then(function (res) {
            if (res.status < 200 || res.status >= 300) throw new Error(apiErrorMessage(res.status, res.body));
            var words;
            try { words = wordsFromWhisper(JSON.parse(res.body)); }
            catch (e) { throw new Error("The API did not return JSON."); }
            if (!words.length) throw new Error("No speech detected.");
            return words;
        });
    }

    function mapWords(words, mode) {
        var out = [];
        var i;
        for (i = 0; i < words.length; i++) {
            var w = words[i];
            var start = mode.comp0 + (mode.offset + (Number(w.start) || 0)) / mode.stretch;
            var end = mode.comp0 + (mode.offset + (Number(w.end) || 0)) / mode.stretch;
            if (end <= mode.comp0 || start >= mode.comp1) continue;
            if (start < mode.comp0) start = mode.comp0;
            if (end > mode.comp1) end = mode.comp1;
            var text = String(w.word || "").replace(/^\s+|\s+$/g, "");
            if (!text) continue;
            out.push({ text: text, start: start, end: end });
        }
        return out;
    }

    function isNoSpeech(err) {
        var msg = err && err.message ? err.message : String(err);
        return msg.indexOf("No speech detected") !== -1;
    }

    function transcribeWithFallback(filePath, state) {
        var s = state.chain[state.index];
        return transcribeFile(filePath, s).catch(function (err) {
            if (isNoSpeech(err)) throw err;
            var msg = err && err.message ? err.message : String(err);
            state.failed.push(providerLabel(s.provider) + " — " + msg);
            if (state.index + 1 >= state.chain.length) {
                if (state.failed.length === 1) throw err;
                throw new Error("No API responded. " + state.failed.join(" · "));
            }
            state.index++;
            log(providerLabel(s.provider) + " failed, switching to " + providerLabel(state.chain[state.index].provider) + "…", "info");
            return transcribeWithFallback(filePath, state);
        });
    }

    function transcribeClips(ffmpeg, clips, state, range) {
        var all = [];
        function next(i) {
            if (i >= clips.length) {
                if (!all.length) throw new Error("No speech detected.");
                all.sort(function (a, b) { return a.start - b.start; });
                return Promise.resolve(all);
            }
            var via = state.index > 0 ? " · " + providerLabel(state.chain[state.index].provider) : "";
            log("Layer " + (i + 1) + " / " + clips.length + via + "…", "info");
            return extractClip(ffmpeg, clips[i], tempDir(), i).then(function (wav) {
                if (!wav) return next(i + 1);
                return transcribeWithFallback(wav.path, state).then(function (words) {
                    var mapped = mapWords(words, {
                        kind: "trim",
                        comp0: range.comp0,
                        comp1: range.comp1,
                        stretch: 1,
                        offset: wav.offset
                    });
                    var k;
                    for (k = 0; k < mapped.length; k++) all.push(mapped[k]);
                    return next(i + 1);
                }).catch(function (err) {
                    var msg = err && err.message ? err.message : String(err);
                    if (msg.indexOf("No speech detected") !== -1) return next(i + 1);
                    throw err;
                });
            });
        }
        return next(0);
    }

    function transcribe() {
        if (running) return;
        if (!nodeRequire) {
            log("This panel needs Node inside After Effects.", "err");
            return;
        }
        var settings = uiSettings();
        if (!settings.apiKey) {
            log("Add an API key in Settings.", "err");
            return;
        }
        if (!settings.endpoint) {
            log("Set an endpoint in Settings.", "err");
            return;
        }
        var state = { chain: providerChain(settings), index: 0, failed: [] };
        running = true;
        $("btnTranscribe").disabled = true;
        updatePlaceButtons();
        persist();
        log("Reading the composition…", "info");
        evalJSON("acProbe()").then(function (probe) {
            if (probe.error) throw new Error(probe.error);
            lastProbe = probe;
            showProbe(probe);
            var range = compRange(probe, $("workArea").checked);
            var span = range.comp1 - range.comp0;
            if (!(span > 0.05)) throw new Error("Nothing to transcribe in this range. Uncheck Work area, or extend it.");
            var clips = dialogueClips(planClips(probe.hits || [], range.comp0, range.comp1));
            clips.sort(function (a, b) { return a.delay - b.delay; });
            if (!clips.length) throw new Error("No audio in this range. Uncheck Work area, or turn the layer speakers on.");
            var ffmpeg = findFfmpeg();
            if (!ffmpeg) throw new Error("ffmpeg was not found. Install it to transcribe the composition.");
            log("Transcribing " + clips.length + " " + (clips.length === 1 ? "layer" : "layers") + " (" + span.toFixed(1) + "s)…", "info");
            return transcribeClips(ffmpeg, clips, state, range);
        }).then(function (words) {
            if (!words) return;
            rawWords = words;
            renderPreview();
            var via = "";
            if (state.index > 0) {
                via = " Done via " + providerLabel(state.chain[state.index].provider) +
                    " (" + providerLabel(settings.provider) + " failed).";
            }
            log(words.length + " words." + via + " Check the preview, then place the captions.", "ok");
        }).catch(function (err) {
            log(err && err.message ? err.message : String(err), "err");
        }).then(function () {
            running = false;
            $("btnTranscribe").disabled = false;
            updatePlaceButtons();
        });
    }

    function placeCaptions() {
        if (running || !rawWords.length) return;
        if (!nodeRequire) {
            log("This panel needs Node inside After Effects.", "err");
            return;
        }
        var packed = cuesForOutput();
        if (packed.error) {
            log(packed.error, "err");
            return;
        }
        var cues = packed.cues;
        if (!cues.length) {
            log("No captions to place.", "err");
            return;
        }
        var job = {
            cues: cues,
            font: "Inter-ExtraBold",
            fontSize: 55,
            yPercent: 80,
            singleLayer: $("layout").value === "single",
            replace: $("replace").checked
        };
        var jobPath = nodeRequire("path").join(tempDir(), "job.json");
        nodeRequire("fs").writeFileSync(jobPath, JSON.stringify(job), "utf8");
        running = true;
        updatePlaceButtons();
        persist();
        log("Placing captions…", "info");
        evalJSON("acCreate(" + jsArg(jobPath) + ")").then(function (res) {
            if (res.error) log(res.error, "err");
            else log(res.message || "Placed.", "ok");
        }).then(function () {
            running = false;
            updatePlaceButtons();
        });
    }

    function exportSrt() {
        if (running || !rawWords.length) return;
        if (!nodeRequire) {
            log("This panel needs Node inside After Effects.", "err");
            return;
        }
        var packed = cuesForOutput();
        if (packed.error) {
            log(packed.error, "err");
            return;
        }
        var cues = packed.cues;
        if (!cues.length) {
            log("No captions to export.", "err");
            return;
        }
        var srtPath = nodeRequire("path").join(tempDir(), "captions.srt");
        nodeRequire("fs").writeFileSync(srtPath, CaptionsCues.toSrt(cues), "utf8");
        running = true;
        updatePlaceButtons();
        log("Choose where to save the SRT…", "info");
        evalJSON("acExportSrt(" + jsArg(srtPath) + ")").then(function (res) {
            if (res.error) log(res.error, "err");
            else if (res.cancelled) log("Export cancelled.", "info");
            else log("Saved " + res.path, "ok");
        }).then(function () {
            running = false;
            updatePlaceButtons();
        });
    }

    function applyAnimation(kind) {
        if (running) return;
        running = true;
        updatePlaceButtons();
        log(kind === "reset" ? "Clearing animations…" : "Applying animation…", "info");
        var call = kind === "reset" ? "acResetSelected()" : "acApplySelected(" + jsArg(kind) + ")";
        evalJSON(call).then(function (res) {
            if (res.error) {
                log(res.error, "err");
                var content = document.querySelector(".content");
                if (content) content.className = "content";
            } else {
                log(res.message || "Done.", "ok");
            }
        }).then(function () {
            running = false;
            updatePlaceButtons();
        });
    }

    function showView(name) {
        var tabs = document.querySelectorAll(".tab");
        var views = document.querySelectorAll(".view");
        var i;
        for (i = 0; i < tabs.length; i++) {
            tabs[i].className = "tab" + (tabs[i].getAttribute("data-view") === name ? " active" : "");
        }
        for (i = 0; i < views.length; i++) {
            views[i].className = "view" + (views[i].id === "view-" + name ? " active" : "");
        }
        var content = document.querySelector(".content");
        if (content) content.className = "content on-" + name;
    }

    function bind() {
        var tabs = document.querySelectorAll(".tab");
        var i;
        for (i = 0; i < tabs.length; i++) {
            tabs[i].addEventListener("click", function () {
                showView(this.getAttribute("data-view"));
            });
        }
        $("btnReload").addEventListener("click", reloadPanel);
        $("btnTranscribe").addEventListener("click", transcribe);
        $("btnPlace").addEventListener("click", placeCaptions);
        $("btnSrt").addEventListener("click", exportSrt);
        $("animGrid").addEventListener("click", function (e) {
            var node = e.target;
            while (node && node !== $("animGrid")) {
                if (node.getAttribute && node.getAttribute("data-anim")) {
                    applyAnimation(node.getAttribute("data-anim"));
                    return;
                }
                node = node.parentNode;
            }
        });
        $("btnSave").addEventListener("click", function () {
            persist();
            log("Settings saved.", "ok");
        });
        var picks = document.getElementsByName("providerPick");
        var p;
        for (p = 0; p < picks.length; p++) picks[p].addEventListener("change", function () {
            syncCustomFields();
            persist();
        });
        var keyLinks = document.querySelectorAll(".prov a");
        for (p = 0; p < keyLinks.length; p++) {
            keyLinks[p].addEventListener("click", function (e) {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
                var url = this.getAttribute("href");
                try {
                    if (window.cep && window.cep.util && window.cep.util.openURLInDefaultBrowser) {
                        window.cep.util.openURLInDefaultBrowser(url);
                    } else {
                        cs.openURLInDefaultBrowser(url);
                    }
                } catch (err) {
                    try { cs.openURLInDefaultBrowser(url); }
                    catch (err2) { window.open(url); }
                }
            });
        }
        KEY_IDS.concat(["customModel", "customEndpoint"]).forEach(function (id) {
            $(id).addEventListener("change", persist);
        });
        KEY_IDS.forEach(function (id) {
            $(id).addEventListener("focus", function () { unmaskKey(this); });
            $(id).addEventListener("blur", function () { maskKey(this); });
        });
        $("layout").addEventListener("change", persist);
        $("layoutSeg").addEventListener("click", function (e) {
            var node = e.target;
            while (node && node !== this && !(node.getAttribute && node.getAttribute("data-value"))) node = node.parentNode;
            if (!node || node === this) return;
            $("layout").value = node.getAttribute("data-value");
            syncLayoutSeg();
            persist();
        });
        ["wordLimit", "maxLines", "punctuation", "spellings"].forEach(function (id) {
            $(id).addEventListener("change", function () {
                renderPreview();
                persist();
            });
        });
        ["language", "workArea", "replace"].forEach(function (id) {
            $(id).addEventListener("change", persist);
        });
        $("workArea").addEventListener("change", function () {
            if (lastProbe) showProbe(lastProbe);
        });
    }

    function showFfmpegNote() {
        var el = $("appNote");
        if (!el) return;
        var url = "https://evermeet.cx/ffmpeg/";
        if (!nodeRequire || findFfmpeg()) {
            el.textContent = "Captions 1.0 · After Effects";
            return;
        }
        el.innerHTML = "Captions 1.0 · After Effects. ffmpeg is not installed. <a href=\"" + url + "\" id=\"ffmpegLink\">Download</a>";
        var link = $("ffmpegLink");
        if (!link) return;
        link.addEventListener("click", function (e) {
            if (e.preventDefault) e.preventDefault();
            try { cs.openURLInDefaultBrowser(url); }
            catch (err) { window.open(url); }
        });
    }

    fillUI(getSettings());
    renderPreview();
    updatePlaceButtons();
    bind();
    showFfmpegNote();
    log("Ready. Select a layer with audio, then Transcribe.", "info");
})();
