/* Tween tab. */
/*
 * Tween - ExtendScript host.
 * Two layers describe a change; Next continues it into new copies,
 * In-Between fills the gap with copies along an ease curve.
 * Every entry point returns a string ("ok|...", "err|...") and never opens
 * a dialog, so the panel cannot hang on After Effects.
 */

var KA_VERSION = "1.0";

/* ---------- small helpers ---------- */

function _kaIsArray(v) {
    return Object.prototype.toString.call(v) === "[object Array]";
}

function _kaIndexOf(arr, item) {
    for (var i = 0; i < arr.length; i++) if (arr[i] === item) return i;
    return -1;
}

function _kaClamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function _kaComp() {
    var item = app.project ? app.project.activeItem : null;
    return item instanceof CompItem ? item : null;
}

function _kaSelected(comp) {
    var out = [];
    if (!comp) return out;
    var sel = comp.selectedLayers;
    for (var i = 0; i < sel.length; i++) out.push(sel[i]);
    return out;
}

function _kaLayer(id) {
    try {
        return app.project.layerByID(id) || null;
    } catch (e) {
        return null;
    }
}

function _kaClean(s) {
    return String(s).replace(/[\r\n|]+/g, " ");
}

/* ---------- value math ---------- */

/* Works on numbers, booleans, single letters, arrays, objects and the special
   After Effects values (KeyframeEase, TextDocument, Shape). Returning
   undefined means "leave this value alone". */
var KaMath = (function () {
    var M = {};

    function isLetter(s) {
        return typeof s === "string" && /^[a-zA-Z]$/.test(s);
    }

    function sameCase(a, b) {
        var ca = a.charCodeAt(0), cb = b.charCodeAt(0);
        return (ca >= 65 && ca <= 90 && cb >= 65 && cb <= 90) || (ca >= 97 && ca <= 122 && cb >= 97 && cb <= 122);
    }

    function letterFromCode(code, ref) {
        var upper = ref.charCodeAt(0) <= 90;
        return String.fromCharCode(upper ? _kaClamp(code, 65, 90) : _kaClamp(code, 97, 122));
    }

    function lerpPrim(a, b, t) {
        if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
        if (typeof a === "boolean" && typeof b === "boolean") return t < 0.5 ? a : b;
        if (typeof a === "string" && typeof b === "string") {
            if (isLetter(a) && isLetter(b) && sameCase(a, b)) {
                return letterFromCode(Math.round(a.charCodeAt(0) + (b.charCodeAt(0) - a.charCodeAt(0)) * t), b);
            }
            return t < 0.5 ? a : b;
        }
        return undefined;
    }

    function contPrim(a, b) {
        if (typeof a === "number" && typeof b === "number") return b + (b - a);
        if (typeof a === "boolean" && typeof b === "boolean") return b;
        if (typeof a === "string" && typeof b === "string") {
            if (isLetter(a) && isLetter(b) && sameCase(a, b)) {
                return letterFromCode(b.charCodeAt(0) * 2 - a.charCodeAt(0), b);
            }
            return b;
        }
        return undefined;
    }

    function kindOf(a, b) {
        if (a instanceof KeyframeEase && b instanceof KeyframeEase) return "ease";
        if (a instanceof TextDocument && b instanceof TextDocument) return "text";
        if (a instanceof Shape && b instanceof Shape) return "shape";
        if (_kaIsArray(a) && _kaIsArray(b)) return "array";
        if (a && b && typeof a === "object" && typeof b === "object") return "object";
        return "prim";
    }

    function deep(a, b, t, prim) {
        if (b === undefined) return a;
        if (a === undefined) return b;
        switch (kindOf(a, b)) {
            case "ease":
                return new KeyframeEase(prim(a.speed, b.speed, t), _kaClamp(prim(a.influence, b.influence, t), 0.1, 100));
            case "text":
                return textDoc(a, b, t, prim);
            case "shape":
                return shape(a, b, t, prim);
            case "array":
                var arr = [];
                var n = Math.max(a.length, b.length);
                for (var i = 0; i < n; i++) arr[i] = deep(a[i], b[i], t, prim);
                return arr;
            case "object":
                var obj = {};
                for (var k in a) if (a.hasOwnProperty(k)) obj[k] = deep(a[k], b[k], t, prim);
                return obj;
        }
        return prim(a, b, t);
    }

    function isNumeric(s) {
        if (s === undefined || s === null) return false;
        s = String(s).replace(/^\s+|\s+$/g, "");
        return s !== "" && !isNaN(s) && !isNaN(parseFloat(s));
    }

    function clampColor(c) {
        if (!_kaIsArray(c)) return c;
        var out = [];
        for (var i = 0; i < c.length; i++) out[i] = typeof c[i] === "number" ? _kaClamp(c[i], 0, 1) : c[i];
        return out;
    }

    /* Leaves per-character styling untouched when nothing changed. */
    function textDoc(a, b, t, prim) {
        var doc = b;
        var changed = false;

        function mix(va, vb) {
            var v = deep(va, vb, t, prim);
            if (String(va) !== String(vb)) changed = true;
            return v;
        }

        function put(fn) {
            try { fn(); } catch (e) {}
        }

        put(function () {
            if (!a.text || !b.text) return;
            if (isNumeric(a.text) && isNumeric(b.text)) {
                var v = mix(parseFloat(a.text), parseFloat(b.text));
                var ta = String(a.text), tb = String(b.text);
                var hasDot = ta.indexOf(".") !== -1 || tb.indexOf(".") !== -1;
                doc.text = hasDot ? String(Math.round(v * 100) / 100) : String(v < 0 ? Math.ceil(v) : Math.floor(v));
            } else {
                doc.text = mix(String(a.text), String(b.text));
            }
        });
        put(function () { doc.applyFill = mix(a.applyFill, b.applyFill); });
        put(function () {
            if (!doc.applyFill) return;
            var ca = a.applyFill ? a.fillColor : null;
            var cb = b.applyFill ? b.fillColor : null;
            if (ca && cb) doc.fillColor = clampColor(mix(ca, cb));
            else if (ca || cb) doc.fillColor = ca || cb;
        });
        put(function () { doc.applyStroke = mix(a.applyStroke, b.applyStroke); });
        put(function () {
            if (doc.applyStroke && a.strokeColor && b.strokeColor) doc.strokeColor = clampColor(mix(a.strokeColor, b.strokeColor));
        });
        put(function () {
            if (doc.applyStroke && a.strokeWidth && b.strokeWidth) doc.strokeWidth = _kaClamp(mix(a.strokeWidth, b.strokeWidth), 0, 1000);
        });
        put(function () { doc.verticalScale = _kaClamp(mix(a.verticalScale, b.verticalScale), 0.00000001, 999.99); });
        put(function () { doc.horizontalScale = _kaClamp(mix(a.horizontalScale, b.horizontalScale), 0.00000001, 999.99); });
        put(function () { doc.tsume = _kaClamp(mix(a.tsume, b.tsume), 0, 1); });
        put(function () { doc.fontSize = _kaClamp(mix(a.fontSize, b.fontSize), 0.1, 1296); });
        put(function () { doc.font = mix(a.font, b.font); });
        put(function () { doc.tracking = _kaClamp(Math.round(mix(a.tracking, b.tracking)), -1000, 1000); });
        put(function () { doc.baselineShift = _kaClamp(mix(a.baselineShift, b.baselineShift), -1296, 1296); });
        put(function () { doc.strokeOverFill = mix(a.strokeOverFill, b.strokeOverFill); });
        put(function () { doc.leading = _kaClamp(mix(a.leading, b.leading), 0, 5000); });

        return changed ? doc : undefined;
    }

    /* Paths with different vertex counts step between counts. */
    function shape(a, b, t, prim) {
        var n = Math.round(a.vertices.length + (b.vertices.length - a.vertices.length) * _kaClamp(t, 0, 1));
        var names = ["vertices", "inTangents", "outTangents"];
        var res = new Shape();
        for (var c = 0; c < names.length; c++) {
            var la = a[names[c]], lb = b[names[c]], out = [];
            for (var j = 0; j < n; j++) {
                out[j] = deep(la[j] || la[la.length - 1], lb[j] || lb[lb.length - 1], t, prim);
            }
            res[names[c]] = out;
        }
        res.closed = prim(a.closed, b.closed, t);
        var ok = n > 0 && res.inTangents.length === n && res.outTangents.length === n;
        return ok ? res : (t < 0.5 ? a : b);
    }

    M.lerp = function (a, b, t) { return deep(a, b, t, lerpPrim); };
    M.cont = function (a, b) { return deep(a, b, 1, contPrim); };
    return M;
})();

/* ---------- ease curve ---------- */

/* curve = [x0,y0, x1,y1, x2,y2, x3,y3]; returns y where the curve has x = u. */
function _kaCurveY(curve, u) {
    if (!curve || curve.length !== 8) return u;
    function bez(p0, p1, p2, p3, s) {
        var m = 1 - s;
        return m * m * m * p0 + 3 * m * m * s * p1 + 3 * m * s * s * p2 + s * s * s * p3;
    }
    var lo = 0, hi = 1, s = u;
    for (var i = 0; i < 40; i++) {
        s = (lo + hi) / 2;
        var x = bez(curve[0], curve[2], curve[4], curve[6], s);
        if (Math.abs(x - u) < 1e-6) break;
        if (x < u) lo = s; else hi = s;
    }
    return bez(curve[1], curve[3], curve[5], curve[7], s);
}

/* ---------- layer and property utilities ---------- */

function _kaSimilar(a, b) {
    return !!(a && b && String(a.matchName) === String(b.matchName));
}

function _kaNeighbour(layer, shift) {
    var idx = layer.index + shift;
    var comp = layer.containingComp;
    if (idx < 1 || idx > comp.numLayers) return null;
    var cand = comp.layer(idx);
    return _kaSimilar(layer, cand) ? cand : null;
}

function _kaByIndex(layers) {
    var out = layers.slice(0);
    out.sort(function (a, b) { return a.index - b.index; });
    return out;
}

/* Flat list [upper, lower, upper, lower...]: upper is the newer copy. */
function _kaPairsFromSelection(comp) {
    var sel = _kaSelected(comp);
    var flat = [];
    if (sel.length === 2) {
        if (!_kaSimilar(sel[0], sel[1])) return { error: "The two layers are of different types. Select two copies of the same layer." };
        var two = _kaByIndex(sel);
        return { flat: [two[0], two[1]] };
    }
    if (sel.length > 2) {
        var used = {};
        sel = _kaByIndex(sel);
        for (var i = 0; i < sel.length; i++) {
            if (used[sel[i].index]) continue;
            var below = _kaNeighbour(sel[i], 1);
            if (below) {
                used[below.index] = true;
                flat.push(sel[i], below);
            }
        }
    } else if (sel.length === 1) {
        var og = _kaNeighbour(sel[0], 1);
        if (og) flat = [sel[0], og];
        else {
            var dup = _kaNeighbour(sel[0], -1);
            if (dup) flat = [dup, sel[0]];
        }
    }
    var sorted = [];
    for (var p = 0; p + 1 < flat.length; p += 2) sorted.push(_kaByIndex([flat[p], flat[p + 1]]));
    var out = [];
    for (var q = 0; q < sorted.length; q++) out.push(sorted[q][0], sorted[q][1]);
    return { flat: out };
}

function _kaMap(prop) {
    var map = [];
    while (prop && prop.propertyDepth !== 0) {
        map.push(prop.propertyIndex);
        prop = prop.parentProperty;
    }
    return map;
}

function _kaFollow(map, layer) {
    var p = layer;
    for (var i = map.length - 1; i >= 0; i--) {
        if (!p || typeof p.numProperties !== "number" || p.numProperties < map[i]) return null;
        p = p.property(map[i]);
    }
    return p;
}

function _kaCursed(p) {
    var t = p.propertyValueType;
    if (t === PropertyValueType.CUSTOM_VALUE || t === PropertyValueType.NO_VALUE || t === PropertyValueType.MARKER) return true;
    try {
        if (p.isSeparationFollower && p.separationLeader && p.separationLeader.dimensionsSeparated === false) return true;
        if (p.isSeparationLeader && p.dimensionsSeparated) return true;
    } catch (e) {}
    return false;
}

function _kaFitToProp(prop, v) {
    if (v === undefined) return v;
    if (typeof v === "number") {
        if (prop.hasMax && v > prop.maxValue) return prop.maxValue;
        if (prop.hasMin && v < prop.minValue) return prop.minValue;
        return v;
    }
    if (prop.propertyValueType === PropertyValueType.COLOR && _kaIsArray(v)) {
        var out = [];
        for (var i = 0; i < v.length; i++) out[i] = _kaClamp(v[i], 0, 1);
        return out;
    }
    return v;
}

function _kaStretch(s) {
    if (s < -9900) return -9900;
    if (s > 9900) return 9900;
    if (s > 0 && s < 1) return 1;
    if (s < 0 && s > -1) return -1;
    return s;
}

function _kaToLayerTime(layer, t) {
    return (t - layer.startTime) / (_kaStretch(layer.stretch) / 100);
}

function _kaToCompTime(layer, t) {
    return t * (_kaStretch(layer.stretch) / 100) + layer.startTime;
}

function _kaRemoveKeys(prop, keepIndex) {
    for (var i = prop.numKeys; i >= 1; i--) {
        if (i === keepIndex) continue;
        prop.removeKey(i);
    }
}

function _kaMoveToIndex(layer, index) {
    if (!layer || layer.index === index) return;
    var comp = layer.containingComp;
    var wasLocked = layer.locked;
    if (wasLocked) layer.locked = false;
    if (index >= comp.numLayers) layer.moveToEnd();
    else if (index <= 1) layer.moveToBeginning();
    else layer.moveBefore(comp.layer(index));
    if (wasLocked) layer.locked = true;
}

function _kaSetExpressionKeepState(prop, expr) {
    var was = prop.expressionEnabled;
    prop.expression = expr;
    if (!was) prop.expressionEnabled = false;
}

/* ---------- keyframes ---------- */

function _kaSpatial(p) {
    return p.propertyValueType === PropertyValueType.ThreeD_SPATIAL || p.propertyValueType === PropertyValueType.TwoD_SPATIAL;
}

/* Reads key i of prop, or the value at keyTime when that key does not exist. */
function _kaReadKey(p, i, keyTime) {
    var k = {};
    if (i < 1 || i > p.numKeys) {
        k.time = keyTime;
        k.value = p.valueAtTime(keyTime, true);
        return k;
    }
    k.time = p.keyTime(i);
    k.value = p.keyValue(i);
    k.inType = p.keyInInterpolationType(i);
    k.outType = p.keyOutInterpolationType(i);
    k.inEase = p.keyInTemporalEase(i);
    k.outEase = p.keyOutTemporalEase(i);
    k.autoBezier = p.keyTemporalAutoBezier(i);
    k.continuous = p.keyTemporalContinuous(i);
    if (_kaSpatial(p)) {
        k.spAutoBezier = p.keySpatialAutoBezier(i);
        k.spContinuous = p.keySpatialContinuous(i);
        k.inTangent = p.keyInSpatialTangent(i);
        k.outTangent = p.keyOutSpatialTangent(i);
        k.roving = p.keyRoving(i);
    }
    if (parseFloat(app.version) >= 22.6) k.label = p.keyLabel(i);
    return k;
}

function _kaMixKeys(a, b, t, fn) {
    var k = {};
    k.time = fn(a.time, b.time, t);
    var v = fn(a.value, b.value, t);
    k.value = v !== undefined ? v : (a.value !== undefined ? a.value : b.value);

    var types = ["inType", "outType"];
    for (var i = 0; i < types.length; i++) {
        var ta = a[types[i]], tb = b[types[i]];
        if (ta && tb) {
            var pick = t < 0.5 ? ta : tb;
            /* Linear is just a bezier with zero ease, so a mix of the two blends as bezier. */
            if (t !== 0 && t !== 1) {
                var lin = ta === KeyframeInterpolationType.LINEAR || tb === KeyframeInterpolationType.LINEAR;
                var bez = ta === KeyframeInterpolationType.BEZIER || tb === KeyframeInterpolationType.BEZIER;
                if (lin && bez) pick = KeyframeInterpolationType.BEZIER;
            }
            k[types[i]] = pick;
        } else {
            k[types[i]] = ta || tb;
        }
    }
    k.inEase = k.inType === KeyframeInterpolationType.HOLD ? undefined : fn(a.inEase, b.inEase, t);
    k.outEase = k.outType === KeyframeInterpolationType.HOLD ? undefined : fn(a.outEase, b.outEase, t);
    k.autoBezier = fn(a.autoBezier, b.autoBezier, t);
    k.continuous = fn(a.continuous, b.continuous, t);
    k.spAutoBezier = fn(a.spAutoBezier, b.spAutoBezier, t);
    k.spContinuous = fn(a.spContinuous, b.spContinuous, t);
    k.inTangent = fn(a.inTangent, b.inTangent, t);
    k.outTangent = fn(a.outTangent, b.outTangent, t);
    k.roving = fn(a.roving, b.roving, t);
    k.label = t < 0.5 ? (a.label !== undefined ? a.label : b.label) : (b.label !== undefined ? b.label : a.label);
    return k;
}

/* Each attribute is set on its own: one refusal must not drop the rest. */
function _kaApplyKey(p, k) {
    var i = p.nearestKeyIndex(k.time);
    if (i < 1 || i > p.numKeys) return;
    function tryDo(fn) { try { fn(); } catch (e) {} }
    if (k.autoBezier !== undefined) tryDo(function () { p.setTemporalAutoBezierAtKey(i, k.autoBezier); });
    if (k.continuous !== undefined) tryDo(function () { p.setTemporalContinuousAtKey(i, k.continuous); });
    if (k.inEase && k.outEase) tryDo(function () { p.setTemporalEaseAtKey(i, k.inEase, k.outEase); });
    else if (k.inEase) tryDo(function () { p.setTemporalEaseAtKey(i, k.inEase); });
    if (k.inType !== undefined && k.outType !== undefined) tryDo(function () { p.setInterpolationTypeAtKey(i, k.inType, k.outType); });
    if (_kaSpatial(p)) {
        if (k.spAutoBezier !== undefined) tryDo(function () { p.setSpatialAutoBezierAtKey(i, k.spAutoBezier); });
        if (k.spContinuous !== undefined) tryDo(function () { p.setSpatialContinuousAtKey(i, k.spContinuous); });
        if (k.inTangent !== undefined && k.outTangent !== undefined) tryDo(function () { p.setSpatialTangentsAtKey(i, k.inTangent, k.outTangent); });
        if (k.roving !== undefined) tryDo(function () { p.setRovingAtKey(i, k.roving); });
    }
    if (k.label !== undefined && parseFloat(app.version) >= 22.6) tryDo(function () { p.setLabelAtKey(i, Math.floor(k.label)); });
}

/* ---------- solver ---------- */

/* Writes into target a mix of start and end: continue (t = 1) or lerp (0..1). */
function KaSolver(opts) {
    this.target = opts.target;
    this.start = opts.start;
    this.end = opts.end;
    this.t = opts.t;
    this.fn = opts.fn;
    this.useKeys = opts.useKeys;
    this.skipped = 0;
    this.after = [];
}

KaSolver.prototype.solveLayer = function () {
    var self = this;
    var tgt = this.target, a = this.start, b = this.end, t = this.t, fn = this.fn;

    /* Time remap on one layer only: switch it on for the other until we finish. */
    var aRemap = a.canSetTimeRemapEnabled && a.timeRemapEnabled;
    var bRemap = b.canSetTimeRemapEnabled && b.timeRemapEnabled;
    if (aRemap !== bRemap) {
        if (tgt.canSetTimeRemapEnabled && !tgt.timeRemapEnabled) tgt.timeRemapEnabled = true;
        var off = aRemap ? b : a;
        if (off.canSetTimeRemapEnabled) {
            off.timeRemapEnabled = true;
            this.after.push(function () { try { off.timeRemapEnabled = false; } catch (e) {} });
        }
    }

    var relock = tgt.locked;
    if (relock) tgt.locked = false;

    if (a.startTime !== b.startTime) tgt.startTime = _kaClamp(fn(a.startTime, b.startTime, t), -10800, 10800);
    if (a.stretch !== b.stretch) tgt.stretch = _kaStretch(fn(a.stretch, b.stretch, t));

    var edges = ["inPoint", "outPoint"];
    for (var i = 0; i < edges.length; i++) {
        var ea = _kaToLayerTime(a, a[edges[i]]);
        var eb = _kaToLayerTime(b, b[edges[i]]);
        if (ea !== eb) {
            try { tgt[edges[i]] = _kaClamp(_kaToCompTime(tgt, fn(ea, eb, t)), -10800, 10800); } catch (e) {}
        }
    }

    this.walk(tgt, [a, b]);

    if (a.locked !== b.locked) relock = fn(a.locked, b.locked, t);
    if (relock) tgt.locked = true;

    for (var j = 0; j < this.after.length; j++) this.after[j]();
    this.after = [];
    return tgt;
};

/* Visits leaf properties of target that were modified in target, start or end. */
KaSolver.prototype.walk = function (prop, refs) {
    if (!prop) return;
    if (prop.matchName === "ADBE Time Remapping") {
        var owner = prop.propertyGroup(prop.propertyDepth);
        if (owner && owner.canSetTimeRemapEnabled && !owner.timeRemapEnabled) return;
    }
    if (prop.isModified === false) {
        var anyMod = false;
        for (var r = 0; r < refs.length; r++) if (refs[r] && refs[r].isModified) anyMod = true;
        if (!anyMod) return;
    }
    if (prop.propertyDepth > 0 && !prop.canSetEnabled && prop.enabled === false) return;

    if (prop.propertyType === PropertyType.PROPERTY) {
        try {
            this.solveProperty(prop);
        } catch (e) {
            this.skipped++;
        }
        return;
    }

    var n = prop.numProperties;
    for (var i = 1; i <= n; i++) {
        var next = [];
        for (var k = 0; k < refs.length; k++) {
            var rp = refs[k];
            next.push(rp && rp.numProperties >= i ? rp.property(i) : null);
        }
        this.walk(prop.property(i), next);
    }
};

KaSolver.prototype.solveProperty = function (p) {
    if (_kaCursed(p)) return;
    var tgt = this.target, t = this.t, fn = this.fn;
    var map = _kaMap(p);
    var a = _kaFollow(map, this.start);
    var b = _kaFollow(map, this.end);
    if (!a || !b || a.matchName !== b.matchName) return;

    if (this.useKeys) _kaRemoveKeys(p);

    var most = a.numKeys > b.numKeys ? a : b;
    if (most.numKeys > 0 && this.useKeys) {
        var isRemap = p.matchName === "ADBE Time Remapping";
        if (isRemap && !tgt.timeRemapEnabled && tgt.canSetTimeRemapEnabled) tgt.timeRemapEnabled = true;

        var made = [];
        for (var j = 1; j <= most.numKeys; j++) {
            var time = most.keyTime(j);
            var ka = _kaReadKey(a, j, time);
            var kb = _kaReadKey(b, j, time);
            ka.time = _kaToLayerTime(this.start, ka.time);
            kb.time = _kaToLayerTime(this.end, kb.time);
            var k = _kaMixKeys(ka, kb, t, fn);
            k.value = _kaFitToProp(p, k.value);
            k.time = _kaToCompTime(tgt, k.time);
            if (k.value === undefined) continue;
            p.setValueAtTime(k.time, k.value);
            made.push(k);
            /* Turning time remap on adds two default keys; drop them once ours exists. */
            if (made.length === 1 && isRemap && tgt.timeRemapEnabled) _kaRemoveKeys(p, p.nearestKeyIndex(k.time));
        }
        for (var m = 0; m < made.length; m++) _kaApplyKey(p, made[m]);
    } else {
        var now = tgt.containingComp.time || 0;
        var v = _kaFitToProp(p, fn(a.valueAtTime(now, true), b.valueAtTime(now, true), t));
        if (v !== undefined) {
            if (p.numKeys > 0) p.setValueAtTime(now, v);
            else p.setValue(v);
        }
    }

    if (a.canSetExpression && b.canSetExpression && p.canSetExpression) {
        if ((a.expression || b.expression) && a.expression !== b.expression) {
            _kaSetExpressionKeepState(p, fn(a.expression, b.expression, t) || "");
        }
        if (p.expression && a.expressionEnabled !== b.expressionEnabled) {
            p.expressionEnabled = fn(a.expressionEnabled, b.expressionEnabled, t);
        }
    }
};

/* ---------- in-between session ---------- */

/* Kept across $.evalFile reloads so a panel reload does not drop the session. */
var _kaSession;
if (!_kaSession) _kaSession = { pairs: [] };

function _kaSessionCheck() {
    var keep = [];
    for (var i = 0; i < _kaSession.pairs.length; i++) {
        var pr = _kaSession.pairs[i];
        if (!_kaLayer(pr.a) || !_kaLayer(pr.b)) continue;
        var gen = [];
        for (var g = 0; g < pr.gen.length; g++) if (_kaLayer(pr.gen[g])) gen.push(pr.gen[g]);
        pr.gen = gen;
        keep.push(pr);
    }
    _kaSession.pairs = keep;
    return keep.length;
}

function _kaSessionCopies() {
    var n = 0;
    for (var i = 0; i < _kaSession.pairs.length; i++) n += _kaSession.pairs[i].gen.length;
    return n;
}

/* ---------- entry points ---------- */

function kaPing() {
    return "ok|" + KA_VERSION;
}

/* "none" | "st|<comp>|<selected>|<pairs>|<copies>" */
function kaScan() {
    try {
        var comp = _kaComp();
        var pairs = _kaSessionCheck();
        var copies = _kaSessionCopies();
        if (!comp && !pairs) return "none";
        return "st|" + (comp ? _kaClean(comp.name) : "") + "|" + (comp ? comp.selectedLayers.length : 0) + "|" + pairs + "|" + copies;
    } catch (e) {
        return "err|" + _kaClean(e.message || e);
    }
}

function kaNext(count, useKeys) {
    count = Math.max(1, Math.min(200, parseInt(count, 10) || 1));
    var comp = _kaComp();
    if (!comp) return "err|Open a composition and select two layers";
    var found = _kaPairsFromSelection(comp);
    if (found.error) return "err|" + found.error;
    var flat = found.flat;
    if (!flat.length) {
        if (!comp.selectedLayers.length) return "err|Select a layer and its edited copy";
        return "err|Duplicate the layer, change the copy, then select both";
    }
    var made = 0, skipped = 0;
    app.beginUndoGroup("Tween: Next");
    try {
        for (var c = 0; c < count; c++) {
            for (var i = 0; i + 1 < flat.length; i += 2) {
                var upper = flat[i], lower = flat[i + 1];
                var dup = upper.duplicate();
                var s = new KaSolver({ target: dup, start: lower, end: upper, t: 1, fn: KaMath.cont, useKeys: !!useKeys });
                s.solveLayer();
                skipped += s.skipped;
                flat[i] = dup;
                flat[i + 1] = upper;
                made++;
            }
        }
        var sel = comp.selectedLayers;
        for (var d = sel.length - 1; d >= 0; d--) sel[d].selected = false;
        for (var f = 0; f < flat.length; f += 2) flat[f].selected = true;
    } catch (e) {
        return "err|" + _kaClean(e.message || e);
    } finally {
        app.endUndoGroup();
    }
    var msg = "Made " + made + (made === 1 ? " copy" : " copies");
    if (skipped) msg += " · " + skipped + " properties skipped";
    return "ok|" + msg;
}

/* add: new copies per pair (0 rebuilds the existing ones); curve: 8 numbers. */
function kaBetween(add, curve, useKeys) {
    add = Math.max(0, Math.min(200, parseInt(add, 10) || 0));
    var skipped = 0;
    app.beginUndoGroup("Tween: In-Between");
    try {
        if (!_kaSessionCheck()) {
            _kaSession.pairs = [];
            if (!add) return "ok|";
            var comp = _kaComp();
            if (!comp) return "err|Open a composition and select two layers";
            var found = _kaPairsFromSelection(comp);
            if (found.error) return "err|" + found.error;
            if (!found.flat.length) {
                if (!comp.selectedLayers.length) return "err|Select the first and the last layer";
                return "err|Select two layers of the same kind to fill between";
            }
            for (var p = 0; p + 1 < found.flat.length; p += 2) {
                _kaSession.pairs.push({ a: found.flat[p].id, b: found.flat[p + 1].id, gen: [] });
            }
        }

        for (var i = 0; i < _kaSession.pairs.length; i++) {
            var pr = _kaSession.pairs[i];
            var top = _kaLayer(pr.a), bottom = _kaLayer(pr.b);
            var total = pr.gen.length + add;
            var gen = [];
            for (var g = 0; g < pr.gen.length; g++) gen.push(_kaLayer(pr.gen[g]));

            for (var j = 0; j < total; j++) {
                var t = _kaCurveY(curve, (j + 1) / (total + 1));
                var lay = gen[j];
                if (!lay) {
                    lay = bottom.duplicate();
                    pr.gen[j] = lay.id;
                    gen[j] = lay;
                    if (j === 0) {
                        var higher = top.index < bottom.index ? top : bottom;
                        _kaMoveToIndex(lay, higher.index + 1);
                    } else {
                        _kaMoveToIndex(lay, gen[j - 1].index);
                    }
                }
                var s = new KaSolver({ target: lay, start: bottom, end: top, t: t, fn: KaMath.lerp, useKeys: !!useKeys });
                s.solveLayer();
                skipped += s.skipped;
            }
        }
    } catch (e) {
        return "err|" + _kaClean(e.message || e);
    } finally {
        app.endUndoGroup();
    }
    var n = _kaSessionCopies();
    var msg = (add ? "In-betweens: " : "Rebuilt: ") + n;
    if (skipped) msg += " · " + skipped + " properties skipped";
    return "ok|" + msg;
}

function kaDone() {
    _kaSession.pairs = [];
    return "ok|Session closed";
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.kaPing = kaPing;
    $.global.kaScan = kaScan;
    $.global.kaNext = kaNext;
    $.global.kaBetween = kaBetween;
    $.global.kaDone = kaDone;
}

