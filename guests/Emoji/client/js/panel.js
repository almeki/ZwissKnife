(function () {
    "use strict";

    var CATALOG = window.EMOJI_CATALOG;
    if (!CATALOG || !CATALOG.items || !CATALOG.items.length) {
        document.body.innerHTML = "<p class='boot'>Emoji catalog is missing. Build it with tools/build.mjs.</p>";
        return;
    }

    var PX = CATALOG.px || 256;
    var STORE_KEY = "emoji.v1";
    var CALL_TIMEOUT_MS = 20000;
    var GAP = 2;
    var previewPx = 32;
    var emojiSet = "noto";
    var setChosen = false;
    var packs = [];
    var setOrder = ["noto", "tw"];
    var activePackId = "";
    var dragSetId = "";
    var customFiles = {};
    var customNative = 0;
    var packCache = {};
    var packScanToken = 0;
    var nodeFs = null;
    var nodeOs = null;
    var nodeRequire = null;
    try {
        if (typeof require === "function") nodeRequire = require;
        else if (typeof cep_node !== "undefined" && cep_node.require) nodeRequire = cep_node.require;
        if (nodeRequire) {
            nodeFs = nodeRequire("fs");
            nodeOs = nodeRequire("os");
        }
    } catch (eNode) {}
    var byName = {};
    var NOTO = {};
    (function () {
        var list = window.EMOJI_NOTO || [];
        var i;
        for (i = 0; i < list.length; i++) NOTO[list[i]] = 1;
    })();
    var lex = window.EMOJI_LEX || { tags: {}, syn: {} };

    var TONE_COLORS = ["#ffcc4d", "#f7d7b5", "#e0b48a", "#c68642", "#8d5524", "#4b2e1f"];
    var TONE_EN = ["", "light", "medium-light", "medium", "medium-dark", "dark"];

    var ERR = {
        nocomp: "Open a composition",
        nofile: "Emoji file not found",
        import: "After Effects cannot import this file",
        noproject: "No project is open",
        badid: "Unknown emoji",
        root: "The panel cannot see its folder",
        fail: "Could not insert"
    };

    // Category icons: Tabler Icons (MIT) and Lucide lightbulb (ISC). Stroke paths, thinner than the previous filled MDI set.
    var ICONS = {
        0: '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 10l.01 0"/><path d="M15 10l.01 0"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/>',
        1: '<path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/>',
        2: '<path d="M14.7 13.5c-1.1 -2 -1.441 -2.5 -2.7 -2.5c-1.259 0 -1.736 .755 -2.836 2.747c-.942 1.703 -2.846 1.845 -3.321 3.291c-.097 .265 -.145 .677 -.143 .962c0 1.176 .787 2 1.8 2c1.259 0 3 -1 4.5 -1s3.241 1 4.5 1c1.013 0 1.8 -.823 1.8 -2c0 -.285 -.049 -.697 -.146 -.962c-.475 -1.451 -2.512 -1.835 -3.454 -3.538z"/><path d="M20.188 8.082a1.039 1.039 0 0 0 -.406 -.082h-.015c-.735 .012 -1.56 .75 -1.993 1.866c-.519 1.335 -.28 2.7 .538 3.052c.129 .055 .267 .082 .406 .082c.739 0 1.575 -.742 2.011 -1.866c.516 -1.335 .273 -2.7 -.54 -3.052z"/><path d="M9.474 9c.055 0 .109 0 .163 -.011c.944 -.128 1.533 -1.346 1.32 -2.722c-.203 -1.297 -1.047 -2.267 -1.932 -2.267c-.055 0 -.109 0 -.163 .011c-.944 .128 -1.533 1.346 -1.32 2.722c.204 1.293 1.048 2.267 1.933 2.267z"/><path d="M16.456 6.733c.214 -1.376 -.375 -2.594 -1.32 -2.722a1.164 1.164 0 0 0 -.162 -.011c-.885 0 -1.728 .97 -1.93 2.267c-.214 1.376 .375 2.594 1.32 2.722c.054 .007 .108 .011 .162 .011c.885 0 1.73 -.974 1.93 -2.267z"/><path d="M5.69 12.918c.816 -.352 1.054 -1.719 .536 -3.052c-.436 -1.124 -1.271 -1.866 -2.009 -1.866c-.14 0 -.277 .027 -.407 .082c-.816 .352 -1.054 1.719 -.536 3.052c.436 1.124 1.271 1.866 2.009 1.866c.14 0 .277 -.027 .407 -.082z"/>',
        3: '<path d="M4 15h16a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4z"/><path d="M12 4c3.783 0 6.953 2.133 7.786 5h-15.572c.833 -2.867 4.003 -5 7.786 -5z"/><path d="M5 12h14"/>',
        4: '<path d="M7 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M17 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5"/>',
        5: '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55z"/><path d="M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45"/>',
        6: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
        7: '<path d="M5 9l14 0"/><path d="M5 15l14 0"/><path d="M11 4l-4 16"/><path d="M17 4l-4 16"/>',
        8: '<path d="M5 14h14l-4.5 -4.5l4.5 -4.5h-14v16"/>',
        fav: '<path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"/>'
    };

    var CATS = [
        { id: 0, name: "Smileys" },
        { id: 1, name: "People" },
        { id: 2, name: "Nature" },
        { id: 3, name: "Food" },
        { id: 4, name: "Places" },
        { id: 5, name: "Activities" },
        { id: 6, name: "Objects" },
        { id: 7, name: "Symbols" },
        { id: 8, name: "Flags" },
        { id: "fav", name: "Favorites" }
    ];

    var cs = new CSInterface();
    var $ = function (id) { return document.getElementById(id); };

    var qEl = $("q");
    var grid = $("grid");
    var spacer = $("spacer");
    var cells = $("cells");
    var emptyEl = $("empty");
    var statusEl = $("status");
    var scaleEl = $("scale");
    var durEl = $("dur");
    var durRow = $("durRow");
    var fullBtn = $("fullBtn");
    var fullLength = true;
    var catsEl = $("cats");
    var tonesEl = $("tones");

    var items = CATALOG.items;
    var byFile = {};
    var emojiIndex = {};
    var favs = {};
    var recent = [];
    var recentFitWait = false;

    var state = {
        tone: 0,
        cat: 0,
        mode: "cat",
        view: [],
        token: "",
        busy: false,
        paintKey: ""
    };

    function norm(s) {
        return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").replace(/^\s|\s$/g, "");
    }

    function stripFe0f(s) {
        return String(s || "").replace(/\uFE0F/g, "");
    }

    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
        });
    }

    function esUnicode(s) {
        var out = "";
        var i, c, ch;
        s = String(s || "");
        for (i = 0; i < s.length; i++) {
            ch = s.charAt(i);
            c = s.charCodeAt(i);
            if (ch === "\\") out += "\\\\";
            else if (ch === "\"") out += "\\\"";
            else if (c < 32) out += " ";
            else if (c < 128) out += ch;
            else out += "\\u" + ("0000" + c.toString(16)).slice(-4);
        }
        return out;
    }

    function b64utf8(s) {
        try { return btoa(unescape(encodeURIComponent(String(s || "")))); }
        catch (e) { return ""; }
    }

    function indexCatalog() {
        var i, it, k, e;
        for (i = 0; i < items.length; i++) {
            it = items[i];
            it.q = norm([it.n, it.r, it.g || "", (lex.tags && lex.tags[it.i]) || "", it.e, stripFe0f(it.e)].join(" "));
            byFile[it.i] = it;
            byName[packKey(it.n)] = it;
            rememberEmoji(it.e, it, 0);
            if (it.s) {
                for (k = 0; k < it.s.length; k++) {
                    if (it.s[k]) byFile[it.s[k]] = it;
                    e = it.se && it.se[k];
                    if (e) {
                        it.q += " " + e;
                        rememberEmoji(e, it, k + 1);
                    }
                }
            }
        }
    }

    function rememberEmoji(emoji, item, tone) {
        if (!emoji) return;
        emojiIndex[emoji] = { item: item, tone: tone };
        var bare = stripFe0f(emoji);
        if (bare && !emojiIndex[bare]) emojiIndex[bare] = { item: item, tone: tone };
    }

    function userDataRoot() {
        var base = "";
        try { base = cs.getSystemPath("userData"); } catch (e) {}
        base = String(base || "").replace(/\\/g, "/").replace(/\/+$/, "");
        if (!base && nodeOs) {
            try {
                var home = String(nodeOs.homedir() || "").replace(/\\/g, "/");
                if (home) {
                    base = (typeof process !== "undefined" && process.platform === "win32")
                        ? home + "/AppData/Roaming"
                        : home + "/Library/Application Support";
                }
            } catch (e2) {}
        }
        return base;
    }

    function storeDir() {
        var base = userDataRoot();
        return base ? base + "/ZwissKnife/data/emoji" : "";
    }

    function storeFile() {
        var dir = storeDir();
        return dir ? dir + "/panel.json" : "";
    }

    function readStoreText() {
        var p = storeFile();
        var r;
        if (!p) return "";
        if (nodeFs) {
            try { return nodeFs.readFileSync(p, "utf8"); } catch (e) {}
        }
        if (window.cep && window.cep.fs && window.cep.fs.readFile) {
            r = cepResult(window.cep.fs.readFile(p));
            if (r.err === 0 && r.data != null) return String(r.data);
        }
        return "";
    }

    function writeStoreText(text) {
        var dir = storeDir();
        var p = storeFile();
        var tmp, st, w;
        if (!p) return false;
        if (nodeFs) {
            try {
                if (!nodeFs.existsSync(dir)) nodeFs.mkdirSync(dir, { recursive: true });
                tmp = p + ".tmp";
                nodeFs.writeFileSync(tmp, text, "utf8");
                try { if (nodeFs.existsSync(p)) nodeFs.unlinkSync(p); } catch (eUn) {}
                nodeFs.renameSync(tmp, p);
                return true;
            } catch (e) {}
        }
        if (window.cep && window.cep.fs) {
            if (window.cep.fs.makedir) {
                st = cepResult(window.cep.fs.stat(dir));
                if (st.err !== 0) cepResult(window.cep.fs.makedir(dir));
            }
            if (window.cep.fs.writeFile) {
                w = cepResult(window.cep.fs.writeFile(p, text));
                return w.err === 0;
            }
        }
        return false;
    }

    function storeScore(s) {
        if (!s || typeof s !== "object") return 0;
        var n = 0;
        if (s.packs && s.packs.length) n += s.packs.length * 10;
        if (typeof s.pack === "string" && s.pack) n += 10;
        if (s.fav && s.fav.length) n += s.fav.length;
        if (s.recent && s.recent.length) n += 1;
        if (s.setChosen) n += 1;
        return n;
    }

    function loadStore() {
        var disk = null;
        var mem = null;
        var raw, s, pickDisk;
        try { disk = JSON.parse(readStoreText() || ""); } catch (e1) { disk = null; }
        try {
            raw = window.localStorage.getItem(STORE_KEY);
            if (raw) mem = JSON.parse(raw);
        } catch (e2) { mem = null; }
        pickDisk = storeScore(disk) >= storeScore(mem);
        s = pickDisk ? disk : mem;
        if (!s) return;
        try {
            if (typeof s.tone === "number") state.tone = Math.max(0, Math.min(5, s.tone | 0));
            if (s.cat !== undefined) state.cat = s.cat;
            if (s.typedSize && typeof s.scale === "number") scaleEl.value = String(clampPx(s.scale));
            if (typeof s.preview === "number") previewPx = clampPreview(s.preview);
            if (s.order && s.order.length) {
                setOrder = [];
                for (var oi = 0; oi < s.order.length; oi++) {
                    if (typeof s.order[oi] === "string" && s.order[oi]) setOrder.push(s.order[oi]);
                }
            }
            if (s.packs && s.packs.length) {
                var p, row;
                for (var pi = 0; pi < s.packs.length; pi++) {
                    row = s.packs[pi];
                    if (!row || typeof row.path !== "string" || !row.path) continue;
                    packs.push({
                        id: String(row.id || packKeyId(row.path)),
                        name: typeof row.name === "string" ? row.name : "",
                        path: row.path
                    });
                }
            } else if (typeof s.pack === "string" && s.pack) {
                packs.push({
                    id: packKeyId(s.pack),
                    name: typeof s.packName === "string" ? s.packName : "",
                    path: s.pack
                });
            }
            if (typeof s.full === "boolean") fullLength = s.full;
            else if (typeof s.dur === "number" && s.dur > 0) fullLength = false;
            if (typeof s.secs === "number") durEl.value = String(clampSecs(s.secs));
            else if (typeof s.dur === "number" && s.dur > 0) durEl.value = String(clampSecs(s.dur));
            if (s.fav && s.fav.length) {
                for (var i = 0; i < s.fav.length; i++) favs[s.fav[i]] = true;
            }
            if (s.recent && s.recent.length) recent = s.recent.slice(0, 48);
            if (typeof s.activePack === "string") activePackId = s.activePack;
            applyFirstSet();
            if (!pickDisk) saveStore();
        } catch (e) {}
    }

    function saveStore() {
        var fav = [];
        var k;
        normalizeOrder();
        for (k in favs) if (favs.hasOwnProperty(k) && favs[k]) fav.push(k);
        try {
            var raw = JSON.stringify({
                tone: state.tone,
                cat: state.cat,
                scale: currentPx(),
                typedSize: true,
                preview: previewPx,
                set: emojiSet,
                setChosen: setChosen,
                packs: packs,
                order: setOrder,
                activePack: activePackId,
                full: fullLength,
                secs: currentSecs(),
                dur: currentDur(),
                fav: fav,
                recent: recent
            });
            window.localStorage.setItem(STORE_KEY, raw);
            writeStoreText(raw);
        } catch (e) {}
    }

    function clampPreview(n) {
        n = parseInt(n, 10);
        if (isNaN(n)) n = 32;
        if (n < 20) n = 20;
        if (n > 72) n = 72;
        return n;
    }

    function applyPreview() {
        previewPx = clampPreview(previewPx);
        document.documentElement.style.setProperty("--cell", previewPx + "px");
        var out = $("zoomOut");
        var inn = $("zoomIn");
        if (out) out.disabled = previewPx <= 20;
        if (inn) inn.disabled = previewPx >= 72;
    }

    function stepPreview(delta) {
        previewPx = clampPreview(previewPx + delta);
        applyPreview();
        state.paintKey = "";
        paintRecent();
        paint();
        saveStore();
    }

    function clampPx(n) {
        n = parseInt(n, 10);
        if (isNaN(n)) n = 64;
        if (n < 8) n = 8;
        if (n > 1024) n = 1024;
        return n;
    }

    function currentPx() { return clampPx(scaleEl.value); }

    function clampSecs(n) {
        n = parseFloat(n);
        if (isNaN(n)) n = 1;
        if (n < 0.1) n = 0.1;
        if (n > 3600) n = 3600;
        return Math.round(n * 100) / 100;
    }

    function currentSecs() { return clampSecs(durEl.value); }

    function currentDur() { return fullLength ? 0 : currentSecs(); }

    function paintHold() {
        fullBtn.className = "switch" + (fullLength ? " on" : "");
        fullBtn.setAttribute("aria-pressed", fullLength ? "true" : "false");
        durRow.className = "hold" + (fullLength ? " dim" : "");
        durEl.disabled = fullLength;
        fitNum(durEl);
    }

    function fitNum(el) {
        var n;
        if (!el) return;
        n = String(el.value || "").length;
        if (n < 1) n = 1;
        el.size = n;
    }

    function commitDur() {
        durEl.value = String(currentSecs());
        fitNum(durEl);
        saveStore();
    }

    function commitSize() {
        scaleEl.value = String(currentPx());
        paintScale();
        saveStore();
    }

    function paintScale() {
        var n = currentPx();
        var down = $("scaleDown");
        var up = $("scaleUp");
        if (down) down.disabled = n <= 8;
        if (up) up.disabled = n >= 1024;
        var note = $("sizeNote");
        fitNum(scaleEl);
        if (note) note.hidden = parseInt(scaleEl.value, 10) !== nativeSize();
    }

    function stepSize(factor) {
        var next = clampPx(Math.round(currentPx() * factor));
        if (next === currentPx()) return;
        scaleEl.value = String(next);
        commitSize();
    }

    function nativeSize() {
        if (emojiSet === "custom" && customNative) return customNative;
        return PX;
    }

    var statusTimer = null;

    function setStatus(text, kind) {
        if (statusTimer) {
            clearTimeout(statusTimer);
            statusTimer = null;
        }
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function idleStatus() {
        setStatus("Click an emoji to place it in the center of the comp");
    }

    function noteStatus(text, kind) {
        setStatus(text, kind);
        statusTimer = setTimeout(function () {
            statusTimer = null;
            idleStatus();
        }, 2000);
    }

    function setConnected(on) {
        var dot = $("statusDot");
        if (!dot) return;
        dot.className = "dot" + (on ? " ok" : "");
        dot.title = on ? "Connected to After Effects" : "Not connected to After Effects";
    }

    function svgIcon(name) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
    }

    function buildChrome() {
        var html = [];
        var i, cat;
        for (i = 0; i < CATS.length; i++) {
            cat = CATS[i];
            html.push(
                '<button type="button" class="cat" data-cat="' + esc(cat.id) + '" data-tip="' + esc(cat.name) + '" aria-label="' + esc(cat.name) + '">' +
                svgIcon(cat.id) + "</button>"
            );
        }
        catsEl.innerHTML = html.join("");

        html = [];
        for (i = 0; i <= 5; i++) {
            html.push(
                '<button type="button" class="tone" data-tone="' + i + '" title="' +
                (i === 0 ? "Default" : TONE_EN[i]) +
                '" style="background:' + TONE_COLORS[i] + '"></button>'
            );
        }
        tonesEl.innerHTML = html.join("");
    }

    function markCats() {
        var buttons = catsEl.querySelectorAll(".cat");
        var i, on;
        for (i = 0; i < buttons.length; i++) {
            on = state.mode === "cat" && String(buttons[i].getAttribute("data-cat")) === String(state.cat);
            if (on) buttons[i].className = "cat on";
            else buttons[i].className = "cat";
        }
        var tones = tonesEl.querySelectorAll(".tone");
        for (i = 0; i < tones.length; i++) {
            tones[i].className = (parseInt(tones[i].getAttribute("data-tone"), 10) === state.tone) ? "tone on" : "tone";
        }
    }

    function resolveFile(item) {
        if (state.tone > 0 && item.s && item.s[state.tone - 1]) return item.s[state.tone - 1];
        return item.i;
    }

    function toneOf(item, file) {
        var i;
        if (!item.s) return 0;
        for (i = 0; i < item.s.length; i++) if (item.s[i] === file) return i + 1;
        return 0;
    }

    function emojiOf(item, file) {
        var tone = toneOf(item, file);
        if (tone && item.se && item.se[tone - 1]) return item.se[tone - 1];
        return item.e || "";
    }

    function layerName(item, file) {
        var base = item.n || "emoji";
        var tone = toneOf(item, file);
        if (tone) base += ", " + TONE_EN[tone];
        if (base.length > 64) base = base.slice(0, 64);
        return base;
    }

    function viewOf(item, file) {
        var f = file || resolveFile(item);
        return {
            base: item.i,
            file: f,
            name: layerName(item, f),
            label: layerName(item, f),
            emoji: emojiOf(item, f),
            fav: !!favs[item.i],
            path: (emojiSet === "custom" && customFiles[f]) ? customFiles[f] : ""
        };
    }

    function favItems() {
        var list = [];
        var i;
        for (i = 0; i < items.length; i++) if (favs[items[i].i]) {
            var favView = viewOf(items[i]);
            if (inCustomPack(favView.file)) list.push(favView);
        }
        if (emojiSet === "custom") {
            var extras = extraItems();
            for (i = 0; i < extras.length; i++) if (extras[i].fav) list.push(extras[i]);
        }
        return list;
    }

    function recentItems() {
        var list = [];
        var i, it, recentView;
        for (i = 0; i < recent.length; i++) {
            it = byFile[recent[i]];
            if (it) {
                recentView = viewOf(it, recent[i]);
                if (inCustomPack(recentView.file)) list.push(recentView);
                continue;
            }
            if (emojiSet === "custom" && customFiles[recent[i]]) list.push(extraView(recent[i]));
        }
        return list;
    }

    function altsOf(word) {
        var alt = lex.syn && lex.syn[word];
        return alt ? [word, alt] : [word];
    }

    function rank(it, q) {
        var n = norm(it.n);
        var r = norm(it.r);
        var alts = altsOf(q);
        var i, a;
        for (i = 0; i < alts.length; i++) {
            a = alts[i];
            if (n.indexOf(a) === 0 || r.indexOf(a) === 0) return 0;
        }
        for (i = 0; i < alts.length; i++) {
            a = alts[i];
            if (n.indexOf(a) !== -1 || r.indexOf(a) !== -1) return 1;
        }
        return 2;
    }

    function filterItems(raw) {
        var exact = emojiIndex[raw] || emojiIndex[stripFe0f(raw)];
        if (exact && raw.indexOf(" ") === -1) {
            state.tone = exact.tone || 0;
            var exactView = viewOf(exact.item);
            return inCustomPack(exactView.file) ? [exactView] : [];
        }
        var words = norm(raw).split(" ");
        var i, w, list = [], scored, j;
        if (!words[0]) return [];
        for (i = 0; i < items.length; i++) {
            var ok = true;
            for (w = 0; w < words.length; w++) {
                var alts = altsOf(words[w]);
                var hit = false;
                var a;
                for (a = 0; a < alts.length; a++) {
                    if (items[i].q.indexOf(alts[a]) !== -1) { hit = true; break; }
                }
                if (!hit) { ok = false; break; }
            }
            if (ok) list.push(items[i]);
        }
        scored = [];
        for (i = 0; i < list.length; i++) scored.push({ it: list[i], idx: i, r: rank(list[i], words[0]) });
        scored.sort(function (a, b) {
            if (a.r !== b.r) return a.r - b.r;
            return a.idx - b.idx;
        });
        list = [];
        for (j = 0; j < scored.length; j++) {
            var found = viewOf(scored[j].it);
            if (inCustomPack(found.file)) list.push(found);
        }
        if (emojiSet === "custom") {
            var extras = matchingExtras(raw);
            for (j = 0; j < extras.length; j++) list.push(extras[j]);
        }
        return list;
    }

    function emptyText() {
        if (state.mode === "search") return "Nothing found";
        if (state.cat === "fav") return "No favorites yet. Click the star on an emoji.";
        if (state.cat === "recent") return "Nothing yet. Click an emoji to place it in the comp.";
        return "This category is empty";
    }

    function recentSlots(row) {
        var gap = 2;
        var width = row.clientWidth;
        var n;
        if (width < previewPx) return 0;
        n = Math.floor((width + gap) / (previewPx + gap));
        return n < 1 ? 1 : n;
    }

    function paintRecent() {
        var box = $("recentBox");
        var row = $("recentRow");
        var list, html, i, v, n;
        if (!row) return;
        if (!(state.mode === "cat" && state.cat === 0)) {
            if (box) box.hidden = true;
            row.innerHTML = "";
            return;
        }
        list = recentItems();
        if (!list.length) {
            if (box) box.hidden = true;
            row.innerHTML = "";
            return;
        }
        if (box) box.hidden = false;
        n = recentSlots(row);
        if (!n) {
            if (!recentFitWait) {
                recentFitWait = true;
                requestAnimationFrame(function () {
                    recentFitWait = false;
                    paintRecent();
                });
            }
            return;
        }
        n = Math.min(list.length, n);
        html = [];
        for (i = 0; i < n; i++) {
            v = list[i];
            html.push(
                '<button type="button" class="cell" data-base="' + esc(v.base) + '" data-file="' + esc(v.file) +
                '" data-path="' + esc(v.path || "") + '" data-name="' + esc(v.name) + '" data-e="' + esc(v.emoji) + '" data-tip="' + esc(v.label) + '" aria-label="' + esc(v.label) + '">' +
                '<img alt="" draggable="false" src="' + thumbSrc(v.file) + '" /></button>'
            );
        }
        row.innerHTML = html.join("");
    }

    function showList(list, token, resetScroll) {
        state.view = list;
        state.token = token;
        state.paintKey = "";
        if (resetScroll) grid.scrollTop = 0;
        markCats();
        paintRecent();
        paint();
    }

    function showCategory(cat, resetScroll) {
        var list;
        state.mode = "cat";
        state.cat = cat;
        if (cat === "fav") list = favItems();
        else if (cat === "recent") list = recentItems();
        else {
            list = [];
            for (var i = 0; i < items.length; i++) {
                if (items[i].c !== cat) continue;
                var view = viewOf(items[i]);
                if (inCustomPack(view.file)) list.push(view);
            }
            if (emojiSet === "custom" && !list.length && packIsLoose()) list = extraItems();
        }
        showList(list, "c:" + cat + ":" + state.tone + ":" + recent.length + ":" + favCount(), resetScroll !== false);
        saveStore();
    }

    function favCount() {
        var n = 0;
        for (var k in favs) if (favs.hasOwnProperty(k) && favs[k]) n++;
        return n;
    }

    function applySearch() {
        var raw = qEl.value.replace(/^\s+|\s+$/g, "");
        if (!raw) {
        
    var EMOJI_PACK_URL = "https://github.com/almeki/ZwissKnife/releases/download/v1.1.0/ZwissKnife-Emoji-Assets-v1.1.0.zip";
    var emojiDownloading = false;

    function emojiAssetsDir() {
        var root = extensionPath();
        return root ? root.replace(/[\/]+$/, "") + "/assets" : "";
    }

    function hasBuiltInEmojiAssets() {
        if (!nodeFs) return true;
        var dir = emojiAssetsDir();
        if (!dir) return true;
        try {
            return nodeFs.existsSync(dir + "/noto/thumb/1f600.png") || nodeFs.existsSync(dir + "/thumb/1f600.png");
        } catch (e) {
            return true;
        }
    }

    function downloadWithRedirects(url, destFile, onProgress, onDone, redirects) {
        var https = nodeRequire("https");
        var http = nodeRequire("http");
        var mod = url.indexOf("https://") === 0 ? https : http;
        var req = mod.get(url, { headers: { "User-Agent": "ZwissKnife/1.1.0" } }, function (res) {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                if ((redirects || 0) >= 8) { onDone(new Error("Too many redirects")); return; }
                downloadWithRedirects(res.headers.location, destFile, onProgress, onDone, (redirects || 0) + 1);
                return;
            }
            if (res.statusCode !== 200) {
                res.resume();
                onDone(new Error("HTTP " + res.statusCode));
                return;
            }
            var total = parseInt(res.headers["content-length"] || "0", 10) || 0;
            var got = 0;
            var out = nodeFs.createWriteStream(destFile);
            res.on("data", function (chunk) {
                got += chunk.length;
                if (onProgress) onProgress(got, total);
            });
            res.pipe(out);
            out.on("finish", function () { out.close(function () { onDone(null); }); });
            out.on("error", function (err) { onDone(err); });
        });
        req.on("error", function (err) { onDone(err); });
    }

    function extractZip(zipFile, destDir, onDone) {
        var cp = nodeRequire("child_process");
        var isWin = nodeOs && nodeOs.platform && nodeOs.platform() === "win32";
        if (isWin) {
            cp.execFile("powershell.exe", [
                "-NoProfile", "-Command",
                "Expand-Archive -LiteralPath '" + zipFile.replace(/'/g, "''") + "' -DestinationPath '" + destDir.replace(/'/g, "''") + "' -Force"
            ], { windowsHide: true }, onDone);
        } else {
            cp.execFile("/usr/bin/unzip", ["-oq", zipFile, "-d", destDir], onDone);
        }
    }

    function showAssetInstallBanner() {
        if (hasBuiltInEmojiAssets()) return;
        var existing = document.getElementById("zkEmojiPackBanner");
        if (existing) return;
        var banner = document.createElement("div");
        banner.id = "zkEmojiPackBanner";
        banner.style.cssText = "margin:8px;padding:12px;border-radius:8px;background:#232326;border:1px solid #38383d;color:#e5e5e7;font-size:12px;line-height:1.45;";
        banner.innerHTML =
            '<div style="font-weight:600;margin-bottom:4px;">Emoji Pack Not Installed</div>' +
            '<div style="color:#a1a1aa;margin-bottom:10px;">Download Google Noto + Twemoji PNGs (~105 MB, one-time download from GitHub Releases). Runs 100% offline afterward. Custom PNG packs already work without downloading.</div>' +
            '<button type="button" id="zkEmojiPackBtn" style="background:#3b82f6;color:#fff;border:0;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;">Download Emoji Pack</button>' +
            '<span id="zkEmojiPackNote" style="margin-left:8px;color:#a1a1aa;font-size:11px;"></span>';
        var gridWrap = document.getElementById("grid") || document.body;
        if (gridWrap.parentNode) gridWrap.parentNode.insertBefore(banner, gridWrap);
        var btn = document.getElementById("zkEmojiPackBtn");
        var note = document.getElementById("zkEmojiPackNote");
        btn.addEventListener("click", function () {
            if (emojiDownloading || !nodeRequire || !nodeFs || !nodeOs) return;
            emojiDownloading = true;
            btn.disabled = true;
            btn.textContent = "Downloading...";
            var assetsDir = emojiAssetsDir();
            var tmpZip = nodeOs.tmpdir().replace(/[\/]+$/, "") + "/ZwissKnife-Emoji-Assets-v1.1.0.zip";
            try { nodeFs.mkdirSync(assetsDir, { recursive: true }); } catch (eMk) {}
            downloadWithRedirects(EMOJI_PACK_URL, tmpZip, function (got, total) {
                var mb = (got / 1048576).toFixed(1);
                var tot = total ? " / " + (total / 1048576).toFixed(0) + " MB" : " MB";
                note.textContent = mb + tot;
            }, function (err) {
                if (err) {
                    emojiDownloading = false;
                    btn.disabled = false;
                    btn.textContent = "Retry Download";
                    note.textContent = "Failed: " + (err.message || String(err));
                    return;
                }
                btn.textContent = "Extracting...";
                note.textContent = "Unpacking PNGs...";
                extractZip(tmpZip, assetsDir, function (exErr) {
                    try { nodeFs.unlinkSync(tmpZip); } catch (eRm) {}
                    emojiDownloading = false;
                    if (exErr) {
                        btn.disabled = false;
                        btn.textContent = "Retry Download";
                        note.textContent = "Extract failed: " + (exErr.message || String(exErr));
                        return;
                    }
                    if (banner.parentNode) banner.parentNode.removeChild(banner);
                    showCategory(state.cat, true);
                    setStatus("Emoji pack installed (Noto + Twemoji)");
                });
            }, 0);
        });
    }

    showCategory(state.cat, true);
    showAssetInstallBanner();
            return;
        }
        state.mode = "search";
        showList(filterItems(raw), "s:" + norm(raw) + ":" + state.tone, true);
        saveStore();
    }

    function paint() {
        var list = state.view;
        var width = grid.clientWidth || 240;
        var cell = previewPx;
        var cols = Math.max(1, Math.floor((width - 8 + GAP) / (cell + GAP)));
        var rowH = cell + GAP;
        var rows = Math.ceil(list.length / cols);
        spacer.style.height = rows ? (rows * rowH) + "px" : "0px";

        if (!list.length) {
            cells.innerHTML = "";
            emptyEl.hidden = false;
            emptyEl.textContent = emptyText();
            state.paintKey = "empty:" + state.token;
            return;
        }
        emptyEl.hidden = true;

        var scroll = grid.scrollTop;
        var viewH = grid.clientHeight || 400;
        var firstRow = Math.floor(scroll / rowH);
        var viewRows = Math.ceil(viewH / rowH) + 1;
        var start = Math.max(0, firstRow - 6);
        var end = Math.min(rows, firstRow + viewRows + 6);
        var key = start + ":" + end + ":" + cols + ":" + cell + ":" + emojiSet + ":" + state.token;
        if (key === state.paintKey) return;
        state.paintKey = key;

        var html = [];
        var i, v;
        cells.style.top = (start * rowH) + "px";
        for (i = start * cols; i < end * cols && i < list.length; i++) {
            v = list[i];
            html.push(
                '<button type="button" class="cell" data-base="' + esc(v.base) + '" data-file="' + esc(v.file) +
                '" data-path="' + esc(v.path || "") + '" data-name="' + esc(v.name) + '" data-e="' + esc(v.emoji) + '" data-tip="' + esc(v.label) + '" aria-label="' + esc(v.label) + '">' +
                '<img alt="" draggable="false" src="' + thumbSrc(v.file) + '" />' +
                '<span class="star' + (v.fav ? " on" : "") + '" data-star="1" title="Favorite">' +
                svgIcon("fav") + "</span></button>"
            );
        }
        cells.innerHTML = html.join("");
    }

    function thumbSrc(file) {
        if (emojiSet === "custom") {
            if (!customFiles[file]) return "";
            return esc(fileUrl(customFiles[file]));
        }
        if (emojiSet === "noto" && NOTO[file]) return "../assets/noto/thumb/" + esc(file) + ".png";
        return "../assets/thumb/" + esc(file) + ".png";
    }

    function inCustomPack(file) {
        return emojiSet !== "custom" || !!customFiles[file];
    }

    function packIsLoose() {
        var k;
        for (k in customFiles) {
            if (customFiles.hasOwnProperty(k) && byFile[k]) return false;
        }
        return true;
    }

    function extraView(id) {
        var path = customFiles[id] || "";
        var name = packBase(path).replace(/\.png$/i, "");
        return {
            base: id,
            file: id,
            name: name || "icon",
            label: name || "icon",
            emoji: "",
            fav: !!favs[id],
            path: path
        };
    }

    function extraItems() {
        var list = [];
        var id;
        for (id in customFiles) {
            if (!customFiles.hasOwnProperty(id) || byFile[id]) continue;
            list.push(extraView(id));
        }
        list.sort(function (a, b) {
            var an = a.name.toLowerCase();
            var bn = b.name.toLowerCase();
            if (an < bn) return -1;
            if (an > bn) return 1;
            return 0;
        });
        return list;
    }

    function matchingExtras(raw) {
        var q = packKey(raw);
        var extras = extraItems();
        var out = [];
        var i;
        if (!q) return out;
        for (i = 0; i < extras.length; i++) {
            if (packKey(extras[i].name).indexOf(q) !== -1) out.push(extras[i]);
        }
        return out;
    }

    function normalizeOrder() {
        var known = { noto: true, tw: true };
        var seen = {};
        var next = [];
        var i, id;
        for (i = 0; i < packs.length; i++) known[packs[i].id] = true;
        for (i = 0; i < setOrder.length; i++) {
            id = setOrder[i];
            if (!known[id] || seen[id]) continue;
            seen[id] = true;
            next.push(id);
        }
        if (!seen.noto) next.push("noto");
        if (!seen.tw) next.push("tw");
        for (i = 0; i < packs.length; i++) {
            if (!seen[packs[i].id]) next.push(packs[i].id);
        }
        setOrder = next;
    }

    function applyFirstSet() {
        var id;
        normalizeOrder();
        id = setOrder[0] || "noto";
        if (id === "tw") {
            emojiSet = "tw";
            activePackId = "";
            setChosen = true;
        } else if (findPack(id)) {
            emojiSet = "custom";
            activePackId = id;
            setChosen = true;
        } else {
            emojiSet = "noto";
            activePackId = "";
            setChosen = true;
        }
    }

    function clearDropMarks() {
        var nodes = document.querySelectorAll(".set.drop-before");
        var i;
        for (i = 0; i < nodes.length; i++) nodes[i].className = nodes[i].className.replace(/\s*drop-before/g, "");
    }

    function markDrop(id) {
        var nodes, i, btn;
        clearDropMarks();
        if (!id) return;
        nodes = document.querySelectorAll("[data-set]");
        for (i = 0; i < nodes.length; i++) {
            btn = nodes[i];
            if (btn.getAttribute("data-set") === id) btn.className += " drop-before";
        }
    }

    function dropTargetId(btn, ev) {
        var id, rect, i;
        if (!btn) return "";
        id = btn.getAttribute("data-set");
        rect = btn.getBoundingClientRect();
        if (ev.clientX <= rect.left + rect.width / 2) return id;
        for (i = 0; i < setOrder.length; i++) {
            if (setOrder[i] === id) return setOrder[i + 1] || "";
        }
        return "";
    }

    function reorderSet(dragId, beforeId) {
        var next = [];
        var i, id, placed;
        if (!dragId || dragId === beforeId) return;
        placed = false;
        for (i = 0; i < setOrder.length; i++) {
            id = setOrder[i];
            if (id === dragId) continue;
            if (beforeId && id === beforeId) {
                next.push(dragId);
                placed = true;
            }
            next.push(id);
        }
        if (!placed) next.push(dragId);
        setOrder = next;
        normalizeOrder();
        saveStore();
        paintSet();
    }

    function paintSet() {
        var host = $("packSets");
        var i, id, pack, on, html, label, full, title;
        normalizeOrder();
        if (!host) return;
        html = [];
        for (i = 0; i < setOrder.length; i++) {
            id = setOrder[i];
            if (id === "noto" || id === "tw") {
                on = emojiSet === id;
                label = id === "tw" ? "Twemoji" : "Google";
                title = label + ". Drag to change order. The first one opens by default.";
                html.push(
                    '<button type="button" draggable="true" class="set' + (on ? " on" : "") + '" data-set="' + id + '" title="' + esc(title) + '">' +
                    esc(label) + "</button>"
                );
                continue;
            }
            pack = findPack(id);
            if (!pack) continue;
            on = emojiSet === "custom" && pack.id === activePackId;
            label = shortPack(pack.name || packBase(pack.path));
            full = pack.name || packBase(pack.path);
            title = full + ". Drag to change order. Double-click to rename. The first one opens by default.";
            html.push('<span class="pack-item">');
            html.push(
                '<button type="button" draggable="true" class="set' + (on ? " on" : "") + '" data-set="' + esc(pack.id) + '" data-pack="' + esc(pack.id) + '" title="' + esc(title) + '">' +
                '<span class="pack-label">' + esc(label) + "</span></button>"
            );
            html.push(
                '<span class="pack-x" data-pack-x="' + esc(pack.id) + '" title="Remove this pack" role="button">' +
                '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5"/></svg></span>'
            );
            html.push("</span>");
        }
        host.innerHTML = html.join("");
    }

    function chooseSet(name) {
        if (name === "tw") emojiSet = "tw";
        else emojiSet = "noto";
        setChosen = true;
        paintSet();
        paintScale();
        if (qEl.value.replace(/\s/g, "") && state.mode === "search") applySearch();
        else showCategory(state.cat, false);
        idleStatus();
    }

    function closest(el, sel) {
        while (el && el !== cells.parentNode) {
            if (el.matches && el.matches(sel)) return el;
            el = el.parentNode;
        }
        return null;
    }

    function toggleFav(base) {
        var i;
        if (favs[base]) delete favs[base];
        else favs[base] = true;
        saveStore();
        if (state.mode === "cat" && state.cat === "fav") {
            showCategory("fav", false);
            return;
        }
        for (i = 0; i < state.view.length; i++) {
            if (state.view[i].base === base) state.view[i].fav = !!favs[base];
        }
        state.paintKey = "";
        paint();
    }

    function copyEmoji(ch) {
        var ta = document.createElement("textarea");
        var ok = false;
        ta.value = ch;
        document.body.appendChild(ta);
        ta.select();
        try { ok = document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta);
        setStatus(ok ? "Copied " + ch : "Could not copy", ok ? "ok" : "err");
    }

    function rememberRecent(file) {
        var next = [];
        var i;
        next.push(file);
        for (i = 0; i < recent.length; i++) if (recent[i] !== file) next.push(recent[i]);
        recent = next.slice(0, 48);
        saveStore();
    }

    function clearRecent() {
        if (!recent.length) return;
        recent = [];
        saveStore();
        if (state.mode === "cat" && state.cat === "recent") {
            showCategory("recent", false);
        } else {
            paintRecent();
        }
        setStatus("History cleared", "ok");
    }

    function esString(s) {
        return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
    }

    function extensionPath() {
        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (e) { ext = ""; }
        ext = String(ext || "").replace(/\\/g, "/").replace(/\/+$/, "");
        return ext;
    }

    function hostPath() {
        var ext = extensionPath();
        return ext ? ext + "/host/index.jsx" : "";
    }

    var hostReady = false;
    var hostWait = [];

    function ensureHost(done) {
        if (hostReady) {
            done();
            return;
        }
        hostWait.push(done);
        if (hostWait.length > 1) return;

        function finish(ok) {
            hostReady = true;
            setConnected(!!ok);
            var queued = hostWait;
            hostWait = [];
            var i;
            for (i = 0; i < queued.length; i++) queued[i]();
        }

        function confirm() {
            cs.evalScript('typeof eaPing === "function" ? eaPing() : "missing"', function (res) {
                finish(String(res) === "7");
            });
        }

        cs.evalScript('typeof eaPing === "function" ? eaPing() : "missing"', function (res) {
            if (String(res) === "7") {
                finish(true);
                return;
            }
            var jsx = hostPath();
            if (!jsx) {
                finish(false);
                return;
            }
            cs.evalScript('$.evalFile("' + esString(jsx) + '")', confirm);
        });
    }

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

    function guarded(body) {
        return "typeof eaInsert === 'function' ? " + body + " : 'missing'";
    }

    function writePackNote(filePath, label) {
        var note = "/tmp/emojialm-insert.txt";
        var body = String(filePath || "").replace(/[\r\n]/g, "") + "\n" + String(label || "").replace(/[\r\n]/g, " ");
        var enc, raw, res;
        try {
            if (nodeFs) {
                nodeFs.writeFileSync(note, body, "utf8");
                return note;
            }
        } catch (e1) {}
        try {
            if (window.cep && window.cep.fs && window.cep.fs.writeFile) {
                enc = (window.cep.encoding && window.cep.encoding.UTF8) || "UTF8";
                raw = window.cep.fs.writeFile(note, body, enc);
                res = cepResult(raw);
                if (!res.err) return note;
            }
        } catch (e2) {}
        return "";
    }

    function fileLabel(p) {
        return packBase(p).replace(/\.png$/i, "") || "icon";
    }

    function insert(file, name, path) {
        var custom, note, jsx, run;
        if (state.busy) {
            setStatus("Wait, still inserting…");
            return;
        }
        custom = path || (emojiSet === "custom" && customFiles[file]) || "";
        if (emojiSet === "custom" && !custom) {
            setStatus(ERR.nofile, "err");
            return;
        }
        if (!custom && !/^[0-9a-f]+(-[0-9a-f]+)*$/.test(file)) {
            setStatus(ERR.badid, "err");
            return;
        }
        if (custom) name = fileLabel(custom);
        state.busy = true;
        setStatus("Inserting…");
        ensureHost(function () {
        var script;
        if (custom) {
            note = writePackNote(custom, name);
            if (!note) {
                state.busy = false;
                setStatus(ERR.nofile, "err");
                return;
            }
            run = 'eaInsertPack("' + esString(note) + '",' + currentPx() + "," + currentDur() + ")";
            jsx = hostPath();
            script = guarded(run);
            if (jsx) {
                cs.evalScript('$.evalFile("' + esString(jsx) + '")', function () {
                    hostCall(script, finishInsert);
                });
                return;
            }
        } else {
            script = guarded(
                'eaInsert("' + file + '","' + esUnicode(name) + '",' + currentPx() + "," + currentDur() + ',"' + esString(extensionPath()) + '","' + (emojiSet === "noto" ? "noto" : "tw") + '","")'
            );
        }
        hostCall(script, finishInsert);
        function finishInsert(res) {
            state.busy = false;
            if (res === "ok" || res.indexOf("ok|") === 0) {
                setConnected(true);
                rememberRecent(file);
                noteStatus("In the comp: " + (res.indexOf("ok|") === 0 ? res.substring(3) : name), "ok");
                paintRecent();
                return;
            }
            if (res === "timeout") {
                setConnected(false);
                setStatus("After Effects is busy — try again", "err");
                return;
            }
            if (res.indexOf("err|") === 0) {
                setConnected(true);
                var parts = res.split("|");
                var msg = ERR[parts[1]] || ERR.fail;
                if (parts.length > 2 && parts[2]) msg += " — " + parts.slice(2).join("|");
                setStatus(msg, "err");
                return;
            }
            setConnected(false);
            setStatus(res ? String(res).replace(/^\s+|\s+$/g, "").slice(0, 180) : "No response from After Effects", "err");
        }
        });
    }

    function poll() {
        if (state.busy) return;
        hostCall("typeof eaStatus === 'function' ? eaStatus() : 'missing'", function (res) {
            if (res.indexOf("ok|") === 0 || res === "err|nocomp") {
                setConnected(true);
            } else if (res === "timeout") {
                setConnected(false);
            } else {
                setConnected(false);
            }
        });
    }

    function reloadPanel() {
        var btn = $("panelReload");
        if (!btn || btn.disabled) return;
        btn.disabled = true;
        setStatus("Reloading…");
        var done = false;
        function finish() {
            if (done) return;
            done = true;
            try { window.location.reload(); } catch (e) {
                btn.disabled = false;
                setStatus("Could not reload the panel", "err");
            }
        }
        var jsx = hostPath();
        if (jsx) cs.evalScript('$.evalFile("' + esString(jsx) + '")', finish);
        else finish();
        setTimeout(finish, 1200);
    }

    function validCat(cat) {
        if (cat === "fav") return cat;
        var n = parseInt(cat, 10);
        if (n >= 0 && n <= 8) return n;
        return 0;
    }

    var TONE_SUFFIX = [
        ["medium light skin tone", 2],
        ["medium dark skin tone", 4],
        ["light skin tone", 1],
        ["medium skin tone", 3],
        ["dark skin tone", 5]
    ];

    function packKey(s) {
        return String(s || "").toLowerCase()
            .replace(/ё/g, "е")
            .replace(/[àáâãäå]/g, "a")
            .replace(/æ/g, "ae")
            .replace(/ç/g, "c")
            .replace(/[èéêë]/g, "e")
            .replace(/[ìíîï]/g, "i")
            .replace(/ñ/g, "n")
            .replace(/[òóôõöø]/g, "o")
            .replace(/œ/g, "oe")
            .replace(/[ùúûü]/g, "u")
            .replace(/[ýÿ]/g, "y")
            .replace(/ß/g, "ss")
            .replace(/[_-]+/g, " ")
            .replace(/[^a-z0-9 ]+/g, " ")
            .replace(/\s+/g, " ")
            .replace(/^\s|\s$/g, "");
    }

    function splitTone(key) {
        var i, suf;
        for (i = 0; i < TONE_SUFFIX.length; i++) {
            suf = TONE_SUFFIX[i][0];
            if (key.length > suf.length + 1 && key.slice(-(suf.length)) === suf && key.charAt(key.length - suf.length - 1) === " ") {
                return { base: key.slice(0, key.length - suf.length - 1), tone: TONE_SUFFIX[i][1] };
            }
        }
        return { base: key, tone: 0 };
    }

    function customCount() {
        var n = 0;
        var k;
        for (k in customFiles) if (customFiles.hasOwnProperty(k)) n++;
        return n;
    }

    function packBase(p) {
        p = String(p || "").replace(/\\/g, "/").replace(/\/+$/, "");
        var i = p.lastIndexOf("/");
        return i >= 0 ? p.slice(i + 1) : p;
    }

    function fileUrl(p) {
        var parts = String(p || "").replace(/\\/g, "/").split("/");
        var i;
        for (i = 0; i < parts.length; i++) {
            if (parts[i]) parts[i] = encodeURIComponent(parts[i]);
        }
        p = parts.join("/");
        if (p.charAt(0) !== "/") p = "/" + p;
        return "file://" + p;
    }

    function hasCepFs() {
        return !!(window.cep && window.cep.fs);
    }

    function cepResult(raw) {
        if (raw == null) return { err: 1, data: null };
        var r = raw;
        if (typeof r === "string") {
            try { r = JSON.parse(r); } catch (e) { return { err: 1, data: null }; }
        }
        var data = r.data;
        if (typeof data === "string") {
            try { data = JSON.parse(data); } catch (e2) {}
        }
        return { err: r.err, data: data };
    }

    function cepFlag(v, data) {
        if (typeof v === "function") {
            try { v = v.call(data); } catch (e) { return false; }
        }
        if (v === true || v === 1) return true;
        if (typeof v === "string") {
            var s = v.toLowerCase();
            return s === "true" || s === "1";
        }
        return false;
    }

    function cepIsDir(data) {
        if (!data) return false;
        var v = data.isDirectory != null ? data.isDirectory : data.isDir;
        return cepFlag(v, data);
    }

    function cepIsFile(data) {
        if (!data) return false;
        return cepFlag(data.isFile, data);
    }

    function joinPath(a, b) {
        var sep = String(a).indexOf("\\") >= 0 && String(a).indexOf("/") < 0 ? "\\" : "/";
        return String(a || "").replace(/[\\\/]+$/, "") + sep + b;
    }

    function asNames(data) {
        var out = [];
        var i, item;
        if (data == null) return out;
        if (typeof data === "string") {
            try { data = JSON.parse(data); } catch (e) { return data ? [data] : out; }
        }
        if (typeof data === "string") return [data];
        if (!data.length && data.length !== 0) return out;
        for (i = 0; i < data.length; i++) {
            item = data[i];
            if (item == null) continue;
            if (typeof item !== "string") item = item.name || item.fileName || "";
            if (item) out.push(String(item));
        }
        return out;
    }

    function listDir(dir) {
        if (nodeFs) {
            try { return asNames(nodeFs.readdirSync(dir)); } catch (e) { return []; }
        }
        if (!hasCepFs()) return [];
        var r = cepResult(window.cep.fs.readdir(dir));
        if (r.err !== 0) return [];
        return asNames(r.data);
    }

    function dirExists(p) {
        if (!p) return false;
        if (nodeFs) {
            try { return nodeFs.statSync(p).isDirectory(); } catch (e) { return false; }
        }
        if (!hasCepFs()) return false;
        var st = cepResult(window.cep.fs.stat(p));
        if (st.err === 0 && cepIsDir(st.data)) return true;
        if (st.err === 0 && cepIsFile(st.data)) return false;
        var r = cepResult(window.cep.fs.readdir(p));
        return r.err === 0;
    }

    function pngWidth(p) {
        try {
            if (nodeFs) {
                var buf = nodeFs.readFileSync(p);
                if (!buf || buf.length < 24) return 0;
                if (buf.toString("ascii", 12, 16) !== "IHDR") return 0;
                var w = buf.readUInt32BE(16);
                if (w < 8 || w > 4096) return 0;
                return w;
            }
            var enc = (window.cep && window.cep.encoding && window.cep.encoding.Base64) || "Base64";
            var res = cepResult(window.cep.fs.readFile(p, enc));
            if (res.err || !res.data) return 0;
            var raw = atob(String(res.data).slice(0, 80));
            if (raw.length < 24 || raw.substring(12, 16) !== "IHDR") return 0;
            w = (raw.charCodeAt(16) << 24) | (raw.charCodeAt(17) << 16) | (raw.charCodeAt(18) << 8) | raw.charCodeAt(19);
            if (w < 8 || w > 4096) return 0;
            return w;
        } catch (e) { return 0; }
    }

    function idOfStem(stem) {
        var s = String(stem || "").toLowerCase().replace(/^emoji_u/, "").replace(/^u(?=[0-9a-f])/, "").replace(/_/g, "-");
        s = s.replace(/-fe0f(?!-200d)/g, "");
        if (/^[0-9a-f]+(-[0-9a-f]+)*$/.test(s) && byFile[s]) return s;
        return "";
    }

    function indexPackFiles(paths) {
        var files = {};
        var native = 0;
        var count = 0;
        var i, path, stem, id, parts, item, dot, first;
        first = "";
        for (i = 0; i < paths.length; i++) {
            path = paths[i];
            stem = packBase(path);
            dot = stem.lastIndexOf(".");
            if (dot > 0) stem = stem.slice(0, dot);
            id = idOfStem(stem);
            if (!id) {
                parts = splitTone(packKey(stem));
                item = byName[parts.base];
                if (!item && parts.base) {
                    var cut = parts.base.replace(/ \d+$/, "");
                    if (cut && cut !== parts.base) item = byName[cut];
                }
                if (item) {
                    id = item.i;
                    if (parts.tone && item.s && item.s[parts.tone - 1]) id = item.s[parts.tone - 1];
                }
            }
            if (!id) id = "c" + packKeyId(path);
            if (files[id]) continue;
            files[id] = path;
            count++;
            if (!first) first = path;
        }
        if (first) native = pngWidth(first);
        return { files: files, native: native, count: count };
    }

    function scanPack(dir, done) {
        var files = [];
        var queue = [dir];
        var seen = {};
        function step() {
            var n = 0;
            var cur, names, i, name, full;
            while (queue.length && n < 30 && files.length < 20000) {
                n++;
                cur = queue.shift();
                if (seen[cur]) continue;
                seen[cur] = true;
                names = listDir(cur);
                for (i = 0; i < names.length; i++) {
                    name = names[i];
                    if (!name || name.charAt(0) === ".") continue;
                    full = joinPath(cur, name);
                    if (/\.png$/i.test(name)) {
                        files.push(full);
                        continue;
                    }
                    if (dirExists(full)) {
                        if (queue.length < 5000) queue.push(full);
                    }
                }
            }
            if (queue.length && files.length < 20000) setTimeout(step, 0);
            else done(indexPackFiles(files));
        }
        if (!dir || !dirExists(dir)) {
            done({ files: {}, native: 0, count: 0 });
            return;
        }
        step();
    }

    function pickFolder(callback) {
        if (!hasCepFs() || typeof window.cep.fs.showOpenDialog !== "function") {
            setStatus("Can't choose a folder here", "err");
            callback("");
            return;
        }
        var result = cepResult(window.cep.fs.showOpenDialog(false, true, "Emoji — PNG folder", (activePack() && activePack().path) || "", []));
        var path = "";
        if (result.err === 0 && result.data) {
            if (typeof result.data === "string") path = result.data;
            else if (result.data.length) path = result.data[0];
        }
        path = String(path || "").replace(/^file:\/\//, "");
        if (/^\/[A-Za-z]:\//.test(path)) path = path.slice(1);
        try { path = decodeURIComponent(path); } catch (e) {}
        callback(path);
    }

    function packKeyId(path) {
        var s = normPath(path);
        var h = 0;
        var i;
        for (i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
        return "p" + h.toString(36);
    }

    function normPath(p) {
        return String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    }

    function findPack(id) {
        var i;
        for (i = 0; i < packs.length; i++) if (packs[i].id === id) return packs[i];
        return null;
    }

    function findPackByPath(path) {
        var want = normPath(path);
        var i;
        for (i = 0; i < packs.length; i++) if (normPath(packs[i].path) === want) return packs[i];
        return null;
    }

    function activePack() {
        return findPack(activePackId);
    }

    function shortPack(name) {
        name = String(name || "Pack");
        if (name.length > 14) name = name.slice(0, 13) + "…";
        return name;
    }

    function rememberPackScan(id, result) {
        packCache[id] = { files: result.files, native: result.native };
    }

    function packStats(files) {
        var matched = 0;
        var extra = 0;
        var k;
        for (k in files) {
            if (!files.hasOwnProperty(k)) continue;
            if (byFile[k]) matched++;
            else extra++;
        }
        return { matched: matched, extra: extra };
    }

    function showPack(id, result) {
        var stats;
        customFiles = result.files;
        customNative = result.native;
        activePackId = id;
        emojiSet = "custom";
        setChosen = true;
        paintSet();
        paintScale();
        if (qEl.value.replace(/\s/g, "") && state.mode === "search") applySearch();
        else showCategory(state.cat, true);
        stats = packStats(customFiles);
        if (stats.matched && stats.extra) setStatus(stats.matched + " emoji, " + stats.extra + " other icons", "ok");
        else if (stats.matched) setStatus(stats.matched + " icons from this pack", "ok");
        else if (stats.extra) setStatus(stats.extra + " icons from this pack", "ok");
        else idleStatus();
    }

    function removePack(id) {
        var next = [];
        var i;
        for (i = 0; i < packs.length; i++) if (packs[i].id !== id) next.push(packs[i]);
        packs = next;
        delete packCache[id];
        var orderNext = [];
        for (i = 0; i < setOrder.length; i++) if (setOrder[i] !== id) orderNext.push(setOrder[i]);
        setOrder = orderNext;
        normalizeOrder();
        if (activePackId === id) {
            customFiles = {};
            customNative = 0;
            activePackId = "";
            emojiSet = "noto";
            applyFirstSet();
        }
        paintSet();
        paintScale();
        if (emojiSet === "custom" && activePack()) {
            selectPack(activePackId);
            return;
        }
        if (qEl.value.replace(/\s/g, "") && state.mode === "search") applySearch();
        else showCategory(state.cat, false);
        idleStatus();
    }

    function renamePack(id) {
        var pack = findPack(id);
        var next;
        if (!pack) return;
        next = window.prompt("Pack name", pack.name || packBase(pack.path));
        if (next == null) return;
        next = String(next).replace(/^\s+|\s+$/g, "");
        if (next.length > 24) next = next.slice(0, 24);
        pack.name = next === packBase(pack.path) ? "" : next;
        paintSet();
        saveStore();
    }

    function selectPack(id) {
        var pack = findPack(id);
        var cached;
        var token;
        if (!pack) return;
        token = ++packScanToken;
        cached = packCache[id];
        if (cached) {
            showPack(id, { files: cached.files, native: cached.native });
            return;
        }
        setStatus("Reading pack…");
        scanPack(pack.path, function (result) {
            if (token !== packScanToken || !findPack(id)) return;
            if (!result.count) {
                setStatus("No PNG files in that folder", "err");
                paintSet();
                return;
            }
            rememberPackScan(id, result);
            showPack(id, result);
        });
    }

    function usePack(path) {
        var existing;
        var token;
        if (!path) return;
        existing = findPackByPath(path);
        if (existing) {
            selectPack(existing.id);
            return;
        }
        token = ++packScanToken;
        setStatus("Reading pack…");
        scanPack(path, function (result) {
            var pack;
            if (token !== packScanToken) return;
            if (!result.count) {
                setStatus("No PNG files in that folder", "err");
                return;
            }
            existing = findPackByPath(path);
            pack = existing || { id: packKeyId(path), name: "", path: path };
            if (!existing) {
                packs.push(pack);
                setOrder.push(pack.id);
            }
            rememberPackScan(pack.id, result);
            showPack(pack.id, result);
        });
    }

    indexCatalog();
    loadStore();
    applyFirstSet();
    state.cat = validCat(state.cat);
    buildChrome();
    applyPreview();
    paintScale();
    paintHold();
    paintSet();
    showCategory(state.cat, true);
    setStatus("Click an emoji to place it in the center of the comp");
    if (emojiSet === "custom" && activePack()) selectPack(activePackId);
    ensureHost(function () {
        poll();
        setInterval(poll, 2000);
    });

    catsEl.addEventListener("click", function (ev) {
        var btn = closest(ev.target, ".cat");
        if (!btn) return;
        qEl.value = "";
        showCategory(validCat(btn.getAttribute("data-cat")), true);
    });

    tonesEl.addEventListener("click", function (ev) {
        var btn = closest(ev.target, ".tone");
        if (!btn) return;
        state.tone = parseInt(btn.getAttribute("data-tone"), 10) || 0;
        saveStore();
        if (qEl.value.replace(/\s/g, "") && state.mode === "search") applySearch();
        else showCategory(state.cat, false);
    });

    cells.addEventListener("click", function (ev) {
        var star = closest(ev.target, ".star");
        var btn = closest(ev.target, ".cell");
        if (!btn) return;
        if (star) {
            ev.preventDefault();
            toggleFav(btn.getAttribute("data-base"));
            return;
        }
        if (ev.altKey) {
            copyEmoji(btn.getAttribute("data-e") || "");
            return;
        }
        insert(btn.getAttribute("data-file"), btn.getAttribute("data-name"), btn.getAttribute("data-path") || "");
    });

    var searchTimer = 0;
    qEl.addEventListener("input", function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(applySearch, 40);
    });
    qEl.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" || ev.keyCode === 27) {
            qEl.value = "";
            showCategory(state.cat, true);
            ev.preventDefault();
            return;
        }
        if (ev.key === "Enter" || ev.keyCode === 13) {
            var first = state.view[0];
            if (first) insert(first.file, first.name, first.path || "");
            ev.preventDefault();
        }
    });

    document.addEventListener("keydown", function (ev) {
        var tag = ev.target && ev.target.tagName;
        if (ev.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
            ev.preventDefault();
            qEl.focus();
        }
    });

    scaleEl.addEventListener("input", paintScale);
    scaleEl.addEventListener("change", commitSize);
    scaleEl.addEventListener("blur", commitSize);
    scaleEl.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.keyCode === 13) {
            commitSize();
            scaleEl.blur();
            ev.preventDefault();
        }
    });
    fullBtn.addEventListener("click", function () {
        fullLength = !fullLength;
        paintHold();
        saveStore();
    });
    durEl.addEventListener("input", function () { fitNum(durEl); });
    durEl.addEventListener("change", commitDur);
    durEl.addEventListener("blur", commitDur);
    durEl.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.keyCode === 13) {
            commitDur();
            durEl.blur();
            ev.preventDefault();
        }
    });
    $("zoomOut").addEventListener("click", function () { stepPreview(-4); });
    $("zoomIn").addEventListener("click", function () { stepPreview(4); });
    $("scaleDown").addEventListener("click", function () { stepSize(0.5); });
    $("scaleUp").addEventListener("click", function () { stepSize(2); });
    $("packAdd").addEventListener("click", function () {
        pickFolder(function (path) {
            if (path) usePack(path);
        });
    });
    var packClickTimer = null;
    var packClickId = "";
    var draggingSet = false;
    $("packSets").addEventListener("dragstart", function (ev) {
        var btn = closest(ev.target, "[data-set]");
        if (!btn || closest(ev.target, "[data-pack-x]")) {
            ev.preventDefault();
            return;
        }
        dragSetId = btn.getAttribute("data-set") || "";
        draggingSet = true;
        try {
            ev.dataTransfer.setData("text/plain", dragSetId);
            ev.dataTransfer.effectAllowed = "move";
        } catch (eDrag) {}
        btn.className += " dragging";
    });
    $("packSets").addEventListener("dragover", function (ev) {
        var btn;
        if (!dragSetId) return;
        ev.preventDefault();
        try { ev.dataTransfer.dropEffect = "move"; } catch (eOver) {}
        btn = closest(ev.target, "[data-set]");
        markDrop(dropTargetId(btn, ev));
    });
    $("packSets").addEventListener("drop", function (ev) {
        var btn = closest(ev.target, "[data-set]");
        var before = dropTargetId(btn, ev);
        ev.preventDefault();
        reorderSet(dragSetId, before);
        dragSetId = "";
        clearDropMarks();
    });
    $("packSets").addEventListener("dragend", function () {
        dragSetId = "";
        clearDropMarks();
        setTimeout(function () { draggingSet = false; }, 80);
    });
    $("packSets").addEventListener("click", function (ev) {
        var x = closest(ev.target, "[data-pack-x]");
        var btn, id;
        if (draggingSet) return;
        if (x) {
            ev.preventDefault();
            removePack(x.getAttribute("data-pack-x"));
            return;
        }
        btn = closest(ev.target, "[data-set]");
        if (!btn) return;
        id = btn.getAttribute("data-set");
        if (id === "noto" || id === "tw") {
            chooseSet(id);
            return;
        }
        if (packClickTimer && packClickId === id) {
            clearTimeout(packClickTimer);
            packClickTimer = null;
            return;
        }
        if (packClickTimer) clearTimeout(packClickTimer);
        packClickId = id;
        packClickTimer = setTimeout(function () {
            packClickTimer = null;
            selectPack(id);
        }, 220);
    });
    $("packSets").addEventListener("dblclick", function (ev) {
        var btn = closest(ev.target, "[data-pack]");
        if (!btn || closest(ev.target, "[data-pack-x]")) return;
        if (packClickTimer) {
            clearTimeout(packClickTimer);
            packClickTimer = null;
        }
        ev.preventDefault();
        renamePack(btn.getAttribute("data-pack"));
    });

    $("panelReload").addEventListener("click", reloadPanel);

    $("recentClear").addEventListener("click", function (ev) {
        ev.preventDefault();
        clearRecent();
    });

    $("recentRow").addEventListener("click", function (ev) {
        var btn = closest(ev.target, ".cell");
        if (!btn) return;
        if (ev.altKey) {
            copyEmoji(btn.getAttribute("data-e") || "");
            return;
        }
        insert(btn.getAttribute("data-file"), btn.getAttribute("data-name"), btn.getAttribute("data-path") || "");
    });

    var tipEl = $("tip");
    var tipTimer = 0;

    function tipHost(el) {
        while (el && el !== document.body) {
            if (el.getAttribute && el.getAttribute("data-tip")) return el;
            el = el.parentNode;
        }
        return null;
    }

    function hideTip() {
        clearTimeout(tipTimer);
        if (tipEl) tipEl.hidden = true;
    }

    function placeTip(el) {
        var text, r, x, y;
        text = el.getAttribute("data-tip");
        if (!text || !tipEl) return;
        tipEl.textContent = text;
        tipEl.hidden = false;
        r = el.getBoundingClientRect();
        x = r.left + (r.width - tipEl.offsetWidth) / 2;
        y = r.top - tipEl.offsetHeight - 6;
        if (y < 4) y = r.bottom + 6;
        if (x < 4) x = 4;
        if (x + tipEl.offsetWidth > window.innerWidth - 4) x = Math.max(4, window.innerWidth - tipEl.offsetWidth - 4);
        tipEl.style.left = Math.round(x) + "px";
        tipEl.style.top = Math.round(y) + "px";
    }

    document.body.addEventListener("mouseover", function (ev) {
        var host = tipHost(ev.target);
        if (!host) return;
        clearTimeout(tipTimer);
        tipTimer = setTimeout(function () { placeTip(host); }, 280);
    });
    document.body.addEventListener("mouseout", function (ev) {
        var host = tipHost(ev.target);
        if (!host) return;
        if (ev.relatedTarget && host.contains && host.contains(ev.relatedTarget)) return;
        hideTip();
    });

    grid.addEventListener("scroll", function () {
        hideTip();
        paint();
    });
    window.addEventListener("resize", function () {
        state.paintKey = "";
        paintRecent();
        paint();
    });
})();
