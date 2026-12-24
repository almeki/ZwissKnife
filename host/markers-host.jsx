/* Marker Deck tab. */
/* Marker Deck — ExtendScript host (After Effects)
   Moves the marker nearest the time indicator on each selected layer.
   Other markers on those layers stay where they are.
   Layers are always read top to bottom. Order only picks which layer
   keeps its time. Forward steps later down the stack, Backward earlier. */

function markerDeckPing() {
    return '{"ok":true}';
}

function markerDeckList() {
    try {
        if (!app.project) return _msFail("Open a project.");
        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");
        var items = [];
        var from = "";
        var nested = false;
        var sel = comp.selectedLayers;
        var selN = sel ? sel.length : 0;
        var precomps = _msSelectedPrecomps(sel);
        var i;
        var seen = {};
        var key;
        var pending = 0;
        if (!precomps.length) {
            return '{"ok":true,"nested":false,"applied":false,"precomps":0,"sel":' + selN + ',"from":"","count":0,"items":[]}';
        }
        for (i = 0; i < precomps.length; i++) {
            if (!_msRemapApplied(precomps[i])) pending++;
        }
        var applied = pending === 0;
        if (precomps.length !== 1) {
            return '{"ok":true,"nested":true,"applied":' + (applied ? "true" : "false") + ',"precomps":' + precomps.length + ',"sel":' + selN + ',"from":"' + precomps.length + ' comps","count":0,"items":[]}';
        }
        nested = true;
        from = precomps[0].source.name;
        _msCollectMarkers(precomps[0].source.markerProperty, items, precomps[0].source.frameRate);
        for (i = 1; i <= precomps[0].source.numLayers; i++) {
            _msCollectMarkers(precomps[0].source.layer(i).property("Marker"), items, precomps[0].source.frameRate);
        }
        items.sort(function (a, b) { return a.time - b.time; });
        var unique = [];
        for (i = 0; i < items.length; i++) {
            key = items[i].name;
            if (seen[key]) continue;
            seen[key] = true;
            unique.push(items[i]);
        }
        items = unique;
        items.sort(function (a, b) { return a.time - b.time; });
        var maxN = 48;
        var n = items.length < maxN ? items.length : maxN;
        var parts = [];
        for (i = 0; i < n; i++) {
            parts.push('{"t":' + items[i].time + ',"f":' + items[i].frame + ',"n":"' + _msEsc(items[i].name) + '"}');
        }
        return '{"ok":true,"nested":' + (nested ? "true" : "false") + ',"applied":' + (applied ? "true" : "false") + ',"precomps":1,"sel":' + selN + ',"from":"' + _msEsc(from) + '","count":' + items.length + ',"items":[' + parts.join(",") + ']}';
    } catch (e) {
        return _msFail(e);
    }
}

function markerDeckWand() {
    var grouped = false;
    try {
        if (!app.project) return _msFail("Open a project.");
        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");
        var precomps = _msSelectedPrecomps(comp.selectedLayers);
        var todo = [];
        var skipped = 0;
        var i;
        var done = 0;
        var copied = 0;
        var createdAny = false;
        var one;
        if (!precomps.length) return _msFail("Select a precomposition.");
        for (i = 0; i < precomps.length; i++) {
            if (_msRemapApplied(precomps[i])) skipped++;
            else todo.push(precomps[i]);
        }
        if (!todo.length) {
            return '{"ok":true,"done":0,"skipped":' + skipped + ',"created":false,"copied":0}';
        }
        app.beginUndoGroup("Marker Deck: Remap");
        grouped = true;
        for (i = 0; i < todo.length; i++) {
            one = _msApplyWand(todo[i]);
            if (!one) continue;
            done++;
            copied += one.copied;
            if (one.created) createdAny = true;
        }
        if (!done) return _msFail("These layers cannot be time remapped.");
        return '{"ok":true,"done":' + done + ',"skipped":' + skipped + ',"created":' + (createdAny ? "true" : "false") + ',"copied":' + copied + '}';
    } catch (e) {
        return _msFail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function _msSelectedPrecomps(sel) {
    var out = [];
    var i;
    if (!sel) return out;
    for (i = 0; i < sel.length; i++) {
        if (sel[i].source && sel[i].source instanceof CompItem) out.push(sel[i]);
    }
    return out;
}

function _msApplyWand(layer) {
    var src = layer.source;
    var created = !_msFindLayer(src, "Control");
    var ctrl = _msEnsureControl(src);
    var copied = 0;
    var remap;
    layer.timeRemapEnabled = true;
    remap = layer.property("ADBE Time Remapping");
    if (!remap) return null;
    remap.expression = _msRemapExpr();
    try { remap.expressionEnabled = true; } catch (eOn) {}
    try { copied = _msHangMarkers(src, ctrl); } catch (eCopy) { copied = 0; }
    return { created: created, copied: copied };
}

function _msRemapApplied(layer) {
    var remap;
    var expr;
    try {
        if (!layer.timeRemapEnabled) return false;
        remap = layer.property("ADBE Time Remapping");
        if (!remap) return false;
        if (remap.expressionEnabled === false) return false;
        expr = String(remap.expression || "");
        if (!expr) return false;
    } catch (eApplied) {
        return false;
    }
    return expr.indexOf("layer('Control')") >= 0 || expr.indexOf('layer("Control")') >= 0;
}

function _msRemapExpr() {
    return "action = thisLayer.source.layer('Control');\n" +
        "\n" +
        "n = 0;\n" +
        "if (marker.numKeys > 0){\n" +
        "  n = marker.nearestKey(time).index;\n" +
        "  if (marker.key(n).time > time){\n" +
        "    n--;\n" +
        "  }\n" +
        "}\n" +
        "\n" +
        "if (n == 0){\n" +
        "  0\n" +
        "}else{\n" +
        "  m = marker.key(n);\n" +
        "  myComment = m.comment;\n" +
        "  t = time - m.time;\n" +
        "  try{\n" +
        "    actMarker = action.marker.key(myComment);\n" +
        "    if (action.marker.numKeys > actMarker.index){\n" +
        "      tMax = action.marker.key(actMarker.index + 1).time - actMarker.time;\n" +
        "    }else{\n" +
        "      tMax = action.outPoint - actMarker.time;\n" +
        "    }\n" +
        "    t = Math.min(t, tMax);\n" +
        "    actMarker.time + t;\n" +
        "  }catch (err){\n" +
        "    0\n" +
        "  }\n" +
        "}";
}

function _msFindLayer(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === name) return comp.layer(i);
    }
    return null;
}

function _msEnsureControl(comp) {
    var ctrl = _msFindLayer(comp, "Control");
    if (!ctrl) {
        ctrl = comp.layers.addNull();
        ctrl.name = "Control";
        ctrl.startTime = 0;
        ctrl.inPoint = 0;
        ctrl.outPoint = comp.duration;
    }
    try { ctrl.moveToBeginning(); } catch (eMove) {}
    return ctrl;
}

function _msHangMarkers(comp, ctrl) {
    var dest = ctrl.property("Marker");
    var copied = 0;
    var i;
    copied += _msCopyMarkers(comp.markerProperty, dest);
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i) === ctrl) continue;
        copied += _msCopyMarkers(comp.layer(i).property("Marker"), dest);
    }
    return copied;
}

function _msCopyMarkers(prop, dest) {
    var i;
    var k;
    var t;
    var name;
    var comment;
    var exists;
    var n = 0;
    if (!prop || !prop.numKeys) return 0;
    for (i = 1; i <= prop.numKeys; i++) {
        t = prop.keyTime(i);
        name = "";
        try { name = String(prop.keyValue(i).comment || ""); } catch (eName) { name = ""; }
        exists = false;
        for (k = 1; k <= dest.numKeys; k++) {
            if (Math.abs(dest.keyTime(k) - t) > 0.0005) continue;
            comment = "";
            try { comment = String(dest.keyValue(k).comment || ""); } catch (eComment) { comment = ""; }
            if (comment === name) exists = true;
        }
        if (exists) continue;
        dest.setValueAtTime(t, new MarkerValue(name));
        n++;
    }
    return n;
}

function _msCollectMarkers(prop, items, fps) {
    var i;
    var name;
    var sourceTime;
    if (!prop || !prop.numKeys) return;
    for (i = 1; i <= prop.numKeys; i++) {
        name = "";
        try { name = String(prop.keyValue(i).comment || ""); } catch (eName) { name = ""; }
        sourceTime = prop.keyTime(i);
        items.push({
            time: sourceTime,
            frame: Math.round(sourceTime * fps),
            name: name
        });
    }
}

function markerDeckRun(spec) {
    var grouped = false;
    try {
        var req = _msParse(spec);
        if (!req) return _msFail("Bad request");
        if (!app.project) return _msFail("Open a project.");

        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");

        var sel = comp.selectedLayers;
        if (!sel || sel.length === 0) return _msFail("Select layers with markers.");
        if (isNaN(req.frames) || req.frames === 0) return _msFail("Frames must be non-zero.");

        var layers = _msSort(sel);
        var data = [];
        var i;
        var info;
        for (i = 0; i < layers.length; i++) {
            info = _msClosest(layers[i], comp.time);
            if (info) data.push(info);
        }
        if (data.length === 0) return _msFail("No markers found on selected layers.");

        var stepSec = req.frames / comp.frameRate;
        var groupSize = req.step;
        var groupCount = Math.ceil(data.length / groupSize);
        var anchorGroup = req.order === 1 ? groupCount - 1 : 0;
        var anchor = req.order === 1 ? data.length - 1 : 0;
        var base = data[anchor].keyTime;
        var cti = comp.time;
        var moved = 0;
        var skipped = 0;
        var rank;
        var t;
        var group;
        var jitter = [];
        var g;
        var limit;
        var slots;

        if (req.mode === "random") {
            limit = Math.round(Math.abs(req.frames));
            if (!(limit > 0)) limit = 1;
            slots = limit * 2 + 1;
            for (g = 0; g < groupCount; g++) {
                if (g === anchorGroup) jitter.push(0);
                else jitter.push((Math.floor(Math.random() * slots) - limit) / comp.frameRate);
            }
        }

        app.beginUndoGroup("Marker Deck: " + req.mode);
        grouped = true;

        for (i = 0; i < data.length; i++) {
            group = Math.floor(i / groupSize);
            rank = group - anchorGroup;
            if (req.mode === "forward") t = base + stepSec * rank;
            else if (req.mode === "backward") t = base - stepSec * rank;
            else if (req.mode === "random") t = base + jitter[group];
            else t = cti;
            t = _msClamp(t, comp);
            if (_msMove(data[i].prop, data[i].index, t, data[i].value, comp)) moved++;
            else skipped++;
        }

        return '{"ok":true,"moved":' + moved + ',"skipped":' + skipped + ',"mode":"' + req.mode + '","step":' + groupSize + '}';
    } catch (e) {
        return _msFail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function _msParse(spec) {
    if (!spec) return null;
    var o;
    try { o = eval("(" + spec + ")"); } catch (e) { return null; }
    if (!o) return null;
    var mode = String(o.mode || "");
    if (mode !== "line" && mode !== "forward" && mode !== "backward" && mode !== "random") return null;
    var order = parseInt(o.order, 10) === 1 ? 1 : 0;
    var step = parseInt(o.step, 10);
    if (isNaN(step) || step < 1) step = 1;
    return { mode: mode, frames: parseFloat(o.frames), order: order, step: step };
}

function _msSort(selectedLayers) {
    var layers = [];
    var i;
    for (i = 0; i < selectedLayers.length; i++) layers.push(selectedLayers[i]);
    layers.sort(function (a, b) { return a.index - b.index; });
    return layers;
}

function _msClosest(layer, time) {
    return _msClosestProp(layer.property("Marker"), time);
}

function _msClamp(t, comp) {
    var minT = -3600;
    var maxT = comp.duration + 3600;
    if (t < minT) t = minT;
    if (t > maxT) t = maxT;
    return t;
}

function _msMove(markerProp, keyIndex, newTime, markerValue, comp) {
    var eps = 1.0 / (comp.frameRate * 1000.0);
    var i;
    for (i = 1; i <= markerProp.numKeys; i++) {
        if (i === keyIndex) continue;
        if (Math.abs(markerProp.keyTime(i) - newTime) <= eps) return false;
    }
    try {
        markerProp.setKeyTime(keyIndex, newTime);
        return true;
    } catch (e) {
        try {
            markerProp.removeKey(keyIndex);
            markerProp.setValueAtTime(newTime, markerValue);
            return true;
        } catch (e2) {
            return false;
        }
    }
}

function markerDeckNudge(spec) {
    var grouped = false;
    try {
        var o = _msObj(spec);
        if (!o) return _msFail("Bad request");
        if (!app.project) return _msFail("Open a project.");
        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");
        var frames = Math.abs(parseFloat(o.frames));
        var dir = parseInt(o.dir, 10) < 0 ? -1 : 1;
        if (isNaN(frames) || frames === 0) return _msFail("Frames must be non-zero.");
        var targets = _msTargets(comp);
        var work = String(o.scope) === "work";
        var delta = dir * frames / comp.frameRate;
        var moved = 0;
        var skipped = 0;
        var found = 0;
        var i;
        var keys;
        var k;
        var step;
        app.beginUndoGroup("Marker Deck: Move");
        grouped = true;
        for (i = 0; i < targets.props.length; i++) {
            keys = work ? _msKeysInWorkArea(targets.props[i], comp) : _msKeys(targets.props[i]);
            found += keys.length;
            step = delta > 0 ? -1 : 1;
            k = delta > 0 ? keys.length - 1 : 0;
            while (k >= 0 && k < keys.length) {
                if (_msMove(targets.props[i], keys[k].index, _msClamp(keys[k].time + delta, comp), keys[k].value, comp)) moved++;
                else skipped++;
                k += step;
            }
        }
        if (found === 0) return _msFail(work ? "No markers in the work area." : "No markers.");
        return '{"ok":true,"moved":' + moved + ',"skipped":' + skipped + ',"comp":' + (targets.comp ? "true" : "false") + '}';
    } catch (e) {
        return _msFail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function _msKeys(prop) {
    var list = [];
    var i;
    if (!prop || prop.numKeys === 0) return list;
    for (i = 1; i <= prop.numKeys; i++) {
        list.push({ index: i, time: prop.keyTime(i), value: prop.keyValue(i) });
    }
    return list;
}

function _msKeysInWorkArea(prop, comp) {
    var list = [];
    var start;
    var end;
    var eps;
    var i;
    var t;
    if (!prop || prop.numKeys === 0) return list;
    start = comp.workAreaStart;
    end = start + comp.workAreaDuration;
    eps = 1 / (comp.frameRate * 100);
    for (i = 1; i <= prop.numKeys; i++) {
        t = prop.keyTime(i);
        if (t >= start - eps && t < end - eps) {
            list.push({ index: i, time: t, value: prop.keyValue(i) });
        }
    }
    list.sort(function (a, b) { return a.time - b.time; });
    return list;
}

function markerDeckAdd(spec) {
    var grouped = false;
    try {
        var o = _msObj(spec);
        if (!o) return _msFail("Bad request");
        if (!app.project) return _msFail("Open a project.");
        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");
        var targets = _msTargets(comp);
        var name = o.name == null ? "" : String(o.name);
        var n = 0;
        var i;
        app.beginUndoGroup("Marker Deck: Add");
        grouped = true;
        for (i = 0; i < targets.props.length; i++) {
            targets.props[i].setValueAtTime(comp.time, new MarkerValue(name));
            n++;
        }
        return '{"ok":true,"count":' + n + ',"comp":' + (targets.comp ? "true" : "false") + '}';
    } catch (e) {
        return _msFail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function markerDeckDelete() {
    var grouped = false;
    try {
        if (!app.project) return _msFail("Open a project.");
        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");
        var targets = _msTargets(comp);
        var removed = 0;
        var i;
        var info;
        app.beginUndoGroup("Marker Deck: Delete");
        grouped = true;
        for (i = 0; i < targets.props.length; i++) {
            info = _msClosestProp(targets.props[i], comp.time);
            if (!info) continue;
            targets.props[i].removeKey(info.index);
            removed++;
        }
        if (removed === 0) return _msFail("No marker near the time indicator.");
        return '{"ok":true,"count":' + removed + ',"comp":' + (targets.comp ? "true" : "false") + '}';
    } catch (e) {
        return _msFail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function markerDeckRead() {
    try {
        if (!app.project) return _msFail("Open a project.");
        var comp = app.project.activeItem;
        if (!(comp && comp instanceof CompItem)) return _msFail("Open a composition.");
        var targets = _msTargets(comp);
        var info = _msClosestProp(targets.props[0], comp.time);
        if (!info) return _msFail("No marker near the time indicator.");
        var comment = "";
        try { comment = String(info.value.comment || ""); } catch (e1) { comment = ""; }
        return '{"ok":true,"name":"' + _msEsc(comment) + '"}';
    } catch (e) {
        return _msFail(e);
    }
}

function _msObj(spec) {
    if (!spec) return {};
    try { return eval("(" + spec + ")"); } catch (e) { return null; }
}

function _msTargets(comp) {
    var props = [];
    var sel = comp.selectedLayers;
    var layers = [];
    var i;
    if (sel && sel.length > 0) {
        for (i = 0; i < sel.length; i++) layers.push(sel[i]);
        layers.sort(function (a, b) { return a.index - b.index; });
        for (i = 0; i < layers.length; i++) props.push(layers[i].property("Marker"));
        return { props: props, comp: false };
    }
    props.push(comp.markerProperty);
    return { props: props, comp: true };
}

function _msClosestProp(markerProp, time) {
    if (!markerProp || markerProp.numKeys === 0) return null;
    var bestIndex = 1;
    var bestDist = Math.abs(time - markerProp.keyTime(1));
    var i;
    var d;
    for (i = 2; i <= markerProp.numKeys; i++) {
        d = Math.abs(time - markerProp.keyTime(i));
        if (d < bestDist) {
            bestDist = d;
            bestIndex = i;
        }
    }
    return { prop: markerProp, index: bestIndex, keyTime: markerProp.keyTime(bestIndex), value: markerProp.keyValue(bestIndex) };
}

function _msFail(e) {
    var msg = "";
    var line = "";
    try { msg = e && e.message ? String(e.message) : String(e); } catch (e1) { msg = "Failed"; }
    try { if (e && e.line) line = " (line " + e.line + ")"; } catch (e2) {}
    return '{"ok":false,"error":"' + _msEsc(msg + line) + '"}';
}

function _msEsc(s) {
    return String(s == null ? "" : s)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/[\u0000-\u001f]/g, " ");
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.markerDeckPing = markerDeckPing;
    $.global.markerDeckList = markerDeckList;
    $.global.markerDeckWand = markerDeckWand;
    $.global.markerDeckRun = markerDeckRun;
    $.global.markerDeckNudge = markerDeckNudge;
    $.global.markerDeckAdd = markerDeckAdd;
    $.global.markerDeckDelete = markerDeckDelete;
    $.global.markerDeckRead = markerDeckRead;
}

