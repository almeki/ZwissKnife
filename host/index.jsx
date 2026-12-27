/* ZwissKnife — ExtendScript host (After Effects)
 *
 * Core: comps, precomp, ease, keys, fit, zoom, pictures.
 * Tabs load below via $.evalFile — do not paste them back in:
 *   loop.jsx, grid.jsx, wiggle-host.jsx, spring.jsx, markers-host.jsx,
 *   rail.jsx, tween.jsx, fly.jsx, zones.jsx
 */


function _skHostDir() {
    try {
        if (typeof $ !== "undefined" && $.fileName) return new File($.fileName).parent.fsName;
    } catch (eDir) {}
    return "";
}

function _skCompactFile(name) {
    var dir = _skHostDir();
    var file = null;
    if (dir) file = new File(dir + "/" + name);
    if ((!file || !file.exists) && typeof $ !== "undefined" && $.fileName) {
        try { file = new File(new File($.fileName).parent.fsName + "/" + name); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error(name + " missing");
    return file;
}

function _skFindMatch(layer, match) {
    var parade = null;
    var i, fx;
    try { parade = layer.property("ADBE Effect Parade"); } catch (e) { return null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && String(fx.matchName || "") === match) return fx;
    }
    return null;
}

function _skSelectOnlyLayer(layer) {
    var comp = null;
    var i;
    try { comp = layer.containingComp; } catch (e) { comp = null; }
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _skApplyCompact(layer, fileName, matchName, displayName) {
    var fx = _skFindMatch(layer, matchName);
    if (fx) {
        try { if (displayName) fx.name = displayName; } catch (eN) {}
        return fx;
    }
    _skSelectOnlyLayer(layer);
    layer.applyPreset(_skCompactFile(fileName));
    fx = _skFindMatch(layer, matchName);
    if (!fx) throw new Error("Could not add " + (displayName || fileName));
    try { if (displayName) fx.name = displayName; } catch (eName) {}
    return fx;
}

function _skCompactSlot(fx, match, index) {
    var p = null;
    if (!fx) return null;
    try { p = fx.property(match + "-" + index); } catch (e) { p = null; }
    return p;
}

function _skSetCompact(fx, match, index, value) {
    var p = _skCompactSlot(fx, match, index);
    if (!p) return false;
    try { p.setValue(value); return true; } catch (eSet) { return false; }
}

function _skFxOrExpr(owner, compact, field, oldName, oldProp) {
    oldName = oldName || field;
    oldProp = oldProp || "Slider";
    owner = owner ? String(owner) + "." : "";
    return "(function(){try{return " + owner + "effect(\"" + compact + "\")(\"" + field + "\")}catch(e){return " + owner + "effect(\"" + oldName + "\")(\"" + oldProp + "\")}})()";
}

function _skEnc(s) {
    s = String(s);
    var out = '"';
    for (var i = 0; i < s.length; i++) {
        var c = s.charAt(i);
        var code = s.charCodeAt(i);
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

function _pushComp(out, seen, comp) {
    if (!comp || !(comp instanceof CompItem)) return;
    try {
        if (seen[comp.id]) return;
        seen[comp.id] = true;
    } catch (e) {
        return;
    }
    out.push(comp);
}

function _isCompViewer(viewer) {
    if (!viewer) return false;
    try {
        return viewer.type === ViewerType.VIEWER_COMPOSITION ||
            viewer.type === ViewerType.VIEWER_LAYER;
    } catch (e) {
        return false;
    }
}

function _compViewerFocused() {
    var viewer = null;
    try { viewer = app.activeViewer; } catch (eV) { return false; }
    if (!_isCompViewer(viewer)) return false;
    try { return !!viewer.active; } catch (eA) { return false; }
}

function _compFromActiveItem() {
    try {
        var item = app.project.activeItem;
        if (item && item instanceof CompItem) return item;
    } catch (e) {}
    return null;
}

function _compsFromViewer() {
    var out = [];
    var seen = {};
    var comp = _compFromActiveItem();
    if (!comp) return out;

    try {
        var layers = comp.selectedLayers;
        if (layers && layers.length) {
            var i;
            for (i = 0; i < layers.length; i++) {
                try {
                    var src = layers[i].source;
                    if (src && src instanceof CompItem) _pushComp(out, seen, src);
                } catch (eLayer) {}
            }
            if (out.length) return out;
        }
    } catch (eLy) {}

    _pushComp(out, seen, comp);
    return out;
}

function _compsFromProjectSelection() {
    var out = [];
    var seen = {};
    try {
        var sel = app.project.selection;
        if (sel && sel.length) {
            var i;
            for (i = 0; i < sel.length; i++) {
                if (sel[i] instanceof CompItem) _pushComp(out, seen, sel[i]);
            }
        }
    } catch (e) {}
    return out;
}

function _skSelectedComps() {
    if (_compViewerFocused()) return _compsFromViewer();
    return _compsFromProjectSelection();
}

function _cloneAddXY(v, dx, dy) {
    if (v && typeof v === "object" && typeof v.length === "number") {
        var out = [];
        for (var i = 0; i < v.length; i++) out[i] = v[i];
        if (out.length > 0) out[0] += dx;
        if (out.length > 1) out[1] += dy;
        return out;
    }
    return v;
}

function _offsetScalar(prop, d) {
    if (!prop || d === 0) return;
    try { if (prop.expressionEnabled) return; } catch (e0) {}
    var n = 0;
    try { n = prop.numKeys; } catch (e1) { return; }
    if (n > 0) {
        for (var k = 1; k <= n; k++) {
            try { prop.setValueAtKey(k, prop.keyValue(k) + d); } catch (e2) {}
        }
    } else {
        try { prop.setValue(prop.value + d); } catch (e3) {}
    }
}

function _offsetSpatial(prop, dx, dy) {
    if (!prop || (dx === 0 && dy === 0)) return;
    try { if (prop.expressionEnabled) return; } catch (e0) {}

    var separated = false;
    try { separated = !!prop.dimensionsSeparated; } catch (e1) {}
    if (separated) {
        var xProp = null;
        var yProp = null;
        try { xProp = prop.getSeparationFollower(0); } catch (e2) {}
        try { yProp = prop.getSeparationFollower(1); } catch (e3) {}
        if (xProp) _offsetScalar(xProp, dx);
        if (yProp) _offsetScalar(yProp, dy);
        return;
    }

    var n = 0;
    try { n = prop.numKeys; } catch (e6) { return; }
    if (n > 0) {
        for (var k = 1; k <= n; k++) {
            try { prop.setValueAtKey(k, _cloneAddXY(prop.keyValue(k), dx, dy)); } catch (e7) {}
        }
    } else {
        try { prop.setValue(_cloneAddXY(prop.value, dx, dy)); } catch (e8) {}
    }
}

function _keepLayersInPlace(comp, oldW, oldH) {
    var dx = (comp.width - oldW) / 2;
    var dy = (comp.height - oldH) / 2;
    if (dx === 0 && dy === 0) return;

    for (var i = 1; i <= comp.numLayers; i++) {
        var layer = comp.layer(i);
        try { if (layer.parent) continue; } catch (eP) {}

        var t = null;
        try { t = layer.property("ADBE Transform Group"); } catch (eT) {}
        if (!t) continue;

        var pos = null;
        try { pos = t.property("ADBE Position"); } catch (ePos) {}
        _offsetSpatial(pos, dx, dy);

        var poi = null;
        try { poi = t.property("ADBE Point of Interest"); } catch (ePoi) {}
        if (poi) _offsetSpatial(poi, dx, dy);
    }

    try {
        var roi = comp.regionOfInterest;
        if (roi && roi.length >= 4) {
            comp.regionOfInterest = [roi[0] + dx, roi[1] + dy, roi[2], roi[3]];
        }
    } catch (eRoi) {}
}

function _gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) {
        var t = b;
        b = a % b;
        a = t;
    }
    return a ? a : 1;
}

function _ratioName(w, h) {
    w = Math.round(Number(w));
    h = Math.round(Number(h));
    if (w === 1080 && h === 1920) return "9x16";
    if (w === 1080 && h === 1080) return "1x1";
    if (w === 1080 && h === 1350) return "4x5";
    if (w === 1920 && h === 1080) return "16x9";
    if (!(w > 0 && h > 0)) return "";
    var r = w / h;
    if (Math.abs(r - (9 / 16)) < 0.02) return "9x16";
    if (Math.abs(r - 1) < 0.02) return "1x1";
    if (Math.abs(r - (4 / 5)) < 0.02) return "4x5";
    if (Math.abs(r - (16 / 9)) < 0.02) return "16x9";
    var g = _gcd(w, h);
    return Math.round(w / g) + "x" + Math.round(h / g);
}

function _replaceRatioInName(name, ratio) {
    if (!ratio) return name;
    var parts = String(name || "").split("_");
    var found = -1;
    var i;
    for (i = 0; i < parts.length; i++) {
        if (/^[0-9]+x[0-9]+$/i.test(parts[i])) {
            found = i;
            break;
        }
    }
    if (found < 0) return name;
    parts[found] = ratio;
    return parts.join("_");
}

function _cleanPart(s) {
    s = String(s || "");
    var out = "";
    for (var i = 0; i < s.length; i++) {
        var c = s.charAt(i);
        if (c === "_" || c === "\\" || c === "/" || c === ":" || c === "*" || c === "?" || c === "\"" || c === "<" || c === ">" || c === "|") continue;
        out += c;
    }
    return out.replace(/^\s+|\s+$/g, "");
}

function _pCodeFromName(name) {
    var parts = String(name || "").split("_");
    var i;
    for (i = 0; i < parts.length; i++) {
        if (/^p[0-9]+$/i.test(parts[i])) return parts[i];
    }
    return "";
}

function _pcodesMixed(comps) {
    if (!comps || comps.length < 2) return false;
    var first = _pCodeFromName(comps[0].name).toLowerCase();
    var i;
    for (i = 1; i < comps.length; i++) {
        if (_pCodeFromName(comps[i].name).toLowerCase() !== first) return true;
    }
    return false;
}

function _pcodesJson(comps) {
    var seen = {};
    var bits = [];
    var i;
    for (i = 0; i < comps.length; i++) {
        var p = _pCodeFromName(comps[i].name);
        var key = p.toLowerCase();
        if (seen[key]) continue;
        seen[key] = true;
        bits.push(_skEnc(p));
    }
    return "[" + bits.join(",") + "]";
}

function _buildName(parts, ratio, pKeep, roles) {
    var bits = [];
    var dynamic = !!(roles && roles.length);
    var n = dynamic ? parts.length : 11;
    if (dynamic && n > roles.length) n = roles.length;
    if (n > 24) n = 24;
    var i, role, bit;
    for (i = 0; i < n; i++) {
        role = "";
        if (dynamic) role = String(roles[i] || "");
        else if (i === 3) role = "size";
        else if (i === 1) role = "pcode";
        if (role === "size") bit = ratio;
        else if (role === "pcode" && pKeep !== null && pKeep !== undefined) bit = _cleanPart(pKeep);
        else bit = _cleanPart(parts[i]);
        if (bit) bits.push(bit);
    }
    return bits.join("_");
}

function _readNameSpec(raw) {
    var data;
    try { data = eval("(" + String(raw) + ")"); } catch (eParse) { data = null; }
    if (!data) return null;
    if (data.parts) return { parts: data.parts, roles: data.roles || null };
    if (typeof data !== "string" && data.length !== undefined) return { parts: data, roles: null };
    return null;
}

function _ratiosJson(comps) {
    var seen = {};
    var bits = [];
    for (var i = 0; i < comps.length; i++) {
        var r = _ratioName(comps[i].width, comps[i].height);
        if (seen[r]) continue;
        seen[r] = true;
        bits.push(_skEnc(r));
    }
    return "[" + bits.join(",") + "]";
}

function _timeIsFrames() {
    try {
        return app.project.timeDisplayType === TimeDisplayType.FRAMES;
    } catch (e) {
        return false;
    }
}

function _durationMixed(comps) {
    if (!comps || comps.length < 2) return false;
    var first = Number(comps[0].duration);
    var i;
    for (i = 1; i < comps.length; i++) {
        if (Math.abs(Number(comps[i].duration) - first) > 0.004) return true;
    }
    return false;
}

function _setCompDuration(comp, durVal, asFrames) {
    if (!comp || !(comp instanceof CompItem)) return;
    var fps = Number(comp.frameRate);
    if (!(fps > 0)) fps = 30;
    var sec = asFrames ? (Number(durVal) / fps) : Number(durVal);
    var minSec = 1 / fps;
    if (!(sec >= minSec)) sec = minSec;
    if (sec > 86400) sec = 86400;
    _applyCompDuration(comp, sec, {});
}

// Lengthening keeps layers that already reached the old end on the new end.
// A shorter trim stays short. Precomps that block that out-point grow too.
function _applyCompDuration(comp, sec, seen) {
    if (!comp || !(comp instanceof CompItem)) return;
    if (!seen) seen = {};
    var id;
    try { id = comp.id; } catch (eId) { return; }
    if (seen[id] === "busy") return;
    if (typeof seen[id] === "number" && seen[id] >= sec - 0.0001) return;
    seen[id] = "busy";

    var fps = Number(comp.frameRate);
    if (!(fps > 0)) fps = 30;
    var minSec = 1 / fps;
    var eps = 1 / fps;
    var oldDur = Number(comp.duration);
    var oldWaStart = 0;
    var oldWaDur = 0;
    try {
        oldWaStart = Number(comp.workAreaStart);
        oldWaDur = Number(comp.workAreaDuration);
    } catch (eWa0) {}

    try { comp.duration = sec; } catch (eDur) {}

    var newDur = Number(comp.duration);
    if (newDur > oldDur + 0.0001) {
        _extendEndingLayers(comp, oldDur, newDur, eps, seen);
    }
    _syncWorkArea(comp, oldDur, oldWaStart, oldWaDur, eps, minSec);
    seen[id] = Number(comp.duration);
}

function _syncWorkArea(comp, oldDur, oldWaStart, oldWaDur, eps, minSec) {
    try {
        var compDur = Number(comp.duration);
        var start = Number(comp.workAreaStart);
        var dur = Number(comp.workAreaDuration);
        if (compDur > oldDur + 0.0001 && (oldWaStart + oldWaDur) >= oldDur - eps) {
            dur = compDur - start;
        }
        if (start + dur > compDur) dur = compDur - start;
        if (dur < minSec) dur = minSec;
        comp.workAreaDuration = dur;
    } catch (eWa) {}
}

function _extendEndingLayers(comp, oldDur, newDur, eps, seen) {
    var i, layer, locked, count;
    try { count = comp.numLayers; } catch (eN) { return; }
    for (i = 1; i <= count; i++) {
        try { layer = comp.layer(i); } catch (eL) { continue; }
        locked = false;
        try {
            if (Number(layer.outPoint) < oldDur - eps) continue;
            try { locked = !!layer.locked; } catch (eLk) {}
            if (locked) layer.locked = false;
            if (!_setLayerOutPoint(layer, newDur, eps)) {
                _extendLayerSource(layer, newDur, seen);
                _setLayerOutPoint(layer, newDur, eps);
            }
        } catch (eLayer) {}
        if (locked) {
            try { layer.locked = true; } catch (eLock) {}
        }
    }
}

function _setLayerOutPoint(layer, t, eps) {
    try {
        layer.outPoint = t;
        return Number(layer.outPoint) >= t - eps;
    } catch (e) {
        return false;
    }
}

function _extendLayerSource(layer, newDur, seen) {
    var src, need;
    try { src = layer.source; } catch (eSrc) { return; }
    if (!src || !(src instanceof CompItem)) return;
    need = _sourceTimeAt(layer, newDur);
    if (!(need > Number(src.duration) + 0.0001)) return;
    if (need > 86400) need = 86400;
    _applyCompDuration(src, need, seen);
}

function _sourceTimeAt(layer, compTime) {
    var stretch = 100;
    var start = 0;
    try { stretch = Number(layer.stretch); } catch (eSt) {}
    try { start = Number(layer.startTime); } catch (eStart) {}
    if (!(stretch > 0)) stretch = 100;
    return (compTime - start) * (stretch / 100);
}

function _skCountSelectedLayers(comp) {
    var raw = null;
    try { raw = comp && comp.selectedLayers; } catch (e) { return 0; }
    try { return raw && raw.length ? raw.length : 0; } catch (eLen) { return 0; }
}

function _skCountProjectSelection() {
    try {
        var sel = app.project.selection;
        return sel && sel.length ? sel.length : 0;
    } catch (e) { return 0; }
}

function _skGetActiveViewer() {
    try { return app.activeViewer; } catch (e) { return null; }
}

// Composition/Layer viewer → layers; Project → items.
// When CEP steals focus, viewer.active is false — keep counting the open
// comp's layers if any are selected, otherwise project selection.
function _skUseLayerSelection() {
    var viewer = _skGetActiveViewer();
    var compViewer = _isCompViewer(viewer);
    var viewerActive = false;
    var comp = null;
    var layerN = 0;
    var itemN = 0;
    var useLayers = false;
    try { viewerActive = !!(viewer && viewer.active); } catch (eAct) {}
    try { comp = _skActiveComp(); } catch (eA) { comp = null; }
    if (!comp) try { comp = _compFromActiveItem(); } catch (eB) { comp = null; }
    layerN = _skCountSelectedLayers(comp);
    itemN = _skCountProjectSelection();
    if (viewerActive && compViewer) useLayers = true;
    else if (compViewer && layerN > 0) useLayers = true;
    else if (compViewer && itemN < 1) useLayers = true;
    return { useLayers: useLayers, comp: comp, layerN: layerN, itemN: itemN };
}

function _skActiveSelectionFields() {
    var source = _skUseLayerSelection();
    if (source.useLayers) {
        return ',"selectionKind":"layers","selectionCount":' + source.layerN;
    }
    return ',"selectionKind":"items","selectionCount":' + source.itemN;
}

function _infoJson(comps, nameOpt) {
    var c = comps[0];
    var nm = (nameOpt !== undefined && nameOpt !== null && String(nameOpt) !== "") ? nameOpt : c.name;
    return '{"ok":true,"count":' + comps.length +
        ',"width":' + c.width +
        ',"height":' + c.height +
        ',"fps":' + c.frameRate +
        ',"duration":' + c.duration +
        ',"durationMixed":' + (_durationMixed(comps) ? "true" : "false") +
        ',"timeFrames":' + (_timeIsFrames() ? "true" : "false") +
        ',"ratio":' + _skEnc(_ratioName(c.width, c.height)) +
        ',"ratios":' + _ratiosJson(comps) +
        ',"pcodes":' + _pcodesJson(comps) +
        _skActiveSelectionFields() +
        ',"name":' + _skEnc(nm) + '}';
}

function swissGetCompInfo() {
    try {
        var comps = _skSelectedComps();
        if (!comps.length) {
            return '{"ok":false,"error":"Select compositions in the active window","timeFrames":' +
                (_timeIsFrames() ? "true" : "false") + _skActiveSelectionFields() + '}';
        }
        return _infoJson(comps);
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + _skActiveSelectionFields() + '}';
    }
}

function _setCompFps(comp, fpsVal, deep, seen) {
    if (!comp || !(comp instanceof CompItem)) return;
    try {
        if (seen[comp.id]) return;
        seen[comp.id] = true;
    } catch (eSeen) {
        return;
    }
    try { comp.frameRate = fpsVal; } catch (eFps) {}
    if (!deep) return;
    for (var i = 1; i <= comp.numLayers; i++) {
        try {
            var src = comp.layer(i).source;
            if (src && src instanceof CompItem) _setCompFps(src, fpsVal, true, seen);
        } catch (eLayer) {}
    }
}

function _hexToRgb(hex) {
    var s = String(hex || "").replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    var n = parseInt(s, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function _rgbToHex(rgb) {
    var out = "";
    for (var i = 0; i < 3; i++) {
        var v = Math.round(Math.max(0, Math.min(1, Number(rgb[i]) || 0)) * 255);
        out += (v < 16 ? "0" : "") + v.toString(16);
    }
    return out.toUpperCase();
}

function _setBgEverywhere(rgb) {
    var n = 0;
    var total = 0;
    try { total = app.project.numItems; } catch (eN) { return 0; }
    for (var i = 1; i <= total; i++) {
        try {
            var it = app.project.item(i);
            if (!(it instanceof CompItem)) continue;
            it.bgColor = rgb;
            n++;
        } catch (eIt) {}
    }
    return n;
}

function swissApplyBg(hex, all) {
    try {
        var rgb = _hexToRgb(hex);
        if (!rgb) return '{"ok":false,"error":"Bad color"}';
        var everywhere = (all === true || all === 1 || String(all) === "1");
        var comps = everywhere ? [] : _skSelectedComps();
        if (!everywhere && !comps.length) {
            return '{"ok":false,"error":"Select compositions or tick BG in all comps"}';
        }
        app.beginUndoGroup("ZwissKnife — Background");
        var n = 0;
        if (everywhere) {
            n = _setBgEverywhere(rgb);
        } else {
            for (var i = 0; i < comps.length; i++) {
                try {
                    comps[i].bgColor = rgb;
                    n++;
                } catch (eBg) {}
            }
        }
        app.endUndoGroup();
        return '{"ok":true,"count":' + n + ',"all":' + (everywhere ? "true" : "false") + '}';
    } catch (e) {
        try { app.endUndoGroup(); } catch (e2) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissApplySize(w, h, fps, nestedFps, dur, durFrames) {
    try {
        var hasSize = (w !== null && w !== undefined && String(w) !== "null" && !isNaN(Number(w)));
        var hasFps = (fps !== null && fps !== undefined && String(fps) !== "null" && !isNaN(Number(fps)));
        var hasDur = (dur !== null && dur !== undefined && String(dur) !== "null" && !isNaN(Number(dur)));
        var width = hasSize ? Math.round(Number(w)) : 0;
        var height = hasSize ? Math.round(Number(h)) : 0;
        var fpsVal = hasFps ? Number(fps) : 0;
        var durVal = hasDur ? Number(dur) : 0;
        var asFrames = hasDur && (durFrames === true || durFrames === 1 || String(durFrames) === "1");
        var deepFps = hasFps && (nestedFps === true || nestedFps === 1 || String(nestedFps) === "1");

        if (hasSize && (isNaN(Number(h)) || String(h) === "null")) {
            return '{"ok":false,"error":"Enter both width and height"}';
        }
        if (hasSize && (width < 4 || height < 4)) {
            return '{"ok":false,"error":"Size must be at least 4×4"}';
        }
        if (hasSize && (width > 30000 || height > 30000)) {
            return '{"ok":false,"error":"Size too large"}';
        }
        if (hasFps && (fpsVal <= 0 || fpsVal > 999)) {
            return '{"ok":false,"error":"FPS out of range"}';
        }
        if (hasDur && durVal <= 0) {
            return '{"ok":false,"error":"Duration must be greater than 0"}';
        }
        if (!hasSize && !hasFps && !hasDur) {
            return '{"ok":false,"error":"Enter size, FPS or duration"}';
        }

        var comps = _skSelectedComps();
        if (!comps.length) return '{"ok":false,"error":"Select compositions in the active window"}';

        app.beginUndoGroup("ZwissKnife — Size");
        var seen = {};
        for (var i = 0; i < comps.length; i++) {
            var c = comps[i];
            if (hasSize) {
                var oldW = c.width;
                var oldH = c.height;
                c.width = width;
                c.height = height;
                _keepLayersInPlace(c, oldW, oldH);
                var nextName = _replaceRatioInName(c.name, _ratioName(c.width, c.height));
                if (nextName !== c.name) c.name = nextName;
            }
            if (hasFps) _setCompFps(c, fpsVal, deepFps, seen);
            if (hasDur) _setCompDuration(c, durVal, asFrames);
        }
        app.endUndoGroup();
        return _infoJson(comps);
    } catch (e) {
        try { app.endUndoGroup(); } catch (e2) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _skXformGroup(layer) {
    try { return layer.property("ADBE Transform Group"); } catch (e) { return null; }
}

function _skPrecompShift(pre, src) {
    var stretch = 1;
    var origin = 0;
    try { if (pre.stretch) stretch = pre.stretch / 100; } catch (e) {}
    if (!stretch) stretch = 1;
    try { origin = src.displayStartTime; } catch (e2) { origin = 0; }
    return { stretch: stretch, origin: origin, start: pre.startTime };
}

function _skParentTime(map, srcTime) {
    return map.start + (srcTime - map.origin) * map.stretch;
}

function _skReadPropState(prop) {
    var rec = { keys: [], value: null, expression: "", enabled: true };
    var n = 0;
    var k, key;
    if (!prop) return rec;
    try { rec.expression = prop.expression || ""; } catch (e) { rec.expression = ""; }
    try { rec.enabled = prop.expressionEnabled !== false; } catch (eEn) { rec.enabled = true; }
    try { n = prop.numKeys; } catch (eN) { n = 0; }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            key = { t: prop.keyTime(k), v: prop.keyValue(k), spatial: false };
            try { key.inType = prop.keyInInterpolationType(k); key.outType = prop.keyOutInterpolationType(k); } catch (eI) {}
            try { key.inEase = prop.keyInTemporalEase(k); key.outEase = prop.keyOutTemporalEase(k); } catch (eE) {}
            try { key.cont = prop.keyTemporalContinuous(k); key.auto = prop.keyTemporalAutoBezier(k); } catch (eC) {}
            try {
                key.inTan = prop.keyInSpatialTangent(k);
                key.outTan = prop.keyOutSpatialTangent(k);
                key.spCont = prop.keySpatialContinuous(k);
                key.spAuto = prop.keySpatialAutoBezier(k);
                key.rove = prop.keyRoving(k);
                key.spatial = true;
            } catch (eSp) {}
            rec.keys.push(key);
        }
    } else {
        try { rec.value = prop.value; } catch (eV) { rec.value = null; }
    }
    return rec;
}

function _skWritePropState(prop, rec) {
    var k, idx, key;
    if (!prop || !rec) return;
    while (true) {
        try { if (prop.numKeys < 1) break; } catch (eN) { break; }
        try { prop.removeKey(prop.numKeys); } catch (eR) { break; }
    }
    if (rec.keys && rec.keys.length) {
        for (k = 0; k < rec.keys.length; k++) {
            key = rec.keys[k];
            try { idx = prop.addKey(key.t); } catch (eA) { idx = 0; }
            if (!idx) continue;
            try { prop.setValueAtKey(idx, key.v); } catch (eV) {}
            try { if (key.inType) prop.setInterpolationTypeAtKey(idx, key.inType, key.outType); } catch (eI) {}
            try { if (key.inEase) prop.setTemporalEaseAtKey(idx, key.inEase, key.outEase); } catch (eT) {}
            try { if (key.cont !== undefined) prop.setTemporalContinuousAtKey(idx, key.cont); } catch (eTc) {}
            try { if (key.auto !== undefined) prop.setTemporalAutoBezierAtKey(idx, key.auto); } catch (eB) {}
            if (key.spatial) {
                try {
                    prop.setSpatialTangentsAtKey(idx, key.inTan, key.outTan);
                    prop.setSpatialContinuousAtKey(idx, key.spCont);
                    prop.setSpatialAutoBezierAtKey(idx, key.spAuto);
                    prop.setRovingAtKey(idx, key.rove);
                } catch (eSp) {}
            }
        }
    } else if (rec.value !== null && rec.value !== undefined) {
        try { prop.setValue(rec.value); } catch (eSet) {}
    }
    if (rec.expression) {
        try { prop.expression = rec.expression; } catch (eE) {}
        try { prop.expressionEnabled = rec.enabled !== false; } catch (eEn) {}
    }
}

function _skCopyProp(src, dst) {
    var kind = "";
    var i, n, sp, dp, expr, nKeys, k, idx;
    if (!src || !dst) return;
    try { kind = src.propertyType; } catch (e) { return; }
    if (kind === PropertyType.NAMED_GROUP || kind === PropertyType.INDEXED_GROUP) {
        try { n = src.numProperties; } catch (eN) { n = 0; }
        for (i = 1; i <= n; i++) {
            try { sp = src.property(i); } catch (eS) { sp = null; }
            try { dp = dst.property(i); } catch (eD) { dp = null; }
            if (sp && dp) _skCopyProp(sp, dp);
        }
        return;
    }
    if (kind !== PropertyType.PROPERTY) return;
    try { expr = src.expression || ""; } catch (eE) { expr = ""; }
    try { nKeys = src.numKeys; } catch (eK) { nKeys = 0; }
    if (nKeys > 0) {
        while (true) {
            try { if (dst.numKeys < 1) break; } catch (eC) { break; }
            try { dst.removeKey(dst.numKeys); } catch (eR) { break; }
        }
        for (k = 1; k <= nKeys; k++) {
            try { idx = dst.addKey(src.keyTime(k)); } catch (eA) { idx = 0; }
            if (!idx) continue;
            try { dst.setValueAtKey(idx, src.keyValue(k)); } catch (eV) {}
            try { dst.setInterpolationTypeAtKey(idx, src.keyInInterpolationType(k), src.keyOutInterpolationType(k)); } catch (eI) {}
            try { dst.setTemporalEaseAtKey(idx, src.keyInTemporalEase(k), src.keyOutTemporalEase(k)); } catch (eT) {}
            try { dst.setTemporalContinuousAtKey(idx, src.keyTemporalContinuous(k)); } catch (eTc) {}
            try { dst.setTemporalAutoBezierAtKey(idx, src.keyTemporalAutoBezier(k)); } catch (eB) {}
            try {
                dst.setSpatialTangentsAtKey(idx, src.keyInSpatialTangent(k), src.keyOutSpatialTangent(k));
                dst.setSpatialContinuousAtKey(idx, src.keySpatialContinuous(k));
                dst.setSpatialAutoBezierAtKey(idx, src.keySpatialAutoBezier(k));
                dst.setRovingAtKey(idx, src.keyRoving(k));
            } catch (eSp) {}
        }
    } else {
        try { dst.setValue(src.value); } catch (eSet) {}
    }
    if (expr) {
        try { dst.expression = expr; } catch (eEx) {}
    }
}

function _skSnapTransform(layer) {
    var group = _skXformGroup(layer);
    var list = [];
    function walk(node, path) {
        var count = 0;
        var i, prop, kind, next, p;
        try { count = node.numProperties; } catch (e) { return; }
        for (i = 1; i <= count; i++) {
            try { prop = node.property(i); } catch (eP) { prop = null; }
            if (!prop) continue;
            try { kind = prop.propertyType; } catch (eK) { continue; }
            next = path.slice(0);
            next.push(i);
            if (kind === PropertyType.PROPERTY) list.push({ path: next, data: _skReadPropState(prop) });
            else walk(prop, next);
        }
    }
    if (group) walk(group, []);
    return list;
}

function _skPropByPath(group, path) {
    var node = group;
    var i;
    for (i = 0; i < path.length; i++) {
        try { node = node.property(path[i]); } catch (e) { return null; }
        if (!node) return null;
    }
    return node;
}

function _skRestoreTransform(layer, snap) {
    var group = _skXformGroup(layer);
    var i, prop;
    if (!group || !snap) return;
    for (i = 0; i < snap.length; i++) {
        prop = _skPropByPath(group, snap[i].path);
        _skWritePropState(prop, snap[i].data);
    }
}

function _skLayerExprs(layer) {
    var list = [];
    function walk(node, path) {
        var count = 0;
        var i, prop, kind, next, expr, enabled;
        try { count = node.numProperties; } catch (e) { return; }
        for (i = 1; i <= count; i++) {
            try { prop = node.property(i); } catch (eP) { prop = null; }
            if (!prop) continue;
            try { kind = prop.propertyType; } catch (eK) { continue; }
            next = path.slice(0);
            next.push(i);
            if (kind === PropertyType.PROPERTY) {
                expr = "";
                try { expr = prop.expression || ""; } catch (eE) { expr = ""; }
                if (!expr) continue;
                try { enabled = prop.expressionEnabled !== false; } catch (eEn) { enabled = true; }
                list.push({ path: next, expression: expr, enabled: enabled });
            } else walk(prop, next);
        }
    }
    walk(layer, []);
    return list;
}

function _skClearLayerExprs(layer) {
    _skWalkProps(layer, function (prop) {
        var expr = "";
        try { expr = prop.expression || ""; } catch (e) { expr = ""; }
        if (!expr) return;
        try { prop.expressionEnabled = false; } catch (eOff) {}
        try { prop.expression = ""; } catch (eClr) {}
    });
}

function _skPutLayerExprs(layer, list) {
    var i, prop;
    if (!list) return;
    for (i = 0; i < list.length; i++) {
        prop = _skPropByPath(layer, list[i].path);
        if (!prop) continue;
        try { prop.expression = list[i].expression; } catch (e) {}
        try { prop.expressionEnabled = list[i].enabled; } catch (e2) {}
    }
}

function _skCopyLayerUp(layer, comp) {
    try {
        layer.copyToComp(comp);
        return;
    } catch (e1) {}
    var saved = _skLayerExprs(layer);
    if (saved.length) _skClearLayerExprs(layer);
    try {
        layer.copyToComp(comp);
    } catch (e2) {
        if (saved.length) _skPutLayerExprs(layer, saved);
        throw e2;
    }
    if (saved.length) _skPutLayerExprs(layer, saved);
}

function _skRestoreSourceParents(records) {
    var i, guard, rec, parentRec, progressed, pending, okParent;
    pending = 0;
    for (i = 0; i < records.length; i++) {
        records[i].srcDone = !records[i].parentIndex;
        if (records[i].parentIndex) pending++;
    }
    for (guard = 0; guard < records.length && pending; guard++) {
        progressed = false;
        for (i = 0; i < records.length; i++) {
            rec = records[i];
            if (rec.srcDone) continue;
            parentRec = _skPairByIndex(records, rec.parentIndex);
            if (!parentRec || !parentRec.srcDone) continue;
            try { rec.layer.parent = parentRec.layer; } catch (e) {}
            rec.srcDone = true;
            pending--;
            progressed = true;
        }
        if (!progressed) break;
    }
    for (i = 0; i < records.length; i++) {
        rec = records[i];
        if (rec.xform && rec.parentIndex) {
            parentRec = _skPairByIndex(records, rec.parentIndex);
            okParent = false;
            try { okParent = !!(parentRec && rec.layer.parent === parentRec.layer); } catch (eOk) { okParent = false; }
            if (okParent) _skRestoreTransform(rec.layer, rec.xform);
        }
        try { rec.layer.locked = rec.locked; } catch (eL) {}
    }
}

function _skCopyMatch(srcGroup, dstGroup, match) {
    var src = null;
    var dst = null;
    if (!srcGroup || !dstGroup) return;
    try { src = srcGroup.property(match); } catch (e) { src = null; }
    try { dst = dstGroup.property(match); } catch (e2) { dst = null; }
    if (src && dst) _skCopyProp(src, dst);
}

function _skUnprecompNullName(comp, base) {
    var clean = _skCleanName(base);
    var name = clean + " null";
    var n = 2;
    while (_skLayerNamed(comp, name)) {
        name = clean + " null " + n;
        n++;
    }
    return name;
}

function _skUnprecompNull(comp, pre, above) {
    var ctrl = comp.layers.addNull();
    var srcT = _skXformGroup(pre);
    var dstT = _skXformGroup(ctrl);
    var preParent = null;
    var names = ["ADBE Position", "ADBE Scale", "ADBE Rotate X", "ADBE Rotate Y", "ADBE Rotate Z", "ADBE Orientation", "ADBE Opacity"];
    var i, ap, cur, zero;
    try { ctrl.name = _skUnprecompNullName(comp, pre.name); } catch (eN) {}
    try { ctrl.label = _skNullLabel(pre); } catch (eL) {}
    try { ctrl.threeDLayer = !!pre.threeDLayer; } catch (e3) {}
    try { ctrl.comment = "zwissknife-unprecomp"; } catch (eC) {}
    try { if (above) ctrl.moveBefore(above); else ctrl.moveBefore(pre); } catch (eM) {}
    try { preParent = pre.parent; } catch (eP) { preParent = null; }
    if (preParent) {
        try { ctrl.parent = preParent; } catch (ePar) {}
    }
    try { ctrl.startTime = pre.startTime; } catch (eS) {}
    try {
        if (srcT.property("ADBE Position").dimensionsSeparated) dstT.property("ADBE Position").dimensionsSeparated = true;
    } catch (eD) {}
    for (i = 0; i < names.length; i++) _skCopyMatch(srcT, dstT, names[i]);
    try { _skCopyMatch(srcT, dstT, "ADBE Position_0"); } catch (e0) {}
    try { _skCopyMatch(srcT, dstT, "ADBE Position_1"); } catch (e1) {}
    try { _skCopyMatch(srcT, dstT, "ADBE Position_2"); } catch (e2) {}
    try {
        ap = dstT.property("ADBE Anchor Point");
        cur = ap.value;
        zero = [];
        for (i = 0; i < cur.length; i++) zero.push(0);
        while (ap.numKeys > 0) ap.removeKey(ap.numKeys);
        ap.setValue(zero);
    } catch (eA) {}
    try { ctrl.inPoint = pre.inPoint; } catch (eI) {}
    try { ctrl.outPoint = pre.outPoint; } catch (eO) {}
    try { ctrl.enabled = pre.enabled !== false; } catch (eEn) {}
    try { ctrl.shy = !!pre.shy; } catch (eSh) {}
    try { ctrl.solo = !!pre.solo; } catch (eSo) {}
    return ctrl;
}

function _skCopyXform(src, dst) {
    var sg = _skXformGroup(src);
    var dg = _skXformGroup(dst);
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate X", "ADBE Rotate Y", "ADBE Rotate Z", "ADBE Orientation", "ADBE Opacity", "ADBE Point of Interest", "ADBE Position_0", "ADBE Position_1", "ADBE Position_2"];
    var i, sep;
    if (!sg || !dg) return;
    try {
        sep = !!sg.property("ADBE Position").dimensionsSeparated;
        if (!!dg.property("ADBE Position").dimensionsSeparated !== sep) dg.property("ADBE Position").dimensionsSeparated = sep;
    } catch (eD) {}
    for (i = 0; i < names.length; i++) {
        try { _skCopyMatch(sg, dg, names[i]); } catch (eC) {}
    }
}

function _skParentKeep(layer, parent, park) {
    var need3 = false;
    try { need3 = !!layer.threeDLayer; } catch (e3) { need3 = false; }
    try { if (!!park.threeDLayer !== need3) park.threeDLayer = need3; } catch (eP) {}
    _skCopyXform(layer, park);
    try { layer.parent = parent; } catch (ePar) {}
    _skCopyXform(park, layer);
}

function _skShiftUnpacked(layer, rec, pre, map) {
    var newStart = _skParentTime(map, rec.startTime);
    var newIn = _skParentTime(map, rec.inPoint);
    var newOut = _skParentTime(map, rec.outPoint);
    var preIn = pre.inPoint;
    var preOut = pre.outPoint;
    if (newOut >= preIn && newIn <= preOut) {
        if (newIn < preIn) newIn = preIn;
        if (newOut > preOut) newOut = preOut;
    }
    try {
        if (pre.stretch && pre.stretch !== 100) layer.stretch = (rec.stretch || 100) * pre.stretch / 100;
    } catch (eS) {}
    try { layer.startTime = newStart; } catch (eT) {}
    try { if (newOut > newIn) layer.inPoint = newIn; } catch (eI) {}
    try { if (newOut > newIn) layer.outPoint = newOut; } catch (eO) {}
}

function _skReadMatte(layer) {
    var info = { index: 0, type: null };
    try { if (layer.trackMatteLayer) info.index = layer.trackMatteLayer.index; } catch (e) {}
    try { info.type = layer.trackMatteType; } catch (eT) { info.type = null; }
    return info;
}

function _skApplyMatte(layer, matte, type) {
    if (!layer || !matte) return;
    try {
        if (typeof TrackMatteType !== "undefined" && type === TrackMatteType.NO_TRACK_MATTE) return;
    } catch (eN) {}
    if (type === null || type === undefined) {
        try { type = TrackMatteType.ALPHA; } catch (eA) { type = null; }
    }
    try { layer.setTrackMatte(matte, type); return; } catch (e) {}
    try { layer.trackMatteLayer = matte; } catch (e2) {}
}

function _skRelinkInner(records) {
    var i, guard, rec, parentRec, progressed, pending;
    pending = 0;
    for (i = 0; i < records.length; i++) {
        records[i].linked = !records[i].parentIndex;
        if (records[i].parentIndex) pending++;
    }
    for (guard = 0; guard < records.length && pending; guard++) {
        progressed = false;
        for (i = 0; i < records.length; i++) {
            rec = records[i];
            if (rec.linked) continue;
            parentRec = _skPairByIndex(records, rec.parentIndex);
            if (!parentRec || !parentRec.linked || !parentRec.neu) continue;
            try { rec.neu.parent = parentRec.neu; } catch (e) {}
            try { if (rec.neu.parent !== parentRec.neu) continue; } catch (e2) { continue; }
            rec.linked = true;
            pending--;
            progressed = true;
        }
        if (!progressed) break;
    }
}

function _skOpacityIsFlat(layer) {
    var op = null;
    try { op = _skXformGroup(layer).property("ADBE Opacity"); } catch (e) { op = null; }
    if (!op) return true;
    try { if (op.expression) return false; } catch (eE) {}
    try { if (op.numKeys > 0) return false; } catch (eK) {}
    try { return Math.abs(op.value - 100) < 0.01; } catch (eV) { return true; }
}

function _skMapLayerIndex(v, map) {
    var idx = 0;
    if (v && typeof v === "object") {
        try { idx = v.index || 0; } catch (e) { idx = 0; }
    } else {
        idx = parseInt(v, 10);
    }
    if (!idx || !map[idx]) return 0;
    try { return map[idx].index; } catch (e2) { return 0; }
}

function _skRemapOneRef(prop, map) {
    var k, next, cur;
    try { if (prop.numKeys > 0) {
        for (k = 1; k <= prop.numKeys; k++) {
            next = _skMapLayerIndex(prop.keyValue(k), map);
            if (next) prop.setValueAtKey(k, next);
        }
        return;
    } } catch (eK) {}
    try { cur = prop.value; } catch (eV) { return; }
    next = _skMapLayerIndex(cur, map);
    if (next) {
        try { prop.setValue(next); } catch (eS) {}
    }
}

function _skRemapGroup(group, map) {
    var count = 0;
    var i, prop, kind, vt;
    try { count = group.numProperties; } catch (e) { return; }
    for (i = 1; i <= count; i++) {
        try { prop = group.property(i); } catch (eP) { prop = null; }
        if (!prop) continue;
        try { kind = prop.propertyType; } catch (eK) { continue; }
        if (kind === PropertyType.PROPERTY) {
            try { vt = prop.propertyValueType; } catch (eT) { vt = null; }
            if (vt === PropertyValueType.LAYER_INDEX) _skRemapOneRef(prop, map);
        } else {
            _skRemapGroup(prop, map);
        }
    }
}

function _skRemapLayerRefs(layer, map) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { fx = null; }
    if (fx) _skRemapGroup(fx, map);
}

function _skWalkProps(group, fn) {
    var count = 0;
    var i, prop;
    try { count = group.numProperties; } catch (e) { return; }
    for (i = 1; i <= count; i++) {
        try { prop = group.property(i); } catch (eP) { prop = null; }
        if (!prop) continue;
        try {
            if (prop.propertyType === PropertyType.PROPERTY) fn(prop);
            else _skWalkProps(prop, fn);
        } catch (eW) {}
    }
}

function _skFixUnprecompExpr(layer, compName) {
    var name = String(compName);
    var dq = 'comp("' + name.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '")';
    var sq = "comp('" + name.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "')";
    _skWalkProps(layer, function (prop) {
        var expr = "";
        try { expr = prop.expression; } catch (e) { expr = ""; }
        if (!expr || (expr.indexOf(dq) < 0 && expr.indexOf(sq) < 0)) return;
        try { prop.expression = expr.split(dq).join("thisComp").split(sq).join("thisComp"); } catch (eSet) {}
    });
}

function _skDropCopies(records, ctrl) {
    var i;
    for (i = 0; i < records.length; i++) {
        if (!records[i].neu) continue;
        try { records[i].neu.remove(); } catch (e) {}
        records[i].neu = null;
    }
    if (ctrl) {
        try { ctrl.remove(); } catch (eC) {}
    }
}

function _skPairByIndex(pairs, index) {
    var i;
    for (i = 0; i < pairs.length; i++) {
        if (pairs[i].index === index) return pairs[i];
    }
    return null;
}

function _skAnchorAt(pre, t) {
    var ap = null;
    try { ap = _skXformGroup(pre).property("ADBE Anchor Point"); } catch (e) { ap = null; }
    if (!ap) return [0, 0, 0];
    try { return ap.valueAtTime(t, false); } catch (eT) {}
    try { return ap.value; } catch (eV) { return [0, 0, 0]; }
}

function _skSubVec(v, anc) {
    var out = [];
    var i;
    if (typeof v === "number") return v - ((anc && anc.length) ? anc[0] : 0);
    for (i = 0; i < v.length; i++) out.push(v[i] - ((anc && anc.length > i) ? anc[i] : 0));
    return out;
}

function _skCopyKey(key) {
    return {
        t: key.t,
        v: key.v,
        inType: key.inType,
        outType: key.outType,
        inEase: key.inEase,
        outEase: key.outEase,
        cont: key.cont,
        auto: key.auto,
        inTan: key.inTan,
        outTan: key.outTan,
        spCont: key.spCont,
        spAuto: key.spAuto,
        rove: key.rove,
        spatial: key.spatial
    };
}

function _skShiftPosState(data, pre, axis) {
    var rec = { keys: [], value: null, expression: data.expression, enabled: data.enabled };
    var k, key, copy, anc, useAxis;
    useAxis = !(axis === undefined || axis === null);
    if (data.keys && data.keys.length) {
        for (k = 0; k < data.keys.length; k++) {
            key = data.keys[k];
            copy = _skCopyKey(key);
            anc = _skAnchorAt(pre, key.t);
            copy.v = useAxis ? (key.v - (anc[axis] || 0)) : _skSubVec(key.v, anc);
            rec.keys.push(copy);
        }
    } else if (data.value !== null && data.value !== undefined) {
        anc = _skAnchorAt(pre, 0);
        try { anc = _skAnchorAt(pre, pre.containingComp.time); } catch (e) {}
        rec.value = useAxis ? (data.value - (anc[axis] || 0)) : _skSubVec(data.value, anc);
    }
    return rec;
}

function _skSnapLiveXform(layer) {
    var g = _skXformGroup(layer);
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate X", "ADBE Rotate Y", "ADBE Rotate Z", "ADBE Orientation", "ADBE Point of Interest"];
    var list = [];
    var i, prop, axes, a;
    if (!g) return list;
    for (i = 0; i < names.length; i++) {
        try { prop = g.property(names[i]); } catch (e) { prop = null; }
        if (!prop) continue;
        list.push({ name: names[i], data: _skReadPropState(prop) });
    }
    try {
        if (g.property("ADBE Position").dimensionsSeparated) {
            axes = ["ADBE Position_0", "ADBE Position_1", "ADBE Position_2"];
            for (a = 0; a < axes.length; a++) {
                try { prop = g.property(axes[a]); } catch (eA) { prop = null; }
                if (!prop) continue;
                list.push({ name: axes[a], axis: a, data: _skReadPropState(prop) });
            }
        }
    } catch (eS) {}
    return list;
}

function _skApplyLiveXform(layer, snap, pre, shiftPos) {
    var g = _skXformGroup(layer);
    var i, prop, data, posLike;
    if (!g || !snap) return;
    for (i = 0; i < snap.length; i++) {
        try { prop = g.property(snap[i].name); } catch (e) { prop = null; }
        if (!prop) continue;
        data = snap[i].data;
        posLike = snap[i].name === "ADBE Position" || snap[i].axis === 0 || snap[i].axis > 0;
        if (posLike && snap[i].name === "ADBE Position") {
            var ax, split = false;
            for (ax = 0; ax < snap.length; ax++) if (snap[ax].axis === 0 || snap[ax].axis > 0) split = true;
            if (split) continue;
        }
        if (shiftPos && posLike) data = _skShiftPosState(snap[i].data, pre, snap[i].axis);
        _skWritePropState(prop, data);
    }
}

function _skMtCopyKeyedXform(srcLayer, dstLayer) {
    var srcT = _skXformGroup(srcLayer);
    var dstT = _skXformGroup(dstLayer);
    var i, n, sp, dp, sep, keys;
    if (!srcT || !dstT) return;
    try { n = srcT.numProperties; } catch (e) { n = 0; }
    for (i = 1; i <= n; i++) {
        try { sp = srcT.property(i); } catch (eS) { sp = null; }
        if (!sp) continue;
        try { dp = dstT.property(sp.matchName); } catch (eD) { dp = null; }
        if (!dp) continue;
        try { sep = !!sp.dimensionsSeparated; } catch (eSep) { sep = false; }
        if (sep) continue;
        try { keys = sp.numKeys; } catch (eK) { keys = 0; }
        if (!(keys > 0)) continue;
        _skCopyProp(sp, dp);
    }
}

function _skMtRetargetExpr(layer, fromName, toName) {
    var from = 'comp("' + fromName + '")';
    var to = 'comp("' + toName + '")';
    _skWalkProps(layer, function (prop) {
        var expr = "";
        var enabled = true;
        try { enabled = prop.expressionEnabled !== false; } catch (eEn) { enabled = true; }
        if (!enabled) return;
        try { expr = prop.expression; } catch (e) { expr = ""; }
        if (!expr || expr.indexOf(from) < 0) return;
        try { prop.expression = expr.split(from).join(to); } catch (eSet) {}
    });
}

function _skMtAnchorDelta(pre, ctrl) {
    var src = null;
    var dst = null;
    var n, i, first, cur;
    try { src = _skXformGroup(pre).property("ADBE Anchor Point"); } catch (e) { src = null; }
    try { dst = _skXformGroup(ctrl).property("ADBE Anchor Point"); } catch (e2) { dst = null; }
    if (!src || !dst) return;
    try { n = dst.numKeys; } catch (eN) { n = 0; }
    if (n < 1) return;
    try { first = src.valueAtTime(src.keyTime(1), true); } catch (eF) { return; }
    for (i = 1; i <= n; i++) {
        try { cur = src.valueAtTime(src.keyTime(i), true); } catch (eC) { continue; }
        try { dst.setValueAtKey(i, _skSubVec(cur, first)); } catch (eSet) {}
    }
}

function _skCloneNum(v) {
    var out = [];
    var i;
    if (typeof v === "number") return v;
    if (!v || !v.length) return v;
    for (i = 0; i < v.length; i++) out.push(v[i]);
    return out;
}

function _skFreshLayer(comp, known) {
    var i, k, layer, seen;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        seen = false;
        for (k = 0; k < known.length; k++) {
            if (known[k] == layer) {
                seen = true;
                break;
            }
        }
        if (!seen) return layer;
    }
    return null;
}

function _skLayerList(comp) {
    var list = [];
    var i;
    for (i = 1; i <= comp.numLayers; i++) list.push(comp.layer(i));
    return list;
}

function _skParentDepth(records, rec) {
    var depth = 0;
    var guard = 0;
    var cur = rec;
    while (cur && cur.parentIndex && guard < records.length) {
        depth++;
        cur = _skPairByIndex(records, cur.parentIndex);
        guard++;
    }
    return depth;
}

function _skUnprecompOne(comp, pre) {
    var src = null;
    try { src = pre.source; } catch (e) { src = null; }
    if (!src || !(src instanceof CompItem) || src === comp) return 0;
    var count = 0;
    try { count = src.numLayers; } catch (eN) { count = 0; }
    if (!count) return 0;

    if (count === 1) {
        var only = null;
        var onlySrc = null;
        try { only = src.layer(1); } catch (eOnly) { only = null; }
        try { onlySrc = only ? only.source : null; } catch (eOS) { onlySrc = null; }
        if (only && onlySrc && (onlySrc instanceof CompItem) && onlySrc !== src) {
            _skUnprecompOne(src, only);
            try {
                if (src.numLayers > 0 && src.layer(1).nullLayer) src.layer(1).remove();
            } catch (eDrop) {}
            try { count = src.numLayers; } catch (eC2) { count = 0; }
            if (!count) return 0;
        }
    }

    var savedTime = 0;
    try { savedTime = comp.time; } catch (eTime) { savedTime = 0; }
    try { comp.time = comp.displayStartTime; } catch (eDisp) {}

    try {
        try { if (pre.locked) pre.locked = false; } catch (eL) {}

        var preIn = 0;
        var preOut = 0;
        var preStart = 0;
        var preParent = null;
        var worldPos = null;
        var worldScale = null;
        var worldRot = null;
        var anchorPos = null;
        var is3d = false;
        var i, layer, parentIndex, rec, neu, held, ctrl, parentRec, matteFx, matteVal;
        var known, snapshot, guard, best, bestD, depth, pending;
        var records = [];

        try { preIn = pre.inPoint; } catch (eI) {}
        try { preOut = pre.outPoint; } catch (eO) {}
        try { preStart = pre.startTime; } catch (eS) {}
        try { preParent = pre.parent; } catch (eP) { preParent = null; }
        try { is3d = !!pre.threeDLayer; } catch (e3) { is3d = false; }

        try { pre.parent = null; } catch (eUn) {}
        try { worldPos = _skCloneNum(pre.position.value); } catch (eWP) { worldPos = null; }
        try { worldScale = _skCloneNum(pre.scale.value); } catch (eWS) { worldScale = null; }
        try { worldRot = pre.rotation.value; } catch (eWR) { worldRot = null; }
        try { pre.parent = preParent; } catch (eRe) {}

        try {
            var ap = _skXformGroup(pre).property("ADBE Anchor Point");
            if (ap.numKeys > 0) anchorPos = _skCloneNum(ap.valueAtTime(ap.keyTime(1), true));
            else anchorPos = _skCloneNum(ap.value);
        } catch (eA) { anchorPos = null; }

        for (i = 1; i <= count; i++) {
            layer = src.layer(i);
            parentIndex = 0;
            matteVal = 0;
            try { if (layer.parent) parentIndex = layer.parent.index; } catch (ePar) { parentIndex = 0; }
            try {
                if (!(layer instanceof CameraLayer)) {
                    matteFx = layer.property("ADBE Effect Parade").property("ADBE Set Matte3");
                    if (matteFx) matteVal = matteFx.property(1).value;
                }
            } catch (eMat) { matteVal = 0; }
            rec = {
                index: i,
                layer: layer,
                parentIndex: parentIndex,
                locked: false,
                neu: null,
                matteVal: matteVal
            };
            try { rec.locked = !!layer.locked; } catch (eLock) {}
            records.push(rec);
        }

        for (i = 0; i < records.length; i++) {
            rec = records[i];
            layer = rec.layer;
            if (rec.locked) {
                try { layer.locked = false; } catch (eU) {}
            }
            held = null;
            try { held = layer.parent; } catch (eH) { held = null; }
            try { layer.parent = null; } catch (eOff) {}
            snapshot = _skLayerList(comp);
            try {
                layer.copyToComp(comp);
            } catch (eCopy) {
                if (held) {
                    try { layer.parent = held; } catch (eHold) {}
                }
                throw eCopy;
            }
            neu = _skFreshLayer(comp, snapshot);
            if (!neu) throw new Error("Unprecomp could not find the copied layer");
            try { neu.moveBefore(pre); } catch (eMove) {}
            rec.neu = neu;
            if (held) {
                try { layer.parent = held; } catch (eBack) {}
            }
            if (rec.locked) {
                try { layer.locked = true; } catch (eRelock) {}
            }
        }

        ctrl = comp.layers.addNull();
        try { ctrl.name = _skUnprecompNullName(comp, pre.name); } catch (eN) {}
        if (is3d) {
            try { ctrl.threeDLayer = true; } catch (e3b) {}
        }
        if (anchorPos) {
            try { ctrl.position.setValue(anchorPos); } catch (ePos) {
                try { ctrl.position.setValue([anchorPos[0], anchorPos[1], 0]); } catch (ePos2) {}
            }
        }

        for (i = 0; i < records.length; i++) {
            rec = records[i];
            if (!rec.neu) continue;
            if (is3d) {
                try { rec.neu.threeDLayer = true; } catch (e3c) {}
            }
        }
        pending = 0;
        for (i = 0; i < records.length; i++) if (records[i].parentIndex) pending++;
        for (guard = 0; guard < records.length && pending; guard++) {
            best = -1;
            bestD = -1;
            for (i = 0; i < records.length; i++) {
                rec = records[i];
                if (!rec.parentIndex || rec.linked || !rec.neu) continue;
                depth = _skParentDepth(records, rec);
                if (depth > bestD) {
                    bestD = depth;
                    best = i;
                }
            }
            if (best < 0) break;
            rec = records[best];
            parentRec = _skPairByIndex(records, rec.parentIndex);
            if (parentRec && parentRec.neu) {
                try { rec.neu.parent = parentRec.neu; } catch (eCh) {}
            }
            rec.linked = true;
            pending--;
        }
        for (i = 0; i < records.length; i++) {
            rec = records[i];
            if (rec.parentIndex || !rec.neu) continue;
            try { rec.neu.parent = ctrl; } catch (eRoot) {}
        }
        for (i = 0; i < records.length; i++) {
            rec = records[i];
            neu = rec.neu;
            if (!neu) continue;
            try { neu.startTime += preStart; } catch (eSt) {}
            try { if (neu.outPoint > preOut) neu.outPoint = preOut; } catch (eOut) {}
            if (rec.matteVal) {
                parentRec = _skPairByIndex(records, rec.matteVal);
                try {
                    matteFx = neu.property("ADBE Effect Parade").property("ADBE Set Matte3");
                    if (matteFx && parentRec && parentRec.neu) matteFx.property(1).setValue(parentRec.neu.index);
                } catch (eSetM) {}
            }
            _skMtRetargetExpr(neu, src.name, comp.name);
        }

        if (records[0] && records[0].neu) {
            try { ctrl.moveBefore(records[0].neu); } catch (eMb) {}
        }
        if (worldPos) {
            try { ctrl.position.setValue(worldPos); } catch (eW) {}
        }
        if (worldScale) {
            try { ctrl.scale.setValue(worldScale); } catch (eSc) {}
        }
        if (worldRot !== null && worldRot !== undefined) {
            try { ctrl.rotation.setValue(worldRot); } catch (eRt) {}
        }
        if (preParent) {
            try { ctrl.parent = preParent; } catch (ePar2) {}
        }
        try { ctrl.startTime = preIn; } catch (eNs2) {}
        try { ctrl.outPoint = preIn; } catch (eNo) {}
        try { ctrl.outPoint = preOut; } catch (eNo2) {}
        try {
            if (pre.position.dimensionsSeparated) ctrl.position.dimensionsSeparated = true;
        } catch (eDim) {}
        _skMtCopyKeyedXform(pre, ctrl);
        _skMtAnchorDelta(pre, ctrl);
        try {
            if (worldPos && ctrl.position.numKeys < 1) ctrl.position.setValue(worldPos);
        } catch (ePin) {}

        try { pre.enabled = false; } catch (eDis) {}
        try { pre.remove(); } catch (eRm) {}
        try { ctrl.selected = true; } catch (eLast) {}
        for (i = 0; i < records.length; i++) {
            if (!records[i].neu) continue;
            try { records[i].neu.selected = true; } catch (eSelN) {}
            try { records[i].neu.locked = records[i].locked; } catch (eLk) {}
        }
        try { comp.time = savedTime; } catch (eRestOk) {}
        return count;
    } catch (err) {
        try { comp.time = savedTime; } catch (eRest) {}
        throw err;
    }
}

function swissUnprecomp() {
    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';
    var picked = [];
    var i, layer, src;
    for (i = 1; i <= comp.numLayers; i++) {
        try { layer = comp.layer(i); } catch (eL) { layer = null; }
        if (!layer) continue;
        try { if (!layer.selected) continue; } catch (eS) { continue; }
        src = null;
        try { src = layer.source; } catch (eSrc) { src = null; }
        if (src && (src instanceof CompItem)) picked.push(layer);
    }
    if (!picked.length) return '{"ok":false,"error":"Select a precomp layer"}';
    var moved = 0;
    var packs = 0;
    var quiet = false;
    try { app.beginSuppressDialogs(); quiet = true; } catch (eQ) { quiet = false; }
    try {
        app.beginUndoGroup("ZwissKnife — Unprecomp");
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eDes) {}
        }
        for (i = 0; i < picked.length; i++) {
            var n = _skUnprecompOne(comp, picked[i]);
            if (n) {
                moved += n;
                packs++;
            }
        }
        app.endUndoGroup();
    } catch (e) {
        try { app.endUndoGroup(); } catch (eEnd) {}
        if (quiet) {
            try { app.endSuppressDialogs(false); } catch (eS) {}
        }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
    if (quiet) {
        try { app.endSuppressDialogs(false); } catch (eS2) {}
    }
    if (!moved) return '{"ok":false,"error":"Nothing to unprecomp"}';
    var msg = "Unprecomp · " + moved + (moved === 1 ? " layer" : " layers");
    if (packs > 1) msg += " from " + packs + " precomps";
    return '{"ok":true,"message":' + _skEnc(msg) + '}';
}

function itemByName(name) {
    var i;
    if (!app.project) return null;
    for (i = 1; i <= app.project.numItems; i++) {
        try {
            if (app.project.item(i).name === name) return app.project.item(i);
        } catch (e) {}
    }
    return null;
}

function uniqueItemName(base) {
    var name = base;
    var n = 2;
    while (itemByName(name)) {
        name = base + " " + n;
        n++;
    }
    return name;
}

function _skCanPrecomp(layer) {
    if (!layer) return false;
    try { if (layer instanceof CameraLayer) return false; } catch (eCam) {}
    try { if (layer instanceof LightLayer) return false; } catch (eLight) {}
    return true;
}

function _skUnlockForPrecomp(comp, indices) {
    var i, layer;
    for (i = 0; i < indices.length; i++) {
        layer = null;
        try { layer = comp.layer(indices[i]); } catch (eL) { layer = null; }
        if (!layer) continue;
        try { if (layer.locked) layer.locked = false; } catch (eU) {}
    }
}

function swissPrecomp(together) {
    together = !!Number(together);
    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';
    var picked = [];
    var i, layer, name, made, layersIn, msg;
    for (i = 1; i <= comp.numLayers; i++) {
        try { layer = comp.layer(i); } catch (eL) { layer = null; }
        if (!layer) continue;
        try { if (!layer.selected) continue; } catch (eS) { continue; }
        if (!_skCanPrecomp(layer)) continue;
        picked.push(i);
    }
    if (!picked.length) return '{"ok":false,"error":"Select layers to precomp"}';
    made = 0;
    layersIn = picked.length;
    try {
        app.beginUndoGroup("ZwissKnife — Precomp");
        if (together && picked.length > 1) {
            try { name = uniqueItemName(_skCleanName(comp.layer(picked[0]).name)); } catch (eN) { name = uniqueItemName("Precomp"); }
            _skUnlockForPrecomp(comp, picked);
            comp.layers.precompose(picked, name, true);
            made = 1;
        } else {
            for (i = 0; i < picked.length; i++) {
                layer = null;
                try { layer = comp.layer(picked[i]); } catch (eG) { layer = null; }
                if (!layer) continue;
                try { if (layer.locked) layer.locked = false; } catch (eU) {}
                try { name = uniqueItemName(_skCleanName(layer.name)); } catch (eNm) { name = uniqueItemName("Precomp"); }
                try {
                    comp.layers.precompose([picked[i]], name, true);
                    made++;
                } catch (ePre) {}
            }
        }
        app.endUndoGroup();
    } catch (e) {
        try { app.endUndoGroup(); } catch (eEnd) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
    if (!made) return '{"ok":false,"error":"Could not precomp"}';
    if (together && layersIn > 1) msg = "Precomp · " + layersIn + " layers";
    else msg = "Precomp · " + made + (made === 1 ? " comp" : " comps");
    return '{"ok":true,"message":' + _skEnc(msg) + '}';
}

function swissApplyName(raw) {
    try {
        var spec = _readNameSpec(raw);
        if (!spec) return '{"ok":false,"error":"Bad name payload"}';

        var comps = _skSelectedComps();
        if (!comps.length) return '{"ok":false,"error":"Select compositions in the active window"}';

        app.beginUndoGroup("ZwissKnife — Name");
        var keepP = _pcodesMixed(comps);
        var lastName = "";
        for (var i = 0; i < comps.length; i++) {
            var c = comps[i];
            var ratio = _ratioName(c.width, c.height);
            var pKeep = keepP ? _pCodeFromName(c.name) : null;
            var next = _buildName(spec.parts, ratio, pKeep, spec.roles);
            if (next) {
                c.name = next;
                lastName = c.name;
            }
        }
        app.endUndoGroup();
        return _infoJson(comps, lastName);
    } catch (e) {
        try { app.endUndoGroup(); } catch (e2) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissNamePending(raw) {
    try {
        var spec = _readNameSpec(raw);
        if (!spec) return '{"ok":false,"error":"Bad name payload"}';

        var comps = _skSelectedComps();
        var keepP = _pcodesMixed(comps);
        var changed = 0;
        for (var i = 0; i < comps.length; i++) {
            var c = comps[i];
            var pKeep = keepP ? _pCodeFromName(c.name) : null;
            var next = _buildName(spec.parts, _ratioName(c.width, c.height), pKeep, spec.roles);
            if (next && next !== c.name) changed++;
        }
        return '{"ok":true,"count":' + comps.length + ',"changed":' + changed + '}';
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _extOf(item) {
    function fromName(n) {
        n = String(n || "");
        var d = n.lastIndexOf(".");
        if (d < 0 || d === n.length - 1) return "";
        return n.substring(d + 1).toLowerCase();
    }
    try {
        if (item.mainSource && item.mainSource.file) {
            var fromFile = fromName(item.mainSource.file.name);
            if (fromFile) return fromFile;
        }
    } catch (e0) {}
    try {
        return fromName(item.name);
    } catch (e1) {}
    return "";
}

function _extIn(ext, list) {
    var i;
    for (i = 0; i < list.length; i++) {
        if (list[i] === ext) return true;
    }
    return false;
}

function _isMissingFootage(item) {
    if (!(item instanceof FootageItem)) return false;
    try {
        if (item.footageMissing) return true;
    } catch (e0) {}
    try {
        if (item.mainSource instanceof PlaceholderSource) return true;
    } catch (e1) {}
    try {
        if (item.mainSource && item.mainSource.missing) return true;
    } catch (e2) {}
    try {
        if (item.mainSource instanceof FileSource && (!item.mainSource.file || !item.mainSource.file.exists)) return true;
    } catch (e3) {}
    return false;
}

function _itemKind(item) {
    if (item instanceof CompItem) return "Comps";
    if (!(item instanceof FootageItem)) return "Other";
    if (_isMissingFootage(item)) return "Missing";
    try {
        if (item.mainSource instanceof SolidSource) return "Solids";
    } catch (e0) {}
    var ext = _extOf(item);
    var images = ["png", "jpg", "jpeg", "psd", "psb", "tga", "tif", "tiff", "bmp", "webp", "heic", "exr"];
    var vectors = ["ai", "eps", "pdf", "svg"];
    var videos = ["mov", "mp4", "avi", "gif", "mkv", "m4v", "webm", "mxf", "mpg", "mpeg", "wmv", "flv", "mts", "m2ts"];
    var audios = ["mp3", "wav", "aac", "aif", "aiff", "m4a", "flac", "ogg", "wma"];
    var geo = ["obj", "c4d", "fbx", "glb", "gltf", "abc"];
    if (_extIn(ext, images)) return "Images";
    if (_extIn(ext, vectors)) return "Vectors";
    if (_extIn(ext, videos)) return "Video";
    if (_extIn(ext, audios)) return "Audios";
    if (_extIn(ext, geo)) return "3D Files";
    try {
        if (!item.hasVideo && item.hasAudio) return "Audios";
        if (item.mainSource && item.mainSource.isStill) return "Images";
        if (item.hasVideo) return "Video";
    } catch (e1) {}
    return "Other";
}

function _findChildFolder(parent, name) {
    var i;
    for (i = 1; i <= parent.numItems; i++) {
        var it = parent.item(i);
        if (it instanceof FolderItem && it.name === name) return it;
    }
    return null;
}

function _skEnsureFolder(parent, name) {
    var found = _findChildFolder(parent, name);
    if (found) return found;
    var folder = app.project.items.addFolder(name);
    folder.parentFolder = parent;
    return folder;
}

function _selectedProjectFolder() {
    var sel = app.project.selection;
    if (sel && sel.length) {
        var i;
        for (i = 0; i < sel.length; i++) {
            if (sel[i] instanceof FolderItem && sel[i] !== app.project.rootFolder) return sel[i];
        }
    }
    try {
        var active = app.project.activeItem;
        if (active && active instanceof FolderItem && active !== app.project.rootFolder) return active;
    } catch (e) {}
    return null;
}

function _gatherInFolder(folder, skip, items, folders) {
    var kids = [];
    var i;
    for (i = 1; i <= folder.numItems; i++) kids.push(folder.item(i));
    for (i = 0; i < kids.length; i++) {
        var it = kids[i];
        if (!it) continue;
        var skipped = false;
        try { skipped = !!(skip && skip[it.id]); } catch (eId) {}
        if (it instanceof FolderItem) {
            _gatherInFolder(it, skip, items, folders);
            if (!skipped) folders.push(it);
        } else if (!skipped) {
            items.push(it);
        }
    }
}

function _purgeEmptyFolders(root, keep) {
    var safety = 0;
    var changed = true;
    while (changed && safety < 40) {
        changed = false;
        safety++;
        var folders = [];
        _gatherInFolder(root, keep, [], folders);
        var i;
        for (i = 0; i < folders.length; i++) {
            var f = folders[i];
            try {
                if (keep[f.id]) continue;
                if (f.numItems === 0) {
                    f.remove();
                    changed = true;
                }
            } catch (eRm) {}
        }
    }
}

function swissOrganizeProject() {
    try {
        var root = _selectedProjectFolder();
        if (!root) return '{"ok":false,"error":"Select a folder in the Project panel"}';

        app.beginUndoGroup("ZwissKnife — Organize");
        try {
            if (String(root.name) !== "Assets") root.name = "Assets";
        } catch (eName) {}

        var compsFolder = _skEnsureFolder(root, "Comps");
        var keep = {};
        keep[root.id] = true;
        keep[compsFolder.id] = true;
        var typeFolders = {};
        typeFolders["Comps"] = compsFolder;

        var items = [];
        var folders = [];
        _gatherInFolder(root, {}, items, folders);

        var moved = 0;
        var i;
        for (i = 0; i < items.length; i++) {
            var it = items[i];
            var kind = _itemKind(it);
            var dest = typeFolders[kind];
            if (!dest) {
                dest = _skEnsureFolder(root, kind);
                typeFolders[kind] = dest;
                keep[dest.id] = true;
            }
            try {
                if (it.parentFolder.id !== dest.id) {
                    it.parentFolder = dest;
                    moved++;
                }
            } catch (eMv) {}
        }

        try { _purgeEmptyFolders(root, keep); } catch (ePurge) {}
        try { app.endUndoGroup(); } catch (eEnd) {}

        return '{"ok":true,"moved":' + moved +
            ',"folder":' + _skEnc(root.name) + '}';
    } catch (e) {
        try { app.endUndoGroup(); } catch (e2) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _collectCompsInFolder(folder, out, seen) {
    var kids = [];
    var i;
    for (i = 1; i <= folder.numItems; i++) kids.push(folder.item(i));
    for (i = 0; i < kids.length; i++) {
        var it = kids[i];
        if (!it) continue;
        if (it instanceof CompItem) {
            try {
                if (seen[it.id]) continue;
                seen[it.id] = true;
            } catch (eId) { continue; }
            out.push(it);
        } else if (it instanceof FolderItem) {
            _collectCompsInFolder(it, out, seen);
        }
    }
}

function _compsFromSelection() {
    var sel = app.project.selection;
    if (!sel || sel.length === 0) return null;
    var comps = [];
    var seen = {};
    var i;
    for (i = 0; i < sel.length; i++) {
        var it = sel[i];
        if (it instanceof FolderItem) {
            _collectCompsInFolder(it, comps, seen);
        } else if (it instanceof CompItem) {
            try {
                if (!seen[it.id]) {
                    seen[it.id] = true;
                    comps.push(it);
                }
            } catch (eComp) {}
        }
    }
    return comps;
}

function _markUsedFromComp(comp, keep) {
    if (!comp || !(comp instanceof CompItem)) return;
    try {
        if (keep[comp.id]) return;
        keep[comp.id] = true;
    } catch (eKeep) {
        return;
    }
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try {
            var src = comp.layer(i).source;
            if (!src) continue;
            if (src instanceof CompItem) _markUsedFromComp(src, keep);
            else keep[src.id] = true;
        } catch (eLy) {}
    }
}

function _isDefaultTextCompName(n) {
    n = String(n || "");
    return n === "Source Text" || n === "Исходный текст";
}

function _projectFolderPath(item) {
    var bits = [];
    var f;
    try { f = item.parentFolder; } catch (e0) { return ""; }
    var safety = 0;
    while (f && safety < 40) {
        safety++;
        try {
            if (f === app.project.rootFolder) break;
            bits.unshift(f.name);
            f = f.parentFolder;
        } catch (e1) {
            break;
        }
    }
    return bits.join("/");
}

function _keepDefaultTextComps(keep) {
    var extras = [];
    var i;
    for (i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (!(it instanceof CompItem)) continue;
        if (!_isDefaultTextCompName(it.name)) continue;
        extras.push(it);
        _markUsedFromComp(it, keep);
    }
    return extras;
}

function _markUsedByUsedIn(keep) {
    var changed = true;
    var safety = 0;
    while (changed && safety < 25) {
        changed = false;
        safety++;
        var i;
        for (i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            try {
                if (it instanceof FolderItem) continue;
                if (keep[it.id]) continue;
                var used = it.usedIn;
                if (!used || !used.length) continue;
                var j;
                for (j = 0; j < used.length; j++) {
                    try {
                        if (!keep[used[j].id]) continue;
                        if (it instanceof CompItem) _markUsedFromComp(it, keep);
                        else keep[it.id] = true;
                        changed = true;
                        break;
                    } catch (eU) {}
                }
            } catch (eIt) {}
        }
    }
}

function _unusedLabel(it) {
    var extra = "";
    var where = _projectFolderPath(it);
    try {
        if (it instanceof CompItem) extra = "comp";
        else if (_isMissingFootage(it)) extra = "missing";
        else if (it.mainSource instanceof SolidSource) extra = "solid";
        else if (it.mainSource instanceof PlaceholderSource) extra = "placeholder";
        else if (it.mainSource && it.mainSource.file) extra = String(it.mainSource.file.name);
        else extra = String(it.typeName || "footage");
    } catch (e) {
        extra = "item";
    }
    if (where) extra = extra ? (extra + " · " + where) : where;
    if (extra && extra !== it.name) return it.name + "  (" + extra + ")";
    return String(it.name);
}

function _unusedItems(keep) {
    var names = [];
    var n = 0;
    var i;
    for (i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (it instanceof FolderItem) continue;
        if (!(it instanceof CompItem) && !(it instanceof FootageItem)) continue;
        try {
            if (!keep[it.id]) {
                n++;
                names.push(_skEnc(_unusedLabel(it)));
            }
        } catch (eId) {}
    }
    return { n: n, json: "[" + names.join(",") + "]" };
}

function swissReducePreview() {
    try {
        var comps = _compsFromSelection();
        if (!comps) return '{"ok":false,"error":"Select a folder or compositions in the Project panel"}';
        if (comps.length === 0) return '{"ok":false,"error":"No compositions in the selected folders"}';
        var keep = {};
        var i;
        for (i = 0; i < comps.length; i++) _markUsedFromComp(comps[i], keep);
        _keepDefaultTextComps(keep);
        _markUsedByUsedIn(keep);
        var unused = _unusedItems(keep);
        return '{"ok":true,"kept":' + comps.length +
            ',"unused":' + unused.n +
            ',"names":' + unused.json + '}';
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissReduceProject() {
    try {
        var comps = _compsFromSelection();
        if (!comps) return '{"ok":false,"error":"Select a folder or compositions in the Project panel"}';
        if (comps.length === 0) return '{"ok":false,"error":"No compositions in the selected folders"}';

        var before = app.project.numItems;
        var keep = {};
        var i;
        for (i = 0; i < comps.length; i++) _markUsedFromComp(comps[i], keep);
        var ghosts = _keepDefaultTextComps(keep);
        var reduceList = [];
        for (i = 0; i < comps.length; i++) reduceList.push(comps[i]);
        for (i = 0; i < ghosts.length; i++) {
            try {
                var already = false;
                var j;
                for (j = 0; j < reduceList.length; j++) {
                    if (reduceList[j].id === ghosts[i].id) { already = true; break; }
                }
                if (!already) reduceList.push(ghosts[i]);
            } catch (eG) {}
        }
        try { app.beginSuppressDialogs(); } catch (eSup) {}
        try {
            app.beginUndoGroup("ZwissKnife — Reduce Project");
            app.project.reduceProject(reduceList);
            app.endUndoGroup();
        } catch (eRed) {
            try { app.endUndoGroup(); } catch (eUg) {}
            try { app.endSuppressDialogs(false); } catch (eEnd1) {}
            return '{"ok":false,"error":' + _skEnc(String(eRed)) + '}';
        }
        try { app.endSuppressDialogs(false); } catch (eEnd2) {}

        var after = app.project.numItems;
        var removed = before - after;
        if (removed < 0) removed = 0;
        return '{"ok":true,"kept":' + comps.length + ',"removed":' + removed + '}';
    } catch (e) {
        try { app.endSuppressDialogs(false); } catch (eEnd3) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _defaultsFolder() {
    return new Folder(Folder.userData.fsName + "/ZwissKnife");
}

function swissSaveNameDefaults(raw) {
    try {
        var folder = _defaultsFolder();
        if (!folder.exists) folder.create();
        var f = new File(folder.fsName + "/name-defaults.json");
        f.encoding = "UTF-8";
        if (!f.open("w")) return '{"ok":false,"error":"Cannot write name defaults"}';
        f.write(String(raw));
        f.close();
        return '{"ok":true}';
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissLoadNameDefaults() {
    try {
        var f = new File(_defaultsFolder().fsName + "/name-defaults.json");
        if (!f.exists) return '{"ok":true,"parts":null}';
        f.encoding = "UTF-8";
        if (!f.open("r")) return '{"ok":true,"parts":null}';
        var s = f.read();
        f.close();
        var data;
        try { data = eval("(" + String(s) + ")"); } catch (eParse) { data = null; }
        if (!data || !data.parts || !data.parts.length) return '{"ok":true,"parts":null}';
        var n = data.parts.length;
        if (n > 24) n = 24;
        function list(arr) {
            var bits = [];
            var i;
            for (i = 0; i < n; i++) bits.push(_skEnc(String(arr && arr[i] != null ? arr[i] : "")));
            return "[" + bits.join(",") + "]";
        }
        var out = '{"ok":true,"parts":' + list(data.parts);
        if (data.labels) out += ',"labels":' + list(data.labels);
        if (data.roles) out += ',"roles":' + list(data.roles);
        return out + "}";
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _skCleanName(s) {
    return String(s || "Layer").replace(/[\r\n\t]/g, " ").replace(/^\s+|\s+$/g, "");
}

function _skLayerNamed(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try {
            if (comp.layer(i).name === name) return true;
        } catch (e) {}
    }
    return false;
}

function _skNullLabel(layer) {
    var current = 0;
    try { current = layer.label; } catch (e) {}
    return current === 13 ? 10 : 13;
}

function _skNullName(comp, base) {
    var clean = _skCleanName(base);
    var name = clean + " Null";
    var n = 2;
    while (_skLayerNamed(comp, name)) {
        name = clean + " Null " + n;
        n++;
    }
    return name;
}

function _skSetParentSpace(prop, anchor) {
    var cur;
    var next = [];
    var i;
    try { cur = prop.value; } catch (e) { return; }
    if (!cur || typeof cur.length !== "number") return;
    for (i = 0; i < cur.length; i++) next[i] = (anchor && anchor.length > i) ? anchor[i] : 0;
    prop.setValue(next);
}

function _skParentNull(layer) {
    var comp = layer.containingComp;
    var wasLocked = false;
    var nl = null;
    var xform = null;
    var anchor = [0, 0];
    var err = null;
    try { xform = layer.property("ADBE Transform Group"); } catch (eX) { xform = null; }
    if (!comp || !xform) return null;
    try {
        wasLocked = !!layer.locked;
        if (wasLocked) layer.locked = false;
    } catch (eLock) {}
    try {
        nl = comp.layers.addNull();
        nl.name = _skNullName(comp, layer.name);
        try { nl.label = _skNullLabel(layer); } catch (eLab) {}
        try { nl.threeDLayer = !!layer.threeDLayer; } catch (e3) {}
        try { nl.moveBefore(layer); } catch (eMove) {}
        try { anchor = xform.property("ADBE Anchor Point").value; } catch (eA) { anchor = [0, 0]; }
        nl.parent = layer;
        _skSetParentSpace(nl.property("ADBE Transform Group").property("ADBE Position"), anchor);
        nl.parent = null;
        layer.parent = nl;
        try { nl.comment = "zwissknife-null"; } catch (eNote) {}
        try {
            nl.inPoint = layer.inPoint;
            nl.outPoint = layer.outPoint;
        } catch (eTime) {}
    } catch (e) {
        err = e;
        if (nl) {
            try { nl.remove(); } catch (eRm) {}
            nl = null;
        }
    }
    if (wasLocked) {
        try { layer.locked = true; } catch (eBack) {}
    }
    if (err) throw err;
    return nl;
}

function _skAddEgProp(comp, prop, name) {
    var ok = false;
    if (!prop) return false;
    try {
        ok = prop.addToMotionGraphicsTemplateAs(comp, name) !== false;
    } catch (eAs) {
        try { ok = prop.addToMotionGraphicsTemplate(comp) !== false; } catch (eAdd) { ok = false; }
    }
    return ok;
}

function _skAddNullEG(comp, layer) {
    var xform = layer.property("ADBE Transform Group");
    var base = _skCleanName(layer.name);
    if (base.length > 48) base = base.substring(0, 48);
    var position = _skAddEgProp(comp, xform.property("ADBE Position"), base + " Position");
    var scale = _skAddEgProp(comp, xform.property("ADBE Scale"), base + " Scale");
    return position && scale;
}

function _skNullNameMatches(nullName, childName) {
    var prefix = childName + " Null";
    var rest;
    var n;
    if (nullName === prefix) return true;
    if (nullName.indexOf(prefix + " ") !== 0) return false;
    rest = nullName.substring(prefix.length + 1);
    n = parseInt(rest, 10);
    return rest === String(n) && n >= 2;
}

function _skChildrenOf(comp, nl) {
    var kids = [];
    var i;
    var other;
    for (i = 1; i <= comp.numLayers; i++) {
        other = comp.layer(i);
        try {
            if (other !== nl && other.parent === nl) kids.push(other);
        } catch (e) {}
    }
    return kids;
}

function _skIsWandNull(layer) {
    var comp;
    var kids;
    var i;
    var comment = "";
    if (!layer) return false;
    try { if (!layer.nullLayer) return false; } catch (e) { return false; }
    try { comment = layer.comment; } catch (eNote) { comment = ""; }
    if (comment === "zwissknife-null") return true;
    comp = layer.containingComp;
    if (!comp) return false;
    kids = _skChildrenOf(comp, layer);
    for (i = 0; i < kids.length; i++) {
        if (_skNullNameMatches(layer.name, _skCleanName(kids[i].name))) return true;
    }
    return false;
}

function _skWandParent(layer) {
    var parent = null;
    try { parent = layer.parent; } catch (e) { return null; }
    if (!parent) return null;
    try {
        if (parent.nullLayer && (parent.comment === "zwissknife-null")) return parent;
    } catch (eNote) {}
    try {
        if (parent.nullLayer && _skNullNameMatches(parent.name, _skCleanName(layer.name))) return parent;
    } catch (eName) {}
    return null;
}

function _skPushUnique(list, layer) {
    var i;
    if (!layer) return;
    for (i = 0; i < list.length; i++) {
        if (list[i] === layer) return;
    }
    list.push(layer);
}

function _skRemoveWandNull(nl) {
    var comp = nl.containingComp;
    var kids = _skChildrenOf(comp, nl);
    var i;
    var kid;
    var locked;
    for (i = 0; i < kids.length; i++) {
        kid = kids[i];
        locked = false;
        try {
            locked = !!kid.locked;
            if (locked) kid.locked = false;
        } catch (eLock) {}
        try { kid.parent = null; } catch (eParent) {}
        if (locked) {
            try { kid.locked = true; } catch (eBack) {}
        }
    }
    try { if (nl.locked) nl.locked = false; } catch (eNull) {}
    nl.remove();
    return kids;
}

function swissBindNulls() {
    try {
        var comp = _compFromActiveItem();
        var selected = [];
        var picked = [];
        var remove = [];
        var add = [];
        var nulls = [];
        var restored = [];
        var i;
        var egFailed = 0;
        var removed = 0;
        if (!comp) return '{"ok":false,"error":"Select layers in the timeline"}';
        try { selected = comp.selectedLayers; } catch (eSel) { selected = []; }
        if (!selected || !selected.length) return '{"ok":false,"error":"Select layers in the timeline"}';
        for (i = 0; i < selected.length; i++) picked.push(selected[i]);

        for (i = 0; i < picked.length; i++) {
            if (_skIsWandNull(picked[i])) _skPushUnique(remove, picked[i]);
            else {
                var parent = _skWandParent(picked[i]);
                if (parent) _skPushUnique(remove, parent);
                else add.push(picked[i]);
            }
        }

        if (remove.length) {
            app.beginUndoGroup("ZwissKnife — Remove Nulls");
            for (i = 0; i < remove.length; i++) {
                try {
                    var kids = _skRemoveWandNull(remove[i]);
                    var k;
                    removed++;
                    for (k = 0; k < kids.length; k++) _skPushUnique(restored, kids[k]);
                } catch (eOne) {}
            }
            for (i = 1; i <= comp.numLayers; i++) {
                try { comp.layer(i).selected = false; } catch (eOff) {}
            }
            for (i = 0; i < restored.length; i++) {
                try { restored[i].selected = true; } catch (eOn) {}
            }
            try { comp.openInEssentialGraphics(); } catch (eOpen) {}
            app.endUndoGroup();
            if (!removed) return '{"ok":false,"error":"Could not remove the nulls"}';
            return '{"ok":true,"removed":true,"count":' + removed + ',"comp":' + _skEnc(comp.name) + '}';
        }

        app.beginUndoGroup("ZwissKnife — Nulls");
        try { comp.openInEssentialGraphics(); } catch (eOpen) {}
        try {
            if (!comp.motionGraphicsTemplateName) comp.motionGraphicsTemplateName = comp.name;
        } catch (eName) {}

        for (i = 0; i < add.length; i++) {
            try {
                var nl = _skParentNull(add[i]);
                if (!nl) continue;
                nulls.push(nl);
                if (!_skAddNullEG(comp, nl)) egFailed++;
            } catch (eOne) {}
        }

        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < nulls.length; i++) {
            try { nulls[i].selected = true; } catch (eOn) {}
        }
        app.endUndoGroup();

        if (!nulls.length) return '{"ok":false,"error":"Could not parent the selected layers"}';
        return '{"ok":true,"count":' + nulls.length + ',"egFailed":' + egFailed + ',"comp":' + _skEnc(comp.name) + '}';
    } catch (e) {
        try { app.endUndoGroup(); } catch (e2) {}
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _skTrim(s) {
    return String(s || "").replace(/^\s+|\s+$/g, "");
}

function _skNum(v, fallback) {
    var n = Number(v);
    if (n !== n || n === Infinity || n === -Infinity) return fallback;
    return n;
}

function _skRound(n, d) {
    var p = Math.pow(10, d);
    return Math.round(n * p) / p;
}

function _skClampInf(v) {
    var n = _skNum(v, 33.333);
    if (n < 0.1) n = 0.1;
    if (n > 100) n = 100;
    return n;
}

function _skEaseList(count, speed, influence) {
    var out = [];
    var i;
    for (i = 0; i < count; i++) out.push(new KeyframeEase(speed, influence));
    return out;
}

function _skEaseDims(prop, keyIndex) {
    var sample = prop.keyInTemporalEase(keyIndex);
    if (sample && sample.length) return sample.length;
    return 1;
}

function _skApplyEaseToKey(prop, keyIndex, spec) {
    var inLinear = !!spec.inLinear;
    var outLinear = !!spec.outLinear;
    var inSpeed = inLinear ? 0 : _skNum(spec.inSpeed, 0);
    var outSpeed = outLinear ? 0 : _skNum(spec.outSpeed, 0);
    var inInf = inLinear ? 0.1 : _skClampInf(spec.inInfluence);
    var outInf = outLinear ? 0.1 : _skClampInf(spec.outInfluence);
    var bezier = KeyframeInterpolationType.BEZIER;
    var linear = KeyframeInterpolationType.LINEAR;

    if (inLinear && outLinear) {
        prop.setInterpolationTypeAtKey(keyIndex, linear, linear);
        return;
    }

    prop.setInterpolationTypeAtKey(keyIndex, bezier, bezier);
    try { prop.setTemporalAutoBezierAtKey(keyIndex, false); } catch (eAuto) {}
    var dims = _skEaseDims(prop, keyIndex);
    prop.setTemporalEaseAtKey(keyIndex, _skEaseList(dims, inSpeed, inInf), _skEaseList(dims, outSpeed, outInf));
    if (!inLinear && !outLinear && Math.abs(inSpeed - outSpeed) < 0.0001) {
        try { prop.setTemporalContinuousAtKey(keyIndex, true); } catch (eCont) {}
    }
    if (inLinear || outLinear) {
        prop.setInterpolationTypeAtKey(keyIndex, inLinear ? linear : bezier, outLinear ? linear : bezier);
    }
}

function _skActiveComp() {
    try {
        var item = app.project && app.project.activeItem;
        if (item && item instanceof CompItem) return item;
    } catch (e) {}
    return null;
}

function swissApplyEase(raw) {
    var spec;
    try { spec = eval("(" + String(raw) + ")"); }
    catch (eParse) { return '{"ok":false,"error":"Bad ease preset"}'; }
    if (!spec) return '{"ok":false,"error":"Bad ease preset"}';

    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';

    var props = [];
    try { props = comp.selectedProperties; } catch (eSel) { props = []; }

    var applied = 0;
    var skipped = 0;
    var started = false;
    try {
        var p, ki, prop, keys;
        for (p = 0; p < props.length; p++) {
            prop = props[p];
            try {
                if (prop.propertyType !== PropertyType.PROPERTY) continue;
                if (!prop.numKeys) continue;
                keys = prop.selectedKeys;
            } catch (eProp) { continue; }
            if (!keys || !keys.length) continue;
            for (ki = 0; ki < keys.length; ki++) {
                if (!started) {
                    app.beginUndoGroup("ZwissKnife — Ease");
                    started = true;
                }
                try {
                    _skApplyEaseToKey(prop, keys[ki], spec);
                    applied++;
                } catch (eKey) { skipped++; }
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }

    if (!applied && skipped) return '{"ok":false,"error":"Could not ease those keys"}';
    if (!applied) return '{"ok":false,"error":"Select keyframes"}';
    return '{"ok":true,"keys":' + applied + ',"skipped":' + skipped + '}';
}

function _skEaseClose(a, b) {
    return Math.abs(_skNum(a, 0) - _skNum(b, 0)) < 0.05;
}

function swissReadEase() {
    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';

    var props = [];
    try { props = comp.selectedProperties; } catch (eSel) { props = []; }

    var p, ki, prop, keys, keyIndex, inType, outType, inEase, outEase, inList, outList, mixed, i;
    for (p = 0; p < props.length; p++) {
        prop = props[p];
        try {
            if (prop.propertyType !== PropertyType.PROPERTY) continue;
            if (!prop.numKeys) continue;
            keys = prop.selectedKeys;
        } catch (eProp) { continue; }
        if (!keys || !keys.length) continue;
        keyIndex = keys[0];
        try {
            inType = prop.keyInInterpolationType(keyIndex);
            outType = prop.keyOutInterpolationType(keyIndex);
            if (inType === KeyframeInterpolationType.HOLD || outType === KeyframeInterpolationType.HOLD) {
                return '{"ok":false,"error":"Selected key is Hold"}';
            }
            inList = prop.keyInTemporalEase(keyIndex);
            outList = prop.keyOutTemporalEase(keyIndex);
            inEase = inList[0];
            outEase = outList[0];
            mixed = false;
            for (i = 1; i < inList.length; i++) {
                if (!_skEaseClose(inList[i].influence, inEase.influence) || !_skEaseClose(inList[i].speed, inEase.speed)) mixed = true;
            }
            for (i = 1; i < outList.length; i++) {
                if (!_skEaseClose(outList[i].influence, outEase.influence) || !_skEaseClose(outList[i].speed, outEase.speed)) mixed = true;
            }
            return '{"ok":true' +
                ',"property":' + _skEnc(prop.name) +
                ',"mixed":' + (mixed ? "true" : "false") +
                ',"inLinear":' + (inType === KeyframeInterpolationType.LINEAR ? "true" : "false") +
                ',"outLinear":' + (outType === KeyframeInterpolationType.LINEAR ? "true" : "false") +
                ',"inInfluence":' + _skRound(inEase.influence, 1) +
                ',"outInfluence":' + _skRound(outEase.influence, 1) +
                ',"inSpeed":' + _skRound(inEase.speed, 3) +
                ',"outSpeed":' + _skRound(outEase.speed, 3) + '}';
        } catch (eKey) {
            return '{"ok":false,"error":"Could not read that key"}';
        }
    }
    return '{"ok":false,"error":"Select keyframes"}';
}

function _skEaseSig(prop, keyIndex) {
    var inType, outType, inLinear, outLinear, inList, outList, inEase, outEase, i;
    try {
        inType = prop.keyInInterpolationType(keyIndex);
        outType = prop.keyOutInterpolationType(keyIndex);
    } catch (eType) { return null; }
    if (inType === KeyframeInterpolationType.HOLD || outType === KeyframeInterpolationType.HOLD) return null;
    inLinear = inType === KeyframeInterpolationType.LINEAR;
    outLinear = outType === KeyframeInterpolationType.LINEAR;
    try {
        inList = prop.keyInTemporalEase(keyIndex);
        outList = prop.keyOutTemporalEase(keyIndex);
    } catch (eEase) { return null; }
    if (!inList || !inList.length || !outList || !outList.length) return null;
    inEase = inList[0];
    outEase = outList[0];
    for (i = 1; i < inList.length; i++) {
        if (!_skEaseClose(inList[i].influence, inEase.influence) || !_skEaseClose(inList[i].speed, inEase.speed)) return null;
    }
    for (i = 1; i < outList.length; i++) {
        if (!_skEaseClose(outList[i].influence, outEase.influence) || !_skEaseClose(outList[i].speed, outEase.speed)) return null;
    }
    return {
        inLinear: inLinear,
        outLinear: outLinear,
        inInfluence: inLinear ? 0 : _skRound(inEase.influence, 1),
        outInfluence: outLinear ? 0 : _skRound(outEase.influence, 1),
        inSpeed: inLinear ? 0 : _skRound(inEase.speed, 3),
        outSpeed: outLinear ? 0 : _skRound(outEase.speed, 3)
    };
}

function _skEaseSigSame(a, b) {
    if (!a || !b) return false;
    if (!!a.inLinear !== !!b.inLinear || !!a.outLinear !== !!b.outLinear) return false;
    if (!a.inLinear && !_skEaseClose(a.inInfluence, b.inInfluence)) return false;
    if (!a.outLinear && !_skEaseClose(a.outInfluence, b.outInfluence)) return false;
    if (!a.inLinear && !_skEaseClose(a.inSpeed, b.inSpeed)) return false;
    if (!a.outLinear && !_skEaseClose(a.outSpeed, b.outSpeed)) return false;
    return true;
}

function _skMotionKind(comp, prop) {
    var name, layer;
    try {
        if (!prop.expression) return "";
        if (prop.expressionEnabled === false) return "";
    } catch (eExpr) { return ""; }
    name = _skExprCtrlName(prop.expression);
    if (!name) return "";
    layer = _skLayerByName(comp, name);
    if (!layer) return "";
    if (_skIsMotionCtrl(layer, "bounce")) return "bounce";
    if (_skIsMotionCtrl(layer, "elastic")) return "elastic";
    return "";
}

function _skEasePeekJson(sig, bounce, elastic) {
    var ease = "null";
    if (sig) {
        ease = '{"inLinear":' + (sig.inLinear ? "true" : "false") +
            ',"outLinear":' + (sig.outLinear ? "true" : "false") +
            ',"inInfluence":' + sig.inInfluence +
            ',"outInfluence":' + sig.outInfluence +
            ',"inSpeed":' + sig.inSpeed +
            ',"outSpeed":' + sig.outSpeed + '}';
    }
    return '{"ok":true,"bounce":' + (bounce ? "true" : "false") +
        ',"elastic":' + (elastic ? "true" : "false") +
        ',"ease":' + ease + '}';
}

function swissEasePeek() {
    var comp = _skActiveComp();
    var empty = '{"ok":true,"bounce":false,"elastic":false,"ease":null}';
    var props, p, prop, keys, ki, one, sig, easeOk, kind, motion, motionMixed, saw;
    if (!comp) return empty;
    try { props = comp.selectedProperties; } catch (eSel) { props = []; }
    if (!props || !props.length) return empty;
    sig = null;
    easeOk = true;
    motion = null;
    motionMixed = false;
    saw = false;
    for (p = 0; p < props.length; p++) {
        prop = props[p];
        try {
            if (prop.propertyType !== PropertyType.PROPERTY) continue;
            if (!prop.numKeys) continue;
            keys = prop.selectedKeys;
        } catch (eProp) { continue; }
        if (!keys || !keys.length) continue;
        saw = true;
        kind = _skMotionKind(comp, prop);
        if (motion == null) motion = kind;
        else if (motion !== kind) motionMixed = true;
        if (!easeOk) continue;
        for (ki = 0; ki < keys.length; ki++) {
            one = _skEaseSig(prop, keys[ki]);
            if (!one) {
                easeOk = false;
                break;
            }
            if (!sig) sig = one;
            else if (!_skEaseSigSame(sig, one)) {
                easeOk = false;
                break;
            }
        }
    }
    if (!saw) return empty;
    if (!easeOk) sig = null;
    return _skEasePeekJson(sig, !motionMixed && motion === "bounce", !motionMixed && motion === "elastic");
}

function _skSpatialDim(prop) {
    var t;
    try { t = prop.propertyValueType; } catch (e) { return 0; }
    if (t === PropertyValueType.TwoD_SPATIAL) return 2;
    if (t === PropertyValueType.ThreeD_SPATIAL) return 3;
    return 0;
}

function _skSpatialZero(dim) {
    var z = [];
    var i;
    for (i = 0; i < dim; i++) z.push(0);
    return z;
}

function _skSpatialFit(tan, dim) {
    var out = [];
    var i;
    var n;
    for (i = 0; i < dim; i++) {
        n = tan && tan.length > i ? Number(tan[i]) : 0;
        if (!isFinite(n)) n = 0;
        out.push(n);
    }
    return out;
}

function _skSpatialFlat(tan) {
    var i;
    if (!tan || !tan.length) return true;
    for (i = 0; i < tan.length; i++) {
        if (Math.abs(Number(tan[i]) || 0) > 0.0001) return false;
    }
    return true;
}

function _skSpatialThird(from, to, dim) {
    var out = [];
    var i;
    var a;
    var b;
    for (i = 0; i < dim; i++) {
        a = from && from.length > i ? Number(from[i]) : 0;
        b = to && to.length > i ? Number(to[i]) : 0;
        if (!isFinite(a)) a = 0;
        if (!isFinite(b)) b = 0;
        out.push((a - b) / 3);
    }
    return out;
}

function _skSpatialLinear(prop, keyIndex, dim) {
    try { prop.setRovingAtKey(keyIndex, false); } catch (eR) {}
    try { prop.setSpatialAutoBezierAtKey(keyIndex, false); } catch (eA) {}
    var z = _skSpatialZero(dim);
    prop.setSpatialTangentsAtKey(keyIndex, z, z);
    try { prop.setSpatialContinuousAtKey(keyIndex, false); } catch (eC) {}
}

/* A flat side gets one third of the segment to its neighbor. A handle that
   already has length stays. The first key has no incoming side, the last
   key has no outgoing side. */
function _skSpatialBezier(prop, keyIndex, dim) {
    var num = prop.numKeys;
    var curr = prop.keyValue(keyIndex);
    var inT = _skSpatialFit(_skCopyList(prop.keyInSpatialTangent(keyIndex)), dim);
    var outT = _skSpatialFit(_skCopyList(prop.keyOutSpatialTangent(keyIndex)), dim);
    if (keyIndex > 1 && _skSpatialFlat(inT)) inT = _skSpatialThird(prop.keyValue(keyIndex - 1), curr, dim);
    if (keyIndex < num && _skSpatialFlat(outT)) outT = _skSpatialThird(prop.keyValue(keyIndex + 1), curr, dim);
    try { prop.setRovingAtKey(keyIndex, false); } catch (eR) {}
    try { prop.setSpatialAutoBezierAtKey(keyIndex, false); } catch (eA) {}
    prop.setSpatialTangentsAtKey(keyIndex, inT, outT);
    try { prop.setSpatialContinuousAtKey(keyIndex, false); } catch (eC) {}
}

function swissApplySpatial(mode) {
    var want = String(mode);
    var bezier = want === "bezier";
    if (want !== "linear" && !bezier) return '{"ok":false,"error":"Bad spatial mode"}';

    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';

    var props = [];
    try { props = comp.selectedProperties; } catch (eSel) { props = []; }

    var applied = 0;
    var skipped = 0;
    var sawKeys = false;
    var sawSpatial = false;
    var started = false;
    var label = bezier ? "Spatial bezier" : "Spatial linear";
    try {
        var p, ki, prop, keys, dim;
        for (p = 0; p < props.length; p++) {
            prop = props[p];
            try {
                if (prop.propertyType !== PropertyType.PROPERTY) continue;
                if (!prop.numKeys) continue;
                keys = prop.selectedKeys;
            } catch (eProp) { continue; }
            if (!keys || !keys.length) continue;
            sawKeys = true;
            dim = _skSpatialDim(prop);
            for (ki = 0; ki < keys.length; ki++) {
                if (!dim) {
                    skipped++;
                    continue;
                }
                sawSpatial = true;
                if (!started) {
                    app.beginUndoGroup("ZwissKnife — " + label);
                    started = true;
                }
                try {
                    if (bezier) _skSpatialBezier(prop, keys[ki], dim);
                    else _skSpatialLinear(prop, keys[ki], dim);
                    applied++;
                } catch (eKey) { skipped++; }
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }

    if (!sawKeys) return '{"ok":false,"error":"Select keyframes"}';
    if (!applied && !sawSpatial) return '{"ok":false,"error":"Select a key on a path"}';
    if (!applied) return '{"ok":false,"error":"Could not set the path"}';
    return '{"ok":true,"keys":' + applied + ',"skipped":' + skipped + ',"message":' + _skEnc(_skKeyMsg(label, applied, skipped)) + '}';
}

function _skKeyMsg(name, keys, skipped) {
    var text = name + " on " + keys + (keys === 1 ? " key" : " keys");
    if (skipped) text += ", " + skipped + " skipped";
    return text;
}

function _skKeyList(keys) {
    var out = [];
    var i;
    if (!keys) return out;
    for (i = 0; i < keys.length; i++) out.push(keys[i]);
    return out;
}

function _skSelectedKeyProps(comp) {
    var props = [];
    try { props = comp.selectedProperties; } catch (eSel) { props = []; }
    var out = [];
    var i, prop, keys;
    for (i = 0; i < props.length; i++) {
        prop = props[i];
        try {
            if (!prop || prop.propertyType !== PropertyType.PROPERTY) continue;
            if (!prop.numKeys) continue;
            keys = _skKeyList(prop.selectedKeys);
        } catch (eProp) { continue; }
        if (!keys.length) continue;
        out.push({ prop: prop, keys: keys });
    }
    return out;
}

function _skIsMarker(prop) {
    try { return prop.matchName === "ADBE Marker"; } catch (e) { return false; }
}

function _skVecClose(a, b) {
    var i;
    if (!a || !b || a.length !== b.length) return false;
    for (i = 0; i < a.length; i++) {
        if (Math.abs((Number(a[i]) || 0) - (Number(b[i]) || 0)) > 0.001) return false;
    }
    return true;
}

function _skFrameStep(comp) {
    var d = 0;
    try { d = Number(comp.frameDuration); } catch (e) {}
    if (d > 0) return d;
    return _skFrameDur(comp);
}

function _skEaseAt(prop, keyIndex, side) {
    var list = side === "in" ? prop.keyInTemporalEase(keyIndex) : prop.keyOutTemporalEase(keyIndex);
    var out = [];
    var i;
    for (i = 0; i < list.length; i++) out.push(list[i]);
    return out;
}

function _skTemporalTool(comp, mode) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var applied = 0;
    var skipped = 0;
    var started = false;
    var label = mode === "hold" ? "Hold" : (mode === "ease" ? "Ease" : (mode === "continuous" ? "Continuous" : "Linear"));
    var bezier = KeyframeInterpolationType.BEZIER;
    var linear = KeyframeInterpolationType.LINEAR;
    var hold = KeyframeInterpolationType.HOLD;
    var easeSpec = { inLinear: false, outLinear: false, inInfluence: 33.333, outInfluence: 33.333, inSpeed: 0, outSpeed: 0 };
    try {
        var p, k, prop, key, inType, outType;
        for (p = 0; p < items.length; p++) {
            prop = items[p].prop;
            if (_skIsMarker(prop)) {
                skipped += items[p].keys.length;
                continue;
            }
            for (k = 0; k < items[p].keys.length; k++) {
                key = items[p].keys[k];
                if (!started) {
                    app.beginUndoGroup("ZwissKnife — " + label);
                    started = true;
                }
                try {
                    if (mode === "linear") prop.setInterpolationTypeAtKey(key, linear, linear);
                    else if (mode === "hold") prop.setInterpolationTypeAtKey(key, hold, hold);
                    else if (mode === "ease") _skApplyEaseToKey(prop, key, easeSpec);
                    else {
                        inType = prop.keyInInterpolationType(key);
                        outType = prop.keyOutInterpolationType(key);
                        if (inType === hold || outType === hold) throw new Error("hold");
                        if (inType !== bezier || outType !== bezier) prop.setInterpolationTypeAtKey(key, bezier, bezier);
                        prop.setTemporalContinuousAtKey(key, true);
                        prop.setTemporalAutoBezierAtKey(key, true);
                    }
                    applied++;
                } catch (eKey) { skipped++; }
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: String(e) };
    }
    if (!applied) return { error: "Could not set those keys" };
    return { message: _skKeyMsg(label, applied, skipped) };
}

function _skRovingTool(comp) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var applied = 0;
    var skipped = 0;
    var sawSpatial = false;
    var sawEnd = false;
    var started = false;
    try {
        var p, k, prop, key;
        for (p = 0; p < items.length; p++) {
            prop = items[p].prop;
            if (!_skSpatialDim(prop)) {
                skipped += items[p].keys.length;
                continue;
            }
            sawSpatial = true;
            for (k = 0; k < items[p].keys.length; k++) {
                key = items[p].keys[k];
                if (key <= 1 || key >= prop.numKeys) {
                    sawEnd = true;
                    skipped++;
                    continue;
                }
                if (!started) {
                    app.beginUndoGroup("ZwissKnife — Roving");
                    started = true;
                }
                try {
                    prop.setRovingAtKey(key, true);
                    applied++;
                } catch (eKey) { skipped++; }
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: String(e) };
    }
    if (!applied && !sawSpatial) return { error: "Select a key on a path" };
    if (!applied && sawEnd) return { error: "Roving needs a key between two others" };
    if (!applied) return { error: "Could not set roving" };
    return { message: _skKeyMsg("Roving", applied, skipped) };
}

function _skFixSpatialTool(comp) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var applied = 0;
    var sawSpatial = false;
    var started = false;
    try {
        var p, i, prop, sel, a, b, z, inA, outB;
        for (p = 0; p < items.length; p++) {
            prop = items[p].prop;
            var dim = _skSpatialDim(prop);
            if (!dim) continue;
            sawSpatial = true;
            sel = items[p].keys.slice(0);
            sel.sort(function (x, y) { return x - y; });
            for (i = 0; i < sel.length - 1; i++) {
                a = sel[i];
                b = sel[i + 1];
                if (b !== a + 1) continue;
                if (!_skVecClose(prop.keyValue(a), prop.keyValue(b))) continue;
                if (!started) {
                    app.beginUndoGroup("ZwissKnife — Fix spatial");
                    started = true;
                }
                z = _skSpatialZero(dim);
                inA = _skSpatialFit(_skCopyList(prop.keyInSpatialTangent(a)), dim);
                outB = _skSpatialFit(_skCopyList(prop.keyOutSpatialTangent(b)), dim);
                try { prop.setSpatialAutoBezierAtKey(a, false); } catch (eA) {}
                try { prop.setSpatialAutoBezierAtKey(b, false); } catch (eB) {}
                prop.setSpatialTangentsAtKey(a, inA, z);
                prop.setSpatialTangentsAtKey(b, z, outB);
                applied += 2;
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: String(e) };
    }
    if (!sawSpatial) return { error: "Select a key on a path" };
    if (!applied) return { error: "No neighbouring keys on the same spot" };
    return { message: _skKeyMsg("Spatial fix", applied, 0) };
}

function _skNearestTool(comp) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var step = _skFrameStep(comp);
    var moved = 0;
    var started = false;
    try {
        var p, i, prop, sel, items2, pack, t, order, written, changed;
        for (p = 0; p < items.length; p++) {
            prop = items[p].prop;
            sel = items[p].keys.slice(0);
            sel.sort(function (a, b) { return a - b; });
            items2 = [];
            changed = false;
            for (i = 0; i < sel.length; i++) {
                pack = _skReadKey(prop, sel[i]);
                t = Math.round(pack.time / step) * step;
                if (t < 0) t = 0;
                if (Math.abs(t - pack.time) > 0.0000005) changed = true;
                items2.push({ index: sel[i], pack: pack, time: t, shift: Math.abs(t - pack.time) > 0.0000005 });
            }
            if (!changed) continue;
            if (!started) {
                app.beginUndoGroup("ZwissKnife — Nearest frame");
                started = true;
            }
            order = [];
            for (i = 0; i < items2.length; i++) order.push(items2[i].index);
            order.sort(function (a, b) { return b - a; });
            for (i = 0; i < order.length; i++) {
                try { prop.removeKey(order[i]); } catch (eRm) {}
            }
            written = [];
            for (i = 0; i < items2.length; i++) {
                written.push(_skWriteKey(prop, items2[i].time, items2[i].pack));
                if (items2[i].shift) moved++;
            }
            _skReselectKeys(prop, written);
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: String(e) };
    }
    if (!moved) return { message: "Already on frames" };
    return { message: _skKeyMsg("Nearest frame", moved, 0) };
}

function _skSpeedSide(prop, keyIndex, side, dims, bezier) {
    var type = side === "in" ? prop.keyInInterpolationType(keyIndex) : prop.keyOutInterpolationType(keyIndex);
    var ease = _skEaseAt(prop, keyIndex, side);
    var inf = [];
    var d, n;
    for (d = 0; d < dims; d++) {
        n = ease[d] ? _skClampInf(ease[d].influence) : 33.333;
        if (type === bezier) n = 33.333;
        inf.push(n);
    }
    return inf;
}

function _skConstantSpeedTool(comp) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var p;
    for (p = 0; p < items.length; p++) {
        if (_skIsMarker(items[p].prop)) return { error: "Select two keys" };
        if (items[p].keys.length !== 2) return { error: "Select two keys" };
    }
    var applied = 0;
    var started = false;
    var bezier = KeyframeInterpolationType.BEZIER;
    try {
        var prop, keys, i1, i2, dims, inInf, outInf, speeds, d, outEase, mid, inList, outList, inList2, outList2;
        for (p = 0; p < items.length; p++) {
            prop = items[p].prop;
            keys = items[p].keys.slice(0);
            keys.sort(function (a, b) { return a - b; });
            i1 = keys[0];
            i2 = keys[1];
            if (!started) {
                app.beginUndoGroup("ZwissKnife — Constant speed");
                started = true;
            }
            dims = _skEaseDims(prop, i1);
            inInf = _skSpeedSide(prop, i1, "in", dims, bezier);
            outInf = _skSpeedSide(prop, i2, "out", dims, bezier);
            prop.setInterpolationTypeAtKey(i1, bezier, bezier);
            prop.setInterpolationTypeAtKey(i2, bezier, bezier);
            outEase = prop.keyOutTemporalEase(i1);
            speeds = [];
            mid = [];
            for (d = 0; d < dims; d++) {
                speeds.push(outEase[d].speed);
                mid.push(33.333);
            }
            inList = _skEaseList(dims, 0, 33.333);
            outList = _skEaseList(dims, 0, 33.333);
            inList2 = _skEaseList(dims, 0, 33.333);
            outList2 = _skEaseList(dims, 0, 33.333);
            for (d = 0; d < dims; d++) {
                inList[d] = new KeyframeEase(speeds[d], inInf[d]);
                outList[d] = new KeyframeEase(speeds[d], mid[d]);
                inList2[d] = new KeyframeEase(speeds[d], mid[d]);
                outList2[d] = new KeyframeEase(speeds[d], outInf[d]);
            }
            prop.setTemporalEaseAtKey(i1, inList, outList);
            prop.setTemporalEaseAtKey(i2, inList2, outList2);
            try { prop.setTemporalContinuousAtKey(i1, true); } catch (eC1) {}
            try { prop.setTemporalContinuousAtKey(i2, true); } catch (eC2) {}
            applied += 2;
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: "Could not set a constant speed" };
    }
    return { message: _skKeyMsg("Constant speed", applied, 0) };
}

function _skOverlapTool(comp) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var ready = false;
    var p, sel;
    for (p = 0; p < items.length; p++) {
        sel = items[p].keys.slice(0);
        sel.sort(function (a, b) { return a - b; });
        items[p].keys = sel;
        if (sel.length >= 2) ready = true;
    }
    if (!ready) return { error: "Select at least two keys" };
    var removed = 0;
    var started = false;
    try {
        var i, prop, chosen, times, j, idx;
        for (p = 0; p < items.length; p++) {
            sel = items[p].keys;
            if (sel.length < 2) continue;
            prop = items[p].prop;
            chosen = {};
            times = [];
            for (i = 0; i < sel.length; i++) {
                chosen[sel[i]] = true;
                times.push(prop.keyTime(sel[i]));
            }
            if (!started) {
                app.beginUndoGroup("ZwissKnife — Overlap");
                started = true;
            }
            for (j = sel[sel.length - 1] - 1; j > sel[0]; j--) {
                if (chosen[j]) continue;
                try {
                    prop.removeKey(j);
                    removed++;
                } catch (eRm) {}
            }
            for (i = 0; i < times.length; i++) {
                idx = 0;
                try { idx = prop.nearestKeyIndex(times[i]); } catch (eN) { idx = 0; }
                if (idx) {
                    try { prop.setSelectedAtKey(idx, true); } catch (eS) {}
                }
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: String(e) };
    }
    if (!removed) return { message: "Nothing between the selected keys" };
    return { message: "Removed " + removed + (removed === 1 ? " key" : " keys") };
}

function _skToolJson(result) {
    if (!result) return '{"ok":false,"error":"Could not set those keys"}';
    if (result.error) return '{"ok":false,"error":' + _skEnc(result.error) + '}';
    return '{"ok":true,"message":' + _skEnc(result.message || "Done") + '}';
}

function _skExprQuote(name) {
    return String(name).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function _skFindTaggedLayer(comp, tag) {
    var i, layer, note;
    for (i = 1; i <= comp.numLayers; i++) {
        try { layer = comp.layer(i); } catch (eL) { continue; }
        try { note = String(layer.comment || ""); } catch (eC) { note = ""; }
        if (note.indexOf(tag) !== -1) return layer;
    }
    return null;
}

function _skEffectByName(layer, name) {
    var fx = null;
    var i, eff;
    try { fx = layer.property("ADBE Effect Parade"); } catch (eFx) { fx = null; }
    if (!fx) return null;
    for (i = 1; i <= fx.numProperties; i++) {
        try { eff = fx.property(i); } catch (eP) { eff = null; }
        if (eff && eff.name === name) return eff;
    }
    return null;
}

function _skAddSlider(layer, name, value) {
    var found = _skEffectByName(layer, name);
    var fx = null;
    var eff = null;
    if (found) return found;
    try { fx = layer.property("ADBE Effect Parade"); } catch (eFx) { fx = null; }
    if (!fx) return null;
    try { eff = fx.addProperty("ADBE Slider Control"); } catch (eAdd) { return null; }
    if (!eff) return null;
    try { eff.name = name; } catch (eName) {}
    try { eff.property("ADBE Slider Control-0001").setValue(value); } catch (eV) {
        try { eff.property(1).setValue(value); } catch (e2) {}
    }
    return eff;
}

function _skAddCheck(layer, name, value) {
    var found = _skEffectByName(layer, name);
    var fx = null;
    var eff = null;
    if (found) return found;
    try { fx = layer.property("ADBE Effect Parade"); } catch (eFx) { fx = null; }
    if (!fx) return null;
    eff = fx.addProperty("ADBE Checkbox Control");
    eff.name = name;
    try { eff.property("ADBE Checkbox Control-0001").setValue(value ? 1 : 0); } catch (eV) {}
    return eff;
}

function _skCtrlRef(layerName) {
    return 'thisComp.layer("' + _skExprQuote(layerName) + '")';
}

// Slider scales for this panel: Amplitude 50 reads as /200,
// Gravity 15 as *150, elastic Amplitude as /1000, Frequency and Decay as /100.
// Elastic defaults: Amplitude 50, Frequency 200, Decay 100.
function _skMotionExpr(kind, layerName) {
    var ref = _skCtrlRef(layerName);
    if (kind === "elastic") {
        return [
            "try {",
            "  var ctrl = " + ref + ";",
            "  var amp = " + _skFxOrExpr("ctrl", "Elastic", "Amplitude") + " / 10 / 100;",
            "  var freq = " + _skFxOrExpr("ctrl", "Elastic", "Frequency") + " / 100;",
            "  var decay = " + _skFxOrExpr("ctrl", "Elastic", "Decay") + " / 100;",
            "  var n = 0;",
            "  if (numKeys > 0 && freq != 0) {",
            "    n = nearestKey(time).index;",
            "    if (key(n).time > time) n--;",
            "  }",
            "  if (n > 0 && (decay == 0 || time <= key(n).time + (1 / decay))) {",
            "    var t = time - key(n).time;",
            "    var v = velocityAtTime(key(n).time - 0.001);",
            "    var wave = (amp / freq) * Math.sin(freq * t * 2 * Math.PI) / Math.exp(t * decay * 2 * Math.E);",
            "    if (n > 1) {",
            "      var t2 = time - key(n - 1).time;",
            "      var v2 = velocityAtTime(key(n - 1).time - 0.001);",
            "      var wave2 = (amp / freq) * Math.sin(freq * t2 * 2 * Math.PI) / Math.exp(t2 * decay * 2 * Math.E);",
            "      value + v * wave + v2 * wave2;",
            "    } else value + v * wave;",
            "  } else value;",
            "} catch (err) {",
            "  value;",
            "}"
        ].join("\n");
    }
    return [
        "try {",
        "  var ctrl = " + ref + ";",
        "  var elastic = " + _skFxOrExpr("ctrl", "Bounce", "Amplitude") + " / 200;",
        "  var gravity = " + _skFxOrExpr("ctrl", "Bounce", "Gravity") + " * 150;",
        "  var bounceMax = " + _skFxOrExpr("ctrl", "Bounce", "Max Jumps") + ";",
        "  var onOff = " + _skFxOrExpr("ctrl", "Bounce", "Jump In", "Jump In", "Checkbox") + ";",
        "  var n = 0;",
        "  if (numKeys > 0) {",
        "    n = nearestKey(time).index;",
        "    if (key(n).time > time) n--;",
        "  }",
        "  if (n > 0 && gravity != 0) {",
        "    var t = time - key(n).time;",
        "    var v = -velocityAtTime(key(n).time - 0.001) * elastic;",
        "    var vl = (v instanceof Array) ? length(v) : Math.abs(v);",
        "    if (vl <= 0) value;",
        "    else {",
        "      var vu = (value instanceof Array) ? normalize(v) : ((v < 0) ? -1 : 1);",
        "      var tCur = 0;",
        "      var segDur = 2 * vl / gravity;",
        "      var tNext = segDur;",
        "      var jumps = 1;",
        "      while (tNext < t && jumps <= bounceMax) {",
        "        vl *= elastic;",
        "        segDur *= elastic;",
        "        if (segDur <= 0) break;",
        "        tCur = tNext;",
        "        tNext += segDur;",
        "        jumps++;",
        "      }",
        "      if (jumps <= bounceMax) {",
        "        var delta = t - tCur;",
        "        var shift = vu * delta * (vl - gravity * delta / 2);",
        "        if (onOff == 1) value - shift;",
        "        else value + shift;",
        "      } else value;",
        "    }",
        "  } else value;",
        "} catch (err) {",
        "  value;",
        "}"
    ].join("\n");
}

function _skOwnerLayer(prop) {
    try {
        if (prop.propertyDepth > 0) return prop.propertyGroup(prop.propertyDepth);
    } catch (e) {}
    return null;
}

function _skTopSelectedLayer(items) {
    var top = null;
    var topIndex = 0;
    var i, owner, idx;
    for (i = 0; i < items.length; i++) {
        try { owner = _skOwnerLayer(items[i].prop); } catch (eOwn) { owner = null; }
        if (!owner) continue;
        try { idx = owner.index; } catch (eIdx) { continue; }
        if (!(idx > 0)) continue;
        if (!top || idx < topIndex) {
            top = owner;
            topIndex = idx;
        }
    }
    return top;
}

function _skMotionPrefix(kind) {
    return String(kind) === "elastic" ? "zwissknife-elastic" : "zwissknife-bounce";
}

function _skFindExactComment(comp, tag) {
    var i, layer, note;
    var want = String(tag);
    for (i = 1; i <= comp.numLayers; i++) {
        try { layer = comp.layer(i); } catch (eL) { continue; }
        if (!layer) continue;
        try { note = String(layer.comment || ""); } catch (eC) { note = ""; }
        if (note === want) return layer;
        
    }
    return null;
}

function _skMotionNewTag(comp, kind) {
    var base = _skMotionPrefix(kind);
    var n = 2;
    if (!_skFindExactComment(comp, base)) return base;
    while (_skFindExactComment(comp, base + ":" + n)) n++;
    return base + ":" + n;
}

function _skLayerByName(comp, name) {
    var i, layer;
    var want = String(name);
    for (i = 1; i <= comp.numLayers; i++) {
        try { layer = comp.layer(i); } catch (eL) { continue; }
        if (layer && layer.name === want) return layer;
    }
    return null;
}

function _skExprCtrlName(expr) {
    var s = String(expr || "");
    var key = 'thisComp.layer("';
    var at = s.indexOf(key);
    var start, end, ch;
    if (at < 0) return "";
    start = at + key.length;
    end = start;
    while (end < s.length) {
        ch = s.charAt(end);
        if (ch === "\\") {
            end += 2;
            continue;
        }
        if (ch === '"') break;
        end++;
    }
    if (end >= s.length || s.charAt(end) !== '"') return "";
    return s.substring(start, end).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}

function _skIsMotionCtrl(layer, kind) {
    var note = "";
    var prefix = _skMotionPrefix(kind);
    if (!layer) return false;
    try { note = String(layer.comment || ""); } catch (e) { return false; }
    if (note === prefix || note.indexOf(prefix + ":") === 0) return true;
    if (prefix.indexOf("zwissknife-") === 0) {
        var oldPrefix = "zk-" + prefix.substring(11);
        if (note === oldPrefix || note.indexOf(oldPrefix + ":") === 0) return true;
    }
    return false;
}

function _skSameLayer(a, b) {
    var ida = 0;
    var idb = 0;
    if (!a || !b) return false;
    if (a === b) return true;
    try { ida = Number(a.id); } catch (eA) { ida = 0; }
    try { idb = Number(b.id); } catch (eB) { idb = 0; }
    if (ida > 0 && idb > 0) return ida === idb;
    try { return a.index === b.index && a.name === b.name; } catch (eIx) { return false; }
}

function _skSharedMotionCtrl(comp, kind, items) {
    var found = null;
    var saw = false;
    var i, prop, name, layer;
    for (i = 0; i < items.length; i++) {
        prop = items[i].prop;
        if (_skIsMarker(prop)) continue;
        try {
            if (prop.canSetExpression === false) continue;
        } catch (eCan) { continue; }
        saw = true;
        name = "";
        try { name = _skExprCtrlName(prop.expression); } catch (eEx) { name = ""; }
        if (!name) return null;
        layer = _skLayerByName(comp, name);
        if (!layer || !_skIsMotionCtrl(layer, kind)) return null;
        if (!found) found = layer;
        else if (!_skSameLayer(found, layer)) return null;
    }
    if (!saw) return null;
    return found;
}

function _skFreshName(comp, base) {
    var name = base;
    var n = 2;
    while (_skLayerNamed(comp, name)) {
        name = base + " " + n;
        n++;
    }
    return name;
}

function _skMotionCtrl(comp, kind, above, existing) {
    var elastic = String(kind) === "elastic";
    var base = elastic ? "ELASTIC CTRL" : "BOUNCE CTRL";
    var ctrl = existing || null;
    var created = false;
    var locked = false;
    var tag = "";
    if (!ctrl) {
        tag = _skMotionNewTag(comp, kind);
        try { ctrl = comp.layers.addNull(); } catch (eAdd) { return null; }
        created = true;
        try { ctrl.name = "sk tmp"; } catch (eTmp) {}
        try { ctrl.name = _skFreshName(comp, base); } catch (eName) {}
        try { ctrl.comment = tag; } catch (eNote) {}
        try { ctrl.label = elastic ? 1 : 11; } catch (eLab) {}
        try { ctrl.shy = false; } catch (eShy) {}
        try { ctrl.guideLayer = false; } catch (eG) {}
        try {
            if (above && above !== ctrl) ctrl.moveBefore(above);
            else ctrl.moveToBeginning();
        } catch (eMove) {}
    }
    try {
        locked = !!ctrl.locked;
        if (locked) ctrl.locked = false;
    } catch (eLock) {}
    if (elastic) {
        _skApplyCompact(ctrl, "elastic.ffx", "Pseudo/ZKElastic", "Elastic");
    } else {
        _skApplyCompact(ctrl, "bounce.ffx", "Pseudo/ZKBounce", "Bounce");
    }
    if (locked) {
        try { ctrl.locked = true; } catch (eBack) {}
    }
    try { ctrl.selected = true; } catch (eSel) {}
    return { layer: ctrl, created: created };
}

function _skMotionTool(comp, kind) {
    var items = _skSelectedKeyProps(comp);
    if (!items.length) return { error: "Select keyframes" };
    var elastic = kind === "elastic";
    var label = elastic ? "Elastic" : "Bounce";
    var applied = 0;
    var skipped = 0;
    var fail = "";
    var started = false;
    var pack = null;
    var ctrl = null;
    var expr = "";
    var above = null;
    var p, prop, owner;
    try { ctrl = _skSharedMotionCtrl(comp, kind, items); } catch (eShare) { ctrl = null; }
    try { above = _skTopSelectedLayer(items); } catch (eAbove) { above = null; }
    try {
        app.beginUndoGroup("ZwissKnife — " + label + " ctrl");
        started = true;
        pack = _skMotionCtrl(comp, kind, above, ctrl);
        app.endUndoGroup();
        started = false;
        if (!pack || !pack.layer) return { error: "Could not make the controller" };
        ctrl = pack.layer;
        expr = _skMotionExpr(kind, ctrl.name);
        app.beginUndoGroup("ZwissKnife — " + label);
        started = true;
        for (p = 0; p < items.length; p++) {
            prop = items[p].prop;
            if (_skIsMarker(prop)) {
                skipped++;
                continue;
            }
            try {
                if (prop.canSetExpression === false) {
                    skipped++;
                    continue;
                }
            } catch (eCan) {
                skipped++;
                continue;
            }
            owner = null;
            try { owner = _skOwnerLayer(prop); } catch (eOwn) { owner = null; }
            if (owner && owner.index === ctrl.index) {
                skipped++;
                continue;
            }
            try {
                prop.expression = expr;
                try { prop.expressionEnabled = true; } catch (eOn) {}
                applied++;
            } catch (eSet) {
                skipped++;
                if (!fail) fail = String(eSet);
            }
        }
        if (started) app.endUndoGroup();
    } catch (e) {
        if (started) { try { app.endUndoGroup(); } catch (eEnd) {} }
        return { error: String(e) };
    }
    if (!applied) return { error: fail || "Could not set those keys" };
    var msg = label + " on " + applied + (applied === 1 ? " property" : " properties") + " · " + ctrl.name;
    if (skipped) msg += ", " + skipped + " skipped";
    return { message: msg };
}

function _skFreezeTool(comp) {
    var layers = [];
    var i, layer, remap, t, val, k, idx, applied, skipped, msg, kt;
    try { layers = comp.selectedLayers; } catch (eSel) { layers = []; }
    if (!layers || !layers.length) return { error: "Select a layer" };
    t = comp.time;
    applied = 0;
    skipped = 0;
    app.beginUndoGroup("Freeze Frame");
    try {
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            try {
                if (!layer.canSetTimeRemapEnabled) { skipped++; continue; }
                if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true;
                remap = layer.property("ADBE Time Remapping");
            } catch (eLayer) { skipped++; continue; }
            if (!remap) { skipped++; continue; }
            try { val = remap.valueAtTime(t, false); } catch (eVal) { skipped++; continue; }
            try {
                try { if (remap.expression) remap.expression = ""; } catch (eExpr) {}
                remap.setValueAtTime(t, val);
                idx = remap.nearestKeyIndex(t);
                remap.setInterpolationTypeAtKey(idx, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
                for (k = remap.numKeys; k >= 1; k--) {
                    kt = remap.keyTime(k);
                    if (Math.abs(kt - t) > comp.frameDuration * 0.5) remap.removeKey(k);
                }
                applied++;
            } catch (eSet) { skipped++; }
        }
    } catch (e) {
        try { app.endUndoGroup(); } catch (eEnd) {}
        return { error: String(e) };
    }
    app.endUndoGroup();
    if (!applied) return { error: "Could not freeze the layer" };
    msg = "Freeze frame on " + applied + (applied === 1 ? " layer" : " layers");
    if (skipped) msg += ", " + skipped + " skipped";
    return { message: msg };
}

function swissApplyKeyTool(mode) {
    var want = String(mode);
    if (want === "spatialLinear" || want === "spatialBezier") {
        return swissApplySpatial(want === "spatialBezier" ? "bezier" : "linear");
    }
    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';
    if (want === "bounce" || want === "elastic") return _skToolJson(_skMotionTool(comp, want));
    if (want === "linear" || want === "ease" || want === "hold" || want === "continuous") return _skToolJson(_skTemporalTool(comp, want));
    if (want === "roving") return _skToolJson(_skRovingTool(comp));
    if (want === "freeze") return _skToolJson(_skFreezeTool(comp));
    if (want === "fixSpatial") return _skToolJson(_skFixSpatialTool(comp));
    if (want === "nearest") return _skToolJson(_skNearestTool(comp));
    if (want === "speed") return _skToolJson(_skConstantSpeedTool(comp));
    if (want === "overlap") return _skToolJson(_skOverlapTool(comp));
    return '{"ok":false,"error":"Bad key tool"}';
}

function swissSaveEasePresets(raw) {
    try {
        var folder = _defaultsFolder();
        if (!folder.exists) folder.create();
        var f = new File(folder.fsName + "/ease-presets.json");
        f.encoding = "UTF-8";
        if (!f.open("w")) return '{"ok":false,"error":"Cannot write ease presets"}';
        f.write(String(raw));
        f.close();
        return '{"ok":true}';
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _skEasePresetJson(p) {
    var name = _skTrim(p.name);
    if (name.length > 18) name = name.substring(0, 18);
    if (!name) return "";
    var inLin = !!p.inLinear;
    var outLin = !!p.outLinear;
    var inInf = inLin ? 0 : _skClampInf(p.inInfluence);
    var outInf = outLin ? 0 : _skClampInf(p.outInfluence);
    var inSp = inLin ? 0 : _skRound(_skNum(p.inSpeed, 0), 3);
    var outSp = outLin ? 0 : _skRound(_skNum(p.outSpeed, 0), 3);
    var id = _skTrim(p.id);
    if (id.length > 24) id = id.substring(0, 24);
    return '{"id":' + _skEnc(id) +
        ',"name":' + _skEnc(name) +
        ',"inLinear":' + (inLin ? "true" : "false") +
        ',"outLinear":' + (outLin ? "true" : "false") +
        ',"inInfluence":' + inInf +
        ',"outInfluence":' + outInf +
        ',"inSpeed":' + inSp +
        ',"outSpeed":' + outSp + '}';
}

function swissLoadEasePresets() {
    try {
        var f = new File(_defaultsFolder().fsName + "/ease-presets.json");
        if (!f.exists) return '{"ok":true,"presets":[]}';
        f.encoding = "UTF-8";
        if (!f.open("r")) return '{"ok":true,"presets":[]}';
        var s = f.read();
        f.close();
        var data;
        try { data = eval("(" + String(s) + ")"); } catch (eParse) { data = null; }
        if (!data || !data.presets || !data.presets.length) return '{"ok":true,"presets":[]}';
        var bits = [];
        var i, one;
        for (i = 0; i < data.presets.length && bits.length < 24; i++) {
            if (!data.presets[i]) continue;
            one = _skEasePresetJson(data.presets[i]);
            if (one) bits.push(one);
        }
        return '{"ok":true,"presets":[' + bits.join(",") + ']}';
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _skFrameDur(comp) {
    var fps = 0;
    try { fps = Number(comp.frameRate); } catch (e) {}
    if (!(fps > 0)) fps = 1;
    return 1 / fps;
}

function _skSortLayers(layers) {
    var arr = [];
    var i;
    for (i = 0; i < layers.length; i++) {
        if (layers[i]) arr.push(layers[i]);
    }
    arr.sort(function (a, b) { return a.index - b.index; });
    return arr;
}

function _skShiftLayerToIn(layer, t) {
    try { if (layer.locked) return false; } catch (eLock) {}
    var delta = t - layer.inPoint;
    if (delta > -0.0000001 && delta < 0.0000001) return true;
    layer.startTime = layer.startTime + delta;
    return true;
}

function _skCopyList(list) {
    var out = [];
    var i;
    if (!list) return out;
    for (i = 0; i < list.length; i++) out.push(list[i]);
    return out;
}

function _skCopyMarker(value) {
    if (typeof MarkerValue !== "function" || !value) return value;
    try { if (!(value instanceof MarkerValue)) return value; } catch (eInst) { return value; }
    var copy = new MarkerValue(value.comment || "");
    try { copy.duration = value.duration; } catch (e1) {}
    try { copy.chapter = value.chapter; } catch (e2) {}
    try { copy.url = value.url; } catch (e3) {}
    try { copy.frameTarget = value.frameTarget; } catch (e4) {}
    try { copy.cuePointName = value.cuePointName; } catch (e5) {}
    try { copy.eventCuePoint = value.eventCuePoint; } catch (e6) {}
    try { copy.label = value.label; } catch (e7) {}
    try { copy.protectedRegion = value.protectedRegion; } catch (e8) {}
    return copy;
}

function _skReadKey(prop, index) {
    var pack = {};
    pack.time = prop.keyTime(index);
    pack.value = prop.keyValue(index);
    try { if (prop.matchName === "ADBE Marker") pack.value = _skCopyMarker(pack.value); } catch (eMark) {}
    pack.inType = null;
    pack.outType = null;
    pack.inEase = [];
    pack.outEase = [];
    try {
        pack.inType = prop.keyInInterpolationType(index);
        pack.outType = prop.keyOutInterpolationType(index);
    } catch (eType) {}
    try {
        var inEase = prop.keyInTemporalEase(index);
        var outEase = prop.keyOutTemporalEase(index);
        var inn = [];
        var out = [];
        var i;
        for (i = 0; i < inEase.length; i++) inn.push(new KeyframeEase(inEase[i].speed, inEase[i].influence));
        for (i = 0; i < outEase.length; i++) out.push(new KeyframeEase(outEase[i].speed, outEase[i].influence));
        pack.inEase = inn;
        pack.outEase = out;
    } catch (eEase) {}
    try { pack.temporalContinuous = prop.keyTemporalContinuous(index); } catch (e1) { pack.temporalContinuous = false; }
    try { pack.temporalAuto = prop.keyTemporalAutoBezier(index); } catch (e2) { pack.temporalAuto = false; }
    pack.spatial = false;
    try {
        pack.inTan = _skCopyList(prop.keyInSpatialTangent(index));
        pack.outTan = _skCopyList(prop.keyOutSpatialTangent(index));
        pack.spatial = true;
    } catch (e3) {}
    try { pack.spatialContinuous = prop.keySpatialContinuous(index); } catch (e4) {}
    try { pack.spatialAuto = prop.keySpatialAutoBezier(index); } catch (e5) {}
    try { pack.roving = prop.keyRoving(index); } catch (e6) { pack.roving = false; }
    return pack;
}

function _skWriteKey(prop, time, pack) {
    var index = prop.addKey(time);
    try { prop.setValueAtKey(index, pack.value); } catch (eV) {}
    try { prop.setInterpolationTypeAtKey(index, pack.inType, pack.outType); } catch (eI) {}
    var inLin = pack.inType === KeyframeInterpolationType.LINEAR || pack.inType === KeyframeInterpolationType.HOLD;
    var outLin = pack.outType === KeyframeInterpolationType.LINEAR || pack.outType === KeyframeInterpolationType.HOLD;
    if (!(inLin && outLin)) {
        try { prop.setTemporalEaseAtKey(index, pack.inEase, pack.outEase); } catch (eE) {}
    }
    try { prop.setTemporalContinuousAtKey(index, !!pack.temporalContinuous); } catch (eC) {}
    try { prop.setTemporalAutoBezierAtKey(index, !!pack.temporalAuto); } catch (eA) {}
    if (pack.spatial) {
        try { prop.setSpatialTangentsAtKey(index, pack.inTan, pack.outTan); } catch (eS) {}
        try { prop.setSpatialContinuousAtKey(index, !!pack.spatialContinuous); } catch (eSC) {}
        try { prop.setSpatialAutoBezierAtKey(index, !!pack.spatialAuto); } catch (eSA) {}
    }
    try { if (pack.roving) prop.setRovingAtKey(index, true); } catch (eR) {}
    return index;
}

function _skShiftSelectedKeys(prop, delta) {
    var sel = [];
    try { sel = prop.selectedKeys; } catch (eSel) { return 0; }
    if (!sel || !sel.length || !delta) return 0;
    var packs = [];
    var order = [];
    var i;
    for (i = 0; i < sel.length; i++) {
        packs.push(_skReadKey(prop, sel[i]));
        order.push(sel[i]);
    }
    order.sort(function (a, b) { return b - a; });
    for (i = 0; i < order.length; i++) {
        try { prop.removeKey(order[i]); } catch (eRm) {}
    }
    var wrote = 0;
    var written = [];
    for (i = 0; i < packs.length; i++) {
        try {
            written.push(_skWriteKey(prop, packs[i].time + delta, packs[i]));
            wrote++;
        } catch (eWr) {}
    }
    _skReselectKeys(prop, written);
    return wrote;
}

function _skReselectKeys(prop, indices) {
    var i;
    for (i = 0; i < indices.length; i++) {
        if (!indices[i]) continue;
        try { prop.setSelectedAtKey(indices[i], true); } catch (eSel) {}
    }
}

function _skLayerIndexOfProp(prop) {
    var p = prop;
    var n = 0;
    while (p && n < 40) {
        n++;
        try {
            if (p.containingComp && p.index && p.inPoint !== undefined) return p.index;
        } catch (eLayer) {}
        try { p = p.propertyGroup(1); } catch (eUp) { break; }
    }
    return 0;
}

function _skSelectedKeyItems(comp) {
    var props = [];
    try { props = comp.selectedProperties; } catch (eProps) { props = []; }
    var items = [];
    var p, s, k, pack;
    for (p = 0; p < props.length; p++) {
        try {
            if (!props[p] || props[p].propertyType !== PropertyType.PROPERTY) continue;
            s = props[p].selectedKeys;
            if (!s || !s.length) continue;
        } catch (eSkip) { continue; }
        var marker = false;
        try { marker = props[p].matchName === "ADBE Marker"; } catch (eName) {}
        if (marker) {
            items.skippedMarkers = (items.skippedMarkers || 0) + s.length;
            continue;
        }
        var layerIndex = _skLayerIndexOfProp(props[p]);
        for (k = 0; k < s.length; k++) {
            try { pack = _skReadKey(props[p], s[k]); } catch (eRead) { continue; }
            items.push({
                prop: props[p],
                index: s[k],
                time: pack.time,
                pack: pack,
                layerIndex: layerIndex,
                marker: marker
            });
        }
    }
    items.sort(function (a, b) {
        if (a.layerIndex !== b.layerIndex) return a.layerIndex - b.layerIndex;
        if (a.time < b.time) return -1;
        if (a.time > b.time) return 1;
        return a.index - b.index;
    });
    return items;
}

function _skMarkerCount(items) {
    var n = 0;
    var i;
    for (i = 0; i < items.length; i++) if (items[i].marker) n++;
    return n;
}

function _skPlayhead(comp) {
    var playhead = 0;
    try { playhead = Number(comp.time); } catch (eTime) { playhead = 0; }
    if (playhead !== playhead || playhead === Infinity || playhead === -Infinity) playhead = 0;
    return playhead;
}

function _skMarkerGroups(items) {
    var groups = [];
    var i, gi, group;
    for (i = 0; i < items.length; i++) {
        group = null;
        for (gi = 0; gi < groups.length; gi++) {
            if (groups[gi].layerIndex === items[i].layerIndex) { group = groups[gi]; break; }
        }
        if (!group) {
            group = { layerIndex: items[i].layerIndex, items: [] };
            groups.push(group);
        }
        group.items.push(items[i]);
    }
    groups.sort(function (a, b) { return a.layerIndex - b.layerIndex; });
    return groups;
}

function _skShiftMarkerGroup(group, delta) {
    var i;
    for (i = 0; i < group.items.length; i++) group.items[i].target = group.items[i].time + delta;
}

function _skGroupEnd(group) {
    var end = group.items[0].target;
    var i;
    for (i = 1; i < group.items.length; i++) {
        if (group.items[i].target > end) end = group.items[i].target;
    }
    return end;
}

function _skChunkList(list, step) {
    var size = Math.round(Math.abs(_skNum(step, 1)));
    var chunks = [];
    var i, chunk;
    if (!list || !list.length) return chunks;
    if (!(size > 0)) size = 1;
    for (i = 0; i < list.length; i++) {
        if (i % size === 0) {
            chunk = [];
            chunks.push(chunk);
        }
        chunk.push(list[i]);
    }
    return chunks;
}

function _skShiftLayerGroup(layers, delta) {
    var i, moved, base, want;
    moved = 0;
    if (!layers || !layers.length) return 0;
    base = _skGroupInPoint(layers);
    want = base + delta;
    for (i = 0; i < layers.length; i++) {
        if (_skShiftLayerToIn(layers[i], layers[i].inPoint - base + want)) moved++;
    }
    return moved;
}

function _skGroupInPoint(layers) {
    var t = layers[0].inPoint;
    var i;
    for (i = 1; i < layers.length; i++) {
        if (layers[i].inPoint < t) t = layers[i].inPoint;
    }
    return t;
}

function _skGroupOutPoint(layers) {
    var t = layers[0].outPoint;
    var i;
    for (i = 1; i < layers.length; i++) {
        if (layers[i].outPoint > t) t = layers[i].outPoint;
    }
    return t;
}

function _skChunkKeyItems(chunks) {
    var out = [];
    var c, g, i;
    for (c = 0; c < chunks.length; c++) {
        for (g = 0; g < chunks[c].length; g++) {
            for (i = 0; i < chunks[c][g].items.length; i++) out.push(chunks[c][g].items[i]);
        }
    }
    return out;
}

function _skShiftKeyChunk(groups, delta) {
    var g, i;
    for (g = 0; g < groups.length; g++) {
        for (i = 0; i < groups[g].items.length; i++) {
            groups[g].items[i].target = groups[g].items[i].time + delta;
        }
    }
}

function _skKeyChunkRef(groups) {
    var t = groups[0].items[0].time;
    var g, i;
    for (g = 0; g < groups.length; g++) {
        for (i = 0; i < groups[g].items.length; i++) {
            if (groups[g].items[i].time < t) t = groups[g].items[i].time;
        }
    }
    return t;
}

function _skKeyChunkEnd(groups) {
    var t = groups[0].items[0].target !== undefined ? groups[0].items[0].target : groups[0].items[0].time;
    var g, i, v;
    for (g = 0; g < groups.length; g++) {
        for (i = 0; i < groups[g].items.length; i++) {
            v = groups[g].items[i].target !== undefined ? groups[g].items[i].target : groups[g].items[i].time;
            if (v > t) t = v;
        }
    }
    return t;
}

function _skAssignChunkKeyTargets(chunks, mode, frame, num, comp) {
    var gap = num * frame;
    var c, delta, limit, slots, pick;
    if (!chunks.length) return;
    if (mode === "align") {
        var playhead = _skPlayhead(comp);
        for (c = 0; c < chunks.length; c++) {
            _skShiftKeyChunk(chunks[c], playhead - _skKeyChunkRef(chunks[c]));
        }
    } else if (mode === "stagger") {
        var origin = _skKeyChunkRef(chunks[0]);
        for (c = 0; c < chunks.length; c++) {
            _skShiftKeyChunk(chunks[c], (origin + (c * gap)) - _skKeyChunkRef(chunks[c]));
        }
    } else if (mode === "staggerUp") {
        var last = chunks.length - 1;
        var fromBottom = _skKeyChunkRef(chunks[last]);
        for (c = 0; c < chunks.length; c++) {
            _skShiftKeyChunk(chunks[c], (fromBottom + ((last - c) * gap)) - _skKeyChunkRef(chunks[c]));
        }
    } else if (mode === "chain") {
        // Sequence butts groups; Num is ignored (gap stays 0).
        _skShiftKeyChunk(chunks[chunks.length - 1], 0);
        for (c = chunks.length - 2; c >= 0; c--) {
            _skShiftKeyChunk(chunks[c], _skKeyChunkEnd(chunks[c + 1]) - _skKeyChunkRef(chunks[c]));
        }
    } else if (mode === "random") {
        limit = Math.floor(Math.abs(num) + 0.0000001);
        slots = limit * 2 + 1;
        for (c = 0; c < chunks.length; c++) {
            pick = limit ? (Math.floor(Math.random() * slots) - limit) : 0;
            _skShiftKeyChunk(chunks[c], pick * frame);
        }
    }
}

function _skApplyKeyTimes(items) {
    var groups = [];
    var i, g, found;
    for (i = 0; i < items.length; i++) {
        found = -1;
        for (g = 0; g < groups.length; g++) {
            if (groups[g].prop === items[i].prop) { found = g; break; }
        }
        if (found < 0) {
            groups.push({ prop: items[i].prop, items: [] });
            found = groups.length - 1;
        }
        groups[found].items.push(items[i]);
    }
    var wrote = 0;
    var chosen = [];
    for (g = 0; g < groups.length; g++) {
        var order = [];
        var gi;
        for (gi = 0; gi < groups[g].items.length; gi++) order.push(groups[g].items[gi].index);
        order.sort(function (a, b) { return b - a; });
        for (gi = 0; gi < order.length; gi++) {
            try { groups[g].prop.removeKey(order[gi]); } catch (eRm) {}
        }
        var indices = [];
        for (gi = 0; gi < groups[g].items.length; gi++) {
            try {
                indices.push(_skWriteKey(groups[g].prop, groups[g].items[gi].target, groups[g].items[gi].pack));
                wrote++;
            } catch (eWr) {}
        }
        chosen.push({ prop: groups[g].prop, indices: indices });
    }
    for (g = 0; g < chosen.length; g++) _skReselectKeys(chosen[g].prop, chosen[g].indices);
    return wrote;
}

function _skSelectedLayerList(comp) {
    var raw = [];
    try { raw = comp.selectedLayers; } catch (e) { raw = []; }
    return _skSortLayers(raw || []);
}

function swissArrangeLayers(modeOrRaw, numArg, stepArg, dirArg) {
    var mode = "";
    var num = 1;
    var step = 1;
    var dir = 1;
    if (typeof modeOrRaw === "string" && arguments.length >= 2) {
        mode = String(modeOrRaw || "");
        num = Math.round(_skNum(numArg, 1));
        step = Math.round(_skNum(stepArg, 1));
        dir = _skNum(dirArg, 1);
    } else {
        var spec = modeOrRaw;
        if (typeof modeOrRaw === "string") {
            try { spec = eval("(" + String(modeOrRaw) + ")"); }
            catch (eParse) { return '{"ok":false,"error":"Bad arrange request"}'; }
        }
        if (!spec || !spec.mode) return '{"ok":false,"error":"Bad arrange request"}';
        mode = String(spec.mode);
        num = (spec.num === undefined || spec.num === null || spec.num === "") ? 1 : Math.round(_skNum(spec.num, 1));
        step = (spec["step"] === undefined || spec["step"] === null || spec["step"] === "") ? 1 : Math.round(_skNum(spec["step"], 1));
        dir = _skNum(spec.dir, 1);
    }
    if (!mode) return '{"ok":false,"error":"Bad arrange request"}';
    if (!(step > 0)) step = 1;

    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';

    if (dir < 0) dir = -1;
    else dir = 1;
    var frame = _skFrameDur(comp);
    var layers = _skSelectedLayerList(comp);
    var keys = _skSelectedKeyItems(comp);
    var useKeys = keys.length > 0;
    if (!useKeys && keys.skippedMarkers) return '{"ok":false,"error":"Markers are not moved here"}';
    var markerGroups = useKeys ? _skMarkerGroups(keys) : null;
    var layerChunks = mode === "align" ? null : _skChunkList(layers, step);
    var keyChunks = mode === "align" ? null : _skChunkList(markerGroups, step);
    var needsPair = mode !== "align" && mode !== "random" && mode !== "nudge";

    if (useKeys) {
        if (mode === "align") {
            if (!markerGroups || !markerGroups.length) return '{"ok":false,"error":"Select keyframes"}';
        } else if (needsPair && (!keyChunks || keyChunks.length < 2)) {
            return '{"ok":false,"error":"Select keyframes on at least two layers"}';
        } else if (!needsPair && (!keyChunks || !keyChunks.length)) {
            return '{"ok":false,"error":"Select keyframes"}';
        }
    } else if (mode === "align") {
        if (!layers.length) return '{"ok":false,"error":"Select layers"}';
    } else if (needsPair && (!layerChunks || layerChunks.length < 2)) {
        return '{"ok":false,"error":"Select at least two layers"}';
    } else if (!needsPair && (!layerChunks || !layerChunks.length) && mode !== "nudge") {
        return '{"ok":false,"error":"Select layers"}';
    }

    if (mode === "nudge") {
        var delta = dir * num * frame;
        app.beginUndoGroup("ZwissKnife — Nudge");
        var movedKeys = 0;
        var movedLayers = 0;
        try {
            if (useKeys) {
                var nudgeItems = _skChunkKeyItems(keyChunks);
                var ni;
                for (ni = 0; ni < nudgeItems.length; ni++) nudgeItems[ni].target = nudgeItems[ni].time + delta;
                movedKeys = _skApplyKeyTimes(nudgeItems);
            } else {
                var lc;
                for (lc = 0; lc < layerChunks.length; lc++) {
                    movedLayers += _skShiftLayerGroup(layerChunks[lc], delta);
                }
            }
        } catch (eMove) {
            try { app.endUndoGroup(); } catch (eEnd) {}
            return '{"ok":false,"error":' + _skEnc(String(eMove)) + '}';
        }
        app.endUndoGroup();
        if (!movedKeys && !movedLayers) return '{"ok":false,"error":"Select layers or keyframes"}';
        return '{"ok":true,"keys":' + movedKeys + ',"markers":' + (useKeys ? _skMarkerCount(keys) : 0) + ',"layers":' + movedLayers + ',"frames":' + num + ',"step":' + step + ',"dir":' + dir + '}';
    }

    app.beginUndoGroup("ZwissKnife — Layers");
    var changed = 0;
    try {
        var i, c, gap, origin, fromBottom, last, limit, slots, pick, dlt;
        gap = num * frame;
        if (useKeys) {
            if (mode === "align") {
                keyChunks = [];
                for (i = 0; i < markerGroups.length; i++) keyChunks.push([markerGroups[i]]);
            }
            _skAssignChunkKeyTargets(keyChunks, mode, frame, num, comp);
            var applyItems = _skChunkKeyItems(keyChunks);
            if (!applyItems.length || applyItems[0].target === undefined) {
                app.endUndoGroup();
                return '{"ok":false,"error":"Unknown arrange mode"}';
            }
            changed = _skApplyKeyTimes(applyItems);
            app.endUndoGroup();
            return '{"ok":true,"keys":' + changed + ',"markers":' + _skMarkerCount(keys) + ',"layers":0,"step":' + step + ',"num":' + num + '}';
        }
        if (mode === "align") {
            var playhead = _skPlayhead(comp);
            for (i = 0; i < layers.length; i++) {
                if (_skShiftLayerToIn(layers[i], playhead)) changed++;
            }
        } else if (mode === "chain") {
            // Bottom group stays. Groups butt (Num ignored — no gaps).
            for (c = layerChunks.length - 2; c >= 0; c--) {
                dlt = _skGroupOutPoint(layerChunks[c + 1]) - _skGroupInPoint(layerChunks[c]);
                changed += _skShiftLayerGroup(layerChunks[c], dlt);
            }
            if (layerChunks.length) changed += layerChunks[layerChunks.length - 1].length;
        } else if (mode === "stagger") {
            origin = _skGroupInPoint(layerChunks[0]);
            for (c = 0; c < layerChunks.length; c++) {
                dlt = (origin + (c * gap)) - _skGroupInPoint(layerChunks[c]);
                changed += _skShiftLayerGroup(layerChunks[c], dlt);
            }
        } else if (mode === "staggerUp") {
            last = layerChunks.length - 1;
            fromBottom = _skGroupInPoint(layerChunks[last]);
            for (c = 0; c < layerChunks.length; c++) {
                dlt = (fromBottom + ((last - c) * gap)) - _skGroupInPoint(layerChunks[c]);
                changed += _skShiftLayerGroup(layerChunks[c], dlt);
            }
        } else if (mode === "random") {
            limit = Math.floor(Math.abs(num) + 0.0000001);
            slots = limit * 2 + 1;
            for (c = 0; c < layerChunks.length; c++) {
                pick = limit ? (Math.floor(Math.random() * slots) - limit) : 0;
                changed += _skShiftLayerGroup(layerChunks[c], pick * frame);
            }
        } else {
            app.endUndoGroup();
            return '{"ok":false,"error":"Unknown arrange mode"}';
        }
    } catch (eArr) {
        try { app.endUndoGroup(); } catch (eEnd2) {}
        return '{"ok":false,"error":' + _skEnc(String(eArr)) + '}';
    }
    app.endUndoGroup();
    return '{"ok":true,"layers":' + layers.length + ',"changed":' + changed + ',"step":' + step + ',"num":' + num + '}';
}

// Stacking order only. Selected layers trade places top to bottom; the rest stay put.
function swissReverseLayers() {
    var comp = _skActiveComp();
    if (!comp) return '{"ok":false,"error":"Open a composition"}';
    var selected = _skSelectedLayerList(comp);
    if (!selected || selected.length < 2) return '{"ok":false,"error":"Select at least two layers"}';

    var all = [];
    var n = 0;
    var i;
    try { n = comp.numLayers; } catch (eN) { n = 0; }
    for (i = 1; i <= n; i++) {
        try { all.push(comp.layer(i)); } catch (eL) {}
    }

    function picked(layer) {
        var s;
        for (s = 0; s < selected.length; s++) {
            if (selected[s] === layer) return true;
        }
        return false;
    }

    var rev = [];
    for (i = selected.length - 1; i >= 0; i--) rev.push(selected[i]);
    var desired = [];
    var ri = 0;
    for (i = 0; i < all.length; i++) {
        if (picked(all[i])) desired.push(rev[ri++]);
        else desired.push(all[i]);
    }

    var locks = [];
    app.beginUndoGroup("ZwissKnife — Reverse layers");
    try {
        for (i = 0; i < desired.length; i++) {
            var was = false;
            try { was = !!desired[i].locked; } catch (eLk) {}
            locks.push(was);
            if (was) {
                try { desired[i].locked = false; } catch (eUn) {}
            }
        }
        for (i = desired.length - 1; i >= 0; i--) desired[i].moveToBeginning();
        for (i = 0; i < desired.length; i++) {
            if (locks[i]) {
                try { desired[i].locked = true; } catch (eRelock) {}
            }
        }
        for (i = 0; i < all.length; i++) {
            try { all[i].selected = false; } catch (eOff) {}
        }
        for (i = 0; i < selected.length; i++) {
            try { selected[i].selected = true; } catch (eOn) {}
        }
    } catch (eRev) {
        try { app.endUndoGroup(); } catch (eEnd) {}
        return '{"ok":false,"error":' + _skEnc(String(eRev)) + '}';
    }
    app.endUndoGroup();
    return '{"ok":true,"layers":' + selected.length + '}';
}

// One comp per footage item selected in the Project panel.
// Scale is uniform and large enough to cover the frame (crop, no stretch).
function _skIsDigit(c) {
    return c >= "0" && c <= "9";
}

function _skNatCmp(a, b) {
    var as = "";
    var bs = "";
    var i, j, i0, j0, an, bn;
    try { as = String(a.name || "").toLowerCase(); } catch (eA) {}
    try { bs = String(b.name || "").toLowerCase(); } catch (eB) {}
    i = 0;
    j = 0;
    while (i < as.length && j < bs.length) {
        if (_skIsDigit(as.charAt(i)) && _skIsDigit(bs.charAt(j))) {
            i0 = i;
            j0 = j;
            while (i < as.length && _skIsDigit(as.charAt(i))) i++;
            while (j < bs.length && _skIsDigit(bs.charAt(j))) j++;
            an = parseInt(as.substring(i0, i), 10);
            bn = parseInt(bs.substring(j0, j), 10);
            if (an !== bn) return an - bn;
        } else {
            if (as.charAt(i) !== bs.charAt(j)) return as.charAt(i) < bs.charAt(j) ? -1 : 1;
            i++;
            j++;
        }
    }
    return as.length - bs.length;
}

function _skPadNum(n) {
    var s = String(n);
    while (s.length < 3) s = "0" + s;
    return s;
}

function _skCompBaseName(name) {
    name = String(name || "");
    if (name.length >= 5 && name.substring(name.length - 5).toLowerCase() === "_ctrl") {
        name = name.substring(0, name.length - 5);
    }
    return name;
}

function _skAllDigits(s) {
    var i;
    if (!s) return false;
    for (i = 0; i < s.length; i++) {
        if (!_skIsDigit(s.charAt(i))) return false;
    }
    return true;
}

// "" is the old 001, 002 queue. "1" is 1_001. null is not a batch.
function _skBatchKey(name) {
    var base, us, head, tail, i;
    base = _skCompBaseName(name);
    if (!base) return null;
    us = base.indexOf("_");
    if (us < 0) return _skAllDigits(base) ? "" : null;
    if (us === 0) return null;
    head = base.substring(0, us);
    tail = base.substring(us + 1);
    if (!_skAllDigits(head) || !_skAllDigits(tail)) return null;
    if (tail.indexOf("_") >= 0) return null;
    return String(parseInt(head, 10));
}

function _skBatchSeq(name) {
    var base, us, tail;
    base = _skCompBaseName(name);
    if (_skBatchKey(name) === null) return 0;
    if (_skBatchKey(name) === "") return parseInt(base, 10) || 0;
    us = base.lastIndexOf("_");
    tail = base.substring(us + 1);
    return parseInt(tail, 10) || 0;
}

function _skBatchIndex(raw) {
    var s, i, n;
    if (raw === null || raw === undefined) return 1;
    s = String(raw).replace(/^\s+|\s+$/g, "");
    if (!s || s === "null") return 1;
    if (!_skAllDigits(s)) return 0;
    n = parseInt(s, 10);
    if (!(n >= 1) || n > 9999) return 0;
    return n;
}

function _skMaxNumberedComp(indexKey) {
    var max = 0;
    var want = String(indexKey);
    var total = 0;
    var i, it, name, n;
    try { total = app.project.numItems; } catch (eN) { return 0; }
    for (i = 1; i <= total; i++) {
        try { it = app.project.item(i); } catch (eIt) { continue; }
        if (!(it instanceof CompItem)) continue;
        try { name = String(it.name); } catch (eName) { continue; }
        if (_skBatchKey(name) !== want) continue;
        n = _skBatchSeq(name);
        if (n > max) max = n;
    }
    return max;
}

function _skFilterBatch(master, list) {
    var key, out, i, other;
    key = master ? _skBatchKey(master.name) : null;
    if (key === null) return list;
    out = [];
    for (i = 0; i < list.length; i++) {
        other = list[i];
        if (!other) continue;
        if (other === master || _skBatchKey(other.name) === key) out.push(other);
    }
    return out;
}

function _skIsFitFootage(item) {
    var video, w, h;
    if (!item || !(item instanceof FootageItem)) return false;
    if (_isMissingFootage(item)) return false;
    try {
        if (item.mainSource instanceof SolidSource) return false;
    } catch (eSol) {}
    video = false;
    try { video = !!item.hasVideo; } catch (eV) {}
    if (!video) return false;
    w = 0;
    h = 0;
    try { w = Number(item.width); } catch (eW) {}
    try { h = Number(item.height); } catch (eH) {}
    return w > 0 && h > 0;
}

function _skIsStillFootage(item) {
    var ext;
    try {
        if (item.mainSource && item.mainSource.isStill === true) return true;
        if (item.mainSource && item.mainSource.isStill === false) return false;
    } catch (eStill) {}
    ext = _extOf(item);
    return ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "psd" || ext === "psb" ||
        ext === "tga" || ext === "tif" || ext === "tiff" || ext === "bmp" || ext === "webp" ||
        ext === "heic" || ext === "exr" || ext === "ai" || ext === "eps" || ext === "pdf" ||
        ext === "svg";
}

function _skSnapDur(seconds, fps) {
    var frames;
    if (!(fps > 0)) fps = 30;
    if (!(seconds > 0)) seconds = 1 / fps;
    frames = Math.round(seconds * fps);
    if (frames < 1) frames = 1;
    return frames / fps;
}

function _skFitFps(item, fallback, force) {
    var r = 0;
    if (force && fallback > 0) return fallback;
    try { r = Number(item.frameRate); } catch (e) {}
    if (r > 1 && r <= 999) return r;
    return fallback > 0 ? fallback : 30;
}

function _skFitDuration(item, stillSeconds, fps) {
    var src = 0;
    if (_skIsStillFootage(item)) return _skSnapDur(stillSeconds > 0 ? stillSeconds : 5, fps);
    try { src = Number(item.duration); } catch (e) {}
    if (!(src > 0)) src = stillSeconds > 0 ? stillSeconds : 5;
    return _skSnapDur(src, fps);
}

function _skCoverPercent(item, compW, compH) {
    var par = 1;
    var srcW = 0;
    var srcH = 0;
    var sx, sy;
    try { par = Number(item.pixelAspect); } catch (ePar) {}
    if (!(par > 0)) par = 1;
    try { srcW = Number(item.width) * par; } catch (eW) {}
    try { srcH = Number(item.height); } catch (eH) {}
    if (!(srcW > 0) || !(srcH > 0)) return 100;
    sx = compW / srcW;
    sy = compH / srcH;
    return (sx > sy ? sx : sy) * 100;
}

function _skSetXform(layer, matchName, value) {
    var xform, prop;
    try {
        xform = layer.property("ADBE Transform Group");
        if (!xform) return false;
        prop = xform.property(matchName);
        if (!prop) return false;
        prop.setValue(value);
        return true;
    } catch (e) {
        return false;
    }
}

function _skFitLayerList(comp) {
    var raw = null;
    var out = [];
    var i;
    try { raw = comp.selectedLayers; } catch (e) { raw = null; }
    if (!raw) return out;
    for (i = 0; i < raw.length; i++) out.push(raw[i]);
    out.sort(function (a, b) {
        var ai = 0;
        var bi = 0;
        try { ai = Number(a.index); } catch (eA) {}
        try { bi = Number(b.index); } catch (eB) {}
        return ai - bi;
    });
    return out;
}

function _skLayerFootage(layer) {
    var src = null;
    if (!layer) return null;
    try { if (layer.nullLayer || layer.guideLayer) return null; } catch (eN) {}
    try { src = layer.source; } catch (eS) { return null; }
    if (!_skIsFitFootage(src)) return null;
    return src;
}

function _skLayerSourceEnd(layer) {
    var stretch = 100;
    var start = 0;
    var out = 0;
    var end;
    try { stretch = Number(layer.stretch); } catch (e) {}
    try { start = Number(layer.startTime); } catch (e2) {}
    try { out = Number(layer.outPoint); } catch (e3) {}
    if (!(stretch > 0)) stretch = 100;
    end = (out - start) * (stretch / 100);
    if (!(end > 0)) return 0;
    if (end > 86400) return 86400;
    return end;
}

function _skPropExprOn(prop) {
    try { return !!prop.expressionEnabled; } catch (e) { return false; }
}

function _skVecMul(v, mx, my) {
    var out = [];
    var i;
    var n;
    if (!v || typeof v.length !== "number") return null;
    for (i = 0; i < v.length; i++) {
        n = Number(v[i]);
        if (isNaN(n)) return null;
        out.push(n);
    }
    if (out.length < 2) return null;
    out[0] = out[0] * mx;
    out[1] = out[1] * my;
    return out;
}

function _skReadVec(v) {
    var out = [];
    var i;
    var n;
    if (!v || typeof v.length !== "number") return null;
    for (i = 0; i < v.length; i++) {
        n = Number(v[i]);
        if (isNaN(n)) return null;
        out.push(n);
    }
    if (out.length < 2) return null;
    return out;
}

function _skSnapVec(prop) {
    var snap = { expr: false, keys: null, value: null };
    var n = 0;
    var k;
    var v;
    if (!prop) return snap;
    if (_skPropExprOn(prop)) {
        snap.expr = true;
        return snap;
    }
    try { n = Number(prop.numKeys) || 0; } catch (eN) { n = 0; }
    if (n > 0) {
        snap.keys = [];
        for (k = 1; k <= n; k++) {
            try { v = _skReadVec(prop.keyValue(k)); } catch (eK) { v = null; }
            snap.keys.push(v);
        }
        return snap;
    }
    try { snap.value = _skReadVec(prop.value); } catch (eV) {}
    return snap;
}

function _skWriteMapped(prop, snap, mx, my) {
    var k;
    var next;
    if (!prop || !snap || snap.expr) return;
    if (snap.keys) {
        for (k = 0; k < snap.keys.length; k++) {
            next = _skVecMul(snap.keys[k], mx, my);
            if (!next) continue;
            try { prop.setValueAtKey(k + 1, next); } catch (eK) {}
        }
        return;
    }
    next = _skVecMul(snap.value, mx, my);
    if (!next) return;
    try { prop.setValue(next); } catch (eV) {}
}

// Picture stays on the same anchor. The anchor is taken from before
// replaceSource: After Effects 2026 already scales it to the new source,
// and writing that value again keeps it from being scaled a second time.
function _skSwapFitLayer(layer, item, comp) {
    var srcW = 0;
    var srcH = 0;
    var par = 1;
    var scaleSnap;
    var anchorSnap;
    var sx = 100;
    var sy = 100;
    var uniform;
    var rx;
    var ry;
    var factor;
    var timing;
    try { srcW = Number(item.width); } catch (eW) {}
    try { srcH = Number(item.height); } catch (eH) {}
    try { par = Number(item.pixelAspect); } catch (eP) {}
    if (!(par > 0)) par = 1;
    scaleSnap = _skSnapVec(_skLayerScaleProp(layer));
    anchorSnap = _skSnapVec(_skLayerVecProp(layer, "ADBE Anchor Point"));
    if (scaleSnap.value && scaleSnap.value.length >= 2) {
        sx = scaleSnap.value[0];
        sy = scaleSnap.value[1];
    } else if (scaleSnap.keys && scaleSnap.keys[0] && scaleSnap.keys[0].length >= 2) {
        sx = scaleSnap.keys[0][0];
        sy = scaleSnap.keys[0][1];
    }
    uniform = Math.abs(sx - sy) < 0.05;
    timing = { start: 0, inn: 0, out: 0 };
    try { timing.start = Number(layer.startTime); } catch (e1) {}
    try { timing.inn = Number(layer.inPoint); } catch (e2) {}
    try { timing.out = Number(layer.outPoint); } catch (e3) {}
    layer.replaceSource(comp, false);
    if (srcW > 0 && srcH > 0 && comp.width > 0 && comp.height > 0) {
        rx = (srcW * par) / comp.width;
        ry = srcH / comp.height;
        if (uniform) {
            factor = rx < ry ? rx : ry;
            _skWriteMapped(_skLayerScaleProp(layer), scaleSnap, factor, factor);
        } else {
            _skWriteMapped(_skLayerScaleProp(layer), scaleSnap, rx, ry);
        }
        _skWriteMapped(_skLayerVecProp(layer, "ADBE Anchor Point"), anchorSnap, comp.width / srcW, comp.height / srcH);
    }
    try { layer.startTime = timing.start; } catch (eS) {}
    try { layer.inPoint = timing.inn; } catch (eI) {}
    try { layer.outPoint = timing.out; } catch (eO) {}
}

function _skPlaceCover(layer, item, compW, compH) {
    var scale = _skCoverPercent(item, compW, compH);
    var ax = 0;
    var ay = 0;
    try { ax = Number(item.width) / 2; } catch (eW) {}
    try { ay = Number(item.height) / 2; } catch (eH) {}
    _skSetXform(layer, "ADBE Anchor Point", [ax, ay]);
    _skSetXform(layer, "ADBE Position", [compW / 2, compH / 2]);
    if (!_skSetXform(layer, "ADBE Scale", [scale, scale])) {
        try { layer.scale.setValue([scale, scale]); } catch (eSc) {}
    }
    return scale;
}

function swissFitComps(w, h, fps, fpsSet, dur, durFrames, bgHex, batch) {
    var undo = false;
    try {
        var width = Math.round(Number(w));
        var height = Math.round(Number(h));
        var forceFps = (fpsSet === true || fpsSet === 1 || String(fpsSet) === "1");
        var fpsVal = Number(fps);
        var hasDur = (dur !== null && dur !== undefined && String(dur) !== "null" && String(dur) !== "" && !isNaN(Number(dur)));
        var durVal = hasDur ? Number(dur) : 0;
        var asFrames = hasDur && (durFrames === true || durFrames === 1 || String(durFrames) === "1");
        var rgb = _hexToRgb(bgHex);
        var raw, sel, picked, wrapped, skipped, i, item, stillBase, nextNum, created, failed, stills, videos;
        var comp, layer, useFps, useDur, name, parent, ext, reportedStill, indexN;
        var source, fromComp, layers, jobs, job, id, bucket, locked, li, end, need, hosts, swapped, replaced;

        indexN = _skBatchIndex(batch);
        if (!(indexN >= 1)) return '{"ok":false,"error":"Index starts at 1"}';
        if (!(width >= 4) || !(height >= 4)) return '{"ok":false,"error":"Enter width and height above"}';
        if (width > 30000 || height > 30000) return '{"ok":false,"error":"Size too large"}';
        if (forceFps && (!(fpsVal > 0) || fpsVal > 999)) return '{"ok":false,"error":"FPS out of range"}';
        if (!(fpsVal > 0) || fpsVal > 999) fpsVal = 30;
        if (hasDur && durVal <= 0) return '{"ok":false,"error":"Duration must be greater than 0"}';
        if (!app.project) return '{"ok":false,"error":"No project"}';

        source = _skUseLayerSelection();
        fromComp = source.useLayers;
        try { raw = app.project.selection; } catch (eSel) { raw = null; }
        sel = [];
        if (raw && raw.length) {
            for (i = 0; i < raw.length; i++) sel.push(raw[i]);
        }
        jobs = [];
        skipped = 0;
        if (fromComp) {
            if (!source.comp) return '{"ok":false,"error":"Open a composition"}';
            layers = _skFitLayerList(source.comp);
            if (!layers.length) return '{"ok":false,"error":"Select footage layers in the composition"}';
            locked = false;
            for (i = 0; i < layers.length; i++) {
                layer = layers[i];
                item = _skLayerFootage(layer);
                if (!item) {
                    skipped++;
                    continue;
                }
                try { if (layer.locked) locked = true; } catch (eLk) {}
                id = "";
                try { id = String(item.id); } catch (eId) { id = ""; }
                if (!id) id = "n" + i;
                bucket = null;
                for (li = 0; li < jobs.length; li++) {
                    if (jobs[li].id === id) bucket = jobs[li];
                }
                if (!bucket) {
                    bucket = { id: id, item: item, layers: [] };
                    jobs.push(bucket);
                }
                bucket.layers.push(layer);
            }
            if (locked) return '{"ok":false,"error":"Unlock the layers first"}';
            if (!jobs.length) return '{"ok":false,"error":"Select footage layers in the composition"}';
        } else {
            if (!sel.length) return '{"ok":false,"error":"Select footage in the Project panel"}';
            picked = [];
            for (i = 0; i < sel.length; i++) {
                if (_skIsFitFootage(sel[i])) picked.push(sel[i]);
                else skipped++;
            }
            if (!picked.length) return '{"ok":false,"error":"Select footage in the Project panel"}';
            wrapped = [];
            for (i = 0; i < picked.length; i++) wrapped.push({ item: picked[i], i: i });
            wrapped.sort(function (a, b) {
                var cmp = _skNatCmp(a.item, b.item);
                if (cmp) return cmp;
                return a.i - b.i;
            });
            for (i = 0; i < wrapped.length; i++) jobs.push({ item: wrapped[i].item, layers: null });
        }

        stillBase = hasDur ? (asFrames ? (durVal / fpsVal) : durVal) : 0;
        reportedStill = _skSnapDur(stillBase > 0 ? stillBase : 5, fpsVal);
        nextNum = _skMaxNumberedComp(indexN) + 1;
        created = [];
        failed = 0;
        stills = 0;
        videos = 0;
        replaced = 0;
        var groups = {};

        app.beginUndoGroup("ZwissKnife — Fit comps");
        undo = true;
        for (i = 0; i < jobs.length; i++) {
            job = jobs[i];
            item = job.item;
            hosts = job.layers;
            comp = null;
            try {
                useFps = _skFitFps(item, fpsVal, forceFps);
                useDur = _skFitDuration(item, stillBase, useFps);
                if (hosts && hosts.length) {
                    need = 0;
                    for (li = 0; li < hosts.length; li++) {
                        end = _skLayerSourceEnd(hosts[li]);
                        if (end > need) need = end;
                    }
                    if (need > useDur) useDur = _skSnapDur(need, useFps);
                }
                name = indexN + "_" + _skPadNum(nextNum);
                comp = app.project.items.addComp(name, width, height, 1, useDur, useFps);
                try { if (rgb) comp.bgColor = rgb; } catch (eBg) {}
                try {
                    parent = _skFitGroup(item.parentFolder, indexN, groups);
                    if (parent) comp.parentFolder = parent;
                } catch (eFolder) {}
                layer = comp.layers.add(item);
                _skPlaceCover(layer, item, width, height);
                try {
                    ext = _extOf(item);
                    if (ext === "ai" || ext === "eps" || ext === "pdf" || ext === "svg") {
                        layer.collapseTransformation = true;
                    }
                } catch (eVec) {}
                swapped = 0;
                if (hosts && hosts.length) {
                    for (li = 0; li < hosts.length; li++) {
                        try {
                            _skSwapFitLayer(hosts[li], item, comp);
                            swapped++;
                        } catch (eSwap) {}
                    }
                    if (!swapped) throw new Error("replace");
                }
                if (_skIsStillFootage(item)) stills++;
                else videos++;
                created.push(comp);
                replaced += swapped;
                nextNum++;
            } catch (eOne) {
                failed++;
                try { if (comp) comp.remove(); } catch (eRm) {}
            }
        }

        for (i = 0; i < sel.length; i++) {
            try { sel[i].selected = false; } catch (eOff) {}
        }
        for (i = 0; i < created.length; i++) {
            try { created[i].selected = true; } catch (eOn) {}
        }
        app.endUndoGroup();
        undo = false;

        if (!created.length) return '{"ok":false,"error":"Could not create compositions"}';
        return '{"ok":true,"count":' + created.length +
            ',"skipped":' + skipped +
            ',"failed":' + failed +
            ',"replaced":' + replaced +
            ',"stills":' + stills +
            ',"videos":' + videos +
            ',"width":' + width +
            ',"height":' + height +
            ',"first":' + _skEnc(created[0].name) +
            ',"last":' + _skEnc(created[created.length - 1].name) +
            ',"stillDur":' + (stills ? reportedStill : 0) + '}';
    } catch (e) {
        if (undo) { try { app.endUndoGroup(); } catch (e2) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

var SK_CTRL_NAME = "SK Controls";
var SK_CTRL_TAG = "SKCTRL";
var SK_ZOOM_FROM = "Zoom from";
var SK_ZOOM_TO = "Zoom to";
var SK_ROT_FROM = "Rotate from";
var SK_ROT_TO = "Rotate to";
var SK_POS_X_FROM = "Position X from";
var SK_POS_X_TO = "Position X to";
var SK_POS_Y_FROM = "Position Y from";
var SK_POS_Y_TO = "Position Y to";
var SK_ANCHOR_NAME = "SK Anchor";
var SK_ANCHOR_TAG = "SKANCHOR";

function _skMarkCtrlComp(comp) {
    var name = "";
    try { name = String(comp.name || ""); } catch (e) { name = ""; }
    if (!name) return;
    if (name.length >= 5 && name.substring(name.length - 5).toLowerCase() === "_ctrl") return;
    try { comp.name = name + "_ctrl"; } catch (e2) {}
}

function _skExprStr(s) {
    s = String(s);
    var out = "";
    var i, c;
    for (i = 0; i < s.length; i++) {
        c = s.charAt(i);
        if (c === "\\") out += "\\\\";
        else if (c === "\"") out += "\\\"";
        else if (c === "\r") out += "\\r";
        else if (c === "\n") out += "\\n";
        else out += c;
    }
    return out;
}

function _skRound4(n) {
    return Math.round(Number(n) * 10000) / 10000;
}

function _skIsAnchor(layer) {
    try { if (String(layer.comment) === SK_ANCHOR_TAG) return true; } catch (e) {}
    try { if (String(layer.name) === SK_ANCHOR_NAME) return true; } catch (e2) {}
    return false;
}

function _skIsCtrl(layer) {
    try { if (String(layer.comment) === SK_CTRL_TAG) return true; } catch (e) {}
    try { if (layer.nullLayer && layer.name === SK_CTRL_NAME) return true; } catch (e2) {}
    if (_skIsAnchor(layer)) return true;
    return false;
}

function _skIsZoomLayer(layer) {
    var src;
    if (!layer || _skIsCtrl(layer)) return false;
    try { if (layer.nullLayer || layer.adjustmentLayer) return false; } catch (eN) {}
    try { src = layer.source; } catch (eS) { return false; }
    if (!src || !(src instanceof FootageItem)) return false;
    if (_isMissingFootage(src)) return false;
    try { if (src.mainSource instanceof SolidSource) return false; } catch (eSol) {}
    try { if (!src.hasVideo) return false; } catch (eV) { return false; }
    return true;
}

function _skZoomBaseFromExpr(expr) {
    var tag = "base=[";
    var at = String(expr || "").indexOf(tag);
    var end, bits, out, i, n;
    if (at < 0) return null;
    end = expr.indexOf("]", at);
    if (end < 0) return null;
    bits = expr.substring(at + tag.length, end).split(",");
    if (bits.length < 2) return null;
    out = [];
    for (i = 0; i < bits.length; i++) {
        n = Number(bits[i]);
        if (isNaN(n)) return null;
        out.push(n);
    }
    return out;
}

function _skScaleNumbers(prop) {
    var v, out, i;
    try { v = prop.value; } catch (e) { return null; }
    if (!v || typeof v.length !== "number" || v.length < 2) return null;
    out = [];
    for (i = 0; i < v.length; i++) out.push(_skRound4(v[i]));
    return out;
}

function _skLayerScaleProp(layer) {
    try {
        var t = layer.property("ADBE Transform Group");
        if (!t) return null;
        return t.property("ADBE Scale");
    } catch (e) { return null; }
}

function _skSetExpr(layer, group, match, expr) {
    var prop = null;
    try {
        var g = layer.property(group);
        if (!g) return false;
        prop = g.property(match);
    } catch (e) { return false; }
    if (!prop) return false;
    try {
        prop.expression = expr;
        try { prop.expressionEnabled = true; } catch (eOn) {}
        return true;
    } catch (eSet) { return false; }
}

function _skWithUnlocked(layer, fn) {
    var locked = false;
    var ok = false;
    try { locked = !!layer.locked; } catch (e) {}
    try { if (locked) layer.locked = false; } catch (e2) {}
    try { ok = !!fn(); } catch (e3) { ok = false; }
    try { if (locked) layer.locked = true; } catch (e4) {}
    return ok;
}

function _skFindCtrl(comp) {
    var i, ly;
    for (i = 1; i <= comp.numLayers; i++) {
        try { ly = comp.layer(i); } catch (e) { continue; }
        try { if (String(ly.comment) === SK_CTRL_TAG) return ly; } catch (eC) {}
        try { if (ly.nullLayer && ly.name === SK_CTRL_NAME) return ly; } catch (e2) {}
    }
    return null;
}

function _skRemoveCtrl(comp) {
    var i, ly, comment;
    for (i = comp.numLayers; i >= 1; i--) {
        try { ly = comp.layer(i); } catch (e) { continue; }
        try { comment = String(ly.comment); } catch (eC) { continue; }
        if (comment !== SK_CTRL_TAG && comment !== SK_ANCHOR_TAG) continue;
        try { if (ly.locked) ly.locked = false; } catch (eLk) {}
        try { ly.remove(); } catch (eRm) {}
    }
}

function _skSlider(ctrl, name, value, keep) {
    var fx = null;
    var e = null;
    var created = false;
    var i, slider;
    try { fx = ctrl.property("ADBE Effect Parade"); } catch (eFx) { fx = null; }
    if (!fx) return false;
    for (i = 1; i <= fx.numProperties; i++) {
        try {
            if (fx.property(i).name === name) { e = fx.property(i); break; }
        } catch (eP) {}
    }
    if (!e) {
        try { e = fx.addProperty("ADBE Slider Control"); } catch (eAdd) { return false; }
        try { e.name = name; } catch (eName) {}
        created = true;
    }
    slider = null;
    try { slider = e.property("ADBE Slider Control-0001"); } catch (eS) {}
    if (!slider) try { slider = e.property(1); } catch (eS2) {}
    if (!slider) return false;
    if (keep && !created) return true;
    try { slider.setValue(value); } catch (eV) { return false; }
    return true;
}

function _skEffect(ctrl, name) {
    var fx = null;
    var i, e;
    try { fx = ctrl.property("ADBE Effect Parade"); } catch (eFx) { return null; }
    if (!fx) return null;
    for (i = 1; i <= fx.numProperties; i++) {
        try {
            e = fx.property(i);
            if (e && e.name === name) return e;
        } catch (eP) {}
    }
    return null;
}

function _skRemoveSlider(ctrl, name) {
    var e = _skEffect(ctrl, name);
    if (!e) return;
    try { e.remove(); } catch (eR) {}
}

function _skEnsureShot(ctrl, fromPct, toPct) {
    var fx = null;
    var created = false;
    try {
        fx = _skFindMatch(ctrl, "Pseudo/ZKShotCtrl");
        if (!fx) {
            fx = _skApplyCompact(ctrl, "shot-ctrl.ffx", "Pseudo/ZKShotCtrl", "Shot");
            created = true;
        }
    } catch (eAdd) { return false; }
    if (!fx) return false;
    if (!created) return true;
    _skSetCompact(fx, "Pseudo/ZKShotCtrl", "0001", fromPct);
    _skSetCompact(fx, "Pseudo/ZKShotCtrl", "0002", toPct);
    return true;
}

function _skEnsureCtrl(comp, fromPct, toPct) {
    var ctrl = _skFindCtrl(comp);
    if (!ctrl) {
        try { ctrl = comp.layers.addNull(); } catch (eAdd) { return null; }
        try { ctrl.name = SK_CTRL_NAME; } catch (eName) {}
    }
    try { ctrl.comment = SK_CTRL_TAG; } catch (eC) {}
    try { ctrl.guideLayer = false; } catch (eG) {}
    try { ctrl.moveToBeginning(); } catch (eM) {}
    if (!_skEnsureShot(ctrl, fromPct, toPct)) return null;
    _skRemoveSlider(ctrl, "Anchor X");
    _skRemoveSlider(ctrl, "Anchor Y");
    _skRemoveSlider(ctrl, "Anchor X from");
    _skRemoveSlider(ctrl, "Anchor X to");
    _skRemoveSlider(ctrl, "Anchor Y from");
    _skRemoveSlider(ctrl, "Anchor Y to");
    if (!_skDropAnchorPoint(ctrl)) return null;
    _skSelectOnly(ctrl);
    return ctrl;
}

function _skSelectOnly(layer) {
    var comp = null;
    var i, ly;
    try { comp = layer.containingComp; } catch (e) { comp = null; }
    if (!comp) {
        try { layer.selected = true; } catch (eSel) {}
        return;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        try { ly = comp.layer(i); } catch (eL) { continue; }
        try { ly.selected = (ly === layer); } catch (eS) {}
    }
}

function _skFindAnchor(comp) {
    var i, ly;
    for (i = 1; i <= comp.numLayers; i++) {
        try { ly = comp.layer(i); } catch (e) { continue; }
        if (_skIsAnchor(ly)) return ly;
    }
    return null;
}

function _skEffectPointValue(effect) {
    var point = null;
    var value = null;
    if (!effect) return null;
    try { point = effect.property("ADBE Point Control-0001"); } catch (eP) {}
    if (!point) try { point = effect.property("Point"); } catch (eP2) {}
    if (!point) try { point = effect.property(1); } catch (eP3) {}
    if (!point) return null;
    try { value = point.value; } catch (eV) { value = null; }
    return value;
}

function _skSetPositionXY(layer, xy) {
    var prop = _skLayerVecProp(layer, "ADBE Position");
    var cur = null;
    var v = null;
    if (!prop || !xy) return;
    cur = _skScaleNumbers(prop);
    v = [_skRound4(xy[0]), _skRound4(xy[1])];
    if (cur && cur.length > 2) v.push(cur[2]);
    try { prop.setValue(v); } catch (e) {}
}

function _skLayerToComp(layer, layerPoint) {
    var pos = _skScaleNumbers(_skLayerVecProp(layer, "ADBE Position")) || [0, 0];
    var anc = _skScaleNumbers(_skLayerVecProp(layer, "ADBE Anchor Point")) || [0, 0];
    var pt = _skPointXY(layerPoint);
    return [_skRound4(pos[0] + pt[0] - anc[0]), _skRound4(pos[1] + pt[1] - anc[1])];
}

function _skRemoveOldAnchors(ctrl) {
    var comp = null;
    var ly = null;
    var guard = 0;
    var removed = false;
    try { comp = ctrl.containingComp; } catch (e) { comp = null; }
    if (!comp) return;
    ly = _skFindAnchor(comp);
    while (ly && guard < 20) {
        guard++;
        removed = false;
        try { if (ly.locked) ly.locked = false; } catch (eLk) {}
        try { ly.remove(); removed = true; } catch (eRm) {}
        if (!removed) break;
        ly = _skFindAnchor(comp);
    }
}

function _skPointXY(value) {
    var x = 0;
    var y = 0;
    if (value && typeof value.length === "number") {
        x = _skRound4(value[0]);
        y = _skRound4(value[1]);
    }
    if (isNaN(x)) x = 0;
    if (isNaN(y)) y = 0;
    return [x, y];
}

function _skDropAnchorPoint(ctrl) {
    var e = null;
    var raw = null;
    var aim = null;
    var comp = null;
    var ly = null;
    var pos = null;
    try { if (ctrl.locked) ctrl.locked = false; } catch (eLk) {}
    e = _skEffect(ctrl, "Anchor");
    if (e) {
        raw = _skEffectPointValue(e);
        if (raw) aim = _skLayerToComp(ctrl, raw);
        try { e.remove(); } catch (eR) {}
    }
    if (!aim) {
        try { comp = ctrl.containingComp; } catch (eC) { comp = null; }
        ly = comp ? _skFindAnchor(comp) : null;
        if (ly) {
            pos = _skScaleNumbers(_skLayerVecProp(ly, "ADBE Position"));
            if (pos) aim = _skPointXY(pos);
        }
    }
    _skRemoveOldAnchors(ctrl);
    if (aim) _skSetPositionXY(ctrl, aim);
    return true;
}

function _skFitGroup(parent, indexN, groups) {
    var name = "Group_" + indexN;
    var key = "";
    var folder = null;
    if (!parent) {
        try { parent = app.project.rootFolder; } catch (e) { parent = null; }
    }
    if (!parent) return null;
    try { key = parent.id; } catch (eId) { key = ""; }
    if (key === undefined || key === null || String(key) === "") {
        try { key = parent.name; } catch (eN) { key = name; }
    }
    key = String(key) + "|" + name;
    if (groups[key]) return groups[key];
    try { folder = _skEnsureFolder(parent, name); } catch (eAdd) { folder = null; }
    if (folder) groups[key] = folder;
    return folder;
}

function _skSliderNumber(ctrl, name) {
    var shot = _skFindMatch(ctrl, "Pseudo/ZKShotCtrl") || _skEffect(ctrl, "Shot");
    var e = null;
    var slider = null;
    var v = null;
    if (shot) {
        try { v = shot.property(name).value; } catch (eC) { v = null; }
        if (typeof v === "number" && !isNaN(v)) return v;
    }
    e = _skEffect(ctrl, name);
    if (!e) return null;
    try { slider = e.property("ADBE Slider Control-0001"); } catch (eS) {}
    if (!slider) try { slider = e.property(1); } catch (eS2) {}
    if (!slider) return null;
    try { v = slider.value; } catch (eV) { v = null; }
    if (typeof v !== "number" || isNaN(v)) {
        try { v = slider.v; } catch (eAlt) { v = null; }
    }
    if (typeof v !== "number" || isNaN(v)) return null;
    return v;
}

function _skZoomExpr(masterName, ctrlName, base) {
    var nums = [];
    var i, three;
    for (i = 0; i < base.length; i++) nums.push(_skRound4(base[i]));
    three = nums.length > 2;
    return "/*SKZOOM*/\n" +
        "var base=[" + nums.join(",") + "];\n" +
        "var ctrl=comp(\"" + _skExprStr(masterName) + "\").layer(\"" + _skExprStr(ctrlName) + "\");\n" +
        "var z0=" + _skFxOrExpr("ctrl", "Shot", SK_ZOOM_FROM) + ";\n" +
        "var z1=" + _skFxOrExpr("ctrl", "Shot", SK_ZOOM_TO) + ";\n" +
        "var dur=thisComp.duration;\n" +
        "var z=(dur>0?linear(time,0,dur,z0,z1):z0)/100;\n" +
        (three ? "[base[0]*z,base[1]*z,base[2]*z];" : "[base[0]*z,base[1]*z];");
}

function _skLayerRotProp(layer) {
    try {
        var t = layer.property("ADBE Transform Group");
        if (!t) return null;
        return t.property("ADBE Rotate Z");
    } catch (e) { return null; }
}

function _skRotBaseFromExpr(expr) {
    var mark = "/*SKROT*/";
    var key = "base=";
    var at, end, n;
    expr = String(expr || "");
    at = expr.indexOf(mark);
    if (at < 0) return null;
    at = expr.indexOf(key, at);
    if (at < 0) return null;
    end = expr.indexOf(";", at);
    if (end < 0) return null;
    n = Number(expr.substring(at + key.length, end));
    if (isNaN(n)) return null;
    return n;
}

function _skRotNumber(prop) {
    var v;
    try { v = prop.value; } catch (e) { return null; }
    if (typeof v !== "number" || isNaN(v)) return null;
    return _skRound4(v);
}

function _skRotExpr(masterName, ctrlName, base) {
    return "/*SKROT*/\n" +
        "var base=" + _skRound4(base) + ";\n" +
        "var ctrl=comp(\"" + _skExprStr(masterName) + "\").layer(\"" + _skExprStr(ctrlName) + "\");\n" +
        "var r0=" + _skFxOrExpr("ctrl", "Shot", SK_ROT_FROM) + ";\n" +
        "var r1=" + _skFxOrExpr("ctrl", "Shot", SK_ROT_TO) + ";\n" +
        "var dur=thisComp.duration;\n" +
        "base+(dur>0?linear(time,0,dur,r0,r1):r0);";
}

function _skLayerVecProp(layer, match) {
    try {
        var t = layer.property("ADBE Transform Group");
        if (!t) return null;
        return t.property(match);
    } catch (e) { return null; }
}

function _skNums(base) {
    var nums = [];
    var i;
    for (i = 0; i < base.length; i++) nums.push(_skRound4(base[i]));
    return nums;
}

function _skAnchorExpr(masterName, ctrlName, anchorBase, scaleBase, rotBase, posBase) {
    var anc = _skNums(anchorBase);
    var fit = _skNums(scaleBase && scaleBase.length ? scaleBase : [100, 100]);
    var pos = _skNums(posBase && posBase.length ? posBase : [0, 0]);
    var z = anc.length > 2 ? ",base[2]" : "";
    return "/*SKANC*/\n" +
        "var base=[" + anc.join(",") + "];\n" +
        "var fit=[" + fit.join(",") + "];\n" +
        "var origin=[" + pos.join(",") + "];\n" +
        "var rot=" + _skRound4(rotBase || 0) + ";\n" +
        "var ctrl=comp(\"" + _skExprStr(masterName) + "\").layer(\"" + _skExprStr(ctrlName) + "\");\n" +
        "var aim=ctrl.toComp(ctrl.anchorPoint);\n" +
        "var z0=" + _skFxOrExpr("ctrl", "Shot", SK_ZOOM_FROM) + ";\n" +
        "var s=(fit[0]/100)*(z0/100);\n" +
        "var d=aim-origin;\n" +
        "var rr=-rot*Math.PI/180;\n" +
        "var ux=d[0]*Math.cos(rr)-d[1]*Math.sin(rr);\n" +
        "var uy=d[0]*Math.sin(rr)+d[1]*Math.cos(rr);\n" +
        "[base[0]+(s!=0?ux/s:0),base[1]+(s!=0?uy/s:0)" + z + "];";
}

function _skPosExpr(masterName, ctrlName, posBase) {
    var pos = _skNums(posBase);
    var z = pos.length > 2 ? ",base[2]" : "";
    return "/*SKPOS*/\n" +
        "var base=[" + pos.join(",") + "];\n" +
        "var ctrl=comp(\"" + _skExprStr(masterName) + "\").layer(\"" + _skExprStr(ctrlName) + "\");\n" +
        "var aim=ctrl.toComp(ctrl.anchorPoint);\n" +
        "var x0=" + _skFxOrExpr("ctrl", "Shot", SK_POS_X_FROM) + ";\n" +
        "var x1=" + _skFxOrExpr("ctrl", "Shot", SK_POS_X_TO) + ";\n" +
        "var y0=" + _skFxOrExpr("ctrl", "Shot", SK_POS_Y_FROM) + ";\n" +
        "var y1=" + _skFxOrExpr("ctrl", "Shot", SK_POS_Y_TO) + ";\n" +
        "var dur=thisComp.duration;\n" +
        "var x=dur>0?linear(time,0,dur,x0,x1):x0;\n" +
        "var y=dur>0?linear(time,0,dur,y0,y1):y0;\n" +
        "[aim[0]+x,aim[1]+y" + z + "];";
}

function _skLinkRoot(master, layer) {
    return "comp(\"" + _skExprStr(master.name) + "\").layer(\"" + _skExprStr(layer.name) + "\")";
}

function _skLinkTag(master, layer) {
    return "SKLINK|" + master.id + "|" + layer.id;
}

function _skFindLink(comp, tag) {
    var i, ly;
    for (i = 1; i <= comp.numLayers; i++) {
        try { ly = comp.layer(i); } catch (e) { continue; }
        try { if (String(ly.comment) === tag) return ly; } catch (eC) {}
    }
    return null;
}

function _skIsLeaf(prop) {
    try {
        if (typeof PropertyType !== "undefined" && prop.propertyType === PropertyType.PROPERTY) return true;
    } catch (e) {}
    var n = 0;
    try { n = prop.numProperties; } catch (e2) { return false; }
    return !(n > 0);
}

function _skLinkGroup(srcGroup, dstGroup, exprBase) {
    var n = 0;
    var i, sp, dp, name, next, linked;
    try { n = srcGroup.numProperties; } catch (e) { return 0; }
    linked = 0;
    for (i = 1; i <= n; i++) {
        try { sp = srcGroup.property(i); } catch (eS) { continue; }
        try { dp = dstGroup.property(i); } catch (eD) { dp = null; }
        if (!sp || !dp) continue;
        try { name = String(sp.name || ""); } catch (eN) { name = ""; }
        if (!name) continue;
        next = exprBase + "(\"" + _skExprStr(name) + "\")";
        try { dp.enabled = sp.enabled; } catch (eEn) {}
        if (_skIsLeaf(sp)) {
            try {
                dp.expression = next;
                try { dp.expressionEnabled = true; } catch (eOn) {}
                linked++;
            } catch (eSet) {}
        } else {
            linked += _skLinkGroup(sp, dp, next);
        }
    }
    return linked;
}

function _skLinkEffects(copy, source, root) {
    var srcFx = null;
    var dstFx = null;
    try { srcFx = source.property("ADBE Effect Parade"); } catch (e) {}
    try { dstFx = copy.property("ADBE Effect Parade"); } catch (e2) {}
    if (!srcFx || !dstFx) return 0;
    return _skLinkGroup(srcFx, dstFx, root + ".effect");
}

function _skLinkMasks(copy, source, root) {
    var src = null;
    var dst = null;
    var n = 0;
    var i, sm, dm, name, mi, linked, pair, prop;
    var map = [
        ["ADBE Mask Shape", ".maskPath"],
        ["ADBE Mask Feather", ".maskFeather"],
        ["ADBE Mask Opacity", ".maskOpacity"],
        ["ADBE Mask Offset", ".maskExpansion"]
    ];
    try { src = source.property("ADBE Mask Parade"); } catch (e) {}
    try { dst = copy.property("ADBE Mask Parade"); } catch (e2) {}
    if (!src || !dst) return 0;
    try { n = src.numProperties; } catch (eN) { return 0; }
    linked = 0;
    for (i = 1; i <= n; i++) {
        try { sm = src.property(i); } catch (eS) { continue; }
        try { dm = dst.property(i); } catch (eD) { continue; }
        if (!sm || !dm) continue;
        try { name = String(sm.name || ""); } catch (eNm) { name = ""; }
        if (!name) continue;
        try { dm.enabled = sm.enabled; } catch (eEn) {}
        try { dm.inverted = sm.inverted; } catch (eInv) {}
        try { dm.maskMode = sm.maskMode; } catch (eMode) {}
        for (mi = 0; mi < map.length; mi++) {
            pair = map[mi];
            try { prop = dm.property(pair[0]); } catch (eP) { prop = null; }
            if (!prop) continue;
            try {
                prop.expression = root + ".mask(\"" + _skExprStr(name) + "\")" + pair[1];
                try { prop.expressionEnabled = true; } catch (eOn) {}
                linked++;
            } catch (eSet) {}
        }
    }
    return linked;
}

function _skLinkCopy(copy, master, source) {
    var root = _skLinkRoot(master, source);
    var is3 = false;
    var linked = 0;
    try { is3 = !!source.threeDLayer; } catch (e3) {}
    if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Anchor Point", root + ".transform.anchorPoint")) linked++;
    if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Position", root + ".transform.position")) linked++;
    if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Scale", root + ".transform.scale")) linked++;
    if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Opacity", root + ".transform.opacity")) linked++;
    if (is3) {
        if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Orientation", root + ".transform.orientation")) linked++;
        if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Rotate X", root + ".transform.xRotation")) linked++;
        if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Rotate Y", root + ".transform.yRotation")) linked++;
        if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Rotate Z", root + ".transform.zRotation")) linked++;
    } else if (_skSetExpr(copy, "ADBE Transform Group", "ADBE Rotate Z", root + ".transform.rotation")) {
        linked++;
    }
    if (_skSetExpr(copy, "ADBE Text Properties", "ADBE Text Document", root + ".text.sourceText")) linked++;
    linked += _skLinkEffects(copy, source, root);
    linked += _skLinkMasks(copy, source, root);
    try { copy.comment = _skLinkTag(master, source); } catch (eC) {}
    _skMirrorLayer(copy, source);
    return linked > 0;
}

function _skMirrorLayer(copy, source) {
    var keys = [
        "enabled", "solo", "shy", "blendingMode", "autoOrient",
        "threeDLayer", "adjustmentLayer", "guideLayer", "motionBlur", "frameBlending",
        "collapseTransformation", "quality", "samplingQuality", "effectsActive",
        "audioEnabled", "label", "stretch", "startTime", "inPoint", "outPoint",
        "preserveTransparency"
    ];
    var i;
    for (i = 0; i < keys.length; i++) {
        try { copy[keys[i]] = source[keys[i]]; } catch (e) {}
    }
}

function _skSameItem(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    try { return a.id === b.id; } catch (e) { return false; }
}

function _skRemoveTagged(comp, tag) {
    var n = 0;
    var i, ly;
    for (i = comp.numLayers; i >= 1; i--) {
        try { ly = comp.layer(i); } catch (e) { continue; }
        try {
            if (String(ly.comment) !== tag) continue;
        } catch (eC) { continue; }
        try { if (ly.locked) ly.locked = false; } catch (eLk) {}
        try { ly.remove(); n++; } catch (eRm) {}
    }
    return n;
}

function _skRemoveCopies(comp, source, tag) {
    var n = _skRemoveTagged(comp, tag);
    var name = "";
    var sourceZoom = _skIsZoomLayer(source);
    var i, ly, comment;
    try { name = String(source.name); } catch (e) { return n; }
    if (!name) return n;
    for (i = comp.numLayers; i >= 1; i--) {
        try { ly = comp.layer(i); } catch (eL) { continue; }
        try { if (String(ly.name) !== name) continue; } catch (eN) { continue; }
        if (_skIsZoomLayer(ly) !== sourceZoom) continue;
        try { comment = String(ly.comment || ""); } catch (eC) { comment = ""; }
        if (comment.length >= 7 && comment.substring(0, 7) === "SKLINK|" && comment !== tag) continue;
        try { if (ly.locked) ly.locked = false; } catch (eLk) {}
        try { ly.remove(); n++; } catch (eRm) {}
    }
    return n;
}

function _skStripParade(layer, match) {
    var g = null;
    var i;
    try { g = layer.property(match); } catch (e) { g = null; }
    if (!g) return;
    try {
        for (i = g.numProperties; i >= 1; i--) {
            try { g.property(i).remove(); } catch (eRm) {}
        }
    } catch (eN) {}
}

function _skClearExprProp(prop) {
    if (!prop) return;
    try { prop.expression = ""; } catch (e) {}
    try { prop.expressionEnabled = false; } catch (e2) {}
}

function _skClearPicture(layer) {
    var prop = _skLayerScaleProp(layer);
    var posProp = _skLayerVecProp(layer, "ADBE Position");
    var ancProp = _skLayerVecProp(layer, "ADBE Anchor Point");
    var base = null;
    var posBase = null;
    var ancBase = null;
    var t = null;
    var names, i, p, normal;
    try { base = _skZoomBaseFromExpr(prop && prop.expression); } catch (eB) { base = null; }
    try { posBase = _skZoomBaseFromExpr(posProp && posProp.expression); } catch (ePos) { posBase = null; }
    try { ancBase = _skZoomBaseFromExpr(ancProp && ancProp.expression); } catch (eAnc) { ancBase = null; }
    return _skWithUnlocked(layer, function () {
        _skStripParade(layer, "ADBE Effect Parade");
        _skStripParade(layer, "ADBE Mask Parade");
        _skStripParade(layer, "ADBE Layer Styles");
        try { t = layer.property("ADBE Transform Group"); } catch (eT) { t = null; }
        names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Opacity", "ADBE Rotate Z", "ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y"];
        if (t) {
            for (i = 0; i < names.length; i++) {
                try { p = t.property(names[i]); } catch (eP) { p = null; }
                _skClearExprProp(p);
            }
        }
        if (base && prop) {
            try { prop.setValue(base); } catch (eSet) {}
        }
        if (posBase && posProp) {
            try { posProp.setValue(posBase); } catch (ePosSet) {}
        }
        if (ancBase && ancProp) {
            try { ancProp.setValue(ancBase); } catch (eAncSet) {}
        }
        try {
            p = t ? t.property("ADBE Opacity") : null;
            if (p && p.setValue) p.setValue(100);
        } catch (eOp) {}
        try {
            normal = null;
            if (typeof BlendingMode !== "undefined") normal = BlendingMode.NORMAL;
            if (normal !== null && normal !== undefined) layer.blendingMode = normal;
        } catch (eBl) {}
        try { layer.enabled = true; } catch (eEn) {}
        try { layer.effectsActive = true; } catch (eFx) {}
        return true;
    });
}

function _skLayerIds(comp) {
    var seen = {};
    var i, ly;
    try {
        for (i = 1; i <= comp.numLayers; i++) {
            try { ly = comp.layer(i); } catch (eL) { continue; }
            try { seen[ly.id] = true; } catch (eId) {}
        }
    } catch (e) {}
    return seen;
}

function _skLayerFromCopy(target, source, seen) {
    var name = "";
    var i, ly, id;
    try { name = String(source.name); } catch (e) { name = ""; }
    try {
        for (i = 1; i <= target.numLayers; i++) {
            try { ly = target.layer(i); } catch (eL) { continue; }
            try { id = ly.id; } catch (eId) { id = null; }
            if (id !== null && id !== undefined && seen[id]) continue;
            try {
                if (!name || String(ly.name) === name) return ly;
            } catch (eN) {}
        }
    } catch (eWalk) {}
    return null;
}

function _skRemoveLooseCopies(comp, source) {
    var name = "";
    var srcComment = "";
    var i, ly, comment;
    try { name = String(source.name); } catch (e) { return; }
    try { srcComment = String(source.comment || ""); } catch (e2) {}
    for (i = comp.numLayers; i >= 1; i--) {
        try { ly = comp.layer(i); } catch (eL) { continue; }
        try { if (String(ly.name) !== name) continue; } catch (eN) { continue; }
        try { comment = String(ly.comment || ""); } catch (eC) { comment = ""; }
        if (comment.length >= 7 && comment.substring(0, 7) === "SKLINK|") continue;
        if (comment !== "" && comment !== srcComment) continue;
        try { if (ly.locked) ly.locked = false; } catch (eLk) {}
        try { ly.remove(); } catch (eRm) {}
    }
}

function _skFreshCopy(layer, target, existing) {
    var at = 0;
    var removed = !existing;
    var locked = false;
    var copy = null;
    var seen = null;
    if (existing) {
        try { at = Number(existing.index) || 0; } catch (eAt) {}
        try {
            existing.remove();
            removed = true;
        } catch (eRm) {
            removed = false;
            copy = existing;
        }
    }
    if (!removed) return copy;
    try { locked = !!layer.locked; if (locked) layer.locked = false; } catch (eLk) {}
    seen = _skLayerIds(target);
    try { copy = layer.copyToComp(target); } catch (eCp) { copy = null; }
    try { if (locked) layer.locked = true; } catch (eBack) {}
    if (!copy) copy = _skLayerFromCopy(target, layer, seen);
    if (!copy) return null;
    try { if (copy.locked) copy.locked = false; } catch (eUn) {}
    if (at > 1) {
        var guard = 0;
        var cur, other, comp;
        try { comp = copy.containingComp; } catch (eComp) { comp = target; }
        while (guard < 80) {
            guard++;
            try { cur = copy.index; } catch (eI) { break; }
            if (!(cur > 0) || cur === at) break;
            try {
                if (cur > at) {
                    other = comp.layer(cur - 1);
                    if (!other || !copy.moveBefore) break;
                    copy.moveBefore(other);
                } else {
                    other = comp.layer(cur + 1);
                    if (!other || !copy.moveAfter) break;
                    copy.moveAfter(other);
                }
            } catch (eMove) { break; }
        }
    }
    return copy;
}

function _skProjectCompsExcept(master, includeMaster) {
    var comps = _compsFromProjectSelection();
    var out = [];
    var i;
    for (i = 0; i < comps.length; i++) {
        if (!includeMaster && master && comps[i] === master) continue;
        out.push(comps[i]);
    }
    return out;
}

function _skIsNumberedCompName(name) {
    return _skBatchKey(name) !== null;
}

function _skCompsInBatch(master) {
    var key = master ? _skBatchKey(master.name) : null;
    var out = [];
    var total = 0;
    var i, it;
    if (key === null) return out;
    try { total = app.project.numItems; } catch (eN) { return out; }
    for (i = 1; i <= total; i++) {
        try { it = app.project.item(i); } catch (eIt) { continue; }
        if (!it || !(it instanceof CompItem) || it === master) continue;
        try { if (it.id === master.id) continue; } catch (eId) {}
        if (_skBatchKey(it.name) === key) out.push(it);
    }
    return out;
}

function _skWholeBatch(master) {
    return _skMergeComps([master], _skSendTargets(master));
}

function _skSendTargets(master) {
    var key = _skBatchKey(master.name);
    var mates;
    if (key === null) return _skProjectCompsExcept(master, false);
    mates = _skCompsInBatch(master);
    if (!mates.length) mates = _skSiblingNumberedComps(master);
    return mates;
}

function _skSiblingNumberedComps(master) {
    var out = [];
    var folder = null;
    var key = null;
    var i, it;
    if (!master) return out;
    key = _skBatchKey(master.name);
    if (key === null) return out;
    try { folder = master.parentFolder; } catch (e) { folder = null; }
    if (!folder) return out;
    try {
        for (i = 1; i <= folder.numItems; i++) {
            try { it = folder.item(i); } catch (eIt) { continue; }
            if (!it || !(it instanceof CompItem) || it === master) continue;
            if (_skBatchKey(it.name) === key) out.push(it);
        }
    } catch (eFolder) {}
    return out;
}

function _skMergeComps(list, extra) {
    var seen = {};
    var out = [];
    var i, id;
    function add(c) {
        if (!c) return;
        try { id = c.id; } catch (e) { id = null; }
        if (id !== null && id !== undefined) {
            if (seen[id]) return;
            seen[id] = true;
        }
        out.push(c);
    }
    for (i = 0; i < list.length; i++) add(list[i]);
    for (i = 0; i < extra.length; i++) add(extra[i]);
    return out;
}

function _skBatchComps(master) {
    var comps = _skProjectCompsExcept(master, true);
    if (!comps.length) comps = [master];
    comps = _skFilterBatch(master, comps);
    if (!comps.length) comps = [master];
    if (comps.length < 2) comps = _skMergeComps(comps, _skSiblingNumberedComps(master));
    return comps;
}

function swissZoomComps(fromPct, toPct) {
    var undo = false;
    try {
        var master = _skActiveComp();
        var fromN = Number(fromPct);
        var toN = Number(toPct);
        var comps, ctrl, i, c, n, ly, prop, base, expr, rotProp, rotBase, rotExpr, posProp, posBase, posExpr, ancProp, ancBase, ancExpr, linked, touched, failed, did, outFrom, outTo;
        if (!master) return '{"ok":false,"error":"Open the comp that should hold the controls"}';
        if (isNaN(fromN) || isNaN(toN)) return '{"ok":false,"error":"Enter both zoom percents"}';
        comps = _skBatchComps(master);
        var foundPic = 0;
        for (i = 0; i < comps.length; i++) {
            c = comps[i];
            try { n = c.numLayers; } catch (eCount) { n = 0; }
            for (var pi = 1; pi <= n; pi++) {
                try { if (_skIsZoomLayer(c.layer(pi))) foundPic++; } catch (ePic) {}
            }
        }
        if (!foundPic) return '{"ok":false,"error":"No pictures in the selected comps"}';
        app.beginUndoGroup("ZwissKnife — Transform");
        undo = true;
        for (i = 0; i < comps.length; i++) {
            if (comps[i] !== master) _skRemoveCtrl(comps[i]);
        }
        ctrl = _skEnsureCtrl(master, fromN, toN);
        if (!ctrl) {
            app.endUndoGroup();
            return '{"ok":false,"error":"Could not add controls"}';
        }
        _skMarkCtrlComp(master);
        linked = 0;
        touched = 0;
        failed = 0;
        for (i = 0; i < comps.length; i++) {
            c = comps[i];
            did = 0;
            try { n = c.numLayers; } catch (eN) { n = 0; }
            for (var li = 1; li <= n; li++) {
                try { ly = c.layer(li); } catch (eL) { continue; }
                if (!_skIsZoomLayer(ly)) continue;
                prop = _skLayerScaleProp(ly);
                if (!prop) { failed++; continue; }
                base = null;
                try { base = _skZoomBaseFromExpr(prop.expression); } catch (eEx) { base = null; }
                if (!base) base = _skScaleNumbers(prop);
                if (!base) { failed++; continue; }
                expr = _skZoomExpr(master.name, ctrl.name, base);
                rotProp = _skLayerRotProp(ly);
                rotBase = null;
                try { rotBase = _skRotBaseFromExpr(rotProp && rotProp.expression); } catch (eRot) { rotBase = null; }
                if (rotBase === null && rotProp) rotBase = _skRotNumber(rotProp);
                if (rotBase === null) rotBase = 0;
                rotExpr = _skRotExpr(master.name, ctrl.name, rotBase);
                posProp = _skLayerVecProp(ly, "ADBE Position");
                posBase = null;
                try { posBase = _skZoomBaseFromExpr(posProp && posProp.expression); } catch (ePos) { posBase = null; }
                if (!posBase && posProp) posBase = _skScaleNumbers(posProp);
                posExpr = posBase ? _skPosExpr(master.name, ctrl.name, posBase) : "";
                ancProp = _skLayerVecProp(ly, "ADBE Anchor Point");
                ancBase = null;
                try { ancBase = _skZoomBaseFromExpr(ancProp && ancProp.expression); } catch (eAnc) { ancBase = null; }
                if (!ancBase && ancProp) ancBase = _skScaleNumbers(ancProp);
                ancExpr = ancBase ? _skAnchorExpr(master.name, ctrl.name, ancBase, base, rotBase, posBase) : "";
                if (_skWithUnlocked(ly, function () {
                    var scaleOk = false;
                    try {
                        prop.expression = expr;
                        try { prop.expressionEnabled = true; } catch (eOn) {}
                        scaleOk = true;
                    } catch (eSet) { scaleOk = false; }
                    if (rotProp) {
                        try {
                            rotProp.expression = rotExpr;
                            try { rotProp.expressionEnabled = true; } catch (eOn2) {}
                        } catch (eRotSet) {}
                    }
                    if (posProp && posExpr) {
                        try {
                            posProp.expression = posExpr;
                            try { posProp.expressionEnabled = true; } catch (eOn3) {}
                        } catch (ePosSet) {}
                    }
                    if (ancProp && ancExpr) {
                        try {
                            ancProp.expression = ancExpr;
                            try { ancProp.expressionEnabled = true; } catch (eOn4) {}
                        } catch (eAncSet) {}
                    }
                    return scaleOk;
                })) {
                    linked++;
                    did++;
                } else {
                    failed++;
                }
            }
            if (did) touched++;
        }
        app.endUndoGroup();
        undo = false;
        if (!linked) return '{"ok":false,"error":"No pictures in the selected comps"}';
        outFrom = _skSliderNumber(ctrl, SK_ZOOM_FROM);
        outTo = _skSliderNumber(ctrl, SK_ZOOM_TO);
        if (outFrom === null) outFrom = fromN;
        if (outTo === null) outTo = toN;
        return '{"ok":true,"comps":' + touched +
            ',"layers":' + linked +
            ',"failed":' + failed +
            ',"from":' + outFrom +
            ',"to":' + outTo +
            ',"master":' + _skEnc(master.name) + '}';
    } catch (e) {
        if (undo) { try { app.endUndoGroup(); } catch (e2) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function _skOrderCopies(layers) {
    var i, prev, ly;
    prev = null;
    for (i = 0; i < layers.length; i++) {
        ly = layers[i];
        if (!ly) continue;
        try { if (ly.locked) ly.locked = false; } catch (eLk) {}
        if (prev) {
            try {
                if (Number(ly.index) !== Number(prev.index) + 1 && ly.moveAfter) ly.moveAfter(prev);
            } catch (eMv) {}
        }
        prev = ly;
    }
}

function _skLayerParent(layer) {
    try { return layer.parent || null; } catch (e) { return null; }
}

function _skSameParent(layer, parent) {
    var cur = _skLayerParent(layer);
    if (!parent) return !cur;
    return _skSameItem(cur, parent);
}

function _skIsPlaced(layer, placed) {
    var i;
    for (i = 0; i < placed.length; i++) {
        if (placed[i] && _skSameItem(placed[i], layer)) return true;
    }
    return false;
}

function _skSetParent(copy, parent) {
    var t = null;
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Opacity", "ADBE Rotate Z", "ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y"];
    var saved = [];
    var i, p, item;
    if (!copy || _skSameParent(copy, parent)) return;
    try { if (copy.locked) copy.locked = false; } catch (eLk) {}
    try { t = copy.property("ADBE Transform Group"); } catch (eT) { t = null; }
    if (t) {
        for (i = 0; i < names.length; i++) {
            try { p = t.property(names[i]); } catch (eP) { p = null; }
            if (!p) continue;
            try {
                if (!p.expression) continue;
                saved.push({ prop: p, expr: p.expression, on: p.expressionEnabled !== false });
                try { p.expressionEnabled = false; } catch (eOff) {}
                p.expression = "";
            } catch (eSv) {}
        }
    }
    try { copy.parent = parent || null; } catch (eSet) {}
    for (i = 0; i < saved.length; i++) {
        item = saved[i];
        try {
            item.prop.expression = item.expr;
            try { item.prop.expressionEnabled = item.on; } catch (eOn) {}
        } catch (eBack) {}
    }
}

function _skLayerInTarget(target, sourceLayer, sources, placed) {
    var i, ly, name, namedOther, pics;
    if (!sourceLayer || _skIsCtrl(sourceLayer)) return null;
    for (i = 0; i < sources.length; i++) {
        if (_skSameItem(sources[i], sourceLayer)) return placed[i] || null;
    }
    name = "";
    try { name = String(sourceLayer.name); } catch (eNm) { name = ""; }
    namedOther = null;
    if (name) {
        for (i = 1; i <= target.numLayers; i++) {
            try { ly = target.layer(i); } catch (eL) { continue; }
            if (_skIsPlaced(ly, placed)) continue;
            try { if (String(ly.name) !== name) continue; } catch (eN) { continue; }
            if (_skIsZoomLayer(ly)) return ly;
            if (!namedOther) namedOther = ly;
        }
    }
    if (namedOther) return namedOther;
    if (!_skIsZoomLayer(sourceLayer)) return null;
    pics = [];
    for (i = 1; i <= target.numLayers; i++) {
        try { ly = target.layer(i); } catch (eL2) { continue; }
        if (_skIsPlaced(ly, placed)) continue;
        if (_skIsZoomLayer(ly)) pics.push(ly);
    }
    if (pics.length === 1) return pics[0];
    return null;
}

function _skApplyParents(target, sources, placed) {
    var s, layer, copy, parent, dest;
    for (s = 0; s < sources.length; s++) {
        layer = sources[s];
        copy = placed[s];
        if (!layer || !copy) continue;
        parent = _skLayerParent(layer);
        if (!parent) {
            _skSetParent(copy, null);
            continue;
        }
        dest = _skLayerInTarget(target, parent, sources, placed);
        if (!dest || _skSameItem(dest, copy)) continue;
        _skSetParent(copy, dest);
    }
}

function _skTrackMatteType(layer) {
    try { return layer.trackMatteType; } catch (e) { return null; }
}

function _skNoMatteType(type) {
    if (type === null || type === undefined) return true;
    try {
        if (typeof TrackMatteType !== "undefined" && type === TrackMatteType.NO_TRACK_MATTE) return true;
    } catch (e) {}
    return type === 5011;
}

function _skMatteTypeOrAlpha(type) {
    if (!_skNoMatteType(type)) return type;
    try {
        if (typeof TrackMatteType !== "undefined") return TrackMatteType.ALPHA;
    } catch (e) {}
    return 5012;
}

function _skHasTrackMatte(layer) {
    var type;
    try { if (layer.hasTrackMatte) return true; } catch (e) {}
    type = _skTrackMatteType(layer);
    if (type === null || type === undefined) return false;
    return !_skNoMatteType(type);
}

function _skTrackMatteLayer(layer) {
    var matte = null;
    var comp = null;
    var idx = 0;
    try {
        matte = layer.trackMatteLayer;
    } catch (eRead) {
        if (!_skHasTrackMatte(layer)) return null;
        try { comp = layer.containingComp; } catch (eC) { return null; }
        try { idx = Number(layer.index) || 0; } catch (eI) { return null; }
        if (!comp || idx < 2) return null;
        try { return comp.layer(idx - 1) || null; } catch (eL) { return null; }
    }
    return matte || null;
}

function _skSameMatte(layer, matte, type) {
    var cur = _skTrackMatteLayer(layer);
    if (!matte) return !cur;
    if (!_skSameItem(cur, matte)) return false;
    return _skTrackMatteType(layer) === _skMatteTypeOrAlpha(type);
}

function _skSetTrackMatte(copy, matte, type) {
    var useType;
    if (!copy || _skSameMatte(copy, matte, type)) return;
    try { if (copy.locked) copy.locked = false; } catch (eLk) {}
    if (matte) {
        try { if (matte.locked) matte.locked = false; } catch (eMk) {}
        useType = _skMatteTypeOrAlpha(type);
        try {
            if (copy.setTrackMatte) {
                copy.setTrackMatte(matte, useType);
                return;
            }
        } catch (eSet) {}
        try {
            if (matte.moveBefore && Number(matte.index) !== Number(copy.index) - 1) matte.moveBefore(copy);
        } catch (eMv) {}
        try { copy.trackMatteType = useType; } catch (eType) {}
        return;
    }
    try {
        if (copy.removeTrackMatte) {
            copy.removeTrackMatte();
            return;
        }
    } catch (eRm) {}
    try {
        if (typeof TrackMatteType !== "undefined") copy.trackMatteType = TrackMatteType.NO_TRACK_MATTE;
        else copy.trackMatteType = 5011;
    } catch (eNone) {}
}

function _skApplyTrackMattes(target, sources, placed) {
    var s, layer, copy, matte, dest, type;
    for (s = 0; s < sources.length; s++) {
        layer = sources[s];
        copy = placed[s];
        if (!layer || !copy) continue;
        matte = _skTrackMatteLayer(layer);
        type = _skTrackMatteType(layer);
        if (!matte) {
            _skSetTrackMatte(copy, null, type);
            continue;
        }
        dest = _skLayerInTarget(target, matte, sources, placed);
        if (!dest || _skSameItem(dest, copy)) continue;
        _skSetTrackMatte(copy, dest, type);
    }
}

function _skSourceSlot(layer, sources) {
    var s;
    for (s = 0; s < sources.length; s++) {
        if (_skSameItem(sources[s], layer)) return s;
    }
    return -1;
}

function _skApplyHostMattes(target, master, sources, placed) {
    var n = 0;
    var i, ly, slot, matte, dest, matteCopy, current;
    try { n = master.numLayers; } catch (eN) { return; }
    for (i = 1; i <= n; i++) {
        try { ly = master.layer(i); } catch (eL) { continue; }
        if (!ly || _skIsCtrl(ly)) continue;
        slot = _skSourceSlot(ly, sources);
        if (slot >= 0) continue;
        matte = _skTrackMatteLayer(ly);
        dest = _skLayerInTarget(target, ly, sources, placed);
        if (!dest) continue;
        if (matte) {
            slot = _skSourceSlot(matte, sources);
            if (slot < 0) continue;
            matteCopy = placed[slot];
            if (!matteCopy || _skSameItem(dest, matteCopy)) continue;
            _skSetTrackMatte(dest, matteCopy, _skTrackMatteType(ly));
            continue;
        }
        current = _skTrackMatteLayer(dest);
        if (current && _skIsPlaced(current, placed)) _skSetTrackMatte(dest, null, null);
    }
}

function swissSendLayers() {
    var undo = false;
    try {
        var master = _skActiveComp();
        var raw, sources, targets, i, s, layer, copy, tag, existing, sent, touched, failed, did, names, placed;
        if (!master) return '{"ok":false,"error":"Open the comp that should hold the controls"}';
        raw = [];
        try { raw = master.selectedLayers || []; } catch (eSel) { raw = []; }
        sources = [];
        for (i = 0; i < raw.length; i++) {
            if (raw[i] && !_skIsCtrl(raw[i])) sources.push(raw[i]);
        }
        if (!sources.length) {
            return '{"ok":false,"error":"Select layers in the open comp"}';
        }
        sources.sort(function (a, b) {
            var ai = 0;
            var bi = 0;
            try { ai = Number(a.index) || 0; } catch (eA) {}
            try { bi = Number(b.index) || 0; } catch (eB) {}
            return ai - bi;
        });
        targets = _skSendTargets(master);
        if (!targets.length) {
            if (_skBatchKey(master.name) === null) {
                return '{"ok":false,"error":"Select the comps that should receive it, in the Project panel"}';
            }
            return '{"ok":false,"error":"No other comps in this batch"}';
        }
        names = [];
        for (i = 0; i < sources.length; i++) {
            try { names.push(String(sources[i].name)); } catch (eNm) {}
        }
        app.beginUndoGroup("ZwissKnife — Send");
        undo = true;
        _skMarkCtrlComp(master);
        sent = 0;
        touched = 0;
        failed = 0;
        for (i = 0; i < targets.length; i++) {
            did = 0;
            placed = [];
            for (s = 0; s < sources.length; s++) {
                layer = sources[s];
                tag = _skLinkTag(master, layer);
                _skRemoveLooseCopies(targets[i], layer);
                existing = _skFindLink(targets[i], tag);
                if (existing) copy = existing;
                else copy = _skFreshCopy(layer, targets[i], null);
                if (!copy) { failed++; placed.push(null); continue; }
                if (_skLinkCopy(copy, master, layer)) {
                    sent++;
                    did++;
                } else {
                    failed++;
                }
                placed.push(copy);
            }
            _skOrderCopies(placed);
            _skApplyParents(targets[i], sources, placed);
            _skApplyTrackMattes(targets[i], sources, placed);
            _skApplyHostMattes(targets[i], master, sources, placed);
            if (did) touched++;
        }
        app.endUndoGroup();
        undo = false;
        if (!touched) return '{"ok":false,"error":"Could not send those layers"}';
        return '{"ok":true,"comps":' + touched +
            ',"layers":' + sources.length +
            ',"sent":' + sent +
            ',"failed":' + failed +
            ',"name":' + _skEnc(names.length === 1 ? names[0] : "") +
            ',"master":' + _skEnc(master.name) + '}';
    } catch (e) {
        if (undo) { try { app.endUndoGroup(); } catch (e2) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissRemoveLayers() {
    var undo = false;
    try {
        var master = _skActiveComp();
        var raw, sources, comps, i, s, layer, tag, tags, names, removed, touched, did, nHit;
        if (!master) return '{"ok":false,"error":"Open the comp that should hold the controls"}';
        raw = [];
        try { raw = master.selectedLayers || []; } catch (eSel) { raw = []; }
        sources = [];
        for (i = 0; i < raw.length; i++) {
            if (raw[i] && !_skIsCtrl(raw[i])) sources.push(raw[i]);
        }
        if (!sources.length) return '{"ok":false,"error":"Select layers in the open comp"}';
        sources.sort(function (a, b) {
            var ai = 0;
            var bi = 0;
            try { ai = Number(a.index) || 0; } catch (eA) {}
            try { bi = Number(b.index) || 0; } catch (eB) {}
            return bi - ai;
        });
        comps = _skWholeBatch(master);
        names = [];
        tags = [];
        for (i = 0; i < sources.length; i++) {
            try { names.push(String(sources[i].name)); } catch (eNm) {}
            tags.push(_skLinkTag(master, sources[i]));
        }
        app.beginUndoGroup("ZwissKnife — Remove");
        undo = true;
        removed = 0;
        touched = 0;
        for (i = 0; i < comps.length; i++) {
            did = 0;
            for (s = 0; s < sources.length; s++) {
                layer = sources[s];
                tag = tags[s];
                if (_skSameItem(comps[i], master)) {
                    try { if (layer.locked) layer.locked = false; } catch (eLk) {}
                    try { layer.remove(); did++; removed++; } catch (eRm) {}
                } else {
                    nHit = _skRemoveCopies(comps[i], layer, tag);
                    did += nHit;
                    removed += nHit;
                }
            }
            if (did) touched++;
        }
        app.endUndoGroup();
        undo = false;
        if (!removed) return '{"ok":false,"error":"Could not remove those layers"}';
        return '{"ok":true,"comps":' + touched +
            ',"layers":' + sources.length +
            ',"removed":' + removed +
            ',"name":' + _skEnc(names.length === 1 ? names[0] : "") + '}';
    } catch (e) {
        if (undo) { try { app.endUndoGroup(); } catch (e2) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissClearPictures() {
    var undo = false;
    try {
        var master = _skActiveComp();
        var comps, i, n, li, ly, cleaned, touched, did;
        if (!master) return '{"ok":false,"error":"Open the comp that should hold the controls"}';
        comps = _skWholeBatch(master);
        app.beginUndoGroup("ZwissKnife — Clear");
        undo = true;
        cleaned = 0;
        touched = 0;
        for (i = 0; i < comps.length; i++) {
            did = 0;
            try { n = comps[i].numLayers; } catch (eN) { n = 0; }
            for (li = n; li >= 1; li--) {
                try { ly = comps[i].layer(li); } catch (eL) { continue; }
                if (_skIsZoomLayer(ly)) {
                    if (_skClearPicture(ly)) {
                        cleaned++;
                        did++;
                    }
                    continue;
                }
                try { if (ly.locked) ly.locked = false; } catch (eLk) {}
                try { ly.remove(); did++; } catch (eRm) {}
            }
            if (did) touched++;
        }
        app.endUndoGroup();
        undo = false;
        if (!cleaned) return '{"ok":false,"error":"No pictures in this batch"}';
        return '{"ok":true,"comps":' + touched + ',"layers":' + cleaned + '}';
    } catch (e) {
        if (undo) { try { app.endUndoGroup(); } catch (e2) {} }
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}

function swissCollectFiles() {
    try {
        if (!app.project) return '{"ok":false,"error":"No project"}';
        var id = 0;
        var names = ["Collect Files...", "Collect Files", "Собрать файлы...", "Собрать файлы"];
        var i;
        for (i = 0; i < names.length; i++) {
            try {
                id = app.findMenuCommandId(names[i]);
                if (id) break;
            } catch (eName) {}
        }
        if (!id) id = 2482;
        app.executeCommand(id);
        return '{"ok":true}';
    } catch (e) {
        return '{"ok":false,"error":' + _skEnc(String(e)) + '}';
    }
}


(function () {
    if (typeof $ === "undefined" || !$.fileName) return;
    var here = new File($.fileName);
    var dir = here.parent.fsName;
    var names = [
        "compact.jsx",
        "tools.jsx",
        "camrig.jsx",
        "kit.jsx",
        "anim.jsx",
        "bounce.jsx",
        "text.jsx",
        "objects.jsx",
        "stroke.jsx",
        "extrude.jsx",
        "card.jsx",
        "loop.jsx",
        "grid.jsx",
        "wiggle-host.jsx",
        "spring.jsx",
        "markers-host.jsx",
        "rail.jsx",
        "tween.jsx",
        "fly.jsx",
        "zones.jsx"
    ];
    var i, file;
    for (i = 0; i < names.length; i++) {
        file = new File(dir + "/" + names[i]);
        if (file.exists) $.evalFile(file);
    }
})();
