/* Duplicator — panel logic */
(function () {
    "use strict";

    var STORE = "zwissknife.duplicator.v1";
    var cs = new CSInterface();
    var busy = false;
    var connected = false;
    var treeData = null;
    var projectNames = [];
    var flat = [];
    var checked = {};
    var customNames = {};
    var expanded = {};
    var lastPeek = { sig: "" };
    var pollTimer = null;
    var panelFocused = false;
    var keepStatus = false;
    var chainForced = false;
    var chainSaved = true;

    var els = {
        head: document.getElementById("head"),
        rootName: document.getElementById("rootName"),
        rootSub: document.getElementById("rootSub"),
        btnOther: document.getElementById("btnOther"),
        viewSwitch: document.getElementById("viewSwitch"),
        viewTimeline: document.getElementById("viewTimeline"),
        viewProject: document.getElementById("viewProject"),
        foot: document.querySelector(".foot"),
        statusDot: document.getElementById("statusDot"),
        panelVersion: document.getElementById("panelVersion"),
        tree: document.getElementById("tree"),
        btnAll: document.getElementById("btnAll"),
        btnNested: document.getElementById("btnNested"),
        btnNone: document.getElementById("btnNone"),
        btnExpand: document.getElementById("btnExpand"),
        btnCollapse: document.getElementById("btnCollapse"),
        btnReload: document.getElementById("btnReload"),
        btnRun: document.getElementById("btnRun"),
        btnRunLabel: document.getElementById("btnRunLabel"),
        modeRow: document.getElementById("modeRow"),
        renameValue: document.getElementById("renameValue"),
        renameFind: document.getElementById("renameFind"),
        chain: document.getElementById("chain"),
        chainWrap: document.getElementById("chainWrap"),
        copies: document.getElementById("copies"),
        copiesMinus: document.getElementById("copiesMinus"),
        copiesPlus: document.getElementById("copiesPlus"),
        replaceSel: document.getElementById("replaceSel"),
        replaceSelWrap: document.getElementById("replaceSelWrap"),
        renameSave: document.getElementById("renameSave"),
        clearValue: document.getElementById("clearValue"),
        clearFind: document.getElementById("clearFind"),
        status: document.getElementById("status")
    };

    var persisted = {};
    var state = loadState();

    function cepResult(raw) {
        if (raw == null) return { err: 1, data: null };
        var r = raw;
        if (typeof r === "string") {
            try { r = JSON.parse(r); } catch (e) { return { err: 1, data: null }; }
        }
        if (!r || typeof r !== "object") return { err: 1, data: null };
        return { err: r.err, data: r.data };
    }

    function cleanPath(p) {
        p = String(p || "").replace(/\\/g, "/");
        p = p.replace(/^file:\/\//i, "");
        if (/^\/[A-Za-z]:\//.test(p)) p = p.slice(1);
        return p.replace(/\/+$/, "");
    }

    function storeDir() {
        var base = "";
        try { base = cleanPath(cs.getSystemPath("userData")); } catch (e) {}
        if (!base) {
            try { base = cleanPath(cs.getSystemPath("myDocuments")); } catch (e2) {}
        }
        return base ? base + "/ZwissKnife/data/dup" : "";
    }

    function storeFile() {
        var dir = storeDir();
        return dir ? dir + "/settings.json" : "";
    }

    function readStoreFile() {
        var p = storeFile();
        var r, text;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.readFile) return null;
        r = cepResult(window.cep.fs.readFile(p, "UTF-8"));
        if (!r || r.err !== 0) r = cepResult(window.cep.fs.readFile(p));
        if (!r || r.err !== 0 || r.data == null) return null;
        text = r.data;
        if (typeof text !== "string") return (typeof text === "object") ? text : null;
        if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
        try { return JSON.parse(text); } catch (e) { return null; }
    }

    function ensureStoreDir() {
        var dir = storeDir();
        var st, made;
        if (!dir || !window.cep || !window.cep.fs) return false;
        if (window.cep.fs.stat) {
            st = cepResult(window.cep.fs.stat(dir));
            if (st && st.err === 0) return true;
        }
        if (!window.cep.fs.makedir) return false;
        made = cepResult(window.cep.fs.makedir(dir));
        if (made && made.err === 0) return true;
        st = window.cep.fs.stat ? cepResult(window.cep.fs.stat(dir)) : null;
        return !!(st && st.err === 0);
    }

    function writeStoreFile(data) {
        var p = storeFile();
        var body, w;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.writeFile) return false;
        if (!ensureStoreDir()) return false;
        body = JSON.stringify(data);
        w = cepResult(window.cep.fs.writeFile(p, body, "UTF-8"));
        if (!w || w.err !== 0) w = cepResult(window.cep.fs.writeFile(p, body));
        return !!(w && w.err === 0);
    }

    function readMemoryStore() {
        try {
            var data = JSON.parse(window.localStorage.getItem(STORE) || "");
            return data && typeof data === "object" ? data : null;
        } catch (e) {
            return null;
        }
    }

    function storeHasData(data) {
        var k;
        if (!data || typeof data !== "object") return false;
        for (k in data) {
            if (Object.prototype.hasOwnProperty.call(data, k)) return true;
        }
        return false;
    }

    function storeFileMissing() {
        var p = storeFile();
        var st;
        if (!p || !window.cep || !window.cep.fs || !window.cep.fs.stat) return false;
        st = cepResult(window.cep.fs.stat(p));
        return !(st && st.err === 0);
    }

    function loadState() {
        var disk = readStoreFile();
        var mem = readMemoryStore();
        var data = storeHasData(disk) ? disk : (storeHasData(mem) ? mem : {});
        var out = {
            mode: "suffix",
            value: "",
            find: "",
            chain: true,
            replaceSel: true
        };
        if (!storeHasData(data)) {
            data = {
                mode: out.mode,
                value: out.value,
                find: out.find,
                chain: out.chain,
                replaceSel: out.replaceSel
            };
        }
        if (storeFileMissing()) writeStoreFile(data);
        persisted = data;
        if (data.mode === "suffix" || data.mode === "prefix") out.mode = data.mode;
        if (typeof data.value === "string") out.value = data.value;
        if (typeof data.find === "string") out.find = data.find;
        if (typeof data.chain === "boolean") out.chain = data.chain;
        if (typeof data.replaceSel === "boolean") out.replaceSel = data.replaceSel;
        out.saved = { mode: out.mode, value: out.value, find: out.find };
        return out;
    }

    function writeStore(patch) {
        var k, raw;
        for (k in patch) {
            if (Object.prototype.hasOwnProperty.call(patch, k)) persisted[k] = patch[k];
        }
        raw = JSON.stringify(persisted);
        try { window.localStorage.setItem(STORE, raw); } catch (e) {}
        return writeStoreFile(persisted);
    }

    function saveState() {
        writeStore({
            chain: chainForced ? chainSaved : els.chain.checked,
            replaceSel: els.replaceSel.checked
        });
    }

    function renameFields() {
        return {
            mode: state.mode,
            value: els.renameValue.value,
            find: els.renameFind.value
        };
    }

    function renameDirty() {
        var now = renameFields();
        return now.mode !== state.saved.mode || now.value !== state.saved.value ||
            now.find !== state.saved.find;
    }

    function syncSaveBtn() {
        els.renameSave.classList.toggle("is-dirty", renameDirty());
    }

    function saveDefaults() {
        var now = renameFields();
        var onDisk = writeStore(now);
        state.saved = { mode: now.mode, value: now.value, find: now.find };
        syncSaveBtn();
        var valueBit = trimVal(now.value) ? "“" + now.value + "”" : "empty";
        var findBit = trimVal(now.find) ? "find “" + now.find + "”" : "find empty";
        if (onDisk) setStatus("Saved: " + now.mode + ", " + valueBit + ", " + findBit, "ok");
        else setStatus("Could not keep the names for the next launch.", "err");
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                var out;
                try { out = JSON.parse(res); }
                catch (e) {
                    out = { ok: false, error: String(res || "Bad response from AE") };
                }
                resolve(out);
            });
        });
    }

    function callAE(fn, payload) {
        if (payload === undefined) return evalAE(fn + "()");
        return evalAE(fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    function hostJsxPath() {
        var root = "";
        try { root = cs.getSystemPath("extension") || ""; } catch (e) {}
        if (!root) return "";
        return String(root).replace(/\\/g, "/") + "/host/index.jsx";
    }

    function reloadPanel() {
        if (busy) return;
        busy = true;
        if (els.btnReload) els.btnReload.disabled = true;
        setStatus("Reloading panel…");

        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            var base = String(window.location.href).split("?")[0];
            window.location.replace(base + "?v=" + Date.now());
        }

        var jsx = hostJsxPath();
        if (jsx) {
            var cmd = "try { $.evalFile(" + JSON.stringify(jsx) + "); \"ok\"; } catch (e) { String(e); }";
            cs.evalScript(cmd, finish);
        } else {
            finish();
        }
        setTimeout(finish, 1200);
    }

    function setStatus(text, kind) {
        els.status.textContent = text || "";
        els.status.title = text || "";
        els.status.className = "status" + (kind ? " " + kind : "");
        if (els.foot) els.foot.classList.toggle("is-on", !!text);
    }

    function setHead(name, sub) {
        els.rootName.textContent = name;
        els.rootSub.textContent = sub || "";
        if (els.head) {
            els.head.title = sub
                ? (name + " · " + sub)
                : "Select compositions in Project, or precomp layers in the active viewer.";
        }
    }

    function syncOther() {
        var both = treeData && treeData.timelineLock && treeData.projectLock;
        var name = !both && treeData && treeData.altName;
        if (!els.btnOther) return;
        if (!name) {
            els.btnOther.hidden = true;
            els.btnOther.textContent = "";
            return;
        }
        els.btnOther.hidden = false;
        els.btnOther.textContent = name;
        setTip(els.btnOther, "Show " + name);
    }

    function syncViewSwitch() {
        var both = treeData && treeData.timelineLock && treeData.projectLock;
        if (!els.viewSwitch) return;
        els.viewSwitch.hidden = !both;
        if (!both) return;
        var onTimeline = treeData.src === "viewer" && !!treeData.parentId;
        els.viewTimeline.classList.toggle("is-on", onTimeline);
        els.viewProject.classList.toggle("is-on", !onTimeline);
        setTip(els.viewTimeline, treeData.timelineName ? ("Timeline: " + treeData.timelineName) : "Selected layer");
        setTip(els.viewProject, treeData.projectName ? ("Project: " + treeData.projectName) : "Project selection");
    }

    function lockView(which) {
        if (busy || !which) return;
        evalAE("dupLock(" + JSON.stringify(which) + ")").then(function () {
            return loadTree();
        });
    }

    function syncReplaceSel() {
        var on = isLayerContext();
        els.replaceSel.disabled = !on;
        if (els.replaceSelWrap) {
            els.replaceSelWrap.classList.toggle("is-disabled", !on);
            setTip(els.replaceSelWrap, on
                ? "Copy this comp and swap the selected layer"
                : "Select a precomp layer to swap it for the copy");
        }
    }

    function shortVersion(v) {
        var m = /^(\d+\.\d+)\.0$/.exec(String(v || ""));
        return m ? m[1] : String(v || "");
    }

    function showVersion() {
        if (!els.panelVersion) return;
        var xhr = new XMLHttpRequest();
        xhr.open("GET", "../CSXS/manifest.xml", true);
        xhr.onload = function () {
            var found = /ExtensionBundleVersion="([^"]+)"/.exec(xhr.responseText || "");
            var version = shortVersion(found ? found[1] : "");
            els.panelVersion.textContent = version ? "v" + version : "";
            els.panelVersion.title = version ? "Version " + version : "";
        };
        try { xhr.send(); } catch (e) {}
    }

    function setConnected(on) {
        connected = on;
        els.statusDot.className = "dot" + (on ? " ok" : "");
        els.statusDot.title = on ? "Connected to After Effects" : "Not connected";
    }

    function flatten(node, depth, parentEntry, path, out) {
        var entry = { node: node, depth: depth, parentEntry: parentEntry, path: path };
        out.push(entry);
        var kids = node.children || [];
        for (var i = 0; i < kids.length; i++) {
            flatten(kids[i], depth + 1, entry, path + "/" + kids[i].id + "." + i, out);
        }
        return out;
    }

    function childCount(node) {
        var kids = node.children || [];
        return node.cycle ? 0 : kids.length;
    }

    function isExpanded(entry) {
        if (!childCount(entry.node)) return false;
        if (Object.prototype.hasOwnProperty.call(expanded, entry.path)) {
            return !!expanded[entry.path];
        }
        return false;
    }

    function isVisible(entry) {
        var p = entry.parentEntry;
        while (p) {
            if (!isExpanded(p)) return false;
            p = p.parentEntry;
        }
        return true;
    }

    function setExpanded(entry, on) {
        if (!childCount(entry.node)) return;
        expanded[entry.path] = !!on;
    }

    function toggleExpanded(entry) {
        setExpanded(entry, !isExpanded(entry));
        render();
    }

    function expandAll(on) {
        for (var i = 0; i < flat.length; i++) {
            if (childCount(flat[i].node)) expanded[flat[i].path] = !!on;
        }
        render();
    }

    function rootList() {
        return (treeData && treeData.roots) ? treeData.roots : [];
    }

    function rootKey(res) {
        var roots = (res && res.roots) ? res.roots : [];
        var ids = [];
        var i;
        if (res && res.folders) {
            for (i = 0; i < res.folders.length; i++) ids.push("f" + res.folders[i].id);
        }
        for (i = 0; i < roots.length; i++) ids.push(roots[i].id);
        return ids.join(",");
    }

    function rootLabel() {
        var n = rootList().length;
        return n + (n === 1 ? " comp" : " comps");
    }

    function isFolderJob() {
        return !!(treeData && treeData.src === "folder" && treeData.folders && treeData.folders.length);
    }

    function folderHead() {
        var folders = (treeData && treeData.folders) || [];
        if (folders.length === 1) return folders[0].name;
        return folders.length + " folders";
    }

    function firstLevelPaths() {
        var paths = [];
        for (var i = 0; i < flat.length; i++) {
            if (flat[i].depth === 1) paths.push(flat[i].path);
        }
        return paths;
    }

    function hasTree() {
        if (isFolderJob()) return true;
        return !!(treeData && !treeData.empty && rootList().length);
    }

    function nestedPaths() {
        var paths = [];
        for (var i = 0; i < flat.length; i++) {
            if (flat[i].depth > 0) paths.push(flat[i].path);
        }
        return paths;
    }

    function isLayerContext() {
        return !!(treeData && treeData.parentId);
    }

    function replaceSelectedOn() {
        return isLayerContext() && els.replaceSel.checked;
    }

    function copiesValue() {
        var n = parseInt(els.copies.value, 10);
        if (isNaN(n) || n < 1) return 1;
        return n > 99 ? 99 : n;
    }

    function rootsDuplicated() {
        return replaceSelectedOn() || copiesValue() > 1;
    }

    function syncCopies() {
        var count = copiesValue();
        var multi = count > 1;
        els.copies.parentNode.classList.toggle("is-multi", multi);
        els.copiesMinus.disabled = count <= 1;
        els.copiesPlus.disabled = count >= 99;
        if (multi && !chainForced) {
            chainSaved = els.chain.checked;
            els.chain.checked = true;
            els.chain.disabled = true;
            chainForced = true;
        } else if (!multi && chainForced) {
            els.chain.checked = chainSaved;
            els.chain.disabled = false;
            chainForced = false;
        }
        els.chainWrap.classList.toggle("is-disabled", multi);
        setTip(els.chainWrap, multi
            ? "On with several copies, so each copy has its own parents"
            : "Also copy parent comps, so originals stay");
    }

    function buildPlan() {
        var will = {};
        var autoPaths = {};
        var onPath = [];
        var chain = els.chain.checked;
        var i, e, p;
        for (i = 0; i < flat.length; i++) {
            e = flat[i];
            if (e.depth === 0 || !checked[e.path]) continue;
            will[e.node.id] = true;
            onPath.push(e);
            if (!chain) continue;
            p = e.parentEntry;
            while (p && p.depth > 0) {
                will[p.node.id] = true;
                if (!autoPaths[p.path] && !checked[p.path]) onPath.push(p);
                autoPaths[p.path] = true;
                p = p.parentEntry;
            }
        }
        var dupRoots = rootsDuplicated();
        var pickRoot = !!(treeData && (treeData.src === "project" || treeData.src === "folder"));
        for (i = 0; i < flat.length; i++) {
            if (flat[i].depth !== 0) continue;
            if (dupRoots || (pickRoot && checked[flat[i].path])) will[flat[i].node.id] = true;
            else delete will[flat[i].node.id];
        }
        var inPlace = {};
        var pairs = [];
        var seenPair = {};
        for (i = 0; i < onPath.length; i++) {
            p = onPath[i].parentEntry;
            if (!p) continue;
            pairs.push([p.node.id, onPath[i].node.id]);
            seenPair[p.node.id + ":" + onPath[i].node.id] = true;
            if (!will[p.node.id] && !(treeData && treeData.src === "folder")) inPlace[p.node.id] = true;
        }
        if (treeData && treeData.src === "folder") {
            for (i = 0; i < flat.length; i++) {
                e = flat[i];
                if (e.depth === 0 || !e.parentEntry) continue;
                if (!will[e.node.id] || !will[e.parentEntry.node.id]) continue;
                var pairKey = e.parentEntry.node.id + ":" + e.node.id;
                if (seenPair[pairKey]) continue;
                seenPair[pairKey] = true;
                pairs.push([e.parentEntry.node.id, e.node.id]);
            }
        }
        return { will: will, autoPaths: autoPaths, inPlace: inPlace, pairs: pairs };
    }

    function trimVal(s) {
        return String(s == null ? "" : s).replace(/^\s+|\s+$/g, "");
    }

    function applyRename(name) {
        var mode = state.mode;
        var next = "";
        if (mode === "prefix") {
            var pre = trimVal(els.renameValue.value);
            if (pre) next = pre + name;
        } else {
            var suf = trimVal(els.renameValue.value);
            if (suf) next = name + suf;
        }
        return trimVal(next);
    }

    function uniquePlain(name, taken) {
        if (!taken[name]) return name;
        var n = 2;
        var candidate;
        while (n < 1000) {
            candidate = name + " " + n;
            if (!taken[candidate]) return candidate;
            n++;
        }
        return name + " " + String(new Date().getTime());
    }

    function appendNumber(name, taken) {
        var i, base, num, n, candidate;
        name = String(name);
        i = name.length;
        while (i > 0 && isDigitCode(name.charCodeAt(i - 1))) i--;
        if (i < name.length && i > 0 && name.charAt(i - 1) === "_") {
            base = name.substring(0, i);
            num = parseInt(name.substring(i), 10) || 0;
            n = num;
            while (n < num + 10000) {
                n++;
                candidate = base + n;
                if (!taken[candidate]) return candidate;
            }
        }
        n = 1;
        while (n < 10000) {
            n++;
            candidate = name + "_" + n;
            if (!taken[candidate]) return candidate;
        }
        return name + "_" + String(new Date().getTime());
    }

    function isDigitCode(code) {
        return code >= 48 && code <= 57;
    }

    function isLetterCode(code) {
        return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    }

    function foldCode(code) {
        if (code >= 65 && code <= 90) return code + 32;
        return code;
    }

    function indexOfFold(name, find, from) {
        var i, j, ok;
        if (!find) return -1;
        for (i = from; i <= name.length - find.length; i++) {
            ok = true;
            for (j = 0; j < find.length; j++) {
                if (foldCode(name.charCodeAt(i + j)) !== foldCode(find.charCodeAt(j))) {
                    ok = false;
                    break;
                }
            }
            if (ok) return i;
        }
        return -1;
    }

    function tokenSpan(name, find) {
        var from, at, after, end, last, exact, i, bare;
        if (!find) return null;
        last = find.charCodeAt(find.length - 1);
        exact = isDigitCode(last);
        from = 0;
        bare = null;
        while (from < name.length) {
            at = indexOfFold(name, find, from);
            if (at < 0) break;
            if (at > 0 && isLetterCode(find.charCodeAt(0)) && isLetterCode(name.charCodeAt(at - 1))) {
                from = at + 1;
                continue;
            }
            after = at + find.length;
            if (exact) {
                if (after < name.length && isDigitCode(name.charCodeAt(after))) {
                    from = at + 1;
                    continue;
                }
                i = find.length;
                while (i > 0 && isDigitCode(find.charCodeAt(i - 1))) i--;
                return { digitAt: at + i, end: after, bare: false };
            }
            if (after < name.length && isDigitCode(name.charCodeAt(after))) {
                end = after;
                while (end < name.length && isDigitCode(name.charCodeAt(end))) end++;
                return { digitAt: after, end: end, bare: false };
            }
            if (!bare) bare = { digitAt: after, end: after, bare: true };
            from = at + 1;
        }
        return bare;
    }

    function foldStr(s) {
        var out = "";
        var i;
        s = String(s || "");
        for (i = 0; i < s.length; i++) out += String.fromCharCode(foldCode(s.charCodeAt(i)));
        return out;
    }

    /* Numbers after the same stem are one series. p004 and p004_noapp both use 4.
     * Stem must sit at the start of the name — Video_hook_p003 is not in the "p" series. */
    function collectTokenNumbers(taken, prefix) {
        var used = {};
        var name, after, end, num;
        if (!prefix) return used;
        for (name in taken) {
            if (!Object.prototype.hasOwnProperty.call(taken, name) || name === "_series") continue;
            if (taken[name] !== true) continue;
            if (indexOfFold(name, prefix, 0) !== 0) continue;
            after = prefix.length;
            if (after >= name.length || !isDigitCode(name.charCodeAt(after))) continue;
            end = after;
            while (end < name.length && isDigitCode(name.charCodeAt(end))) end++;
            num = parseInt(name.substring(after, end), 10);
            if (!isNaN(num)) used[num] = true;
        }
        return used;
    }

    function seriesBucket(taken, prefix) {
        var key = foldStr(prefix);
        if (!taken._series) taken._series = {};
        if (!taken._series[key]) {
            taken._series[key] = { used: collectTokenNumbers(taken, prefix), assigned: {} };
        }
        return taken._series[key];
    }

    function nextSeriesNumber(taken, prefix, origNum) {
        var bucket = seriesBucket(taken, prefix);
        var key = String(origNum);
        var n;
        if (bucket.assigned[key] != null) return bucket.assigned[key];
        n = origNum;
        while (n < origNum + 10000) {
            n++;
            if (!bucket.used[n]) {
                bucket.used[n] = true;
                bucket.assigned[key] = n;
                return n;
            }
        }
        return 0;
    }

    function applyFoundToken(name, find, taken) {
        var span, digits, pad, num, n, numStr, candidate, prefix;
        name = String(name);
        find = String(find || "");
        if (!find) return "";
        span = tokenSpan(name, find);
        if (!span) return "";
        if (span.bare) {
            n = 1;
            while (n < 10000) {
                n++;
                candidate = name.substring(0, span.end) + String(n) + name.substring(span.end);
                if (!taken[candidate]) return candidate;
            }
            return name + " " + String(new Date().getTime());
        }
        digits = name.substring(span.digitAt, span.end);
        if (!digits) return "";
        pad = digits.length;
        num = parseInt(digits, 10) || 0;
        prefix = name.substring(0, span.digitAt);
        n = nextSeriesNumber(taken, prefix, num);
        if (!n) return name + " " + String(new Date().getTime());
        numStr = String(n);
        while (numStr.length < pad) numStr = "0" + numStr;
        /* Same version number may name both the folder and its comps (AE allows that). */
        return name.substring(0, span.digitAt) + numStr + name.substring(span.end);
    }

    function renameDelta(from, to) {
        from = String(from || "");
        to = String(to || "");
        if (!from || from === to) return "";
        var a = 0;
        var n = Math.min(from.length, to.length);
        var b1, b2, start, code, oldBit, newBit;
        while (a < n && from.charAt(a) === to.charAt(a)) a++;
        b1 = from.length;
        b2 = to.length;
        while (b1 > a && b2 > a && from.charAt(b1 - 1) === to.charAt(b2 - 1)) {
            b1--;
            b2--;
        }
        if (b1 === a) {
            var inserted = to.substring(a, b2);
            if (inserted.charAt(0) !== " ") {
                start = a;
                while (start > 0) {
                    code = from.charCodeAt(start - 1);
                    if (!isLetterCode(code) && !isDigitCode(code)) break;
                    start--;
                }
                if (start < a) return from.substring(start, a) + "→" + to.substring(start, b2);
            }
            return "+" + trimVal(inserted);
        }
        start = a;
        while (start > 0) {
            code = from.charCodeAt(start - 1);
            if (!isLetterCode(code) && !isDigitCode(code)) break;
            start--;
        }
        oldBit = from.substring(start, b1);
        newBit = to.substring(start, b2);
        if (!oldBit) return "+" + trimVal(newBit);
        return oldBit + "→" + newBit;
    }

    function joinAdded(stem, mode, text, num) {
        var piece = text + num;
        if (mode === "prefix") return piece + stem;
        return stem + piece;
    }

    function stripAdded(name, mode, text) {
        var i, head, rest, j;
        name = String(name);
        text = String(text || "");
        if (!text) return name;
        if (mode === "prefix") {
            if (name.indexOf(text) !== 0) return name;
            rest = name.substring(text.length);
            j = 0;
            while (j < rest.length && isDigitCode(rest.charCodeAt(j))) j++;
            if (j > 0) return rest.substring(j);
            return rest;
        }
        if (name.length >= text.length && name.substring(name.length - text.length) === text) {
            return name.substring(0, name.length - text.length);
        }
        i = name.length;
        while (i > 0 && isDigitCode(name.charCodeAt(i - 1))) i--;
        if (i < name.length && i >= text.length) {
            head = name.substring(0, i);
            if (head.substring(head.length - text.length) === text) {
                return head.substring(0, head.length - text.length);
            }
        }
        return name;
    }

    function addedName(name, mode, text, taken) {
        var stem, n, num, candidate;
        if (mode !== "prefix") mode = "suffix";
        stem = stripAdded(name, mode, text);
        n = 0;
        while (n < 10000) {
            n++;
            num = n === 1 ? "" : String(n);
            candidate = joinAdded(stem, mode, text, num);
            if (!taken[candidate]) return candidate;
        }
        return name + " " + String(new Date().getTime());
    }

    function plannedName(name, taken) {
        var text = trimVal(els.renameValue.value);
        var key, token;
        if (text) return addedName(name, state.mode, text, taken);
        key = trimVal(els.renameFind.value);
        if (key) {
            token = applyFoundToken(name, key, taken);
            if (token) return token;
        }
        return appendNumber(name, taken);
    }

    function previewItemName(name, taken) {
        var next = plannedName(name, taken);
        taken[next] = true;
        return next;
    }

    function folderPreviewNames() {
        var folders = (treeData && treeData.folders) || [];
        var taken = {};
        var i;
        for (i = 0; i < projectNames.length; i++) taken[projectNames[i]] = true;
        var out = [];
        for (i = 0; i < folders.length; i++) out.push(previewItemName(folders[i].name, taken));
        return out;
    }

    function autoNamesFor(will) {
        var taken = {};
        var i, id;
        for (i = 0; i < projectNames.length; i++) taken[projectNames[i]] = true;
        if (treeData && treeData.src === "folder") {
            var folders = treeData.folders || [];
            for (i = 0; i < folders.length; i++) previewItemName(folders[i].name, taken);
        }
        var ids = [];
        var seen = {};
        var nameOf = {};
        for (i = 0; i < flat.length; i++) {
            id = flat[i].node.id;
            if (!nameOf[id]) nameOf[id] = flat[i].node.name;
            if (!will[id] || seen[id]) continue;
            seen[id] = true;
            ids.push(id);
        }
        ids.sort(function (a, b) { return a - b; });
        var out = {};
        for (i = 0; i < ids.length; i++) {
            out[ids[i]] = previewItemName(nameOf[ids[i]], taken);
        }
        return out;
    }

    function displayName(node, will, autoMap) {
        if (customNames[node.id] != null && trimVal(customNames[node.id]) !== "") {
            return customNames[node.id];
        }
        if (!will[node.id]) return "";
        if (autoMap && autoMap[node.id]) return autoMap[node.id];
        return applyRename(node.name);
    }

    function countWill(will) {
        var n = 0;
        var seen = {};
        for (var i = 0; i < flat.length; i++) {
            var id = flat[i].node.id;
            if (will[id] && !seen[id]) {
                seen[id] = true;
                n++;
            }
        }
        return n;
    }

    function render() {
        if (!hasTree()) {
            els.tree.className = "tree muted";
            els.tree.innerHTML = "Select a folder or compositions in Project, or precomp layers in the active viewer.";
            setHead("Select a composition", "");
            syncOther();
            syncViewSwitch();
            els.btnRun.disabled = true;
            els.btnRunLabel.textContent = "Duplicate";
            setTip(els.btnRun, "Copy the ticked comps");
            syncReplaceSel();
            return;
        }

        var roots = rootList();
        var multi = roots.length > 1;
        var folderJob = isFolderJob();
        var sub;
        if (folderJob) {
            var preview = folderPreviewNames();
            var compCount = roots.length
                ? (roots.length + (roots.length === 1 ? " comp" : " comps"))
                : "Empty";
            sub = preview.length ? (compCount + " → " + preview.join(", ")) : compCount;
            setHead(folderHead(), sub);
        } else {
            if (treeData.from) sub = (multi ? "Layers in " : "Layer in ") + treeData.from;
            else if (treeData.src === "project") sub = multi ? "Project" : (roots[0].w + " × " + roots[0].h + " · Project");
            else sub = roots[0].w + " × " + roots[0].h;
            setHead(rootLabel(), sub);
        }
        syncOther();
        syncViewSwitch();
        els.tree.className = "tree";
        els.tree.innerHTML = "";

        var plan = buildPlan();
        var will = plan.will;
        var n = countWill(will);
        var replaceHere = replaceSelectedOn();
        var dupRoots = rootsDuplicated();
        var copies = copiesValue();
        var autoMap = autoNamesFor(will);
        syncReplaceSel();
        var canRun = dupRoots || n > 0 || folderJob;
        els.btnRun.disabled = !!busy;
        els.btnRun.classList.toggle("is-idle", !busy && !canRun);
        var verb = replaceHere ? "Replace" : "Duplicate";
        var label = verb;
        if (replaceHere && treeData.from) label = verb + " in " + treeData.from;
        if (n) label += " (" + n + ")";
        if (copies > 1) label += " ×" + copies;
        els.btnRunLabel.textContent = label;
        setTip(els.btnRun, folderJob
            ? "Copy the folder and the ticked comps into it"
            : (replaceHere
                ? "Copy the comps and swap the selected layer"
                : "Copy the ticked comps"));

        if (!roots.length) {
            els.tree.className = "tree muted";
            els.tree.innerHTML = "No compositions in this folder.";
            return;
        }

        var nameInputs = [];
        var hot = {};
        var picks = (treeData && !treeData.parentId && treeData.layerPick) || [];
        var hotAt;
        for (hotAt = 0; hotAt < picks.length; hotAt++) hot[picks[hotAt]] = true;
        for (var i = 0; i < flat.length; i++) {
            (function (entry) {
                if (!isVisible(entry)) return;
                var node = entry.node;
                var kids = childCount(node);
                var open = isExpanded(entry);
                var row = document.createElement("div");
                var pickRoot = treeData.src === "project" || treeData.src === "folder";
                var isForcedRoot = entry.depth === 0 && dupRoots;
                var isPickedRoot = entry.depth === 0 && pickRoot && !dupRoots && !!checked[entry.path];
                var isAuto = entry.depth > 0 && !!plan.autoPaths[entry.path] && !checked[entry.path];
                var isOn = isForcedRoot || isPickedRoot || (entry.depth > 0 && (!!checked[entry.path] || isAuto));
                row.className = "row"
                    + (entry.depth === 0 ? " is-root" : "")
                    + ((isForcedRoot || isPickedRoot) ? " is-selected" : "")
                    + (hot[node.id] ? " is-hot" : "")
                    + (isAuto ? " is-auto" : "")
                    + (node.cycle ? " is-cycle" : "")
                    + (isOn ? " has-rename" : "");

                var main = document.createElement("div");
                main.className = "row-main";

                var indent = document.createElement("span");
                indent.className = "indent";
                for (var d = 0; d < entry.depth; d++) {
                    indent.appendChild(document.createElement("i"));
                }

                var twist = document.createElement("button");
                twist.type = "button";
                twist.className = "twist" + (open ? " is-open" : "") + (kids ? "" : " is-leaf");
                twist.title = kids ? (open ? "Collapse" : "Expand") : "";
                twist.innerHTML = '<svg viewBox="0 0 8 8" aria-hidden="true"><path fill="currentColor" d="M2 1l5 3-5 3z"/></svg>';
                if (kids) {
                    twist.addEventListener("click", function (ev) {
                        ev.preventDefault();
                        ev.stopPropagation();
                        toggleExpanded(entry);
                    });
                }

                var checkWrap = document.createElement("label");
                checkWrap.className = "row-check";
                var box = document.createElement("input");
                box.type = "checkbox";
                if (entry.depth === 0 && isLayerContext()) {
                    box.checked = replaceHere;
                    box.title = replaceHere
                        ? "This composition will be duplicated and its selected layer will use the copy. Click to keep the original."
                        : "Click to duplicate this composition and swap its selected layer.";
                    box.addEventListener("change", function () {
                        els.replaceSel.checked = box.checked;
                        saveState();
                        render();
                    });
                } else if (entry.depth === 0 && pickRoot && !dupRoots) {
                    box.checked = !!checked[entry.path];
                    if (treeData.src === "folder") {
                        box.title = box.checked
                            ? "Copied into the new folder. The original stays in the old one."
                            : "Click to copy this composition into the new folder.";
                    } else {
                        box.title = box.checked
                            ? "This composition will be duplicated. The original stays untouched."
                            : "Click to duplicate this composition too. Off: only ticked comps inside it are replaced.";
                    }
                    box.addEventListener("change", function () {
                        if (box.checked) checked[entry.path] = true;
                        else delete checked[entry.path];
                        render();
                    });
                } else if (entry.depth === 0) {
                    box.disabled = true;
                    box.checked = dupRoots;
                    box.title = dupRoots
                        ? "Duplicated " + copies + " times. The original stays untouched."
                        : "This is the open composition. Nested comps are replaced inside it.";
                } else {
                    box.checked = isOn;
                    box.disabled = isAuto;
                    if (isAuto) box.title = "Duplicated as a parent of a ticked comp. Untick that comp, or turn off “Duplicate parents inside”.";
                    box.addEventListener("change", function () {
                        if (box.checked) checked[entry.path] = true;
                        else delete checked[entry.path];
                        render();
                    });
                }
                checkWrap.appendChild(box);

                var name = document.createElement("span");
                name.className = "name";
                name.textContent = node.name;
                if (hot[node.id]) name.title = "Selected on the timeline";

                main.appendChild(indent);
                main.appendChild(twist);
                main.appendChild(checkWrap);
                main.appendChild(name);

                if (entry.depth === 0 && isFolderJob() && (treeData.folders || []).length > 1) {
                    var folderBadgeName = folderNameForRoot(node.id);
                    if (folderBadgeName) {
                        var folderBadge = document.createElement("span");
                        folderBadge.className = "badge";
                        folderBadge.textContent = folderBadgeName;
                        folderBadge.title = "Comes from this folder";
                        main.appendChild(folderBadge);
                    }
                }
                if (kids && !open) {
                    var nested = document.createElement("span");
                    nested.className = "badge";
                    nested.textContent = String(kids);
                    nested.title = kids + " nested composition" + (kids === 1 ? "" : "s");
                    main.appendChild(nested);
                }
                if (node.used > 1) {
                    var used = document.createElement("span");
                    used.className = "badge";
                    used.textContent = "×" + node.used;
                    main.appendChild(used);
                }
                if (isAuto) {
                    var chainBadge = document.createElement("span");
                    chainBadge.className = "badge chain";
                    chainBadge.textContent = "chain";
                    chainBadge.title = "Duplicated as a parent so originals stay untouched";
                    main.appendChild(chainBadge);
                }
                if (node.cycle) {
                    var cyc = document.createElement("span");
                    cyc.className = "badge";
                    cyc.textContent = "cycle";
                    main.appendChild(cyc);
                }

                row.appendChild(main);

                if (isOn) {
                    var nextName = displayName(node, will, autoMap);
                    var cell = document.createElement("div");
                    cell.className = "rename-cell";
                    var deltaText = renameDelta(node.name, nextName);
                    if (deltaText) {
                        var mark = document.createElement("span");
                        mark.className = "delta";
                        mark.textContent = deltaText;
                        mark.title = node.name + " → " + nextName;
                        cell.appendChild(mark);
                    }
                    var input = document.createElement("input");
                    input.className = "new-name";
                    input.type = "text";
                    input.spellcheck = false;
                    input.value = nextName;
                    input.setAttribute("data-from", node.name);
                    input.title = nextName;
                    input.addEventListener("input", function () {
                        customNames[node.id] = input.value;
                    });
                    input.addEventListener("blur", function () {
                        setTimeout(function () { showNameFocus(input); }, 0);
                        setTimeout(function () { showNameFocus(input); }, 60);
                    });
                    cell.appendChild(input);
                    row.appendChild(cell);
                    nameInputs.push(input);
                } else {
                    var spacer = document.createElement("span");
                    row.appendChild(spacer);
                }

                els.tree.appendChild(row);
            })(flat[i]);
        }
        for (var k = 0; k < nameInputs.length; k++) showNameFocus(nameInputs[k]);
        requestAnimationFrame(function () { focusNewNames(); });
        setTimeout(focusNewNames, 60);
    }

    function focusNewNames() {
        var inputs = els.tree.querySelectorAll(".new-name");
        var i;
        for (i = 0; i < inputs.length; i++) showNameFocus(inputs[i]);
    }

    function nameMeasure() {
        if (!nameMeasure.ctx) {
            nameMeasure.ctx = document.createElement("canvas").getContext("2d");
        }
        return nameMeasure.ctx;
    }

    function showNameFocus(input) {
        if (!input || document.activeElement === input) return;
        var value = input.value || "";
        var from = input.getAttribute("data-from") || "";
        var width = input.clientWidth || 0;
        var at, n, i, ctx, before;
        if (!width) return;
        at = 0;
        if (!(state.mode === "prefix" && trimVal(els.renameValue.value))) {
            n = Math.min(from.length, value.length);
            at = value.length;
            for (i = 0; i < n; i++) {
                if (from.charAt(i) !== value.charAt(i)) {
                    at = i;
                    break;
                }
            }
            if (from === value) at = 0;
        }
        ctx = nameMeasure();
        ctx.font = window.getComputedStyle(input).font;
        before = ctx.measureText(value.substring(0, Math.max(0, at - 2))).width;
        input.scrollLeft = Math.max(0, before - 6);
    }

    function applyModeUi() {
        var buttons = els.modeRow.querySelectorAll(".mode");
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].classList.toggle("active", buttons[i].getAttribute("data-mode") === state.mode);
        }
        els.renameValue.placeholder = "_2";
    }

    function folderNameForRoot(id) {
        var roots = rootList();
        var folders = (treeData && treeData.folders) || [];
        var i, j, fid;
        for (i = 0; i < roots.length; i++) {
            if (roots[i].id !== id) continue;
            fid = roots[i].folderId;
            for (j = 0; j < folders.length; j++) {
                if (folders[j].id === fid) return folders[j].name;
            }
        }
        return "";
    }

    function setChecks(paths, on, preserveRoots) {
        var keep = {};
        var i;
        if (preserveRoots && treeData && treeData.src === "folder") {
            for (i = 0; i < flat.length; i++) {
                if (flat[i].depth === 0 && checked[flat[i].path]) keep[flat[i].path] = true;
            }
        }
        checked = keep;
        if (on) {
            for (i = 0; i < paths.length; i++) checked[paths[i]] = true;
        }
        render();
    }

    function ping() {
        return evalAE("dupPing()").then(function (res) {
            setConnected(!!(res && res.ok));
            return res;
        });
    }

    function loadTree() {
        if (busy) return Promise.resolve();
        return evalAE("dupGetTree()").then(function (res) {
            if (!res || !res.ok) {
                setConnected(false);
                if (res && res.error) setStatus(res.error, "err");
                return;
            }
            setConnected(true);
            var sameRoot = !!treeData && rootKey(treeData) === rootKey(res);
            treeData = res;
            projectNames = res.names || [];
            flat = [];
            var nodes = res.nodes || [];
            for (var i = 0; i < nodes.length; i++) {
                flatten(nodes[i], 0, null, "r" + i + ":" + nodes[i].id, flat);
            }
            if (!sameRoot) {
                checked = {};
                customNames = {};
                expanded = {};
                for (var e = 0; e < flat.length; e++) {
                    if (flat[e].depth === 0 && childCount(flat[e].node)) expanded[flat[e].path] = true;
                    if (res.src === "folder" && flat[e].depth === 0) checked[flat[e].path] = true;
                }
                if (!keepStatus) setStatus("");
            } else if (keepStatus && res.src === "folder") {
                for (var f = 0; f < flat.length; f++) {
                    if (flat[f].depth !== 0) continue;
                    checked[flat[f].path] = true;
                    if (childCount(flat[f].node)) expanded[flat[f].path] = true;
                }
            }
            keepStatus = false;
            lastPeek = { sig: peekSig(res) };
            render();
        });
    }

    function peekSig(res) {
        return res ? String(res.sig || "") : "";
    }

    function panelLive() {
        return panelFocused && !document.hidden;
    }

    function stopWatch() {
        if (!pollTimer) return;
        clearInterval(pollTimer);
        pollTimer = null;
    }

    function startWatch() {
        if (pollTimer || !panelLive()) return;
        peek();
        pollTimer = setInterval(peek, 1200);
    }

    function syncWatch() {
        if (panelLive()) startWatch();
        else stopWatch();
    }

    function peek() {
        if (busy || !panelLive()) return;
        evalAE("dupPeek()").then(function (res) {
            if (!panelLive()) return;
            if (!res || !res.ok) {
                setConnected(false);
                return;
            }
            setConnected(true);
            var sig = peekSig(res);
            if (sig !== lastPeek.sig) {
                lastPeek = { sig: sig };
                loadTree();
            }
        });
    }

    function run() {
        if (busy || !hasTree()) return;
        var plan = buildPlan();
        var will = plan.will;
        var inPlace = [];
        for (var pid in plan.inPlace) {
            if (plan.inPlace.hasOwnProperty(pid)) inPlace.push(Number(pid));
        }
        var items = [];
        var seen = {};
        for (var i = 0; i < flat.length; i++) {
            var node = flat[i].node;
            if (!will[node.id] || seen[node.id]) continue;
            seen[node.id] = true;
            var custom = customNames[node.id] != null && trimVal(customNames[node.id]) !== "";
            items.push({
                id: node.id,
                name: custom ? customNames[node.id] : "",
                custom: custom
            });
        }
        var folderJob = isFolderJob();
        if (!items.length && !replaceSelectedOn() && !folderJob) {
            setStatus("Tick a composition. Nothing is selected, so Duplicate does not copy.", "err");
            return;
        }

        busy = true;
        els.btnRun.disabled = true;
        setStatus(replaceSelectedOn() ? "Replacing…" : "Duplicating…");
        saveState();

        var roots = rootList().map(function (r) {
            return { id: r.id, layerIdx: r.layerIdx || [], folderId: r.folderId || 0 };
        });
        var folders = (treeData.folders || []).map(function (f) {
            return { id: f.id };
        });

        callAE("dupRun", {
            roots: roots,
            folders: folderJob ? folders : [],
            parentId: treeData.parentId || 0,
            replaceSelected: replaceSelectedOn(),
            inPlace: inPlace,
            pairs: plan.pairs,
            copies: copiesValue(),
            mode: state.mode,
            value: els.renameValue.value,
            find: els.renameFind.value,
            items: items
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Duplicate failed.", "err");
                render();
                return;
            }
            var n = (res.created || []).length;
            var multi = (res.copies || 1) > 1;
            var names = multi ? "" : (res.created || []).map(function (c) { return c.name; }).join(", ");
            var madeFolders = res.folders || [];
            if (madeFolders.length) {
                setStatus(
                    (multi ? res.copies + " copies: " : "") +
                    "Folder " + madeFolders.join(", ") +
                    (n ? ", " + n + " comp" + (n === 1 ? "" : "s") : "") +
                    (names ? " — " + names : ""),
                    "ok"
                );
            } else {
                setStatus(
                    (multi ? res.copies + " copies: " : "") +
                    "Created " + n + " comp" + (n === 1 ? "" : "s") +
                    ", replaced " + (res.replaced || 0) + " layer" +
                    ((res.replaced || 0) === 1 ? "" : "s") +
                    (res.hostName ? " in " + res.hostName : "") +
                    (names ? " — " + names : ""),
                    "ok"
                );
            }
            checked = {};
            customNames = {};
            expanded = {};
            keepStatus = true;
            loadTree();
        });
    }

    els.btnAll.addEventListener("click", function () { setChecks(nestedPaths(), true, true); });
    els.btnNested.addEventListener("click", function () { setChecks(firstLevelPaths(), true, true); });
    els.btnNone.addEventListener("click", function () { setChecks([], false, false); });
    els.btnExpand.addEventListener("click", function () { expandAll(true); });
    els.btnCollapse.addEventListener("click", function () { expandAll(false); });
    els.btnReload.addEventListener("click", reloadPanel);
    if (els.btnOther) {
        els.btnOther.addEventListener("click", function () {
            if (busy || !treeData || !treeData.altSrc) return;
            lockView(treeData.altSrc);
        });
    }
    if (els.viewTimeline) {
        els.viewTimeline.addEventListener("click", function () {
            lockView(treeData && treeData.timelineLock);
        });
    }
    if (els.viewProject) {
        els.viewProject.addEventListener("click", function () {
            lockView(treeData && treeData.projectLock);
        });
    }
    window.addEventListener("resize", function () {
        var inputs = els.tree.querySelectorAll(".new-name");
        for (var i = 0; i < inputs.length; i++) showNameFocus(inputs[i]);
    });
    els.btnRun.addEventListener("click", run);
    els.chain.addEventListener("change", function () {
        saveState();
        render();
    });
    els.replaceSel.addEventListener("change", function () {
        saveState();
        render();
    });
    function stepCopies(delta) {
        var n = copiesValue() + delta;
        if (n < 1) n = 1;
        if (n > 99) n = 99;
        els.copies.value = String(n);
        syncCopies();
        render();
    }
    els.copiesMinus.addEventListener("click", function () { stepCopies(-1); });
    els.copiesPlus.addEventListener("click", function () { stepCopies(1); });
    els.copies.addEventListener("input", function () {
        var digits = els.copies.value.replace(/[^0-9]/g, "");
        if (digits !== els.copies.value) els.copies.value = digits;
        syncCopies();
        render();
    });
    els.copies.addEventListener("blur", function () {
        els.copies.value = String(copiesValue());
        syncCopies();
        render();
    });
    els.copies.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") els.copies.blur();
        else if (ev.key === "ArrowUp") { ev.preventDefault(); stepCopies(1); }
        else if (ev.key === "ArrowDown") { ev.preventDefault(); stepCopies(-1); }
    });
    els.renameValue.addEventListener("input", function () {
        customNames = {};
        syncSaveBtn();
        render();
    });
    els.renameFind.addEventListener("input", function () {
        customNames = {};
        syncSaveBtn();
        render();
    });
    els.renameSave.addEventListener("click", saveDefaults);
    function clearRenameField(input) {
        input.value = "";
        input.focus();
        customNames = {};
        syncSaveBtn();
        render();
    }
    els.clearValue.addEventListener("click", function () {
        clearRenameField(els.renameValue);
    });
    els.clearFind.addEventListener("click", function () {
        clearRenameField(els.renameFind);
    });
    els.modeRow.addEventListener("click", function (ev) {
        var btn = ev.target;
        if (!btn || !btn.getAttribute) return;
        var mode = btn.getAttribute("data-mode");
        if (!mode) return;
        state.mode = mode;
        applyModeUi();
        customNames = {};
        syncSaveBtn();
        render();
    });

    els.renameValue.value = state.value;
    els.renameFind.value = state.find;
    els.chain.checked = state.chain;
    els.replaceSel.checked = state.replaceSel;
    applyModeUi();
    syncCopies();
    syncSaveBtn();

    function setTip(el, text) {
        if (!el) return;
        if (text) el.setAttribute("data-tip", text);
        else el.removeAttribute("data-tip");
    }

    var tip = document.getElementById("tip");
    var tipTimer = null;
    var tipHost = null;

    function hideTip() {
        if (tipTimer) clearTimeout(tipTimer);
        tipTimer = null;
        tipHost = null;
        if (tip) tip.className = "tip";
    }

    function showTip(el) {
        var text = el.getAttribute("data-tip");
        if (!tip || !text) return;
        tip.textContent = text;
        tip.className = "tip is-on";
        var r = el.getBoundingClientRect();
        var w = tip.offsetWidth;
        var h = tip.offsetHeight;
        var left = r.left + (r.width - w) / 2;
        if (left < 6) left = 6;
        if (left + w > window.innerWidth - 6) left = window.innerWidth - 6 - w;
        var top = r.top - h - 6;
        if (top < 4) top = r.bottom + 6;
        tip.style.left = left + "px";
        tip.style.top = top + "px";
        tipHost = el;
    }

    document.body.addEventListener("mouseover", function (ev) {
        var el = ev.target && ev.target.closest ? ev.target.closest("[data-tip]") : null;
        if (el === tipHost) return;
        hideTip();
        if (!el) return;
        tipHost = el;
        tipTimer = setTimeout(function () { showTip(el); }, 600);
    });
    document.body.addEventListener("mouseout", function (ev) {
        var el = ev.target && ev.target.closest ? ev.target.closest("[data-tip]") : null;
        if (!el || el !== tipHost) return;
        var to = ev.relatedTarget;
        if (to && el.contains(to)) return;
        hideTip();
    });

    /* Read the selection only while this panel is the focused window. */
    window.addEventListener("focus", function () {
        panelFocused = true;
        syncWatch();
    });
    window.addEventListener("blur", function () {
        setTimeout(function () {
            panelFocused = document.hasFocus();
            syncWatch();
        }, 0);
    });
    document.addEventListener("visibilitychange", function () {
        panelFocused = document.hasFocus();
        syncWatch();
    });

    showVersion();
    ping().then(function () { return loadTree(); }).then(function () {
        panelFocused = document.hasFocus();
        syncWatch();
    });
})();
