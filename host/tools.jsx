/* ZwissKnife — layer and shape tools.
   Layer and shape tools for this panel.
   Anchor is a 5×5 grid: 0, 1/4, 1/2, 3/4, 1. */

if (typeof _skApplyCompact !== "function") {
    try { $.evalFile(new File(new File($.fileName).parent.fsName + "/compact.jsx")); } catch (eCompact) {}
}

function _zkEnc(s) {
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

function _zkMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _zkFail(msg) {
    return '{"ok":false,"error":' + _zkEnc(msg) + '}';
}

function _zkOk(msg) {
    return '{"ok":true,"message":' + _zkEnc(msg) + '}';
}

function _zkRun(title, fn) {
    var grouped = false;
    var result;
    try {
        if (!app.project) return _zkFail("Open a project");
        app.beginUndoGroup("ZwissKnife — " + title);
        grouped = true;
        result = _zkOk(fn());
    } catch (e) {
        result = _zkFail(_zkMsg(e));
    }
    if (grouped) {
        try { app.endUndoGroup(); } catch (eEnd) {}
    }
    return result;
}

function _zkComp() {
    var item = null;
    try { item = app.project.activeItem; } catch (e) {}
    if (!(item instanceof CompItem)) throw new Error("Open a composition");
    return item;
}

function _zkSelected(comp) {
    var out = [];
    var sel, i;
    try { sel = comp.selectedLayers; } catch (e) { sel = []; }
    if (!sel) return out;
    for (i = 0; i < sel.length; i++) out.push(sel[i]);
    return out;
}

function _zkLayers() {
    var comp = _zkComp();
    var layers = _zkSelected(comp);
    if (!layers.length) throw new Error("Select layers in the timeline");
    return layers;
}

function _zkMatch(prop, name) {
    try { return prop && prop.matchName === name; } catch (e) { return false; }
}

function _zkKind(prop) {
    try { return prop.propertyType; } catch (e) { return null; }
}

function _zkQuote(s) {
    return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function _zkNow(prop, t) {
    try { return prop.valueAtTime(t, false); } catch (e) {}
    try { return prop.value; } catch (e2) {}
    return null;
}

function _zkExprOn(prop) {
    try { return !!(prop && prop.expression && prop.expressionEnabled); } catch (e) { return false; }
}

function _zkHasTime(list, t) {
    var i;
    for (i = 0; i < list.length; i++) {
        if (Math.abs(list[i] - t) < 0.0005) return true;
    }
    return false;
}

function _zkPushKeys(list, prop) {
    var n, k;
    if (!prop) return;
    try { n = prop.numKeys; } catch (e) { return; }
    for (k = 1; k <= n; k++) {
        try {
            if (!_zkHasTime(list, prop.keyTime(k))) list.push(prop.keyTime(k));
        } catch (e2) {}
    }
}

function _zkSep(prop, index) {
    var name = index === 0 ? "ADBE Position_0" : (index === 1 ? "ADBE Position_1" : "ADBE Position_2");
    var p = null;
    if (!prop) return null;
    try { p = prop.property(name); } catch (e) { p = null; }
    if (p) return p;
    try { return prop.getSeparationFollower(index); } catch (e2) {}
    return null;
}

function _zkUnlocked(layer, fn) {
    var locked = false;
    try { locked = !!layer.locked; } catch (e) {}
    if (locked) {
        try { layer.locked = false; } catch (e2) {}
    }
    try {
        fn();
    } catch (e3) {
        if (locked) {
            try { layer.locked = true; } catch (e4) {}
        }
        throw e3;
    }
    if (locked) {
        try { layer.locked = true; } catch (e5) {}
    }
}

function _zkWithDelta(v, dx, dy) {
    var out = [];
    var i;
    if (!v || typeof v.length !== "number") return [dx, dy];
    for (i = 0; i < v.length; i++) out[i] = v[i];
    if (!out.length) return [dx, dy];
    out[0] = v[0] + dx;
    if (out.length > 1) out[1] = v[1] + dy;
    return out;
}

function _zkShiftScalar(prop, d) {
    var n, k;
    if (!prop || Math.abs(d) < 1e-6) return;
    if (_zkExprOn(prop)) throw new Error("Turn off the expression first");
    try { n = prop.numKeys; } catch (e) { return; }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            try { prop.setValueAtKey(k, prop.keyValue(k) + d); } catch (e2) {}
        }
    } else {
        try { prop.setValue(prop.value + d); } catch (e3) {}
    }
}

function _zkShiftVec(prop, dx, dy) {
    var sep = false;
    var n, k, v;
    if (!prop || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) return;
    if (_zkExprOn(prop)) throw new Error("Turn off the expression first");
    try { sep = !!prop.dimensionsSeparated; } catch (e) { sep = false; }
    if (sep) {
        _zkShiftScalar(_zkSep(prop, 0), dx);
        _zkShiftScalar(_zkSep(prop, 1), dy);
        return;
    }
    try { n = prop.numKeys; } catch (e2) { return; }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            try {
                v = prop.keyValue(k);
                prop.setValueAtKey(k, _zkWithDelta(v, dx, dy));
            } catch (e3) {}
        }
    } else {
        try { prop.setValue(_zkWithDelta(prop.value, dx, dy)); } catch (e4) {}
    }
}

function _zkAtTime(comp, t, fn) {
    var prev = null;
    var moved = false;
    var out;
    if (comp && t !== undefined && t !== null) {
        try {
            if (Math.abs(comp.time - t) > 0.0005) {
                prev = comp.time;
                comp.time = t;
                moved = true;
            }
        } catch (eTime) {}
    }
    try {
        out = fn();
    } catch (e) {
        if (moved) {
            try { comp.time = prev; } catch (eBack) {}
        }
        throw e;
    }
    if (moved) {
        try { comp.time = prev; } catch (eBack2) {}
    }
    return out;
}

function _zkMapPoint(layer, which, pt, t) {
    var xy = [pt[0], pt[1]];
    var xyz = [pt[0], pt[1], pt.length > 2 ? pt[2] : 0];
    return _zkAtTime(layer.containingComp, t, function () {
        if (which === "to") {
            if (layer.sourcePointToComp) {
                try { return layer.sourcePointToComp(xy); } catch (e2) {}
                return layer.sourcePointToComp(xyz);
            }
            if (layer.toComp) {
                try { return layer.toComp(xyz, t); } catch (eOld) {}
                return layer.toComp(xy, t);
            }
        } else {
            if (layer.compPointToSource) {
                try { return layer.compPointToSource(xy); } catch (e3) {}
                return layer.compPointToSource(xyz);
            }
            if (layer.fromComp) {
                try { return layer.fromComp(xyz, t); } catch (eOld2) {}
                return layer.fromComp(xy, t);
            }
        }
        throw new Error("This After Effects cannot convert layer points");
    });
}

function _zkToComp(layer, pt, t) {
    return _zkMapPoint(layer, "to", pt, t);
}

function _zkFromComp(parent, pt, t) {
    return _zkMapPoint(parent, "from", pt, t);
}

function _zkNearest(times, values, t) {
    var i, best, bestD, d;
    best = 0;
    bestD = 1e9;
    for (i = 0; i < times.length; i++) {
        d = Math.abs(times[i] - t);
        if (d < bestD) {
            bestD = d;
            best = i;
        }
    }
    return values[best];
}

function _zkPosTimes(layer) {
    var times = [];
    var pos = layer.position;
    var sep = false;
    try { sep = !!pos.dimensionsSeparated; } catch (e) {}
    if (sep) {
        _zkPushKeys(times, _zkSep(pos, 0));
        _zkPushKeys(times, _zkSep(pos, 1));
    } else {
        _zkPushKeys(times, pos);
    }
    return times;
}

function _zkSampleDelta(layer, parent, t, times, befores) {
    var before = _zkNearest(times, befores, t);
    var after = _zkToComp(layer, [0, 0], t);
    var pb, pa;
    if (parent) {
        pb = _zkFromComp(parent, before, t);
        pa = _zkFromComp(parent, after, t);
        return [pb[0] - pa[0], pb[1] - pa[1]];
    }
    return [before[0] - after[0], before[1] - after[1]];
}

function _zkShiftPosSamples(layer, times, befores) {
    var parent = null;
    var pos, sep, n, k, kt, d, axis, follower;
    try { parent = layer.parent; } catch (e) {}
    pos = layer.position;
    if (_zkExprOn(pos)) throw new Error("Turn off the position expression");
    try { sep = !!pos.dimensionsSeparated; } catch (e2) { sep = false; }
    if (sep) {
        for (axis = 0; axis < 2; axis++) {
            follower = _zkSep(pos, axis);
            if (!follower || _zkExprOn(follower)) continue;
            try { n = follower.numKeys; } catch (e3) { n = 0; }
            if (n > 0) {
                for (k = 1; k <= n; k++) {
                    kt = follower.keyTime(k);
                    d = _zkSampleDelta(layer, parent, kt, times, befores);
                    follower.setValueAtKey(k, follower.keyValue(k) + (axis === 0 ? d[0] : d[1]));
                }
            } else {
                d = _zkSampleDelta(layer, parent, layer.containingComp.time, times, befores);
                follower.setValue(follower.value + (axis === 0 ? d[0] : d[1]));
            }
        }
        return;
    }
    try { n = pos.numKeys; } catch (e4) { n = 0; }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            kt = pos.keyTime(k);
            d = _zkSampleDelta(layer, parent, kt, times, befores);
            pos.setValueAtKey(k, _zkWithDelta(pos.keyValue(k), d[0], d[1]));
        }
    } else {
        d = _zkSampleDelta(layer, parent, layer.containingComp.time, times, befores);
        pos.setValue(_zkWithDelta(pos.value, d[0], d[1]));
    }
}

function _zkEmptyBox() {
    return { minx: 1e9, miny: 1e9, maxx: -1e9, maxy: -1e9, ok: false };
}

function _zkAddPoint(box, x, y) {
    if (x < box.minx) box.minx = x;
    if (y < box.miny) box.miny = y;
    if (x > box.maxx) box.maxx = x;
    if (y > box.maxy) box.maxy = y;
    box.ok = true;
}

function _zkUnionBox(a, b) {
    if (!b || !b.ok) return;
    _zkAddPoint(a, b.minx, b.miny);
    _zkAddPoint(a, b.maxx, b.maxy);
}

function _zkMapLocal(x, y, anc, pos, scale, rot) {
    var sx = (scale && scale.length ? scale[0] : 100) / 100;
    var sy = (scale && scale.length > 1 ? scale[1] : sx * 100) / 100;
    var dx = (x - (anc ? anc[0] : 0)) * sx;
    var dy = (y - (anc ? anc[1] : 0)) * sy;
    var rad = (rot || 0) * Math.PI / 180;
    var c = Math.cos(rad);
    var s = Math.sin(rad);
    return [
        dx * c - dy * s + (pos ? pos[0] : 0),
        dx * s + dy * c + (pos ? pos[1] : 0)
    ];
}

function _zkTransformBox(box, group, t) {
    var tr = group.property("ADBE Vector Transform Group");
    var anc = _zkNow(tr.property("ADBE Vector Anchor"), t);
    var pos = _zkNow(tr.property("ADBE Vector Position"), t);
    var scale = _zkNow(tr.property("ADBE Vector Scale"), t);
    var rot = _zkNow(tr.property("ADBE Vector Rotation"), t);
    var corners = [
        [box.minx, box.miny],
        [box.maxx, box.miny],
        [box.minx, box.maxy],
        [box.maxx, box.maxy]
    ];
    var out = _zkEmptyBox();
    var i, p;
    for (i = 0; i < 4; i++) {
        p = _zkMapLocal(corners[i][0], corners[i][1], anc, pos, scale, rot);
        _zkAddPoint(out, p[0], p[1]);
    }
    return out;
}

function _zkPathBounds(group, t) {
    var pathProp = group.property("ADBE Vector Shape");
    var shape = pathProp ? _zkNow(pathProp, t) : null;
    var box = _zkEmptyBox();
    var v, tin, tout, i, p;
    if (!shape || !shape.vertices) return box;
    v = shape.vertices;
    tin = shape.inTangents;
    tout = shape.outTangents;
    for (i = 0; i < v.length; i++) {
        p = v[i];
        _zkAddPoint(box, p[0], p[1]);
        if (tin && tin[i]) _zkAddPoint(box, p[0] + tin[i][0], p[1] + tin[i][1]);
        if (tout && tout[i]) _zkAddPoint(box, p[0] + tout[i][0], p[1] + tout[i][1]);
    }
    return box;
}

function _zkSizePosBounds(sizeProp, posProp, t) {
    var size = sizeProp ? _zkNow(sizeProp, t) : null;
    var pos = posProp ? _zkNow(posProp, t) : [0, 0];
    var box = _zkEmptyBox();
    if (!size || !size.length) return box;
    _zkAddPoint(box, pos[0] - size[0] / 2, pos[1] - size[1] / 2);
    _zkAddPoint(box, pos[0] + size[0] / 2, pos[1] + size[1] / 2);
    return box;
}

function _zkContentsBounds(contents, t) {
    var box = _zkEmptyBox();
    var i, child, inner, b;
    if (!contents) return box;
    for (i = 1; i <= contents.numProperties; i++) {
        child = contents.property(i);
        if (_zkMatch(child, "ADBE Vector Group")) {
            inner = child.property("ADBE Vectors Group");
            b = _zkContentsBounds(inner, t);
            if (b.ok) _zkUnionBox(box, _zkTransformBox(b, child, t));
        } else if (_zkMatch(child, "ADBE Vector Shape - Group")) {
            _zkUnionBox(box, _zkPathBounds(child, t));
        } else if (_zkMatch(child, "ADBE Vector Shape - Rect")) {
            _zkUnionBox(box, _zkSizePosBounds(child.property("ADBE Vector Rect Size"), child.property("ADBE Vector Rect Position"), t));
        } else if (_zkMatch(child, "ADBE Vector Shape - Ellipse")) {
            _zkUnionBox(box, _zkSizePosBounds(child.property("ADBE Vector Ellipse Size"), child.property("ADBE Vector Ellipse Position"), t));
        } else if (_zkMatch(child, "ADBE Vector Shape - Star")) {
            b = _zkEmptyBox();
            var radius = _zkNow(child.property("ADBE Vector Star Outer Radius"), t);
            var pos = _zkNow(child.property("ADBE Vector Star Position"), t) || [0, 0];
            if (typeof radius === "number") {
                _zkAddPoint(b, pos[0] - radius, pos[1] - radius);
                _zkAddPoint(b, pos[0] + radius, pos[1] + radius);
                _zkUnionBox(box, b);
            }
        }
    }
    return box;
}

function _zkGroupLocalBounds(group, t) {
    return _zkContentsBounds(group.property("ADBE Vectors Group"), t);
}

function _zkGroupDelta(tr, t, dx, dy) {
    var scale = _zkNow(tr.property("ADBE Vector Scale"), t);
    var rot = _zkNow(tr.property("ADBE Vector Rotation"), t) || 0;
    var sx = (scale && scale.length ? scale[0] : 100) / 100;
    var sy = (scale && scale.length > 1 ? scale[1] : 100) / 100;
    var rad = rot * Math.PI / 180;
    var c = Math.cos(rad);
    var s = Math.sin(rad);
    var lx = dx * sx;
    var ly = dy * sy;
    return [lx * c - ly * s, lx * s + ly * c];
}

function _zkApplyKeyedDelta(prop, times, deltas) {
    var n, k, kt, d;
    if (_zkExprOn(prop)) throw new Error("Turn off the expression first");
    try { n = prop.numKeys; } catch (e) { n = 0; }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            kt = prop.keyTime(k);
            d = _zkNearest(times, deltas, kt);
            prop.setValueAtKey(k, _zkWithDelta(prop.keyValue(k), d[0], d[1]));
        }
    } else {
        d = deltas[0];
        prop.setValue(_zkWithDelta(prop.value, d[0], d[1]));
    }
}

function _zkLayerAnchor(layer, fx, fy) {
    var t = layer.containingComp.time;
    var rect, cur, dx, dy, times, befores, i;
    try { rect = layer.sourceRectAtTime(t, false); } catch (eR) {
        throw new Error("No bounds");
    }
    if (!rect || (Math.abs(rect.width) < 0.01 && Math.abs(rect.height) < 0.01)) throw new Error("No bounds");
    cur = _zkNow(layer.anchorPoint, t);
    dx = rect.left + rect.width * fx - cur[0];
    dy = rect.top + rect.height * fy - cur[1];
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
    if (_zkExprOn(layer.anchorPoint)) throw new Error("Turn off the anchor expression");
    times = _zkPosTimes(layer);
    if (!times.length) times.push(t);
    befores = [];
    for (i = 0; i < times.length; i++) befores.push(_zkToComp(layer, [0, 0], times[i]));
    _zkShiftVec(layer.anchorPoint, dx, dy);
    _zkShiftPosSamples(layer, times, befores);
}

function _zkGroupAnchor(group, fx, fy, t) {
    var b = _zkGroupLocalBounds(group, t);
    var tr, anc, pos, cur, dx, dy, times, deltas, i;
    if (!b || !b.ok) throw new Error("No shape bounds");
    tr = group.property("ADBE Vector Transform Group");
    anc = tr.property("ADBE Vector Anchor");
    pos = tr.property("ADBE Vector Position");
    cur = _zkNow(anc, t);
    dx = b.minx + (b.maxx - b.minx) * fx - cur[0];
    dy = b.miny + (b.maxy - b.miny) * fy - cur[1];
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
    times = [];
    _zkPushKeys(times, pos);
    if (!times.length) times.push(t);
    deltas = [];
    for (i = 0; i < times.length; i++) deltas.push(_zkGroupDelta(tr, times[i], dx, dy));
    _zkShiftVec(anc, dx, dy);
    _zkApplyKeyedDelta(pos, times, deltas);
}

function _zkOwningGroup(prop) {
    var p = prop;
    while (p) {
        if (_zkMatch(p, "ADBE Vector Group")) return p;
        try { p = p.parentProperty; } catch (e) { break; }
    }
    return null;
}

function _zkIndexKey(prop) {
    try { return _zkIndexPath(prop).join("/"); } catch (e) { return ""; }
}

function _zkSameProp(a, b) {
    var ka, kb;
    if (!a || !b) return false;
    ka = _zkIndexKey(a);
    kb = _zkIndexKey(b);
    return !!ka && ka === kb;
}

function _zkPushSame(list, prop) {
    var i;
    for (i = 0; i < list.length; i++) {
        if (_zkSameProp(list[i], prop)) return;
    }
    list.push(prop);
}

function _zkAnchorTargets(layer) {
    var groups = [];
    var props, i, g;
    try { props = layer.selectedProperties; } catch (e) { props = []; }
    if (!props) return groups;
    for (i = 0; i < props.length; i++) {
        g = _zkOwningGroup(props[i]);
        if (g) _zkPushSame(groups, g);
    }
    return groups;
}

function _zkAnchor(fx, fy) {
    var layers = _zkLayers();
    var done = 0;
    var skipped = 0;
    var i, j, groups, layer;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        try {
            _zkUnlocked(layer, function () {
                groups = _zkAnchorTargets(layer);
                if (groups.length) {
                    for (j = 0; j < groups.length; j++) {
                        _zkGroupAnchor(groups[j], fx, fy, layer.containingComp.time);
                    }
                } else {
                    _zkLayerAnchor(layer, fx, fy);
                }
            });
            done++;
        } catch (eOne) {
            skipped++;
        }
    }
    if (!done) throw new Error(skipped ? "Could not move the anchor. Turn off expressions on anchor and position." : "Could not move the anchor");
    if (skipped) return "Anchor on " + done + (done === 1 ? " layer" : " layers") + ". Skipped " + skipped;
    return "Anchor on " + done + (done === 1 ? " layer" : " layers");
}

function _zkCollect(group, match, list) {
    var i, child;
    if (!group) return;
    try { if (!group.numProperties) return; } catch (e) { return; }
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        if (_zkMatch(child, match)) list.push(child);
        _zkCollect(child, match, list);
    }
}

function _zkClearProps(layer) {
    var props = [];
    var sel, i;
    try { sel = layer.selectedProperties; } catch (e) { return; }
    if (!sel) return;
    for (i = 0; i < sel.length; i++) props.push(sel[i]);
    for (i = 0; i < props.length; i++) {
        try { props[i].selected = false; } catch (e2) {}
    }
}

function _zkSelectList(list) {
    var i;
    for (i = 0; i < list.length; i++) {
        try { list[i].selected = true; } catch (e) {}
    }
    return list.length;
}

function _zkReveal(list) {
    var saved = [];
    var i, prop, expr, enabled, suppress;
    suppress = false;
    for (i = 0; i < list.length; i++) {
        prop = list[i];
        try { if (!prop.canSetExpression) continue; } catch (eCan) { continue; }
        expr = "";
        enabled = false;
        try { expr = prop.expression || ""; } catch (eEx) { expr = ""; }
        try { enabled = !!prop.expressionEnabled; } catch (eEn) { enabled = false; }
        saved.push({ prop: prop, expr: expr, enabled: enabled });
    }
    if (!saved.length) return;
    try { app.beginSuppressDialogs(); suppress = true; } catch (eS) {}
    try {
        for (i = 0; i < saved.length; i++) {
            try {
                saved[i].prop.expression = "zwissknifeReveal";
                saved[i].prop.expressionEnabled = true;
            } catch (eSet) {}
        }
        try { app.executeCommand(_zkRevealId()); } catch (eCmd) {}
    } catch (eAll) {}
    for (i = 0; i < saved.length; i++) {
        try {
            if (saved[i].expr) {
                saved[i].prop.expression = saved[i].expr;
                if (!saved[i].enabled) saved[i].prop.expressionEnabled = false;
            } else {
                saved[i].prop.expression = "";
            }
        } catch (eBack) {}
    }
    if (suppress) {
        try { app.endSuppressDialogs(false); } catch (eEnd) {}
    }
}

function _zkIsDash(prop) {
    var name = "";
    try { name = prop.matchName; } catch (e) { return false; }
    if (name === "ADBE Vector Stroke Offset") return true;
    if (name.indexOf("ADBE Vector Stroke Dash ") === 0) return true;
    if (name.indexOf("ADBE Vector Stroke Gap ") === 0) return true;
    return false;
}

function _zkDashHidden(prop) {
    try { return !prop.canSetExpression; } catch (e) { return true; }
}

function _zkShowDashes(root) {
    var found = [];
    var count, i, stroke, dashes, dashName, gapName, offName, fresh;
    if (!root) return;
    dashName = "ADBE Vector Stroke Dash 1";
    gapName = "ADBE Vector Stroke Gap 1";
    offName = "ADBE Vector Stroke Offset";
    _zkCollect(root, "ADBE Vector Graphic - Stroke", found);
    count = found.length;
    for (i = 0; i < count; i++) {
        found = [];
        _zkCollect(root, "ADBE Vector Graphic - Stroke", found);
        stroke = found[i];
        if (!stroke) continue;
        if (_zkShapeOff(stroke)) continue;
        try { dashes = stroke.property("ADBE Vector Stroke Dashes"); } catch (eD) { dashes = null; }
        if (!dashes) continue;
        fresh = _zkDashHidden(dashes.property(dashName));
        if (fresh) {
            try { dashes.addProperty(dashName); } catch (eAdd) {}
        }
        dashes = stroke.property("ADBE Vector Stroke Dashes");
        if (_zkDashHidden(dashes.property(gapName))) {
            try { dashes.addProperty(gapName); } catch (eGap) {}
            if (fresh) {
                try { stroke.property("ADBE Vector Stroke Dashes").property(gapName).setValue(0); } catch (eZero) {}
            }
        }
        dashes = stroke.property("ADBE Vector Stroke Dashes");
        if (_zkDashHidden(dashes.property(offName))) {
            try { dashes.addProperty(offName); } catch (eOff) {}
        }
    }
}

function _zkCollectDash(group, list) {
    var i, child, name;
    if (!group) return;
    try { if (!group.numProperties) return; } catch (e) { return; }
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        try { name = child.matchName; } catch (eN) { name = ""; }
        if (name === "ADBE Vector Group") {
            try { if (child.enabled === false) continue; } catch (eDis) {}
        }
        if (_zkIsDash(child) && !_zkDashHidden(child) && !_zkShapeOff(child)) list.push(child);
        _zkCollectDash(child, list);
    }
}

function _zkParentMatch(prop, match) {
    var cur = prop;
    var parent, name, guard;
    guard = 0;
    while (cur && guard < 12) {
        try { parent = cur.parentProperty; } catch (e) { return null; }
        if (!parent) return null;
        try { name = parent.matchName; } catch (eName) { name = ""; }
        if (name === match) return parent;
        cur = parent;
        guard++;
    }
    return null;
}

function _zkAncestorOff(prop, names) {
    var cur = prop;
    var guard = 0;
    var name, i;
    while (cur && guard < 16) {
        try { cur = cur.parentProperty; } catch (e) { return false; }
        if (!cur) return false;
        try { name = cur.matchName; } catch (eName) { name = ""; }
        for (i = 0; i < names.length; i++) {
            if (name === names[i]) {
                try { if (cur.enabled === false) return true; } catch (eEn) {}
            }
        }
        guard++;
    }
    return false;
}

function _zkShapeOff(prop) {
    return _zkAncestorOff(prop, ["ADBE Vector Group"]);
}

function _zkIsParamPath(name) {
    return name === "ADBE Vector Rect Size"
        || name === "ADBE Vector Rect Position"
        || name === "ADBE Vector Rect Roundness"
        || name === "ADBE Vector Ellipse Size"
        || name === "ADBE Vector Ellipse Position"
        || name === "ADBE Vector Star Points"
        || name === "ADBE Vector Star Position"
        || name === "ADBE Vector Star Rotation"
        || name === "ADBE Vector Star Inner Radius"
        || name === "ADBE Vector Star Outer Radius"
        || name === "ADBE Vector Star Inner Roundess"
        || name === "ADBE Vector Star Outer Roundess";
}

function _zkCollectParamPaths(group, list) {
    var i, child, name;
    if (!group) return;
    try { if (!group.numProperties) return; } catch (e) { return; }
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        try { name = child.matchName; } catch (eName) { name = ""; }
        if (name === "ADBE Vector Group" || name === "ADBE Vector Shape - Rect" || name === "ADBE Vector Shape - Ellipse" || name === "ADBE Vector Shape - Star") {
            try { if (child.enabled === false) continue; } catch (eDis) {}
        }
        if (_zkIsParamPath(name)) {
            try { if (child.canSetExpression) list.push(child); } catch (eCan) {}
        }
        _zkCollectParamPaths(child, list);
    }
}

function _zkVisiblePaths(list) {
    var keep = [];
    var i, name, hidden;
    for (i = 0; i < list.length; i++) {
        try { name = list[i].matchName; } catch (e) { name = ""; }
        hidden = false;
        if (name === "ADBE Vector Shape") {
            hidden = _zkAncestorOff(list[i], ["ADBE Vector Group", "ADBE Vector Shape - Group"]);
        } else if (_zkIsParamPath(name)) {
            hidden = _zkAncestorOff(list[i], ["ADBE Vector Group", "ADBE Vector Shape - Rect", "ADBE Vector Shape - Ellipse", "ADBE Vector Shape - Star"]);
        }
        if (!hidden) keep.push(list[i]);
    }
    return keep;
}

function _zkParamGroup(prop) {
    var group = _zkParentMatch(prop, "ADBE Vector Shape - Rect");
    if (group) return group;
    group = _zkParentMatch(prop, "ADBE Vector Shape - Ellipse");
    if (group) return group;
    return _zkParentMatch(prop, "ADBE Vector Shape - Star");
}

function _zkActivatePathGroups(list) {
    var i, j, prop, name, group, outer, block;
    for (i = 0; i < list.length; i++) {
        prop = list[i];
        name = "";
        try { name = prop.matchName; } catch (e) { continue; }
        if (name === "ADBE Vector Shape") {
            // The Path row selects every vertex as one box. The path operator
            // (Path 1) leaves each vertex as its own pin.
            group = _zkParentMatch(prop, "ADBE Vector Shape - Group");
            outer = _zkParentMatch(prop, "ADBE Vector Group");
            try { prop.selected = false; } catch (eOff) {}
            if (outer && outer !== group) {
                try { outer.selected = false; } catch (eOuter) {}
            }
            if (group) {
                try { group.selected = true; } catch (eOn) {}
            }
        } else if (_zkIsParamPath(name)) {
            // Size, Position and Roundness stay open in the list. The shape
            // operator is what puts the handles on the figure, without the
            // parent group's transform box.
            group = _zkParamGroup(prop);
            outer = _zkParentMatch(prop, "ADBE Vector Group");
            try { prop.selected = false; } catch (eOff) {}
            if (outer && outer !== group) {
                try { outer.selected = false; } catch (eOuter) {}
            }
            if (group) {
                try { group.selected = true; } catch (eParam) {}
            }
        }
    }
}

function _zkRevealId() {
    var id = 0;
    try { id = app.findMenuCommandId("Reveal Expression Errors"); } catch (eId) {}
    if (!id) {
        try { id = app.findMenuCommandId("Показать ошибки выражения"); } catch (eRu) {}
    }
    if (!id) id = 2731;
    return id;
}

function _zkShowMaskCorners(list) {
    // A selected Mask Path fills the corners. Deselect everything, then
    // select only Feather: the corners stay hollow and the rows stay closed.
    var pending = [];
    var i, prop, name, layer, atom, feather;
    for (i = 0; i < list.length; i++) {
        prop = list[i];
        name = "";
        try { name = prop.matchName; } catch (e) { continue; }
        if (name !== "ADBE Mask Shape") continue;
        layer = _zkLayerOf(prop);
        atom = null;
        try { atom = prop.parentProperty; } catch (eParent) {}
        if (!layer || !atom) continue;
        feather = null;
        try { feather = atom.property("ADBE Mask Feather"); } catch (eFeather) {}
        pending.push({ layer: layer, prop: prop, feather: feather });
    }
    if (!pending.length) return;
    try { app.executeCommand(2004); } catch (eDeselect) {}
    for (i = 0; i < pending.length; i++) {
        try { pending[i].layer.selected = true; } catch (eLayer) {}
        try { pending[i].prop.selected = false; } catch (eOff) {}
        if (pending[i].feather) {
            try { pending[i].feather.selected = true; } catch (eOn) {}
        }
    }
}

function _zkPathLabel(bag) {
    var masks = 0;
    var paths = 0;
    var i, name;
    for (i = 0; i < bag.length; i++) {
        try { name = bag[i].matchName; } catch (eName) { name = ""; }
        if (name === "ADBE Mask Shape") masks++;
        else if (name === "ADBE Vector Shape" || _zkIsParamPath(name)) paths++;
    }
    if (masks && !paths) return masks === 1 ? "mask" : "masks";
    if (masks) return "paths and masks";
    return "path groups";
}

function _zkRevealOpen(list) {
    // No error: the command closes an open list and leaves a closed one closed.
    // Revealing after that always opens the properties just chosen, so another
    // click on the same mode stays open, and a switch opens the new mode.
    try { app.executeCommand(_zkRevealId()); } catch (eOff) {}
    _zkReveal(list);
}

function _zkSelect(kind, alt, shift) {
    var layers = _zkLayers();
    var bag = [];
    var i, layer, n, label;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        _zkClearProps(layer);
        if (kind === "path") {
            _zkCollect(layer.property("ADBE Root Vectors Group"), "ADBE Vector Shape", bag);
            _zkCollect(layer.property("ADBE Mask Parade"), "ADBE Mask Shape", bag);
            _zkCollectParamPaths(layer.property("ADBE Root Vectors Group"), bag);
        } else if (kind === "fill") {
            _zkCollectFills(layer.property("ADBE Root Vectors Group"), bag);
        } else {
            _zkShowDashes(layer.property("ADBE Root Vectors Group"));
            _zkCollectStrokes(layer.property("ADBE Root Vectors Group"), bag);
            _zkCollectDash(layer.property("ADBE Root Vectors Group"), bag);
        }
    }
    if (kind === "path") bag = _zkVisiblePaths(bag);
    if (!bag.length) throw new Error("Nothing to select");
    if (kind === "path" && _zkBagHasCurve(bag)) {
        var curves = _zkCurveProps(bag);
        var shapes = [];
        var ci, cn;
        for (ci = 0; ci < curves.length; ci++) {
            cn = "";
            try { cn = curves[ci].matchName; } catch (eCn) { cn = ""; }
            if (cn === "ADBE Vector Shape") shapes.push(curves[ci]);
        }
        _zkShowMaskCorners(bag);
        if (shapes.length) {
            _zkSelectList(shapes);
            _zkRevealOpen(shapes);
            _zkSelectList(shapes);
        }
        _zkActivatePathGroups(bag);
        label = _zkPathLabel(bag);
    } else {
        n = _zkSelectList(bag);
        _zkRevealOpen(bag);
        _zkSelectList(bag);
        if (kind === "path") {
            _zkActivatePathGroups(bag);
            label = _zkPathLabel(bag);
        } else if (kind === "fill") {
            _zkActivateFills(bag);
            label = _zkFillLabel(bag);
        } else label = _zkStrokeLabel(bag);
    }
    return "Selected " + bag.length + " " + label;
}

function _zkFillGroupOn(prop) {
    var group = _zkParentMatch(prop, "ADBE Vector Graphic - Fill");
    if (!group) group = _zkParentMatch(prop, "ADBE Vector Graphic - G-Fill");
    if (!group) return true;
    try { return group.enabled !== false; } catch (e) { return true; }
}

function _zkCollectFills(group, list) {
    var i, child, name;
    if (!group) return;
    try { if (!group.numProperties) return; } catch (e) { return; }
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        try { name = child.matchName; } catch (eN) { name = ""; }
        if (name === "ADBE Vector Group") {
            try { if (child.enabled === false) continue; } catch (eDis) {}
        }
        if (_zkShapeOff(child)) {
            _zkCollectFills(child, list);
            continue;
        }
        if (name === "ADBE Vector Fill Color" || name === "ADBE Vector Stroke Color") {
            list.push(child);
        } else if (name === "ADBE Vector Fill Opacity") {
            if (_zkFillGroupOn(child)) list.push(child);
        } else if (name === "ADBE Vector Stroke Opacity") {
            if (_zkStrokeGroupOn(child)) list.push(child);
        } else if (name === "ADBE Vector Grad Start Pt" || name === "ADBE Vector Grad End Pt") {
            if (_zkGradOn(child, "ADBE Vector Graphic - G-Fill")) list.push(child);
        }
        _zkCollectFills(child, list);
    }
}

function _zkStrokeGroupOn(prop) {
    var group = _zkParentMatch(prop, "ADBE Vector Graphic - Stroke");
    if (!group) group = _zkParentMatch(prop, "ADBE Vector Graphic - G-Stroke");
    if (!group) return true;
    try { return group.enabled !== false; } catch (e) { return true; }
}

function _zkGradOn(prop, match) {
    var group = _zkParentMatch(prop, match);
    if (!group) return false;
    try { return group.enabled !== false; } catch (e) { return false; }
}

function _zkCollectStrokes(group, list) {
    var i, child, name;
    if (!group) return;
    try { if (!group.numProperties) return; } catch (e) { return; }
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        try { name = child.matchName; } catch (eN) { name = ""; }
        if (name === "ADBE Vector Group") {
            try { if (child.enabled === false) continue; } catch (eDis) {}
        }
        if (_zkShapeOff(child)) {
            _zkCollectStrokes(child, list);
            continue;
        }
        if (name === "ADBE Vector Stroke Color" || name === "ADBE Vector Stroke Width") {
            list.push(child);
        } else if (name === "ADBE Vector Stroke Opacity") {
            if (_zkStrokeGroupOn(child)) list.push(child);
        }
        _zkCollectStrokes(child, list);
    }
}

function _zkStrokeLabel(bag) {
    return "stroke color, width, opacity and dashes";
}

function _zkActivateFills(list) {
    var grads = [];
    var i, name, group, outer, seen, j;
    for (i = 0; i < list.length; i++) {
        try { name = list[i].matchName; } catch (e) { name = ""; }
        if (name !== "ADBE Vector Grad Start Pt" && name !== "ADBE Vector Grad End Pt") continue;
        group = _zkParentMatch(list[i], "ADBE Vector Graphic - G-Fill");
        if (!group) continue;
        seen = false;
        for (j = 0; j < grads.length; j++) {
            if (grads[j] === group) seen = true;
        }
        if (!seen) grads.push(group);
    }
    if (!grads.length) return;
    for (i = 0; i < list.length; i++) {
        try { list[i].selected = false; } catch (eOff) {}
    }
    for (i = 0; i < grads.length; i++) {
        outer = _zkParentMatch(grads[i], "ADBE Vector Group");
        if (outer) {
            try { outer.selected = false; } catch (eOuter) {}
        }
        try { grads[i].selected = true; } catch (eOn) {}
    }
}

function _zkFillLabel(bag) {
    var i, name, grad;
    grad = false;
    for (i = 0; i < bag.length; i++) {
        try { name = bag[i].matchName; } catch (e) { name = ""; }
        if (name === "ADBE Vector Grad Start Pt" || name === "ADBE Vector Grad End Pt") grad = true;
    }
    if (grad) return "fill and stroke color, opacity and gradient points";
    return "fill and stroke color and opacity";
}

function _zkCurveProps(bag) {
    var list = [];
    var i, name;
    for (i = 0; i < bag.length; i++) {
        try { name = bag[i].matchName; } catch (e) { continue; }
        if (name === "ADBE Vector Shape" || name === "ADBE Mask Shape") list.push(bag[i]);
    }
    return list;
}

function _zkBagHasCurve(bag) {
    var i, name;
    for (i = 0; i < bag.length; i++) {
        try { name = bag[i].matchName; } catch (e) { continue; }
        if (name === "ADBE Vector Shape" || name === "ADBE Mask Shape") return true;
    }
    return false;
}

function _zkStroke(layer) {
    var list = [];
    _zkCollect(layer.property("ADBE Root Vectors Group"), "ADBE Vector Graphic - Stroke", list);
    return list;
}

function _zkSetEnum(prop, next) {
    var k;
    if (!prop) return false;
    try {
        if (prop.numKeys > 0) {
            for (k = 1; k <= prop.numKeys; k++) prop.setValueAtKey(k, next);
        } else {
            prop.setValue(next);
        }
        return true;
    } catch (eSet) {
        return false;
    }
}

function _zkToggleStroke() {
    var layers = _zkLayers();
    var strokes = [];
    var found, i, j, cap, next, n, labels;
    for (i = 0; i < layers.length; i++) {
        found = _zkStroke(layers[i]);
        for (j = 0; j < found.length; j++) strokes.push(found[j]);
    }
    if (!strokes.length) throw new Error("No shape strokes on the selection");
    next = 1;
    try {
        cap = strokes[0].property("ADBE Vector Stroke Line Cap");
        next = (Math.round(cap.value) % 3) + 1;
    } catch (e) { next = 2; }
    if (next < 1 || next > 3) next = 1;
    n = 0;
    for (i = 0; i < strokes.length; i++) {
        if (_zkSetEnum(strokes[i].property("ADBE Vector Stroke Line Cap"), next)) n++;
        _zkSetEnum(strokes[i].property("ADBE Vector Stroke Line Join"), next);
    }
    if (!n) throw new Error("Could not change the stroke");
    labels = ["butt, miter", "round, round", "projecting, bevel"];
    return "Stroke: " + labels[next - 1];
}

function _zkLayerOf(prop) {
    var cur = prop;
    var parent;
    while (cur) {
        try { parent = cur.parentProperty; } catch (e) { parent = null; }
        if (!parent) return cur;
        cur = parent;
    }
    return null;
}

function _zkPathFollow(prop) {
    var depth = 0;
    var layer = null;
    var mask = _zkMatch(prop, "ADBE Mask Shape");
    var chain = [];
    var groups = [];
    var prefix = "";
    var i, node, part, isGroup;
    try { depth = prop.propertyDepth; } catch (eD) { depth = 0; }
    try { if (depth > 0) layer = prop.propertyGroup(depth); } catch (eL) { layer = null; }
    if (!layer) layer = _zkLayerOf(prop);
    for (i = depth - 1; i >= 1; i--) {
        try { node = prop.propertyGroup(i); } catch (eN) { node = null; }
        if (!node) continue;
        isGroup = _zkMatch(node, "ADBE Vector Group");
        if (!mask && (isGroup || _zkMatch(node, "ADBE Vector Shape - Group"))) {
            part = ".content(" + _zkQuote(node.name) + ")";
            prefix += part;
            chain.push(part);
            if (isGroup) groups.push(prefix);
        }
        if (mask && _zkMatch(node, "ADBE Mask Atom")) chain.push(".mask(" + _zkQuote(node.name) + ")");
    }
    return {
        layer: layer,
        suffix: chain.join("") + (mask ? ".maskPath" : ".path"),
        groups: groups,
        depth: depth
    };
}

function _zkPropKey(prop) {
    var parts = [];
    var cur = prop;
    var n = 0;
    while (cur && n < 40) {
        try { parts.unshift(cur.matchName + ":" + cur.name); } catch (e) { break; }
        try { cur = cur.parentProperty; } catch (e2) { break; }
        n++;
    }
    return parts.join("/");
}

function _zkUniqueProps(list) {
    var out = [];
    var seen = {};
    var i, key;
    for (i = 0; i < list.length; i++) {
        key = _zkPropKey(list[i]);
        if (seen[key]) continue;
        seen[key] = 1;
        out.push(list[i]);
    }
    return out;
}

function _zkPickPath(layers) {
    var found = [];
    var owners = [];
    var seen = {};
    var paths = [];
    var loose = [];
    var looseOwners = [];
    var i, j, props, p, key;
    function keep(list, own, prop, layer) {
        key = _zkPropKey(prop);
        if (seen[key]) return;
        seen[key] = 1;
        list.push(prop);
        own.push(layer);
    }
    for (i = 0; i < layers.length; i++) {
        try { props = layers[i].selectedProperties; } catch (e) { props = []; }
        if (!props) continue;
        for (j = 0; j < props.length; j++) {
            p = props[j];
            if (_zkMatch(p, "ADBE Vector Shape") || _zkMatch(p, "ADBE Mask Shape")) keep(found, owners, p, layers[i]);
        }
    }
    if (found.length === 1) return { prop: found[0], layer: owners[0] };
    if (found.length > 1) throw new Error("Select one path");
    for (i = 0; i < layers.length; i++) {
        paths = [];
        _zkCollect(layers[i].property("ADBE Root Vectors Group"), "ADBE Vector Shape", paths);
        _zkCollect(layers[i].property("ADBE Mask Parade"), "ADBE Mask Shape", paths);
        for (j = 0; j < paths.length; j++) keep(loose, looseOwners, paths[j], layers[i]);
    }
    if (loose.length === 1) return { prop: loose[0], layer: looseOwners[0] };
    if (!loose.length) throw new Error("Select a Bezier path or a mask. A rectangle or ellipse has to be converted to a Bezier path first.");
    throw new Error("Select one path");
}

function _zkFindLayer(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === name) return comp.layer(i);
    }
    return null;
}

function _zkUniqueName(comp, base) {
    var name = base;
    var n = 2;
    while (_zkFindLayer(comp, name)) {
        name = base + " " + n;
        n++;
        if (n > 400) break;
    }
    return name;
}

function _zkXfFn() {
    return "function skApply(pt, ap, pos, sc, rot) {\n" +
        "var a, c, s;\n" +
        "pt = [pt[0] - ap[0], pt[1] - ap[1]];\n" +
        "pt = [pt[0] * sc[0] / 100, pt[1] * sc[1] / 100];\n" +
        "a = degreesToRadians(rot);\n" +
        "c = Math.cos(a); s = Math.sin(a);\n" +
        "return [pt[0] * c - pt[1] * s + pos[0], pt[0] * s + pt[1] * c + pos[1]];\n" +
        "}\n";
}

function _zkPathSlider(nl, percent) {
    var fx = _skFindMatch(nl, "Pseudo/ZKPathPct");
    if (fx) return fx;
    fx = _skApplyCompact(nl, "path-pct.ffx", "Pseudo/ZKPathPct", "Path");
    _skSetCompact(fx, "Pseudo/ZKPathPct", "0001", percent);
    return fx;
}

function _zkLinkNull(nl, follow, pathLayer, percent) {
    var fx, body, tan, i, g, tail, sep, parented;
    fx = _zkPathSlider(nl, percent);
    parented = false;
    try {
        if (pathLayer.threeDLayer) nl.threeDLayer = true;
        if (!nl.parent) nl.parent = pathLayer;
        parented = !!(nl.parent && nl.parent.index === pathLayer.index);
    } catch (ePar) {}
    body = _zkXfFn() +
        "var pct = " + _skFxOrExpr("", "Path", "Path %") + " / 100;\n" +
        "pct = Math.max(0, Math.min(1, pct));\n" +
        "var lyr = " + (parented ? "thisLayer.parent" : ("thisComp.layer(" + _zkQuote(pathLayer.name) + ")")) + ";\n" +
        "var pt = lyr" + follow.suffix + ".pointOnPath(pct);\n";
    tan = "var tan = lyr" + follow.suffix + ".tangentOnPath(pct);\n";
    for (i = follow.groups.length - 1; i >= 0; i--) {
        g = "lyr" + follow.groups[i] + ".transform";
        body += "pt = skApply(pt, " + g + ".anchorPoint, " + g + ".position, " + g + ".scale, " + g + ".rotation);\n";
        tan += "tan = skApply(tan, [0, 0], [0, 0], " + g + ".scale, " + g + ".rotation);\n";
    }
    if (parented) tail = "pt";
    else tail = "lyr.toComp(pt)";
    sep = false;
    try { sep = nl.position.dimensionsSeparated; } catch (eSep) {}
    if (sep) {
        nl.property("ADBE Position_0").expression = body + tail + "[0];";
        nl.property("ADBE Position_1").expression = body + tail + "[1];";
    } else {
        nl.position.expression = body + tail + ";";
    }
    try {
        nl.rotation.expression = _zkXfFn() +
            "var pct = " + _skFxOrExpr("", "Path", "Path %") + " / 100;\n" +
            "pct = Math.max(0, Math.min(1, pct));\n" +
            "var lyr = " + (parented ? "thisLayer.parent" : ("thisComp.layer(" + _zkQuote(pathLayer.name) + ")")) + ";\n" +
            tan +
            (parented ? "" : "tan = lyr.toCompVec(tan);\n") +
            "radiansToDegrees(Math.atan2(tan[1], tan[0]));";
    } catch (eR) {}
}

function _zkAskCount(label, fallback) {
    var raw, n;
    raw = prompt(label, fallback);
    if (raw === null) return 0;
    raw = String(raw).replace(/^\s+|\s+$/g, "");
    if (!/^[0-9]+$/.test(raw)) throw new Error("Enter how many nulls");
    n = parseInt(raw, 10);
    if (n < 1) throw new Error("Enter how many nulls");
    if (n > 200) throw new Error("200 nulls at most");
    return n;
}

function _zkSlider(alt) {
    var layers = _zkLayers();
    var picked = _zkPickPath(layers);
    var pathProp, pathLayer, follow, nulls, i, nl, count, percent, comp;
    pathProp = picked.prop;
    follow = _zkPathFollow(pathProp);
    pathLayer = picked.layer || follow.layer;
    if (!pathLayer) throw new Error("Could not read that path (no layer)");
    if (follow.depth < 1) throw new Error("Could not read that path (depth " + follow.depth + ")");
    comp = pathLayer.containingComp;
    nulls = [];
    if (alt) {
        for (i = 0; i < layers.length; i++) {
            try {
                if (layers[i].nullLayer && layers[i] !== pathLayer) nulls.push(layers[i]);
            } catch (eN) {}
        }
    }
    if (!nulls.length) {
        count = 1;
        if (alt) {
            count = _zkAskCount("How many nulls?", "5");
            if (!count) return "Cancelled";
        }
        for (i = 0; i < count; i++) {
            nl = comp.layers.addNull();
            nl.name = _zkUniqueName(comp, count === 1 ? "On Path" : "On Path");
            nl.label = 14;
            nl.anchorPoint.setValue([0, 0]);
            try { nl.moveBefore(pathLayer); } catch (eM) {}
            nulls.push(nl);
        }
    }
    for (i = 0; i < nulls.length; i++) {
        percent = nulls.length === 1 ? 0 : (i * 100 / (nulls.length - 1));
        _zkLinkNull(nulls[i], follow, pathLayer, percent);
        try { nulls[i].selected = false; } catch (eS) {}
    }
    for (i = 0; i < nulls.length; i++) {
        try { nulls[i].selected = true; } catch (eOn) {}
    }
    return nulls.length === 1 ? "Null on the path. Slider Path % is 0–100" : (nulls.length + " nulls on the path");
}

var _ZK_PATHPRO_TAG = "/* PathPro */";
var _ZK_PATHPRO_MATCH = "Pseudo/ZKPathProC";
var _ZK_PATHPRO_FILE = "path-pro.ffx";
var _ZK_PATHPRO_OLD_MATCH = "Pseudo/ZKPathPro";
var _ZK_PATHPRO_OLD_MATCH_K = "Pseudo/ZKPathProK";
var _ZK_PATHPRO_MENU = "Path";
var _ZK_PATHPRO_PCT = "PathPro %";
var _ZK_PATHPRO_ORIENT = "PathPro Orient";
var _ZK_PATHPRO_REV = "PathPro Reverse";
var _ZK_PATHPRO_CYCLE = "PathPro Cycle";
var _ZK_PATHPRO_OFF = "PathPro Offset";
var _ZK_PATHPRO_KEYS_F = 40;

function _zkPathProIsMatch(match) {
    return match === _ZK_PATHPRO_MATCH || match === _ZK_PATHPRO_OLD_MATCH || match === _ZK_PATHPRO_OLD_MATCH_K;
}

function _zkPathProOurs(expr) {
    return String(expr || "").indexOf(_ZK_PATHPRO_TAG) >= 0;
}

function _zkPathProCtrl(field, oldName, oldProp) {
    oldName = oldName || field;
    oldProp = oldProp || "Slider";
    if (typeof _skFxOrExpr === "function") {
        return _skFxOrExpr("", "PathPro", field, oldName, oldProp);
    }
    return "(function(){try{return effect(\"PathPro\")(\"" + field + "\")}catch(e){return effect(\"" + oldName + "\")(\"" + oldProp + "\")}})()";
}

function _zkPathProLyr(same, name) {
    if (same) return "thisLayer";
    return "(function(){try{return thisComp.layer(" + _zkQuote(name) + ")}catch(e){return null}})()";
}

function _zkPathProNeedXf(entries) {
    var i;
    for (i = 0; i < entries.length; i++) {
        if (entries[i].follow && entries[i].follow.groups && entries[i].follow.groups.length) return true;
    }
    return false;
}

function _zkPathProPtLines(follow) {
    var body, i, g;
    body = "try {\n";
    body += "if (lyr) {\n";
    body += "pt = lyr" + follow.suffix + ".pointOnPath(pct);\n";
    for (i = follow.groups.length - 1; i >= 0; i--) {
        g = "lyr" + follow.groups[i] + ".transform";
        body += "pt = skApply(pt, " + g + ".anchorPoint, " + g + ".position, " + g + ".scale, " + g + ".rotation);\n";
    }
    body += "}\n";
    body += "} catch (eMiss) { lyr = null; }\n";
    return body;
}

function _zkPathProTanLines(follow) {
    var body, i, g;
    body = "try {\n";
    body += "if (lyr) {\n";
    body += "tan = lyr" + follow.suffix + ".tangentOnPath(pct);\n";
    for (i = follow.groups.length - 1; i >= 0; i--) {
        g = "lyr" + follow.groups[i] + ".transform";
        body += "tan = skApply(tan, [0, 0], [0, 0], " + g + ".scale, " + g + ".rotation);\n";
    }
    body += "}\n";
    body += "} catch (eMiss) { lyr = null; }\n";
    return body;
}

function _zkPathProSwitch(entries, write) {
    var i, body;
    if (!entries.length) return "";
    if (entries.length === 1) {
        return "lyr = " + _zkPathProLyr(entries[0].same, entries[0].name) + ";\n" + write(entries[0]);
    }
    body = "";
    for (i = 0; i < entries.length; i++) {
        body += (i ? "else if" : "if") + " (idx == " + (i + 1) + ") {\n";
        body += "lyr = " + _zkPathProLyr(entries[i].same, entries[i].name) + ";\n";
        body += write(entries[i]);
        body += "}\n";
    }
    body += "else {\n";
    body += "lyr = " + _zkPathProLyr(entries[0].same, entries[0].name) + ";\n";
    body += write(entries[0]);
    body += "}\n";
    return body;
}

function _zkPathProMenuExpr() {
    return "(function(){try{return effect(\"Path\")(\"Menu\")}catch(e){return effect(\"PathPro\")(\"Path\")}})()";
}

function _zkPathProPctExpr() {
    return [
        "var idx = Math.round(" + _zkPathProMenuExpr() + ");",
        "if (idx < 1) idx = 1;",
        "var s = " + _zkPathProCtrl("Path %", _ZK_PATHPRO_PCT, "Slider") + ";",
        "var t = s;",
        "var cyc = " + _zkPathProCtrl("Cycle", _ZK_PATHPRO_CYCLE, "Checkbox") + ";",
        "if (cyc == 1) { try { t = s.loopOut(\"cycle\"); } catch (eCyc) {} }",
        "t = t + " + _zkPathProCtrl("Offset", _ZK_PATHPRO_OFF, "Slider") + ";",
        "if (cyc == 1 && (t > 100 || t < 0)) t = t - 100 * Math.floor(t / 100);",
        "if (" + _zkPathProCtrl("Reverse", _ZK_PATHPRO_REV, "Checkbox") + " == 1) t = 100 - t;",
        "var pct = t / 100;"
    ].join("\n");
}

function _zkPathProPosExpr(entries) {
    var body;
    if (!entries || !entries.length) return _ZK_PATHPRO_TAG + "\nvalue";
    body = _ZK_PATHPRO_TAG + "\n" + (_zkPathProNeedXf(entries) ? _zkXfFn() : "") +
        _zkPathProPctExpr() + "\n" +
        "var lyr, pt;\n" +
        _zkPathProSwitch(entries, function (entry) { return _zkPathProPtLines(entry.follow); }) +
        "if (!lyr) {\n" +
        "value;\n" +
        "} else {\n" +
        "pt = lyr.toComp(pt);\n" +
        "if (thisLayer.hasParent) pt = thisLayer.parent.fromComp(pt);\n" +
        "pt;\n" +
        "}";
    return body;
}

function _zkPathProRotExpr(entries) {
    if (!entries || !entries.length) return _ZK_PATHPRO_TAG + "\nvalue";
    return _ZK_PATHPRO_TAG + "\n" +
        "function lookAtMe(fromPt, toPt) {\n" +
        "var lkAt = lookAt(fromPt, toPt);\n" +
        "if (toPt[1] > fromPt[1]) return 180 - lkAt[1];\n" +
        "return lkAt[1];\n" +
        "}\n" +
        "var orientOn = " + _zkPathProCtrl("Orient", _ZK_PATHPRO_ORIENT, "Checkbox") + ";\n" +
        "var s = " + _zkPathProCtrl("Path %", _ZK_PATHPRO_PCT, "Slider") + ";\n" +
        "var cyc = " + _zkPathProCtrl("Cycle", _ZK_PATHPRO_CYCLE, "Checkbox") + ";\n" +
        "var n = s.numKeys;\n" +
        "var r = 0;\n" +
        "var vel, t0, t1, dt;\n" +
        "if (n > 0) {\n" +
        "t0 = s.key(1).time;\n" +
        "t1 = s.key(n).time;\n" +
        "dt = thisComp.frameDuration;\n" +
        "if (cyc == 1) {\n" +
        "vel = position.velocity;\n" +
        "if (length(vel) < 0.001) vel = position.velocityAtTime(time - dt);\n" +
        "} else if (time < t0) {\n" +
        "vel = position.velocityAtTime(t0);\n" +
        "} else if (time >= t1) {\n" +
        "vel = position.velocityAtTime(t1 - dt);\n" +
        "} else {\n" +
        "vel = position.velocity;\n" +
        "}\n" +
        "if (length(vel) > 0.0001) r = lookAtMe(position, position + normalize(vel));\n" +
        "}\n" +
        "if (orientOn == 1) {\n" +
        "value + r;\n" +
        "} else {\n" +
        "value;\n" +
        "}";
}

function _zkPathProIsMenuName(name) {
    name = String(name || "");
    if (name === _ZK_PATHPRO_MENU) return true;
    if (name.indexOf(_ZK_PATHPRO_MENU + " ") === 0) return true;
    if (name === "Dropdown Menu Control") return true;
    return false;
}

function _zkPathProIsMenuFx(fx) {
    if (!fx) return false;
    try { return _zkPathProIsMenuName(fx.name); } catch (eN) { return false; }
}

function _zkPathProFindMenu(layer) {
    var parade = null;
    var i, fx, found, n;
    found = null;
    try { parade = layer.Effects; } catch (eFxg) { parade = null; }
    if (!parade) {
        try { parade = layer.property("ADBE Effect Parade"); } catch (e) { parade = null; }
    }
    if (!parade) return null;
    try { n = parade.numProperties; } catch (eN) { n = 0; }
    for (i = 1; i <= n; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!_zkPathProIsMenuFx(fx)) continue;
        try {
            if (String(fx.name || "") === _ZK_PATHPRO_MENU) return fx;
        } catch (eNm) {}
        if (!found) found = fx;
    }
    return found;
}

function _zkPathProMenuItem(text) {
    var s = String(text || "Path");
    s = s.replace(/\|/g, "/").replace(/[\r\n\t]/g, " ").replace(/ +/g, " ");
    s = s.replace(/^[\s.]+|[\s.]+$/g, "");
    if (!s) s = "Path";
    if (s.length > 80) s = s.substring(0, 79);
    return s;
}

function _zkPathProEnsureMenu(layer, labels, index) {
    var fx = _zkPathProFindMenu(layer);
    var pro = null;
    var items = labels && labels.length ? labels : ["Path"];
    var i;
    for (i = 0; i < items.length; i++) items[i] = _zkPathProMenuItem(items[i]);
    if (fx) {
        try { fx.remove(); } catch (eRm) {}
        fx = null;
    }
    fx = _zkDropdown(layer, _ZK_PATHPRO_MENU, items, index);
    try {
        pro = _zkFindMatch(layer, _ZK_PATHPRO_MATCH);
        if (pro) fx.moveTo(pro.propertyIndex);
    } catch (eMove) {}
    return fx;
}

function _zkPathProCanKey(p) {
    var vt;
    if (!p) return false;
    try {
        if (typeof PropertyType !== "undefined" && p.propertyType !== PropertyType.PROPERTY) return false;
    } catch (eT) {}
    try { vt = p.propertyValueType; } catch (eV) { vt = null; }
    try {
        if (typeof PropertyValueType !== "undefined" && vt !== PropertyValueType.OneD) return false;
    } catch (eVt) {}
    try { if (p.canVaryOverTime === false) return false; } catch (eC) {}
    return true;
}

function _zkPathProPctProp(fx) {
    var p = null;
    var i, child, name, match;
    if (!fx) return null;
    if (typeof _skCompactSlot === "function") {
        try { p = _skCompactSlot(fx, _ZK_PATHPRO_MATCH, "0001"); } catch (eS) { p = null; }
    }
    if (_zkPathProCanKey(p)) return p;
    try { p = fx.property("Path %"); } catch (eN) { p = null; }
    if (_zkPathProCanKey(p)) return p;
    try {
        for (i = 1; i <= fx.numProperties; i++) {
            child = fx.property(i);
            try { name = String(child.name || ""); } catch (eNm) { name = ""; }
            try { match = String(child.matchName || ""); } catch (eM) { match = ""; }
            if (_zkPathProCanKey(child) && (name === "Path %" || match === _ZK_PATHPRO_MATCH + "-0001" || i === 1)) return child;
            try {
                if (child.numProperties) {
                    p = child.property(1);
                    if (_zkPathProCanKey(p) && (name === "Path %" || i === 1)) return p;
                }
            } catch (eCh) {}
        }
    } catch (eW) {}
    return null;
}

function _zkPathProKeys(layer, fx) {
    var p = null;
    var t0, t1, ease, dur, comp, n, k1, k2;
    if (!fx && layer) fx = _zkFindMatch(layer, _ZK_PATHPRO_MATCH);
    p = _zkPathProPctProp(fx);
    if (!p) return;
    try { n = p.numKeys; } catch (eK) { n = 0; }
    if (n >= 2) return;
    try {
        while (p.numKeys > 0) p.removeKey(1);
    } catch (eRm) {}
    try { comp = layer.containingComp; } catch (eC) { comp = null; }
    try { dur = comp ? comp.frameDuration : 0; } catch (eD) { dur = 0; }
    if (!(dur > 0)) dur = 1 / 24;
    try { t0 = layer.inPoint; } catch (eT) { t0 = 0; }
    t1 = t0 + (_ZK_PATHPRO_KEYS_F * dur);
    try { p.setValueAtTime(t0, 0); } catch (e0) {}
    try { p.setValueAtTime(t1, 100); } catch (e1) {}
    try { n = p.numKeys; } catch (eN2) { n = 0; }
    if (n < 2) {
        try { k1 = p.addKey(t0); p.setValueAtKey(k1, 0); } catch (eA0) {}
        try { k2 = p.addKey(t1); p.setValueAtKey(k2, 100); } catch (eA1) {}
    }
    try {
        if (typeof KeyframeInterpolationType !== "undefined") {
            p.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
            p.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
        }
    } catch (eI) {}
    try {
        ease = new KeyframeEase(0, 33);
        p.setTemporalEaseAtKey(1, [ease], [new KeyframeEase(0.75, 33)]);
        p.setTemporalEaseAtKey(2, [new KeyframeEase(0.75, 33)], [ease]);
    } catch (eE) {}
}

function _zkPathProLabel(layer, prop) {
    var parent = null;
    var name, idx, pathName;
    idx = 0;
    try { idx = Math.round(layer.index); } catch (eI) { idx = 0; }
    try { name = String(layer.name || "Layer"); } catch (e) { name = "Layer"; }
    try { parent = prop.propertyGroup(1); } catch (e2) { parent = null; }
    if (_zkMatch(prop, "ADBE Mask Shape")) {
        pathName = parent ? String(parent.name || "Mask") : "Mask";
    } else {
        pathName = parent ? String(parent.name || "Path") : "Path";
    }
    if (idx > 0) return idx + ". " + name + " / " + pathName;
    return name + " / " + pathName;
}

function _zkPathProScan(comp) {
    var out = [];
    var seen = {};
    var i, layer, bag, j, prop, follow, label, n;
    if (!comp) return out;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        bag = [];
        try { _zkCollect(layer.property("ADBE Mask Parade"), "ADBE Mask Shape", bag); } catch (eM) {}
        try { _zkCollect(layer.property("ADBE Root Vectors Group"), "ADBE Vector Shape", bag); } catch (eS) {}
        bag = _zkUniqueProps(bag);
        for (j = 0; j < bag.length; j++) {
            prop = bag[j];
            follow = _zkPathFollow(prop);
            if (!follow || follow.depth < 1) continue;
            label = _zkPathProLabel(layer, prop);
            if (seen[label]) {
                n = seen[label] + 1;
                seen[label] = n;
                label = label + " " + n;
            } else seen[label] = 1;
            out.push({
                layer: layer,
                prop: prop,
                follow: follow,
                label: label,
                key: _zkPropKey(prop)
            });
        }
    }
    return out;
}

function _zkPathProSelected(layers) {
    var found = [];
    var owners = [];
    var seen = {};
    var i, j, props, p, key;
    for (i = 0; i < layers.length; i++) {
        try { props = layers[i].selectedProperties; } catch (e) { props = []; }
        if (!props) continue;
        for (j = 0; j < props.length; j++) {
            p = props[j];
            if (!_zkMatch(p, "ADBE Vector Shape") && !_zkMatch(p, "ADBE Mask Shape")) continue;
            key = _zkPropKey(p);
            if (seen[key]) continue;
            seen[key] = 1;
            found.push(p);
            owners.push(layers[i]);
        }
    }
    if (found.length === 1) return { prop: found[0], layer: owners[0] };
    return null;
}

function _zkPathProIndex(scan, picked, layer) {
    var i, key, cur, fx, menu;
    if (picked && picked.prop) {
        key = _zkPropKey(picked.prop);
        for (i = 0; i < scan.length; i++) {
            if (scan[i].key === key) return i + 1;
        }
    }
    if (layer) {
        fx = _zkPathProFindMenu(layer);
        cur = 0;
        try { menu = fx ? fx.property(1) : null; } catch (eM) { menu = null; }
        try { if (menu) cur = Math.round(menu.value); } catch (e) { cur = 0; }
        if (cur >= 1 && cur <= scan.length) return cur;
    }
    return 1;
}

function _zkPathProEntries(scan, follower) {
    var out = [];
    var i, item, same, name;
    for (i = 0; i < scan.length; i++) {
        item = scan[i];
        same = false;
        name = "";
        try { name = String(item.layer.name || ""); } catch (eN) { name = ""; }
        try { same = !!(follower && item.layer && follower.index === item.layer.index); } catch (eS) { same = false; }
        out.push({ follow: item.follow, name: name, same: same });
    }
    return out;
}

function _zkPathProEnsureFx(layer, labels, index) {
    var fx, old;
    old = _zkFindMatch(layer, _ZK_PATHPRO_OLD_MATCH);
    if (old) {
        try { old.remove(); } catch (eOld) {}
    }
    old = _zkFindMatch(layer, _ZK_PATHPRO_OLD_MATCH_K);
    if (old) {
        try { old.remove(); } catch (eOldK) {}
    }
    fx = _zkFindMatch(layer, _ZK_PATHPRO_MATCH);
    if (!fx) {
        if (typeof _skApplyCompact === "function") {
            fx = _skApplyCompact(layer, _ZK_PATHPRO_FILE, _ZK_PATHPRO_MATCH, "PathPro");
        } else {
            throw new Error("Could not add PathPro");
        }
        try { _skSetCompact(fx, _ZK_PATHPRO_MATCH, "0002", 1); } catch (eOr) {}
    }
    try { fx.name = "PathPro"; } catch (eN) {}
    _zkPathProEnsureMenu(layer, labels, index);
    try { fx = _zkFindMatch(layer, _ZK_PATHPRO_MATCH) || fx; } catch (eFx) {}
    _zkPathProKeys(layer, fx);
    return fx;
}

function _zkPathProPosProp(layer) {
    var group = null;
    try { group = layer.property("ADBE Transform Group"); } catch (e) { group = null; }
    if (!group) return null;
    try { return group.property("ADBE Position"); } catch (ePos) { return null; }
}

function _zkPathProRotProp(layer) {
    var group = null;
    try { group = layer.property("ADBE Transform Group"); } catch (e) { group = null; }
    if (!group) return null;
    try { return group.property("ADBE Rotate Z"); } catch (eRot) { return null; }
}

function _zkPathProWritePos(prop, expr) {
    var sep = false;
    var x, y;
    if (!prop) return;
    try { sep = !!prop.dimensionsSeparated; } catch (eSep) { sep = false; }
    if (sep) {
        x = _zkSep(prop, 0);
        y = _zkSep(prop, 1);
        if (x) {
            x.expression = expr + "[0];";
            try { x.expressionEnabled = true; } catch (eX) {}
        }
        if (y) {
            y.expression = expr + "[1];";
            try { y.expressionEnabled = true; } catch (eY) {}
        }
        return;
    }
    prop.expression = expr + ";";
    try { prop.expressionEnabled = true; } catch (eOn) {}
}

function _zkPathProClearProp(prop) {
    var sep = false;
    var x, y, expr;
    if (!prop) return false;
    try { sep = !!prop.dimensionsSeparated; } catch (eSep) { sep = false; }
    if (sep) {
        x = _zkSep(prop, 0);
        y = _zkSep(prop, 1);
        expr = "";
        try { if (x) expr = String(x.expression || ""); } catch (eX) {}
        if (!_zkPathProOurs(expr)) {
            try { if (y) expr = String(y.expression || ""); } catch (eY) {}
        }
        if (!_zkPathProOurs(expr)) return false;
        try { if (x) { x.expression = ""; x.expressionEnabled = false; } } catch (eXc) {}
        try { if (y) { y.expression = ""; y.expressionEnabled = false; } } catch (eYc) {}
        return true;
    }
    try { expr = String(prop.expression || ""); } catch (eE) { expr = ""; }
    if (!_zkPathProOurs(expr)) return false;
    try { prop.expression = ""; prop.expressionEnabled = false; } catch (eC) {}
    return true;
}

function _zkPathProDropNamed(layer, name) {
    var fx, n;
    n = 0;
    while (n < 20) {
        fx = null;
        try { fx = layer.effect(name); } catch (e) { fx = null; }
        if (!fx) break;
        try { fx.remove(); } catch (eRm) { break; }
        n++;
    }
}

function _zkPathProDropFx(layer) {
    var names = {};
    var parade = null;
    var i, fx, name, match, n;
    names[_ZK_PATHPRO_PCT] = 1;
    names[_ZK_PATHPRO_ORIENT] = 1;
    names[_ZK_PATHPRO_REV] = 1;
    names[_ZK_PATHPRO_CYCLE] = 1;
    names[_ZK_PATHPRO_OFF] = 1;
    names.PathPro = 1;
    try { parade = layer.Effects; } catch (eFxg) { parade = null; }
    if (!parade) {
        try { parade = layer.property("ADBE Effect Parade"); } catch (e) { parade = null; }
    }
    if (parade) {
        try { n = parade.numProperties; } catch (eN) { n = 0; }
        for (i = n; i >= 1; i--) {
            try { fx = parade.property(i); } catch (eFx) { fx = null; }
            try { name = fx ? String(fx.name || "") : ""; } catch (eNm) { name = ""; }
            try { match = fx ? String(fx.matchName || "") : ""; } catch (eM) { match = ""; }
            if (!_zkPathProIsMatch(match) && !_zkPathProIsMenuFx(fx) && !names[name]) continue;
            try { fx.remove(); } catch (eRm) {}
        }
    }
    _zkPathProDropNamed(layer, _ZK_PATHPRO_MENU);
    _zkPathProDropNamed(layer, "Dropdown Menu Control");
    _zkPathProDropNamed(layer, "PathPro");
    for (i = 2; i <= 12; i++) _zkPathProDropNamed(layer, _ZK_PATHPRO_MENU + " " + i);
}

function _zkPathProHasFx(layer) {
    var fx;
    if (_zkFindMatch(layer, _ZK_PATHPRO_MATCH) || _zkFindMatch(layer, _ZK_PATHPRO_OLD_MATCH) || _zkFindMatch(layer, _ZK_PATHPRO_OLD_MATCH_K)) return true;
    if (_zkPathProFindMenu(layer)) return true;
    if (_zkFindEffect(layer, "PathPro")) return true;
    if (_zkFindEffect(layer, _ZK_PATHPRO_MENU) || _zkFindEffect(layer, "Dropdown Menu Control")) return true;
    try { fx = layer.effect(_ZK_PATHPRO_MENU); if (fx) return true; } catch (eP) {}
    if (_zkFindEffect(layer, _ZK_PATHPRO_PCT) || _zkFindEffect(layer, _ZK_PATHPRO_ORIENT) || _zkFindEffect(layer, _ZK_PATHPRO_REV) || _zkFindEffect(layer, _ZK_PATHPRO_CYCLE) || _zkFindEffect(layer, _ZK_PATHPRO_OFF)) return true;
    return false;
}

function _zkPathProUnlinkLayer(layer) {
    var pos, rot, cut, had;
    had = _zkPathProHasFx(layer);
    pos = _zkPathProPosProp(layer);
    rot = _zkPathProRotProp(layer);
    cut = _zkPathProClearProp(pos);
    if (_zkPathProClearProp(rot)) cut = true;
    _zkPathProDropFx(layer);
    return cut || had;
}

function _zkPathProDropLegacy(layer) {
    var names = {};
    var parade = null;
    var i, fx, name, match;
    names[_ZK_PATHPRO_PCT] = 1;
    names[_ZK_PATHPRO_ORIENT] = 1;
    names[_ZK_PATHPRO_REV] = 1;
    names[_ZK_PATHPRO_CYCLE] = 1;
    names[_ZK_PATHPRO_OFF] = 1;
    try { parade = layer.property("ADBE Effect Parade"); } catch (e) { parade = null; }
    if (!parade) return;
    for (i = parade.numProperties; i >= 1; i--) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        try { name = fx ? String(fx.name || "") : ""; } catch (eN) { name = ""; }
        try { match = fx ? String(fx.matchName || "") : ""; } catch (eM) { match = ""; }
        if (_zkPathProIsMatch(match)) continue;
        if (!names[name]) continue;
        try { fx.remove(); } catch (eRm) {}
    }
}

function _zkPathProLinkLayer(layer, scan, labels, index) {
    var pos, rot, entries, expr;
    pos = _zkPathProPosProp(layer);
    if (!pos) return false;
    try { layer.autoOrient = AutoOrientType.NO_AUTO_ORIENT; } catch (eA) {}
    _zkPathProEnsureFx(layer, labels, index);
    _zkPathProDropLegacy(layer);
    entries = _zkPathProEntries(scan, layer);
    expr = _zkPathProPosExpr(entries);
    _zkPathProWritePos(pos, expr);
    rot = _zkPathProRotProp(layer);
    if (rot) {
        try {
            rot.expression = _zkPathProRotExpr(entries);
            rot.expressionEnabled = true;
        } catch (eR) {}
    }
    _zkPathProKeys(layer, _zkFindMatch(layer, _ZK_PATHPRO_MATCH));
    return true;
}

function _zkPathProFollowers(layers, pathLayer) {
    var out = [];
    var i;
    if (!pathLayer || layers.length === 1) return layers;
    for (i = 0; i < layers.length; i++) {
        if (layers[i] === pathLayer) continue;
        out.push(layers[i]);
    }
    return out.length ? out : layers;
}

function _zkPathProRestoreSel(layers) {
    var comp = null;
    var i;
    if (!layers || !layers.length) return;
    try { comp = layers[0].containingComp; } catch (e) { comp = null; }
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    for (i = 0; i < layers.length; i++) {
        try { layers[i].selected = true; } catch (eOn) {}
    }
}

function _zkPathPro(alt) {
    var layers = _zkLayers();
    var comp, scan, labels, picked, pathLayer, targets, done, i, layer, index;
    if (alt) {
        done = 0;
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            _zkUnlocked(layer, function () {
                if (_zkPathProUnlinkLayer(layer)) done++;
            });
        }
        if (!done) throw new Error("No PathPro on these layers");
        return done === 1 ? "PathPro removed" : ("PathPro removed from " + done + " layers");
    }
    try { comp = layers[0].containingComp; } catch (eC) { comp = _zkComp(); }
    scan = _zkPathProScan(comp);
    if (!scan.length) throw new Error("No mask or Bezier path in this comp. Convert a rectangle or ellipse to a Bezier path first.");
    labels = [];
    for (i = 0; i < scan.length; i++) labels.push(_zkPathProMenuItem(scan[i].label || "Path"));
    picked = _zkPathProSelected(layers);
    pathLayer = picked ? (picked.layer || (picked.prop && _zkPathFollow(picked.prop).layer)) : null;
    targets = _zkPathProFollowers(layers, pathLayer);
    done = 0;
    for (i = 0; i < targets.length; i++) {
        layer = targets[i];
        index = _zkPathProIndex(scan, picked, layer);
        if (index < 1 || index > scan.length) index = 1;
        _zkUnlocked(layer, function () {
            if (_zkPathProLinkLayer(layer, scan, labels, index)) done++;
        });
    }
    _zkPathProRestoreSel(layers);
    if (!done) throw new Error("Select layers to attach");
    if (done === 1) return "PathPro. Path menu and Path % are on the effect";
    return "PathPro on " + done + " layers. Path menu and Path % are on the effect";
}

function _zkIds(comp) {
    var map = {};
    var i;
    for (i = 1; i <= comp.numLayers; i++) map[comp.layer(i).id] = 1;
    return map;
}

function _zkNameArtboard(name) {
    return /artboard/i.test(String(name || ""));
}

function _zkNameRect(name) {
    return /^rectangle\b/i.test(String(name || ""));
}

function _zkCloseSize(w, h, tw, th) {
    return Math.abs(w - tw) < 3 && Math.abs(h - th) < 3;
}

function _zkIsPlate(group, layer, comp) {
    var contents, i, child, shapes, b, w, h, rect, size;
    if (!_zkMatch(group, "ADBE Vector Group")) return false;
    if (!_zkNameArtboard(group.name) && !_zkNameRect(group.name)) return false;
    contents = group.property("ADBE Vectors Group");
    if (!contents) return false;
    shapes = 0;
    for (i = 1; i <= contents.numProperties; i++) {
        child = contents.property(i);
        if (_zkMatch(child, "ADBE Vector Group")) return false;
        if (_zkMatch(child, "ADBE Vector Shape - Group") || _zkMatch(child, "ADBE Vector Shape - Rect") || _zkMatch(child, "ADBE Vector Shape - Ellipse")) shapes++;
    }
    if (shapes !== 1) return false;
    b = _zkGroupLocalBounds(group, comp.time);
    if (!b || !b.ok) return false;
    w = b.maxx - b.minx;
    h = b.maxy - b.miny;
    try { rect = layer.sourceRectAtTime(comp.time, false); } catch (e) { rect = null; }
    size = rect && rect.width ? _zkCloseSize(w, h, rect.width, rect.height) : false;
    return size || _zkCloseSize(w, h, comp.width, comp.height);
}

function _zkPathBox(shapeGroup) {
    var prop, path, verts, inn, outt, i, t, minx, miny, maxx, maxy, v, straight;
    if (!_zkMatch(shapeGroup, "ADBE Vector Shape - Group")) return null;
    try { prop = shapeGroup.property("ADBE Vector Shape"); } catch (e0) { return null; }
    try { path = prop.value; } catch (e1) { return null; }
    if (!path || !path.vertices) return null;
    verts = path.vertices;
    if (!verts.length) return null;
    straight = verts.length === 4;
    inn = path.inTangents;
    outt = path.outTangents;
    if (straight && inn && outt) {
        for (i = 0; i < 4; i++) {
            t = Math.abs(inn[i][0]) + Math.abs(inn[i][1]) + Math.abs(outt[i][0]) + Math.abs(outt[i][1]);
            if (t > 0.5) straight = false;
        }
    } else {
        straight = false;
    }
    minx = maxx = verts[0][0];
    miny = maxy = verts[0][1];
    for (i = 1; i < verts.length; i++) {
        v = verts[i];
        if (v[0] < minx) minx = v[0];
        if (v[0] > maxx) maxx = v[0];
        if (v[1] < miny) miny = v[1];
        if (v[1] > maxy) maxy = v[1];
    }
    return { n: verts.length, straight: straight, w: maxx - minx, h: maxy - miny };
}

function _zkDropPlates(contents) {
    var i, box, other, w, h, area, marks, n;
    if (!contents) return 0;
    try { if (contents.numProperties < 2) return 0; } catch (eN) { return 0; }
    marks = [];
    for (i = 1; i <= contents.numProperties; i++) {
        box = _zkPathBox(contents.property(i));
        if (!box || !box.straight) {
            marks.push(0);
            continue;
        }
        other = { w: 0, h: 0, area: 0 };
        w = 0;
        h = 0;
        area = 0;
        var j, sib;
        for (j = 1; j <= contents.numProperties; j++) {
            if (j === i) continue;
            sib = _zkPathBox(contents.property(j));
            if (!sib) continue;
            if (sib.w > w) w = sib.w;
            if (sib.h > h) h = sib.h;
            if (sib.w * sib.h > area) area = sib.w * sib.h;
        }
        other.w = w;
        other.h = h;
        other.area = area;
        if (other.area > 1 && box.w > other.w && box.h > other.h && box.w * box.h >= other.area * 2) marks.push(1);
        else marks.push(0);
    }
    n = 0;
    for (i = contents.numProperties; i >= 1; i--) {
        if (!marks[i - 1]) continue;
        if (i < contents.numProperties && _zkMatch(contents.property(i + 1), "ADBE Vector Filter - Merge")) {
            try { contents.property(i + 1).remove(); } catch (eM) {}
        }
        try { contents.property(i).remove(); n++; } catch (eR) {}
    }
    return n;
}

function _zkStripGroup(group, layer, comp) {
    var contents, i, n;
    if (!_zkMatch(group, "ADBE Vector Group")) return 0;
    if (_zkIsPlate(group, layer, comp)) {
        group.remove();
        return 1;
    }
    contents = group.property("ADBE Vectors Group");
    if (!contents) return 0;
    n = _zkDropPlates(contents);
    for (i = contents.numProperties; i >= 1; i--) {
        n += _zkStripGroup(contents.property(i), layer, comp);
    }
    return n;
}

function _zkStripArtboards(layer) {
    var contents, i, n, comp;
    if (!(layer instanceof ShapeLayer)) return 0;
    comp = layer.containingComp;
    contents = layer.property("ADBE Root Vectors Group");
    if (!contents) return 0;
    n = 0;
    for (i = contents.numProperties; i >= 1; i--) {
        n += _zkStripGroup(contents.property(i), layer, comp);
    }
    return n;
}

function _zkArtboard() {
    var layers = _zkLayers();
    var n = 0;
    var i, shapes;
    shapes = 0;
    for (i = 0; i < layers.length; i++) {
        if (layers[i] instanceof ShapeLayer) {
            shapes++;
            n += _zkStripArtboards(layers[i]);
        }
    }
    if (!shapes) throw new Error("Select shape layers");
    if (!n) return "No artboard rectangle found";
    return "Removed " + n + (n === 1 ? " artboard" : " artboards");
}

function _zkShapesFromVector(alt, shift) {
    var comp = _zkComp();
    var before = _zkIds(comp);
    var selected = {};
    var layers = _zkSelected(comp);
    var id = 0;
    var i, layer, created, removed, boards, cmdOk;
    if (!layers.length) throw new Error("Select a vector layer");
    for (i = 0; i < layers.length; i++) selected[layers[i].id] = 1;
    try { id = app.findMenuCommandId("Create Shapes from Vector Layer"); } catch (eId) { id = 0; }
    if (!id) id = 3973;
    try { cmdOk = app.executeCommand(id); } catch (eCmd) { cmdOk = false; }
    created = [];
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (!before[layer.id]) created.push(layer);
    }
    if (!created.length) throw new Error("Select an Illustrator, SVG or PDF layer");
    boards = 0;
    if (shift) {
        for (i = 0; i < created.length; i++) boards += _zkStripArtboards(created[i]);
    }
    removed = 0;
    if (alt) {
        for (i = comp.numLayers; i >= 1; i--) {
            layer = comp.layer(i);
            if (selected[layer.id] && before[layer.id] && !(layer instanceof ShapeLayer)) {
                try { layer.remove(); removed++; } catch (eRm) {}
            }
        }
    }
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    for (i = 0; i < created.length; i++) {
        try { if (created[i].containingComp) created[i].selected = true; } catch (eOn) {}
    }
    var msg = "Created " + created.length + (created.length === 1 ? " shape layer" : " shape layers");
    if (alt && removed) msg += ". Source removed";
    if (shift) msg += boards ? (". Artboards removed: " + boards) : ". No artboard rectangle";
    return msg;
}

function _zkCopyValue(src, dst) {
    var n = 0;
    var k;
    try { n = src.numKeys; } catch (e) { n = 0; }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            try { dst.setValueAtTime(src.keyTime(k), src.keyValue(k)); } catch (e1) {}
            try {
                dst.setInterpolationTypeAtKey(k, src.keyInInterpolationType(k), src.keyOutInterpolationType(k));
            } catch (e2) {}
        }
    } else {
        try { dst.setValue(src.value); } catch (e3) {}
    }
    try {
        if (src.expression && src.expression !== "") {
            dst.expression = src.expression;
            dst.expressionEnabled = src.expressionEnabled !== false;
        }
    } catch (e4) {}
}

function _zkChildMatch(group, match) {
    var i, child;
    try {
        for (i = 1; i <= group.numProperties; i++) {
            child = group.property(i);
            if (child.matchName === match) return child;
        }
    } catch (e) {}
    return null;
}

function _zkCopyTree(src, dst) {
    var i, srcChild, dstChild, bag;
    if (!src || !dst) return;
    if (_zkKind(src) === PropertyType.PROPERTY) {
        _zkCopyValue(src, dst);
        return;
    }
    bag = _zkMatch(src, "ADBE Root Vectors Group") || _zkMatch(src, "ADBE Vectors Group");
    if (!bag) {
        try { dst.name = src.name; } catch (eN) {}
    }
    try { dst.enabled = src.enabled; } catch (eE) {}
    if (_zkKind(src) === PropertyType.NAMED_GROUP) {
        for (i = 1; i <= src.numProperties; i++) {
            srcChild = src.property(i);
            dstChild = _zkChildMatch(dst, srcChild.matchName);
            if (!dstChild) {
                try { dstChild = dst.addProperty(srcChild.matchName); } catch (eA) { dstChild = null; }
            }
            if (dstChild) _zkCopyTree(srcChild, dstChild);
        }
        return;
    }
    for (i = 1; i <= src.numProperties; i++) {
        srcChild = src.property(i);
        try { dstChild = dst.addProperty(srcChild.matchName); } catch (eAdd) { dstChild = null; }
        if (!dstChild) continue;
        try { dstChild.name = srcChild.name; } catch (eNm) {}
        _zkCopyTree(srcChild, dstChild);
    }
}

function _zkXformTimes(layer) {
    var times = [];
    var xform = layer.property("ADBE Transform Group");
    _zkPushKeys(times, layer.position);
    _zkPushKeys(times, _zkSep(layer.position, 0));
    _zkPushKeys(times, _zkSep(layer.position, 1));
    if (xform) {
        _zkPushKeys(times, xform.property("ADBE Anchor Point"));
        _zkPushKeys(times, xform.property("ADBE Scale"));
        _zkPushKeys(times, xform.property("ADBE Rotate Z"));
        _zkPushKeys(times, xform.property("ADBE Opacity"));
    }
    if (!times.length) times.push(layer.containingComp.time);
    return times;
}

function _zkWorld(layer, t) {
    var o = _zkToComp(layer, [0, 0], t);
    var x = _zkToComp(layer, [100, 0], t);
    var y = _zkToComp(layer, [0, 100], t);
    var vx0 = x[0] - o[0];
    var vx1 = x[1] - o[1];
    var vy0 = y[0] - o[0];
    var vy1 = y[1] - o[1];
    return {
        pos: [o[0], o[1]],
        scale: [Math.sqrt(vx0 * vx0 + vx1 * vx1), Math.sqrt(vy0 * vy0 + vy1 * vy1)],
        rot: Math.atan2(vx1, vx0) * 180 / Math.PI
    };
}

function _zkBakeGroup(layer, group) {
    var tr = group.property("ADBE Vector Transform Group");
    var times = _zkXformTimes(layer);
    var pos = tr.property("ADBE Vector Position");
    var scale = tr.property("ADBE Vector Scale");
    var rot = tr.property("ADBE Vector Rotation");
    var op = tr.property("ADBE Vector Opacity");
    var i, w, keyed;
    tr.property("ADBE Vector Anchor").setValue([0, 0]);
    keyed = false;
    try {
        if (layer.position.numKeys > 0) keyed = true;
    } catch (eK) {}
    if (!keyed && times.length === 1) {
        w = _zkWorld(layer, times[0]);
        pos.setValue(w.pos);
        scale.setValue(w.scale);
        rot.setValue(w.rot);
    } else {
        for (i = 0; i < times.length; i++) {
            w = _zkWorld(layer, times[i]);
            pos.setValueAtTime(times[i], w.pos);
            scale.setValueAtTime(times[i], w.scale);
            rot.setValueAtTime(times[i], w.rot);
        }
    }
    try { _zkCopyValue(layer.opacity, op); } catch (eOp) {}
    try { group.name = layer.name; } catch (eN) {}
}

function _zkMerge(alt) {
    var layers = _zkLayers();
    var shapes = [];
    var i, comp, neu, contents, wrapper, masked, top, minIn, maxOut;
    for (i = 0; i < layers.length; i++) {
        if (layers[i] instanceof ShapeLayer) shapes.push(layers[i]);
    }
    if (shapes.length < 2) throw new Error("Select at least two shape layers");
    comp = shapes[0].containingComp;
    neu = comp.layers.addShape();
    neu.name = _zkUniqueName(comp, "Merged");
    neu.anchorPoint.setValue([0, 0]);
    neu.position.setValue([0, 0]);
    neu.scale.setValue([100, 100]);
    try { neu.rotation.setValue(0); } catch (eRot) {}
    try { neu.label = shapes[0].label; } catch (eLab) {}
    contents = neu.property("ADBE Root Vectors Group");
    masked = false;
    minIn = shapes[0].inPoint;
    maxOut = shapes[0].outPoint;
    top = shapes[0];
    for (i = 0; i < shapes.length; i++) {
        if (shapes[i].inPoint < minIn) minIn = shapes[i].inPoint;
        if (shapes[i].outPoint > maxOut) maxOut = shapes[i].outPoint;
        if (shapes[i].index < top.index) top = shapes[i];
        try {
            if (shapes[i].mask && shapes[i].mask.numProperties) masked = true;
        } catch (eM) {}
        wrapper = contents.addProperty("ADBE Vector Group");
        wrapper.name = shapes[i].name;
        _zkCopyTree(shapes[i].property("ADBE Root Vectors Group"), wrapper.property("ADBE Vectors Group"));
        _zkBakeGroup(shapes[i], wrapper);
    }
    try { neu.startTime = 0; } catch (eSt) {}
    try { neu.inPoint = minIn; } catch (eIn) {}
    try { neu.outPoint = maxOut; } catch (eOut) {}
    try { neu.moveBefore(top); } catch (eMv) {}
    if (!alt) {
        for (i = shapes.length - 1; i >= 0; i--) {
            try { shapes[i].remove(); } catch (eRm) {}
        }
    }
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { neu.selected = true; } catch (eOn) {}
    if (masked && !alt) return "Merged " + shapes.length + " shape layers. Masks were not copied";
    if (alt) return "Merged " + shapes.length + " shape layers. Originals kept";
    return "Merged " + shapes.length + " shape layers";
}

function _zkIndexPath(prop) {
    var path = [];
    var cur = prop;
    while (cur) {
        try {
            if (!cur.parentProperty) break;
            path.unshift(cur.propertyIndex);
            cur = cur.parentProperty;
        } catch (e) { break; }
    }
    return path;
}

function _zkByPath(layer, path) {
    var cur = layer;
    var i;
    for (i = 0; i < path.length; i++) {
        try { cur = cur.property(path[i]); } catch (e) { return null; }
    }
    return cur;
}

function _zkSameOrInside(parent, target) {
    var cur;
    if (_zkSameProp(parent, target)) return true;
    try { if (!parent.numProperties) return false; } catch (e) { return false; }
    cur = target;
    while (cur) {
        if (_zkSameProp(cur, parent)) return true;
        try { cur = cur.parentProperty; } catch (e2) { break; }
    }
    return false;
}

function _zkPruneTo(layer, contentsPath, keepPath) {
    var contents, i, child, childPath, n;
    contents = _zkByPath(layer, contentsPath);
    if (!contents) return;
    try { n = contents.numProperties; } catch (eN) { return; }
    for (i = n; i >= 1; i--) {
        contents = _zkByPath(layer, contentsPath);
        if (!contents) return;
        try { child = contents.property(i); } catch (eChild) { continue; }
        childPath = _zkIndexKey(child);
        if (childPath && childPath === keepPath) continue;
        if (childPath && keepPath.indexOf(childPath + "/") === 0) {
            if (_zkMatch(child, "ADBE Vector Group")) {
                try { _zkPruneTo(layer, _zkIndexPath(child.property("ADBE Vectors Group")), keepPath); } catch (eIn) {}
            }
        } else {
            try { child.remove(); } catch (e) {}
        }
    }
}

function _zkRootGroups(layer) {
    var contents = layer.property("ADBE Root Vectors Group");
    var list = [];
    var i;
    if (!contents) return list;
    for (i = 1; i <= contents.numProperties; i++) list.push(contents.property(i));
    return list;
}

function _zkExtract(alt) {
    var layers = _zkLayers();
    var made = [];
    var i, j, layer, targets, props, g, dup, path, keep, comp;
    comp = null;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        if (!(layer instanceof ShapeLayer)) continue;
        comp = layer.containingComp;
        targets = [];
        try { props = layer.selectedProperties; } catch (eP) { props = []; }
        if (props) {
            for (j = 0; j < props.length; j++) {
                g = _zkOwningGroup(props[j]);
                if (g) _zkPushSame(targets, g);
            }
        }
        if (!targets.length) targets = _zkRootGroups(layer);
        if (!targets.length) continue;
        for (j = 0; j < targets.length; j++) {
            path = _zkIndexPath(targets[j]);
            dup = layer.duplicate();
            keep = _zkByPath(dup, path);
            if (!keep) {
                try { dup.remove(); } catch (eBad) {}
                continue;
            }
            dup.name = _zkUniqueName(comp, targets[j].name || layer.name);
            _zkPruneTo(dup, _zkIndexPath(dup.property("ADBE Root Vectors Group")), _zkIndexKey(keep));
            made.push(dup);
        }
        if (!alt) {
            try { layer.remove(); } catch (eRm) {}
        }
    }
    if (!made.length) throw new Error("Select shape layers");
    if (comp) {
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
    }
    for (i = 0; i < made.length; i++) {
        try { made[i].selected = true; } catch (eOn) {}
    }
    if (alt) return "Extracted " + made.length + (made.length === 1 ? " shape" : " shapes") + ". Original kept";
    return "Extracted " + made.length + (made.length === 1 ? " shape" : " shapes");
}

function _zkNudgePos(layer, dx, dy) {
    if (_zkExprOn(layer.position)) return false;
    _zkUnlocked(layer, function () {
        _zkShiftVec(layer.position, dx, dy);
    });
    return true;
}

function _zkNudgeMasks(layer, dx, dy) {
    var parade, i, mask, path, n, k, shape, v, j;
    try { parade = layer.property("ADBE Mask Parade"); } catch (e) { return; }
    if (!parade) return;
    for (i = 1; i <= parade.numProperties; i++) {
        mask = parade.property(i);
        path = mask.property("ADBE Mask Shape");
        if (!path || _zkExprOn(path)) continue;
        try { n = path.numKeys; } catch (eN) { n = 0; }
        if (n > 0) {
            for (k = 1; k <= n; k++) {
                try {
                    shape = path.keyValue(k);
                    v = shape.vertices;
                    for (j = 0; j < v.length; j++) {
                        v[j] = [v[j][0] + dx, v[j][1] + dy];
                    }
                    shape.vertices = v;
                    path.setValueAtKey(k, shape);
                } catch (eK) {}
            }
        } else {
            try {
                shape = path.value;
                v = shape.vertices;
                for (j = 0; j < v.length; j++) v[j] = [v[j][0] + dx, v[j][1] + dy];
                shape.vertices = v;
                path.setValue(shape);
            } catch (eV) {}
        }
    }
}

function _zkForUsers(src, fn) {
    var i, c, j, layer;
    for (i = 1; i <= app.project.numItems; i++) {
        c = app.project.item(i);
        if (!(c instanceof CompItem)) continue;
        for (j = 1; j <= c.numLayers; j++) {
            layer = c.layer(j);
            try {
                if (layer.source === src) fn(layer);
            } catch (e) {}
        }
    }
}

function _zkLayerSourceTime(layer, parentTime) {
    var stretch = 100;
    var start = 0;
    var remap = null;
    var v;
    try { stretch = Number(layer.stretch); } catch (e) {}
    try { start = Number(layer.startTime); } catch (e2) {}
    if (!(stretch > 0)) stretch = 100;
    try { remap = layer.property("ADBE Time Remapping"); } catch (e3) { remap = null; }
    if (remap) {
        try {
            v = remap.valueAtTime(parentTime, false);
            if (typeof v === "number" && v === v) return v;
        } catch (e4) {}
    }
    return (parentTime - start) * (stretch / 100);
}

function _zkSkipPixel(layer) {
    try { if (!layer.enabled || layer.guideLayer || layer.nullLayer || layer.adjustmentLayer) return true; } catch (e) {}
    try { if (layer instanceof CameraLayer || layer instanceof LightLayer) return true; } catch (e2) {}
    return false;
}

function _zkSourceCorners(layer, time) {
    var src = null;
    var rect = null;
    try { src = layer.source; } catch (e) { src = null; }
    if (src instanceof CompItem) return null;
    try { rect = layer.sourceRectAtTime(time, false); } catch (eR) { rect = null; }
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    return [
        [rect.left, rect.top],
        [rect.left + rect.width, rect.top],
        [rect.left, rect.top + rect.height],
        [rect.left + rect.width, rect.top + rect.height]
    ];
}

function _zkUnionPoint(box, x, y) {
    if (!box) return { minx: x, miny: y, maxx: x, maxy: y };
    if (x < box.minx) box.minx = x;
    if (y < box.miny) box.miny = y;
    if (x > box.maxx) box.maxx = x;
    if (y > box.maxy) box.maxy = y;
    return box;
}

// After Effects 2026 reports a precomp's sourceRect as the whole frame,
// so the pixels are measured from the layers inside.
function _zkCompBounds(comp, time, depth) {
    var box = null;
    var i, layer, src, inner, corners, k, p;
    if (!comp || depth > 6) return null;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_zkSkipPixel(layer)) continue;
        try {
            if (time < layer.inPoint - 0.001 || time >= layer.outPoint - 0.0001) continue;
        } catch (eT) {}
        src = null;
        try { src = layer.source; } catch (eS) { src = null; }
        if (src instanceof CompItem) {
            inner = _zkCompBounds(src, _zkLayerSourceTime(layer, time), depth + 1);
            corners = inner ? [
                [inner.minx, inner.miny],
                [inner.maxx, inner.miny],
                [inner.minx, inner.maxy],
                [inner.maxx, inner.maxy]
            ] : null;
        } else {
            corners = _zkSourceCorners(layer, time);
        }
        if (!corners) continue;
        for (k = 0; k < corners.length; k++) {
            p = null;
            try {
                p = _zkAtTime(comp, time, function () {
                    return layer.sourcePointToComp(corners[k]);
                });
            } catch (eP) { p = null; }
            if (!p || typeof p.length !== "number") continue;
            box = _zkUnionPoint(box, p[0], p[1]);
        }
    }
    return box;
}

function _zkCopyVec(v) {
    var out = [];
    var i;
    if (!v || typeof v.length !== "number") return null;
    for (i = 0; i < v.length; i++) out[i] = v[i];
    return out;
}

function _zkCopyPt(p) {
    if (!p || typeof p.length !== "number") return [0, 0];
    return [p[0], p[1]];
}

function _zkCopyShape(shape) {
    var v = shape.vertices;
    var inn = shape.inTangents;
    var outt = shape.outTangents;
    var copy = { vertices: [], inTangents: [], outTangents: [], closed: !!shape.closed };
    var j;
    for (j = 0; j < v.length; j++) {
        copy.vertices.push(_zkCopyPt(v[j]));
        copy.inTangents.push(inn && inn[j] ? _zkCopyPt(inn[j]) : [0, 0]);
        copy.outTangents.push(outt && outt[j] ? _zkCopyPt(outt[j]) : [0, 0]);
    }
    return copy;
}

function _zkShapeShifted(copy, dx, dy) {
    var shape = new Shape();
    var v = [];
    var inn = [];
    var outt = [];
    var j;
    for (j = 0; j < copy.vertices.length; j++) {
        v.push([copy.vertices[j][0] + dx, copy.vertices[j][1] + dy]);
        inn.push(copy.inTangents[j]);
        outt.push(copy.outTangents[j]);
    }
    shape.vertices = v;
    shape.inTangents = inn;
    shape.outTangents = outt;
    shape.closed = copy.closed;
    return shape;
}

function _zkSnapScalar(prop) {
    var n = 0;
    var k, snap;
    if (!prop || _zkExprOn(prop)) return null;
    snap = { keys: null, value: null };
    try { n = prop.numKeys; } catch (e) { n = 0; }
    if (n > 0) {
        snap.keys = [];
        for (k = 1; k <= n; k++) snap.keys.push(prop.keyValue(k));
    } else {
        snap.value = prop.value;
    }
    return snap;
}

function _zkWriteScalar(prop, snap, d) {
    var k;
    if (!prop || !snap) return;
    if (snap.keys) {
        for (k = 0; k < snap.keys.length; k++) {
            try { prop.setValueAtKey(k + 1, snap.keys[k] + d); } catch (e) {}
        }
    } else {
        try { prop.setValue(snap.value + d); } catch (e2) {}
    }
}

// After Effects 2026 rescales a precomp's anchor and masks by itself when the
// comp size changes. Snapshot first, then write the old value shifted once.
function _zkSnapAnchor(layer) {
    var prop = null;
    var n = 0;
    var k, snap;
    try { prop = layer.anchorPoint; } catch (e) { prop = null; }
    if (!prop || _zkExprOn(prop)) return null;
    snap = { sep: false, keys: null, value: null, x: null, y: null };
    try { snap.sep = !!prop.dimensionsSeparated; } catch (e2) {}
    if (snap.sep) {
        snap.x = _zkSnapScalar(_zkSep(prop, 0));
        snap.y = _zkSnapScalar(_zkSep(prop, 1));
        return snap;
    }
    try { n = prop.numKeys; } catch (e3) { n = 0; }
    if (n > 0) {
        snap.keys = [];
        for (k = 1; k <= n; k++) snap.keys.push(_zkCopyVec(prop.keyValue(k)));
    } else {
        snap.value = _zkCopyVec(prop.value);
    }
    return snap;
}

function _zkWriteAnchor(layer, snap, dx, dy) {
    var prop = null;
    var k;
    if (!snap) return;
    try { prop = layer.anchorPoint; } catch (e) { prop = null; }
    if (!prop || _zkExprOn(prop)) return;
    if (snap.sep) {
        _zkWriteScalar(_zkSep(prop, 0), snap.x, dx);
        _zkWriteScalar(_zkSep(prop, 1), snap.y, dy);
        return;
    }
    if (snap.keys) {
        for (k = 0; k < snap.keys.length; k++) {
            try { prop.setValueAtKey(k + 1, _zkWithDelta(snap.keys[k], dx, dy)); } catch (eK) {}
        }
    } else if (snap.value) {
        try { prop.setValue(_zkWithDelta(snap.value, dx, dy)); } catch (eV) {}
    }
}

function _zkSnapMasks(layer) {
    var parade = null;
    var list = [];
    var i, mask, path, n, k, item;
    try { parade = layer.property("ADBE Mask Parade"); } catch (e) { parade = null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        mask = parade.property(i);
        path = mask.property("ADBE Mask Shape");
        if (!path || _zkExprOn(path)) continue;
        item = { index: i, keys: null, value: null };
        try { n = path.numKeys; } catch (eN) { n = 0; }
        if (n > 0) {
            item.keys = [];
            for (k = 1; k <= n; k++) item.keys.push(_zkCopyShape(path.keyValue(k)));
        } else {
            item.value = _zkCopyShape(path.value);
        }
        list.push(item);
    }
    return list.length ? list : null;
}

function _zkWriteMasks(layer, list, dx, dy) {
    var parade = null;
    var i, item, path, k;
    if (!list) return;
    try { parade = layer.property("ADBE Mask Parade"); } catch (e) { parade = null; }
    if (!parade) return;
    for (i = 0; i < list.length; i++) {
        item = list[i];
        try { path = parade.property(item.index).property("ADBE Mask Shape"); } catch (eP) { path = null; }
        if (!path || _zkExprOn(path)) continue;
        if (item.keys) {
            for (k = 0; k < item.keys.length; k++) {
                try { path.setValueAtKey(k + 1, _zkShapeShifted(item.keys[k], dx, dy)); } catch (eK) {}
            }
        } else if (item.value) {
            try { path.setValue(_zkShapeShifted(item.value, dx, dy)); } catch (eV) {}
        }
    }
}

function _zkCrop() {
    var layers = _zkLayers();
    var seen = {};
    var cropped = 0;
    var stuck = 0;
    var i, layer, src, t, box, left, top, right, bottom, w, h, li, inner, moved, users, u;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        try { src = layer.source; } catch (eS) { src = null; }
        if (!(src instanceof CompItem)) continue;
        try { if (layer.collapseTransformation) throw new Error("Turn off Collapse Transformations on the precomp"); } catch (eCol) {
            if (_zkMsg(eCol).indexOf("Collapse Transformations") >= 0) throw eCol;
        }
        if (seen[src.id]) continue;
        seen[src.id] = 1;
        t = layer.containingComp.time;
        box = _zkCompBounds(src, _zkLayerSourceTime(layer, t), 0);
        if (!box) continue;
        left = Math.floor(box.minx);
        top = Math.floor(box.miny);
        right = Math.ceil(box.maxx);
        bottom = Math.ceil(box.maxy);
        w = Math.max(1, right - left);
        h = Math.max(1, bottom - top);
        if (Math.abs(left) < 0.5 && Math.abs(top) < 0.5 && Math.abs(w - src.width) < 1 && Math.abs(h - src.height) < 1) continue;
        users = [];
        _zkForUsers(src, function (user) {
            users.push({ layer: user, anchor: _zkSnapAnchor(user), masks: _zkSnapMasks(user) });
        });
        for (li = 1; li <= src.numLayers; li++) {
            inner = src.layer(li);
            try { if (inner.parent) continue; } catch (ePar) {}
            moved = true;
            try { moved = _zkNudgePos(inner, -left, -top); } catch (eMv) { moved = false; }
            if (!moved) stuck++;
        }
        src.width = w;
        src.height = h;
        for (u = 0; u < users.length; u++) {
            _zkWriteAnchor(users[u].layer, users[u].anchor, -left, -top);
            _zkWriteMasks(users[u].layer, users[u].masks, -left, -top);
        }
        cropped++;
    }
    if (!cropped) throw new Error("Select a precomp with pixels to crop");
    if (stuck) return "Cropped " + cropped + (cropped === 1 ? " precomp" : " precomps") + ". " + stuck + " layers have a position expression";
    return "Cropped " + cropped + (cropped === 1 ? " precomp" : " precomps");
}

function _zkCenter(layers, t) {
    var box = _zkEmptyBox();
    var i, layer, rect, corners, c, k;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        rect = null;
        try { rect = layer.sourceRectAtTime(t, false); } catch (e) {}
        if (rect && (rect.width || rect.height)) {
            corners = [
                [rect.left, rect.top],
                [rect.left + rect.width, rect.top],
                [rect.left, rect.top + rect.height],
                [rect.left + rect.width, rect.top + rect.height]
            ];
            for (k = 0; k < 4; k++) {
                try {
                    c = _zkToComp(layer, corners[k], t);
                    _zkAddPoint(box, c[0], c[1]);
                } catch (eC) {}
            }
        } else {
            try {
                c = _zkToComp(layer, _zkNow(layer.anchorPoint, t), t);
                _zkAddPoint(box, c[0], c[1]);
            } catch (eA) {}
        }
    }
    if (!box.ok) throw new Error("Could not find the center");
    return [(box.minx + box.maxx) / 2, (box.miny + box.maxy) / 2];
}

function _zkSharedParent(layers) {
    var id = -1;
    var i, pid, parent;
    for (i = 0; i < layers.length; i++) {
        parent = null;
        try { parent = layers[i].parent; } catch (e) {}
        pid = parent ? parent.id : 0;
        if (id < 0) id = pid;
        else if (id !== pid) return null;
    }
    if (!id) return null;
    try { return layers[0].parent; } catch (e2) {}
    return null;
}

function _zkTopLayer(layers) {
    var top = layers[0];
    var i;
    for (i = 1; i < layers.length; i++) {
        if (layers[i].index < top.index) top = layers[i];
    }
    return top;
}

function _zkOneParent(layer, t, classic) {
    var comp = layer.containingComp;
    var world = _zkToComp(layer, _zkNow(layer.anchorPoint, t), t);
    var nl = comp.layers.addNull();
    var parent = null;
    var local;
    nl.name = _zkUniqueName(comp, layer.name + " Null");
    nl.comment = "zwissknife-parent";
    nl.label = 2;
    nl.anchorPoint.setValue(classic ? [0, 0] : [50, 50]);
    try { parent = layer.parent; } catch (e) {}
    if (parent) {
        nl.parent = parent;
        local = _zkFromComp(parent, world, t);
        nl.position.setValue([local[0], local[1]]);
    } else {
        nl.position.setValue([world[0], world[1]]);
    }
    try { nl.moveBefore(layer); } catch (eM) {}
    layer.parent = nl;
    return nl;
}

function _zkParent(alt, shift) {
    var layers = _zkLayers();
    var comp = layers[0].containingComp;
    var t = comp.time;
    var i, nl, center, parent, local, pos, made;
    if (shift) {
        made = [];
        for (i = 0; i < layers.length; i++) {
            if (layers[i].locked) continue;
            made.push(_zkOneParent(layers[i], t, alt));
        }
        if (!made.length) throw new Error("Could not add nulls");
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < made.length; i++) {
            try { made[i].selected = true; } catch (eOn) {}
        }
        return made.length + (made.length === 1 ? " null" : " nulls");
    }
    center = _zkCenter(layers, t);
    nl = comp.layers.addNull();
    nl.name = _zkUniqueName(comp, "Parent");
    nl.comment = "zwissknife-parent";
    nl.label = 2;
    nl.anchorPoint.setValue(alt ? [0, 0] : [50, 50]);
    parent = _zkSharedParent(layers);
    if (parent) {
        nl.parent = parent;
        local = _zkFromComp(parent, center, t);
        pos = [local[0], local[1]];
    } else {
        pos = center;
    }
    nl.position.setValue(pos);
    try { nl.moveBefore(_zkTopLayer(layers)); } catch (eMv) {}
    for (i = 0; i < layers.length; i++) {
        if (layers[i] === nl || layers[i].locked) continue;
        try { layers[i].parent = nl; } catch (eP) {}
    }
    try { nl.selected = true; } catch (eSel) {}
    if (alt) return "Parent null, anchor at the top left";
    return "Parent null, anchor in the middle";
}

function _zkSliderOn(layer, name, value) {
    var fx, slider;
    fx = layer.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
    fx.name = name;
    slider = fx.property("ADBE Slider Control-0001");
    if (!slider) throw new Error("Could not add the " + name + " slider");
    slider.setValue(value);
    return fx;
}

function _zkLimbIndex(comp) {
    var n = 1;
    while (n < 300 && _zkFindLayer(comp, "Limb" + n + "_Base")) n++;
    return n;
}

function _zkLimbCheck(layer, name, on) {
    var fx = layer.property("ADBE Effect Parade").addProperty("ADBE Checkbox Control");
    fx.name = name;
    fx.property("ADBE Checkbox Control-0001").setValue(on ? 1 : 0);
}

function _zkLimbColor(layer, name, color) {
    var fx = layer.property("ADBE Effect Parade").addProperty("ADBE Color Control");
    fx.name = name;
    fx.property("ADBE Color Control-0001").setValue(color);
}

function _zkLimbShape(comp, name, pos, guide) {
    var layer = comp.layers.addShape();
    layer.name = name;
    layer.label = 3;
    layer.comment = "zwissknife-limb";
    layer.guideLayer = guide;
    layer.anchorPoint.setValue([0, 0]);
    layer.position.setValue(pos);
    layer.scale.setValue([100, 100]);
    return layer;
}

function _zkLimbContents(layer, groupName) {
    return layer.property("ADBE Root Vectors Group").property(groupName).property("ADBE Vectors Group");
}

function _zkLimbCircle(layer, groupName, size, filled) {
    var group = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var inner, ell, paint;
    group.name = groupName;
    inner = _zkLimbContents(layer, groupName);
    ell = inner.addProperty("ADBE Vector Shape - Ellipse");
    ell.property("ADBE Vector Ellipse Size").setValue([size, size]);
    inner = _zkLimbContents(layer, groupName);
    if (filled) {
        paint = inner.addProperty("ADBE Vector Graphic - Fill");
        paint.property("ADBE Vector Fill Color").setValue([0, 0, 0, 1]);
    } else {
        paint = inner.addProperty("ADBE Vector Graphic - Stroke");
        paint.property("ADBE Vector Stroke Color").setValue([0, 0, 0, 1]);
        paint.property("ADBE Vector Stroke Width").setValue(2);
    }
}

function _zkLimbBar(layer, groupName, w, h) {
    var group = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var inner, rect, fill;
    group.name = groupName;
    inner = _zkLimbContents(layer, groupName);
    rect = inner.addProperty("ADBE Vector Shape - Rect");
    rect.property("ADBE Vector Rect Size").setValue([w, h]);
    inner = _zkLimbContents(layer, groupName);
    fill = inner.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue([0, 0, 0, 1]);
}

function _zkLimbPaint(layer, colorExpr) {
    var root = layer.property("ADBE Root Vectors Group");
    var i, j, group, inner, p, paint;
    for (i = 1; i <= root.numProperties; i++) {
        group = root.property(i);
        if (group.matchName !== "ADBE Vector Group") continue;
        inner = group.property("ADBE Vectors Group");
        for (j = 1; j <= inner.numProperties; j++) {
            p = inner.property(j);
            paint = null;
            if (p.matchName === "ADBE Vector Graphic - Stroke") paint = p.property("ADBE Vector Stroke Color");
            if (p.matchName === "ADBE Vector Graphic - Fill") paint = p.property("ADBE Vector Fill Color");
            if (paint) paint.expression = colorExpr;
        }
    }
}

function _zkLimbRingSize(layer, sizeExpr) {
    var ell = _zkLimbContents(layer, "Ring").property("ADBE Vector Shape - Ellipse");
    ell.property("ADBE Vector Ellipse Size").expression = sizeExpr;
}

function _zkLimbDrop(made) {
    var i;
    for (i = made.length - 1; i >= 0; i--) {
        try { made[i].remove(); } catch (eRm) {}
    }
}

function _zkLimb() {
    var comp = _zkComp();
    var layers = _zkSelected(comp);
    var t = comp.time;
    var made = [];
    var id, center, half, limbLen;
    var botName, topName, midName, botRotName, topRotName, baseName;
    var bot, top, mid, botRot, topRot, base;
    var curve, inner, pathGroup, path, stroke, sh, i;
    var colorExpr, sizeExpr, pathExpr, midExpr, rotExpr, stretchExpr;
    try {
        if (layers.length) center = _zkCenter(layers, t);
        else center = [comp.width / 2, comp.height / 2];
        limbLen = 480;
        if (limbLen > comp.height * 0.7) limbLen = Math.round(comp.height * 0.5);
        half = limbLen / 2;
        id = _zkLimbIndex(comp);
        botName = "Limb" + id + "_bot_1";
        topName = "Limb" + id + "_top_1";
        midName = "Limb" + id + "_mid_1";
        botRotName = "Limb" + id + "_bot_Rotation_1";
        topRotName = "Limb" + id + "_top_Rotation_1";
        baseName = "Limb" + id + "_Base";

        bot = _zkLimbShape(comp, botName, [center[0], center[1] + half], true);
        made.push(bot);
        top = _zkLimbShape(comp, topName, [center[0], center[1] - half], true);
        made.push(top);
        mid = _zkLimbShape(comp, midName, [center[0], center[1]], true);
        made.push(mid);
        botRot = _zkLimbShape(comp, botRotName, [center[0], center[1] + half], true);
        made.push(botRot);
        topRot = _zkLimbShape(comp, topRotName, [center[0], center[1] - half], true);
        made.push(topRot);
        base = _zkLimbShape(comp, baseName, [center[0], center[1]], false);
        made.push(base);

        _skApplyCompact(bot, "limb.ffx", "Pseudo/ZKLimb", "Limb");
        _skSetCompact(_skFindMatch(bot, "Pseudo/ZKLimb"), "Pseudo/ZKLimb", "0001", limbLen);
        _zkLimbCircle(bot, "Ring", 120, false);
        _zkLimbCircle(bot, "Inner", 30, false);
        _zkLimbCircle(bot, "Dot", 15, true);
        _zkLimbCircle(top, "Ring", 120, false);
        _zkLimbCircle(top, "Dot", 15, true);
        _zkLimbCircle(mid, "Ring", 30, false);
        _zkLimbCircle(mid, "Dot", 15, true);

        botRot.parent = bot;
        botRot.position.setValue([0, 0]);
        topRot.parent = top;
        topRot.position.setValue([0, 0]);
        _skApplyCompact(botRot, "limb-rot.ffx", "Pseudo/ZKLimbRot", "Limb Rotation");
        _skApplyCompact(topRot, "limb-rot.ffx", "Pseudo/ZKLimbRot", "Limb Rotation");
        _zkLimbBar(botRot, "Bar H", 60, 3);
        _zkLimbBar(botRot, "Bar V", 3, 60);
        _zkLimbBar(topRot, "Bar H", 60, 3);
        _zkLimbBar(topRot, "Bar V", 3, 60);

        curve = base.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        curve.name = "Curve";
        inner = _zkLimbContents(base, "Curve");
        pathGroup = inner.addProperty("ADBE Vector Shape - Group");
        pathGroup.name = "Line";
        path = pathGroup.property("ADBE Vector Shape");
        sh = new Shape();
        sh.vertices = [[0, -half], [0, 0], [0, half]];
        sh.inTangents = [[0, 0], [0, 0], [0, 0]];
        sh.outTangents = [[0, 0], [0, 0], [0, 0]];
        sh.closed = false;
        path.setValue(sh);
        inner = _zkLimbContents(base, "Curve");
        stroke = inner.addProperty("ADBE Vector Graphic - Stroke");
        stroke.property("ADBE Vector Stroke Color").setValue([1, 1, 1, 1]);
        stroke.property("ADBE Vector Stroke Width").setValue(8);
        try { stroke.property("ADBE Vector Stroke Line Cap").setValue(1); } catch (eCap) {}
        try { stroke.property("ADBE Vector Stroke Line Join").setValue(1); } catch (eJoin) {}
        _skApplyCompact(base, "limb-draw.ffx", "Pseudo/ZKLimbDraw", "Limb Draw");

        colorExpr = _skFxOrExpr("thisComp.layer(" + _zkQuote(botName) + ")", "Limb", "Control Color", "Control Color", "Color") + ";";
        sizeExpr = "var s = " + _skFxOrExpr("thisComp.layer(" + _zkQuote(botName) + ")", "Limb", "Size") + "; [s, s];";
        _zkLimbPaint(bot, colorExpr);
        _zkLimbPaint(top, colorExpr);
        _zkLimbPaint(mid, colorExpr);
        _zkLimbPaint(botRot, colorExpr);
        _zkLimbPaint(topRot, colorExpr);
        _zkLimbRingSize(bot, sizeExpr);
        _zkLimbRingSize(top, sizeExpr);

        pathExpr = "var topL = thisComp.layer(" + _zkQuote(topName) + ");\n" +
            "var botL = thisComp.layer(" + _zkQuote(botName) + ");\n" +
            "var len = Math.max(" + _skFxOrExpr("botL", "Limb", "Limb Length") + ", 0.001);\n" +
            "var along = " + _skFxOrExpr("botL", "Limb", "Mid") + " / 100;\n" +
            "var realism = " + _skFxOrExpr("botL", "Limb", "Realism") + " / 50;\n" +
            "var side = " + _skFxOrExpr("botL", "Limb", "Direction") + " / 100;\n" +
            "var bend = " + _skFxOrExpr("botL", "Limb", "Bend") + ";\n" +
            "var a = topL.toComp(topL.anchorPoint);\n" +
            "var b = botL.toComp(botL.anchorPoint);\n" +
            "var d = b - a;\n" +
            "var dist = Math.max(length(d), 0.001);\n" +
            "var ang = Math.atan2(d[1], d[0]);\n" +
            "var c = Math.cos(ang);\n" +
            "var s = Math.sin(ang);\n" +
            "var reach = Math.pow(dist, 1 + realism) / Math.pow(len, realism);\n" +
            "var bow = Math.max(len - reach, 0) * side / 2;\n" +
            "var mid = a + d * along + [s * bow, -c * bow];\n" +
            "var handle = [c * bend, s * bend];\n" +
            "createPath([thisLayer.fromComp(a), thisLayer.fromComp(mid), thisLayer.fromComp(b)], [[0, 0], -handle, [0, 0]], [[0, 0], handle, [0, 0]], false);";
        path = _zkLimbContents(base, "Curve").property("Line").property("ADBE Vector Shape");
        path.expression = pathExpr;
        stroke = _zkLimbContents(base, "Curve").property("ADBE Vector Graphic - Stroke");
        stroke.property("ADBE Vector Stroke Color").expression = _skFxOrExpr("", "Limb Draw", "Color", "Color", "Color") + ";";
        stroke.property("ADBE Vector Stroke Width").expression = _skFxOrExpr("", "Limb Draw", "Width") + ";";

        midExpr = "var baseL = thisComp.layer(" + _zkQuote(baseName) + ");\n" +
            "var botL = thisComp.layer(" + _zkQuote(botName) + ");\n" +
            "var curve = baseL.content(\"Curve\").content(\"Line\").path;\n" +
            "baseL.toComp(curve.pointOnPath(" + _skFxOrExpr("botL", "Limb", "Mid") + " / 100, time));";
        mid.position.expression = midExpr;

        rotExpr = "if (" + _skFxOrExpr("", "Limb Rotation", "Auto Rotation", "Auto Rotation", "Checkbox") + " < 1) value;\n" +
            "else {\n" +
            "var baseL = thisComp.layer(" + _zkQuote(baseName) + ");\n" +
            "var curve = baseL.content(\"Curve\").content(\"Line\").path;\n" +
            "var tng = curve.tangentOnPath(PCT, time);\n" +
            "var ang = radiansToDegrees(Math.atan2(tng[1], tng[0]));\n" +
            "var parentRot = 0;\n" +
            "var pnt = thisLayer;\n" +
            "while (pnt.hasParent) { parentRot += pnt.parent.rotation; pnt = pnt.parent; }\n" +
            "value + ang - 90 - parentRot;\n" +
            "}";
        botRot.rotation.expression = rotExpr.replace("PCT", "0.92");
        topRot.rotation.expression = rotExpr.replace("PCT", "0.08");
        stretchExpr = "if (" + _skFxOrExpr("", "Limb Rotation", "Stretch", "Stretch", "Checkbox") + " < 1) value;\n" +
            "else {\n" +
            "var midL = thisComp.layer(" + _zkQuote(midName) + ");\n" +
            "var botL = thisComp.layer(" + _zkQuote(botName) + ");\n" +
            "var len = " + _skFxOrExpr("botL", "Limb", "Limb Length") + ";\n" +
            "if (len < 1) len = 1;\n" +
            "var here = thisLayer.toComp(thisLayer.anchorPoint);\n" +
            "var there = midL.toComp(midL.anchorPoint);\n" +
            "var dist = length(here, there);\n" +
            "[value[0], value[1] * dist / (len * 0.5)];\n" +
            "}";
        botRot.scale.expression = stretchExpr;
        topRot.scale.expression = stretchExpr;

        try { base.moveToBeginning(); } catch (eBase) {}
        try { topRot.moveToBeginning(); } catch (eTR) {}
        try { top.moveToBeginning(); } catch (eTop) {}
        try { mid.moveToBeginning(); } catch (eMid) {}
        try { botRot.moveToBeginning(); } catch (eBR) {}
        try { bot.moveToBeginning(); } catch (eBot) {}
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        try { bot.selected = true; } catch (eOn) {}
        return "Limb " + id + ". Drag the top and bottom circles. Length and bend are on the bottom circle";
    } catch (eBuild) {
        _zkLimbDrop(made);
        throw eBuild;
    }
}

function _zkSnapIndex(v) {
    var steps = [0, 0.25, 0.5, 0.75, 1];
    var i, d, best, bestD;
    best = -1;
    bestD = 0.06;
    if (v !== v) return -1;
    for (i = 0; i < steps.length; i++) {
        d = Math.abs(v - steps[i]);
        if (d < bestD) {
            bestD = d;
            best = i;
        }
    }
    return best;
}

function _zkFracPair(ax, ay, left, top, w, h) {
    var ix, iy;
    if (!(w > 0.5) || !(h > 0.5)) return null;
    ix = _zkSnapIndex((ax - left) / w);
    iy = _zkSnapIndex((ay - top) / h);
    if (ix < 0 || iy < 0) return null;
    return [ix, iy];
}

function _zkLayerFrac(layer, t) {
    var rect, cur;
    try { rect = layer.sourceRectAtTime(t, false); } catch (e) { return null; }
    if (!rect) return null;
    cur = _zkNow(layer.anchorPoint, t);
    if (!cur) return null;
    return _zkFracPair(cur[0], cur[1], rect.left, rect.top, rect.width, rect.height);
}

function _zkGroupFrac(group, t) {
    var b, cur, tr;
    b = _zkGroupLocalBounds(group, t);
    if (!b || !b.ok) return null;
    tr = group.property("ADBE Vector Transform Group");
    cur = _zkNow(tr.property("ADBE Vector Anchor"), t);
    if (!cur) return null;
    return _zkFracPair(cur[0], cur[1], b.minx, b.miny, b.maxx - b.minx, b.maxy - b.miny);
}

function swissAnchorPeek() {
    var tokens = ["0", "0.25", "0.5", "0.75", "1"];
    var comp, layers, fx, fy, i, j, groups, pair, layer;
    try {
        if (!app.project) return '{"ok":true}';
        comp = app.project.activeItem;
        if (!(comp instanceof CompItem)) return '{"ok":true}';
        layers = _zkSelected(comp);
        if (!layers.length) return '{"ok":true}';
        fx = -1;
        fy = -1;
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            groups = _zkAnchorTargets(layer);
            if (groups.length) {
                for (j = 0; j < groups.length; j++) {
                    pair = _zkGroupFrac(groups[j], comp.time);
                    if (!pair) return '{"ok":true}';
                    if (fx < 0) { fx = pair[0]; fy = pair[1]; }
                    else if (fx !== pair[0] || fy !== pair[1]) return '{"ok":true}';
                }
            } else {
                pair = _zkLayerFrac(layer, comp.time);
                if (!pair) return '{"ok":true}';
                if (fx < 0) { fx = pair[0]; fy = pair[1]; }
                else if (fx !== pair[0] || fy !== pair[1]) return '{"ok":true}';
            }
        }
        if (fx < 0) return '{"ok":true}';
        return '{"ok":true,"fx":' + tokens[fx] + ',"fy":' + tokens[fy] + '}';
    } catch (ePeek) {
        return '{"ok":true}';
    }
}

function swissAnchor(fx, fy) {
    fx = Number(fx);
    fy = Number(fy);
    if (fx !== fx || fy !== fy) return _zkFail("Bad anchor");
    return _zkRun("Anchor", function () { return _zkAnchor(fx, fy); });
}

var _zkRemapExpr = [
    "action = thisLayer.source.layer('Control');",
    "",
    "n = 0;",
    "if (marker.numKeys > 0){",
    "  n = marker.nearestKey(time).index;",
    "  if (marker.key(n).time > time){",
    "    n--;",
    "  }",
    "}",
    "",
    "if (n == 0){",
    "  0",
    "}else{",
    "  m = marker.key(n);",
    "  myComment = m.comment;",
    "  t = time - m.time;",
    "  try{",
    "    actMarker = action.marker.key(myComment);",
    "    if (action.marker.numKeys > actMarker.index){",
    "      tMax = action.marker.key(actMarker.index + 1).time - actMarker.time;",
    "    }else{",
    "      tMax = action.outPoint - actMarker.time;",
    "    }",
    "    t = Math.min(t, tMax);",
    "    actMarker.time + t;",
    "  }catch (err){",
    "    0",
    "  }",
    "}"
].join("\n");

function _zkRemapLayer(layer) {
    var can = false;
    var prop = null;
    try { can = !!(layer && layer.canSetTimeRemapEnabled); } catch (eCan) { can = false; }
    if (!can) return false;
    _zkUnlocked(layer, function () {
        try {
            if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true;
        } catch (eOn) {
            throw new Error("Could not turn on time remap");
        }
        try { prop = layer.property("ADBE Time Remapping"); } catch (eProp) { prop = null; }
        if (!prop) throw new Error("No time remap");
        prop.expression = _zkRemapExpr;
        try { prop.expressionEnabled = true; } catch (eExpr) {}
    });
    return true;
}

function _zkRemap() {
    var layers = _zkLayers();
    var done = 0;
    var i;
    for (i = 0; i < layers.length; i++) {
        if (_zkRemapLayer(layers[i])) done++;
    }
    if (!done) throw new Error("Select a layer that can take time remap");
    if (done === 1) return "Time remap";
    return "Time remap on " + done + " layers";
}

var _zkTiltExpr = [
    "maxTilt = " + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Tilt", "maxTilt") : "effect(\"maxTilt\")(\"Slider\")") + ";",
    "sensitivity = " + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Tilt", "sensitivity") : "effect(\"sensitivity\")(\"Slider\")") + ";",
    "smoothTime = " + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Tilt", "smoothTime") : "effect(\"smoothTime\")(\"Slider\")") + ";",
    "samples = Math.round(" + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Tilt", "samples") : "effect(\"samples\")(\"Slider\")") + ");",
    "if (samples < 2) samples = 2;",
    "",
    "sum = 0;",
    "",
    "for (i = 0; i < samples; i++) {",
    "    t = time - smoothTime + smoothTime * i / (samples - 1);",
    "    v = thisLayer.position.velocityAtTime(t);",
    "",
    "    tilt = v[0] * sensitivity;",
    "    tilt = Math.max(-maxTilt, Math.min(maxTilt, tilt));",
    "",
    "    sum += tilt;",
    "}",
    "",
    "smoothTilt = sum / samples;",
    "",
    "value + smoothTilt;"
].join("\n");

var _zkTiltSliders = [
    ["maxTilt", 20],
    ["sensitivity", 0.04],
    ["smoothTime", 0.15],
    ["samples", 8]
];

function _zkTiltSlider(layer, name, value) {
    var parade = null;
    var i, fx, slider;
    try { parade = layer.property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
    if (!parade) throw new Error("This layer cannot take controls");
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx || fx.name !== name || fx.matchName !== "ADBE Slider Control") continue;
        try { slider = fx.property("ADBE Slider Control-0001"); } catch (eS) { slider = null; }
        if (!slider) throw new Error("Could not read " + name);
        return false;
    }
    try { fx = parade.addProperty("ADBE Slider Control"); } catch (eAdd) { fx = null; }
    if (!fx) throw new Error("Could not add " + name);
    try { fx.name = name; } catch (eName) {}
    try { slider = fx.property("ADBE Slider Control-0001"); } catch (eProp) { slider = null; }
    if (!slider) throw new Error("Could not add " + name);
    slider.setValue(value);
    return true;
}

function _zkTiltLayer(layer) {
    var prop = null;
    var group = null;
    var i;
    try { group = layer.property("ADBE Transform Group"); } catch (eGroup) { group = null; }
    if (group) {
        try { prop = group.property("ADBE Rotate Z"); } catch (eRot) { prop = null; }
    }
    if (!prop) return false;
    _zkUnlocked(layer, function () {
        _skApplyCompact(layer, "tilt.ffx", "Pseudo/ZKTilt", "Tilt");
        prop.expression = _zkTiltExpr;
        try { prop.expressionEnabled = true; } catch (eExpr) {}
    });
    return true;
}

function _zkTilt() {
    var layers = _zkLayers();
    var done = 0;
    var i;
    for (i = 0; i < layers.length; i++) {
        if (_zkTiltLayer(layers[i])) done++;
    }
    if (!done) throw new Error("Select a layer with Rotation");
    if (done === 1) return "Tilt";
    return "Tilt on " + done + " layers";
}

var _zkPulseExpr = [
    "amp = thisComp.layer(\"Audio Amplitude\").effect(\"Both Channels\")(\"Slider\");",
    "minA = " + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Pulse", "minA") : "effect(\"minA\")(\"Slider\")") + ";",
    "maxA = " + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Pulse", "maxA") : "effect(\"maxA\")(\"Slider\")") + ";",
    "pulse = linear(amp, minA, maxA, 0, 15);",
    "s = value[0] + pulse;",
    "[s, s]"
].join("\n");

var _zkPulseSliders = [
    ["minA", 5],
    ["maxA", 30]
];

function _zkPulseLayer(layer) {
    var prop = null;
    var group = null;
    var i;
    try { group = layer.property("ADBE Transform Group"); } catch (eGroup) { group = null; }
    if (group) {
        try { prop = group.property("ADBE Scale"); } catch (eScale) { prop = null; }
    }
    if (!prop) return false;
    _zkUnlocked(layer, function () {
        _skApplyCompact(layer, "pulse.ffx", "Pseudo/ZKPulse", "Pulse");
        prop.expression = _zkPulseExpr;
        try { prop.expressionEnabled = true; } catch (eExpr) {}
    });
    return true;
}

function _zkPulse() {
    var layers = _zkLayers();
    var done = 0;
    var i;
    for (i = 0; i < layers.length; i++) {
        if (_zkPulseLayer(layers[i])) done++;
    }
    if (!done) throw new Error("Select a layer with Scale");
    if (done === 1) return "Pulse";
    return "Pulse on " + done + " layers";
}

var _zkCounterExpr = [
    "function pad(num, w) {",
    "  var s = String(Math.floor(Math.abs(num)));",
    "  while (s.length < w) s = \"0\" + s;",
    "  return s;",
    "}",
    "function groupThousands(intStr, mark, on) {",
    "  var out = \"\";",
    "  var i;",
    "  if (!on || !mark) return intStr;",
    "  for (i = 0; i < intStr.length; i++) {",
    "    if (i > 0 && (intStr.length - i) % 3 === 0) out += mark;",
    "    out += intStr.charAt(i);",
    "  }",
    "  return out;",
    "}",
    "function formatAbs(n, dec, thouOn, thouMark, decMark) {",
    "  var scale = Math.pow(10, dec);",
    "  var text = (Math.round(Math.abs(n) * scale) / scale).toFixed(dec);",
    "  var dot = text.indexOf(\".\");",
    "  var whole = dot < 0 ? text : text.substring(0, dot);",
    "  var frac = dot < 0 ? \"\" : text.substring(dot + 1);",
    "  whole = groupThousands(whole, thouMark, thouOn);",
    "  if (dec === 0) return whole;",
    "  return whole + decMark + frac;",
    "}",
    "function formatClock(sec, dec, decMark) {",
    "  var sign = sec < 0 ? \"-\" : \"\";",
    "  var scale = Math.pow(10, dec);",
    "  var total = Math.floor(Math.abs(sec) * scale + 0.0001);",
    "  var frac = total % scale;",
    "  var whole = Math.floor(total / scale);",
    "  var h = Math.floor(whole / 3600);",
    "  var m = Math.floor(whole / 60) % 60;",
    "  var s = whole % 60;",
    "  var body = pad(h, 2) + \":\" + pad(m, 2) + \":\" + pad(s, 2);",
    "  if (dec > 0) body += decMark + pad(frac, dec);",
    "  return sign + body;",
    "}",
    "function formatTC(sec) {",
    "  var fps = Math.round(1 / thisComp.frameDuration);",
    "  var frames = timeToFrames(Math.max(0, sec));",
    "  var f, s, m, h;",
    "  if (fps < 1) fps = 1;",
    "  if (frames < 0) frames = 0;",
    "  f = frames % fps;",
    "  frames = Math.floor(frames / fps);",
    "  s = frames % 60;",
    "  frames = Math.floor(frames / 60);",
    "  m = frames % 60;",
    "  h = Math.floor(frames / 60);",
    "  return pad(h, 2) + \":\" + pad(m, 2) + \":\" + pad(s, 2) + \":\" + pad(f, 2);",
    "}",
    "",
    "var mode, base, dec, thou, tPick, dPick, n, counter, kOn;",
    "try {",
    "  counter = effect(\"Counter\");",
    "  mode = counter(\"Pseudo/ZKSwissCountPt-0001\");",
    "  base = counter(\"Pseudo/ZKSwissCountPt-0002\")[0];",
    "  dec = Math.max(0, Math.min(6, Math.round(counter(\"Pseudo/ZKSwissCountPt-0003\"))));",
    "  thou = counter(\"Pseudo/ZKSwissCountPt-0004\") == 1;",
    "  tPick = counter(\"Pseudo/ZKSwissCountPt-0005\");",
    "  dPick = counter(\"Pseudo/ZKSwissCountPt-0006\");",
    "} catch (eOld) {",
    "  mode = effect(\"Mode\")(\"Menu\");",
    "  base = effect(\"Number\")(1)[0];",
    "  dec = Math.max(0, Math.min(6, Math.round(effect(\"Decimals\")(\"Slider\"))));",
    "  thou = effect(\"Thousands\")(\"Checkbox\") == 1;",
    "  tPick = effect(\"Thousand mark\")(\"Menu\");",
    "  dPick = effect(\"Decimal mark\")(\"Menu\");",
    "}",
    "kOn = false;",
    "try { kOn = effect(\"K\")(1) == 1; } catch (eK) { kOn = false; }",
    "n = base;",
    "var thouChar = tPick == 2 ? \".\" : tPick == 3 ? \" \" : tPick == 4 ? \"'\" : \",\";",
    "var decChar = dPick == 2 ? \",\" : \".\";",
    "var raw = thisLayer.comment;",
    "var spot, pre, post, core, sign, shown;",
    "if (!raw) raw = \"{n}\";",
    "raw = String(raw);",
    "spot = raw.indexOf(\"{n}\");",
    "pre = spot < 0 ? raw : raw.substring(0, spot);",
    "post = spot < 0 ? \"\" : raw.substring(spot + 3);",
    "if (mode == 2) n = Math.max(0, time);",
    "if (mode == 3) {",
    "  n = Math.max(0, base - time);",
    "  if (dec === 0) n = Math.ceil(n - 0.0001);",
    "}",
    "if (mode == 4) n = Math.max(0, time);",
    "if (mode == 4) core = formatTC(Math.max(0, n));",
    "else if (mode == 2 || mode == 3) core = formatClock(n, dec, decChar);",
    "else {",
    "  sign = n < 0 ? \"-\" : \"\";",
    "  if (kOn) core = sign + formatAbs(n / 1000, dec, false, thouChar, decChar) + \"K\";",
    "  else core = sign + formatAbs(n, dec, thou, thouChar, decChar);",
    "}",
    "shown = pre + core + post;",
    "try { style.setText(shown).setJustification(7413); }",
    "catch (e) { try { style.setText(shown); } catch (e2) { shown; } }"
].join("\n");

function _zkDropdown(layer, name, items, value) {
    var parade = layer.property("ADBE Effect Parade");
    var fx = null;
    var idx = 0;
    var menu = null;
    try { fx = parade.addProperty("ADBE Dropdown Control"); } catch (eAdd) { fx = null; }
    if (!fx) throw new Error("Could not add " + name);
    try { idx = fx.propertyIndex; } catch (eIdx) { idx = 0; }
    try { fx.name = name; } catch (eName) {}
    try { fx = parade.property(idx); } catch (eR) {}
    try { menu = fx.property(1); } catch (eM) { menu = null; }
    if (!menu) throw new Error("Could not add " + name);
    try { menu.setPropertyParameters(items); } catch (eSet) {
        throw new Error("Dropdown controls need After Effects 2020 or newer");
    }
    fx = _zkFindEffect(layer, "Dropdown Menu Control") || _zkFindEffect(layer, name);
    if (!fx) {
        try { fx = parade.property(parade.numProperties); } catch (eLast) { fx = null; }
    }
    if (!fx) {
        try { fx = parade.property(idx); } catch (eR2) { fx = null; }
    }
    if (!fx) throw new Error("Could not add " + name);
    try { fx.name = name; } catch (eName2) {}
    try { menu = fx.property(1); } catch (eM2) { menu = null; }
    try { if (menu) menu.setValue(value); } catch (eV) {}
    return fx;
}

function _zkEnsureDropdown(layer, name, items, value) {
    if (_zkFindEffect(layer, name)) return;
    _zkDropdown(layer, name, items, value);
}

function _zkCheck(layer, name, value) {
    var parade = layer.property("ADBE Effect Parade");
    var fx = null;
    try { fx = parade.addProperty("ADBE Checkbox Control"); } catch (eAdd) { fx = null; }
    if (!fx) throw new Error("Could not add " + name);
    try { fx.name = name; } catch (eName) {}
    try { fx.property(1).setValue(value ? 1 : 0); } catch (eV) {}
    return fx;
}

function _zkEnsureK(layer) {
    if (_zkFindEffect(layer, "K")) return;
    _zkCheck(layer, "K", 0);
}

function _zkPoint(layer, name, x, y) {
    var parade = layer.property("ADBE Effect Parade");
    var fx = null;
    var idx = 0;
    try { fx = parade.addProperty("ADBE Point Control"); } catch (eAdd) { fx = null; }
    if (!fx) throw new Error("Could not add " + name);
    try { idx = fx.propertyIndex; } catch (eIdx) { idx = 0; }
    try { fx.name = name; } catch (eName) {}
    try { fx = parade.property(idx); } catch (eR) {}
    try { fx.property(1).setValue([x, y]); } catch (eV) {
        throw new Error("Could not add " + name);
    }
    return fx;
}

function _zkTextProp(layer) {
    return layer.property("ADBE Text Properties").property("ADBE Text Document");
}

var _ZK_HOST = "";
try {
    if (typeof $ !== "undefined" && $.fileName) _ZK_HOST = new File($.fileName).parent.fsName;
} catch (eMtHost) { _ZK_HOST = ""; }

var _ZK_COUNTER_MATCH = "Pseudo/ZKSwissCountPt";

function _zkFindMatch(layer, match) {
    var parade = null;
    var i, fx;
    try { parade = layer.property("ADBE Effect Parade"); } catch (e) { parade = null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && String(fx.matchName || "") === match) return fx;
    }
    return null;
}

function _zkCounterPresetFile() {
    var file = null;
    if (_ZK_HOST) file = new File(_ZK_HOST + "/counter.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/counter.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Counter preset missing");
    return file;
}

function _zkSelectOnly(comp, layer) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _zkApplyCounter(layer) {
    var fx;
    _zkSelectOnly(layer.containingComp, layer);
    layer.applyPreset(_zkCounterPresetFile());
    fx = _zkFindMatch(layer, _ZK_COUNTER_MATCH);
    if (!fx) throw new Error("Could not add Counter");
    try { fx.name = "Counter"; } catch (eName) {}
    try { fx.property(_ZK_COUNTER_MATCH + "-0002").setValue([1000, 0]); } catch (eNum) {}
    _zkEnsureK(layer);
    return fx;
}

function _zkFindEffect(layer, name) {
    var parade = null;
    var i, fx, n;
    try { parade = layer.Effects; } catch (eFxg) { parade = null; }
    if (!parade) {
        try { parade = layer.property("ADBE Effect Parade"); } catch (e) { parade = null; }
    }
    if (!parade) return null;
    try { n = parade.numProperties; } catch (eN) { n = 0; }
    for (i = 1; i <= n; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && String(fx.name || "") === String(name || "")) return fx;
    }
    return null;
}

function _zkIsCounter(layer) {
    try {
        if (!layer || !layer.property("ADBE Text Properties")) return false;
    } catch (eText) { return false; }
    if (_zkFindMatch(layer, _ZK_COUNTER_MATCH)) return true;
    if (!_zkFindEffect(layer, "Number") || !_zkFindEffect(layer, "Mode")) return false;
    return true;
}

function _zkOwnCounter() {
    var sel = _zkSelected(_zkComp());
    if (sel.length !== 1) return null;
    if (!_zkIsCounter(sel[0])) return null;
    return sel[0];
}

function _zkCompCounters(comp) {
    var out = [];
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (_zkIsCounter(comp.layer(i))) out.push(comp.layer(i));
    }
    return out;
}

function _zkCounterWrite(layer, str) {
    var prop = _zkTextProp(layer);
    var doc = prop.value;
    doc.text = str;
    try { doc.tracking = 0; } catch (eTrack) {}
    try { doc.autoKernType = AutoKernType.NO_AUTO_KERN; } catch (eKern) {}
    try { doc.justification = ParagraphJustification.LEFT_JUSTIFY; } catch (eJust) {}
    prop.setValue(doc);
}

function _zkCounterWhen(layer) {
    var t = 0;
    try { t = layer.containingComp.time; } catch (e) {}
    try {
        if (t < layer.inPoint || t >= layer.outPoint) t = layer.inPoint;
    } catch (e2) {}
    return t;
}

function _zkCounterRect(layer) {
    var r = null;
    try { r = layer.sourceRectAtTime(_zkCounterWhen(layer), false); } catch (e) { r = null; }
    if (r && r.width > 0) return r;
    try { r = layer.sourceRectAtTime(0, false); } catch (e2) { r = null; }
    return r;
}

function _zkCounterWidth(layer) {
    var r = _zkCounterRect(layer);
    var w = 0;
    try { if (r) w = r.width; } catch (e) {}
    return w > 0 ? w : 0;
}

function _zkJsQuote(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function _zkCounterAlphabet(layer) {
    var raw = "{n}";
    var spot, extra, alphabet, i, ch;
    try { if (layer.comment) raw = String(layer.comment); } catch (e) {}
    spot = raw.indexOf("{n}");
    extra = spot < 0 ? raw : (raw.substring(0, spot) + raw.substring(spot + 3));
    alphabet = "0123456789:., '-+()/%K";
    for (i = 0; i < extra.length; i++) {
        if (alphabet.length >= 48) break;
        ch = extra.charAt(i);
        if (!ch || alphabet.indexOf(ch) >= 0) continue;
        if (ch.charCodeAt(0) < 32) continue;
        alphabet += ch;
    }
    return alphabet;
}

function _zkMeasureEm(ch, size, widthOf) {
    var px = 0;
    var em = 0;
    if (ch >= "0" && ch <= "9") px = widthOf(ch + ch) - widthOf(ch);
    else px = widthOf("0" + ch + "0") - widthOf("00");
    if (!(px > 0.25) || !(size > 0)) return 0;
    em = Math.round(px / size * 1000);
    return em > 0 ? em : 0;
}

function _zkEm(px, size) {
    if (!(size > 0)) return 0;
    return Math.round(px / size * 1000);
}

// Widths are measured once, in thousandths of an em, and baked into one position
// animator. Each glyph is moved from its natural origin onto the cell grid.
// Tracking cannot do this: the gap between two digits is not the left digit's
// own pad. The expression must not call sourceRect: that relayouts every
// character and is what froze the comp.
function _zkCounterMetrics(layer) {
    var cache = {};
    var alphabet, size, midY, rect, i, ch, adv, advs, lefts, rights, cell, keys, n, size100, mid100, inkL, inkR;
    function widthOf(str) {
        if (cache.hasOwnProperty(str)) return cache[str];
        _zkCounterWrite(layer, str);
        var w = _zkCounterWidth(layer);
        cache[str] = w;
        return w;
    }
    _zkCounterWrite(layer, "0");
    size = 96;
    midY = -34;
    try { size = _zkTextProp(layer).value.fontSize; } catch (eSize) {}
    if (!(size > 0)) size = 96;
    rect = _zkCounterRect(layer);
    if (rect && rect.height > 0) midY = rect.top + rect.height / 2;
    cache["0"] = (rect && rect.width > 0) ? rect.width : 0;
    alphabet = _zkCounterAlphabet(layer);
    advs = [];
    lefts = [];
    rights = [];
    keys = "";
    cell = 0;
    for (i = 0; i < alphabet.length; i++) {
        ch = alphabet.charAt(i);
        _zkCounterWrite(layer, ch);
        rect = _zkCounterRect(layer);
        inkL = 0;
        inkR = 0;
        if (rect) {
            inkL = _zkEm(rect.left, size);
            inkR = _zkEm(rect.left + rect.width, size);
            cache[ch] = rect.width > 0 ? rect.width : 0;
        }
        adv = _zkMeasureEm(ch, size, widthOf);
        keys += ch;
        advs.push(adv);
        lefts.push(inkL);
        rights.push(inkR);
        if (ch >= "0" && ch <= "9" && adv > cell) cell = adv;
    }
    if (!(cell > 0)) cell = 600;
    for (n = 0; n < advs.length; n++) {
        ch = keys.charAt(n);
        if (ch >= "0" && ch <= "9" && !(advs[n] > 0)) advs[n] = cell;
    }
    _zkCounterWrite(layer, "{n}");
    size100 = Math.round(size * 100);
    if (!(size100 > 0)) size100 = 9600;
    mid100 = Math.round(midY * 100);
    return {
        keys: keys,
        advs: advs,
        lefts: lefts,
        rights: rights,
        cell: cell,
        size100: size100,
        mid100: mid100,
        font: _zkLiveFont(layer)
    };
}

function _zkLiveFont(layer) {
    var font = "";
    try { font = String(_zkTextProp(layer).value.font || ""); } catch (e) { font = ""; }
    return font;
}

function _zkBakedFont(layer) {
    var expr = "";
    var mark = "var fontName = \"";
    var at, rest, end;
    try {
        expr = layer.property("ADBE Transform Group").property("ADBE Anchor Point").expression || "";
    } catch (e) { return ""; }
    at = expr.indexOf(mark);
    if (at < 0) return "";
    rest = expr.substring(at + mark.length);
    end = rest.indexOf("\"");
    if (end < 0) return "";
    return rest.substring(0, end);
}

function _zkSlotExprs(metrics) {
    var head = [
        "var fontName = \"" + _zkJsQuote(metrics.font || "") + "\";",
        "var scale = 1;",
        "try { scale = effect(\"Counter\")(\"Pseudo/ZKSwissCountPt-0008\") / 100; } catch (e) { try { scale = effect(\"Cell\")(1) / 100; } catch (e2) {} }",
        "if (!(scale > 0)) scale = 0;",
        "var cell = " + metrics.cell + " * scale;",
        "var pad = 160 * scale;",
        "var keys = \"" + _zkJsQuote(metrics.keys) + "\";",
        "var advs = [" + metrics.advs.join(",") + "];"
    ];
    var read = [
        "var v = text.sourceText;",
        "var s = \"\";",
        "try { s = String(v); } catch (e2) { s = \"\"; }",
        "if (!s || s.indexOf(\"[object\") === 0) {",
        "  try { s = String(v.text); } catch (e3) { s = \"\"; }",
        "}",
        "if (!s || s.indexOf(\"[object\") === 0) s = \"\";"
    ];
    var amount = head.concat(read).concat([
        "var ch = s.charAt(textIndex - 1);",
        "var extra = 0;",
        "var at, adv, slot;",
        "if (ch) {",
        "  at = keys.indexOf(ch);",
        "  adv = at < 0 ? 0 : advs[at];",
        "  slot = (ch >= \"0\" && ch <= \"9\") ? cell : adv;",
        "  extra = slot - adv;",
        "  if (extra !== extra) extra = 0;",
        "  if (extra > cell) extra = cell;",
        "  if (extra < -cell) extra = -cell;",
        "}",
        // 1% of Tracking 1000 is 10 units, so extra/10 should fit.
        // It rendered about 10x too wide, so the pad is extra/100.
        "[extra / 100, extra / 100, extra / 100];"
    ]).join("\n");
    var ink = [
        "var scale = 1;",
        "try { scale = effect(\"Counter\")(\"Pseudo/ZKSwissCountPt-0008\") / 100; } catch (e) { try { scale = effect(\"Cell\")(1) / 100; } catch (e2) {} }",
        "if (!(scale > 0)) scale = 0;",
        "var cell = " + metrics.cell + " * scale;",
        "var pad = 160 * scale;",
        "var keys = \"" + _zkJsQuote(metrics.keys) + "\";",
        "var advs = [" + metrics.advs.join(",") + "];",
        "var lefts = [" + metrics.lefts.join(",") + "];",
        "var rights = [" + metrics.rights.join(",") + "];",
        "var fs = " + metrics.size100 + " / 100;",
        "try { fs = text.sourceText.style.fontSize; } catch (e5) {}",
        "if (!(fs > 0)) fs = " + metrics.size100 + " / 100;"
    ].concat(read).concat([
        "var desired = 0;",
        "var natural = 0;",
        "var idx = textIndex - 1;",
        "var i, ch, at, adv, slot, L, R, shift;",
        "if (idx < 0) idx = 0;",
        "for (i = 0; i < idx; i++) {",
        "  ch = s.charAt(i);",
        "  at = keys.indexOf(ch);",
        "  adv = at < 0 ? 0 : advs[at];",
        "  slot = (ch >= \"0\" && ch <= \"9\") ? cell : adv + pad;",
        "  desired += slot;",
        "  natural += adv;",
        "}",
        "ch = s.charAt(idx);",
        "shift = 0;",
        "at = keys.indexOf(ch);",
        "adv = at < 0 ? 0 : advs[at];",
        "slot = (ch >= \"0\" && ch <= \"9\") ? cell : adv + pad;",
        "if (at >= 0) {",
        "  L = lefts[at];",
        "  R = rights[at];",
        "  shift = (slot - L - R) / 2;",
        "}",
        "var px = (desired - natural + shift) / 1000 * fs;",
        "[px / 10, 0, 0];"
    ]).join("\n");
    var anchor = head.concat(read).concat([
        "var fs = " + metrics.size100 + " / 100;",
        "try { fs = text.sourceText.style.fontSize; } catch (e5) {}",
        "if (!(fs > 0)) fs = " + metrics.size100 + " / 100;",
        "var w = 0;",
        "var i, ch, at, adv;",
        "for (i = 0; i < s.length; i++) {",
        "  ch = s.charAt(i);",
        "  at = keys.indexOf(ch);",
        "  adv = at < 0 ? 0 : advs[at];",
        "  w += (ch >= \"0\" && ch <= \"9\") ? cell : adv + pad;",
        "}",
        "var align = 2;",
        "try { align = effect(\"Counter\")(\"Pseudo/ZKSwissCountPt-0007\"); } catch (eA) { try { align = effect(\"Align\")(1); } catch (eA2) {} }",
        "var span = w / 1000 * fs;",
        "var x = span / 2;",
        "if (align == 1) x = 0;",
        "if (align == 3) x = span;",
        "var y = " + metrics.mid100 + " * fs / " + metrics.size100 + ";",
        "var out = [x, y];",
        "try { if (value.length > 2) out = [x, y, value[2]]; } catch (e4) {}",
        "out;"
    ]).join("\n");
    return { amount: amount, anchor: anchor, ink: ink };
}

function _zkIsSlotAnimator(name) {
    return name === "Slots" || name === "Ink" || name === "Cell width" || name === "Cell align";
}

function _zkClearSlotAnimators(layer) {
    var animators = null;
    var i, a, name, left;
    try { animators = layer.property("ADBE Text Properties").property("ADBE Text Animators"); } catch (e) { return; }
    if (!animators) return;
    for (i = animators.numProperties; i >= 1; i--) {
        try { a = animators.property(i); name = a.name; } catch (eA) { continue; }
        if (_zkIsSlotAnimator(name)) {
            try { a.remove(); } catch (eR) {}
        }
    }
    left = 0;
    for (i = 1; i <= animators.numProperties; i++) {
        try { name = animators.property(i).name; } catch (eN) { name = ""; }
        if (_zkIsSlotAnimator(name)) left++;
    }
    // Measuring through a leftover animator bakes its own cell back into the
    // table, and every digit then looks the same width. Colons follow the font.
    if (left > 0) throw new Error("Could not clear the old digit slots");
}

function _zkAddSlots(layer, amountExpr) {
    var animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var animator = animators.addProperty("ADBE Text Animator");
    var selectors, s, sel, amount, props, tracking;
    animator.name = "Slots";
    selectors = animator.property("ADBE Text Selectors");
    for (s = selectors.numProperties; s >= 1; s--) {
        try { selectors.property(s).remove(); } catch (eSel) {}
    }
    sel = selectors.addProperty("ADBE Text Expressible Selector");
    sel.property("ADBE Text Range Type2").setValue(1);
    amount = sel.property("ADBE Text Expressible Amount");
    amount.expression = amountExpr;
    try { amount.expressionEnabled = true; } catch (eOn) {}
    props = animator.property("ADBE Text Animator Properties");
    try { tracking = props.addProperty("ADBE Text Tracking Amount"); } catch (eAdd) { tracking = null; }
    if (!tracking) throw new Error("Could not add digit slots");
    tracking.setValue(1000);
}

function _zkAddInk(layer, amountExpr) {
    var animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var animator = animators.addProperty("ADBE Text Animator");
    var selectors, s, sel, amount, props, pos;
    animator.name = "Ink";
    selectors = animator.property("ADBE Text Selectors");
    for (s = selectors.numProperties; s >= 1; s--) {
        try { selectors.property(s).remove(); } catch (eSel) {}
    }
    sel = selectors.addProperty("ADBE Text Expressible Selector");
    sel.property("ADBE Text Range Type2").setValue(1);
    amount = sel.property("ADBE Text Expressible Amount");
    amount.expression = amountExpr;
    try { amount.expressionEnabled = true; } catch (eOn) {}
    props = animator.property("ADBE Text Animator Properties");
    try { pos = props.addProperty("ADBE Text Position 3D"); } catch (eAdd) { pos = null; }
    if (!pos) throw new Error("Could not align the digits");
    // Amount is a percent of this value, and it stops at 100. 1000px keeps a long run of narrow digits on the grid.
    pos.setValue([1000, 0, 0]);
}

function _zkApplySlots(layer, metrics) {
    var exprs = _zkSlotExprs(metrics);
    var anchor = layer.property("ADBE Transform Group").property("ADBE Anchor Point");
    _zkClearSlotAnimators(layer);
    // Tracking pads the gap from both digits, so mixed numbers still drifted.
    // One position animator places every glyph on the cell from its own origin.
    _zkAddInk(layer, exprs.ink);
    anchor.expression = exprs.anchor;
    try { anchor.expressionEnabled = true; } catch (e) {}
}

function _zkCounterFont(doc) {
    var fonts = ["Inter-Bold", "InterBold", "Inter-BoldMT"];
    var i;
    for (i = 0; i < fonts.length; i++) {
        try { doc.font = fonts[i]; return; } catch (eTry) {}
    }
    try { doc.font = "ArialMT"; } catch (eFont) {}
}

function _zkCounterPaint(layer) {
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var doc = prop.value;
    doc.fontSize = 96;
    doc.applyFill = true;
    doc.fillColor = [1, 1, 1];
    doc.tracking = 0;
    _zkCounterFont(doc);
    try { doc.justification = ParagraphJustification.LEFT_JUSTIFY; } catch (eJust) {}
    try { prop.setValue(doc); } catch (eSet) {
        doc = prop.value;
        doc.fontSize = 96;
        doc.applyFill = true;
        doc.fillColor = [1, 1, 1];
        try { doc.justification = ParagraphJustification.LEFT_JUSTIFY; } catch (eJust2) {}
        prop.setValue(doc);
    }
}

function _zkCounterRefit(layer) {
    var prop = _zkTextProp(layer);
    var metrics = null;
    try { prop.expressionEnabled = false; } catch (eOff) {}
    try {
        _zkClearSlotAnimators(layer);
        metrics = _zkCounterMetrics(layer);
        if (!_zkFindMatch(layer, _ZK_COUNTER_MATCH)) {
            _zkApplyCounter(layer);
        } else {
            _zkEnsureK(layer);
        }
        prop.expression = _zkCounterExpr;
        try { prop.expressionEnabled = true; } catch (eOn) {}
        _zkApplySlots(layer, metrics);
    } catch (e) {
        try {
            prop.expression = _zkCounterExpr;
            prop.expressionEnabled = true;
        } catch (eBack) {}
        throw e;
    }
    return "Counter refit. Digits share one cell. Align pins the number: Left, Center or Right.";
}

function _zkCounterCreate() {
    var comp = _zkComp();
    var layer = null;
    var prop = null;
    var metrics = null;
    var i;
    try {
        layer = comp.layers.addText("{n}");
        layer.name = "Counter";
        try { layer.comment = "{n}"; } catch (eNote) {}
        _zkCounterPaint(layer);
        layer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);
        _zkApplyCounter(layer);
        metrics = _zkCounterMetrics(layer);
        _zkApplySlots(layer, metrics);
        prop = _zkTextProp(layer);
        prop.expression = _zkCounterExpr;
        try { prop.expressionEnabled = true; } catch (eOn) {}
        try { layer.moveToBeginning(); } catch (eMove) {}
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        try { layer.selected = true; } catch (eSel) {}
    } catch (eBuild) {
        try { if (layer) layer.remove(); } catch (eDrop) {}
        throw eBuild;
    }
    return "Counter. First field of Number is the value, the second stays 0. Digits share one cell. Align pins Left, Center or Right. Click Counter again to refresh widths, no selection needed. Alt-click makes another. Symbols go in the comment around {n}";
}

var _zkFontSyncing = false;
var _zkFontPending = {};

function swissCounterSync() {
    var comp = null;
    var todo = [];
    var i, layer, live, baked, id, pend, now, result;
    if (_zkFontSyncing) return _zkOk("");
    try { comp = app.project.activeItem; } catch (e) { comp = null; }
    if (!(comp instanceof CompItem)) return _zkOk("");
    now = new Date().getTime();
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try {
            if (!layer.property("ADBE Text Properties")) continue;
        } catch (eText) { continue; }
        if (!_zkIsCounter(layer)) continue;
        try { id = layer.id; } catch (eId) { id = i; }
        live = _zkLiveFont(layer);
        baked = _zkBakedFont(layer);
        if (!live || baked === live) {
            _zkFontPending[id] = null;
            continue;
        }
        // The font menu previews every face it passes. Measure only after the
        // same face has stayed for a moment, so the menu is not torn down mid-pick.
        pend = _zkFontPending[id];
        if (!pend || pend.font !== live) {
            _zkFontPending[id] = { font: live, at: now };
            continue;
        }
        if (now - pend.at < 2500) continue;
        todo.push(layer);
    }
    if (!todo.length) return _zkOk("");
    _zkFontSyncing = true;
    for (i = 0; i < todo.length; i++) {
        try { id = todo[i].id; } catch (eId2) { id = 0; }
        _zkFontPending[id] = { font: _zkLiveFont(todo[i]), at: now };
    }
    result = _zkRun("Counter", function () {
        var n;
        for (n = 0; n < todo.length; n++) _zkCounterRefit(todo[n]);
        return "Counter refit for the new font.";
    });
    _zkFontSyncing = false;
    return result;
}

function _zkCounter(alt) {
    var existing = null;
    var counters = null;
    var i;
    if (alt) return _zkCounterCreate();
    existing = _zkOwnCounter();
    if (existing) return _zkCounterRefit(existing);
    counters = _zkCompCounters(_zkComp());
    if (!counters.length) return _zkCounterCreate();
    for (i = 0; i < counters.length; i++) _zkCounterRefit(counters[i]);
    if (counters.length === 1) return "Counter refit. Digits share one cell. Align pins the number: Left, Center or Right.";
    return counters.length + " counters refit. Digits share one cell. Align pins Left, Center or Right.";
}

function swissTool(action, alt, shift) {
    action = String(action || "");
    alt = !!Number(alt);
    shift = !!Number(shift);
    if (action === "selectPath" || action === "selectFill" || action === "selectStroke") {
        var kind = action === "selectPath" ? "path" : (action === "selectFill" ? "fill" : "stroke");
        return _zkRun("Select", function () { return _zkSelect(kind, alt, shift); });
    }
    if (action === "stroke") return _zkRun("Stroke", function () { return _zkToggleStroke(); });
    if (action === "path") return _zkRun("Path", function () { return _zkSlider(alt); });
    if (action === "pathPro") return _zkRun("PathPro", function () { return _zkPathPro(alt); });
    if (action === "camRig") {
        try {
            $.evalFile(new File((_ZK_HOST || new File($.fileName).parent.fsName) + "/camrig.jsx"));
        } catch (eCamLoad) {}
        if (!(typeof $ !== "undefined" && $.global && typeof $.global._crBuild === "function")) {
            return _zkFail("CamRig is missing");
        }
        return _zkRun("CamRig", function () { return $.global._crBuild(); });
    }
    if (action === "vector") return _zkRun("Shapes", function () { return _zkShapesFromVector(alt, shift); });
    if (action === "artboard") return _zkRun("Artboard", function () { return _zkArtboard(); });
    if (action === "merge") return _zkRun("Merge", function () { return _zkMerge(alt); });
    if (action === "extract") return _zkRun("Extract", function () { return _zkExtract(alt); });
    if (action === "crop") return _zkRun("Crop", function () { return _zkCrop(); });
    if (action === "parent") return _zkRun("Parent", function () { return _zkParent(alt, shift); });
    if (action === "limb") return _zkRun("Limb", function () { return _zkLimb(); });
    if (action === "remap") return _zkRun("Time remap", function () { return _zkRemap(); });
    if (action === "tilt") return _zkRun("Tilt", function () { return _zkTilt(); });
    if (action === "pulse") return _zkRun("Pulse", function () { return _zkPulse(); });
    if (action === "counter") return _zkRun("Counter", function () { return _zkCounter(alt); });
    return _zkFail("Unknown tool");
}

function _zkExprProp(layer, kind) {
    var group = null;
    var match = "";
    if (kind === "timeRemap") {
        try {
            if (layer.canSetTimeRemapEnabled && !layer.timeRemapEnabled) layer.timeRemapEnabled = true;
        } catch (eOn) {}
        try { return layer.property("ADBE Time Remapping"); } catch (eRemap) { return null; }
    }
    if (kind === "position") match = "ADBE Position";
    else if (kind === "scale") match = "ADBE Scale";
    else if (kind === "rotation") match = "ADBE Rotate Z";
    else if (kind === "opacity") match = "ADBE Opacity";
    else return null;
    try { group = layer.property("ADBE Transform Group"); } catch (eGroup) { group = null; }
    if (!group) return null;
    try { return group.property(match); } catch (eProp) { return null; }
}

function _zkSelectedExprProps(layer) {
    var props = [];
    var out = [];
    var i, prop;
    try { props = layer.selectedProperties; } catch (eSel) { props = []; }
    if (!props) return out;
    for (i = 0; i < props.length; i++) {
        prop = props[i];
        try {
            if (prop && prop.canSetExpression) out.push(prop);
        } catch (eProp) {}
    }
    return out;
}

function _zkWriteExpr(prop, expr) {
    if (!prop) return false;
    try {
        if (prop.canSetExpression === false) return false;
    } catch (eCan) {}
    prop.expression = expr;
    try { prop.expressionEnabled = true; } catch (eOn) {}
    return true;
}

function swissCustomExpr(raw) {
    return _zkRun("Expression", function () {
        var spec = {};
        var expr = "";
        var kind = "selected";
        var name = "Expression";
        var layers, i, props, p, done = 0, wrote;
        try { spec = eval("(" + String(raw || "{}") + ")"); } catch (eParse) { spec = {}; }
        if (!spec || typeof spec !== "object") spec = {};
        expr = String(spec.expression || "");
        kind = String(spec.prop || "selected");
        name = String(spec.name || "Expression");
        if (!expr) throw new Error("Write an expression");
        layers = _zkLayers();
        for (i = 0; i < layers.length; i++) {
            wrote = false;
            if (kind === "selected") {
                props = _zkSelectedExprProps(layers[i]);
                for (p = 0; p < props.length; p++) {
                    if (_zkWriteExpr(props[p], expr)) wrote = true;
                }
            } else if (_zkWriteExpr(_zkExprProp(layers[i], kind), expr)) {
                wrote = true;
            }
            if (wrote) done++;
        }
        if (!done) {
            if (kind === "selected") throw new Error("Select a property that can take an expression");
            throw new Error("Could not apply the expression");
        }
        if (done === 1) return name;
        return name + " on " + done + " layers";
    });
}

function _zkParse(raw) {
    if (raw == null || raw === "") return {};
    if (typeof raw === "object") return raw;
    try { return JSON.parse(String(raw)); } catch (e) { return {}; }
}

function _zkWordChar(ch) {
    return /[A-Za-z0-9_]/.test(ch);
}

function _zkExprRewrite(text, search, repl, matchCase, notInside) {
    text = String(text || "");
    search = String(search || "");
    repl = String(repl == null ? "" : repl);
    if (!search) return text;
    var hay = matchCase ? text : text.toLowerCase();
    var needle = matchCase ? search : search.toLowerCase();
    var out = "";
    var at = 0;
    var found, before, after;
    while (at <= hay.length - needle.length) {
        found = hay.indexOf(needle, at);
        if (found < 0) break;
        before = found === 0 || !_zkWordChar(text.charAt(found - 1));
        after = found + needle.length >= text.length || !_zkWordChar(text.charAt(found + needle.length));
        if (!notInside || (before && after)) {
            out += text.substring(at, found) + repl;
            at = found + needle.length;
        } else {
            out += text.substring(at, found + 1);
            at = found + 1;
        }
    }
    out += text.substring(at);
    return out;
}

function _zkPropExpr(prop) {
    var expr = "";
    try {
        if (!prop || !prop.canSetExpression) return "";
        expr = String(prop.expression || "");
    } catch (e) { return ""; }
    return expr;
}

function _zkExprState(prop) {
    var enabled = false;
    var err = "";
    try { enabled = !!prop.expressionEnabled; } catch (eOn) { enabled = false; }
    try { err = String(prop.expressionError || ""); } catch (eErr) { err = ""; }
    return { enabled: enabled, error: err };
}

function _zkExprPasses(prop, filter) {
    var expr = _zkPropExpr(prop);
    var state;
    if (!expr) return false;
    if (!filter || filter === "all") return true;
    state = _zkExprState(prop);
    if (filter === "enabled") return state.enabled;
    if (filter === "disabled") return !state.enabled;
    if (filter === "errors") return !!state.error;
    return true;
}

function _zkWalkExpr(group, path, visit) {
    var n = 0;
    var i, prop, next;
    if (!group) return;
    try { n = group.numProperties || 0; } catch (eN) { n = 0; }
    if (!n) {
        visit(group, path);
        return;
    }
    if (_zkPropExpr(group)) visit(group, path);
    for (i = 1; i <= n; i++) {
        try { prop = group.property(i); } catch (eP) { prop = null; }
        if (!prop) continue;
        next = path.slice(0);
        next.push(i);
        _zkWalkExpr(prop, next, visit);
    }
}

function _zkSelectedExprRoots(layer) {
    var props = [];
    var out = [];
    var i, prop;
    try { props = layer.selectedProperties; } catch (eSel) { props = []; }
    if (!props) return out;
    for (i = 0; i < props.length; i++) {
        prop = props[i];
        if (prop) out.push(prop);
    }
    return out;
}

function _zkClearExpr(prop) {
    if (!_zkPropExpr(prop)) return false;
    try { prop.expression = ""; } catch (eClear) { return false; }
    return true;
}

function swissRemoveExpressions() {
    return _zkRun("Remove Expressions", function () {
        var comp = _zkComp();
        var layers = _zkSelected(comp);
        var i, p, roots, done = 0, propsHit = 0;
        if (!layers.length) throw new Error("Select layers in the timeline");
        for (i = 0; i < layers.length; i++) {
            roots = _zkSelectedExprRoots(layers[i]);
            (function (layer, chosen) {
                _zkUnlocked(layer, function () {
                    var n = 0;
                    var r;
                    if (chosen.length) {
                        for (r = 0; r < chosen.length; r++) {
                            _zkWalkExpr(chosen[r], [], function (prop) {
                                if (_zkClearExpr(prop)) n++;
                            });
                        }
                    } else {
                        _zkWalkExpr(layer, [], function (prop) {
                            if (_zkClearExpr(prop)) n++;
                        });
                    }
                    if (n) {
                        done++;
                        propsHit += n;
                    }
                });
            })(layers[i], roots);
        }
        if (!propsHit) throw new Error("No expressions on the selection");
        if (propsHit === 1) return "Removed 1 expression";
        return "Removed " + propsHit + " expressions";
    });
}

function _zkCompById(id) {
    var i, item;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem && item.id === id) return item;
    }
    return null;
}

function _zkScopeComps(scope) {
    var out = [];
    var seen = {};
    var i, item, comp, sel;
    function add(c) {
        if (!c || !(c instanceof CompItem)) return;
        try {
            if (seen[c.id]) return;
            seen[c.id] = true;
        } catch (eId) { return; }
        out.push(c);
    }
    if (scope === "project") {
        for (i = 1; i <= app.project.numItems; i++) add(app.project.item(i));
        return out;
    }
    if (scope === "comps") {
        try { sel = app.project.selection; } catch (eSel) { sel = []; }
        if (!sel) sel = [];
        for (i = 0; i < sel.length; i++) add(sel[i]);
        if (!out.length) throw new Error("Select compositions in the Project panel");
        return out;
    }
    comp = _zkComp();
    add(comp);
    return out;
}

function _zkEachScopeLayer(scope, fn) {
    var comps = _zkScopeComps(scope);
    var c, i, comp, layer, layers;
    for (c = 0; c < comps.length; c++) {
        comp = comps[c];
        if (scope === "layers" || scope === "props") {
            layers = _zkSelected(comp);
            if (!layers.length) throw new Error("Select layers in the timeline");
            for (i = 0; i < layers.length; i++) fn(comp, layers[i]);
        } else {
            for (i = 1; i <= comp.numLayers; i++) {
                try { layer = comp.layer(i); } catch (eL) { layer = null; }
                if (layer) fn(comp, layer);
            }
        }
    }
}

function _zkCollectExprHits(spec, write) {
    var scope = String(spec.scope || "layers");
    var filter = String(spec.filter || "all");
    var search = String(spec.search || "");
    var repl = String(spec.replace == null ? "" : spec.replace);
    var matchCase = !!spec.matchCase;
    var notInside = !!spec.notInside;
    var rows = [];
    var changed = 0;
    if (!search) throw new Error("Write the text to find");
    _zkEachScopeLayer(scope, function (comp, layer) {
        var roots = [];
        var r;
        function consider(prop, path) {
            var expr, next, state;
            if (!_zkExprPasses(prop, filter)) return;
            expr = _zkPropExpr(prop);
            next = _zkExprRewrite(expr, search, repl, matchCase, notInside);
            if (next === expr) return;
            state = _zkExprState(prop);
            rows.push({
                compId: comp.id,
                compName: comp.name,
                layerIndex: layer.index,
                layerName: layer.name,
                propName: prop.name,
                path: path,
                current: expr,
                next: next,
                enabled: state.enabled,
                error: !!state.error
            });
            if (write) {
                _zkUnlocked(layer, function () {
                    prop.expression = next;
                });
                changed++;
            }
        }
        if (scope === "props") {
            roots = _zkSelectedExprRoots(layer);
            if (!roots.length) return;
            for (r = 0; r < roots.length; r++) _zkWalkExpr(roots[r], [], consider);
        } else {
            _zkWalkExpr(layer, [], consider);
        }
    });
    if (scope === "props" && !rows.length) {
        var any = false;
        _zkEachScopeLayer("layers", function (comp, layer) {
            if (_zkSelectedExprRoots(layer).length) any = true;
        });
        if (!any) throw new Error("Select properties in the timeline");
    }
    return { rows: rows, changed: changed };
}

function _zkExprRowsJson(rows) {
    var parts = [];
    var i, r;
    for (i = 0; i < rows.length; i++) {
        r = rows[i];
        parts.push("{" +
            '"compId":' + r.compId +
            ',"compName":' + _zkEnc(r.compName) +
            ',"layerIndex":' + r.layerIndex +
            ',"layerName":' + _zkEnc(r.layerName) +
            ',"propName":' + _zkEnc(r.propName) +
            ',"current":' + _zkEnc(r.current) +
            ',"next":' + _zkEnc(r.next) +
            ',"enabled":' + (r.enabled ? "true" : "false") +
            ',"error":' + (r.error ? "true" : "false") +
            "}");
    }
    return "[" + parts.join(",") + "]";
}

function swissFindReplacePreview(raw) {
    try {
        if (!app.project) return _zkFail("Open a project");
        var found = _zkCollectExprHits(_zkParse(raw), false);
        return '{"ok":true,"rows":' + _zkExprRowsJson(found.rows) + ',"count":' + found.rows.length + "}";
    } catch (e) {
        return _zkFail(_zkMsg(e));
    }
}

function swissFindReplaceApply(raw) {
    return _zkRun("Find and Replace Expressions", function () {
        var found = _zkCollectExprHits(_zkParse(raw), true);
        if (!found.changed) throw new Error("No expressions to replace");
        if (found.changed === 1) return "Replaced in 1 expression";
        return "Replaced in " + found.changed + " expressions";
    });
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.swissAnchorPeek = swissAnchorPeek;
    $.global.swissAnchor = swissAnchor;
    $.global.swissTool = swissTool;
    $.global.swissCustomExpr = swissCustomExpr;
    $.global.swissRemoveExpressions = swissRemoveExpressions;
    $.global.swissFindReplacePreview = swissFindReplacePreview;
    $.global.swissFindReplaceApply = swissFindReplaceApply;
    $.global.swissCounterSync = swissCounterSync;
    // A previous build selected the mask group after the click, which turns
    // the path into one box. Drop that follow-up if it is still queued.
    $.global._skMaskHeads = null;
    $.global._skOpenMaskHeads = function () {};
}
