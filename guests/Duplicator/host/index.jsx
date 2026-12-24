/* Duplicator — ExtendScript host (After Effects)
 *
 * Duplicate nested comps, rename them, and replace layer sources
 * the same way Option-drag does (Layer.replaceSource).
 */

function _dpEnc(s) {
    s = String(s);
    var out = '"';
    var i, c, code;
    for (i = 0; i < s.length; i++) {
        c = s.charAt(i);
        code = s.charCodeAt(i);
        if (c === '"') out += '\\"';
        else if (c === '\\') out += '\\\\';
        else if (code === 13) out += '\\r';
        else if (code === 10) out += '\\n';
        else if (code === 9) out += '\\t';
        else if (code < 32) out += '\\u' + ('0000' + code.toString(16)).slice(-4);
        else out += c;
    }
    return out + '"';
}

function _dpToJson(v) {
    if (v === null || typeof v === "undefined") return "null";
    var t = typeof v;
    var i, k, parts;
    if (t === "string") return _dpEnc(v);
    if (t === "number") return isFinite(v) ? String(v) : "null";
    if (t === "boolean") return v ? "true" : "false";
    if (v instanceof Array) {
        parts = [];
        for (i = 0; i < v.length; i++) parts.push(_dpToJson(v[i]));
        return "[" + parts.join(",") + "]";
    }
    parts = [];
    for (k in v) {
        if (v.hasOwnProperty(k) && typeof v[k] !== "function") {
            parts.push(_dpEnc(k) + ":" + _dpToJson(v[k]));
        }
    }
    return "{" + parts.join(",") + "}";
}

function _dpOk(obj) {
    if (!obj) obj = {};
    obj.ok = true;
    return _dpToJson(obj);
}

function _dpErr(msg) {
    return _dpToJson({ ok: false, error: String(msg || "Unknown error") });
}

function _dpParse(jsonStr) {
    return eval("(" + jsonStr + ")");
}

/* One pass per Duplicate. Id and name checks stay lookups, not a fresh project scan. */
function _projectIndex() {
    var byId = {};
    var names = {};
    var i, it, nm;
    try {
        for (i = 1; i <= app.project.numItems; i++) {
            it = app.project.item(i);
            try {
                byId[it.id] = it;
                nm = it.name;
                names[nm] = 1;
            } catch (e) {}
        }
    } catch (e2) {}
    return { byId: byId, names: names };
}

function _indexedComp(index, id) {
    var it = index.byId[Number(id)];
    if (it && it instanceof CompItem) return it;
    return null;
}

function _nameIsTaken(index, name) {
    return Object.prototype.hasOwnProperty.call(index.names, name);
}

function _claimName(index, name) {
    index.names[name] = 1;
}

function _dpActiveComp() {
    try {
        var item = app.project.activeItem;
        if (item && item instanceof CompItem) return item;
    } catch (e) {}
    return null;
}

function _layerSourceComp(layer) {
    try {
        if (!layer || !layer.source) return null;
        if (layer.source instanceof CompItem) return layer.source;
    } catch (e) {}
    return null;
}

function _projectComps() {
    var out = [];
    var i, it;
    try {
        var sel = app.project.selection;
        if (sel && sel.length) {
            for (i = 0; i < sel.length; i++) {
                it = sel[i];
                if (it && it instanceof CompItem) out.push(it);
            }
        }
    } catch (e) {}
    return out;
}

function _compsInFolder(folder) {
    var out = [];
    var i, it;
    try {
        for (i = 1; i <= folder.numItems; i++) {
            it = folder.item(i);
            if (it && it instanceof CompItem) out.push(it);
        }
    } catch (e) {}
    return out;
}

function _folderSelection() {
    var folders = [];
    var sel, i, it, f, comps, j;
    var roots = [];
    var recs = [];
    var seen = {};
    var names = [];
    try { sel = app.project.selection; } catch (e) { return null; }
    if (!sel || !sel.length) return null;
    for (i = 0; i < sel.length; i++) {
        it = sel[i];
        if (it && it instanceof FolderItem) folders.push(it);
    }
    if (!folders.length) return null;
    for (i = 0; i < folders.length; i++) {
        f = folders[i];
        recs.push({ id: f.id, name: f.name, items: f.numItems });
        names.push(f.name);
        comps = _compsInFolder(f);
        for (j = 0; j < comps.length; j++) {
            if (seen[comps[j].id]) continue;
            seen[comps[j].id] = true;
            roots.push({ comp: comps[j], layerIdx: [], folderId: f.id });
        }
    }
    return {
        roots: roots,
        src: "folder",
        folders: recs,
        from: names.join(", "),
        parentId: 0
    };
}

function _eachSelectedLayer(comp, fn) {
    var i, layer, layers;
    if (!comp) return;
    try {
        layers = comp.selectedLayers;
        if (layers && layers.length) {
            for (i = 0; i < layers.length; i++) fn(layers[i]);
            return;
        }
    } catch (e1) {}
    try {
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            try {
                if (layer && layer.selected) fn(layer);
            } catch (e2) {}
        }
    } catch (e3) {}
}

var _dpPrefer = "";
var _dpSigLayer = "\0";
var _dpSigProject = "\0";
var _dpSigFolder = "\0";
var _dpViewOn = false;

function _compViewerFocused() {
    var viewer, view;
    try { viewer = app.activeViewer; } catch (e) { return false; }
    if (!viewer) return false;
    try {
        if (viewer.type !== ViewerType.VIEWER_COMPOSITION) return false;
    } catch (e2) { return false; }
    try {
        view = viewer.views[viewer.activeViewIndex];
        if (view && view.active === true) return true;
        if (view && view.active === false) return false;
    } catch (e3) {}
    try { if (viewer.active === false) return false; } catch (e4) {}
    return true;
}

function _selectedPrecompRoots(active) {
    var roots = [];
    var byId = {};
    var i, src, rec;
    _eachSelectedLayer(active, function (layer) {
        src = _layerSourceComp(layer);
        if (!src) return;
        rec = byId[src.id];
        if (!rec) {
            rec = { comp: src, layerIdx: [] };
            byId[src.id] = rec;
            roots.push(rec);
        }
        try { rec.layerIdx.push(layer.index); } catch (e) {}
    });
    for (i = 0; i < roots.length; i++) roots[i].layerIdx.sort(function (a, b) { return a - b; });
    roots.sort(function (a, b) { return a.layerIdx[0] - b.layerIdx[0]; });
    return roots;
}

function _projectRoots() {
    var comps = _projectComps();
    var roots = [];
    var byId = {};
    var i;
    for (i = 0; i < comps.length; i++) {
        if (byId[comps[i].id]) continue;
        byId[comps[i].id] = true;
        roots.push({ comp: comps[i], layerIdx: [] });
    }
    return roots;
}

function _idSig(roots, withLayers) {
    var parts = [];
    var i, r;
    for (i = 0; i < roots.length; i++) {
        r = roots[i];
        parts.push(r.comp.id + (withLayers ? ":" + r.layerIdx.join(".") : ""));
    }
    return parts.join(",");
}

function _folderSig(info) {
    var parts = [];
    var i;
    if (!info || !info.folders) return "";
    for (i = 0; i < info.folders.length; i++) parts.push(info.folders[i].id + ":" + info.folders[i].items);
    return parts.join(",");
}

function _projectIsOpenComp(projectRoots, active) {
    return !!(active && projectRoots.length === 1 && projectRoots[0].comp.id === active.id);
}

function _rootIds(roots) {
    var ids = [];
    var i;
    for (i = 0; i < roots.length; i++) ids.push(roots[i].comp.id);
    return ids.join(",");
}

function _attachAlt(info, active, layerRoots, projectRoots) {
    var showing = _rootIds(info.roots);
    var layers = _rootIds(layerRoots);
    var project = _rootIds(projectRoots);
    info.altSrc = "";
    info.altName = "";
    if (layerRoots.length && showing !== layers) {
        info.altSrc = "viewer";
        info.altName = layerRoots.length === 1 ? layerRoots[0].comp.name : (layerRoots.length + " layers");
        return info;
    }
    if (info.src === "viewer" && info.parentId && active && String(active.id) !== layers) {
        if (projectRoots.length && project !== layers && !_projectIsOpenComp(projectRoots, active)) {
            info.altSrc = "project";
            info.altName = projectRoots.length === 1 ? projectRoots[0].comp.name : "Project";
        } else {
            info.altSrc = "open";
            info.altName = active.name;
        }
    }
    return info;
}

function _selectionInfo() {
    var active = _dpActiveComp();
    var layerRoots = active ? _selectedPrecompRoots(active) : [];
    var projectRoots = _projectRoots();
    var folderInfo = _folderSelection();
    var layerSig = _idSig(layerRoots, true);
    var projectSig = _idSig(projectRoots, false);
    var folderNow = _folderSig(folderInfo);
    var first = _dpSigLayer === "\0";
    var layerChanged = layerSig !== _dpSigLayer;
    var projectChanged = projectSig !== _dpSigProject;
    var folderChanged = folderNow !== _dpSigFolder;
    var viewOn = _compViewerFocused();
    var viewBack = !first && viewOn && !_dpViewOn;
    var projectIsParent = _projectIsOpenComp(projectRoots, active);
    var info;

    _dpSigLayer = layerSig;
    _dpSigProject = projectSig;
    _dpSigFolder = folderNow;
    _dpViewOn = viewOn;

    if (!first) {
        if (viewBack && active) {
            _dpPrefer = layerRoots.length ? "viewer" : "open";
        } else if ((projectChanged && projectRoots.length) || (folderChanged && folderInfo)) {
            _dpPrefer = (projectChanged && projectRoots.length) ? "project" : "folder";
        } else if (layerChanged && layerRoots.length) {
            _dpPrefer = "viewer";
        } else if (layerChanged && _dpPrefer === "viewer") {
            _dpPrefer = "";
        } else if (projectChanged && (_dpPrefer === "project" || _dpPrefer === "open")) {
            _dpPrefer = "";
        } else if (folderChanged && _dpPrefer === "folder") {
            _dpPrefer = "";
        }
    }

    if (_dpPrefer === "project" && projectRoots.length) {
        info = { roots: projectRoots, src: "project", from: "", parentId: 0 };
    } else if (_dpPrefer === "folder" && folderInfo) {
        info = folderInfo;
    } else if (_dpPrefer === "open" && active) {
        info = { roots: [{ comp: active, layerIdx: [] }], src: "viewer", from: "", parentId: 0 };
    } else if (_dpPrefer === "viewer" && layerRoots.length && active) {
        info = { roots: layerRoots, src: "viewer", from: active.name, parentId: active.id };
    } else if (layerRoots.length && active && (projectIsParent || _compViewerFocused())) {
        info = { roots: layerRoots, src: "viewer", from: active.name, parentId: active.id };
    } else if (projectRoots.length) {
        info = { roots: projectRoots, src: "project", from: "", parentId: 0 };
    } else if (folderInfo) {
        info = folderInfo;
    } else if (layerRoots.length && active) {
        info = { roots: layerRoots, src: "viewer", from: active.name, parentId: active.id };
    } else if (active) {
        info = { roots: [{ comp: active, layerIdx: [] }], src: "viewer", from: "", parentId: 0 };
    } else {
        info = { roots: [], src: "none", from: "", parentId: 0 };
    }
    info.timelineLock = (layerRoots.length && active) ? "viewer" : "";
    info.timelineName = layerRoots.length === 1 ? layerRoots[0].comp.name : (layerRoots.length ? (layerRoots.length + " layers") : "");
    info.projectLock = "";
    info.projectName = "";
    if (projectRoots.length) {
        info.projectLock = "project";
        info.projectName = projectRoots.length === 1 ? projectRoots[0].comp.name : (projectRoots.length + " comps");
    } else if (folderInfo) {
        info.projectLock = "folder";
        info.projectName = folderInfo.from || "Folder";
    }
    info.layerPick = [];
    var pickAt;
    for (pickAt = 0; pickAt < layerRoots.length; pickAt++) info.layerPick.push(layerRoots[pickAt].comp.id);
    return _attachAlt(info, active, layerRoots, projectRoots);
}

function _selectionSig(info) {
    var parts = [];
    var i, r;
    for (i = 0; i < info.roots.length; i++) {
        r = info.roots[i];
        parts.push(r.comp.id + ":" + r.comp.numLayers + ":" + r.layerIdx.join(".") + ":" + (r.folderId || 0));
    }
    if (info.folders) {
        for (i = 0; i < info.folders.length; i++) {
            parts.push("f" + info.folders[i].id + ":" + info.folders[i].items);
        }
    }
    var items = 0;
    try { items = app.project.numItems; } catch (e) {}
    return info.src + "|" + info.parentId + "|" + info.from + "|" + parts.join(",") + "|" + items;
}

function _buildNode(comp, walking) {
    var used = {};
    var order = [];
    var i, src, id, node, kids;
    for (i = 1; i <= comp.numLayers; i++) {
        src = _layerSourceComp(comp.layer(i));
        if (!src) continue;
        id = src.id;
        if (used[id]) {
            used[id] += 1;
            continue;
        }
        used[id] = 1;
        order.push(src);
    }

    kids = [];
    for (i = 0; i < order.length; i++) {
        src = order[i];
        id = src.id;
        node = {
            id: id,
            name: src.name,
            used: used[id],
            w: src.width,
            h: src.height,
            cycle: false,
            children: []
        };
        if (walking[id]) {
            node.cycle = true;
        } else {
            walking[id] = true;
            node.children = _buildNode(src, walking);
            walking[id] = false;
        }
        kids.push(node);
    }
    return kids;
}

function _walkReachable(comp, walking, out) {
    var i, src;
    if (!comp || walking[comp.id]) return;
    walking[comp.id] = true;
    out.push(comp);
    for (i = 1; i <= comp.numLayers; i++) {
        src = _layerSourceComp(comp.layer(i));
        if (src) _walkReachable(src, walking, out);
    }
}

function _trim(s) {
    return String(s == null ? "" : s).replace(/^\s+|\s+$/g, "");
}

function _applyRename(name, p) {
    var mode = String(p.mode || "suffix");
    var next = "";
    if (mode === "prefix") {
        var pre = _trim(p.value);
        if (pre) next = pre + name;
    } else {
        var suf = _trim(p.value);
        if (suf) next = name + suf;
    }
    return next;
}

function _splitTailNumber(name) {
    var i = name.length;
    var code;
    while (i > 0) {
        code = name.charCodeAt(i - 1);
        if (code < 48 || code > 57) break;
        i--;
    }
    if (i === name.length) return null;
    return { base: name.substring(0, i), digits: name.substring(i) };
}

function _incrementName(name, index) {
    var parts = _splitTailNumber(String(name));
    var base, num, pad, n, numStr, candidate;
    if (parts) {
        base = parts.base;
        pad = parts.digits.length;
        num = parseInt(parts.digits, 10);
        if (isNaN(num)) num = 0;
    } else {
        base = String(name) + " ";
        pad = 0;
        num = 1;
    }
    n = num;
    while (n < num + 10000) {
        n++;
        numStr = String(n);
        while (numStr.length < pad) numStr = "0" + numStr;
        candidate = base + numStr;
        if (!_nameIsTaken(index, candidate)) return candidate;
    }
    return String(name) + " " + String(new Date().getTime());
}

function _dpProjectNames() {
    var out = [];
    var i, it;
    try {
        for (i = 1; i <= app.project.numItems; i++) {
            it = app.project.item(i);
            try { out.push(it.name); } catch (e) {}
        }
    } catch (e2) {}
    return out;
}

function _uniqueName(name, index) {
    if (!_nameIsTaken(index, name)) return name;
    var n = 2;
    var candidate;
    while (n < 1000) {
        candidate = name + " " + n;
        if (!_nameIsTaken(index, candidate)) return candidate;
        n++;
    }
    return name + " " + String(new Date().getTime());
}

function _appendNumber(name, index) {
    var i, base, num, n, candidate;
    name = String(name);
    i = name.length;
    while (i > 0 && _isDigitCode(name.charCodeAt(i - 1))) i--;
    if (i < name.length && i > 0 && name.charAt(i - 1) === "_") {
        base = name.substring(0, i);
        num = parseInt(name.substring(i), 10);
        if (isNaN(num)) num = 0;
        n = num;
        while (n < num + 10000) {
            n++;
            candidate = base + n;
            if (!_nameIsTaken(index, candidate)) return candidate;
        }
    }
    n = 1;
    while (n < 10000) {
        n++;
        candidate = name + "_" + n;
        if (!_nameIsTaken(index, candidate)) return candidate;
    }
    return name + "_" + String(new Date().getTime());
}

function _isLetterCode(code) {
    return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function _isDigitCode(code) {
    return code >= 48 && code <= 57;
}

function _foldCode(code) {
    if (code >= 65 && code <= 90) return code + 32;
    return code;
}

function _indexOfFold(name, find, from) {
    var i, j, ok;
    if (!find) return -1;
    for (i = from; i <= name.length - find.length; i++) {
        ok = true;
        for (j = 0; j < find.length; j++) {
            if (_foldCode(name.charCodeAt(i + j)) !== _foldCode(find.charCodeAt(j))) {
                ok = false;
                break;
            }
        }
        if (ok) return i;
    }
    return -1;
}

function _tokenSpan(name, find) {
    var from, at, after, end, last, exact, i, bare;
    if (!find) return null;
    last = find.charCodeAt(find.length - 1);
    exact = _isDigitCode(last);
    from = 0;
    bare = null;
    while (from < name.length) {
        at = _indexOfFold(name, find, from);
        if (at < 0) break;
        if (at > 0 && _isLetterCode(find.charCodeAt(0)) && _isLetterCode(name.charCodeAt(at - 1))) {
            from = at + 1;
            continue;
        }
        after = at + find.length;
        if (exact) {
            if (after < name.length && _isDigitCode(name.charCodeAt(after))) {
                from = at + 1;
                continue;
            }
            i = find.length;
            while (i > 0 && _isDigitCode(find.charCodeAt(i - 1))) i--;
            return { digitAt: at + i, end: after, bare: false };
        }
        if (after < name.length && _isDigitCode(name.charCodeAt(after))) {
            end = after;
            while (end < name.length && _isDigitCode(name.charCodeAt(end))) end++;
            return { digitAt: after, end: end, bare: false };
        }
        if (!bare) bare = { digitAt: after, end: after, bare: true };
        from = at + 1;
    }
    return bare;
}

function _foldStr(s) {
    var out = "";
    var i;
    s = String(s || "");
    for (i = 0; i < s.length; i++) out += String.fromCharCode(_foldCode(s.charCodeAt(i)));
    return out;
}

/* Numbers after the same stem are one series. p004 and p004_noapp both use 4.
 * Stem must sit at the start of the name — Video_hook_p003 is not in the "p" series. */
function _collectTokenNumbers(index, prefix) {
    var used = {};
    var name, after, end, num;
    if (!prefix) return used;
    for (name in index.names) {
        if (!Object.prototype.hasOwnProperty.call(index.names, name)) continue;
        if (_indexOfFold(name, prefix, 0) !== 0) continue;
        after = prefix.length;
        if (after >= name.length || !_isDigitCode(name.charCodeAt(after))) continue;
        end = after;
        while (end < name.length && _isDigitCode(name.charCodeAt(end))) end++;
        num = parseInt(name.substring(after, end), 10);
        if (!isNaN(num)) used[num] = true;
    }
    return used;
}

function _seriesBucket(index, prefix) {
    var key = _foldStr(prefix);
    if (!index.series) index.series = {};
    if (!index.series[key]) {
        index.series[key] = { used: _collectTokenNumbers(index, prefix), assigned: {} };
    }
    return index.series[key];
}

function _resetSeriesAssigned(index) {
    var key;
    if (!index.series) return;
    for (key in index.series) {
        if (Object.prototype.hasOwnProperty.call(index.series, key)) index.series[key].assigned = {};
    }
}

function _nextSeriesNumber(index, prefix, origNum) {
    var bucket = _seriesBucket(index, prefix);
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

function _applyFoundToken(name, find, index) {
    var span, digits, pad, num, n, numStr, candidate, prefix;
    name = String(name);
    find = String(find || "");
    if (!find) return "";
    span = _tokenSpan(name, find);
    if (!span) return "";
    if (span.bare) {
        n = 1;
        while (n < 10000) {
            n++;
            candidate = name.substring(0, span.end) + String(n) + name.substring(span.end);
            if (!_nameIsTaken(index, candidate)) return candidate;
        }
        return name + " " + String(new Date().getTime());
    }
    digits = name.substring(span.digitAt, span.end);
    if (!digits) return "";
    pad = digits.length;
    num = parseInt(digits, 10);
    if (isNaN(num)) num = 0;
    prefix = name.substring(0, span.digitAt);
    n = _nextSeriesNumber(index, prefix, num);
    if (!n) return name + " " + String(new Date().getTime());
    numStr = String(n);
    while (numStr.length < pad) numStr = "0" + numStr;
    /* Same version number may name both the folder and its comps (AE allows that). */
    return name.substring(0, span.digitAt) + numStr + name.substring(span.end);
}

function _joinAdded(stem, mode, text, num) {
    var piece = text + num;
    if (mode === "prefix") return piece + stem;
    return stem + piece;
}

function _stripAdded(name, mode, text) {
    var i, head, rest, j;
    name = String(name);
    text = String(text || "");
    if (!text) return name;
    if (mode === "prefix") {
        if (name.indexOf(text) !== 0) return name;
        rest = name.substring(text.length);
        j = 0;
        while (j < rest.length && _isDigitCode(rest.charCodeAt(j))) j++;
        if (j > 0) return rest.substring(j);
        return rest;
    }
    if (name.length >= text.length && name.substring(name.length - text.length) === text) {
        return name.substring(0, name.length - text.length);
    }
    i = name.length;
    while (i > 0 && _isDigitCode(name.charCodeAt(i - 1))) i--;
    if (i < name.length && i >= text.length) {
        head = name.substring(0, i);
        if (head.substring(head.length - text.length) === text) {
            return head.substring(0, head.length - text.length);
        }
    }
    return name;
}

function _addedName(name, mode, text, index) {
    var stem, n, num, candidate;
    if (mode !== "prefix") mode = "suffix";
    stem = _stripAdded(name, mode, text);
    n = 0;
    while (n < 10000) {
        n++;
        num = n === 1 ? "" : String(n);
        candidate = _joinAdded(stem, mode, text, num);
        if (!_nameIsTaken(index, candidate)) return candidate;
    }
    return name + " " + String(new Date().getTime());
}

function _copyName(origName, explicit, p, index, pass) {
    var text, key, tokenName, name, mode;
    if (explicit) {
        name = explicit;
        if (pass === 0) return _uniqueName(name, index);
        if (_nameIsTaken(index, name)) return _incrementName(name, index);
        return name;
    }
    text = _trim(p.value);
    mode = String(p.mode || "suffix");
    if (text) return _addedName(origName, mode, text, index);
    key = _trim(p.find);
    if (key) {
        tokenName = _applyFoundToken(origName, key, index);
        if (tokenName) return tokenName;
    }
    return _appendNumber(origName, index);
}

function _rewireComp(comp, map, only) {
    var i, layer, src, next, n;
    if (!comp) return 0;
    n = 0;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        src = _layerSourceComp(layer);
        if (!src) continue;
        if (only && !only[src.id]) continue;
        next = map[src.id];
        if (!next) continue;
        if (next.id === src.id) continue;
        try {
            layer.replaceSource(next, true);
            n++;
        } catch (e) {}
    }
    return n;
}

function _replaceLayersInParent(parent, origId, nextComp, indices) {
    var n = 0;
    var i, layer, src;
    if (!parent || !nextComp) return 0;

    _eachSelectedLayer(parent, function (lyr) {
        src = _layerSourceComp(lyr);
        if (src && src.id === origId) {
            try {
                lyr.replaceSource(nextComp, true);
                n++;
            } catch (e) {}
        }
    });
    if (n) return n;

    if (indices) {
        for (i = 0; i < indices.length; i++) {
            try {
                layer = parent.layer(Number(indices[i]));
                src = _layerSourceComp(layer);
                if (src && src.id === origId) {
                    layer.replaceSource(nextComp, true);
                    n++;
                }
            } catch (e2) {}
        }
    }
    return n;
}

function dupPing() {
    try {
        if (!app.project) return _dpErr("No project");
        return _dpOk({ host: "AEFT" });
    } catch (e) {
        return _dpErr(String(e));
    }
}

function dupLock(which) {
    which = String(which || "");
    if (which === "project" || which === "folder" || which === "viewer" || which === "open") _dpPrefer = which;
    return dupGetTree();
}

function dupPeek() {
    try {
        if (!app.project) return _dpOk({ sig: "none" });
        return _dpOk({ sig: _selectionSig(_selectionInfo()) });
    } catch (e) {
        return _dpErr(String(e));
    }
}

function dupGetTree() {
    try {
        if (!app.project) return _dpErr("Open a project first.");
        var info = _selectionInfo();
        var roots = [];
        var nodes = [];
        var i, c, r, walking;
        for (i = 0; i < info.roots.length; i++) {
            r = info.roots[i];
            c = r.comp;
            walking = {};
            walking[c.id] = true;
            roots.push({
                id: c.id,
                name: c.name,
                w: c.width,
                h: c.height,
                layerIdx: r.layerIdx,
                folderId: r.folderId || 0
            });
            nodes.push({
                id: c.id,
                name: c.name,
                used: r.layerIdx.length || 1,
                w: c.width,
                h: c.height,
                cycle: false,
                children: _buildNode(c, walking)
            });
        }
        var hasFolders = info.folders && info.folders.length;
        return _dpOk({
            empty: !roots.length && !hasFolders,
            src: info.src,
            from: info.from || "",
            parentId: info.parentId || 0,
            altSrc: info.altSrc || "",
            altName: info.altName || "",
            timelineLock: info.timelineLock || "",
            timelineName: info.timelineName || "",
            projectLock: info.projectLock || "",
            projectName: info.projectName || "",
            layerPick: info.layerPick || [],
            roots: roots,
            nodes: nodes,
            folders: info.folders || [],
            names: (roots.length || hasFolders) ? _dpProjectNames() : [],
            sig: _selectionSig(info)
        });
    } catch (e) {
        return _dpErr(String(e));
    }
}

function dupRun(jsonStr) {
    try {
        if (!app.project) return _dpErr("Open a project first.");
        var p = _dpParse(jsonStr);
        var index = _projectIndex();
        var rootsIn = p.roots || [];
        var folderIn = p.folders || [];
        var roots = [];
        var folderRecs = [];
        var rootFolderId = {};
        var isRoot = {};
        var i, rec, id, orig, copy, name, c, r, fit, fi;
        var srcFolder, parentFolder, fname, nf, newFolders;
        for (i = 0; i < folderIn.length; i++) {
            fit = index.byId[Number(folderIn[i].id)];
            if (!fit || !(fit instanceof FolderItem)) return _dpErr("Folder not found. Reload and try again.");
            folderRecs.push({
                id: fit.id,
                name: fit.name,
                parent: fit.parentFolder || app.project.rootFolder
            });
        }
        for (i = 0; i < rootsIn.length; i++) {
            c = _indexedComp(index, rootsIn[i].id);
            if (!c) return _dpErr("Selected composition not found. Reload and try again.");
            if (isRoot[c.id]) continue;
            isRoot[c.id] = true;
            id = Number(rootsIn[i].folderId) || 0;
            roots.push({ comp: c, layerIdx: rootsIn[i].layerIdx || [], folderId: id });
            if (id) rootFolderId[c.id] = id;
        }
        if (!roots.length && !folderRecs.length) return _dpErr("Select a composition first.");

        var explicit = {};
        var requested = [];
        var items = p.items || [];
        for (i = 0; i < items.length; i++) {
            rec = items[i];
            id = Number(rec.id);
            if (!id) continue;
            requested.push(id);
            if (rec.custom && _trim(rec.name)) explicit[id] = _trim(rec.name);
        }

        var parentId = Number(p.parentId || 0);
        var parent = parentId ? _indexedComp(index, parentId) : null;
        var replaceSelected = !!(p.replaceSelected && parent);
        var copies = parseInt(p.copies, 10);
        if (isNaN(copies) || copies < 1) copies = 1;
        if (copies > 99) copies = 99;
        var dupRoots = replaceSelected || copies > 1;
        var folderMode = folderRecs.length > 0;
        if (!requested.length && !dupRoots && !folderMode) return _dpErr("Tick nested compositions to replace.");

        var reachable = [];
        var walkSeen = {};
        for (i = 0; i < roots.length; i++) {
            _walkReachable(roots[i].comp, walkSeen, reachable);
        }
        var inTree = {};
        for (i = 0; i < reachable.length; i++) inTree[reachable[i].id] = true;

        var will = {};
        for (i = 0; i < requested.length; i++) will[requested[i]] = true;
        for (i = 0; i < roots.length; i++) {
            if (dupRoots) will[roots[i].comp.id] = true;
        }

        var toDup = [];
        var seenDup = {};
        var missing = [];
        for (id in will) {
            if (!will.hasOwnProperty(id)) continue;
            id = Number(id);
            if (!id || seenDup[id]) continue;
            if (!inTree[id]) {
                missing.push(id);
                continue;
            }
            orig = _indexedComp(index, id);
            if (!orig) {
                missing.push(id);
                continue;
            }
            seenDup[id] = true;
            toDup.push(orig);
        }
        if (missing.length) return _dpErr("Some compositions are no longer in the tree. Reload.");
        if (!toDup.length && !folderMode) return _dpErr("Tick nested compositions to replace.");

        toDup.sort(function (a, b) { return a.id - b.id; });

        var allow = null;
        if (p.pairs) {
            allow = {};
            for (i = 0; i < p.pairs.length; i++) {
                var pr = p.pairs[i];
                if (!allow[pr[0]]) allow[pr[0]] = {};
                allow[pr[0]][pr[1]] = true;
            }
        }
        var map = {};
        var rewire = function (comp, origId) {
            if (!allow) return _rewireComp(comp, map);
            return _rewireComp(comp, map, allow[origId] || {});
        };
        var created = [];
        var replaced = 0;
        var madeFolders = [];
        var hostName = folderMode
            ? (folderRecs.length === 1 ? folderRecs[0].name : folderRecs.length + " folders")
            : (replaceSelected
                ? parent.name
                : (roots.length === 1 ? roots[0].comp.name : roots.length + " comps"));

        var pass;
        app.beginUndoGroup("Duplicator");
        try {
            for (pass = 0; pass < copies; pass++) {
                map = {};
                newFolders = {};
                _resetSeriesAssigned(index);
                for (fi = 0; fi < folderRecs.length; fi++) {
                    srcFolder = folderRecs[fi];
                    parentFolder = srcFolder.parent || app.project.rootFolder;
                    fname = _copyName(srcFolder.name, "", p, index, pass);
                    nf = parentFolder.items.addFolder(fname);
                    if (!nf) throw new Error("Could not duplicate folder " + srcFolder.name);
                    _claimName(index, fname);
                    if (nf.name !== fname) _claimName(index, nf.name);
                    newFolders[srcFolder.id] = nf;
                    madeFolders.push(nf.name);
                }
                for (i = 0; i < toDup.length; i++) {
                    orig = toDup[i];
                    copy = orig.duplicate();
                    if (!copy) throw new Error("Could not duplicate " + orig.name);
                    name = _copyName(orig.name, explicit[orig.id], p, index, pass);
                    copy.name = name;
                    _claimName(index, name);
                    map[orig.id] = copy;
                    if (rootFolderId[orig.id] && newFolders[rootFolderId[orig.id]]) {
                        copy.parentFolder = newFolders[rootFolderId[orig.id]];
                    }
                    created.push({ id: copy.id, name: copy.name, from: orig.name });
                }

                for (i = 0; i < toDup.length; i++) {
                    replaced += rewire(map[toDup[i].id], toDup[i].id);
                }

                if (pass > 0) continue;

                if (!folderMode) {
                    var inPlace = p.inPlace || [];
                    for (i = 0; i < inPlace.length; i++) {
                        id = Number(inPlace[i]);
                        if (!id || map[id] || !inTree[id]) continue;
                        replaced += rewire(_indexedComp(index, id), id);
                    }
                }

                for (i = 0; i < roots.length; i++) {
                    r = roots[i];
                    if (replaceSelected) {
                        if (!map[r.comp.id]) throw new Error("Could not duplicate " + r.comp.name);
                        replaced += _replaceLayersInParent(parent, r.comp.id, map[r.comp.id], r.layerIdx);
                    } else if (!folderMode && !map[r.comp.id]) {
                        replaced += rewire(r.comp, r.comp.id);
                    }
                }
            }
        } finally {
            app.endUndoGroup();
        }

        if (madeFolders.length) hostName = madeFolders.join(", ");

        return _dpOk({
            created: created,
            replaced: replaced,
            hostName: hostName,
            copies: copies,
            folders: madeFolders
        });
    } catch (e) {
        return _dpErr(String(e));
    }
}
