/* PlugSound — panel logic */
(function () {
    "use strict";

    var AUDIO_EXT = {
        ".wav": 1, ".mp3": 1, ".m4a": 1, ".aac": 1,
        ".aif": 1, ".aiff": 1, ".ogg": 1, ".flac": 1
    };

    var STORE_KEY = "plugsound.v1";
    var ALL_ID = "__all__";
    var FAV_ID = "__fav__";
    var TAGS_ID = "__tags__";
    var MAX_ROWS = 2000;
    var TAG_STOP = {
        the: 1, a: 1, an: 1, of: 1, and: 1, or: 1, to: 1, for: 1, in: 1, on: 1,
        with: 1, from: 1, by: 1, vs: 1, ft: 1, feat: 1, mp3: 1, wav: 1, m4a: 1,
        aif: 1, aiff: 1, ogg: 1, flac: 1, aac: 1, pack: 1, frame: 1, version: 1,
        download: 1, remix: 1, mix: 1,
        type: 1, beat: 1, song: 1, track: 1, audio: 1, sound: 1, sounds: 1
    };

    var cs = new CSInterface();
    var nodeRequire = null;
    try {
        if (typeof require === "function") nodeRequire = require;
        else if (typeof cep_node !== "undefined" && cep_node.require) nodeRequire = cep_node.require;
    } catch (eReq) {}

    var nodeFs = null;
    var nodePath = null;
    var nodeOs = null;
    try {
        if (nodeRequire) {
            nodeFs = nodeRequire("fs");
            nodePath = nodeRequire("path");
            nodeOs = nodeRequire("os");
        }
    } catch (eNode) {}

    var state = {
        folders: [],
        files: [],
        favorites: [],
        favMeta: {},
        pinnedTags: [],
        fileTags: {},
        hiddenTags: {},
        customTags: [],
        selectedTags: [],
        knownFiles: {},
        activeFolder: ALL_ID,
        query: "",
        selectedPath: "",
        playingPath: "",
        scanning: false,
        dupGroups: [],
        dupView: false
    };
    var favSet = {};
    var pinSet = {};
    var tagIndex = {};

    var audio = new Audio();
    audio.preload = "auto";

    var els = {
        search: document.getElementById("search"),
        searchClear: document.getElementById("searchClear"),
        refreshBtn: document.getElementById("refreshBtn"),
        autoTagBtn: document.getElementById("autoTagBtn"),
        folderList: document.getElementById("folderList"),
        addFolderBtn: document.getElementById("addFolderBtn"),
        resultsMeta: document.getElementById("resultsMeta"),
        list: document.getElementById("list"),
        playBtn: document.getElementById("playBtn"),
        favBtn: document.getElementById("favBtn"),
        playerName: document.getElementById("playerName"),
        playerPath: document.getElementById("playerPath"),
        playerTime: document.getElementById("playerTime"),
        wave: document.getElementById("wave"),
        waveWrap: document.getElementById("waveWrap"),
        fileTagChips: document.getElementById("fileTagChips"),
        selectedTagChips: document.getElementById("selectedTagChips"),
        tagInput: document.getElementById("tagInput"),
        tagsToggle: document.getElementById("tagsToggle"),
        fileTags: document.getElementById("fileTags"),
        assignCurrentBtn: document.getElementById("assignCurrentBtn"),
        utilsBody: document.getElementById("utilsBody"),
        volStep: document.getElementById("volStep"),
        volSfx: document.getElementById("volSfx"),
        volMusic: document.getElementById("volMusic"),
        volSfxField: document.getElementById("volSfxField"),
        volMusicField: document.getElementById("volMusicField"),
        addVol: document.getElementById("addVol"),
        toast: document.getElementById("toast")
    };

    var searchTimer = null;
    var toastTimer = null;

    function closestEl(start, sel) {
        var el = start && start.nodeType === 1 ? start : (start && start.parentElement);
        if (!el) return null;
        if (el.closest) return el.closest(sel);
        while (el && el.nodeType === 1) {
            if (el.matches && el.matches(sel)) return el;
            el = el.parentElement;
        }
        return null;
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

    function cepIsDir(data) {
        if (!data) return false;
        if (typeof data.isDirectory === "function") return !!data.isDirectory();
        return !!data.isDirectory;
    }

    function joinPath(a, b) {
        if (nodePath) return nodePath.join(a, b);
        if (!a) return b;
        var sep = a.indexOf("\\") >= 0 && a.indexOf("/") < 0 ? "\\" : "/";
        return String(a).replace(/[\\\/]+$/, "") + sep + b;
    }

    function extOf(name) {
        var i = name.lastIndexOf(".");
        return i < 0 ? "" : name.slice(i).toLowerCase();
    }

    function stemOf(name) {
        var i = name.lastIndexOf(".");
        return i < 0 ? name : name.slice(0, i);
    }

    function basename(p) {
        if (nodePath) return nodePath.basename(p);
        return String(p).replace(/\\/g, "/").split("/").pop();
    }

    function parentDir(p) {
        if (nodePath) return nodePath.dirname(p);
        p = String(p || "").replace(/[\\\/]+$/, "");
        var i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
        return i < 0 ? "" : p.slice(0, i);
    }

    function fileExists(p) {
        if (!p) return false;
        if (nodeFs) {
            try { return nodeFs.statSync(p).isFile(); } catch (e) { return false; }
        }
        if (hasCepFs()) {
            var st = cepResult(window.cep.fs.stat(p));
            return !!(st.err === 0 && st.data && !cepIsDir(st.data));
        }
        return false;
    }

    function readTextFile(p) {
        if (!p) return null;
        if (nodeFs) {
            try { return nodeFs.readFileSync(p, "utf8"); } catch (e) {}
        }
        if (hasCepFs() && window.cep.fs.readFile) {
            var r = cepResult(window.cep.fs.readFile(p));
            if (r.err === 0 && r.data != null) {
                return typeof r.data === "string" ? r.data : String(r.data);
            }
        }
        return null;
    }

    function writeTextFile(p, text) {
        if (!p) return false;
        if (nodeFs) {
            try {
                var dir = parentDir(p);
                if (dir) {
                    try { if (!nodeFs.existsSync(dir)) nodeFs.mkdirSync(dir, { recursive: true }); } catch (eMk) {}
                }
                var tmp = p + ".tmp";
                nodeFs.writeFileSync(tmp, text, "utf8");
                try { if (nodeFs.existsSync(p)) nodeFs.unlinkSync(p); } catch (eUn) {}
                nodeFs.renameSync(tmp, p);
                return true;
            } catch (e) {}
        }
        if (hasCepFs() && window.cep.fs.writeFile) {
            var w = cepResult(window.cep.fs.writeFile(p, text));
            return w.err === 0;
        }
        return false;
    }

    function folderId(p) {
        var s = String(p).replace(/\\/g, "/").toLowerCase();
        var h = 0;
        for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
        return "f" + (h >>> 0).toString(16);
    }

    function normPath(p) {
        return String(p || "").replace(/\\/g, "/").toLowerCase();
    }

    function compressedToWavPath(p) {
        return String(p || "").replace(/\.(mp3|m4a|aac|ogg|flac)$/i, ".wav");
    }

    var AUDIO_ALT_EXT = [".wav", ".mp3", ".m4a", ".aac", ".aif", ".aiff", ".ogg", ".flac"];

    function existingAudioPath(p) {
        var s = String(p || "").replace(/\\/g, "/");
        if (fileExists(s)) return s;
        var stem = s.replace(/\.(wav|mp3|m4a|aac|aif|aiff|ogg|flac)$/i, "");
        var i, alt;
        for (i = 0; i < AUDIO_ALT_EXT.length; i++) {
            alt = stem + AUDIO_ALT_EXT[i];
            if (fileExists(alt)) return alt;
        }
        return "";
    }

    /* Prefer the wav only when that wav is actually on disk. */
    function canonicalStorePath(p) {
        var s = String(p || "").replace(/\\/g, "/");
        var wav = compressedToWavPath(s);
        if (wav !== s && fileExists(wav)) return normPath(wav);
        var live = existingAudioPath(s);
        if (live) return normPath(live);
        return normPath(s);
    }

    function remapPathKeys(obj) {
        var out = {};
        var k, nk, prev, add, i;
        if (!obj) return out;
        for (k in obj) {
            if (!obj.hasOwnProperty(k)) continue;
            nk = canonicalStorePath(k);
            prev = out[nk];
            add = obj[k];
            if (prev && Object.prototype.toString.call(prev) === "[object Array]" && Object.prototype.toString.call(add) === "[object Array]") {
                for (i = 0; i < add.length; i++) {
                    if (prev.indexOf(add[i]) < 0) prev.push(add[i]);
                }
                continue;
            }
            if (!prev) out[nk] = add;
        }
        return out;
    }

    function replacePathPrefix(path, oldPrefix, newPrefix) {
        var p = String(path || "").replace(/\\/g, "/");
        var o = String(oldPrefix || "").replace(/\\/g, "/").replace(/\/+$/, "");
        var n = String(newPrefix || "").replace(/\\/g, "/").replace(/\/+$/, "");
        if (!p || !o) return path;
        var pl = p.toLowerCase();
        var ol = o.toLowerCase();
        if (pl === ol) return n;
        if (pl.indexOf(ol + "/") === 0) return n + p.slice(o.length);
        return path;
    }

    function remapStorePrefix(oldPrefix, newPrefix) {
        var i, k, nk, out;
        for (i = 0; i < state.favorites.length; i++) {
            state.favorites[i] = replacePathPrefix(state.favorites[i], oldPrefix, newPrefix);
        }
        rebuildFavSet();
        out = {};
        for (k in state.fileTags) {
            if (!state.fileTags.hasOwnProperty(k)) continue;
            nk = normPath(replacePathPrefix(k, oldPrefix, newPrefix));
            out[nk] = state.fileTags[k];
        }
        state.fileTags = out;
        out = {};
        for (k in state.hiddenTags) {
            if (!state.hiddenTags.hasOwnProperty(k)) continue;
            nk = normPath(replacePathPrefix(k, oldPrefix, newPrefix));
            out[nk] = state.hiddenTags[k];
        }
        state.hiddenTags = out;
        out = {};
        for (k in state.knownFiles) {
            if (!state.knownFiles.hasOwnProperty(k)) continue;
            nk = normPath(replacePathPrefix(k, oldPrefix, newPrefix));
            out[nk] = true;
        }
        state.knownFiles = out;
        out = {};
        for (k in state.favMeta) {
            if (!state.favMeta.hasOwnProperty(k)) continue;
            nk = normPath(replacePathPrefix(k, oldPrefix, newPrefix));
            out[nk] = state.favMeta[k];
        }
        state.favMeta = out;
        if (state.selectedPath) state.selectedPath = replacePathPrefix(state.selectedPath, oldPrefix, newPrefix);
        if (state.playingPath) state.playingPath = replacePathPrefix(state.playingPath, oldPrefix, newPrefix);
    }

    function rebuildFavSet() {
        favSet = {};
        for (var i = 0; i < state.favorites.length; i++) {
            favSet[normPath(state.favorites[i])] = true;
        }
    }

    function isFav(path) {
        return !!favSet[normPath(path)];
    }

    function rebuildPinSet() {
        pinSet = {};
        for (var i = 0; i < state.pinnedTags.length; i++) {
            pinSet[String(state.pinnedTags[i]).toLowerCase()] = true;
        }
    }

    function isPinned(tag) {
        return !!pinSet[String(tag || "").toLowerCase()];
    }

    function tagId(tag) {
        return "tag:" + String(tag || "").toLowerCase();
    }

    function isTagId(id) {
        return String(id || "").indexOf("tag:") === 0;
    }

    function tagFromId(id) {
        return String(id || "").slice(4);
    }

    function isSelectedTag(tag) {
        var t = String(tag || "").toLowerCase();
        for (var i = 0; i < state.selectedTags.length; i++) {
            if (state.selectedTags[i] === t) return true;
        }
        return false;
    }

    function toggleSelectedTag(tag) {
        tag = cleanTag(tag);
        if (!tag) return;
        var idx = -1;
        var i;
        for (i = 0; i < state.selectedTags.length; i++) {
            if (state.selectedTags[i] === tag) { idx = i; break; }
        }
        if (idx >= 0) state.selectedTags.splice(idx, 1);
        else state.selectedTags.push(tag);
        if (state.activeFolder === TAGS_ID && state.selectedTags.length) {
            state.activeFolder = ALL_ID;
        }
        saveStore();
        renderSelectedTags();
        renderFolders();
        renderList();
        renderFileTags();
    }

    function fileMatchesSelectedTags(file) {
        if (!state.selectedTags.length) return true;
        var tags = file.tags || tagsOf(file);
        var i, j, ok;
        for (i = 0; i < state.selectedTags.length; i++) {
            ok = false;
            for (j = 0; j < tags.length; j++) {
                if (tags[j] === state.selectedTags[i]) { ok = true; break; }
            }
            if (!ok) return false;
        }
        return true;
    }

    function cleanTag(s) {
        s = String(s || "").replace(/^\s*#/, "").replace(/\s+/g, " ").trim().toLowerCase();
        if (s.length < 2) return "";
        if (s.length > 40) s = s.slice(0, 40);
        return s;
    }

    function extraTags(path) {
        return state.fileTags[normPath(path)] || [];
    }

    function isHiddenTag(path, tag) {
        var hidden = state.hiddenTags[normPath(path)] || [];
        var t = String(tag || "").toLowerCase();
        for (var i = 0; i < hidden.length; i++) {
            if (hidden[i] === t) return true;
        }
        return false;
    }

    function tagsForFile(file) {
        var raw = (file.name || "") + " " + String(file.rel || "").replace(/[\\\/]+/g, " ") + " " + (file.libName || "");
        raw = raw.replace(/[^a-zA-Zа-яА-ЯёЁ0-9]+/g, " ");
        var parts = raw.split(/\s+/);
        var seen = {};
        var out = [];
        for (var i = 0; i < parts.length; i++) {
            var t = parts[i].toLowerCase();
            if (t.length < 3) continue;
            if (/^\d+$/.test(t)) continue;
            if (TAG_STOP[t]) continue;
            if (seen[t]) continue;
            seen[t] = true;
            out.push(t);
        }
        return out;
    }

    function tagsOf(file) {
        var auto = tagsForFile(file);
        var seen = {};
        var out = [];
        var i;
        for (i = 0; i < auto.length; i++) {
            if (isHiddenTag(file.path, auto[i])) continue;
            if (seen[auto[i]]) continue;
            seen[auto[i]] = true;
            out.push(auto[i]);
        }
        var extra = extraTags(file.path);
        for (i = 0; i < extra.length; i++) {
            if (seen[extra[i]]) continue;
            seen[extra[i]] = true;
            out.push(extra[i]);
        }
        return out;
    }

    function rebuildTagIndex() {
        tagIndex = {};
        for (var i = 0; i < state.files.length; i++) {
            var f = state.files[i];
            f.tags = tagsOf(f);
            for (var j = 0; j < f.tags.length; j++) {
                var t = f.tags[j];
                if (!tagIndex[t]) tagIndex[t] = [];
                tagIndex[t].push(f);
            }
        }
        for (var c = 0; c < state.customTags.length; c++) {
            var ct = state.customTags[c];
            if (!tagIndex[ct]) tagIndex[ct] = [];
        }
    }

    function livePathSet() {
        var set = {};
        var i;
        for (i = 0; i < state.files.length; i++) {
            set[normPath(state.files[i].path)] = true;
        }
        return set;
    }

    function prunePathMap(obj, live, onDrop) {
        var out = {};
        var dropped = false;
        var k, n, canon, nk;
        for (k in obj) {
            if (!obj.hasOwnProperty(k)) continue;
            n = normPath(k);
            if (live[n]) {
                out[k] = obj[k];
                continue;
            }
            /* Still on disk but missed by this scan: keep it. A missing wav alias must not erase the tags. */
            canon = existingAudioPath(k);
            if (canon) {
                nk = normPath(canon);
                if (!out[nk]) out[nk] = obj[k];
                if (nk !== n || k !== nk) dropped = true;
                continue;
            }
            dropped = true;
            if (onDrop) onDrop(k, obj[k]);
        }
        return dropped ? out : obj;
    }

    function tagHasFiles(tag) {
        return !!(tagIndex[tag] && tagIndex[tag].length);
    }

    function pruneMissingLibrary() {
        var live = livePathSet();
        var lostTags = {};
        var droppedFiles = 0;
        var next = [];
        var i, t;

        state.fileTags = prunePathMap(state.fileTags, live, function (key, tags) {
            droppedFiles++;
            var j, tag;
            if (!tags) return;
            for (j = 0; j < tags.length; j++) {
                tag = cleanTag(tags[j]);
                if (tag) lostTags[tag] = true;
            }
        });
        state.hiddenTags = prunePathMap(state.hiddenTags, live);
        state.knownFiles = prunePathMap(state.knownFiles, live);

        if (state.selectedPath && !live[normPath(state.selectedPath)]) state.selectedPath = "";
        if (state.playingPath && !live[normPath(state.playingPath)]) {
            try { audio.pause(); } catch (ePause) {}
            state.playingPath = "";
        }

        rebuildTagIndex();

        next = [];
        for (i = 0; i < state.customTags.length; i++) {
            t = state.customTags[i];
            if (lostTags[t] && !tagHasFiles(t)) continue;
            next.push(t);
        }
        state.customTags = next;

        next = [];
        for (i = 0; i < state.pinnedTags.length; i++) {
            t = state.pinnedTags[i];
            if (tagHasFiles(t)) next.push(t);
        }
        if (next.length !== state.pinnedTags.length) {
            state.pinnedTags = next;
            rebuildPinSet();
        }

        next = [];
        for (i = 0; i < state.selectedTags.length; i++) {
            t = state.selectedTags[i];
            if (tagHasFiles(t)) next.push(t);
        }
        state.selectedTags = next;

        rebuildTagIndex();
        return droppedFiles;
    }

    function allTags() {
        var list = [];
        for (var t in tagIndex) {
            if (!tagIndex.hasOwnProperty(t)) continue;
            list.push({ tag: t, count: tagIndex[t].length });
        }
        list.sort(function (a, b) {
            if (b.count !== a.count) return b.count - a.count;
            if (a.tag < b.tag) return -1;
            if (a.tag > b.tag) return 1;
            return 0;
        });
        return list;
    }

    function groupKey(name) {
        var s = String(name || "");
        s = s.replace(/[\s_\-]*[\(\[]\s*\d+\s*[\)\]]\s*$/g, "");
        s = s.replace(/[\s_\-]+#?\d+\s*$/g, "");
        s = s.replace(/[\s_\-]+$/g, "");
        if (!s) s = name;
        return String(s).toLowerCase();
    }

    function fileNum(name) {
        var m = String(name).match(/(\d+)\s*$/);
        return m ? parseInt(m[1], 10) : 0;
    }

    function sortFiles(a, b) {
        var ka = groupKey(a.name);
        var kb = groupKey(b.name);
        if (ka < kb) return -1;
        if (ka > kb) return 1;
        var na = fileNum(a.name);
        var nb = fileNum(b.name);
        if (na !== nb) return na - nb;
        var an = a.name.toLowerCase();
        var bn = b.name.toLowerCase();
        if (an < bn) return -1;
        if (an > bn) return 1;
        return 0;
    }

    function groupFilesPlain(items) {
        var copy = items.slice();
        copy.sort(sortFiles);
        var groups = [];
        var cur = null;
        var i, k;
        for (i = 0; i < copy.length; i++) {
            k = groupKey(copy[i].name);
            if (!cur || cur.key !== k) {
                cur = { key: k, files: [copy[i]] };
                groups.push(cur);
            } else {
                cur.files.push(copy[i]);
            }
        }
        return groups;
    }

    function groupFiles(items) {
        var searching = tokensOf(state.query).length > 0;
        var prioritize = searching && state.activeFolder !== ALL_ID && state.activeFolder !== TAGS_ID;
        if (prioritize) {
            var pri = [];
            var rest = [];
            var i;
            for (i = 0; i < items.length; i++) {
                if (inActiveCategory(items[i])) pri.push(items[i]);
                else rest.push(items[i]);
            }
            if (pri.length && rest.length) {
                var label = activeCategoryLabel();
                var priGroups = groupFilesPlain(pri);
                var restGroups = groupFilesPlain(rest);
                if (label && priGroups.length && !priGroups[0].title) priGroups[0].title = label;
                if (restGroups.length && !restGroups[0].title) restGroups[0].title = "Other";
                return priGroups.concat(restGroups);
            }
            return groupFilesPlain(pri.length ? pri : rest);
        }
        return groupFilesPlain(items);
    }

    function knownFilesList() {
        var out = [];
        var k;
        for (k in state.knownFiles) {
            if (state.knownFiles.hasOwnProperty(k)) out.push(k);
        }
        return out;
    }

    function knownFilesCount() {
        var n = 0;
        var k;
        for (k in state.knownFiles) {
            if (state.knownFiles.hasOwnProperty(k)) n++;
        }
        return n;
    }

    function seedKnownFiles() {
        var i;
        for (i = 0; i < state.files.length; i++) {
            state.knownFiles[normPath(state.files[i].path)] = true;
        }
    }

    function extraLibTags(file) {
        var name = String(file.libName || file.rel || "").toLowerCase();
        var out = [];
        if (/music|reels|song|track/.test(name)) out.push("music");
        if (/sfx|whoosh|woosh|swoosh|foley/.test(name)) out.push("sfx");
        if (/whoosh|woosh|swoosh/.test(name)) out.push("whoosh");
        if (/riser|uplifter|uplift/.test(name)) out.push("riser");
        if (/reverb|revb/.test(name) && !/slowed|instrumental|remix/.test(name)) out.push("reverb");
        return out;
    }

    var VOL_MIN = -48;
    var VOL_MAX = 12;

    function clampVol(raw, fallback) {
        var n = parseFloat(String(raw == null ? "" : raw).replace(",", "."));
        if (!isFinite(n)) n = fallback;
        if (n < VOL_MIN) n = VOL_MIN;
        if (n > VOL_MAX) n = VOL_MAX;
        return Math.round(n * 10) / 10;
    }

    function formatVol(n) {
        n = Math.round(Number(n) * 10) / 10;
        if (!isFinite(n) || n === 0) return "0";
        return String(n);
    }

    var durCache = {};

    function nodeBuf(n) {
        var Buf = (typeof Buffer !== "undefined") ? Buffer : nodeRequire("buffer").Buffer;
        return Buf.alloc(n);
    }

    function readAt(fd, n, pos) {
        var buf = nodeBuf(n);
        var got = nodeFs.readSync(fd, buf, 0, n, pos);
        return got > 0 ? buf.slice(0, got) : null;
    }

    function wavDuration(fd, size) {
        var pos = 12;
        var rate = 0;
        var channels = 0;
        var bits = 0;
        var dataBytes = 0;
        var guard = 0;
        var hdr, id, len, fmt;
        while (pos + 8 <= size && guard < 48) {
            guard++;
            hdr = readAt(fd, 8, pos);
            if (!hdr || hdr.length < 8) break;
            id = hdr.toString("ascii", 0, 4);
            len = hdr.readUInt32LE(4);
            if (id === "fmt " && len >= 16) {
                fmt = readAt(fd, 16, pos + 8);
                if (fmt && fmt.length >= 16) {
                    channels = fmt.readUInt16LE(2);
                    rate = fmt.readUInt32LE(4);
                    bits = fmt.readUInt16LE(14);
                }
            } else if (id === "data") {
                dataBytes = len;
                break;
            }
            if (!isFinite(len) || len < 0) break;
            pos += 8 + len + (len & 1);
        }
        if (!rate || !channels || !bits || !dataBytes || dataBytes === 0xffffffff) return 0;
        return dataBytes / (rate * channels * (bits / 8));
    }

    function aiffRate(buf) {
        var exp = buf.readUInt16BE(0) & 0x7fff;
        var hi = buf.readUInt32BE(2);
        if (!exp || !hi) return 0;
        return (hi / 2147483648) * Math.pow(2, exp - 16383);
    }

    function aiffDuration(fd, size) {
        var pos = 12;
        var guard = 0;
        var hdr, id, len, comm, frames, rate;
        while (pos + 8 <= size && guard < 32) {
            guard++;
            hdr = readAt(fd, 8, pos);
            if (!hdr || hdr.length < 8) break;
            id = hdr.toString("ascii", 0, 4);
            len = hdr.readUInt32BE(4);
            if (id === "COMM" && len >= 18) {
                comm = readAt(fd, 18, pos + 8);
                if (comm && comm.length >= 18) {
                    frames = comm.readUInt32BE(2);
                    rate = aiffRate(comm.slice(8, 18));
                    if (frames > 0 && rate > 0) return frames / rate;
                }
            }
            if (!isFinite(len) || len < 0) break;
            pos += 8 + len + (len & 1);
        }
        return 0;
    }

    function mp3Bitrate(b1, b2) {
        var ver = (b1 >> 3) & 3;
        var layer = (b1 >> 1) & 3;
        var idx = (b2 >> 4) & 15;
        var table;
        if (ver === 1 || layer === 0 || idx === 0 || idx === 15) return 0;
        if (ver === 3 && layer === 1) table = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
        else if (ver === 3 && layer === 2) table = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384];
        else if (ver === 3 && layer === 3) table = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448];
        else if (layer === 3) table = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256];
        else table = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
        return table[idx] || 0;
    }

    function mp3Duration(fd, size) {
        var head = readAt(fd, 10, 0);
        if (!head || head.length < 4) return 0;
        var audioAt = 0;
        if (head.toString("ascii", 0, 3) === "ID3" && head.length >= 10) {
            audioAt = 10 + (((head[6] & 127) << 21) | ((head[7] & 127) << 14) | ((head[8] & 127) << 7) | (head[9] & 127));
        }
        var window = readAt(fd, Math.min(8192, Math.max(0, size - audioAt)), audioAt);
        if (!window) return 0;
        var i, kbps = 0, at = 0;
        for (i = 0; i < window.length - 3; i++) {
            if (window[i] !== 0xff || (window[i + 1] & 0xe0) !== 0xe0) continue;
            kbps = mp3Bitrate(window[i + 1], window[i + 2]);
            if (!kbps) continue;
            at = audioAt + i;
            break;
        }
        if (!kbps || at >= size) return 0;
        return ((size - at) * 8) / (kbps * 1000);
    }

    function findAscii(buf, text) {
        var n = text.length;
        var i, j;
        for (i = 0; i <= buf.length - n; i++) {
            for (j = 0; j < n; j++) {
                if (buf[i + j] !== text.charCodeAt(j)) break;
            }
            if (j === n) return i;
        }
        return -1;
    }

    function mp4DurationFrom(buf) {
        var at = 0;
        var ver, scale, dur, found;
        while (at < buf.length - 32) {
            found = findAscii(buf.slice(at), "mvhd");
            if (found < 0) return 0;
            at += found;
            ver = buf[at + 4];
            if (ver === 0 && at + 24 <= buf.length) {
                scale = buf.readUInt32BE(at + 16);
                dur = buf.readUInt32BE(at + 20);
                if (scale > 0 && dur > 0) return dur / scale;
            } else if (ver === 1 && at + 36 <= buf.length) {
                scale = buf.readUInt32BE(at + 24);
                dur = buf.readUInt32BE(at + 28) * 4294967296 + buf.readUInt32BE(at + 32);
                if (scale > 0 && dur > 0) return dur / scale;
            }
            at += 4;
        }
        return 0;
    }

    function mp4Duration(fd, size) {
        var spans = [[0, Math.min(size, 262144)]];
        if (size > 262144) spans.push([Math.max(0, size - 524288), size]);
        var i, buf, dur;
        for (i = 0; i < spans.length; i++) {
            buf = readAt(fd, spans[i][1] - spans[i][0], spans[i][0]);
            if (!buf) continue;
            dur = mp4DurationFrom(buf);
            if (dur > 0) return dur;
        }
        return 0;
    }

    function probeDuration(path) {
        if (!path || !nodeFs) return 0;
        var fd = null;
        try {
            var size = nodeFs.statSync(path).size;
            if (!size || size < 12) return 0;
            fd = nodeFs.openSync(path, "r");
            var head = readAt(fd, 12, 0);
            if (!head || head.length < 12) return 0;
            var a = head.toString("ascii", 0, 4);
            var b = head.toString("ascii", 8, 12);
            if (a === "RIFF" && b === "WAVE") return wavDuration(fd, size);
            if (a === "FORM" && (b === "AIFF" || b === "AIFC")) return aiffDuration(fd, size);
            if (head.toString("ascii", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return mp3Duration(fd, size);
            if (head.toString("ascii", 4, 8) === "ftyp") return mp4Duration(fd, size);
            return 0;
        } catch (eDur) {
            return 0;
        } finally {
            if (fd !== null) {
                try { nodeFs.closeSync(fd); } catch (eClose) {}
            }
        }
    }

    function rememberDuration(file, seconds) {
        seconds = Number(seconds);
        if (!file || !(seconds > 0) || !isFinite(seconds)) return;
        file.dur = seconds;
        durCache[normPath(file.path)] = seconds;
    }

    function fileDuration(file) {
        if (!file) return 0;
        if (file.dur > 0) return file.dur;
        var key = normPath(file.path);
        if (durCache[key] > 0) {
            file.dur = durCache[key];
            return file.dur;
        }
        var d = probeDuration(file.path);
        if (d > 0) {
            file.dur = d;
            durCache[key] = d;
            return d;
        }
        return 0;
    }

    function isMusicFile(file) {
        return fileDuration(file) >= 10;
    }

    function volInputFor(kind) {
        return kind === "music" ? els.volMusic : els.volSfx;
    }

    function readAddVol(kind) {
        var fallback = 0;
        var input = volInputFor(kind);
        return clampVol(input ? input.value : fallback, fallback);
    }

    function writeAddVol(kind, n, persist) {
        var v = clampVol(n, 0);
        var input = volInputFor(kind);
        if (input) input.value = formatVol(v);
        if (persist) {
            try {
                localStorage.setItem(kind === "music" ? "plugsound.volMusic" : "plugsound.volSfx", formatVol(v));
            } catch (eVol) {}
            if (storeReady) saveStore();
        }
        return v;
    }

    function gainForFile(file) {
        return readAddVol(isMusicFile(file) ? "music" : "sfx");
    }

    function outroHay(file) {
        return String((file.name || "") + " " + (file.file || "") + " " + (file.rel || "") + " " + (file.libName || "") + " " + (file.path || "") + " " + (file.tags || []).join(" ")).toLowerCase();
    }

    var OUTRO_TARGET = {
        riser: { dur: 2.2, min: 1.2, max: 3.2, re: /riser|uplifter|uplift/ },
        whoosh: { dur: 2.4, min: 1.2, max: 3.6, re: /whoosh|woosh|swoosh/ },
        reverb: { dur: 1.4, min: 0.8, max: 2.2, re: /reverb|revb|hall[\s_-]?tail|ir[\s_-]?tail|verb[\s_-]?tail|decay[\s_-]?tail/ }
    };

    function outroSkipFile(file, hay) {
        hay = String(hay || "");
        if (/slowed|instrumental|remix|tiktok|extended|karaoke|official/.test(hay)) return true;
        if (/[\\\/]music[\\\/]/.test(hay)) return true;
        return false;
    }

    function scoreOutroFile(file, kind) {
        var spec = OUTRO_TARGET[kind];
        var hay = outroHay(file);
        var dur, diff, extra, score;
        if (!spec || !spec.re.test(hay)) return 0;
        if (outroSkipFile(file, hay)) return 0;
        dur = fileDuration(file);
        if (dur >= 8) return 0;
        if (dur > 0 && (dur < spec.min || dur > spec.max)) {
            extra = dur < spec.min ? spec.min - dur : dur - spec.max;
            if (extra > 1.1) return 0;
        }
        score = 10;
        if (favSet[normPath(file.path)]) score += 5;
        if (dur > 0) {
            diff = Math.abs(dur - spec.dur);
            score += Math.max(0, 18 - diff * 12);
        }
        if (kind === "riser" && /very[\s_-]?long/.test(hay)) score -= 8;
        else if (kind === "riser" && /\blong\b/.test(hay)) score -= 4;
        if (kind === "reverb" && /whoosh|riser/.test(hay) && hay.indexOf("reverb") < 0) score -= 6;
        if (/call to action|transition/.test(hay)) score += 3;
        return score;
    }

    function bestOutroFile(kind, used) {
        var i, f, s, best = null, bestS = 0;
        for (i = 0; i < state.files.length; i++) {
            f = state.files[i];
            if (!f || used[normPath(f.path)]) continue;
            s = scoreOutroFile(f, kind);
            if (s > bestS) {
                bestS = s;
                best = f;
            }
        }
        return best;
    }

    function pickOutroPack() {
        var used = {};
        var pack = { sfxDb: readAddVol("sfx") };
        function take(kind, key) {
            var spec = OUTRO_TARGET[kind];
            var f = bestOutroFile(kind, used);
            if (!f) return;
            used[normPath(f.path)] = true;
            pack[key] = {
                path: f.path,
                name: f.name || kind,
                dur: fileDuration(f) || 0,
                hold: spec.dur
            };
        }
        take("riser", "riser");
        take("whoosh", "whoosh");
        return pack;
    }

    function syncAddVol(file) {
        var music = !!(file && isMusicFile(file));
        if (els.volSfxField) {
            if (file && !music) els.volSfxField.classList.add("on");
            else els.volSfxField.classList.remove("on");
        }
        if (els.volMusicField) {
            if (music) els.volMusicField.classList.add("on");
            else els.volMusicField.classList.remove("on");
        }
    }

    function persistableAutoTags(file) {
        var raw = tagsForFile(file).concat(extraLibTags(file));
        var seen = {};
        var out = [];
        var i, t;
        for (i = 0; i < raw.length; i++) {
            t = cleanTag(raw[i]);
            if (!t || seen[t] || TAG_STOP[t]) continue;
            seen[t] = true;
            out.push(t);
        }
        return out;
    }

    /* Add filename tags that are not saved yet. Keep tags the user already set. */
    function fillMissingAutoTags() {
        var tagged = 0;
        var i, f, key, extra, auto, j, t, seen, added;
        for (i = 0; i < state.files.length; i++) {
            f = state.files[i];
            key = normPath(f.path);
            auto = persistableAutoTags(f);
            extra = extraTags(f.path).slice();
            seen = {};
            added = false;
            for (j = 0; j < extra.length; j++) seen[extra[j]] = true;
            for (j = 0; j < auto.length; j++) {
                t = auto[j];
                if (!t || seen[t] || isHiddenTag(f.path, t)) continue;
                seen[t] = true;
                extra.push(t);
                rememberCustomTag(t);
                added = true;
            }
            if (added) {
                state.fileTags[key] = extra;
                tagged++;
            }
            state.knownFiles[key] = true;
        }
        rebuildTagIndex();
        return tagged;
    }

    function applyAutoTagsToNewFiles() {
        var tagged = fillMissingAutoTags();
        saveStore();
        return { tagged: tagged, seeded: false };
    }

    function dropUnusedTags() {
        var next = [];
        var i, t;
        rebuildTagIndex();
        for (i = 0; i < state.customTags.length; i++) {
            t = state.customTags[i];
            if (tagHasFiles(t)) next.push(t);
        }
        state.customTags = next;
        next = [];
        for (i = 0; i < state.pinnedTags.length; i++) {
            t = state.pinnedTags[i];
            if (tagHasFiles(t)) next.push(t);
        }
        if (next.length !== state.pinnedTags.length) {
            state.pinnedTags = next;
            rebuildPinSet();
        }
        next = [];
        for (i = 0; i < state.selectedTags.length; i++) {
            t = state.selectedTags[i];
            if (tagHasFiles(t)) next.push(t);
        }
        state.selectedTags = next;
    }

    function retagAllFiles() {
        var tagged = 0;
        var i, f, key, auto, extra, seen, j, t;
        state.fileTags = {};
        state.hiddenTags = {};
        state.knownFiles = {};
        state.customTags = [];
        for (i = 0; i < state.files.length; i++) {
            f = state.files[i];
            key = normPath(f.path);
            auto = persistableAutoTags(f);
            extra = [];
            seen = {};
            for (j = 0; j < auto.length; j++) {
                t = auto[j];
                if (!t || seen[t]) continue;
                seen[t] = true;
                extra.push(t);
                rememberCustomTag(t);
            }
            if (extra.length) {
                state.fileTags[key] = extra;
                tagged++;
            }
            state.knownFiles[key] = true;
        }
        dropUnusedTags();
        saveStore();
        return tagged;
    }

    function panelSettings() {
        var step = "1";
        if (els.volStep && String(els.volStep.value || "") !== "") step = String(els.volStep.value);
        return {
            volSfx: formatVol(readAddVol("sfx")),
            volMusic: formatVol(readAddVol("music")),
            volStep: step
        };
    }

    function storePayload() {
        return {
            version: 1,
            storeRev: 2,
            folders: state.folders.slice(),
            activeFolder: state.activeFolder,
            favorites: state.favorites,
            favMeta: state.favMeta,
            pinnedTags: state.pinnedTags,
            fileTags: state.fileTags,
            hiddenTags: state.hiddenTags,
            customTags: state.customTags,
            selectedTags: state.selectedTags,
            knownFiles: knownFilesList(),
            settings: panelSettings()
        };
    }

    /* Next to the other ZwissKnife settings, outside the music folder. */
    function diskStorePath() {
        var base = "";
        var home = "";
        try {
            var p = cs.getSystemPath(SystemPath.USER_DATA);
            if (p) base = String(p).replace(/\\/g, "/").replace(/^file:\/\//i, "");
        } catch (e) {}
        if (!base && nodeOs) {
            try { home = String(nodeOs.homedir() || "").replace(/\\/g, "/"); } catch (eHome) { home = ""; }
            if (home) {
                base = (nodeOs.platform && nodeOs.platform() === "win32")
                    ? home + "/AppData/Roaming"
                    : home + "/Library/Application Support";
            }
        }
        if (!base) return "";
        return joinPath(base, "ZwissKnife/data/sound/plugsound.json");
    }

    function legacyLibraryStorePath() {
        var docs = documentsPath();
        if (!docs) return "";
        return joinPath(docs, "Boombox/plugsound.json");
    }

    function parseStore(raw) {
        if (!raw) return null;
        try {
            var data = typeof raw === "string" ? JSON.parse(raw) : raw;
            if (!data || typeof data !== "object") return null;
            return data;
        } catch (e) {
            return null;
        }
    }

    function storeHasLibrary(data) {
        if (!data) return false;
        if (data.favorites && data.favorites.length) return true;
        if (data.folders && data.folders.length) return true;
        if (data.pinnedTags && data.pinnedTags.length) return true;
        if (data.fileTags && Object.keys(data.fileTags).length) return true;
        if (data.customTags && data.customTags.length) return true;
        return false;
    }

    var storeReady = false;
    var storeBroken = false;

    function asList(v) {
        var out = [];
        var k;
        if (!v) return out;
        if (Object.prototype.toString.call(v) === "[object Array]") return v;
        for (k in v) {
            if (v.hasOwnProperty(k)) out.push(k);
        }
        return out;
    }

    function unionList(a, b) {
        var out = [];
        var seen = {};
        var lists = [a, b];
        var n, i, v;
        for (n = 0; n < lists.length; n++) {
            if (!lists[n]) continue;
            for (i = 0; i < lists[n].length; i++) {
                v = lists[n][i];
                if (v == null || seen[v]) continue;
                seen[v] = true;
                out.push(v);
            }
        }
        return out;
    }

    function unionPathMap(primary, extra) {
        var out = {};
        var k;
        if (primary) {
            for (k in primary) {
                if (primary.hasOwnProperty(k)) out[k] = primary[k];
            }
        }
        if (extra) {
            for (k in extra) {
                if (extra.hasOwnProperty(k) && out[k] == null) out[k] = extra[k];
            }
        }
        return out;
    }

    function countList(v) {
        return (v && v.length) ? v.length : 0;
    }

    /* True when this file was written for the library that is actually on this computer. */
    function storeBelongsHere(data) {
        var i, p;
        if (!data) return false;
        if (data.folders) {
            for (i = 0; i < data.folders.length; i++) {
                p = data.folders[i] && data.folders[i].path;
                if (p && dirExists(p)) return true;
            }
        }
        if (data.favorites) {
            for (i = 0; i < data.favorites.length; i++) {
                if (fileExists(data.favorites[i])) return true;
            }
        }
        return false;
    }

    function mergeStore(own, legacy) {
        if (!legacy) return own;
        if (!own) return legacy;
        var legacyFavs = countList(legacy.favorites);
        var ownFavs = countList(own.favorites);
        return {
            version: 1,
            folders: countList(legacy.folders) >= countList(own.folders) ? legacy.folders : own.folders,
            activeFolder: legacyFavs > ownFavs ? (legacy.activeFolder || own.activeFolder) : (own.activeFolder || legacy.activeFolder),
            favorites: unionList(legacy.favorites, own.favorites),
            favMeta: unionPathMap(own.favMeta, legacy.favMeta),
            pinnedTags: unionList(own.pinnedTags, legacy.pinnedTags),
            fileTags: unionPathMap(legacy.fileTags, own.fileTags),
            hiddenTags: unionPathMap(own.hiddenTags, legacy.hiddenTags),
            customTags: unionList(own.customTags, legacy.customTags),
            selectedTags: unionList(own.selectedTags, legacy.selectedTags),
            knownFiles: unionList(asList(legacy.knownFiles), asList(own.knownFiles)),
            settings: own.settings || legacy.settings || null
        };
    }

    function legacyStoreIfLocal() {
        var legacy = parseStore(readTextFile(legacyLibraryStorePath()));
        if (!storeHasLibrary(legacy) || !storeBelongsHere(legacy)) return null;
        return legacy;
    }

    function loadStore() {
        var path = diskStorePath();
        var raw = path ? readTextFile(path) : null;
        var disk = parseStore(raw);
        if (path && fileExists(path) && !disk) {
            storeBroken = true;
            return null;
        }
        /* A library copy can include the old Boombox file. Use it only to fill a settings
           file that already exists on this computer and has not been moved yet. */
        if (disk && !disk.storeRev) {
            var legacy = legacyStoreIfLocal();
            if (legacy) disk = mergeStore(disk, legacy);
        }
        if (disk) return disk;
        var mem = null;
        try { mem = parseStore(localStorage.getItem(STORE_KEY)); } catch (e) {}
        return mem || null;
    }

    function saveStore() {
        if (storeBroken) return false;
        var path = diskStorePath();
        if (!path) return false;
        var data = storePayload();
        var raw = JSON.stringify(data);
        try { localStorage.setItem(STORE_KEY, raw); } catch (eMem) {}
        return writeTextFile(path, JSON.stringify(data, null, 2));
    }

    function documentsPath() {
        try {
            var p = cs.getSystemPath(SystemPath.MY_DOCUMENTS);
            if (p) return p.replace(/\\/g, "/");
        } catch (e) {}
        try {
            if (nodeOs) return (nodeOs.homedir() + "/Documents").replace(/\\/g, "/");
        } catch (e2) {}
        return "";
    }

    function dirExists(p) {
        if (!p) return false;
        if (nodeFs) {
            try { if (nodeFs.statSync(p).isDirectory()) return true; } catch (e) {}
        }
        if (hasCepFs()) {
            var st = cepResult(window.cep.fs.stat(p));
            return !!(st.err === 0 && cepIsDir(st.data));
        }
        return false;
    }

    /* Dialog paths arrive as file://localhost URLs, with spaces as %20, or split on spaces. */
    function cleanFsPath(raw) {
        var path = String(raw || "").trim();
        if (!path) return "";
        if ((path.charAt(0) === '"' && path.charAt(path.length - 1) === '"') ||
            (path.charAt(0) === "'" && path.charAt(path.length - 1) === "'")) {
            path = path.slice(1, -1).trim();
        }
        if (/^file:/i.test(path) || /%[0-9A-Fa-f]{2}/.test(path)) {
            try { path = decodeURIComponent(path); } catch (eDec) {}
        }
        path = path.replace(/^file:\/\/localhost/i, "");
        path = path.replace(/^file:\/\//i, "");
        if (/^\/[A-Za-z]:\//.test(path)) path = path.slice(1);
        return path.replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function dialogPath(data) {
        if (!data) return "";
        if (typeof data === "string") return data;
        if (!data.length) return "";
        if (data.length === 1) return data[0];
        return data.join(" ");
    }

    function resolveExistingDir(raw) {
        var path = cleanFsPath(raw);
        if (!path || dirExists(path)) return path;
        var parts = path.split("/");
        var built = "";
        var i, part, next, spaced;
        for (i = 0; i < parts.length; i++) {
            part = parts[i];
            if (!part) {
                if (i === 0) built = "/";
                continue;
            }
            next = built === "/" ? "/" + part : (built ? built + "/" + part : part);
            if (dirExists(next)) {
                built = next;
                continue;
            }
            spaced = part.replace(/\+/g, " ");
            if (spaced !== part) {
                next = built === "/" ? "/" + spaced : (built ? built + "/" + spaced : spaced);
                if (dirExists(next)) {
                    built = next;
                    continue;
                }
            }
            return path;
        }
        return built || path;
    }

    function listDir(dir) {
        if (nodeFs) {
            try { return nodeFs.readdirSync(dir); } catch (e) { return []; }
        }
        if (hasCepFs()) {
            var r = cepResult(window.cep.fs.readdir(dir));
            if (r.err === 0 && r.data && r.data.length != null) return r.data;
        }
        return [];
    }

    function isDir(p) {
        return dirExists(p);
    }

    function relsForLib(id) {
        var out = [];
        var i, f, rel;
        for (i = 0; i < state.files.length; i++) {
            f = state.files[i];
            if (f.lib !== id) continue;
            rel = f.rel ? (f.rel + "/" + f.file) : f.file;
            if (rel) out.push(rel);
        }
        return out;
    }

    function folderNameScore(oldName, newName) {
        oldName = String(oldName || "").toLowerCase();
        newName = String(newName || "").toLowerCase();
        if (!oldName || !newName) return 0;
        if (oldName === newName) return 100;
        if (oldName.indexOf(newName) >= 0 || newName.indexOf(oldName) >= 0) {
            return 70 + Math.min(oldName.length, newName.length);
        }
        var n = 0;
        while (n < oldName.length && n < newName.length && oldName.charAt(n) === newName.charAt(n)) n++;
        return n;
    }

    function scoreFolderMatch(candidatePath, rels) {
        if (!rels || !rels.length) return 0;
        var hits = 0;
        var limit = Math.min(rels.length, 40);
        var i, p;
        for (i = 0; i < limit; i++) {
            p = joinPath(candidatePath, rels[i]);
            if (fileExists(p) || fileExists(compressedToWavPath(p))) hits++;
        }
        return hits;
    }

    function rememberFolderHints() {
        var i, f, rels;
        for (i = 0; i < state.folders.length; i++) {
            f = state.folders[i];
            rels = relsForLib(f.id);
            if (rels.length) f.hintFiles = rels.slice(0, 24);
        }
    }

    function healLinkedFolders() {
        var notes = [];
        var claimed = {};
        var i, f, liveName;
        for (i = 0; i < state.folders.length; i++) {
            f = state.folders[i];
            if (!dirExists(f.path)) continue;
            claimed[normPath(f.path)] = true;
            liveName = basename(f.path);
            if (f.name !== liveName) f.name = liveName;
        }
        for (i = 0; i < state.folders.length; i++) {
            f = state.folders[i];
            if (dirExists(f.path)) continue;
            var parent = parentDir(f.path);
            if (!parent || !dirExists(parent)) continue;
            var names = listDir(parent);
            var candidates = [];
            var ni, name, full;
            for (ni = 0; ni < names.length; ni++) {
                name = names[ni];
                if (!name || name.charAt(0) === ".") continue;
                full = joinPath(parent, name);
                if (!isDir(full)) continue;
                if (claimed[normPath(full)]) continue;
                candidates.push(full);
            }
            if (!candidates.length) continue;
            var rels = (f.hintFiles && f.hintFiles.length) ? f.hintFiles : relsForLib(f.id);
            var best = null;
            var bestScore = -1;
            var second = -1;
            var c, hits, nscore, score;
            for (c = 0; c < candidates.length; c++) {
                hits = scoreFolderMatch(candidates[c], rels);
                nscore = folderNameScore(f.name || basename(f.path), basename(candidates[c]));
                score = hits * 100 + nscore;
                if (score > bestScore) {
                    second = bestScore;
                    bestScore = score;
                    best = candidates[c];
                } else if (score > second) {
                    second = score;
                }
            }
            var unique = candidates.length === 1;
            var strong = best && bestScore > second && (unique || (rels.length && bestScore >= 100) || (bestScore >= 73 && bestScore - second >= 8));
            if (!strong) continue;
            var oldPath = f.path;
            var oldId = f.id;
            var oldName = f.name;
            f.path = best;
            f.name = basename(best);
            f.id = folderId(best);
            if (state.activeFolder === oldId) state.activeFolder = f.id;
            remapStorePrefix(oldPath, best);
            claimed[normPath(best)] = true;
            notes.push(oldName + " → " + f.name);
        }
        return notes;
    }

    function pickFolder(callback) {
        if (hasCepFs() && typeof window.cep.fs.showOpenDialog === "function") {
            var result = cepResult(window.cep.fs.showOpenDialog(false, true, "PlugSound — folder", "", []));
            var path = "";
            if (result.err === 0 && result.data) path = dialogPath(result.data);
            if (path) {
                callback(resolveExistingDir(path));
                return;
            }
            callback("");
            return;
        }
        var typed = window.prompt("Folder path", documentsPath() || "");
        callback(typed ? resolveExistingDir(typed) : "");
    }

    function scanAll(done) {
        state.scanning = true;
        renderMeta();
        var files = [];
        var libs = state.folders.slice();
        var libIndex = 0;

        function scanOne(lib, next) {
            var found = [];
            var queue = [{ dir: lib.path, rel: "" }];

            function step() {
                var n = 0;
                while (queue.length && n < 50) {
                    n++;
                    var cur = queue.shift();
                    var names = listDir(cur.dir);
                    for (var i = 0; i < names.length; i++) {
                        var name = names[i];
                        if (!name || name.charAt(0) === ".") continue;
                        var full = joinPath(cur.dir, name);
                        if (isDir(full)) {
                            queue.push({
                                dir: full,
                                rel: cur.rel ? cur.rel + "/" + name : name
                            });
                            continue;
                        }
                        var ext = extOf(name);
                        if (!AUDIO_EXT[ext]) continue;
                        if (ext !== ".wav" && names.indexOf(stemOf(name) + ".wav") !== -1) continue;
                        found.push({
                            path: full,
                            name: stemOf(name),
                            file: name,
                            rel: cur.rel,
                            lib: lib.id,
                            libName: lib.name
                        });
                    }
                }
                if (queue.length) {
                    setTimeout(step, 0);
                } else {
                    next(found);
                }
            }
            step();
        }

        function nextLib() {
            if (libIndex >= libs.length) {
                state.dupHidden = markDuplicates(files);
                state.files = files;
                rebindFavorites();
                pruneMissingLibrary();
                rebuildTagIndex();
                state.scanning = false;
                done();
                return;
            }
            var lib = libs[libIndex++];
            scanOne(lib, function (found) {
                for (var i = 0; i < found.length; i++) files.push(found[i]);
                nextLib();
            });
        }
        nextLib();
    }

    function dupName(name) {
        return String(name || "").toLowerCase().replace(/\s+/g, " ").trim();
    }

    /* Size plus a hash of the first 64 KB: cheap, and only run for files that already share a name. */
    function fileFingerprint(p) {
        if (!nodeFs) return "";
        var fd = null;
        try {
            var size = nodeFs.statSync(p).size;
            var len = Math.min(65536, size);
            var Buf = (typeof Buffer !== "undefined") ? Buffer : nodeRequire("buffer").Buffer;
            var buf = Buf.alloc(len);
            fd = nodeFs.openSync(p, "r");
            nodeFs.readSync(fd, buf, 0, len, 0);
            var h = 0;
            for (var i = 0; i < len; i++) h = (h * 31 + buf[i]) | 0;
            return size + ":" + h;
        } catch (e) {
            return "";
        } finally {
            if (fd !== null) { try { nodeFs.closeSync(fd); } catch (eClose) {} }
        }
    }

    /* Same name, same size and same first bytes = the same sound copied to another place. */
    function markDuplicates(files) {
        var byName = {};
        var i, k;
        for (i = 0; i < files.length; i++) {
            files[i].dupKey = normPath(files[i].path);
            k = dupName(files[i].name);
            if (!byName[k]) byName[k] = [];
            byName[k].push(files[i]);
        }
        var hidden = 0;
        var groups = [];
        for (k in byName) {
            if (!byName.hasOwnProperty(k) || byName[k].length < 2) continue;
            var byPrint = {};
            for (i = 0; i < byName[k].length; i++) {
                var fp = fileFingerprint(byName[k][i].path);
                if (!fp) continue;
                if (!byPrint[fp]) byPrint[fp] = [];
                byPrint[fp].push(byName[k][i]);
            }
            for (var fpKey in byPrint) {
                if (!byPrint.hasOwnProperty(fpKey) || byPrint[fpKey].length < 2) continue;
                var same = byPrint[fpKey];
                for (i = 0; i < same.length; i++) same[i].dupKey = "dup:" + k + "|" + fpKey;
                hidden += same.length - 1;
                groups.push({ name: same[0].name, files: same.slice() });
            }
        }
        groups.sort(function (a, b) { return sortFiles(a.files[0], b.files[0]); });
        state.dupGroups = groups;
        return hidden;
    }

    function fileRelKey(file) {
        var rel = String(file.rel || "").replace(/\\/g, "/").toLowerCase();
        var name = String(file.file || "").toLowerCase();
        return rel ? rel + "/" + name : name;
    }

    function pathHasTail(path, tail) {
        var old = normPath(path);
        tail = normPath(tail);
        if (!old || !tail) return false;
        if (old === tail) return true;
        return old.length > tail.length && old.charAt(old.length - tail.length - 1) === "/" && old.slice(old.length - tail.length) === tail;
    }

    function ensureFavMeta(file) {
        if (!file) return null;
        var n = normPath(file.path);
        var prev = state.favMeta[n] || {};
        var fp = prev.fp || fileFingerprint(file.path);
        var next = {
            name: dupName(file.name),
            rel: String(file.rel || "").replace(/\\/g, "/").toLowerCase(),
            file: String(file.file || "").toLowerCase(),
            fp: fp
        };
        if (prev.name !== next.name || prev.rel !== next.rel || prev.file !== next.file || prev.fp !== next.fp) {
            state.favMeta[n] = next;
        }
        return next;
    }

    function movePathRecord(fromPath, toPath) {
        var from = normPath(fromPath);
        var to = normPath(toPath);
        if (!from || !to || from === to) return;
        function take(obj, merge) {
            if (!obj || obj[from] == null) return;
            if (obj[to] == null) obj[to] = obj[from];
            else if (merge && obj[from] && obj[from].length) {
                var merged = obj[to].slice();
                var i;
                for (i = 0; i < obj[from].length; i++) {
                    if (merged.indexOf(obj[from][i]) < 0) merged.push(obj[from][i]);
                }
                obj[to] = merged;
            }
            delete obj[from];
        }
        take(state.fileTags, true);
        take(state.hiddenTags, true);
        if (state.knownFiles[from]) {
            state.knownFiles[to] = true;
            delete state.knownFiles[from];
        }
        if (state.favMeta[from]) {
            state.favMeta[to] = state.favMeta[from];
            delete state.favMeta[from];
        }
        if (normPath(state.selectedPath) === from) state.selectedPath = toPath;
        if (normPath(state.playingPath) === from) state.playingPath = toPath;
    }

    function matchFavoriteFile(oldPath, byName, used) {
        var meta = state.favMeta[normPath(oldPath)] || {};
        var base = String(oldPath || "").replace(/\\/g, "/").split("/").pop();
        var name = meta.name || dupName(stemOf(base));
        var pool = byName[name] || [];
        var open = [];
        var i, f, n, fp, hits, pick, seenFp, fpList;
        for (i = 0; i < pool.length; i++) {
            f = pool[i];
            n = normPath(f.path);
            if (used[n]) continue;
            open.push(f);
        }
        if (!open.length) return null;
        if (meta.fp) {
            hits = [];
            for (i = 0; i < open.length; i++) {
                fp = fileFingerprint(open[i].path);
                if (fp && fp === meta.fp) hits.push(open[i]);
            }
            if (!hits.length) return null;
            if (hits.length === 1) return hits[0];
            for (i = 0; i < hits.length; i++) {
                if (fileRelKey(hits[i]) === ((meta.rel ? meta.rel + "/" : "") + (meta.file || ""))) return hits[i];
            }
            return hits[0];
        }
        hits = [];
        for (i = 0; i < open.length; i++) {
            if (pathHasTail(oldPath, fileRelKey(open[i]))) hits.push(open[i]);
        }
        pick = hits.length ? hits : (open.length === 1 ? open : []);
        if (!pick.length) return null;
        if (pick.length === 1) return pick[0];
        seenFp = {};
        fpList = [];
        for (i = 0; i < pick.length; i++) {
            fp = fileFingerprint(pick[i].path);
            if (!fp) return null;
            if (!seenFp[fp]) {
                seenFp[fp] = true;
                fpList.push(fp);
            }
        }
        if (fpList.length === 1) return pick[0];
        return null;
    }

    /* A renamed pack keeps each favorite on the same file, in the same list slot. */
    function rebindFavorites() {
        var byName = {};
        var live = {};
        var used = {};
        var i, f, n, name, oldPath, match;
        for (i = 0; i < state.files.length; i++) {
            f = state.files[i];
            n = normPath(f.path);
            live[n] = f;
            name = dupName(f.name);
            if (!byName[name]) byName[name] = [];
            byName[name].push(f);
        }
        for (i = 0; i < state.favorites.length; i++) {
            n = normPath(state.favorites[i]);
            if (live[n]) used[n] = true;
        }
        for (i = 0; i < state.favorites.length; i++) {
            oldPath = state.favorites[i];
            n = normPath(oldPath);
            if (live[n]) {
                ensureFavMeta(live[n]);
                continue;
            }
            match = matchFavoriteFile(oldPath, byName, used);
            if (!match) continue;
            movePathRecord(oldPath, match.path);
            state.favorites[i] = match.path;
            used[normPath(match.path)] = true;
            ensureFavMeta(match);
        }
        rebuildFavSet();
    }

    function hasUserData(f) {
        var key = normPath(f.path);
        return isFav(f.path) || !!(state.fileTags[key] && state.fileTags[key].length);
    }

    function keptCopy(group) {
        var i;
        for (i = 0; i < group.files.length; i++) if (hasUserData(group.files[i])) return group.files[i];
        return group.files[0];
    }

    function extraCopies() {
        var out = [];
        var groups = state.dupGroups || [];
        for (var g = 0; g < groups.length; g++) {
            var keep = keptCopy(groups[g]);
            for (var i = 0; i < groups[g].files.length; i++) {
                var f = groups[g].files[i];
                if (f !== keep) out.push(f);
            }
        }
        return out;
    }

    function dupGroupOf(path) {
        var n = normPath(path);
        var groups = state.dupGroups || [];
        for (var g = 0; g < groups.length; g++) {
            for (var i = 0; i < groups[g].files.length; i++) {
                if (normPath(groups[g].files[i].path) === n) return groups[g];
            }
        }
        return null;
    }

    function childProcess() {
        try { return nodeRequire ? nodeRequire("child_process") : null; } catch (e) { return null; }
    }

    function isWindows() {
        return !!(nodeOs && nodeOs.platform && nodeOs.platform() === "win32");
    }

    function revealInFinder(path) {
        var cp = childProcess();
        if (!cp) {
            showToast("Can't open the folder here", true);
            return;
        }
        if (isWindows()) cp.execFile("explorer.exe", ["/select," + path.replace(/\//g, "\\")], function () {});
        else cp.execFile("open", ["-R", path], function (err) {
            if (err) showToast("Can't open the folder", true);
        });
    }

    function appleQuote(s) {
        return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    }

    /* Into the Trash (Put Back works), never a hard delete. */
    function moveToTrash(paths, done) {
        var cp = childProcess();
        if (!cp || !paths.length) {
            done(paths.length ? new Error("no node") : null);
            return;
        }
        if (isWindows()) {
            var ps = "Add-Type -AssemblyName Microsoft.VisualBasic;" + paths.map(function (p) {
                return "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('" + String(p).replace(/'/g, "''") + "','OnlyErrorDialogs','SendToRecycleBin');";
            }).join("");
            cp.execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], function (err) { done(err); });
            return;
        }
        var list = paths.map(function (p) { return "POSIX file " + appleQuote(p); }).join(", ");
        cp.execFile("osascript", ["-e", 'tell application "Finder" to delete {' + list + "}"], function (err) {
            if (!err) return done(null);
            var failed = null;
            var trash = joinPath(nodeOs.homedir(), ".Trash");
            for (var i = 0; i < paths.length; i++) {
                if (!fileExists(paths[i])) continue;
                var dest = joinPath(trash, basename(paths[i]));
                if (fileExists(dest)) dest = joinPath(trash, stemOf(basename(paths[i])) + " " + Date.now() + extOf(basename(paths[i])));
                try { nodeFs.renameSync(paths[i], dest); } catch (eMv) { failed = eMv; }
            }
            done(failed);
        });
    }

    /* Favorites and tags of a deleted copy move to the copy that stays. */
    function moveUserData(fromPath, toPath) {
        var from = normPath(fromPath);
        var to = normPath(toPath);
        if (isFav(fromPath) && !isFav(toPath)) state.favorites.push(toPath);
        var tags = state.fileTags[from];
        if (tags && tags.length) {
            var merged = (state.fileTags[to] || []).slice();
            for (var i = 0; i < tags.length; i++) if (merged.indexOf(tags[i]) < 0) merged.push(tags[i]);
            state.fileTags[to] = merged;
        }
        rebuildFavSet();
    }

    function trashCopies(files) {
        if (!files.length) return;
        var paths = [];
        var i, g, stay, j;
        for (i = 0; i < files.length; i++) {
            g = dupGroupOf(files[i].path);
            stay = null;
            if (g) {
                for (j = 0; j < g.files.length; j++) {
                    if (files.indexOf(g.files[j]) < 0) { stay = g.files[j]; break; }
                }
            }
            if (!stay) continue;
            if (hasUserData(files[i])) moveUserData(files[i].path, stay.path);
            paths.push(files[i].path);
        }
        if (!paths.length) return;
        if (state.playingPath && paths.indexOf(state.playingPath) >= 0) pauseAudio();
        showToast("Moving to Trash…");
        moveToTrash(paths, function (err) {
            var left = 0;
            for (var k = 0; k < paths.length; k++) if (fileExists(paths[k])) left++;
            saveStore();
            if (err && left) showToast("Couldn't move " + left + " of " + paths.length + " to Trash", true);
            else showToast(paths.length === 1 ? "Moved to Trash" : paths.length + " copies moved to Trash");
            rescan();
        });
    }

    function countsByLib() {
        var map = {};
        map[ALL_ID] = 0;
        map[FAV_ID] = 0;
        map[TAGS_ID] = 0;
        for (var t in tagIndex) {
            if (tagIndex.hasOwnProperty(t)) map[TAGS_ID]++;
        }
        var seenAll = {};
        var seenLib = {};
        var seenFav = {};
        for (var i = 0; i < state.files.length; i++) {
            var f = state.files[i];
            var key = f.dupKey || normPath(f.path);
            var id = f.lib;
            if (!seenAll[key]) {
                seenAll[key] = true;
                map[ALL_ID]++;
            }
            if (!seenLib[id]) seenLib[id] = {};
            if (!seenLib[id][key]) {
                seenLib[id][key] = true;
                map[id] = (map[id] || 0) + 1;
            }
            if (isFav(f.path) && !seenFav[key]) {
                seenFav[key] = true;
                map[FAV_ID]++;
            }
        }
        for (var p = 0; p < state.pinnedTags.length; p++) {
            var tag = state.pinnedTags[p];
            map[tagId(tag)] = (tagIndex[tag] || []).length;
        }
        return map;
    }

    function tokensOf(q) {
        return String(q || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
    }

    function haystack(file) {
        return (file.name + " " + file.file + " " + file.rel + " " + file.libName + " " + (file.tags || []).join(" ")).toLowerCase();
    }

    function matches(file, tokens) {
        if (!tokens.length) return true;
        var h = haystack(file);
        for (var i = 0; i < tokens.length; i++) {
            if (h.indexOf(tokens[i]) < 0) return false;
        }
        return true;
    }

    function inActiveCategory(file) {
        if (state.activeFolder === ALL_ID || state.activeFolder === TAGS_ID) return false;
        if (state.activeFolder === FAV_ID) return isFav(file.path);
        return file.lib === state.activeFolder;
    }

    function activeCategoryLabel() {
        if (state.activeFolder === FAV_ID) return "★ Favorites";
        for (var i = 0; i < state.folders.length; i++) {
            if (state.folders[i].id === state.activeFolder) return state.folders[i].name;
        }
        return "";
    }

    function filtered() {
        var tokens = tokensOf(state.query);
        var searching = tokens.length > 0;
        var out = [];
        var priority = [];
        var rest = [];
        var seen = {};
        function firstCopy(f) {
            var key = f.dupKey || normPath(f.path);
            if (seen[key]) return false;
            seen[key] = true;
            return true;
        }
        if (state.activeFolder === TAGS_ID) return out;
        if (!searching && state.activeFolder === FAV_ID) {
            for (var i = 0; i < state.favorites.length; i++) {
                var fav = findFile(state.favorites[i]);
                if (!fav) continue;
                if (!fileMatchesSelectedTags(fav)) continue;
                if (!firstCopy(fav)) continue;
                out.push(fav);
            }
            return out;
        }
        for (var j = 0; j < state.files.length; j++) {
            var f = state.files[j];
            if (!searching && state.activeFolder !== ALL_ID && f.lib !== state.activeFolder) continue;
            if (!matches(f, tokens)) continue;
            if (!fileMatchesSelectedTags(f)) continue;
            if (!firstCopy(f)) continue;
            if (searching && inActiveCategory(f)) priority.push(f);
            else if (searching) rest.push(f);
            else out.push(f);
        }
        if (searching) return priority.concat(rest);
        return out;
    }

    function esc(s) {
        return String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function highlight(text, tokens) {
        var out = esc(text);
        if (!tokens.length) return out;
        for (var i = 0; i < tokens.length; i++) {
            var t = tokens[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (!t) continue;
            out = out.replace(new RegExp("(" + t + ")", "ig"), "<mark>$1</mark>");
        }
        return out;
    }

    function findFile(path) {
        var n = normPath(path);
        for (var i = 0; i < state.files.length; i++) {
            if (normPath(state.files[i].path) === n) return state.files[i];
        }
        return null;
    }

    function toFileUrl(p) {
        var s = String(p).replace(/\\/g, "/");
        if (/^[A-Za-z]:\//.test(s)) s = "/" + s;
        return "file://" + encodeURI(s).replace(/#/g, "%23");
    }

    function fmtTime(sec) {
        if (!isFinite(sec) || sec < 0) return "0:00";
        var s = Math.floor(sec);
        var m = Math.floor(s / 60);
        var r = s % 60;
        return m + ":" + (r < 10 ? "0" : "") + r;
    }

    function showToast(msg, isError) {
        var foot = document.getElementById("footMsg");
        if (!foot) return;
        foot.textContent = msg;
        foot.title = msg;
        foot.className = "foot-msg " + (isError ? "err" : "ok");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            foot.className = "foot-msg";
        }, 4000);
    }

    function setConnected(on) {
        var dot = document.getElementById("statusDot");
        if (!dot) return;
        dot.className = "dot" + (on ? " ok" : "");
        dot.setAttribute("data-tip", on ? "Connected to After Effects" : "Not connected");
        dot.removeAttribute("title");
    }

    function hostJsx() {
        try { return cs.getSystemPath(SystemPath.EXTENSION).replace(/\\/g, "/") + "/host/index.jsx"; }
        catch (e) { return ""; }
    }

    function checkHost() {
        var jsx = hostJsx();
        cs.evalScript("typeof plugSoundImport", function (res) {
            if (res === "function") { setConnected(true); return; }
            if (!jsx) { setConnected(false); return; }
            cs.evalScript("$.evalFile(" + JSON.stringify(jsx) + "); typeof plugSoundImport", function (res2) {
                setConnected(res2 === "function");
            });
        });
    }

    function reloadPanel() {
        if (reloadPanel.busy) return;
        reloadPanel.busy = true;
        var jsx = hostJsx();
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try { window.location.reload(); } catch (e) { reloadPanel.busy = false; }
        }
        if (jsx) cs.evalScript("$.evalFile(" + JSON.stringify(jsx) + ")", finish);
        else finish();
        setTimeout(finish, 1200);
    }

    var waveCtx = null;
    var waveCache = {};
    var wavePeaks = null;
    var wavePath = "";
    var waveLoadId = 0;
    var waveRaf = 0;
    var waveDragging = false;

    function getAudioCtx() {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!waveCtx) waveCtx = new AC();
        if (waveCtx.state === "suspended" && waveCtx.resume) {
            try { waveCtx.resume(); } catch (e) {}
        }
        return waveCtx;
    }

    function nodeToArrayBuffer(buf) {
        if (!buf) return null;
        if (buf instanceof ArrayBuffer) return buf;
        if (buf.buffer) return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        return null;
    }

    function readFileBuffer(path, cb) {
        if (nodeFs) {
            nodeFs.readFile(path, function (err, buf) {
                if (err) { cb(err); return; }
                cb(null, nodeToArrayBuffer(buf));
            });
            return;
        }
        try {
            var xhr = new XMLHttpRequest();
            xhr.open("GET", toFileUrl(path), true);
            xhr.responseType = "arraybuffer";
            xhr.onload = function () {
                if (xhr.status === 0 || xhr.status === 200) cb(null, xhr.response);
                else cb(new Error("read failed"));
            };
            xhr.onerror = function () { cb(new Error("read failed")); };
            xhr.send();
        } catch (e) {
            cb(e);
        }
    }

    function extractPeaks(buffer, count) {
        var ch0 = buffer.getChannelData(0);
        var ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
        var len = ch0.length;
        var peaks = new Array(count);
        var block = len / count;
        var max = 0.0001;
        for (var i = 0; i < count; i++) {
            var start = Math.floor(i * block);
            var end = Math.min(len, Math.floor((i + 1) * block));
            var peak = 0;
            var step = Math.max(1, Math.floor((end - start) / 64));
            for (var j = start; j < end; j += step) {
                var v = Math.abs(ch0[j]);
                if (ch1) v = (v + Math.abs(ch1[j])) * 0.5;
                if (v > peak) peak = v;
            }
            peaks[i] = peak;
            if (peak > max) max = peak;
        }
        for (var k = 0; k < count; k++) peaks[k] /= max;
        return peaks;
    }

    function findHitTime(buffer) {
        var ch0 = buffer.getChannelData(0);
        var ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
        var sr = buffer.sampleRate || 44100;
        var n = ch0.length;
        if (!n) return 0;
        var hop = Math.max(1, Math.floor(sr * 0.01));
        var win = hop * 2;
        var energies = [];
        var i, j, v, peak, step;
        for (i = 0; i + win <= n; i += hop) {
            peak = 0;
            step = Math.max(1, Math.floor(win / 40));
            for (j = 0; j < win; j += step) {
                v = Math.abs(ch0[i + j]);
                if (ch1) v = (v + Math.abs(ch1[i + j])) * 0.5;
                if (v > peak) peak = v;
            }
            energies.push({ t: i / sr, e: peak });
        }
        if (!energies.length) return 0;
        var maxE = 0.0001;
        var peakIdx = 0;
        for (i = 0; i < energies.length; i++) {
            if (energies[i].e > maxE) {
                maxE = energies[i].e;
                peakIdx = i;
            }
        }
        var maxFlux = 0.0001;
        var flux = [0];
        var d;
        for (i = 1; i < energies.length; i++) {
            d = energies[i].e - energies[i - 1].e;
            if (d < 0) d = 0;
            flux.push(d);
            if (d > maxFlux) maxFlux = d;
        }
        var eThresh = maxE * 0.42;
        var fThresh = maxFlux * 0.32;
        var k, m, end, best;
        for (k = 1; k < energies.length; k++) {
            if (energies[k].e < eThresh || flux[k] < fThresh) continue;
            end = Math.min(energies.length - 1, k + 8);
            best = k;
            for (m = k; m <= end; m++) {
                if (energies[m].e > energies[best].e) best = m;
            }
            return energies[best].t;
        }
        return energies[peakIdx].t;
    }

    function resamplePeaks(src, n) {
        if (!src || !src.length) return [];
        if (src.length === n) return src;
        var out = new Array(n);
        for (var i = 0; i < n; i++) {
            var a = Math.floor(i * src.length / n);
            var b = Math.max(a + 1, Math.floor((i + 1) * src.length / n));
            var m = 0;
            for (var j = a; j < b && j < src.length; j++) {
                if (src[j] > m) m = src[j];
            }
            out[i] = m;
        }
        return out;
    }

    function waveProgress() {
        var dur = audio.duration;
        if (!isFinite(dur) || dur <= 0) return 0;
        var t = audio.currentTime;
        if (!isFinite(t) || t < 0) return 0;
        if (t > dur) return 1;
        return t / dur;
    }

    function drawWave() {
        var canvas = els.wave;
        var wrap = els.waveWrap;
        if (!canvas || !wrap) return;
        var dpr = window.devicePixelRatio || 1;
        var w = wrap.clientWidth || 0;
        var h = wrap.clientHeight || 56;
        if (w < 8) return;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
            canvas.width = Math.max(1, Math.floor(w * dpr));
            canvas.height = Math.max(1, Math.floor(h * dpr));
            canvas.style.width = w + "px";
            canvas.style.height = h + "px";
        }
        var g = canvas.getContext("2d");
        if (!g) return;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);

        var mid = h / 2;
        var pad = 6;
        var inner = w - pad * 2;
        var progress = waveProgress();

        if (!wavePeaks || !wavePeaks.length) {
            g.strokeStyle = "#4a4a4a";
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(pad, mid);
            g.lineTo(w - pad, mid);
            g.stroke();
            return;
        }

        var bars = Math.max(48, Math.floor(inner / 3));
        var peaks = resamplePeaks(wavePeaks, bars);
        var gap = 1;
        var barW = Math.max(1, inner / bars - gap);

        for (var i = 0; i < peaks.length; i++) {
            var x = pad + i * (barW + gap);
            var amp = peaks[i];
            if (amp < 0.05) amp = 0.05;
            var bh = amp * (h * 0.42);
            var t = (i + 0.5) / peaks.length;
            g.fillStyle = t <= progress ? "#8ec8ff" : "#3d9eff";
            g.fillRect(x, mid - bh, barW, bh * 2);
        }

        var px = pad + progress * inner;
        g.save();
        g.strokeStyle = "rgba(255,255,255,0.92)";
        g.lineWidth = 1;
        g.setLineDash([2, 2]);
        g.beginPath();
        g.moveTo(px + 0.5, 3);
        g.lineTo(px + 0.5, h - 3);
        g.stroke();
        g.restore();
    }

    function startWaveTick() {
        if (waveRaf) return;
        function tick() {
            drawWave();
            if (!audio.paused && state.playingPath) {
                waveRaf = requestAnimationFrame(tick);
            } else {
                waveRaf = 0;
            }
        }
        waveRaf = requestAnimationFrame(tick);
    }

    function decodeBuffer(ab, ok, fail) {
        var ctx = getAudioCtx();
        if (!ctx) { fail(new Error("no audio context")); return; }
        var done = false;
        function onceOk(buf) {
            if (done) return;
            done = true;
            ok(buf);
        }
        function onceFail(err) {
            if (done) return;
            done = true;
            fail(err || new Error("decode failed"));
        }
        try {
            var p = ctx.decodeAudioData(ab, onceOk, onceFail);
            if (p && typeof p.then === "function") p.then(onceOk, onceFail);
        } catch (e) {
            onceFail(e);
        }
    }

    function loadWave(file) {
        if (!file) {
            wavePeaks = null;
            wavePath = "";
            drawWave();
            return;
        }
        var path = file.path;
        wavePath = path;
        if (waveCache[normPath(path)]) {
            wavePeaks = waveCache[normPath(path)];
            drawWave();
            return;
        }
        var id = ++waveLoadId;
        wavePeaks = null;
        drawWave();
        readFileBuffer(path, function (err, ab) {
            if (id !== waveLoadId) return;
            if (err || !ab) return;
            decodeBuffer(ab, function (buffer) {
                if (id !== waveLoadId) return;
                if (buffer && buffer.duration > 0) {
                    rememberDuration(file, buffer.duration);
                    syncAddVol(file);
                }
                var peaks = extractPeaks(buffer, 400);
                waveCache[normPath(path)] = peaks;
                wavePeaks = peaks;
                drawWave();
            }, function () {
                if (id !== waveLoadId) return;
                drawWave();
            });
        });
    }

    function seekWave(clientX) {
        if (!isFinite(audio.duration) || audio.duration <= 0) return;
        var rect = els.waveWrap.getBoundingClientRect();
        var t = (clientX - rect.left) / rect.width;
        if (t < 0) t = 0;
        if (t > 1) t = 1;
        try { audio.currentTime = t * audio.duration; } catch (e) {}
        drawWave();
        renderPlayer();
    }

    function renderFolders() {
        var counts = countsByLib();
        var html = "";
        function item(id, name, removable, path, extraClass) {
            var active = state.activeFolder === id ? " active" : "";
            var extra = extraClass ? " " + extraClass : "";
            var count = counts[id] || 0;
            html += '<div class="folder-item' + extra + active + '" data-id="' + esc(id) + '">' +
                '<span class="folder-name" title="' + esc(path || name) + '">' + esc(name) + "</span>" +
                '<span class="folder-count">' + count + "</span>";
            if (removable) {
                html += '<button class="folder-remove" data-remove="' + esc(id) + '" type="button" title="Remove">×</button>';
            }
            html += "</div>";
        }
        item(FAV_ID, "★ Favorites", false, "", "fav-folder");
        for (var p = 0; p < state.pinnedTags.length; p++) {
            var tag = state.pinnedTags[p];
            var tid = tagId(tag);
            var active = isSelectedTag(tag) ? " active" : "";
            html += '<div class="folder-item tag-folder' + active + '" data-id="' + esc(tid) + '">' +
                '<span class="folder-name" title="' + esc(tag) + '"># ' + esc(tag) + "</span>" +
                '<span class="folder-count">' + (counts[tid] || 0) + "</span>" +
                '<button class="folder-remove" data-unpin="' + esc(tag) + '" type="button" title="Unpin">×</button>' +
                "</div>";
        }
        item(TAGS_ID, "# Tags", false, "", "tags-folder");
        item(ALL_ID, "All", false, "");
        for (var i = 0; i < state.folders.length; i++) {
            var f = state.folders[i];
            item(f.id, f.name, true, f.path, "");
        }
        els.folderList.innerHTML = html;
        syncAddFolderZone();
    }

    function syncAddFolderZone() {
        var list = els.folderList;
        var btn = els.addFolderBtn;
        if (!list || !btn || list.clientHeight < 1) return;
        var docked = list.scrollHeight > list.clientHeight + 1;
        btn.classList.toggle("is-docked", docked);
    }

    function renderMeta() {
        els.resultsMeta.title = "";
        els.resultsMeta.classList.remove("link");
        if (state.dupView && !state.scanning) {
            var extra = extraCopies().length;
            els.resultsMeta.textContent = (state.dupGroups || []).length + " sounds · " + extra + (extra === 1 ? " extra copy" : " extra copies");
            return;
        }
        if (state.scanning) {
            els.resultsMeta.textContent = "Indexing…";
            return;
        }
        var n = filtered().length;
        var total = countsByLib()[ALL_ID];
        if (!state.folders.length) {
            els.resultsMeta.textContent = "Add a folder with sounds";
            return;
        }
        if (state.activeFolder === TAGS_ID) {
            var tags = filteredTags();
            var tagMeta = tags.length + " tags";
            if (state.selectedTags.length) tagMeta += " · #" + state.selectedTags.join(" #");
            els.resultsMeta.textContent = tagMeta;
            return;
        }
        if (state.selectedTags.length) {
            els.resultsMeta.textContent = n + " · #" + state.selectedTags.join(" #");
            return;
        }
        if (state.query) {
            els.resultsMeta.textContent = n + " of " + total;
        } else if (state.activeFolder === ALL_ID && state.dupHidden) {
            els.resultsMeta.textContent = n + " files · " + state.dupHidden + (state.dupHidden === 1 ? " duplicate" : " duplicates") + " hidden";
            els.resultsMeta.title = "Same name, size and audio in more than one folder. Each sound is listed once. Click to review and delete copies.";
            els.resultsMeta.classList.add("link");
        } else {
            els.resultsMeta.textContent = n + " files";
        }
    }

    function filteredTags() {
        var tokens = tokensOf(state.query);
        var tags = allTags();
        if (!tokens.length) return tags;
        var out = [];
        for (var i = 0; i < tags.length; i++) {
            var hay = tags[i].tag;
            var ok = true;
            for (var j = 0; j < tokens.length; j++) {
                if (hay.indexOf(tokens[j]) < 0) { ok = false; break; }
            }
            if (ok) out.push(tags[i]);
        }
        return out;
    }

    function rowHTML(f, tokens) {
        var cls = "row";
        if (f.path === state.selectedPath) cls += " selected";
        if (f.path === state.playingPath && !audio.paused) cls += " playing";
        var starred = isFav(f.path);
        return '<div class="' + cls + '" data-path="' + esc(f.path) + '">' +
            '<span class="row-play">' + (f.path === state.playingPath && !audio.paused ? "●" : "▶") + "</span>" +
            '<div class="row-text">' +
            '<div class="row-name">' + highlight(f.name, tokens) + "</div>" +
            "</div>" +
            '<button class="row-fav' + (starred ? " on" : "") + '" type="button" title="Favorite">★</button>' +
            "</div>";
    }

    function renderTagList() {
        renderMeta();
        var tags = filteredTags();
        if (state.scanning) {
            els.list.innerHTML = '<div class="empty">Indexing folders…</div>';
            return;
        }
        var html = '<div class="tag-cloud">';
        html += '<span class="chip assign-chip" data-new-tag="1">+ tag</span>';
        if (!tags.length) {
            html += "</div><div class=\"empty\">Type a name in + tag, or add folders.</div>";
            els.list.innerHTML = html;
            return;
        }
        if (tags.length > MAX_ROWS) tags = tags.slice(0, MAX_ROWS);
        for (var i = 0; i < tags.length; i++) {
            var t = tags[i];
            html += '<span class="chip' + (isPinned(t.tag) ? " pinned" : "") + (isSelectedTag(t.tag) ? " on" : "") + '" data-tag="' + esc(t.tag) + '">' +
                highlight(t.tag, tokensOf(state.query)) +
                '<span class="n">' + t.count + "</span>" +
                '<button class="chip-star' + (isPinned(t.tag) ? " on" : "") + '" type="button" data-pin-tag="' + esc(t.tag) + '" title="Pin tag">★</button>' +
                "</span>";
        }
        html += "</div>";
        els.list.innerHTML = html;
    }

    var ICO_REVEAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M22 8V13.81C21.12 13.3 20.1 13 19 13C15.69 13 13 15.69 13 19C13 19.34 13.04 19.67 13.09 20H4C2.9 20 2 19.11 2 18V6C2 4.89 2.89 4 4 4H10L12 6H20C21.1 6 22 6.89 22 8M16 18H18V22H20V18H22L19 15L16 18Z"/></svg>';
    var ICO_TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M9,8H11V17H9V8M13,8H15V17H13V8Z"/></svg>';

    function dupRowHTML(f, keep) {
        var cls = "row dup-row";
        if (f.path === state.selectedPath) cls += " selected";
        if (f.path === state.playingPath && !audio.paused) cls += " playing";
        var where = f.libName + (f.rel && f.rel !== f.libName ? " / " + f.rel : "");
        var badge = f === keep ? '<span class="dup-badge keep">keep</span>' : "";
        var trash = '<button class="dup-btn danger" type="button" data-trash="' + esc(f.path) + '" title="Move this copy to Trash">' + ICO_TRASH + "</button>";
        return '<div class="' + cls + '" data-path="' + esc(f.path) + '" title="' + esc(f.path) + '">' +
            '<span class="row-play">' + (f.path === state.playingPath && !audio.paused ? "●" : "▶") + "</span>" +
            '<div class="row-text"><div class="row-name">' + esc(where) + "</div></div>" +
            badge +
            '<button class="dup-btn" type="button" data-reveal="' + esc(f.path) + '" title="Show in ' + (isWindows() ? "Explorer" : "Finder") + '">' + ICO_REVEAL + "</button>" +
            trash +
            "</div>";
    }

    function renderDupList() {
        renderMeta();
        if (state.scanning) {
            els.list.innerHTML = '<div class="empty">Indexing folders…</div>';
            return;
        }
        var groups = state.dupGroups || [];
        var extra = extraCopies().length;
        var html = '<div class="dup-bar">' +
            '<button class="dup-back" type="button" data-dup-back="1">← All sounds</button>' +
            '<button class="dup-all" type="button" data-trash-all="1"' + (extra ? "" : " disabled") + ">" + ICO_TRASH +
            "<span>Trash extra copies" + (extra ? " (" + extra + ")" : "") + "</span></button>" +
            "</div>";
        if (!groups.length) {
            els.list.innerHTML = html + '<div class="empty">No duplicates left.</div>';
            return;
        }
        for (var g = 0; g < groups.length; g++) {
            var keep = keptCopy(groups[g]);
            html += '<div class="zone"><div class="zone-title">' + esc(groups[g].name) + " · " + groups[g].files.length + " copies</div>";
            for (var i = 0; i < groups[g].files.length; i++) html += dupRowHTML(groups[g].files[i], keep);
            html += "</div>";
        }
        els.list.innerHTML = html;
    }

    function setDupView(on) {
        state.dupView = !!on;
        els.list.scrollTop = 0;
        renderList();
    }

    function renderList() {
        if (state.dupView) {
            renderDupList();
            return;
        }
        if (state.activeFolder === TAGS_ID) {
            renderTagList();
            return;
        }
        var items = filtered();
        renderMeta();
        if (!state.folders.length) {
            els.list.innerHTML = '<div class="empty">Add folders with music, SFX, whooshes…</div>';
            return;
        }
        if (!items.length) {
            var emptyMsg = "No sounds match.";
            if (state.scanning) emptyMsg = "Indexing folders…";
            else if (state.activeFolder === FAV_ID && !state.query) emptyMsg = "Star a sound to keep it here.";
            else if (state.selectedTags.length) emptyMsg = "No sounds for these tags.";
            els.list.innerHTML = '<div class="empty">' + emptyMsg + "</div>";
            return;
        }
        var tokens = tokensOf(state.query);
        var groups = groupFiles(items);
        var html = "";
        var n = 0;
        var truncated = false;
        var singles = "";
        function flushSingles() {
            if (!singles) return;
            html += '<div class="zone">' + singles + "</div>";
            singles = "";
        }
        for (var gi = 0; gi < groups.length; gi++) {
            if (n >= MAX_ROWS && gi > 0) { truncated = true; break; }
            var g = groups[gi];
            if (g.files.length >= 2 || g.title) {
                flushSingles();
                html += '<div class="zone">';
                if (g.title) html += '<div class="zone-title">' + esc(g.title) + "</div>";
                for (var fi = 0; fi < g.files.length; fi++) html += rowHTML(g.files[fi], tokens);
                html += "</div>";
            } else {
                singles += rowHTML(g.files[0], tokens);
            }
            n += g.files.length;
        }
        flushSingles();
        if (truncated) {
            html += '<div class="empty">Showing ' + n + " of " + items.length + ". Type to narrow.</div>";
        }
        els.list.innerHTML = html;
    }

    function syncRowState() {
        var rows = els.list.querySelectorAll(".row");
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            var path = row.getAttribute("data-path");
            var playing = path === state.playingPath;
            if (path === state.selectedPath) row.classList.add("selected");
            else row.classList.remove("selected");
            if (playing) row.classList.add("playing");
            else row.classList.remove("playing");
            var icon = row.querySelector(".row-play");
            if (icon) icon.textContent = playing ? "●" : "▶";
            var star = row.querySelector(".row-fav");
            if (star) {
                if (isFav(path)) star.classList.add("on");
                else star.classList.remove("on");
            }
        }
    }

    function renderPlayer() {
        var file = findFile(state.selectedPath) || findFile(state.playingPath);
        var playing = !audio.paused && !!state.playingPath;
        els.playBtn.disabled = !file;
        els.favBtn.disabled = !file;
        if (file && isFav(file.path)) els.favBtn.classList.add("on");
        else els.favBtn.classList.remove("on");
        if (playing) els.playBtn.classList.add("is-playing");
        else els.playBtn.classList.remove("is-playing");
        if (!file) {
            els.playerName.textContent = "Pick a sound";
            els.playerPath.textContent = "Click to preview · double-click to add as precomp";
            els.playerTime.textContent = "";
            syncAddVol(null);
            if (!wavePath) drawWave();
            renderFileTags();
            return;
        }
        els.playerName.textContent = file.name;
        els.playerPath.textContent = file.libName + (file.rel ? " / " + file.rel : "");
        syncAddVol(file);
        if (playing || audio.duration) {
            var cur = isFinite(audio.currentTime) ? audio.currentTime : 0;
            var dur = isFinite(audio.duration) ? audio.duration : 0;
            els.playerTime.textContent = dur ? fmtTime(cur) + " / " + fmtTime(dur) : fmtTime(cur);
        } else {
            els.playerTime.textContent = "";
        }
        renderFileTags();
    }

    function pauseAudio() {
        try { audio.pause(); } catch (e) {}
        renderPlayer();
        syncRowState();
        drawWave();
    }

    function playFile(file, toggle) {
        if (!file) return;
        getAudioCtx();
        state.selectedPath = file.path;
        loadWave(file);
        var same = state.playingPath === file.path;
        if (same && !audio.paused) {
            if (toggle) pauseAudio();
            else {
                renderPlayer();
                syncRowState();
            }
            return;
        }
        if (same && audio.paused && isFinite(audio.currentTime) && audio.currentTime > 0.04) {
            var resume = audio.play();
            if (resume && typeof resume.catch === "function") {
                resume.catch(function () {
                    showToast("Can't play this file", true);
                });
            }
            renderPlayer();
            syncRowState();
            startWaveTick();
            return;
        }
        state.playingPath = file.path;
        audio.src = toFileUrl(file.path);
        var p = audio.play();
        if (p && typeof p.catch === "function") {
            p.catch(function () {
                showToast("Can't play this file", true);
            });
        }
        renderPlayer();
        syncRowState();
        startWaveTick();
    }

    function evalAE(script, callback) {
        function parseRes(res) {
            try { return JSON.parse(res); }
            catch (e) { return { error: res || "No response from After Effects" }; }
        }
        cs.evalScript(script, function (res) {
            var out = parseRes(res);
            if (out.error && String(out.error).indexOf("Host script not loaded") >= 0) {
                var host = cs.getSystemPath(SystemPath.EXTENSION).replace(/\\/g, "/") + "/host/index.jsx";
                cs.evalScript("$.evalFile(" + JSON.stringify(host) + ");" + script, function (res2) {
                    callback(parseRes(res2));
                });
                return;
            }
            callback(out);
        });
    }

    function runUtil(op, arg, quiet) {
        var host = cs.getSystemPath(SystemPath.EXTENSION).replace(/\\/g, "/") + "/host/index.jsx";
        var script = "(function(){try{$.evalFile(" + JSON.stringify(host) + ");}catch(eLoad){return '{\"error\":\"Host reload failed. Restart After Effects.\"}';}if(typeof plugSoundUtil!=='function')return '{\"error\":\"Host script not loaded. Restart After Effects.\"}';return plugSoundUtil(" +
            JSON.stringify(op) + "," + JSON.stringify(arg) + ");})()";
        evalAE(script, function (res) {
            if (res.error) {
                if (!quiet) showToast(res.error, true);
            } else if (!res.silent) showToast(res.msg || "Done", false);
            pollUtilState();
        });
    }

    var utilPollBusy = false;
    var utilPollAgain = false;
    var utilStateKey = "";

    function paintUtilState(state) {
        if (!els.utilsBody) return;
        var buttons = els.utilsBody.querySelectorAll(".util-ico[data-util]");
        var i, btn, key, on;
        for (i = 0; i < buttons.length; i++) {
            btn = buttons[i];
            key = btn.getAttribute("data-util");
            if (key === "removeAll") continue;
            on = !!(state && state.on && state[key]);
            if (key === "dip" && state && state.dips > 0) on = true;
            if (on) btn.classList.add("on");
            else btn.classList.remove("on");
            btn.setAttribute("aria-pressed", on ? "true" : "false");
            if (key === "dip") {
                var wrap = document.getElementById("dipWrap") || btn.parentNode;
                var nDip = (state && state.dips > 0) ? state.dips : 0;
                if (wrap && wrap.classList) {
                    if (on) wrap.classList.add("on");
                    else wrap.classList.remove("on");
                }
                var badge = document.getElementById("dipCount");
                if (badge) {
                    badge.textContent = nDip > 0 ? String(nDip) : "";
                    badge.hidden = nDip < 1;
                }
            }
        }
    }

    function pollUtilState() {
        if (utilPollBusy) {
            utilPollAgain = true;
            return;
        }
        var jsx = hostJsx();
        if (!jsx) return;
        utilPollBusy = true;
        var script = "(function(){try{if(typeof plugSoundUtilState!=='function'||typeof plugSoundHostVersion==='undefined'||plugSoundHostVersion!==49)$.evalFile(" + JSON.stringify(jsx) + ");}catch(eLoad){}var st='{\"on\":false}';try{st=plugSoundUtilState();}catch(eSt){}try{plugSoundDipLabels();}catch(eLab){}return st;})()";
        cs.evalScript(script, function (res) {
            utilPollBusy = false;
            var text = String(res || "");
            if (text !== utilStateKey) {
                utilStateKey = text;
                var state = { on: false };
                try { state = JSON.parse(text); } catch (eParse) {}
                paintUtilState(state);
            }
            if (utilPollAgain) {
                utilPollAgain = false;
                pollUtilState();
            }
        });
    }

    var importAt = 0;

    function importFile(file) {
        if (!file) return;
        var now = Date.now();
        if (now - importAt < 600) return;
        importAt = now;
        showToast("Adding…", false);
        function send(hit) {
            var gain = gainForFile(file);
            var host = cs.getSystemPath(SystemPath.EXTENSION).replace(/\\/g, "/") + "/host/index.jsx";
            var script = "(function(){try{$.evalFile(" + JSON.stringify(host) + ");}catch(eLoad){return '{\"error\":\"Host reload failed. Restart After Effects.\"}';}if(typeof plugSoundImport!=='function')return '{\"error\":\"Host script not loaded. Restart After Effects.\"}';return plugSoundImport(" +
                JSON.stringify(file.path) + "," +
                JSON.stringify(file.name || "") + "," +
                JSON.stringify(hit) + "," +
                JSON.stringify(gain) +
                ");})()";
            evalAE(script, function (res) {
                if (res.error) showToast(res.error, true);
                else {
                    var db = (typeof res.db === "number") ? res.db : gain;
                    showToast("Added: " + (res.name || file.name) + " · " + formatVol(db) + " dB", false);
                }
            });
        }
        readFileBuffer(file.path, function (err, ab) {
            if (err || !ab) {
                send(-1);
                return;
            }
            decodeBuffer(ab, function (buffer) {
                try {
                    if (buffer && buffer.duration > 0) rememberDuration(file, buffer.duration);
                    send(isMusicFile(file) ? -1 : findHitTime(buffer));
                } catch (eHit) { send(-1); }
            }, function () { send(-1); });
        });
    }

    function toggleFavorite(path) {
        if (!path) return;
        var n = normPath(path);
        var idx = -1;
        for (var i = 0; i < state.favorites.length; i++) {
            if (normPath(state.favorites[i]) === n) { idx = i; break; }
        }
        if (idx >= 0) {
            state.favorites.splice(idx, 1);
            delete state.favMeta[n];
        } else {
            var file = findFile(path);
            state.favorites.push(file ? file.path : path);
            if (file) ensureFavMeta(file);
        }
        rebuildFavSet();
        saveStore();
        renderFolders();
        renderPlayer();
        if (state.activeFolder === FAV_ID) renderList();
        else syncRowState();
    }

    function togglePinTag(tag) {
        tag = String(tag || "").toLowerCase();
        if (!tag) return;
        var idx = -1;
        for (var i = 0; i < state.pinnedTags.length; i++) {
            if (state.pinnedTags[i] === tag) { idx = i; break; }
        }
        if (idx >= 0) {
            state.pinnedTags.splice(idx, 1);
            if (state.activeFolder === tagId(tag)) state.activeFolder = TAGS_ID;
        } else {
            state.pinnedTags.push(tag);
        }
        rebuildPinSet();
        saveStore();
        renderFolders();
        if (state.activeFolder === TAGS_ID) renderTagList();
        else renderList();
        renderFileTags();
    }

    function rememberCustomTag(tag) {
        if (!tag) return;
        for (var i = 0; i < state.customTags.length; i++) {
            if (state.customTags[i] === tag) return;
        }
        state.customTags.push(tag);
    }

    function assignTag(path, tag) {
        tag = cleanTag(tag);
        if (!path || !tag) return false;
        var key = normPath(path);
        var hidden = (state.hiddenTags[key] || []).slice();
        var hi = -1;
        var i;
        for (i = 0; i < hidden.length; i++) if (hidden[i] === tag) hi = i;
        if (hi >= 0) {
            hidden.splice(hi, 1);
            if (hidden.length) state.hiddenTags[key] = hidden;
            else delete state.hiddenTags[key];
        }
        var file = findFile(path);
        var auto = file ? tagsForFile(file) : [];
        var inAuto = false;
        for (i = 0; i < auto.length; i++) if (auto[i] === tag) inAuto = true;
        if (!inAuto) {
            var extra = extraTags(path).slice();
            var found = false;
            for (i = 0; i < extra.length; i++) if (extra[i] === tag) found = true;
            if (!found) extra.push(tag);
            state.fileTags[key] = extra;
        }
        rememberCustomTag(tag);
        saveStore();
        rebuildTagIndex();
        renderFolders();
        renderFileTags();
        if (state.activeFolder === TAGS_ID) renderTagList();
        else renderList();
        return true;
    }

    function unassignTag(path, tag) {
        tag = cleanTag(tag);
        if (!path || !tag) return;
        var key = normPath(path);
        var extra = extraTags(path).slice();
        var next = [];
        for (var i = 0; i < extra.length; i++) if (extra[i] !== tag) next.push(extra[i]);
        if (next.length) state.fileTags[key] = next;
        else delete state.fileTags[key];
        var file = findFile(path);
        var auto = file ? tagsForFile(file) : [];
        var inAuto = false;
        for (var j = 0; j < auto.length; j++) if (auto[j] === tag) inAuto = true;
        if (inAuto) {
            var hidden = (state.hiddenTags[key] || []).slice();
            var has = false;
            for (var h = 0; h < hidden.length; h++) if (hidden[h] === tag) has = true;
            if (!has) hidden.push(tag);
            state.hiddenTags[key] = hidden;
        }
        saveStore();
        rebuildTagIndex();
        renderFolders();
        renderFileTags();
        if (state.activeFolder === TAGS_ID) renderTagList();
        else renderList();
    }

    function createTag(tag) {
        tag = cleanTag(tag);
        if (!tag) return "";
        rememberCustomTag(tag);
        saveStore();
        rebuildTagIndex();
        return tag;
    }

    function renderSelectedTags() {
        if (!els.selectedTagChips) return;
        var html = "";
        for (var i = 0; i < state.selectedTags.length; i++) {
            var t = state.selectedTags[i];
            html += '<span class="chip on" data-unselect-tag="' + esc(t) + '" title="Remove filter">' +
                esc(t) +
                '<button class="chip-x" type="button" data-unselect-tag="' + esc(t) + '" title="Remove filter">×</button>' +
                "</span>";
        }
        els.selectedTagChips.innerHTML = html;
    }

    function renderFileTags() {
        if (!els.fileTagChips) return;
        var file = findFile(state.selectedPath) || findFile(state.playingPath);
        els.tagInput.disabled = !file;
        var html = "";
        var n = 0;
        if (file) {
            var tags = file.tags || tagsOf(file);
            n = tags.length;
            for (var i = 0; i < tags.length; i++) {
                html += '<span class="chip' + (isSelectedTag(tags[i]) ? " on" : "") + '" data-open-tag="' + esc(tags[i]) + '">' +
                    esc(tags[i]) +
                    '<button class="chip-x" type="button" data-untag="' + esc(tags[i]) + '" title="Remove tag">×</button>' +
                    "</span>";
            }
        }
        els.fileTagChips.innerHTML = html;
        if (els.tagsToggle) {
            els.tagsToggle.textContent = n ? ("# " + n) : "#";
            els.tagsToggle.disabled = !file;
        }
        if (els.assignCurrentBtn) {
            var showAssign = !!(file && state.selectedTags.length);
            els.assignCurrentBtn.classList.toggle("hidden", !showAssign);
        }
        renderSelectedTags();
    }

    function rescan() {
        var notes = healLinkedFolders();
        if (notes.length) saveStore();
        if (notes.length) showToast("Relinked " + notes.join(" · "));
        scanAll(function () {
            rememberFolderHints();
            fillMissingAutoTags();
            saveStore();
            renderFolders();
            renderList();
            renderPlayer();
        });
    }

    function addFolder(path) {
        if (!path) return;
        path = resolveExistingDir(path);
        if (!dirExists(path)) {
            showToast("Folder not found", true);
            return;
        }
        for (var i = 0; i < state.folders.length; i++) {
            if (state.folders[i].path.replace(/\\/g, "/").toLowerCase() === path.replace(/\\/g, "/").toLowerCase()) {
                state.activeFolder = state.folders[i].id;
                saveStore();
                renderFolders();
                renderList();
                return;
            }
        }
        var folder = { id: folderId(path), name: basename(path), path: path };
        state.folders.push(folder);
        state.activeFolder = folder.id;
        saveStore();
        renderFolders();
        rescan();
    }

    function removeFolder(id) {
        state.folders = state.folders.filter(function (f) { return f.id !== id; });
        if (state.activeFolder === id) state.activeFolder = ALL_ID;
        saveStore();
        renderFolders();
        rescan();
    }

    els.search.addEventListener("input", function () {
        state.query = els.search.value;
        state.dupView = false;
        els.searchClear.classList.toggle("hidden", !state.query);
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderList, 60);
    });

    els.search.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
            els.search.value = "";
            state.query = "";
            els.searchClear.classList.add("hidden");
            renderList();
        } else if (e.key === "Enter") {
            if (state.activeFolder === TAGS_ID) {
                var tags = filteredTags();
                if (tags.length) toggleSelectedTag(tags[0].tag);
            } else {
                var items = filtered();
                if (items.length) importFile(items[0]);
            }
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            var first = filtered()[0];
            if (first) {
                state.selectedPath = first.path;
                playFile(first, false);
                els.list.focus();
            }
        }
    });

    els.searchClear.addEventListener("click", function () {
        els.search.value = "";
        state.query = "";
        els.searchClear.classList.add("hidden");
        els.search.focus();
        renderList();
    });

    els.refreshBtn.addEventListener("click", rescan);
    if (els.autoTagBtn) {
        els.autoTagBtn.addEventListener("click", function (e) {
            if (state.scanning) {
                showToast("Wait, indexing…");
                return;
            }
            var again = !!e.shiftKey;
            showToast(again ? "Clearing tags…" : "Looking for new files…");
            var notes = healLinkedFolders();
            if (notes.length) saveStore();
            scanAll(function () {
                rememberFolderHints();
                if (again) {
                    var n = retagAllFiles();
                    renderFolders();
                    renderList();
                    renderFileTags();
                    renderPlayer();
                    showToast(n ? ("Tagged " + n + " again") : "No sounds to tag");
                    return;
                }
                var result = applyAutoTagsToNewFiles();
                renderFolders();
                renderList();
                renderFileTags();
                renderPlayer();
                if (result.tagged) showToast("Tagged " + result.tagged);
                else showToast("Tags already saved");
            });
        });
    }

    els.addFolderBtn.addEventListener("click", function () {
        pickFolder(function (path) {
            if (path) addFolder(path);
        });
    });

    els.folderList.addEventListener("click", function (e) {
        var unpin = closestEl(e.target, "[data-unpin]");
        if (unpin) {
            e.stopPropagation();
            togglePinTag(unpin.getAttribute("data-unpin"));
            return;
        }
        var rm = closestEl(e.target, "[data-remove]");
        if (rm) {
            e.stopPropagation();
            removeFolder(rm.getAttribute("data-remove"));
            return;
        }
        var item = closestEl(e.target, ".folder-item");
        if (!item) return;
        var id = item.getAttribute("data-id");
        if (isTagId(id)) {
            toggleSelectedTag(tagFromId(id));
            return;
        }
        state.activeFolder = id;
        state.dupView = false;
        saveStore();
        renderFolders();
        renderList();
        renderFileTags();
    });

    var lastRowClickAt = 0;
    var lastRowClickPath = "";
    var skipClick = false;

    els.list.addEventListener("mousedown", function (e) {
        if (e.button !== 0) return;
        if (closestEl(e.target, ".row-fav") || closestEl(e.target, ".chip") || closestEl(e.target, ".dup-btn")) {
            e.stopPropagation();
            return;
        }
        var row = closestEl(e.target, ".row");
        if (!row) return;
        if (e.detail > 1) e.preventDefault();
        var file = findFile(row.getAttribute("data-path"));
        if (!file) return;
        var now = Date.now();
        if (file.path === lastRowClickPath && now - lastRowClickAt < 500) {
            lastRowClickAt = 0;
            lastRowClickPath = "";
            skipClick = true;
            cancelRowPlay();
            importFile(file);
            return;
        }
        lastRowClickAt = now;
        lastRowClickPath = file.path;
    });

    els.resultsMeta.addEventListener("click", function () {
        if (els.resultsMeta.classList.contains("link")) setDupView(true);
    });

    els.list.addEventListener("click", function (e) {
        if (closestEl(e.target, "[data-dup-back]")) {
            setDupView(false);
            return;
        }
        if (closestEl(e.target, "[data-trash-all]")) {
            var extra = extraCopies();
            if (!extra.length) return;
            if (!window.confirm("Move " + extra.length + " extra " + (extra.length === 1 ? "copy" : "copies") + " to Trash?\nOne copy of each sound stays; favorites and tags move to it.")) return;
            trashCopies(extra);
            return;
        }
        var trashBtn = closestEl(e.target, "[data-trash]");
        if (trashBtn) {
            skipClick = false;
            var tf = findFile(trashBtn.getAttribute("data-trash"));
            if (tf) trashCopies([tf]);
            return;
        }
        var revealBtn = closestEl(e.target, "[data-reveal]");
        if (revealBtn) {
            skipClick = false;
            revealInFinder(revealBtn.getAttribute("data-reveal"));
            return;
        }
        if (closestEl(e.target, ".dup-btn")) return;
        var pin = closestEl(e.target, "[data-pin-tag]");
        if (pin) {
            e.stopPropagation();
            skipClick = false;
            togglePinTag(pin.getAttribute("data-pin-tag"));
            return;
        }
        if (closestEl(e.target, "[data-new-tag]")) {
            e.stopPropagation();
            skipClick = false;
            var name = window.prompt("New tag", "");
            var tag = createTag(name);
            if (tag) {
                var sel = findFile(state.selectedPath) || findFile(state.playingPath);
                if (sel) assignTag(sel.path, tag);
                else {
                    renderFolders();
                    renderTagList();
                }
            }
            return;
        }
        var star = closestEl(e.target, ".row-fav");
        if (star) {
            e.stopPropagation();
            skipClick = false;
            var starRow = closestEl(star, ".row");
            if (starRow && starRow.getAttribute("data-path")) {
                toggleFavorite(starRow.getAttribute("data-path"));
            }
            return;
        }
        var tagChip = closestEl(e.target, "[data-tag]");
        if (tagChip) {
            var tagName = tagChip.getAttribute("data-tag");
            if (tagName) toggleSelectedTag(tagName);
            return;
        }
        if (skipClick) {
            skipClick = false;
            return;
        }
        var row = closestEl(e.target, ".row");
        if (!row) return;
        var file = findFile(row.getAttribute("data-path"));
        if (file) armRowPlay(file);
    });

    var rowPlayTimer = 0;

    function armRowPlay(file) {
        clearTimeout(rowPlayTimer);
        state.selectedPath = file.path;
        loadWave(file);
        renderPlayer();
        syncRowState();
        rowPlayTimer = setTimeout(function () {
            rowPlayTimer = 0;
            playFile(file, false);
        }, 280);
    }

    function cancelRowPlay() {
        clearTimeout(rowPlayTimer);
        rowPlayTimer = 0;
        if (state.playingPath && !audio.paused) pauseAudio();
    }

    els.list.addEventListener("dblclick", function (e) {
        if (closestEl(e.target, ".row-fav") || closestEl(e.target, ".chip") || closestEl(e.target, ".dup-btn")) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        e.preventDefault();
        clearTimeout(rowPlayTimer);
        rowPlayTimer = 0;
        if (state.playingPath && !audio.paused) pauseAudio();
        var row = closestEl(e.target, ".row");
        if (!row) return;
        importFile(findFile(row.getAttribute("data-path")));
    });

    els.playBtn.addEventListener("click", function () {
        var file = findFile(state.selectedPath) || findFile(state.playingPath);
        if (file) playFile(file, true);
    });

    els.favBtn.addEventListener("click", function () {
        var file = findFile(state.selectedPath) || findFile(state.playingPath);
        if (file) toggleFavorite(file.path);
    });

    if (els.tagsToggle) {
        els.tagsToggle.addEventListener("click", function () {
            if (!els.fileTags) return;
            var open = els.fileTags.classList.toggle("collapsed") === false;
            els.tagsToggle.setAttribute("aria-expanded", open ? "true" : "false");
            els.tagsToggle.setAttribute("data-tip", open ? "Hide tags" : "Show tags");
        });
    }

    els.tagInput.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" && e.keyCode !== 13) return;
        e.preventDefault();
        e.stopPropagation();
        var file = findFile(state.selectedPath) || findFile(state.playingPath);
        if (!file) return;
        if (assignTag(file.path, els.tagInput.value)) els.tagInput.value = "";
    });

    els.assignCurrentBtn.addEventListener("click", function () {
        var file = findFile(state.selectedPath) || findFile(state.playingPath);
        if (!file || !state.selectedTags.length) return;
        for (var i = 0; i < state.selectedTags.length; i++) {
            assignTag(file.path, state.selectedTags[i]);
        }
    });

    if (els.selectedTagChips) {
        els.selectedTagChips.addEventListener("click", function (e) {
            var unselect = closestEl(e.target, "[data-unselect-tag]");
            if (!unselect) return;
            e.stopPropagation();
            toggleSelectedTag(unselect.getAttribute("data-unselect-tag"));
        });
    }

    els.fileTagChips.addEventListener("click", function (e) {
        var un = closestEl(e.target, "[data-untag]");
        if (un) {
            e.stopPropagation();
            var file = findFile(state.selectedPath) || findFile(state.playingPath);
            if (file) unassignTag(file.path, un.getAttribute("data-untag"));
            return;
        }
        var open = closestEl(e.target, "[data-open-tag]");
        if (open) {
            toggleSelectedTag(open.getAttribute("data-open-tag"));
        }
    });

    document.addEventListener("keydown", function (e) {
        if (e.target === els.search || e.target === els.tagInput || e.target === els.volStep || e.target === els.volSfx || e.target === els.volMusic) return;
        if (e.key === " " || e.code === "Space") {
            e.preventDefault();
            var file = findFile(state.selectedPath);
            if (file) playFile(file, true);
        } else if (e.key === "Enter") {
            var file2 = findFile(state.selectedPath);
            if (file2) importFile(file2);
        } else if (e.key === "f" || e.key === "F") {
            var file3 = findFile(state.selectedPath);
            if (file3) toggleFavorite(file3.path);
        }
    });

    audio.addEventListener("loadedmetadata", function () {
        var file = findFile(state.playingPath);
        if (!file || !(audio.duration > 0)) return;
        rememberDuration(file, audio.duration);
        syncAddVol(file);
    });
    audio.addEventListener("timeupdate", function () {
        renderPlayer();
        if (!waveRaf) drawWave();
    });
    audio.addEventListener("ended", function () {
        state.playingPath = "";
        renderPlayer();
        syncRowState();
        drawWave();
    });
    audio.addEventListener("error", function () {
        if (state.playingPath) showToast("Can't play this file", true);
        state.playingPath = "";
        renderPlayer();
        syncRowState();
        drawWave();
    });

    els.waveWrap.addEventListener("mousedown", function (e) {
        if (e.button !== 0) return;
        waveDragging = true;
        seekWave(e.clientX);
    });
    document.addEventListener("mousemove", function (e) {
        if (!waveDragging) return;
        seekWave(e.clientX);
    });
    document.addEventListener("mouseup", function () {
        waveDragging = false;
    });

    window.addEventListener("resize", function () {
        drawWave();
        syncAddFolderZone();
    });

    (function bindTips() {
        var tip = document.createElement("div");
        tip.className = "tip hidden";
        tip.setAttribute("role", "tooltip");
        document.body.appendChild(tip);
        var timer = 0;
        var current = null;
        var delay = 450;

        function hide() {
            clearTimeout(timer);
            timer = 0;
            current = null;
            tip.classList.add("hidden");
        }

        function place(el) {
            var text = el.getAttribute("data-tip");
            if (!text) return;
            tip.textContent = text;
            tip.classList.remove("hidden");
            tip.style.left = "-999px";
            tip.style.top = "0";
            var r = el.getBoundingClientRect();
            var tw = tip.offsetWidth;
            var th = tip.offsetHeight;
            var pad = 6;
            var x = r.left + (r.width - tw) / 2;
            var y = r.bottom + 6;
            if (x < pad) x = pad;
            if (x + tw > window.innerWidth - pad) x = Math.max(pad, window.innerWidth - pad - tw);
            if (y + th > window.innerHeight - pad) y = Math.max(pad, r.top - th - 6);
            tip.style.left = Math.round(x) + "px";
            tip.style.top = Math.round(y) + "px";
        }

        document.addEventListener("mouseover", function (e) {
            var el = closestEl(e.target, "[data-tip]");
            if (!el || el === current) return;
            hide();
            current = el;
            timer = setTimeout(function () {
                timer = 0;
                if (current === el) place(el);
            }, delay);
        });
        document.addEventListener("mouseout", function (e) {
            if (!current) return;
            var to = e.relatedTarget;
            if (to && current.contains && current.contains(to)) return;
            if (closestEl(e.target, "[data-tip]") !== current && e.target !== current) return;
            hide();
        });
        document.addEventListener("mousedown", hide);
        window.addEventListener("blur", hide);
    })();

    if (els.utilsBody) {
        els.utilsBody.addEventListener("click", function (e) {
            var btn = closestEl(e.target, "[data-util]");
            if (!btn) return;
            var op = btn.getAttribute("data-util");
            var shift = !!e.shiftKey;
            var step = parseFloat(els.volStep && els.volStep.value);
            if (!isFinite(step) || step === 0) step = 1;
            if (op === "volUp") runUtil("vol", step);
            else if (op === "volDown") runUtil("vol", -step);
            else if (op === "panLR") runUtil("panLR", shift ? 1 : 0);
            else if (op === "panRL") runUtil("panRL", shift ? 1 : 0);
            else if (op === "delay") runUtil(shift ? "delayOff" : "delay", 0);
            else if (op === "mod") runUtil(shift ? "modOff" : "mod", 0);
            else if (op === "fadeIn") runUtil(shift ? "fadeInOff" : "fadeIn", 0);
            else if (op === "fadeOut") runUtil(shift ? "fadeOutOff" : "fadeOut", 0);
            else if (op === "fadeIO") runUtil(shift ? "fadeIOOff" : "fadeIO", 0);
            else if (op === "outro") runUtil(shift ? "outroOff" : "outro", shift ? 0 : pickOutroPack());
            else if (op === "dip") runUtil(shift ? "dipOff" : "dip", shift ? 0 : -20);
            else runUtil(op, 0);
        });
    }

    if (els.volStep) {
        try {
            var savedVol = localStorage.getItem("plugsound.volStep");
            if (savedVol) els.volStep.value = savedVol;
        } catch (eVol) {}
        els.volStep.addEventListener("change", function () {
            try { localStorage.setItem("plugsound.volStep", els.volStep.value); } catch (e2) {}
            if (storeReady) saveStore();
        });
    }

    function commitAddVol(kind) {
        var input = volInputFor(kind);
        writeAddVol(kind, input ? input.value : 0, true);
    }

    function bindAddVolInput(kind) {
        var input = volInputFor(kind);
        if (!input) return;
        input.addEventListener("change", function () { commitAddVol(kind); });
        input.addEventListener("keydown", function (e) {
            if (e.key !== "Enter") return;
            e.preventDefault();
            commitAddVol(kind);
            input.blur();
        });
    }

    (function loadAddVol() {
        var sfx = "0";
        var music = "0";
        var resetMusic = false;
        try {
            var savedSfx = localStorage.getItem("plugsound.volSfx");
            var savedMusic = localStorage.getItem("plugsound.volMusic");
            if (savedSfx != null && String(savedSfx) !== "") sfx = savedSfx;
            if (savedMusic != null && String(savedMusic) !== "") music = savedMusic;
            if (localStorage.getItem("plugsound.musicDefault0") !== "1") {
                if (music === "-5" || music === "-5.0") {
                    music = "0";
                    resetMusic = true;
                }
                localStorage.setItem("plugsound.musicDefault0", "1");
            }
        } catch (eAdd) {}
        writeAddVol("sfx", sfx, false);
        writeAddVol("music", music, resetMusic);
    })();
    bindAddVolInput("sfx");
    bindAddVolInput("music");
    if (els.addVol) {
        els.addVol.addEventListener("click", function (e) {
            var btn = closestEl(e.target, "[data-vol]");
            if (!btn) return;
            var kind = btn.getAttribute("data-vol") === "music" ? "music" : "sfx";
            var dir = Number(btn.getAttribute("data-dir"));
            if (!dir) return;
            writeAddVol(kind, readAddVol(kind) + dir, true);
        });
    }

    var saved = loadStore();
    if (saved && saved.folders && saved.folders.length) {
        state.folders = saved.folders;
        state.activeFolder = saved.activeFolder || ALL_ID;
    } else {
        state.folders = [];
        state.activeFolder = ALL_ID;
    }
    if (saved && saved.favorites && saved.favorites.length) {
        state.favorites = saved.favorites.map(function (fp) {
            var wav = compressedToWavPath(fp);
            if (wav !== fp && fileExists(wav)) return wav;
            return fp;
        });
        rebuildFavSet();
    }
    if (saved && saved.favMeta) {
        var fm = saved.favMeta;
        var fmk, fmn, wavKey;
        state.favMeta = {};
        for (fmk in fm) {
            if (!fm.hasOwnProperty(fmk)) continue;
            wavKey = compressedToWavPath(fmk);
            if (wavKey !== fmk && !fileExists(wavKey)) wavKey = fmk;
            fmn = normPath(wavKey);
            state.favMeta[fmn] = fm[fmk];
        }
    }
    if (saved && saved.settings) {
        if (saved.settings.volSfx != null && saved.settings.volSfx !== "") writeAddVol("sfx", saved.settings.volSfx, false);
        if (saved.settings.volMusic != null && saved.settings.volMusic !== "") writeAddVol("music", saved.settings.volMusic, false);
        if (saved.settings.volStep != null && saved.settings.volStep !== "" && els.volStep) {
            els.volStep.value = String(saved.settings.volStep);
        }
    }
    if (saved && saved.pinnedTags && saved.pinnedTags.length) {
        state.pinnedTags = saved.pinnedTags;
        rebuildPinSet();
    }
    if (saved && saved.fileTags) state.fileTags = remapPathKeys(saved.fileTags);
    if (saved && saved.hiddenTags) state.hiddenTags = remapPathKeys(saved.hiddenTags);
    if (saved && saved.knownFiles) {
        var kf = saved.knownFiles;
        var ki, kk;
        if (Object.prototype.toString.call(kf) === "[object Array]") {
            for (ki = 0; ki < kf.length; ki++) {
                state.knownFiles[canonicalStorePath(kf[ki])] = true;
            }
        } else {
            for (kk in kf) {
                if (kf.hasOwnProperty(kk)) state.knownFiles[canonicalStorePath(kk)] = true;
            }
        }
    }
    if (saved && saved.customTags && saved.customTags.length) state.customTags = saved.customTags;
    if (saved && saved.selectedTags && saved.selectedTags.length) {
        var loadedTags = [];
        var li;
        for (li = 0; li < saved.selectedTags.length; li++) {
            var loaded = cleanTag(saved.selectedTags[li]);
            if (loaded && loadedTags.indexOf(loaded) < 0) loadedTags.push(loaded);
        }
        state.selectedTags = loadedTags;
    }
    if (isTagId(state.activeFolder)) {
        var migrated = cleanTag(tagFromId(state.activeFolder));
        if (migrated && !isSelectedTag(migrated)) state.selectedTags.push(migrated);
        state.activeFolder = ALL_ID;
    }
    if (!storeBroken && (state.folders.length || state.favorites.length || state.pinnedTags.length || state.selectedTags.length || (saved && saved.fileTags) || (saved && saved.settings))) saveStore();
    storeReady = true;

    var reloadBtn = document.getElementById("panelReload");
    if (reloadBtn) reloadBtn.addEventListener("click", reloadPanel);

    renderFolders();
    renderList();
    renderFileTags();
    renderPlayer();
    drawWave();
    rescan();
    checkHost();
    pollUtilState();
    setInterval(pollUtilState, 500);
    setTimeout(function () {
        els.search.focus();
        drawWave();
    }, 50);
})();
