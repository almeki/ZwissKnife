/* ZwissKnife — Extrude: apply the native Extrude effect. */

var _EX_MATCH = "ZKXTRUDE";

function _exEnc(s) {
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

function _exFail(msg) {
    return '{"ok":false,"error":' + _exEnc(msg) + '}';
}

function _exOk(msg) {
    return '{"ok":true,"message":' + _exEnc(msg) + '}';
}

function _exMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _exComp() {
    var item = null;
    try {
        if (app.activeViewer && app.activeViewer.type === ViewerType.VIEWER_COMPOSITION) {
            app.activeViewer.setActive();
        }
    } catch (eView) {}
    try { item = app.project.activeItem; } catch (eItem) { item = null; }
    if (!(item instanceof CompItem)) throw new Error("Open a composition");
    return item;
}

function _exParade(layer) {
    try { return layer.property("ADBE Effect Parade"); } catch (e) { return null; }
}

function _exFindFx(layer) {
    var parade = _exParade(layer);
    var i, fx;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && String(fx.matchName || "") === _EX_MATCH) return fx;
    }
    return null;
}

function _exCan(layer) {
    if (!layer) return false;
    try { if (layer.locked) return false; } catch (eL) {}
    try { if (layer instanceof ShapeLayer) return true; } catch (eS) {}
    try { if (layer instanceof TextLayer) return true; } catch (eT) {}
    try { if (layer instanceof AVLayer) return true; } catch (eA) {}
    return false;
}

function _exIsParamShape(matchName) {
    return matchName === "ADBE Vector Shape - Rect" || matchName === "ADBE Vector Shape - Ellipse" || matchName === "ADBE Vector Shape - Star";
}

function _exVal(prop, t) {
    if (!prop) return null;
    try { return prop.valueAtTime(t, false); } catch (eV) {}
    try { return prop.value; } catch (eN) { return null; }
}

function _exAddKeys(prop, times) {
    var k, t, i, found;
    if (!prop) return;
    try {
        for (k = 1; k <= prop.numKeys; k++) {
            t = prop.keyTime(k);
            found = false;
            for (i = 0; i < times.length; i++) {
                if (Math.abs(times[i] - t) < 0.0001) { found = true; break; }
            }
            if (!found) times.push(t);
        }
    } catch (eK) {}
}

function _exHasExpr(prop) {
    try { return !!(prop && prop.expression && String(prop.expression).length); } catch (eE) { return false; }
}

function _exShapeTimes(layer, props) {
    var times = [];
    var i, animated = false;
    var comp, step, t, end;
    for (i = 0; i < props.length; i++) {
        _exAddKeys(props[i], times);
        if (_exHasExpr(props[i]) || (props[i] && props[i].numKeys > 0)) animated = true;
    }
    if (!animated) return null;
    comp = layer.containingComp;
    step = comp.frameDuration;
    t = layer.inPoint;
    end = layer.outPoint;
    times = [];
    while (t < end - 0.00001) {
        times.push(t);
        t += step;
    }
    if (!times.length) times.push(layer.inPoint);
    return times;
}

function _exRectShape(size, pos, roundness, keepCorners) {
    var w = Math.abs(size[0]);
    var h = Math.abs(size[1]);
    var left = pos[0] - size[0] / 2;
    var right = pos[0] + size[0] / 2;
    var top = pos[1] - size[1] / 2;
    var bottom = pos[1] + size[1] / 2;
    var r = Math.max(0, roundness);
    var verts = [];
    var ins = [];
    var outs = [];
    var k = 0.55228475;
    var tan;
    if (r > w / 2) r = w / 2;
    if (r > h / 2) r = h / 2;
    if (r <= 0.0001 && !keepCorners) {
        verts = [[right, top], [right, bottom], [left, bottom], [left, top]];
        ins = [[0, 0], [0, 0], [0, 0], [0, 0]];
        outs = [[0, 0], [0, 0], [0, 0], [0, 0]];
    } else {
        tan = r * k;
        verts = [
            [right, top + r],
            [right, bottom - r],
            [right - r, bottom],
            [left + r, bottom],
            [left, bottom - r],
            [left, top + r],
            [left + r, top],
            [right - r, top]
        ];
        ins = [[0, -tan], [0, 0], [tan, 0], [0, 0], [0, tan], [0, 0], [-tan, 0], [0, 0]];
        outs = [[0, 0], [0, tan], [0, 0], [-tan, 0], [0, 0], [0, -tan], [0, 0], [tan, 0]];
    }
    return { vertices: verts, inTangents: ins, outTangents: outs, closed: true };
}

function _exEllipseShape(size, pos) {
    var rx = size[0] / 2;
    var ry = size[1] / 2;
    var k = 0.55228475;
    var tx = rx * k;
    var ty = ry * k;
    return {
        vertices: [[pos[0], pos[1] - ry], [pos[0] + rx, pos[1]], [pos[0], pos[1] + ry], [pos[0] - rx, pos[1]]],
        inTangents: [[-tx, 0], [0, -ty], [tx, 0], [0, ty]],
        outTangents: [[tx, 0], [0, ty], [-tx, 0], [0, -ty]],
        closed: true
    };
}

function _exStarShape(type, points, pos, rotation, innerR, outerR, innerRound, outerRound) {
    var n = Math.max(3, Math.round(points));
    var star = type !== 2;
    var count = star ? n * 2 : n;
    var verts = [];
    var ins = [];
    var outs = [];
    var i, ang, rad, round, len, x, y, tx, ty;
    var step = Math.PI * 2 / count;
    var base = (rotation - 90) * Math.PI / 180;
    for (i = 0; i < count; i++) {
        ang = base + i * step;
        if (star && (i % 2)) {
            rad = innerR;
            round = innerRound;
        } else {
            rad = outerR;
            round = outerRound;
        }
        x = pos[0] + Math.cos(ang) * rad;
        y = pos[1] + Math.sin(ang) * rad;
        verts.push([x, y]);
        len = (Math.PI * 2 * rad) / (n * 4) * (round / 100);
        if (Math.abs(rad) < 0.0001 || Math.abs(round) < 0.0001) {
            ins.push([0, 0]);
            outs.push([0, 0]);
        } else {
            tx = -Math.sin(ang) * len;
            ty = Math.cos(ang) * len;
            ins.push([-tx, -ty]);
            outs.push([tx, ty]);
        }
    }
    return { vertices: verts, inTangents: ins, outTangents: outs, closed: true };
}

function _exMakeShape(data) {
    var sh = new Shape();
    sh.vertices = data.vertices;
    sh.inTangents = data.inTangents;
    sh.outTangents = data.outTangents;
    sh.closed = true;
    return sh;
}

function _exParamShapeAt(group, t, keepCorners) {
    var mn = group.matchName;
    if (mn === "ADBE Vector Shape - Rect") {
        return _exRectShape(
            _exVal(group.property("ADBE Vector Rect Size"), t),
            _exVal(group.property("ADBE Vector Rect Position"), t),
            _exVal(group.property("ADBE Vector Rect Roundness"), t),
            keepCorners
        );
    }
    if (mn === "ADBE Vector Shape - Ellipse") {
        return _exEllipseShape(
            _exVal(group.property("ADBE Vector Ellipse Size"), t),
            _exVal(group.property("ADBE Vector Ellipse Position"), t)
        );
    }
    return _exStarShape(
        _exVal(group.property("ADBE Vector Star Type"), t),
        _exVal(group.property("ADBE Vector Star Points"), t),
        _exVal(group.property("ADBE Vector Star Position"), t),
        _exVal(group.property("ADBE Vector Star Rotation"), t),
        _exVal(group.property("ADBE Vector Star Inner Radius"), t),
        _exVal(group.property("ADBE Vector Star Outer Radius"), t),
        _exVal(group.property("ADBE Vector Star Inner Roundess"), t),
        _exVal(group.property("ADBE Vector Star Outer Roundess"), t)
    );
}

function _exParamProps(group) {
    var mn = group.matchName;
    var dir = null;
    try { dir = group.property("ADBE Vector Shape Direction"); } catch (eD) { dir = null; }
    if (mn === "ADBE Vector Shape - Rect") {
        return [dir, group.property("ADBE Vector Rect Size"), group.property("ADBE Vector Rect Position"), group.property("ADBE Vector Rect Roundness")];
    }
    if (mn === "ADBE Vector Shape - Ellipse") {
        return [dir, group.property("ADBE Vector Ellipse Size"), group.property("ADBE Vector Ellipse Position")];
    }
    return [
        dir,
        group.property("ADBE Vector Star Type"),
        group.property("ADBE Vector Star Points"),
        group.property("ADBE Vector Star Position"),
        group.property("ADBE Vector Star Rotation"),
        group.property("ADBE Vector Star Inner Radius"),
        group.property("ADBE Vector Star Outer Radius"),
        group.property("ADBE Vector Star Inner Roundess"),
        group.property("ADBE Vector Star Outer Roundess")
    ];
}

function _exReplaceParamShape(contents, index, layer) {
    var src = contents.property(index);
    var name = src.name;
    var enabled = true;
    var dirProp = null;
    var times, i, t, pathGroup, pathProp, dirDst;
    try { enabled = src.enabled; } catch (eEn) { enabled = true; }
    try { dirProp = src.property("ADBE Vector Shape Direction"); } catch (eDir) { dirProp = null; }
    times = _exShapeTimes(layer, _exParamProps(src));
    var keepCorners = false;
    if (times && src.matchName === "ADBE Vector Shape - Rect") {
        for (i = 0; i < times.length; i++) {
            if (_exVal(src.property("ADBE Vector Rect Roundness"), times[i]) > 0.0001) keepCorners = true;
        }
    }
    pathGroup = contents.addProperty("ADBE Vector Shape - Group");
    pathGroup.moveTo(index);
    src = contents.property(index + 1);
    pathGroup = contents.property(index);
    pathProp = pathGroup.property("ADBE Vector Shape");
    if (!times) {
        t = layer.containingComp.time;
        pathProp.setValue(_exMakeShape(_exParamShapeAt(src, t, false)));
    } else {
        for (i = 0; i < times.length; i++) {
            pathProp.setValueAtTime(times[i], _exMakeShape(_exParamShapeAt(src, times[i], keepCorners)));
        }
    }
    try { dirProp = src.property("ADBE Vector Shape Direction"); } catch (eDir2) { dirProp = null; }
    try { dirDst = pathGroup.property("ADBE Vector Shape Direction"); } catch (eD2) { dirDst = null; }
    if (dirProp && dirDst) {
        if (_exHasExpr(dirProp)) {
            try { dirDst.expression = dirProp.expression; } catch (eEx) {}
        } else if (dirProp.numKeys > 0) {
            for (i = 1; i <= dirProp.numKeys; i++) dirDst.setValueAtTime(dirProp.keyTime(i), dirProp.keyValue(i));
        } else {
            dirDst.setValue(dirProp.value);
        }
    }
    try { pathGroup.name = name; } catch (eNm) {}
    try { pathGroup.enabled = enabled; } catch (eEn2) {}
    src.remove();
}

function _exConvertContents(contents, layer) {
    var i, child;
    if (!contents) return;
    for (i = contents.numProperties; i >= 1; i--) {
        child = contents.property(i);
        if (!child) continue;
        if (child.matchName === "ADBE Vector Group") {
            _exConvertContents(child.property("ADBE Vectors Group"), layer);
        } else if (_exIsParamShape(child.matchName)) {
            _exReplaceParamShape(contents, i, layer);
        }
    }
}

function _exConvertLayer(layer) {
    var root = null;
    try {
        if (!(layer instanceof ShapeLayer)) return;
    } catch (eS) { return; }
    try { root = layer.property("ADBE Root Vectors Group"); } catch (eR) { root = null; }
    if (root) _exConvertContents(root, layer);
}

function _exApplyOne(layer) {
    var fx;
    fx = _exFindFx(layer);
    if (!fx) {
        try {
            fx = layer.property("ADBE Effect Parade").addProperty(_EX_MATCH);
        } catch (eAdd) {
            fx = null;
        }
    }
    if (!fx) throw new Error("ZK Extrude is not installed. Restart After Effects.");
    try { layer.enabled = true; } catch (eOn) {}
    try { layer.selected = true; } catch (eSel) {}
    return layer;
}

function swissExtrude() {
    var grouped = false;
    var comp, layers, i, made;
    try {
        if (!app.project) return _exFail("Open a project");
        comp = _exComp();
        layers = [];
        try {
            for (i = 0; i < comp.selectedLayers.length; i++) layers.push(comp.selectedLayers[i]);
        } catch (eSel) { layers = []; }
        if (!layers.length) return _exFail("Select a shape or text layer");

        app.beginUndoGroup("ZK Extrude");
        grouped = true;
        made = [];
        for (i = 0; i < layers.length; i++) {
            if (!_exCan(layers[i])) continue;
            _exConvertLayer(layers[i]);
            made.push(_exApplyOne(layers[i]));
        }
        if (!made.length) throw new Error("Select a shape or text layer");
        app.endUndoGroup();
        grouped = false;
        if (made.length === 1) return _exOk("ZK Extrude");
        return _exOk("ZK Extrude on " + made.length + " layers");
    } catch (e) {
        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return _exFail(_exMsg(e));
    }
}

if (typeof $ !== "undefined" && $.global) {
    $.global.swissExtrude = swissExtrude;
}
