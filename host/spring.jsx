/* Spring tab. */
/*
 * Spring - ExtendScript host.
 * Puts a spring follow-through expression on properties, reads it back,
 * toggles, removes and bakes it. Every entry point returns a string and never
 * opens a modal dialog, so the panel cannot hang on After Effects.
 */

var NA_VERSION = "1.0";
var NA_MARK = "// Spring";
var NA_MAX_TARGETS = 80;
var NA_MAX_VISIT = 6000;

var _naLastKey = "";

function naPing() {
    return "ok";
}

/* ---------- serialization ---------- */

function _naQuote(s) {
    s = String(s);
    var out = "";
    for (var i = 0; i < s.length; i++) {
        var c = s.charAt(i);
        var code = s.charCodeAt(i);
        if (c === "\\") out += "\\\\";
        else if (c === "\"") out += "\\\"";
        else if (c === "\n") out += "\\n";
        else if (c === "\r") out += "\\r";
        else if (c === "\t") out += "\\t";
        else if (code < 32) out += " ";
        else out += c;
    }
    return "\"" + out + "\"";
}

function _naStr(v) {
    if (v === null || v === undefined) return "null";
    var t = typeof v;
    if (t === "number") return isFinite(v) ? String(v) : "0";
    if (t === "boolean") return v ? "true" : "false";
    if (t === "string") return _naQuote(v);
    if (v instanceof Array) {
        var a = [];
        for (var i = 0; i < v.length; i++) a.push(_naStr(v[i]));
        return "[" + a.join(",") + "]";
    }
    var parts = [];
    for (var k in v) {
        if (v.hasOwnProperty(k)) parts.push(_naQuote(k) + ":" + _naStr(v[k]));
    }
    return "{" + parts.join(",") + "}";
}

/* Evaluates an object literal only when, outside string literals, it holds
   nothing but braces, brackets, words, numbers and separators. */
function _naSafeLiteral(src) {
    if (!src) return null;
    var bare = String(src).replace(/"(?:[^"\\]|\\.)*"/g, "\"\"").replace(/'(?:[^'\\]|\\.)*'/g, "''");
    if (!/^[\{\}\[\]\s\w:,.\-+"']*$/.test(bare)) return null;
    try {
        return eval("(" + src + ")");
    } catch (e) {
        return null;
    }
}

/* ---------- numbers ---------- */

function _naNum(v, def, lo, hi) {
    var n = parseFloat(v);
    if (isNaN(n)) n = def;
    if (lo !== undefined && n < lo) n = lo;
    if (hi !== undefined && n > hi) n = hi;
    return Math.round(n * 1000) / 1000;
}

function _naCleanParams(p, type) {
    p = p || {};
    var weights = [];
    if (p.weights && p.weights.length) {
        for (var i = 0; i < p.weights.length && i < 500; i++) weights.push(_naNum(p.weights[i], 1, 0, 1));
    }
    if (!weights.length) weights = [1];
    var forceQ = parseInt(p.forceQ, 10);
    if (isNaN(forceQ) || forceQ < 0 || forceQ > 6) forceQ = -1;
    var method = parseInt(p.method, 10);
    if (isNaN(method) || method < 0 || method > 2) method = 0;
    return {
        type: type,
        bounce: _naNum(p.bounce, 0.31, 0, 1),
        freedom: _naNum(p.freedom, 0.56, 0, 1),
        mix: _naNum(p.mix, 1, 0, 3),
        smooth: _naNum(p.smooth, 0, 0, 1),
        fade: _naNum(p.fade, 0.3, 0, 1),
        inherit: p.inherit !== false,
        forceQ: forceQ,
        method: method,
        weights: weights,
        cascade: _naNum(p.cascade, 0, 0, 1),
        rank: Math.max(0, Math.min(50, parseInt(p.rank, 10) || 0))
    };
}

/* ---------- expression ---------- */

var NA_BODY = [
    "(function () {",
    "    try {",
    "        var SPAN = [10, 3, 2, 1.6, 1, 0.5, 0];",
    "        var q = (NA.forceQ >= 0 && NA.forceQ <= 6) ? NA.forceQ : 2;",
    "        var span = SPAN[q];",
    "        var mix = NA.mix;",
    "        if (!(span > 0) || mix === 0) return value;",
    "",
    "        var P = thisProperty, L = thisLayer, type = NA.type;",
    "        var DT = 1 / 24;",
    "        var N = Math.max(2, Math.round(span / DT));",
    "        var CR = (NA.rank || 0) * (NA.cascade || 0);",
    "        var tEnd = (type === 'path') ? time : time - CR * 0.1;",
    "        var t0 = tEnd - N * DT;",
    "        var i, j, t;",
    "",
    "        function vAdd(a, b) { if (typeof a === 'number') return a + b; var r = []; for (var k = 0; k < a.length; k++) r.push(a[k] + (b[k] || 0)); return r; }",
    "        function vSub(a, b) { if (typeof a === 'number') return a - b; var r = []; for (var k = 0; k < a.length; k++) r.push(a[k] - (b[k] || 0)); return r; }",
    "        function vMul(a, s) { if (typeof a === 'number') return a * s; var r = []; for (var k = 0; k < a.length; k++) r.push(a[k] * s); return r; }",
    "        function vProd(a, b) { var r = []; for (var k = 0; k < a.length; k++) r.push(a[k] * (b[k] === undefined ? 1 : b[k])); return r; }",
    "        function vZero(a) { if (typeof a === 'number') return Math.abs(a) < 1e-7; for (var k = 0; k < a.length; k++) { if (Math.abs(a[k]) >= 1e-7) return false; } return true; }",
    "        function fit(a, n) { if (typeof a === 'number') return a; var r = []; for (var k = 0; k < n; k++) r.push(a[k] || 0); return r; }",
    "        function still() {",
    "            if (P.numKeys < 1) return true;",
    "            return P.key(P.numKeys).time <= t0 - DT || P.key(1).time >= time;",
    "        }",
    "",
    "        function spring(s, w) {",
    "            var f = Math.min(0.985, Math.max(0, (NA.freedom + CR * 0.06 + w) * 0.5));",
    "            var b = Math.min(1.5, Math.max(0.001, (NA.bounce - CR * 0.05 + 1 - w) * 0.5));",
    "            var keep = 1 - NA.smooth * 0.9;",
    "            var warm = Math.floor(N * NA.fade);",
    "            var x = s[0], tgt = s[0], v = vMul(s[0], 0);",
    "            for (var k = 1; k <= N; k++) {",
    "                tgt = keep < 1 ? vAdd(tgt, vMul(vSub(s[k], tgt), keep)) : s[k];",
    "                v = vAdd(vMul(v, f), vMul(vSub(tgt, x), b));",
    "                x = vAdd(x, v);",
    "                if (k < warm) {",
    "                    var r = k / warm;",
    "                    x = vAdd(tgt, vMul(vSub(x, tgt), r));",
    "                    var tv = vSub(s[k], s[k - 1]);",
    "                    v = vAdd(tv, vMul(vSub(v, tv), r));",
    "                }",
    "            }",
    "            return vSub(x, s[N]);",
    "        }",
    "",
    "        if (type === 'path') {",
    "            var pts = P.points(), inT = P.inTangents(), outT = P.outTangents();",
    "            var V = pts.length;",
    "            if (V < 1) return value;",
    "            var W = (NA.weights && NA.weights.length) ? NA.weights : [1];",
    "            var frames = [], moving = false;",
    "            for (i = 0; i <= N; i++) {",
    "                t = t0 + i * DT;",
    "                var o = L.toWorld([0, 0], t);",
    "                var ex = vSub(L.toWorld([1, 0], t), o), ey = vSub(L.toWorld([0, 1], t), o);",
    "                var lp = P.points(t), row = [];",
    "                for (j = 0; j < V; j++) {",
    "                    var p2 = lp[j] || lp[lp.length - 1];",
    "                    row.push(vAdd(o, vAdd(vMul(ex, p2[0]), vMul(ey, p2[1]))));",
    "                }",
    "                if (i > 0 && !moving) {",
    "                    for (j = 0; j < V; j++) { if (!vZero(vSub(row[j], frames[i - 1][j]))) { moving = true; break; } }",
    "                }",
    "                frames.push(row);",
    "            }",
    "            if (!moving) return value;",
    "            var F0 = L.fromWorld([0, 0, 0]);",
    "            var Fx = vSub(L.fromWorld([1, 0, 0]), F0), Fy = vSub(L.fromWorld([0, 1, 0]), F0), Fz = vSub(L.fromWorld([0, 0, 1]), F0);",
    "            var method = NA.method || 0, changed = false;",
    "            for (j = 0; j < V; j++) {",
    "                var w = Number(W[j % W.length]);",
    "                if (isNaN(w)) w = 1;",
    "                if (w <= 0) continue;",
    "                var col = [];",
    "                for (i = 0; i <= N; i++) col.push(frames[i][j]);",
    "                var ow = spring(col, w);",
    "                if (vZero(ow)) continue;",
    "                var m = (w <= 0.1) ? mix * w * 10 : mix;",
    "                var lo = fit(vAdd(vAdd(vMul(Fx, ow[0]), vMul(Fy, ow[1])), vMul(Fz, ow[2] || 0)), 2);",
    "                lo = vMul(lo, m);",
    "                changed = true;",
    "                if (method !== 1) pts[j] = vAdd(pts[j], lo);",
    "                if (method >= 1) { inT[j] = vAdd(inT[j], lo); outT[j] = vAdd(outT[j], lo); }",
    "            }",
    "            if (!changed) return value;",
    "            return createPath(pts, inT, outT, P.isClosed());",
    "        }",
    "",
    "        var s = [], off;",
    "        if ((type === 'pos' && L.hasParent) || type === 'spatial') {",
    "            var space = (type === 'pos') ? L.parent : L;",
    "            for (i = 0; i <= N; i++) { t = t0 + i * DT; s.push(space.toWorld(P.valueAtTime(t), t)); }",
    "            var ws = spring(s, 1);",
    "            var wNow = (tEnd === time) ? s[N] : space.toWorld(P.valueAtTime(time), time);",
    "            if (vZero(ws) && tEnd === time) return value;",
    "            off = vSub(space.fromWorld(vAdd(s[N], ws)), space.fromWorld(wNow));",
    "        } else if ((type === 'rot' || type === 'rotx' || type === 'roty') && NA.inherit && L.hasParent) {",
    "            var rn = (type === 'rotx') ? 'xRotation' : (type === 'roty') ? 'yRotation' : 'rotation';",
    "            for (i = 0; i <= N; i++) {",
    "                t = t0 + i * DT;",
    "                var sum = P.valueAtTime(t), pr = L.parent;",
    "                while (pr) {",
    "                    try { sum += pr.transform[rn].valueAtTime(t); } catch (er) {}",
    "                    pr = pr.hasParent ? pr.parent : null;",
    "                }",
    "                s.push(sum);",
    "            }",
    "            off = spring(s, 1);",
    "            if (tEnd !== time) {",
    "                var sn = P.valueAtTime(time), pn = L.parent;",
    "                while (pn) {",
    "                    try { sn += pn.transform[rn].valueAtTime(time); } catch (er2) {}",
    "                    pn = pn.hasParent ? pn.parent : null;",
    "                }",
    "                off += s[N] - sn;",
    "            }",
    "        } else if (type === 'scale' && NA.inherit && L.hasParent) {",
    "            var fac = function (tt) {",
    "                var f3 = [1, 1, 1], ps = L.parent;",
    "                while (ps) {",
    "                    try { f3 = vProd(f3, vMul(ps.transform.scale.valueAtTime(tt), 0.01)); } catch (es) {}",
    "                    ps = ps.hasParent ? ps.parent : null;",
    "                }",
    "                return f3;",
    "            };",
    "            for (i = 0; i <= N; i++) { t = t0 + i * DT; s.push(vProd(P.valueAtTime(t), fac(t))); }",
    "            off = spring(s, 1);",
    "            if (tEnd !== time) off = vAdd(off, vSub(s[N], vProd(P.valueAtTime(time), fac(time))));",
    "            var fn = fac(time);",
    "            for (j = 0; j < off.length; j++) off[j] = fn[j] ? off[j] / fn[j] : off[j];",
    "        } else {",
    "            if (still()) return value;",
    "            for (i = 0; i <= N; i++) { t = t0 + i * DT; s.push(P.valueAtTime(t)); }",
    "            off = spring(s, 1);",
    "            if (tEnd !== time) off = vAdd(off, vSub(s[N], P.valueAtTime(time)));",
    "        }",
    "        if (vZero(off)) return value;",
    "        if (typeof value === 'number') return value + (typeof off === 'number' ? off : off[0]) * mix;",
    "        return vAdd(value, vMul(fit(off, value.length), mix));",
    "    } catch (err) {",
    "        return value;",
    "    }",
    "})();"
].join("\n");

function _naBuildExpression(params) {
    return NA_MARK + " " + NA_VERSION + ", spring follow-through, edit it in the Spring panel\n" +
        "var NA = " + _naStr(params) + ";\n" +
        NA_BODY;
}

function _naIsOurs(expr) {
    if (!expr) return false;
    return expr.indexOf(NA_MARK) === 0 || expr.indexOf("// Noodle") === 0;
}

function _naReadOurs(expr) {
    var m = String(expr).match(/var NA = (\{[^\n]*\});/);
    return m ? _naSafeLiteral(m[1]) : null;
}

/* ---------- property helpers ---------- */

function _naComp() {
    try {
        var c = app.project ? app.project.activeItem : null;
        return (c && c instanceof CompItem) ? c : null;
    } catch (e) {
        return null;
    }
}

function _naLayerOf(prop) {
    var p = prop;
    try {
        while (p && p.parentProperty) p = p.parentProperty;
    } catch (e) {}
    return p;
}

function _naIdOf(prop) {
    var parts = [];
    var p = prop;
    try {
        while (p && p.parentProperty) {
            parts.unshift(p.propertyIndex);
            p = p.parentProperty;
        }
        if (p && typeof p.index === "number") parts.unshift("L" + p.index);
    } catch (e) {
        return "";
    }
    return parts.join("/");
}

function _naResolve(comp, id) {
    var parts = String(id || "").split("/");
    if (!parts.length || parts[0].charAt(0) !== "L") return null;
    var li = parseInt(parts[0].slice(1), 10);
    if (isNaN(li) || li < 1 || li > comp.numLayers) return null;
    var p = comp.layer(li);
    for (var i = 1; i < parts.length; i++) {
        var idx = parseInt(parts[i], 10);
        try {
            p = p.property(idx);
        } catch (e) {
            return null;
        }
        if (!p) return null;
    }
    return p;
}

var NA_ALLOWED_TYPES = null;
function _naUsable(p) {
    try {
        if (!p || p.propertyType !== PropertyType.PROPERTY) return false;
        if (!p.canSetExpression || !p.canVaryOverTime) return false;
        if (!NA_ALLOWED_TYPES) {
            NA_ALLOWED_TYPES = [PropertyValueType.OneD, PropertyValueType.TwoD, PropertyValueType.ThreeD,
                PropertyValueType.TwoD_SPATIAL, PropertyValueType.ThreeD_SPATIAL, PropertyValueType.COLOR,
                PropertyValueType.SHAPE];
        }
        for (var i = 0; i < NA_ALLOWED_TYPES.length; i++) {
            if (p.propertyValueType === NA_ALLOWED_TYPES[i]) return true;
        }
    } catch (e) {}
    return false;
}

function _naTypeOf(p) {
    var mn = p.matchName;
    if (mn === "ADBE Vector Shape" || mn === "ADBE Mask Shape") return "path";
    if (mn === "ADBE Position") return "pos";
    if (mn === "ADBE Rotate Z") return "rot";
    if (mn === "ADBE Rotate X") return "rotx";
    if (mn === "ADBE Rotate Y") return "roty";
    if (mn === "ADBE Scale") return "scale";
    if (mn === "ADBE Anchor Point") return "value";
    if (p.propertyValueType === PropertyValueType.TwoD_SPATIAL || p.propertyValueType === PropertyValueType.ThreeD_SPATIAL) return "spatial";
    return "value";
}

function _naIsDefaultKind(p) {
    var mn = p.matchName;
    return mn === "ADBE Vector Shape" || mn === "ADBE Mask Shape" || mn.indexOf("PosPin Position") >= 0;
}

function _naExpr(p) {
    try {
        return p.canSetExpression ? String(p.expression || "") : "";
    } catch (e) {
        return "";
    }
}

/* Walks a layer or group, collecting sprung properties and default kinds
   (shape and mask paths, puppet pins). */
function _naFind(group, found, budget) {
    var n = 0;
    try {
        n = group.numProperties;
    } catch (e) {
        return;
    }
    for (var i = 1; i <= n; i++) {
        if (budget.left-- <= 0) return;
        var c;
        try {
            c = group.property(i);
        } catch (e2) {
            continue;
        }
        if (!c) continue;
        if (c.propertyType === PropertyType.PROPERTY) {
            if (!_naUsable(c)) continue;
            var ex = _naExpr(c);
            if (_naIsOurs(ex)) found.springd.push(c);
            else if (_naIsDefaultKind(c)) found.kinds.push(c);
        } else {
            _naFind(c, found, budget);
        }
    }
}

function _naCollect(comp) {
    var out = [];
    var seen = {};
    var budget = { left: NA_MAX_VISIT };
    var byLayer = {};

    function push(p) {
        if (out.length >= NA_MAX_TARGETS) return;
        var id = _naIdOf(p);
        if (!id || seen[id]) return;
        seen[id] = true;
        out.push(p);
    }

    var props = [];
    try {
        props = comp.selectedProperties;
    } catch (e) {}
    var groupsByLayer = {};
    for (var i = 0; i < props.length; i++) {
        var p = props[i];
        var L = _naLayerOf(p);
        if (!L) continue;
        var key = "L" + L.index;
        byLayer[key] = true;
        if (p.propertyType === PropertyType.PROPERTY) {
            if (_naUsable(p)) push(p);
        } else {
            if (!groupsByLayer[key]) groupsByLayer[key] = { layer: L, groups: [] };
            groupsByLayer[key].groups.push(p);
        }
    }
    for (var k in groupsByLayer) {
        if (!groupsByLayer.hasOwnProperty(k)) continue;
        var entry = groupsByLayer[k];
        var leafOnLayer = false;
        for (var q = 0; q < out.length; q++) {
            if (_naLayerOf(out[q]) === entry.layer) {
                leafOnLayer = true;
                break;
            }
        }
        if (leafOnLayer) continue;
        var found = { springd: [], kinds: [] };
        for (var g = 0; g < entry.groups.length; g++) _naFind(entry.groups[g], found, budget);
        var pick = found.springd.length ? found.springd : found.kinds;
        for (var f = 0; f < pick.length; f++) push(pick[f]);
    }

    var layers = [];
    try {
        layers = comp.selectedLayers;
    } catch (e3) {}
    var sorted = [];
    for (var a = 0; a < layers.length; a++) sorted.push(layers[a]);
    sorted.sort(function (x, y) { return x.index - y.index; });
    for (var b = 0; b < sorted.length; b++) {
        var layer = sorted[b];
        if (byLayer["L" + layer.index]) continue;
        var fl = { springd: [], kinds: [] };
        _naFind(layer, fl, budget);
        var chosen = fl.springd.length ? fl.springd : fl.kinds;
        if (!chosen.length) {
            try {
                var pos = layer.property("ADBE Transform Group").property("ADBE Position");
                if (pos && pos.canSetExpression) chosen = [pos];
            } catch (e4) {}
        }
        for (var c2 = 0; c2 < chosen.length; c2++) push(chosen[c2]);
    }
    return out;
}

function _naSelectionKey(comp) {
    var parts = [comp.id];
    try {
        var layers = comp.selectedLayers;
        for (var i = 0; i < layers.length; i++) parts.push("L" + layers[i].index);
        var props = comp.selectedProperties;
        for (var j = 0; j < props.length; j++) parts.push(_naIdOf(props[j]));
    } catch (e) {}
    return parts.join(",");
}

function _naDescribe(p) {
    var L = _naLayerOf(p);
    var type = _naTypeOf(p);
    var name = p.name;
    var group = "";
    try {
        group = p.parentProperty ? p.parentProperty.name : "";
        if (type === "path") {
            name = p.parentProperty.name;
            var up = p.parentProperty.parentProperty;
            while (up && up.parentProperty && (up.matchName === "ADBE Vectors Group" || up.matchName === "ADBE Root Vectors Group")) up = up.parentProperty;
            group = up ? up.name : "";
        } else if (p.matchName.indexOf("PosPin Position") >= 0) {
            name = p.parentProperty.name;
            group = "Puppet";
        }
    } catch (e) {}

    var expr = _naExpr(p);
    var state = "none";
    var params = null;
    if (_naIsOurs(expr)) {
        state = p.expressionEnabled ? "on" : "off";
        params = _naReadOurs(expr);
    } else if (expr) {
        state = "other";
    }

    var item = {
        id: _naIdOf(p),
        layer: L ? L.index : 0,
        parent: L && L.parent ? L.parent.index : 0,
        layerName: L ? L.name : "",
        name: name,
        group: group,
        type: type,
        state: state,
        enabled: !!p.expressionEnabled,
        keys: p.numKeys,
        params: params
    };
    if (type === "path") {
        try {
            var shape = p.value;
            item.verts = shape.vertices.length;
            item.closed = !!shape.closed;
        } catch (e2) {
            item.verts = 0;
            item.closed = false;
        }
    }
    return item;
}

/* ---------- entry points ---------- */

function naScan(force) {
    try {
        var comp = _naComp();
        if (!comp) {
            _naLastKey = "none";
            return "none";
        }
        var key = _naSelectionKey(comp);
        if (!force && key === _naLastKey) return "same";
        _naLastKey = key;
        var props = _naCollect(comp);
        var targets = [];
        for (var i = 0; i < props.length; i++) {
            try {
                targets.push(_naDescribe(props[i]));
            } catch (e) {}
        }
        return "sel|" + _naStr({
            compId: comp.id,
            comp: comp.name,
            targets: targets
        });
    } catch (err) {
        return "err|" + err.toString();
    }
}

function naApply(payload) {
    var comp = _naComp();
    if (!comp) return "err|Open a composition first";
    if (!payload || !payload.items || !payload.items.length) return "err|Select a layer or properties first";
    if (payload.compId !== comp.id) return "err|The active composition changed - reselect";

    var applied = 0, skipped = 0;
    app.beginUndoGroup("Spring");
    try {
        for (var i = 0; i < payload.items.length; i++) {
            var it = payload.items[i];
            var p = _naResolve(comp, it.id);
            if (!p || !_naUsable(p)) {
                skipped++;
                continue;
            }
            var expr = _naExpr(p);
            if (expr && !_naIsOurs(expr) && !payload.override) {
                skipped++;
                continue;
            }
            var params = _naCleanParams(it.p, _naTypeOf(p));
            p.expression = _naBuildExpression(params);
            p.expressionEnabled = true;
            applied++;
        }
    } catch (err) {
        return "err|" + err.toString();
    } finally {
        app.endUndoGroup();
        _naLastKey = "";
    }
    if (!applied) return "err|Nothing to apply" + (skipped ? " (" + skipped + " skipped)" : "");
    return "ok|Sprung " + applied + (applied === 1 ? " property" : " properties") + (skipped ? ", " + skipped + " skipped" : "");
}

function _naEach(payload, title, fn) {
    var comp = _naComp();
    if (!comp) return { err: "Open a composition first" };
    if (!payload || !payload.ids || !payload.ids.length) return { err: "Select a layer or properties first" };
    if (payload.compId !== comp.id) return { err: "The active composition changed - reselect" };
    var done = 0;
    app.beginUndoGroup(title);
    try {
        for (var i = 0; i < payload.ids.length; i++) {
            var p = _naResolve(comp, payload.ids[i]);
            if (!p || !p.canSetExpression) continue;
            var ex = _naExpr(p);
            if (!_naIsOurs(ex)) continue;
            if (fn(p, comp) !== false) done++;
        }
    } catch (err) {
        return { err: err.toString() };
    } finally {
        app.endUndoGroup();
        _naLastKey = "";
    }
    return { done: done };
}

function naSetEnabled(payload, on) {
    var r = _naEach(payload, on ? "Spring: On" : "Spring: Off", function (p) {
        p.expressionEnabled = !!on;
    });
    if (r.err) return "err|" + r.err;
    if (!r.done) return "err|No springs in the selection";
    return "ok|" + (on ? "Enabled " : "Disabled ") + r.done;
}

function naRemove(payload) {
    var r = _naEach(payload, "Spring: Remove", function (p) {
        p.expression = "";
    });
    if (r.err) return "err|" + r.err;
    if (!r.done) return "err|No springs in the selection";
    return "ok|Removed " + r.done;
}

function naBake(payload) {
    var workArea = !!(payload && payload.workArea);
    var frames = 0;
    var r = _naEach(payload, "Spring: Bake", function (p, comp) {
        if (!p.expressionEnabled) return false;
        var L = _naLayerOf(p);
        var fd = comp.frameDuration;
        var start = Math.max(0, L.inPoint);
        var end = Math.min(comp.duration, L.outPoint);
        if (workArea) {
            start = Math.max(start, comp.workAreaStart);
            end = Math.min(end, comp.workAreaStart + comp.workAreaDuration);
        }
        var f0 = Math.ceil(start / fd - 1e-6);
        var f1 = Math.floor(end / fd + 1e-6);
        if (f1 >= Math.round(end / fd) && f1 > f0) f1--;
        if (f1 < f0) return false;
        var times = [];
        var values = [];
        for (var f = f0; f <= f1; f++) {
            var t = f * fd;
            times.push(t);
            values.push(p.valueAtTime(t, false));
        }
        p.expression = "";
        for (var k = p.numKeys; k >= 1; k--) p.removeKey(k);
        p.setValuesAtTimes(times, values);
        frames += times.length;
    });
    if (r.err) return "err|" + r.err;
    if (!r.done) return "err|No active springs to bake";
    return "ok|Baked " + r.done + (r.done === 1 ? " property" : " properties") + ", " + frames + " keys";
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.naPing = naPing;
    $.global.naScan = naScan;
    $.global.naApply = naApply;
    $.global.naSetEnabled = naSetEnabled;
    $.global.naRemove = naRemove;
    $.global.naBake = naBake;
}

