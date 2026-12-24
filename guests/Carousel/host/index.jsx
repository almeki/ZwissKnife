/* Carousel — ExtendScript host (After Effects)
   Puts selected layers on a 3D orbit. Scroll on the Carousel null
   turns them around. The front card flies forward; the sides sit back. */

var CAROUSEL_ROOT = "";
var CAROUSEL_ORBIT_READY = false;
(function () {
    try {
        var f = new File($.fileName);
        if (f && f.name === "index.jsx" && f.parent && f.parent.name === "host" && f.parent.parent) {
            CAROUSEL_ROOT = f.parent.parent.fsName;
        }
    } catch (eRoot) {}
})();

function carouselPing() {
    return '{"ok":true}';
}

function _load(ext) {
    var root;
    var file;
    var code;
    var ok = false;
    try {
        ok = $.global.carouselPositionExpr && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("carousel-orbit") >= 0
            && $.global.carouselTurnExpr && String($.global.carouselTurnExpr("Carousel", 4)).indexOf("(1 - hero)") >= 0
            && $.global.carouselOpacityExpr && String($.global.carouselOpacityExpr("Carousel", 4)).indexOf("effect(\"Opacity\")") >= 0
            && $.global.carouselPositionExpr && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("effect(\"Visible\")") >= 0
            && $.global.carouselOpacityExpr && String($.global.carouselOpacityExpr("Carousel", 4)).indexOf(" * show * ") >= 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("extra *") < 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("360 / Math.max(vis") >= 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("a > 180") >= 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("(R + D)") >= 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("leftMax") >= 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("0.5 : 0") < 0
            && String($.global.carouselPositionExpr("Carousel", 4)).indexOf("side * maxSlot") < 0
            && $.global.carouselPlayExpr && String($.global.carouselPlayExpr("Carousel", 4)).indexOf("play = play % dur;") >= 0
            && String($.global.carouselPlayExpr("Carousel", 4)).indexOf("effect(\"Reset\")") >= 0
            && $.global.carouselPosterMapExpr && String($.global.carouselPosterMapExpr("Carousel", 4)).indexOf("effect(\"Reset\")") >= 0
            && $.global.carouselPosterExpr && String($.global.carouselPosterExpr("Carousel", 4)).indexOf("effect(\"Fade\")") >= 0
            && $.global.carouselSatExpr && String($.global.carouselSatExpr("Carousel", 4)).indexOf("effect(\"Saturation\")") >= 0
            && $.global.carouselBlurExpr && String($.global.carouselBlurExpr("Carousel", 4)).indexOf("effect(\"Blur\")") >= 0;
    } catch (eOk) { ok = false; }
    if (CAROUSEL_ORBIT_READY && ok) return;
    root = CAROUSEL_ROOT;
    if (!root && ext) root = String(ext);
    root = String(root || "").replace(/\\/g, "/").replace(/\/+$/, "");
    if (!root) throw new Error("Panel path is unknown. Reopen the panel.");
    file = new File(root + "/client/js/orbit.js");
    if (!file.exists) throw new Error("Missing orbit.js");
    file.encoding = "UTF-8";
    if (!file.open("r")) throw new Error("Cannot read orbit.js");
    code = file.read();
    file.close();
    eval(code);
    CAROUSEL_ORBIT_READY = true;
}

function _parse(spec) {
    if (!spec) return {};
    if (typeof spec === "object") return spec;
    try { return eval("(" + spec + ")"); } catch (e) { return null; }
}

function _comp() {
    var comp = null;
    try { comp = app.project.activeItem; } catch (e) { comp = null; }
    if (comp && (comp instanceof CompItem)) return comp;
    return null;
}

function _fail(e) {
    var msg = e && e.message ? String(e.message) : String(e);
    msg = msg.replace(/^Error:\s*/, "");
    if (e && e.line) msg += " (" + e.line + ")";
    return '{"ok":false,"error":"' + _esc(msg) + '"}';
}

function _esc(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ").replace(/\r/g, " ");
}

function _num(v, min, max, fallback) {
    var n = parseFloat(v);
    if (isNaN(n) || !isFinite(n)) n = fallback;
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
}

function _round(n, d) {
    var p = Math.pow(10, d);
    return Math.round(n * p) / p;
}

function _propByMatch(group, matchName) {
    var i;
    var p;
    var found;
    if (!group || !matchName || group.propertyType === PropertyType.PROPERTY) return null;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        if (!p) continue;
        if (p.matchName === matchName) return p;
        if (p.propertyType !== PropertyType.PROPERTY) {
            found = _propByMatch(p, matchName);
            if (found) return found;
        }
    }
    return null;
}

function _fx(layer, name) {
    var g = layer.property("ADBE Effect Parade");
    var i;
    if (!g) return null;
    for (i = 1; i <= g.numProperties; i++) {
        if (g.property(i).name === name) return g.property(i);
    }
    return null;
}

function _knob(fx) {
    return fx ? fx.property(1) : null;
}

function _sent(req, key) {
    return !!(req && req[key] != null && String(req[key]) !== "");
}

function _read(layer, name, fallback) {
    var prop = _knob(_fx(layer, name));
    if (!prop) return fallback;
    try { return prop.value; } catch (e) { return fallback; }
}

function _readNow(layer, name, time, fallback) {
    var prop = _knob(_fx(layer, name));
    if (!prop) return fallback;
    try { return prop.valueAtTime(time, false); }
    catch (e) {
        try { return prop.value; } catch (e2) { return fallback; }
    }
}

function _write(layer, name, value, time) {
    var fx = _fx(layer, name);
    var prop;
    if (!fx) {
        fx = layer.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        fx.name = name;
    }
    prop = _knob(fx);
    if (!prop) {
        try { prop = fx.property("ADBE Slider Control-0001"); } catch (eKnob) { prop = null; }
    }
    if (!prop) return fx;
    if (prop.numKeys > 0) prop.setValueAtTime(time, value);
    else prop.setValue(value);
    return fx;
}

function _writeLoose(layer, name, value, time) {
    var fx = _fx(layer, name);
    var prop;
    if (!fx) return _write(layer, name, value, time);
    prop = _knob(fx);
    if (!prop) return _write(layer, name, value, time);
    if (prop.numKeys > 0) return fx;
    prop.setValue(value);
    return fx;
}

function _ensureKnob(layer, name, value, time) {
    if (_fx(layer, name)) return;
    _write(layer, name, value, time);
}

function _ensureOpacity(ctrl, time) {
    var dim;
    var opacity;
    if (_fx(ctrl, "Opacity")) {
        _removeFx(ctrl, "Dim");
        return;
    }
    if (_fx(ctrl, "Dim")) {
        dim = _num(_read(ctrl, "Dim", 25), 0, 100, 25);
        opacity = 100 - dim;
        _write(ctrl, "Opacity", opacity, time);
        _removeFx(ctrl, "Dim");
        return;
    }
    _write(ctrl, "Opacity", 100, time);
}

function _removeFx(layer, name) {
    var fx = _fx(layer, name);
    if (!fx) return;
    try { fx.remove(); } catch (e) {}
}

function _expr(prop) {
    try {
        if (!prop) return "";
        return String(prop.expression || "");
    } catch (e) { return ""; }
}

function _pos(layer) {
    var g = null;
    var pos = null;
    try { g = layer.property("ADBE Transform Group"); } catch (eG) { g = null; }
    if (!g) return { separated: false, pos: null };
    try { pos = g.property("ADBE Position"); } catch (eP) { pos = null; }
    if (pos && pos.dimensionsSeparated) {
        return {
            separated: true,
            x: g.property("ADBE Position_0"),
            y: g.property("ADBE Position_1"),
            z: g.property("ADBE Position_2"),
            pos: pos
        };
    }
    if (!pos) {
        try { pos = layer.position; } catch (ePos) { pos = null; }
    }
    return { separated: false, pos: pos };
}

function _rot(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Rotate Z");
}

function _turnProp(layer, axis) {
    var match = axis === "y" ? "ADBE Rotate Y" : "ADBE Rotate X";
    try { return layer.property("ADBE Transform Group").property(match); } catch (eTurn) { return null; }
}

function _scaleProp(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Scale");
}

function _opacity(layer) {
    try { return layer.property("ADBE Transform Group").property("ADBE Opacity"); }
    catch (eOp) { return null; }
}

function _anchor(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Anchor Point");
}

function _isControlComment(c) {
    c = String(c || "");
    return c === "carousel-orbit" || c.indexOf("carousel-orbit ") === 0;
}

function _isPoster(layer) {
    try { return String(layer.comment || "") === "carousel-orbit-poster"; }
    catch (ePoster) { return false; }
}

function _jsonStr(s) {
    return "\"" + String(s)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, "\\\"")
        .replace(/\r/g, "\\r")
        .replace(/\n/g, "\\n")
        .replace(/\t/g, "\\t") + "\"";
}

function _json(v) {
    var i;
    var k;
    var parts;
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "string") return _jsonStr(v);
    if (v instanceof Array) {
        parts = [];
        for (i = 0; i < v.length; i++) parts.push(_json(v[i]));
        return "[" + parts.join(",") + "]";
    }
    parts = [];
    for (k in v) {
        if (!v.hasOwnProperty(k) || v[k] === undefined) continue;
        parts.push(_jsonStr(k) + ":" + _json(v[k]));
    }
    return "{" + parts.join(",") + "}";
}

function _meta(ctrl) {
    var c = String(ctrl.comment || "");
    var data;
    if (c.indexOf("carousel-orbit ") !== 0) return { layers: [] };
    data = _parse(c.substring("carousel-orbit ".length));
    if (!data || typeof data !== "object") return { layers: [] };
    if (!(data.layers instanceof Array)) data.layers = [];
    return data;
}

function _saveMeta(ctrl, patch) {
    var data = _meta(ctrl);
    var k;
    for (k in patch) {
        if (patch.hasOwnProperty(k)) data[k] = patch[k];
    }
    ctrl.comment = "carousel-orbit " + _json(data);
}

function _loadSnaps(ctrl) {
    return _meta(ctrl).layers;
}

function _saveSnaps(ctrl, layers) {
    _saveMeta(ctrl, { layers: layers });
}

function _findControl(comp) {
    var i;
    var layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer.nullLayer && _isControlComment(layer.comment)) return layer;
    }
    return null;
}

function _findRigComp() {
    var i;
    var item;
    var j;
    var layer;
    if (!app.project) return "";
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (!(item instanceof CompItem)) continue;
        for (j = 1; j <= item.numLayers; j++) {
            layer = item.layer(j);
            if (_isControlComment(layer.comment)) return item.name;
        }
    }
    return "";
}

function _noRig() {
    var where = _findRigComp();
    if (where) return '{"ok":true,"hasRig":false,"where":"' + _esc(where) + '"}';
    return '{"ok":true,"hasRig":false}';
}

function _isSlide(layer) {
    if (!layer) return false;
    if (_isPoster(layer)) return false;
    if (_isControlComment(layer.comment)) return false;
    if (layer.nullLayer || layer.locked) return false;
    try {
        if (layer instanceof CameraLayer) return false;
        if (layer instanceof LightLayer) return false;
    } catch (eKind) {}
    try {
        if (!layer.position) return false;
    } catch (ePos) { return false; }
    return true;
}

function _hasCarouselExpr(layer) {
    var p = _pos(layer);
    var expr = "";
    if (p.separated) expr = p.x ? _expr(p.x) : "";
    else expr = p.pos ? _expr(p.pos) : "";
    if (expr.indexOf("carousel-orbit") >= 0) return true;
    try { if (_expr(_opacity(layer)).indexOf("carousel-orbit") >= 0) return true; } catch (eOp) {}
    try { if (_expr(_scaleProp(layer)).indexOf("carousel-orbit") >= 0) return true; } catch (eSc) {}
    try { if (_expr(_turnProp(layer, "y")).indexOf("carousel-orbit") >= 0) return true; } catch (eY) {}
    try { if (_expr(_remap(layer)).indexOf("carousel-orbit") >= 0) return true; } catch (eMap) {}
    return false;
}

function _isRigged(layer) {
    if (_isPoster(layer)) return false;
    if (_fx(layer, "Carousel Index")) return true;
    try {
        if (layer.parent && _isControlComment(layer.parent.comment)) return true;
    } catch (ePar) {}
    return _hasCarouselExpr(layer);
}

function _selected(comp) {
    var raw = [];
    var out = [];
    var i;
    try { raw = comp.selectedLayers || []; } catch (e) { raw = []; }
    for (i = 0; i < raw.length; i++) {
        if (_isSlide(raw[i])) out.push(raw[i]);
    }
    return out;
}

function _sortLayers(layers) {
    var rows = [];
    var out = [];
    var i;
    for (i = 0; i < layers.length; i++) rows.push({ layer: layers[i], key: layers[i].index });
    rows.sort(function (a, b) { return a.key - b.key; });
    for (i = 0; i < rows.length; i++) out.push(rows[i].layer);
    return out;
}

function _memberIds(ctrl) {
    var snaps = _loadSnaps(ctrl);
    var ids = {};
    var i;
    var any = false;
    for (i = 0; i < snaps.length; i++) {
        if (!snaps[i] || snaps[i].id == null) continue;
        ids[String(snaps[i].id)] = true;
        any = true;
    }
    ids.any = any;
    return ids;
}

function _layerById(comp, id) {
    var i;
    var want = Number(id);
    if (!want) return null;
    for (i = 1; i <= comp.numLayers; i++) {
        if (Number(comp.layer(i).id) === want) return comp.layer(i);
    }
    return null;
}

function _findSnap(snaps, id) {
    var i;
    var want = Number(id);
    for (i = 0; i < snaps.length; i++) {
        if (snaps[i] && Number(snaps[i].id) === want) return snaps[i];
    }
    return null;
}

function _snapCopy(snap, id) {
    var o = {};
    var k;
    for (k in snap) {
        if (snap.hasOwnProperty(k)) o[k] = snap[k];
    }
    o.id = id;
    return o;
}

function _copyVal(v) {
    var i;
    var a;
    if (v instanceof Array) {
        a = [];
        for (i = 0; i < v.length; i++) a.push(v[i]);
        return a;
    }
    return v;
}

function _capProp(prop) {
    var o = { keys: [] };
    var i;
    if (!prop) return null;
    try { o.expr = String(prop.expression || ""); } catch (e0) { o.expr = ""; }
    try { o.on = prop.expressionEnabled !== false; } catch (e1) { o.on = true; }
    if (prop.numKeys < 1) {
        o.v = _copyVal(prop.value);
        return o;
    }
    for (i = 1; i <= prop.numKeys; i++) {
        o.keys.push({ t: prop.keyTime(i), v: _copyVal(prop.keyValue(i)) });
    }
    return o;
}

function _asValue(prop, v) {
    var kind;
    if (!(v instanceof Array)) return v;
    try { kind = prop.propertyValueType; } catch (e) { kind = null; }
    if (kind === PropertyValueType.OneD) return v.length ? v[0] : 0;
    if ((kind === PropertyValueType.TwoD || kind === PropertyValueType.TwoD_SPATIAL) && v.length > 2) return [v[0], v[1]];
    if ((kind === PropertyValueType.ThreeD || kind === PropertyValueType.ThreeD_SPATIAL) && v.length < 3) return [v[0] || 0, v[1] || 0, 0];
    return v;
}

function _putProp(prop, snap) {
    var i;
    var k;
    if (!prop || !snap) return;
    try { prop.expression = ""; } catch (e0) {}
    while (prop.numKeys > 0) prop.removeKey(1);
    if (snap.keys && snap.keys.length) {
        for (i = 0; i < snap.keys.length; i++) {
            k = snap.keys[i];
            prop.setValueAtTime(k.t, _asValue(prop, k.v));
        }
    } else if (snap.v !== undefined) {
        prop.setValue(_asValue(prop, snap.v));
    }
    if (snap.expr) {
        prop.expression = snap.expr;
        try { prop.expressionEnabled = snap.on !== false; } catch (e11) {}
    }
}

function _capture(layer) {
    var pos = _pos(layer);
    var snap = {
        id: layer.id,
        parent: layer.parent ? layer.parent.id : 0,
        threeD: layer.threeDLayer === true,
        sep: !!pos.separated,
        anchor: _capProp(_anchor(layer)),
        rot: _capProp(_rot(layer)),
        scale: _capProp(_scaleProp(layer)),
        opacity: _capProp(_opacity(layer)),
        startTime: layer.startTime,
        inPoint: layer.inPoint,
        outPoint: layer.outPoint,
        remapOn: false
    };
    try { snap.remapOn = layer.timeRemapEnabled === true; } catch (eRemap) { snap.remapOn = false; }
    if (snap.remapOn) snap.remap = _capProp(_remap(layer));
    try { snap.orient = _capProp(layer.property("ADBE Transform Group").property("ADBE Orientation")); } catch (eOri) {}
    snap.rotX = _capProp(_turnProp(layer, "x"));
    snap.rotY = _capProp(_turnProp(layer, "y"));
    if (pos.separated) {
        snap.x = _capProp(pos.x);
        snap.y = _capProp(pos.y);
        if (pos.z) snap.z = _capProp(pos.z);
    } else {
        snap.pos = _capProp(pos.pos);
    }
    return snap;
}

function _remember(ctrl, layer) {
    var snaps = _loadSnaps(ctrl);
    if (_findSnap(snaps, layer.id)) return;
    snaps.push(_capture(layer));
    _saveSnaps(ctrl, snaps);
}

function _forget(ctrl, layer) {
    var snaps = _loadSnaps(ctrl);
    var next = [];
    var i;
    var want = Number(layer.id);
    for (i = 0; i < snaps.length; i++) {
        if (snaps[i] && Number(snaps[i].id) === want) continue;
        next.push(snaps[i]);
    }
    _saveSnaps(ctrl, next);
}

function _clearPosExpr(layer) {
    var p = _pos(layer);
    if (p.separated) {
        try { p.x.expression = ""; } catch (e) {}
        try { p.y.expression = ""; } catch (e2) {}
        if (p.z) { try { p.z.expression = ""; } catch (e3) {} }
    } else {
        try { p.pos.expression = ""; } catch (e4) {}
    }
}

function _clearTurn(layer) {
    var x = _turnProp(layer, "x");
    var y = _turnProp(layer, "y");
    var orient = null;
    try { if (x) x.expression = ""; } catch (eX) {}
    try { if (y) y.expression = ""; } catch (eY) {}
    try { orient = layer.property("ADBE Transform Group").property("ADBE Orientation"); } catch (eOri) { orient = null; }
    try { if (orient) orient.expression = ""; } catch (eOri2) {}
}

function _clearOwned(layer, ctrl) {
    _removePoster(layer);
    _clearPlay(layer, true);
    _clearPosExpr(layer);
    try { _rot(layer).expression = ""; } catch (eRot) {}
    try { _scaleProp(layer).expression = ""; } catch (eScale) {}
    _clearTurn(layer);
    try { _opacity(layer).expression = ""; } catch (eOp) {}
    _removeFx(layer, "Carousel Index");
    _removeFx(layer, "Carousel Saturation");
    _removeFx(layer, "Carousel Blur");
    if (ctrl && layer.parent === ctrl) {
        try { layer.parent = null; } catch (ePar) {}
    }
}

function _restore(layer, snap, comp, ctrl) {
    var parent = null;
    var pos;
    if (!snap) throw new Error("No original");
    _clearOwned(layer, ctrl);
    if (snap.parent) {
        parent = _layerById(comp, snap.parent);
        if (!parent || parent === layer || parent === ctrl) parent = null;
    }
    try { layer.parent = parent; } catch (ePar) {}
    try { layer.threeDLayer = snap.threeD === true; } catch (eSolid) {}
    pos = layer.property("ADBE Transform Group").property("ADBE Position");
    if (!!pos.dimensionsSeparated !== !!snap.sep) {
        try { pos.dimensionsSeparated = !!snap.sep; } catch (eSep) {}
    }
    _putProp(_anchor(layer), snap.anchor);
    if (snap.sep) {
        _putProp(layer.property("ADBE Transform Group").property("ADBE Position_0"), snap.x);
        _putProp(layer.property("ADBE Transform Group").property("ADBE Position_1"), snap.y);
        if (snap.z) {
            try { _putProp(layer.property("ADBE Transform Group").property("ADBE Position_2"), snap.z); } catch (eZ) {}
        }
    } else {
        _putProp(layer.position, snap.pos);
    }
    _putProp(_rot(layer), snap.rot);
    _putProp(_scaleProp(layer), snap.scale);
    _putProp(_opacity(layer), snap.opacity);
    if (snap.orient) {
        try { _putProp(layer.property("ADBE Transform Group").property("ADBE Orientation"), snap.orient); } catch (eOri) {}
    }
    if (snap.rotX) {
        try { _putProp(_turnProp(layer, "x"), snap.rotX); } catch (eX) {}
    }
    if (snap.rotY) {
        try { _putProp(_turnProp(layer, "y"), snap.rotY); } catch (eY) {}
    }
    if (snap.remapOn) {
        try { layer.timeRemapEnabled = true; } catch (eOn) {}
        try { _putProp(_remap(layer), snap.remap); } catch (eMap) {}
    }
    if (snap.startTime != null) {
        try { layer.startTime = snap.startTime; } catch (eStart) {}
    }
    if (snap.inPoint != null) {
        try { layer.inPoint = snap.inPoint; } catch (eIn) {}
    }
    if (snap.outPoint != null) {
        try { layer.outPoint = snap.outPoint; } catch (eOut) {}
    }
}

function _strip(layer, ctrl) {
    _clearOwned(layer, ctrl);
    try { layer.threeDLayer = false; } catch (eSolid) {}
}

function _rigged(comp, includeOff) {
    var out = [];
    var i;
    var layer;
    var ctrl = _findControl(comp);
    var members;
    var hits;
    members = ctrl ? _memberIds(ctrl) : null;
    if (members && members.any) {
        hits = 0;
        for (i = 1; i <= comp.numLayers; i++) {
            if (members[String(comp.layer(i).id)]) hits++;
        }
        if (!hits) members = null;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (!includeOff && layer.locked) continue;
        if (_isPoster(layer)) continue;
        if (_isControlComment(layer.comment)) continue;
        if (layer.nullLayer) continue;
        try {
            if (layer instanceof CameraLayer || layer instanceof LightLayer) continue;
        } catch (eKind) {}
        if (members && members.any && !members[String(layer.id)]) continue;
        if (_isRigged(layer)) out.push(layer);
    }
    out.sort(function (a, b) {
        var d = _read(a, "Carousel Index", 0) - _read(b, "Carousel Index", 0);
        if (d) return d;
        return a.index - b.index;
    });
    return out;
}

function _lastSlide(layers) {
    var i;
    var best = null;
    var bestI = -1;
    var idx;
    for (i = 0; i < layers.length; i++) {
        idx = _read(layers[i], "Carousel Index", i);
        if (!best || idx > bestI) {
            best = layers[i];
            bestI = idx;
        }
    }
    return best;
}

function _cycle(layer, ctrl) {
    var p = ctrl;
    while (p) {
        if (p === layer) return true;
        p = p.parent;
    }
    return false;
}

function _anchorTarget(layer) {
    var ap = layer.anchorPoint;
    var r = null;
    var next;
    try {
        if (ap.expression && String(ap.expression).length && ap.expressionEnabled !== false) return null;
    } catch (e0) {}
    if (ap.numKeys > 0) return null;
    try { r = layer.sourceRectAtTime(layer.containingComp.time, false); } catch (e) { return null; }
    if (!r || !(r.width || r.height)) return null;
    next = [r.left + r.width / 2, r.top + r.height / 2];
    if (ap.value.length > 2) next.push(ap.value[2]);
    return next;
}

function _samePoint(a, b) {
    var i;
    var n = Math.min(a.length, b.length);
    for (i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > 0.05) return false;
    return true;
}

function _plantAnchor(layer) {
    var next = _anchorTarget(layer);
    var cur;
    if (!next) return false;
    cur = layer.anchorPoint.value;
    if (_samePoint(cur, next)) return false;
    layer.anchorPoint.setValue(next);
    return true;
}

function _setNumber(prop, value, time) {
    if (!prop) return;
    if (prop.numKeys > 0) prop.setValueAtTime(time, value);
    else prop.setValue(value);
}

function _centerControl(ctrl, comp) {
    var point = [comp.width / 2, comp.height / 2];
    var group = null;
    var pos = null;
    var cur;
    var next;
    if (ctrl.parent) {
        try { point = ctrl.parent.fromComp(point); } catch (eFrom) {}
    }
    try { group = ctrl.property("ADBE Transform Group"); } catch (eG) { group = null; }
    if (!group) return;
    try { pos = group.property("ADBE Position"); } catch (eP) { pos = null; }
    if (!pos) return;
    if (pos.dimensionsSeparated) {
        _setNumber(group.property("ADBE Position_0"), point[0], comp.time);
        _setNumber(group.property("ADBE Position_1"), point[1], comp.time);
        return;
    }
    cur = pos.value;
    next = [point[0], point[1]];
    if (cur && cur.length > 2) next.push(cur[2]);
    if (pos.numKeys > 0) pos.setValueAtTime(comp.time, next);
    else pos.setValue(next);
}

function _ensureControl(comp) {
    var ctrl = _findControl(comp);
    var pos;
    if (ctrl) return { layer: ctrl, created: false };
    ctrl = comp.layers.addNull();
    ctrl.name = "Carousel";
    ctrl.comment = "carousel-orbit";
    try { ctrl.label = 11; } catch (eLabel) {}
    try { ctrl.threeDLayer = true; } catch (eSolid) {}
    try {
        pos = ctrl.property("ADBE Transform Group").property("ADBE Position");
        if (pos && pos.dimensionsSeparated) pos.dimensionsSeparated = false;
    } catch (eSep) {}
    return { layer: ctrl, created: true };
}

function _joinedPos(layer) {
    var pos;
    try {
        pos = layer.property("ADBE Transform Group").property("ADBE Position");
        if (pos && pos.dimensionsSeparated) pos.dimensionsSeparated = false;
        return pos;
    } catch (ePos) { return null; }
}

function _applyExprs(layer, name, count) {
    var g = $.global;
    var n = Math.round(count);
    var pos;
    var y;
    var xr;
    var orient;
    var op;
    if (!(n >= 1)) n = 1;
    pos = _joinedPos(layer);
    if (pos) pos.expression = g.carouselPositionExpr(name, n);
    try { _rot(layer).expression = ""; } catch (eRot) {}
    try {
        orient = layer.property("ADBE Transform Group").property("ADBE Orientation");
        if (orient) {
            orient.expression = "";
            if (orient.numKeys < 1) orient.setValue([0, 0, 0]);
            else orient.expression = "[0, 0, 0]";
        }
    } catch (eOri) {}
    try {
        xr = _turnProp(layer, "x");
        if (xr) {
            xr.expression = "";
            if (xr.numKeys < 1) xr.setValue(0);
            else xr.expression = "0";
        }
    } catch (eX) {}
    y = _turnProp(layer, "y");
    try { if (y) y.expression = g.carouselTurnExpr(name, n); } catch (eY) {}
    _scaleProp(layer).expression = g.carouselScaleExpr(name, n);
    op = _opacity(layer);
    try { if (op) op.expression = g.carouselOpacityExpr(name, n); } catch (eOp) {}
}

function _bind(layer, ctrl, index, isNew, name) {
    try {
        if (layer.locked) return false;
        if (_cycle(layer, ctrl)) return false;
        if (isNew) _remember(ctrl, layer);
        _plantAnchor(layer);
        try { layer.threeDLayer = true; } catch (eSolid) {}
        if (layer.parent !== ctrl) layer.parent = ctrl;
        _joinedPos(layer);
        _write(layer, "Carousel Index", index, layer.containingComp.time);
        _applyExprs(layer, name, 1);
        _extendToEnd(layer, layer.containingComp);
        return true;
    } catch (e) {
        return false;
    }
}

function _replant(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    var n = rigged.length;
    var name = ctrl.name;
    if (!(n >= 1)) n = 1;
    _ensureKnob(ctrl, "Radius", 150, comp.time);
    _ensureKnob(ctrl, "Depth", 0, comp.time);
    _ensureKnob(ctrl, "Pull", 50, comp.time);
    _ensureKnob(ctrl, "Turn", 0, comp.time);
    _ensureKnob(ctrl, "Grow", 30, comp.time);
    _ensureOpacity(ctrl, comp.time);
    _ensureKnob(ctrl, "Visible", 3, comp.time);
    _ensureKnob(ctrl, "Lag", 0, comp.time);
    _ensureKnob(ctrl, "Scroll", 1, comp.time);
    _ensureKnob(ctrl, "Saturation", 0, comp.time);
    _ensureKnob(ctrl, "Blur", 0, comp.time);
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        try {
            try { rigged[i].threeDLayer = true; } catch (eSolid) {}
            if (rigged[i].parent !== ctrl) rigged[i].parent = ctrl;
            _applyExprs(rigged[i], name, n);
        } catch (ePlant) {}
    }
    _syncPlay(comp, ctrl);
    try { _applySat(comp, ctrl); } catch (eSat) {}
    try { _applyBlur(comp, ctrl); } catch (eBlur) {}
    _extendRig(comp, ctrl);
    return n;
}

function _slideCount(comp, ctrl) {
    var n = 0;
    try { n = _rigged(comp, true).length; } catch (eN) { n = 0; }
    if (!(n >= 1)) n = 1;
    return n;
}

function _compFps(comp) {
    var fps = 0;
    try { fps = comp.frameRate; } catch (eFps) { fps = 0; }
    if (!(fps > 0)) fps = 0;
    return fps;
}

function _framesBetween(comp, t0, t1) {
    var step = 0;
    try { step = comp.frameDuration; } catch (eDur) { step = 0; }
    if (!(step > 0)) {
        step = _compFps(comp);
        if (!(step > 0)) return 0;
        step = 1 / step;
    }
    return Math.round(Math.abs(t1 - t0) / step);
}

function _swipeFramesAt(comp, ctrl) {
    var prop = _knob(_fx(ctrl, "Scroll"));
    var n;
    var i;
    var t;
    var best;
    var bestDist;
    var dist;
    var t0;
    var t1;
    var hold;
    var move;
    if (!prop || prop.numKeys < 2) return null;
    n = prop.numKeys;
    t = comp.time;
    best = 0;
    bestDist = 1e9;
    for (i = 1; i < n; i++) {
        if (Math.abs(prop.keyValue(i + 1) - prop.keyValue(i)) < 0.05) continue;
        t0 = prop.keyTime(i);
        t1 = prop.keyTime(i + 1);
        if (t >= t0 - 0.0005 && t <= t1 + 0.0005) dist = 0;
        else dist = Math.min(Math.abs(t - t0), Math.abs(t - t1));
        if (dist < bestDist) {
            bestDist = dist;
            best = i;
        }
    }
    if (!(best >= 1)) return null;
    move = _framesBetween(comp, prop.keyTime(best), prop.keyTime(best + 1));
    hold = 0;
    if (best > 1 && Math.abs(prop.keyValue(best) - prop.keyValue(best - 1)) < 0.05) {
        hold = _framesBetween(comp, prop.keyTime(best - 1), prop.keyTime(best));
    }
    if (!(move >= 1)) return null;
    return { hold: hold, move: move };
}

function _clearKeysBetween(prop, fromT, toT) {
    var i;
    var t;
    for (i = prop.numKeys; i >= 1; i--) {
        t = prop.keyTime(i);
        if (t > fromT + 0.0005 && t < toT - 0.0005) prop.removeKey(i);
    }
}

function _keyBefore(prop, time) {
    var i;
    for (i = 1; i <= prop.numKeys; i++) {
        if (prop.keyTime(i) < time - 0.0005) return true;
    }
    return false;
}

function _keyNear(prop, time) {
    var i;
    var best = 0;
    var gap = 1e9;
    var d;
    for (i = 1; i <= prop.numKeys; i++) {
        d = Math.abs(prop.keyTime(i) - time);
        if (d < gap) {
            gap = d;
            best = i;
        }
    }
    return best;
}

function _easeKey(prop, index) {
    var easeIn;
    var easeOut;
    var soft = 70;
    if (!index) return;
    try {
        easeIn = new KeyframeEase(0, soft);
        easeOut = new KeyframeEase(0, soft);
        prop.setInterpolationTypeAtKey(
            index,
            KeyframeInterpolationType.BEZIER,
            KeyframeInterpolationType.BEZIER
        );
        try { prop.setTemporalAutoBezierAtKey(index, false); } catch (eAuto) {}
        prop.setTemporalEaseAtKey(index, [easeIn], [easeOut]);
        try { prop.setTemporalContinuousAtKey(index, true); } catch (eCont) {}
    } catch (eEase) {}
}

function _extendToEnd(layer, comp) {
    var end;
    if (!layer || !comp) return;
    try { end = comp.duration; } catch (eDur) { return; }
    if (!(end > 0)) return;
    try {
        if (layer.outPoint + 0.0005 < end) layer.outPoint = end;
    } catch (eOut) {
        try {
            if (_canPlay(layer) && layer.timeRemapEnabled !== true) layer.timeRemapEnabled = true;
            if (layer.outPoint + 0.0005 < end) layer.outPoint = end;
        } catch (eAgain) {}
    }
}

function _extendRig(comp, ctrl) {
    var rigged = _rigged(comp, true);
    var i;
    var poster;
    if (ctrl) _extendToEnd(ctrl, comp);
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        _extendToEnd(rigged[i], comp);
        poster = _findPoster(rigged[i]);
        if (poster) _extendToEnd(poster, comp);
    }
}

function _shortOfEnd(comp, ctrl) {
    var rigged = _rigged(comp, true);
    var i;
    var poster;
    var end = comp.duration;
    if (ctrl && ctrl.outPoint + 0.0005 < end) return true;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].outPoint + 0.0005 < end) return true;
        poster = _findPoster(rigged[i]);
        if (poster && poster.outPoint + 0.0005 < end) return true;
    }
    return false;
}

function _canPlay(layer) {
    var src;
    var dur;
    try { src = layer.source; } catch (eSrc) { return false; }
    if (!src) return false;
    try { dur = src.duration; } catch (eDur) { dur = 0; }
    return dur > 0;
}

function _remap(layer) {
    try { return layer.property("ADBE Time Remapping"); }
    catch (eRemap) { return null; }
}

function _playEnabled(comp, ctrl) {
    var meta;
    if (!ctrl) return false;
    meta = _meta(ctrl);
    if (meta.play === false) return false;
    return true;
}

function _hasPlayStuff(comp) {
    var rigged = _rigged(comp, true);
    var i;
    var remap;
    var expr;
    for (i = 0; i < rigged.length; i++) {
        if (!_canPlay(rigged[i])) continue;
        remap = _remap(rigged[i]);
        expr = remap ? _expr(remap) : "";
        if (expr.indexOf("// carousel-orbit-play") === 0) return true;
        if (_findPoster(rigged[i])) return true;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        if (_isPoster(comp.layer(i))) return true;
    }
    return false;
}

function _clearPlay(layer, forceOff) {
    var remap = _remap(layer);
    var expr = remap ? _expr(remap) : "";
    var ours = expr.indexOf("carousel-orbit") >= 0;
    if (!remap) return;
    if (!ours && forceOff !== true) return;
    try { remap.expression = ""; } catch (eClr) {}
    try { layer.timeRemapEnabled = false; } catch (eOff) {}
}

function _holdPlay(layer) {
    var remap;
    _removePoster(layer);
    if (!_canPlay(layer)) {
        _clearPlay(layer);
        return;
    }
    try { if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true; } catch (eOn) {}
    remap = _remap(layer);
    if (remap) {
        try { remap.expression = "// carousel-orbit-still\n0"; } catch (eExpr) {}
    }
}

function _applyPlay(layer, name, count) {
    var remap;
    var n = Math.round(count);
    if (!(n >= 1)) n = 1;
    if (!_canPlay(layer)) {
        _holdPlay(layer);
        return;
    }
    try { if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true; } catch (eOn) {}
    remap = _remap(layer);
    if (!remap) return;
    try { remap.expression = $.global.carouselPlayExpr(name, n); } catch (eExpr) {}
    _ensurePoster(layer, name, n);
}

function _plantPlay(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    var n = rigged.length;
    if (!(n >= 1)) n = 1;
    _ensureKnob(ctrl, "Fade", 10, comp.time);
    _ensureKnob(ctrl, "Reset", 1, comp.time);
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        _applyPlay(rigged[i], ctrl.name, n);
    }
}

function _plantStill(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        _holdPlay(rigged[i]);
    }
    _purgePosters(comp);
}

function _syncPlay(comp, ctrl) {
    if (_playEnabled(comp, ctrl)) _plantPlay(comp, ctrl);
    else _plantStill(comp, ctrl);
}

function _setPlay(comp, ctrl, on) {
    _saveMeta(ctrl, { play: on === true });
    if (on === true) _plantPlay(comp, ctrl);
    else _plantStill(comp, ctrl);
}

function _playNeeds(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    var remap;
    var expr = "";
    if (ctrl && !_playEnabled(comp, ctrl)) return false;
    for (i = 0; i < rigged.length; i++) {
        if (!_canPlay(rigged[i])) continue;
        remap = _remap(rigged[i]);
        expr = remap ? _expr(remap) : "";
        if (!remap || expr.indexOf("// carousel-orbit-play") !== 0 || expr.indexOf("play = play % dur;") < 0) return true;
        if (expr.indexOf("effect(\"Reset\")") < 0) return true;
        if (!_findPoster(rigged[i])) return true;
        remap = _remap(_findPoster(rigged[i]));
        expr = remap ? _expr(remap) : "";
        if (expr.indexOf("// carousel-orbit-poster-map") !== 0 || expr.indexOf("effect(\"Reset\")") < 0) return true;
    }
    return false;
}

function _stillNeeds(comp, ctrl) {
    var rigged;
    var i;
    var remap;
    var expr;
    if (ctrl && _playEnabled(comp, ctrl)) return false;
    rigged = _rigged(comp, false);
    for (i = 0; i < rigged.length; i++) {
        if (!_canPlay(rigged[i])) continue;
        if (_findPoster(rigged[i])) return true;
        try { if (!rigged[i].timeRemapEnabled) return true; } catch (eOn) { return true; }
        remap = _remap(rigged[i]);
        expr = remap ? _expr(remap) : "";
        if (expr.indexOf("// carousel-orbit-still") !== 0) return true;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        if (_isPoster(comp.layer(i))) return true;
    }
    return false;
}

function _findPoster(layer) {
    var comp = layer.containingComp;
    var i;
    var other;
    if (!comp) return null;
    for (i = 1; i <= comp.numLayers; i++) {
        other = comp.layer(i);
        if (!_isPoster(other)) continue;
        try { if (other.parent === layer) return other; } catch (eParent) {}
    }
    return null;
}

function _removePoster(layer) {
    var comp;
    var i;
    var other;
    try { comp = layer.containingComp; } catch (eComp) { return; }
    if (!comp) return;
    for (i = comp.numLayers; i >= 1; i--) {
        other = comp.layer(i);
        if (!_isPoster(other)) continue;
        try { if (other.parent !== layer) continue; } catch (eParent) { continue; }
        try { other.locked = false; } catch (eLock) {}
        try { other.parent = null; } catch (ePar) {}
        try { other.remove(); } catch (eRm) {}
    }
}

function _sweepCarousel(comp, ctrl) {
    var i;
    var layer;
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_isPoster(layer) || _isControlComment(layer.comment)) continue;
        if (!_fx(layer, "Carousel Index") && !_hasCarouselExpr(layer) && !(ctrl && layer.parent === ctrl)) continue;
        try { _strip(layer, ctrl); } catch (eSweep) {}
    }
}

function _purgePosters(comp) {
    var i;
    var layer;
    if (!comp) return;
    for (i = comp.numLayers; i >= 1; i--) {
        layer = comp.layer(i);
        if (!_isPoster(layer)) continue;
        try { layer.locked = false; } catch (eLock) {}
        try { layer.parent = null; } catch (ePar) {}
        try { layer.remove(); } catch (eRm) {}
    }
}

function _ensurePoster(layer, name, count) {
    var poster = _findPoster(layer);
    var position;
    var scale;
    var opacity;
    var remap;
    var orient;
    if (!poster) {
        poster = layer.duplicate();
        try { poster.comment = "carousel-orbit-poster"; } catch (eNote) {}
        try { poster.name = layer.name + " poster"; } catch (eName) {}
        try { poster.moveBefore(layer); } catch (eMove) {}
    }
    try { poster.locked = false; } catch (eUnlock) {}
    _removeFx(poster, "Carousel Index");
    _clearPosExpr(poster);
    try { _rot(poster).expression = ""; } catch (eRot) {}
    try { _scaleProp(poster).expression = ""; } catch (eScale) {}
    _clearTurn(poster);
    try { poster.threeDLayer = layer.threeDLayer === true; } catch (eSolid) {}
    try { if (poster.parent !== layer) poster.parent = layer; } catch (ePar) {}
    try { poster.collapseTransformation = false; } catch (eCol) {}
    try { poster.audioEnabled = false; } catch (eAud) {}
    try { poster.shy = true; } catch (eShy) {}
    try {
        position = poster.property("ADBE Transform Group").property("ADBE Position");
        if (position.dimensionsSeparated) position.dimensionsSeparated = false;
        position.expression = "parent.anchorPoint";
    } catch (ePos) {}
    try { poster.property("ADBE Transform Group").property("ADBE Anchor Point").expression = "parent.anchorPoint"; } catch (eAnchor) {}
    try { _rot(poster).expression = "0"; } catch (eRot2) {}
    try {
        orient = poster.property("ADBE Transform Group").property("ADBE Orientation");
        if (orient) orient.expression = "[0,0,0]";
    } catch (eOri) {}
    try {
        var xr = _turnProp(poster, "x");
        var yr = _turnProp(poster, "y");
        if (xr) xr.expression = "0";
        if (yr) yr.expression = "0";
    } catch (eTurn) {}
    try {
        scale = _scaleProp(poster);
        scale.expression = "";
        if (scale.value.length > 2) scale.setValue([100, 100, 100]);
        else scale.setValue([100, 100]);
    } catch (eSet) {}
    try { if (!poster.timeRemapEnabled) poster.timeRemapEnabled = true; } catch (eOn) {}
    remap = _remap(poster);
    try {
        if (remap) {
            if ($.global.carouselPosterMapExpr) remap.expression = $.global.carouselPosterMapExpr(name, count);
            else remap.expression = "// carousel-orbit-poster\n0";
        }
    } catch (eMap) {}
    try {
        opacity = poster.property("ADBE Transform Group").property("ADBE Opacity");
        opacity.expression = $.global.carouselPosterExpr(name, count);
    } catch (eOp) {}
    _posterLook(poster, name, count);
    _extendToEnd(poster, layer.containingComp);
    _extendToEnd(layer, layer.containingComp);
}

function _applySat(comp, ctrl) {
    var amount = _read(ctrl, "Saturation", 0);
    var rigged = _rigged(comp, false);
    var i;
    var fx;
    var prop;
    var parade;
    var any = false;
    for (i = 0; i < rigged.length; i++) {
        if (_fx(rigged[i], "Carousel Saturation")) any = true;
    }
    if (!amount && !any) return;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        fx = _fx(rigged[i], "Carousel Saturation");
        if (fx && fx.matchName !== "ADBE Vibrance") {
            try { fx.remove(); } catch (eOld) {}
            fx = null;
        }
        if (!fx) {
            try { parade = rigged[i].property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
            if (!parade) continue;
            try { fx = parade.addProperty("ADBE Vibrance"); } catch (eAdd) { fx = null; }
            if (!fx) continue;
            try { fx.name = "Carousel Saturation"; } catch (eName) {}
        }
        prop = _propByMatch(fx, "ADBE Vibrance-0002");
        if (!prop) continue;
        try { prop.expression = $.global.carouselSatExpr(ctrl.name, rigged.length); } catch (eExpr) {}
    }
}

function _applyBlur(comp, ctrl) {
    var amount = _read(ctrl, "Blur", 0);
    var rigged = _rigged(comp, false);
    var i;
    var fx;
    var prop;
    var edge;
    var parade;
    var any = false;
    for (i = 0; i < rigged.length; i++) {
        if (_fx(rigged[i], "Carousel Blur")) any = true;
    }
    if (!amount && !any) return;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        fx = _fx(rigged[i], "Carousel Blur");
        if (fx && fx.matchName !== "ADBE Gaussian Blur 2") {
            try { fx.remove(); } catch (eOld) {}
            fx = null;
        }
        if (!fx) {
            try { parade = rigged[i].property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
            if (!parade) continue;
            try { fx = parade.addProperty("ADBE Gaussian Blur 2"); } catch (eAdd) { fx = null; }
            if (!fx) continue;
            try { fx.name = "Carousel Blur"; } catch (eName) {}
        }
        edge = _propByMatch(fx, "ADBE Gaussian Blur 2-0003");
        try { if (edge && edge.numKeys < 1) edge.setValue(1); } catch (eEdge) {}
        prop = _propByMatch(fx, "ADBE Gaussian Blur 2-0001");
        if (!prop) continue;
        try { prop.expression = $.global.carouselBlurExpr(ctrl.name, rigged.length); } catch (eExpr) {}
    }
}

function _posterLook(poster, name, count) {
    var parade = null;
    var sat = _fx(poster, "Carousel Saturation");
    var blur = _fx(poster, "Carousel Blur");
    var prop;
    var edge;
    try { parade = poster.property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
    if (!parade) return;
    if (!sat || String(sat.matchName) !== "ADBE Vibrance") {
        try { if (sat) sat.remove(); } catch (eOld) {}
        try { sat = parade.addProperty("ADBE Vibrance"); } catch (eAdd) { sat = null; }
        try { if (sat) sat.name = "Carousel Saturation"; } catch (eName) {}
    }
    if (sat) {
        prop = _propByMatch(sat, "ADBE Vibrance-0002");
        try { if (prop) prop.expression = $.global.carouselSatExpr(name, count, true); } catch (eSat) {}
    }
    if (!blur || String(blur.matchName) !== "ADBE Gaussian Blur 2") {
        try { if (blur) blur.remove(); } catch (eOldBlur) {}
        try { blur = parade.addProperty("ADBE Gaussian Blur 2"); } catch (eAddBlur) { blur = null; }
        try { if (blur) blur.name = "Carousel Blur"; } catch (eBlurName) {}
    }
    if (!blur) return;
    edge = _propByMatch(blur, "ADBE Gaussian Blur 2-0003");
    try { if (edge && edge.numKeys < 1) edge.setValue(1); } catch (eEdge) {}
    prop = _propByMatch(blur, "ADBE Gaussian Blur 2-0001");
    try { if (prop) prop.expression = $.global.carouselBlurExpr(name, count, true); } catch (eBlur) {}
}

function carouselPeek(spec) {
    try {
        var req = _parse(spec) || {};
        if (!app.project) return '{"ok":true,"hasComp":false,"selected":0,"hasRig":false}';
        _load(req.ext);
        var comp = _comp();
        if (!comp) return '{"ok":true,"hasComp":false,"selected":0,"hasRig":false}';
        var selected = _selected(comp);
        var rigged = _rigged(comp, false);
        var ctrl = _findControl(comp);
        var fps = _compFps(comp);
        var swipe = null;
        var body = '{"ok":true,"hasComp":true'
            + ',"comp":"' + _esc(comp.name) + '"'
            + ',"fps":' + fps
            + ',"selected":' + selected.length
            + ',"rigged":' + rigged.length
            + ',"hasRig":' + (ctrl ? "true" : "false");
        if (ctrl) {
            var now = comp.time;
            swipe = _swipeFramesAt(comp, ctrl);
            body += ',"radius":' + _round(_readNow(ctrl, "Radius", now, 150), 2)
                + ',"depth":' + _round(_readNow(ctrl, "Depth", now, 0), 2)
                + ',"pull":' + _round(_readNow(ctrl, "Pull", now, 50), 2)
                + ',"turn":' + _round(_readNow(ctrl, "Turn", now, 0), 2)
                + ',"grow":' + _round(_readNow(ctrl, "Grow", now, 30), 2)
                + ',"opacity":' + _round(_readNow(ctrl, "Opacity", now, 100), 2)
                + ',"visible":' + _round(_readNow(ctrl, "Visible", now, 3), 0)
                + ',"lag":' + _round(_readNow(ctrl, "Lag", now, 0), 2)
                + ',"scroll":' + _round(_readNow(ctrl, "Scroll", now, 1), 3)
                + ',"fade":' + _round(_readNow(ctrl, "Fade", now, 10), 2)
                + ',"sat":' + _round(_readNow(ctrl, "Saturation", now, 0), 2)
                + ',"blur":' + _round(_readNow(ctrl, "Blur", now, 0), 2)
                + ',"play":' + (_playEnabled(comp, ctrl) ? "true" : "false")
                + ',"reset":' + (_readNow(ctrl, "Reset", now, 1) >= 0.5 ? "true" : "false")
                + (swipe && swipe.hold >= 0 ? ',"holdFrames":' + swipe.hold : "")
                + (swipe && swipe.move >= 1 ? ',"moveFrames":' + swipe.move : "")
                + ',"count":' + rigged.length;
        }
        return body + "}";
    } catch (e) {
        return _fail(e);
    }
}

function carouselApply(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var selected = _selected(comp);
        if (!selected.length) return _fail("Select the cards.");

        var radius = _num(req.radius, 0, 20000, 150);
        var depth = _num(req.depth, 0, 20000, 0);
        var pull = _num(req.pull, -8000, 8000, 50);
        var turn = _num(req.turn, -180, 180, 0);
        var grow = _num(req.grow, 0, 200, 30);
        var opacity = _num(req.opacity, 0, 100, 100);
        var lag = _num(req.lag, 0, 60, 0);
        var visible = Math.round(_num(req.visible, 1, 24, 3));
        var scroll = _num(req.scroll, -10000, 10000, 1);
        var sat = _num(req.sat, -100, 100, 0);
        var blur = _num(req.blur, 0, 100, 0);
        var i;
        var existing = _rigged(comp, true);
        var oldN = existing.length;
        var known = {};
        var fresh = [];
        for (i = 0; i < existing.length; i++) known[String(existing[i].id)] = true;
        for (i = 0; i < selected.length; i++) {
            if (!known[String(selected[i].id)]) fresh.push(selected[i]);
        }
        fresh = _sortLayers(fresh);

        app.beginUndoGroup("Carousel");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}

        var made = _ensureControl(comp);
        var ctrl = made.layer;
        var appended = !made.created && oldN >= 1 && fresh.length > 0;
        _centerControl(ctrl, comp);
        if (made.created) {
            try { ctrl.moveToBeginning(); } catch (eMove) {}
        }

        var time = comp.time;
        if (made.created) {
            _writeLoose(ctrl, "Radius", radius, time);
            _writeLoose(ctrl, "Depth", depth, time);
            _writeLoose(ctrl, "Pull", pull, time);
            _writeLoose(ctrl, "Turn", turn, time);
            _writeLoose(ctrl, "Grow", grow, time);
            _writeLoose(ctrl, "Opacity", opacity, time);
            _writeLoose(ctrl, "Visible", visible, time);
            _writeLoose(ctrl, "Lag", lag, time);
            _writeLoose(ctrl, "Scroll", scroll, time);
            _writeLoose(ctrl, "Saturation", sat, time);
            _writeLoose(ctrl, "Blur", blur, time);
        }
        _ensureKnob(ctrl, "Radius", radius, time);
        _ensureKnob(ctrl, "Depth", depth, time);
        _ensureKnob(ctrl, "Pull", pull, time);
        _ensureKnob(ctrl, "Turn", turn, time);
        _ensureKnob(ctrl, "Grow", grow, time);
        _ensureOpacity(ctrl, time);
        if (_sent(req, "opacity") || made.created) _writeLoose(ctrl, "Opacity", opacity, time);
        _ensureKnob(ctrl, "Visible", visible, time);
        if (_sent(req, "visible") || made.created) _writeLoose(ctrl, "Visible", visible, time);
        _ensureKnob(ctrl, "Lag", lag, time);
        _ensureKnob(ctrl, "Scroll", scroll, time);
        _ensureKnob(ctrl, "Fade", 10, time);
        _ensureKnob(ctrl, "Reset", 1, time);
        _ensureKnob(ctrl, "Saturation", sat, time);
        _ensureKnob(ctrl, "Blur", blur, time);
        if (_sent(req, "sat") || made.created) _writeLoose(ctrl, "Saturation", sat, time);
        if (_sent(req, "blur") || made.created) _writeLoose(ctrl, "Blur", blur, time);

        var skipped = 0;
        var placed = 0;
        var next = 0;
        var name = ctrl.name;
        var idx;
        for (i = 0; i < existing.length; i++) {
            idx = _read(existing[i], "Carousel Index", i);
            if (idx + 1 > next) next = idx + 1;
            if (_bind(existing[i], ctrl, idx, false, name)) placed++;
            else skipped++;
        }
        for (i = 0; i < fresh.length; i++) {
            if (_bind(fresh[i], ctrl, next, true, name)) {
                placed++;
                next++;
            } else skipped++;
        }

        var actual = _replant(comp, ctrl);
        return '{"ok":true,"placed":' + placed
            + ',"added":' + fresh.length
            + ',"count":' + actual
            + ',"skipped":' + skipped
            + ',"scroll":' + _round(_read(ctrl, "Scroll", scroll), 3)
            + ',"created":' + (made.created ? "true" : "false")
            + ',"appended":' + (appended ? "true" : "false") + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function carouselAddOne(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Create the orbit first.");
        if (ctrl.locked) return _fail("Unlock the Carousel layer, then add.");
        var existing = _rigged(comp, true);
        if (!existing.length) return _fail("Create the orbit first.");
        var known = {};
        var fresh = [];
        var selected = _selected(comp);
        var i;
        for (i = 0; i < existing.length; i++) known[String(existing[i].id)] = true;
        for (i = 0; i < selected.length; i++) {
            if (!known[String(selected[i].id)]) fresh.push(selected[i]);
        }
        fresh = _sortLayers(fresh);
        app.beginUndoGroup("Carousel Add");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        if (!fresh.length) {
            var source = _lastSlide(existing);
            var copy;
            if (!source) return _fail("Nothing to copy.");
            if (source.locked) return _fail("Unlock the last card, then add.");
            copy = source.duplicate();
            try { copy.moveAfter(source); } catch (eMove) {}
            _strip(copy, ctrl);
            fresh = [copy];
        }
        var next = 0;
        var idx;
        var added = 0;
        var name = ctrl.name;
        for (i = 0; i < existing.length; i++) {
            idx = _read(existing[i], "Carousel Index", i);
            if (idx + 1 > next) next = idx + 1;
        }
        for (i = 0; i < fresh.length; i++) {
            if (_bind(fresh[i], ctrl, next, true, name)) {
                added++;
                next++;
            }
        }
        if (!added) return _fail("Couldn't add a card.");
        var actual = _replant(comp, ctrl);
        return '{"ok":true,"added":' + added + ',"count":' + actual + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function carouselSet(spec) {
    var grouped = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _noRig();
        var time = comp.time;
        var wrote = false;
        app.beginUndoGroup("Carousel");
        grouped = true;
        if (_sent(req, "radius")) { _write(ctrl, "Radius", _num(req.radius, 0, 20000, _read(ctrl, "Radius", 150)), time); wrote = true; }
        if (_sent(req, "depth")) { _write(ctrl, "Depth", _num(req.depth, 0, 20000, _read(ctrl, "Depth", 0)), time); wrote = true; }
        if (_sent(req, "pull")) { _write(ctrl, "Pull", _num(req.pull, -8000, 8000, _read(ctrl, "Pull", 50)), time); wrote = true; }
        if (_sent(req, "turn")) { _write(ctrl, "Turn", _num(req.turn, -180, 180, _read(ctrl, "Turn", 0)), time); wrote = true; }
        if (_sent(req, "grow")) { _write(ctrl, "Grow", _num(req.grow, 0, 200, _read(ctrl, "Grow", 30)), time); wrote = true; }
        if (_sent(req, "opacity")) { _ensureOpacity(ctrl, time); _write(ctrl, "Opacity", _num(req.opacity, 0, 100, _read(ctrl, "Opacity", 100)), time); wrote = true; }
        if (_sent(req, "visible")) { _write(ctrl, "Visible", Math.round(_num(req.visible, 1, 24, _read(ctrl, "Visible", 3))), time); wrote = true; }
        if (_sent(req, "lag")) { _write(ctrl, "Lag", _num(req.lag, 0, 60, _read(ctrl, "Lag", 0)), time); wrote = true; }
        if (_sent(req, "scroll")) { _write(ctrl, "Scroll", _num(req.scroll, -10000, 10000, _read(ctrl, "Scroll", 1)), time); wrote = true; }
        if (_sent(req, "fade")) { _ensureKnob(ctrl, "Fade", 10, time); _write(ctrl, "Fade", _num(req.fade, 0, 900, _read(ctrl, "Fade", 10)), time); wrote = true; }
        if (_sent(req, "sat")) { _ensureKnob(ctrl, "Saturation", 0, time); _write(ctrl, "Saturation", _num(req.sat, -100, 100, _read(ctrl, "Saturation", 0)), time); _applySat(comp, ctrl); wrote = true; }
        if (_sent(req, "blur")) { _ensureKnob(ctrl, "Blur", 0, time); _write(ctrl, "Blur", _num(req.blur, 0, 100, _read(ctrl, "Blur", 0)), time); _applyBlur(comp, ctrl); wrote = true; }
        if (req.play === true || req.play === false) {
            _setPlay(comp, ctrl, req.play === true);
            wrote = true;
        }
        if (req.reset === true || req.reset === false) {
            _ensureKnob(ctrl, "Reset", 1, time);
            _write(ctrl, "Reset", req.reset === true ? 1 : 0, time);
            wrote = true;
        }
        return '{"ok":true,"hasRig":true,"wrote":' + (wrote ? "true" : "false") + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function carouselPlant() {
    var grouped = false;
    try {
        if (!app.project) return '{"ok":true}';
        _load("");
        var comp = _comp();
        if (!comp) return '{"ok":true}';
        var ctrl = _findControl(comp);
        if (!ctrl) return '{"ok":true}';
        var rigged = _rigged(comp, false);
        var i;
        var needs = !_fx(ctrl, "Radius") || !_fx(ctrl, "Depth") || !_fx(ctrl, "Pull") || !_fx(ctrl, "Turn") || !_fx(ctrl, "Grow") || !_fx(ctrl, "Opacity") || !_fx(ctrl, "Visible") || !_fx(ctrl, "Lag") || !_fx(ctrl, "Scroll") || !_fx(ctrl, "Saturation") || !_fx(ctrl, "Blur");
        var sample;
        var oldExpr;
        var turnExpr = "";
        var playFix = false;
        var playOffFix = false;
        if (rigged.length) {
            try { turnExpr = _expr(_turnProp(rigged[0], "y")); } catch (eTurn) { turnExpr = ""; }
            if (turnExpr.indexOf("(1 - hero)") < 0) needs = true;
        }
        if (!needs && rigged.length) {
            sample = _pos(rigged[0]);
            oldExpr = sample.separated ? _expr(sample.x) : _expr(sample.pos);
            if (oldExpr.indexOf("carousel-orbit") < 0) needs = true;
            if (oldExpr.indexOf("effect(\"Pull\")") < 0) needs = true;
            if (oldExpr.indexOf("effect(\"Visible\")") < 0) needs = true;
            if (oldExpr.indexOf("extra *") >= 0) needs = true;
            if (oldExpr.indexOf("360 / Math.max(vis") < 0) needs = true;
            if (oldExpr.indexOf("a > 180") < 0) needs = true;
            if (oldExpr.indexOf("(R + D)") < 0) needs = true;
            if (oldExpr.indexOf("leftMax") < 0) needs = true;
            if (oldExpr.indexOf("0.5 : 0") >= 0) needs = true;
            if (oldExpr.indexOf("240 / (vis - 1)") >= 0) needs = true;
            if (oldExpr.indexOf("side * maxSlot") >= 0) needs = true;
            if (_expr(_opacity(rigged[0])).indexOf("effect(\"Opacity\")") < 0) needs = true;
            if (_expr(_opacity(rigged[0])).indexOf(" * show * ") < 0) needs = true;
        }
        for (i = 0; i < rigged.length; i++) {
            if (rigged[i].locked) continue;
            if (rigged[i].threeDLayer !== true) needs = true;
        }
        if (_playEnabled(comp, ctrl)) playFix = _playNeeds(comp, ctrl);
        else playOffFix = _stillNeeds(comp, ctrl);
        if (!needs && _shortOfEnd(comp, ctrl)) needs = true;
        if (!needs && !playFix && !playOffFix) return '{"ok":true,"n":0}';
        app.beginUndoGroup("Carousel");
        grouped = true;
        try { ctrl.threeDLayer = true; } catch (eSolid) {}
        if (turnExpr.indexOf("sn *") >= 0 && Math.abs(_read(ctrl, "Turn", 0) - 42) < 0.05) {
            _writeLoose(ctrl, "Turn", 0, comp.time);
        }
        if (needs) return '{"ok":true,"n":' + _replant(comp, ctrl) + "}";
        if (playFix) _plantPlay(comp, ctrl);
        if (playOffFix) _plantStill(comp, ctrl);
        _extendRig(comp, ctrl);
        return '{"ok":true,"n":' + rigged.length + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function carouselSwipe(spec) {
    var grouped = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Place the cards on the orbit first.");
        var dir = parseFloat(req.dir);
        if (isNaN(dir) || dir === 0) dir = 1;
        dir = dir < 0 ? -1 : 1;
        var move = Math.round(_num(req.frames, 1, 900, 24));
        var hold = Math.round(_num(req.hold, 0, 900, 0));
        var fps;
        var prop;
        var hadKeys;
        var cur;
        var count;
        var startT;
        var startIndex;
        var departT;
        var departIndex;
        var endT;
        var endIndex;
        count = _slideCount(comp, ctrl);
        if (count < 2) return _fail("Need at least two cards to turn the orbit.");
        prop = _knob(_fx(ctrl, "Scroll"));
        if (prop) {
            try { cur = prop.valueAtTime(comp.time, false); } catch (eCur) { cur = prop.value; }
        } else cur = _read(ctrl, "Scroll", 1);
        app.beginUndoGroup("Carousel Swipe");
        grouped = true;
        if (!_fx(ctrl, "Scroll")) _write(ctrl, "Scroll", cur, comp.time);
        prop = _knob(_fx(ctrl, "Scroll"));
        fps = comp.frameRate;
        if (!(fps > 0)) fps = 30;
        startT = comp.time;
        try { cur = prop.valueAtTime(startT, false); } catch (eCur2) { cur = prop.value; }
        departT = startT + (hold > 0 ? hold / fps : 0);
        endT = departT + move / fps;
        _clearKeysBetween(prop, startT, endT);
        prop.setValueAtTime(startT, cur);
        startIndex = _keyNear(prop, startT);
        hadKeys = _keyBefore(prop, startT);
        departIndex = startIndex;
        if (hold > 0) {
            prop.setValueAtTime(departT, cur);
            departIndex = _keyNear(prop, departT);
        }
        prop.setValueAtTime(endT, cur + dir);
        endIndex = _keyNear(prop, endT);
        _easeKey(prop, startIndex);
        if (hold > 0) _easeKey(prop, departIndex);
        _easeKey(prop, endIndex);
        if (endT > comp.duration) comp.duration = endT + 1 / fps;
        comp.time = endT;
        return '{"ok":true,"scroll":' + _round(cur + dir, 3) + ',"frames":' + move + ',"hold":' + hold + '}';
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function carouselRemove(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Nothing is on the orbit.");
        if (ctrl.locked) return _fail("Unlock the Carousel layer, then remove.");
        var selected = _selected(comp);
        var picks = [];
        var i;
        var layer;
        var snap;
        for (i = 0; i < selected.length; i++) {
            if (_isRigged(selected[i])) picks.push(selected[i]);
        }
        if (!picks.length) {
            if (selected.length) return _fail("Select a card that's on the orbit.");
            var last = _lastSlide(_rigged(comp, true));
            if (!last) return _fail("Nothing is on the orbit.");
            picks = [last];
        }
        app.beginUndoGroup("Carousel Remove");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        var removed = 0;
        var missed = 0;
        for (i = 0; i < picks.length; i++) {
            layer = picks[i];
            snap = _findSnap(_loadSnaps(ctrl), layer.id);
            try {
                if (snap) _restore(layer, snap, comp, ctrl);
                else _strip(layer, ctrl);
                _removeFx(layer, "Carousel Index");
                _forget(ctrl, layer);
                removed++;
            } catch (eRm) {
                _strip(layer, ctrl);
                _forget(ctrl, layer);
                missed++;
                removed++;
            }
        }
        var left = _rigged(comp, true);
        if (!left.length) {
            _purgePosters(comp);
            _sweepCarousel(comp, ctrl);
            try { ctrl.locked = false; } catch (eUnlock) {}
            try { ctrl.remove(); } catch (eCtrl) {}
            return '{"ok":true,"removed":' + removed + ',"count":0,"missed":' + missed + '}';
        }
        for (i = 0; i < left.length; i++) {
            _write(left[i], "Carousel Index", i, comp.time);
        }
        _replant(comp, ctrl);
        return '{"ok":true,"removed":' + removed + ',"count":' + left.length + ',"missed":' + missed + '}';
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function carouselRelease(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Nothing is on the orbit.");
        var rigged = _rigged(comp, true);
        var i;
        var layer;
        var snap;
        var restored = 0;
        var missed = 0;
        app.beginUndoGroup("Carousel Clear");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        _purgePosters(comp);
        for (i = 0; i < rigged.length; i++) {
            layer = rigged[i];
            snap = _findSnap(_loadSnaps(ctrl), layer.id);
            try {
                if (snap) {
                    _restore(layer, snap, comp, ctrl);
                    restored++;
                } else {
                    _strip(layer, ctrl);
                    missed++;
                }
            } catch (eRm) {
                _strip(layer, ctrl);
                missed++;
            }
        }
        _sweepCarousel(comp, ctrl);
        _purgePosters(comp);
        try { ctrl.locked = false; } catch (eUnlock) {}
        try { ctrl.remove(); } catch (eCtrl) {}
        return '{"ok":true,"released":' + restored + ',"restored":' + restored + ',"missed":' + missed + ',"cleared":true}';
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}
