/* ZwissKnife — Create New Object: shapes, lines, arrows. */

var _OB_HOST = "";
try {
    if (typeof $ !== "undefined" && $.fileName) _OB_HOST = new File($.fileName).parent.fsName;
} catch (eObHost) { _OB_HOST = ""; }
if (typeof _skApplyCompact !== "function") {
    try { $.evalFile(new File((_OB_HOST || new File($.fileName).parent.fsName) + "/compact.jsx")); } catch (eCompact) {}
}

var _OB_ARROW_ID = "ZKSwissArrow";
var _OB_ARROW_PATH_ID = "ZKSwissArrowPath";
var _OB_PATH = null;

function _obEnc(s) {
    s = String(s);
    var out = '"';
    var i, c, code;
    for (i = 0; i < s.length; i++) {
        c = s.charAt(i);
        code = s.charCodeAt(i);
        if (c === '"') out += '\\"';
        else if (c === "\\") out += "\\\\";
        else if (code === 13) out += "\\r";
        else if (code === 10) out += "\\n";
        else if (code === 9) out += "\\t";
        else if (code < 32) out += "\\u" + ("0000" + code.toString(16)).slice(-4);
        else out += c;
    }
    return out + '"';
}

function _obFail(msg) {
    return '{"ok":false,"error":' + _obEnc(msg) + "}";
}

function _obOk(msg) {
    return '{"ok":true,"message":' + _obEnc(msg) + "}";
}

function _obMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _obParse(raw) {
    if (!raw) return {};
    if (typeof raw === "object") return raw;
    try { if (typeof JSON !== "undefined" && JSON.parse) return JSON.parse(String(raw)); } catch (eJson) {}
    return eval("(" + String(raw) + ")");
}

function _obComp() {
    var item = null;
    try { item = app.project.activeItem; } catch (e) { item = null; }
    if (item && item instanceof CompItem) return item;
    return null;
}

function _obNum(value, fallback) {
    var n = parseFloat(value);
    return isNaN(n) ? fallback : n;
}

function _obRgb(value, fallback) {
    if (!value || value.length < 3) return fallback;
    return [Number(value[0]), Number(value[1]), Number(value[2])];
}

function _obPreset(fileName) {
    var file = null;
    if (_OB_HOST) file = new File(_OB_HOST + "/" + fileName);
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/" + fileName); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Arrow preset missing");
    return file;
}

function _obSelectOnly(comp, layer) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _obShapeValue(closed, vertices, inTangents, outTangents) {
    var shape = new Shape();
    shape.vertices = vertices;
    if (inTangents) shape.inTangents = inTangents;
    if (outTangents) shape.outTangents = outTangents;
    shape.closed = closed;
    return shape;
}

function _obAddPath(contents, closed, vertices, inTangents, outTangents) {
    var group = contents.addProperty("ADBE Vector Shape - Group");
    group.property("ADBE Vector Shape").setValue(_obShapeValue(closed, vertices, inTangents, outTangents));
    return group;
}

function _obPaint(contents, spec, roundStroke) {
    var stroke, fill;
    if (spec.stroke) {
        stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
        stroke.property("ADBE Vector Stroke Color").setValue(_obRgb(spec.strokeColor, [1, 1, 1]));
        stroke.property("ADBE Vector Stroke Width").setValue(_obNum(spec.strokeWidth, 10));
        if (roundStroke) {
            try { stroke.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (eCap) {}
            try { stroke.property("ADBE Vector Stroke Line Join").setValue(2); } catch (eJoin) {}
        }
    }
    if (spec.fill) {
        fill = contents.addProperty("ADBE Vector Graphic - Fill");
        fill.property("ADBE Vector Fill Color").setValue(_obRgb(spec.fillColor, [0.9, 0.2, 0.2]));
    }
}

function _obNewShape(comp, name) {
    var layer = comp.layers.addShape();
    var group, contents;
    layer.name = name;
    layer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);
    group = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    group.name = "Shape";
    contents = group.property("ADBE Vectors Group");
    return { layer: layer, group: group, contents: contents };
}

function _obBounds(points) {
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    var i, p;
    for (i = 0; i < points.length; i++) {
        p = points[i];
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
    }
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function _obFitScale(comp, spec, width, height) {
    var stroke = spec.stroke ? _obNum(spec.strokeWidth, 10) : 0;
    var size = _obNum(spec.size, 300);
    if (spec.fit) return Math.min((comp.width - stroke) / width, (comp.height - stroke) / height);
    return Math.min(size / width, size / height);
}

function _obRegular(sides, startDeg) {
    var pts = [];
    var i, a;
    for (i = 0; i < sides; i++) {
        a = ((startDeg + i * (360 / sides)) * Math.PI) / 180;
        pts.push([Math.cos(a), Math.sin(a)]);
    }
    return pts;
}

function _obCreateRect(comp, name, spec) {
    var made = _obNewShape(comp, name);
    var size = _obNum(spec.size, 300);
    var stroke = spec.stroke ? _obNum(spec.strokeWidth, 10) : 0;
    var w = spec.fit ? comp.width - stroke : size;
    var h = spec.fit ? comp.height - stroke : size;
    var side = spec.fit ? Math.min(w, h) : size;
    var rect, path, o, u;
    if (name === "Square" || name === "Square Rounded" || name === "Circle") {
        w = side;
        h = side;
    } else if (name === "Rectangle" || name === "Rectangle Rounded") {
        if (!spec.fit) h = size * 0.6;
    } else if (name === "Capsule") {
        if (!spec.fit) h = size * 0.5;
    }
    if (name === "Circle") {
        rect = made.contents.addProperty("ADBE Vector Shape - Ellipse");
        rect.property("ADBE Vector Ellipse Size").setValue([w, h]);
    } else if (name === "Squircle") {
        o = side / 2;
        u = o * 0.85;
        _obAddPath(made.contents, true, [[0, -o], [o, 0], [0, o], [-o, 0]], [[-u, 0], [0, -u], [u, 0], [0, u]], [[u, 0], [0, u], [-u, 0], [0, -u]]);
    } else if (name === "Semi Circle") {
        o = side / 2;
        u = o * 0.55228;
        _obAddPath(made.contents, true, [[0, -o], [-o, 0], [0, o]], [[0, 0], [0, -u], [-u, 0]], [[-u, 0], [0, u], [0, 0]]);
    } else {
        rect = made.contents.addProperty("ADBE Vector Shape - Rect");
        rect.property("ADBE Vector Rect Size").setValue([w, h]);
        if (name === "Square Rounded") rect.property("ADBE Vector Rect Roundness").setValue(side * 0.15);
        if (name === "Rectangle Rounded") rect.property("ADBE Vector Rect Roundness").setValue(Math.min(w, h) * 0.1);
        if (name === "Capsule") rect.property("ADBE Vector Rect Roundness").setValue(h / 2);
    }
    _obPaint(made.contents, spec, false);
    return made.layer;
}

function _obCreatePoly(comp, name, spec) {
    var made = _obNewShape(comp, name);
    var pts = [];
    var box, scale, fitted, i, star, sides, rot;
    if (name === "Triangle") pts = _obRegular(3, -90);
    else if (name === "Right Triangle") pts = [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];
    else if (name === "Diamond") pts = [[0, -1], [0.7, 0], [0, 1], [-0.7, 0]];
    else if (name === "Trapezoid") pts = [[-0.5, -0.5], [0.5, -0.5], [1, 0.5], [-1, 0.5]];
    else if (name === "Pentagon") pts = _obRegular(5, -90);
    else if (name === "Hexagon") pts = _obRegular(6, 0);
    else if (name === "Heptagon") pts = _obRegular(7, -90);
    else if (name === "Octagon") pts = _obRegular(8, -112.5);
    else throw new Error("Unknown polygon");
    box = _obBounds(pts);
    scale = _obFitScale(comp, spec, box.w, box.h);
    sides = { Pentagon: 5, Hexagon: 6, Heptagon: 7, Octagon: 8 };
    rot = { Pentagon: 0, Hexagon: 30, Heptagon: 0, Octagon: 22.5 };
    if (sides[name]) {
        star = made.contents.addProperty("ADBE Vector Shape - Star");
        star.property("ADBE Vector Star Type").setValue(2);
        star.property("ADBE Vector Star Points").setValue(sides[name]);
        star.property("ADBE Vector Star Outer Radius").setValue(scale);
        star.property("ADBE Vector Star Rotation").setValue(rot[name]);
        star.property("ADBE Vector Star Position").setValue([-box.cx * scale, -box.cy * scale]);
    } else {
        fitted = [];
        for (i = 0; i < pts.length; i++) fitted.push([(pts[i][0] - box.cx) * scale, (pts[i][1] - box.cy) * scale]);
        _obAddPath(made.contents, true, fitted);
    }
    _obPaint(made.contents, spec, false);
    return made.layer;
}

function _obCreateStar(comp, name, spec) {
    var made = _obNewShape(comp, name);
    var stroke = spec.stroke ? _obNum(spec.strokeWidth, 10) : 0;
    var size = _obNum(spec.size, 300);
    var radius = spec.fit ? (Math.min(comp.width, comp.height) - stroke) / 2 : size / 2;
    var star = made.contents.addProperty("ADBE Vector Shape - Star");
    var outerMul = 1;
    var shift = 0;
    var spark, k;
    star.property("ADBE Vector Star Type").setValue(1);
    if (name === "Tri-Star") {
        outerMul = 1.333;
        shift = 0.25;
        star.property("ADBE Vector Star Points").setValue(3);
        star.property("ADBE Vector Star Inner Radius").setValue(32 * (radius / 163.3));
    } else if (name === "Cross Star") {
        star.property("ADBE Vector Star Points").setValue(4);
        star.property("ADBE Vector Star Inner Radius").setValue(23 * (radius / 163.3));
    } else if (name === "Sparkle") {
        star.remove();
        star = null;
        k = radius * 0.756;
        _obAddPath(made.contents, true, [[0, -radius], [radius, 0], [0, radius], [-radius, 0]], [[0, k], [-k, 0], [0, -k], [k, 0]], [[0, k], [-k, 0], [0, -k], [k, 0]]);
    } else if (name === "Compass") {
        star.property("ADBE Vector Star Points").setValue(4);
        star.property("ADBE Vector Star Inner Radius").setValue(50 * (radius / 163.3));
    } else if (name === "Rounded Star") {
        outerMul = 1.105;
        shift = 0.0955;
        star.property("ADBE Vector Star Points").setValue(5);
        star.property("ADBE Vector Star Inner Radius").setValue(87 * (radius / 163.3));
    } else if (name === "Classic Star") {
        outerMul = 1.105;
        shift = 0.0955;
        star.property("ADBE Vector Star Points").setValue(5);
        star.property("ADBE Vector Star Inner Radius").setValue(57 * (radius / 163.3));
    } else if (name === "Eight-Point Star") {
        star.property("ADBE Vector Star Points").setValue(8);
        star.property("ADBE Vector Star Inner Radius").setValue(46 * (radius / 163.3));
    } else if (name === "Sunburst") {
        star.property("ADBE Vector Star Points").setValue(12);
        star.property("ADBE Vector Star Inner Radius").setValue(46 * (radius / 163.3));
    } else {
        throw new Error("Unknown star");
    }
    spark = radius * outerMul;
    if (star) star.property("ADBE Vector Star Outer Radius").setValue(spark);
    if (shift) made.group.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([0, spark * shift]);
    _obPaint(made.contents, spec, true);
    return made.layer;
}

function _obFlipX(points) {
    var out = [];
    var i;
    if (!points) return null;
    for (i = 0; i < points.length; i++) out.push([-points[i][0], points[i][1]]);
    return out;
}

function _obCreateLine(comp, name, spec) {
    var made = _obNewShape(comp, name);
    var size = _obNum(spec.size, 300);
    var strokeW = _obNum(spec.strokeWidth, 10);
    var half = strokeW / 2;
    var left = 0, right = 0, top = 0, bottom = 0;
    var diag, w, h, hw, hh, r, k, flip = !!spec.flip;
    var lineSpec = { stroke: true, strokeColor: spec.strokeColor, strokeWidth: strokeW, fill: false };
    if (spec.round) {
        left = right = top = bottom = half;
    } else if (name === "Diagonal Line" || name === "Cross") {
        diag = Math.sqrt(comp.width * comp.width + comp.height * comp.height);
        left = right = half * (comp.height / diag);
        top = bottom = half * (comp.width / diag);
    } else if (name === "Perpendicular") {
        left = half;
    } else if (name === "Elbow") {
        left = half;
        bottom = half;
    } else if (name === "Arc") {
        right = half;
        top = half;
    }
    if (flip) {
        diag = left;
        left = right;
        right = diag;
    }
    if (spec.fit) {
        w = (comp.width - left) - right;
        h = (comp.height - top) - bottom;
    } else {
        w = size;
        h = size;
    }
    hw = w / 2;
    hh = h / 2;
    if (spec.fit) {
        made.layer.property("ADBE Transform Group").property("ADBE Position").setValue([
            comp.width / 2 + (left - right) / 2,
            comp.height / 2 + (top - bottom) / 2
        ]);
    }
    function add(vertices, inn, out) {
        if (flip) {
            vertices = _obFlipX(vertices);
            inn = _obFlipX(inn);
            out = _obFlipX(out);
        }
        _obAddPath(made.contents, false, vertices, inn, out);
    }
    if (name === "Horizontal Line") add([[-hw, 0], [hw, 0]]);
    else if (name === "Vertical Line") add([[0, -hh], [0, hh]]);
    else if (name === "Diagonal Line") add([[-hw, hh], [hw, -hh]]);
    else if (name === "Arc") {
        r = Math.min(w, h) / 2;
        k = r * 2 * 0.55228;
        add([[-r, -r], [r, r]], [[0, 0], [0, -k]], [[k, 0], [0, 0]]);
    } else if (name === "Plus") {
        add([[-hw, 0], [hw, 0]]);
        add([[0, -hh], [0, hh]]);
    } else if (name === "Cross") {
        add([[-hw, -hh], [hw, hh]]);
        add([[hw, -hh], [-hw, hh]]);
    } else if (name === "Perpendicular") {
        add([[-hw, -hh], [-hw, hh]]);
        add([[-hw, 0], [hw, 0]]);
    } else if (name === "Elbow") {
        add([[-hw, -hh], [-hw, hh], [hw, hh]]);
    } else {
        throw new Error("Unknown line");
    }
    _obPaint(made.contents, lineSpec, !!spec.round);
    return made.layer;
}

function _obCtrl(id, index) {
    return 'effect("Arrow Control")("Pseudo/' + id + "-" + index + '")';
}

function _obFindArrow(layer, id) {
    var parade = layer.property("ADBE Effect Parade");
    var i, fx;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        fx = parade.property(i);
        if (fx && (fx.matchName === "Pseudo/" + id || fx.name === "Arrow Control")) return fx;
    }
    return null;
}

function _obTrimExpr(id, startIx, endIx, offIx, loopIx, which) {
    var start = _obCtrl(id, startIx);
    var end = _obCtrl(id, endIx);
    var off = _obCtrl(id, offIx);
    var loop = _obCtrl(id, loopIx);
    if (which === "start") {
        return "var startValue = " + start + "; var endValue = " + end + "; var offset = " + off + "; var offsetLoop = " + loop + "; if (offsetLoop == 1) { startValue; } else { if (offset + endValue < 0) { endValue; } else { if ((startValue + offset) <= 0) { -offset; } else { startValue; } } }";
    }
    if (which === "end") {
        return "var endValue = " + end + "; var startValue = " + start + "; var offset = " + off + "; var isOffsetLoopEnabled = " + loop + "; if (isOffsetLoopEnabled == 1) { endValue; } else { if (startValue + offset > 100) { startValue; } else { if ((endValue + offset) >= 100) { 100 - offset; } else { endValue; } } }";
    }
    return off + " * 3.6";
}

function _obHeadProgress(id, offIx, headIx, loopIx) {
    return [
        'var pathLayer = content("Arrow-Line").content("Path 1").path;',
        'var progressPercent = content("Arrow-Line").content("Trim Paths 1").end;',
        "var offsetPercent = " + _obCtrl(id, offIx) + ";",
        "var headOffset = " + _obCtrl(id, headIx) + ";",
        "var isOffsetLoopEnabled = " + _obCtrl(id, loopIx) + ";",
        "var totalProgress = progressPercent + offsetPercent + headOffset;",
        "var finalProgressPercent;",
        "if (isOffsetLoopEnabled == 1) {",
        "  finalProgressPercent = totalProgress % 100;",
        "  if (finalProgressPercent < 0) finalProgressPercent += 100;",
        "  if (finalProgressPercent == 0 && totalProgress >= 100) finalProgressPercent = 100;",
        "} else {",
        "  finalProgressPercent = Math.min(100, Math.max(0, totalProgress));",
        "}"
    ].join("\n");
}

function _obPathExpr(pathInfo) {
    var groups = [];
    var chain = "srcLayer";
    var i, name;
    for (i = 0; i < pathInfo.groups.length; i++) {
        name = String(pathInfo.groups[i]).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        chain += '.content("' + name + '")';
        groups.push(chain);
    }
    groups.reverse();
    return [
        'var srcLayer = thisComp.layer("' + String(pathInfo.layer).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '");',
        "var srcPath = " + pathInfo.expr + ";",
        "var srcGroups = [" + groups.join(", ") + "];",
        "function groupToLayer(p) {",
        "  for (var gi = 0; gi < srcGroups.length; gi++) {",
        "    var t = srcGroups[gi].transform;",
        "    var a = t.anchorPoint;",
        "    var sc = t.scale;",
        "    var r = degreesToRadians(t.rotation);",
        "    var x = (p[0] - a[0]) * sc[0] / 100;",
        "    var y = (p[1] - a[1]) * sc[1] / 100;",
        "    var cs = Math.cos(r);",
        "    var sn = Math.sin(r);",
        "    p = [t.position[0] + x * cs - y * sn, t.position[1] + x * sn + y * cs];",
        "  }",
        "  return p;",
        "}",
        "var pts = srcPath.points();",
        "var inT = srcPath.inTangents();",
        "var outT = srcPath.outTangents();",
        "for (var i = 0; i < pts.length; i++) {",
        "  var p = fromComp(srcLayer.toComp(groupToLayer(pts[i])));",
        "  inT[i] = sub(fromComp(srcLayer.toComp(groupToLayer(add(pts[i], inT[i])))), p);",
        "  outT[i] = sub(fromComp(srcLayer.toComp(groupToLayer(add(pts[i], outT[i])))), p);",
        "  pts[i] = p;",
        "}",
        "createPath(pts, inT, outT, srcPath.isClosed());"
    ].join("\n");
}

function _obGroupChain(prop) {
    var names = [];
    var walk = prop;
    while (walk && walk.parentProperty) {
        if (walk.matchName === "ADBE Vector Group") names.unshift(walk.name);
        walk = walk.parentProperty;
    }
    return names;
}

function _obPathExprFromProp(prop) {
    var layer = prop.propertyGroup(prop.propertyDepth);
    var expr = 'thisComp.layer("' + String(layer.name).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '")';
    var walk = prop;
    var parts = [];
    while (walk && walk.parentProperty) {
        if (walk.matchName !== "ADBE Root Vectors Group" && walk.matchName !== "ADBE Vectors Group" && walk.matchName !== "ADBE Vector Shape") {
            parts.unshift('.content("' + String(walk.name).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '")');
        }
        walk = walk.parentProperty;
    }
    return expr + parts.join("") + ".path";
}

function _obFindPathProp(group) {
    var i, child, found;
    if (!group || !group.numProperties) return null;
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        if (!child) continue;
        if (child.matchName === "ADBE Vector Shape" || child.matchName === "ADBE Mask Shape") return child;
        if (child.propertyType === PropertyType.INDEXED_GROUP || child.propertyType === PropertyType.NAMED_GROUP) {
            found = _obFindPathProp(child);
            if (found) return found;
        }
    }
    return null;
}

function _obSelectedPath(comp) {
    var props = comp.selectedProperties;
    var i, prop, layer, path;
    if (props) {
        for (i = 0; i < props.length; i++) {
            prop = props[i];
            if (!prop) continue;
            if (prop.matchName === "ADBE Vector Shape" || prop.matchName === "ADBE Mask Shape") return prop;
            path = _obFindPathProp(prop);
            if (path) return path;
        }
    }
    if (comp.selectedLayers.length === 1) {
        layer = comp.selectedLayers[0];
        if (layer instanceof ShapeLayer) return _obFindPathProp(layer.property("ADBE Root Vectors Group"));
    }
    return null;
}

function swissObjectCapturePath() {
    var comp = _obComp();
    var path;
    if (!comp) return _obFail("Open a composition");
    path = _obSelectedPath(comp);
    if (!path) return _obFail("Select a shape path");
    _OB_PATH = {
        layer: path.propertyGroup(path.propertyDepth).name,
        expr: _obPathExprFromProp(path),
        groups: _obGroupChain(path)
    };
    try { $.global._SK_OBJECT_PATH = _OB_PATH; } catch (eStore) {}
    return _obOk("Path ready");
}

function _obStoredPath() {
    if (_OB_PATH) return _OB_PATH;
    try { if ($.global._SK_OBJECT_PATH) return $.global._SK_OBJECT_PATH; } catch (eRead) {}
    return null;
}

function _obHeadShape(index, size) {
    var h = size * 0.3;
    var t, shape = { closed: false, vertices: null, inn: null, out: null, anchor: null, stroke: false, fill: false, cap: 2, join: 2 };
    if (index < 4) {
        if (index < 2) {
            t = h * 0.89;
            shape.vertices = [[-h, -t], [0, 0], [-h, t]];
        } else {
            t = h * 0.8;
            shape.vertices = [[-h, -t], [0, 0], [-h, t]];
            shape.inn = [[0, 0], [0, 0], [h * 0.345, -h * 0.656]];
            shape.out = [[h * 0.345, h * 0.656], [0, 0], [0, 0]];
        }
        shape.stroke = true;
        shape.join = (index % 2) === 0 ? 1 : 2;
        shape.cap = (index % 2) === 0 ? 3 : 2;
    } else if (index < 6) {
        t = h * 0.62;
        shape.closed = true;
        shape.fill = true;
        shape.anchor = [-h * 0.59, 0];
        if (index === 4) {
            shape.vertices = [[-h, -t], [-h * 0.5, -t], [0, 0], [-h * 0.5, t], [-h, t], [-h * 0.59, t * 0.33], [-h * 0.59, -t * 0.33]];
        } else {
            shape.vertices = [[0, -h * 0.047], [-h * 0.625, -h * 0.645], [-h, -h * 0.563], [-h * 0.59, -h * 0.137], [-h * 0.59, h * 0.137], [-h, h * 0.563], [-h * 0.625, h * 0.645], [0, h * 0.047]];
            shape.inn = [[0, 0], [0, 0], [h * 0.235, -h * 0.121], [0, 0], [0, 0], [h * 0.115, -h * 0.122], [-h * 0.258, 0], [0, 0]];
            shape.out = [[0, 0], [-h * 0.258, 0], [h * 0.115, h * 0.122], [0, 0], [0, 0], [h * 0.235, h * 0.121], [0, 0], [0, 0]];
        }
    } else if (index < 8) {
        t = h * 0.668;
        shape.closed = true;
        shape.stroke = true;
        shape.anchor = index === 6 ? [-h, 0] : [-h * 0.757, 0];
        shape.vertices = [[0, 0], [-h, -t], shape.anchor, [-h, t]];
        shape.join = index === 6 ? 1 : 2;
        shape.cap = index === 6 ? 1 : 2;
    } else if ((index % 2) === 0) {
        t = h * 0.578;
        shape.closed = true;
        shape.fill = true;
        shape.anchor = index === 8 ? [-h, 0] : [-h * 0.772, 0];
        shape.vertices = [[shape.anchor[0], 0], [-h, -t], [-h * 0.5, -t * 0.5], [0, 0], [-h * 0.5, t * 0.5], [-h, t]];
    } else {
        shape.closed = true;
        shape.fill = true;
        shape.anchor = index === 9 ? [-h, 0] : [-h * 0.716, 0];
        shape.vertices = [
            [shape.anchor[0], 0],
            [-h, -h * 0.495],
            [-h * 0.857, -h * 0.578],
            [-h * 0.428, -h * 0.33],
            [0, -h * 0.083],
            [0, h * 0.083],
            [-h * 0.428, h * 0.33],
            [-h * 0.857, h * 0.578],
            [-h, h * 0.495]
        ];
        shape.inn = [[0, 0], [0, 0], [-h * 0.0636, -h * 0.0367], [0, 0], [0, 0], [h * 0.0636, -h * 0.0367], [0, 0], [0, 0], [0, h * 0.0734]];
        shape.out = [[0, 0], [0, -h * 0.0734], [0, 0], [0, 0], [h * 0.0636, h * 0.0367], [0, 0], [0, 0], [-h * 0.0636, h * 0.0367], [0, 0]];
    }
    return shape;
}

function _obCreateArrow(comp, spec) {
    var size = _obNum(spec.size, 300);
    var index = parseInt(spec.index, 10);
    var color = _obRgb(spec.fillColor, [0.9, 0.2, 0.2]);
    var usePath = !!spec.usePath;
    var pathInfo = usePath ? _obStoredPath() : null;
    var id = usePath ? _OB_ARROW_PATH_ID : _OB_ARROW_ID;
    var layer, fx, root, line, contents, pathGroup, stroke, trim, head, headContents, headPath, headStroke, headFill;
    var half = size / 2;
    var endX = half;
    var headSpec, progress;
    if (isNaN(index) || index < 0 || index > 11) throw new Error("Unknown arrow");
    if (usePath && !pathInfo) throw new Error("Select a shape path, then Apply Path");
    layer = comp.layers.addShape();
    layer.name = "Arrow";
    _obSelectOnly(comp, layer);
    layer.applyPreset(_obPreset(usePath ? "arrow-control-path.ffx" : "arrow-control.ffx"));
    fx = _obFindArrow(layer, id);
    if (!fx) throw new Error("Could not add Arrow Control");
    try { fx.name = "Arrow Control"; } catch (eName) {}
    fx = _obFindArrow(layer, id);
    try { fx.property(usePath ? "Pseudo/" + id + "-0008" : "Pseudo/" + id + "-0012").setValue([color[0], color[1], color[2], 1]); } catch (eCol) {}
    layer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);
    root = layer.property("ADBE Root Vectors Group");
    line = root.addProperty("ADBE Vector Group");
    line.name = "Arrow-Line";
    contents = line.property("ADBE Vectors Group");
    pathGroup = contents.addProperty("ADBE Vector Shape - Group");
    pathGroup.name = "Path 1";
    headSpec = _obHeadShape(index, size);
    if (headSpec.anchor) endX = half + headSpec.anchor[0];
    if (usePath) {
        pathGroup.property("ADBE Vector Shape").expression = _obPathExpr(pathInfo);
    } else {
        pathGroup.property("ADBE Vector Shape").setValue(_obShapeValue(false, [[-half, 0], [endX, 0]]));
        try { fx.property("Pseudo/" + id + "-0002").setValue([comp.width / 2 - half, comp.height / 2]); } catch (eS) {}
        try { fx.property("Pseudo/" + id + "-0003").setValue([comp.width / 2 + half, comp.height / 2]); } catch (eE) {}
        pathGroup.property("ADBE Vector Shape").expression = 'var ctr = [thisComp.width/2, thisComp.height/2]; var s = ' + _obCtrl(id, "0002") + ' - ctr; var e = ' + _obCtrl(id, "0003") + ' - ctr; createPath([s, e], [], [], false);';
    }
    stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").setValue(color);
    stroke.property("ADBE Vector Stroke Color").expression = _obCtrl(id, usePath ? "0008" : "0012");
    stroke.property("ADBE Vector Stroke Width").expression = _obCtrl(id, usePath ? "0011" : "0015");
    stroke.property("ADBE Vector Stroke Line Cap").setValue((index % 2) === 0 ? 1 : 2);
    trim = contents.addProperty("ADBE Vector Filter - Trim");
    trim.name = "Trim Paths 1";
    trim.property("ADBE Vector Trim Start").expression = _obTrimExpr(id, usePath ? "0002" : "0006", usePath ? "0003" : "0007", usePath ? "0004" : "0008", usePath ? "0005" : "0009", "start");
    trim.property("ADBE Vector Trim End").expression = _obTrimExpr(id, usePath ? "0002" : "0006", usePath ? "0003" : "0007", usePath ? "0004" : "0008", usePath ? "0005" : "0009", "end");
    trim.property("ADBE Vector Trim Offset").expression = _obTrimExpr(id, usePath ? "0002" : "0006", usePath ? "0003" : "0007", usePath ? "0004" : "0008", usePath ? "0005" : "0009", "offset");
    head = root.addProperty("ADBE Vector Group");
    head.name = "Arrow-Head";
    headContents = head.property("ADBE Vectors Group");
    progress = _obHeadProgress(id, usePath ? "0004" : "0008", usePath ? "0010" : "0014", usePath ? "0005" : "0009");
    head.property("ADBE Vector Transform Group").property("ADBE Vector Position").expression = progress + "\npathLayer.pointOnPath(finalProgressPercent / 100);";
    head.property("ADBE Vector Transform Group").property("ADBE Vector Rotation").expression = progress + "\nvar finalProgress = finalProgressPercent / 100;\nvar safeProgress = Math.max(0.001, Math.min(0.999, finalProgress));\nvar pathTan = pathLayer.tangentOnPath(safeProgress);\nvalue + radiansToDegrees(Math.atan2(pathTan[1], pathTan[0]));";
    head.property("ADBE Vector Transform Group").property("ADBE Vector Scale").expression = "s = " + _obCtrl(id, usePath ? "0009" : "0013") + "; [s, s];";
    if (headSpec.anchor) head.property("ADBE Vector Transform Group").property("ADBE Vector Anchor").setValue(headSpec.anchor);
    headPath = headContents.addProperty("ADBE Vector Shape - Group");
    headPath.property("ADBE Vector Shape").setValue(_obShapeValue(headSpec.closed, headSpec.vertices, headSpec.inn, headSpec.out));
    if (headSpec.stroke) {
        headStroke = headContents.addProperty("ADBE Vector Graphic - Stroke");
        headStroke.property("ADBE Vector Stroke Color").setValue(color);
        headStroke.property("ADBE Vector Stroke Color").expression = _obCtrl(id, usePath ? "0008" : "0012");
        headStroke.property("ADBE Vector Stroke Width").setValue(size * 0.08);
        headStroke.property("ADBE Vector Stroke Line Join").setValue(headSpec.join);
        headStroke.property("ADBE Vector Stroke Line Cap").setValue(headSpec.cap);
    }
    if (headSpec.fill) {
        headFill = headContents.addProperty("ADBE Vector Graphic - Fill");
        headFill.property("ADBE Vector Fill Color").setValue(color);
        headFill.property("ADBE Vector Fill Color").expression = _obCtrl(id, usePath ? "0008" : "0012");
    }
    try { head.moveTo(head.propertyIndex - 1); } catch (eMove) {}
    try { fx.property(usePath ? "Pseudo/" + id + "-0011" : "Pseudo/" + id + "-0015").setValue(size / 15); } catch (eW) {}
    if (usePath) {
        _OB_PATH = null;
        try { $.global._SK_OBJECT_PATH = null; } catch (eClear) {}
    }
    layer.selected = true;
    return layer;
}

function swissCreateObject(raw) {
    var spec = _obParse(raw);
    var comp = _obComp();
    var kind = String(spec.kind || "");
    var name = String(spec.name || "");
    var layer = null;
    if (!comp) return _obFail("Open a composition");
    app.beginUndoGroup("Create " + (kind === "arrow" ? "Arrow" : name));
    try {
        if (kind === "rect") layer = _obCreateRect(comp, name, spec);
        else if (kind === "poly") layer = _obCreatePoly(comp, name, spec);
        else if (kind === "star") layer = _obCreateStar(comp, name, spec);
        else if (kind === "line") layer = _obCreateLine(comp, name, spec);
        else if (kind === "arrow") layer = _obCreateArrow(comp, spec);
        else throw new Error("Unknown object");
        _obSelectOnly(comp, layer);
    } catch (eRun) {
        app.endUndoGroup();
        return _obFail(_obMsg(eRun));
    }
    app.endUndoGroup();
    return _obOk("Created " + layer.name);
}

function _obCopyFile(src, dest) {
    if (!src || !src.exists || !dest) return false;
    try {
        if (src.copy(dest.fsName)) return true;
    } catch (eCopy) {}
    return _obWriteFile(dest, _obReadFile(src));
}

function _obUserRoot() {
    var root = new Folder(Folder.userData.fsName + "/ZwissKnife");
    if (!root.exists) root.create();
    return root;
}

function _obSamePath(a, b) {
    return String(a || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase() ===
        String(b || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function _obSafeId(value) {
    var id = String(value || "").replace(/[^A-Za-z0-9._-]/g, "");
    if (!id) id = String(new Date().getTime());
    return id.slice(0, 80);
}

function _obLibraryReadmeText() {
    return "ZwissKnife library\n" +
        "==================\n\n" +
        "Custom extras live here, outside the panel.\n" +
        "Copy this whole folder to keep them. After a reinstall, put it back:\n\n" +
        "  Mac:     ~/Library/Application Support/ZwissKnife/library\n" +
        "  Windows: %APPDATA%\\ZwissKnife\\library\n\n" +
        "  shapes/   one .json file per shape from Create New Object → My Shapes\n\n" +
        "You can also drop the JSON files onto My Shapes.\n" +
        "The panel reads this folder every time you open that tab.\n\n" +
        "If you put JSON in this folder next to the panel, My Shapes copies\n" +
        "it into Application Support on the next open.\n";
}

function _obEnsureLibraryReadme(lib) {
    var file = new File(lib.fsName + "/README.txt");
    if (file.exists) return;
    _obWriteFile(file, _obLibraryReadmeText());
}

function _obLooksLikeShape(data) {
    if (!data || typeof data !== "object") return false;
    if (data.contents && typeof data.contents === "object") return true;
    if (data.shape && data.shape.contents && typeof data.shape.contents === "object") return true;
    return false;
}

function _obNormalizeShape(data, fallbackId, fallbackName) {
    var src = (data && data.shape && data.shape.contents) ? data.shape : data;
    var contents = src && src.contents;
    var id = _obSafeId((src && src.id) || (data && data.id) || fallbackId);
    var name = String((src && src.name) || (data && data.name) || fallbackName || "Shape");
    var preview = String((src && src.preview) || (data && data.preview) || "");
    if (preview.indexOf("<script") >= 0) preview = "";
    if ((!preview || preview.indexOf("<svg") !== 0) && contents) preview = _obPreviewSvg(contents);
    return { id: id, name: name, contents: contents, preview: preview };
}

function _obUniqueShapeFile(dir, id) {
    var file = new File(dir.fsName + "/" + id + ".json");
    var n = 2;
    while (file.exists) {
        file = new File(dir.fsName + "/" + id + "-" + n + ".json");
        n++;
    }
    return file;
}

function _obAdoptShape(data, fallbackId, fallbackName, overwrite) {
    var item, dir, file;
    if (!_obLooksLikeShape(data) || !data) return null;
    item = _obNormalizeShape(data, fallbackId, fallbackName);
    if (!item.contents) return null;
    dir = _obShapeDir();
    file = new File(dir.fsName + "/" + item.id + ".json");
    if (file.exists && !overwrite) return "had";
    if (file.exists && overwrite === "unique") {
        file = _obUniqueShapeFile(dir, item.id);
        item.id = file.name.replace(/\.json$/i, "");
    }
    if (!_obWriteShapeRecord(file, item.id, item.name, item.contents, item.preview)) return null;
    return "new";
}

function _obCollectJson(path, out) {
    var folder = new Folder(path);
    var file = new File(path);
    var kids, i, name;
    if (folder && folder.exists) {
        try {
            kids = folder.getFiles() || [];
        } catch (eKids) {
            kids = [];
        }
        for (i = 0; i < kids.length; i++) {
            name = String(kids[i].name || "");
            if (name === "." || name === "..") continue;
            if (kids[i] instanceof Folder) {
                if (name === "shapes" || name === "library" || name === "custom-shapes") {
                    _obCollectJson(kids[i].fsName, out);
                }
            } else if (/\.json$/i.test(name) && name !== "index.json") {
                out.push(kids[i]);
            }
        }
        return;
    }
    if (file && file.exists && /\.json$/i.test(String(file.name || ""))) out.push(file);
}

function _obIngestFiles(files) {
    var added = 0;
    var i, src, data, name, result;
    for (i = 0; i < files.length; i++) {
        src = files[i];
        if (!src || !src.exists) continue;
        name = String(src.name || "").replace(/\.json$/i, "");
        data = _obParse(_obReadFile(src));
        result = _obAdoptShape(data, name, name, false);
        if (result === "new") added++;
    }
    return added;
}

function _obIngestPath(path) {
    var found = [];
    if (!path) return 0;
    if (_obSamePath(path, _obShapeDir().fsName) || _obSamePath(path, _obLibraryDir().fsName)) return 0;
    _obCollectJson(path, found);
    return _obIngestFiles(found);
}

function _obIngestLoose(lib, dir) {
    var files, i, src, dest, data;
    try { files = lib.getFiles("*.json") || []; } catch (eLoose) { files = []; }
    for (i = 0; i < files.length; i++) {
        src = files[i];
        data = _obParse(_obReadFile(src));
        if (!_obLooksLikeShape(data)) continue;
        dest = new File(dir.fsName + "/" + src.name);
        if (!dest.exists) _obCopyFile(src, dest);
        if (dest.exists) src.remove();
    }
}

function _obMigrateOldShapes(dir) {
    var roots = [
        new Folder(Folder.userData.fsName + "/ZwissKnife/custom-shapes")
    ];
    var r, files, i, src, dest;
    for (r = 0; r < roots.length; r++) {
        if (!roots[r].exists) continue;
        files = roots[r].getFiles("*.json") || [];
        for (i = 0; i < files.length; i++) {
            src = files[i];
            dest = new File(dir.fsName + "/" + src.name);
            if (!dest.exists) _obCopyFile(src, dest);
        }
    }
}

function _obLibraryDir() {
    var lib = new Folder(_obUserRoot().fsName + "/library");
    if (!lib.exists) lib.create();
    _obEnsureLibraryReadme(lib);
    return lib;
}

function _obShapeDir() {
    var lib = _obLibraryDir();
    var dir = new Folder(lib.fsName + "/shapes");
    if (!dir.exists) dir.create();
    _obMigrateOldShapes(dir);
    _obIngestLoose(lib, dir);
    return dir;
}

function _obShapeFileById(id) {
    var want = _obSafeId(id);
    var dir = _obShapeDir();
    var exact = new File(dir.fsName + "/" + want + ".json");
    var files, i, data, stem;
    if (exact.exists) return exact;
    files = dir.getFiles("*.json") || [];
    for (i = 0; i < files.length; i++) {
        stem = String(files[i].name || "").replace(/\.json$/i, "");
        if (stem === want || stem === String(id || "")) return files[i];
        data = _obParse(_obReadFile(files[i]));
        if (data && String(data.id) === String(id || "")) return files[i];
    }
    return exact;
}

function _obWriteShapeRecord(file, id, name, dump, preview) {
    return _obWriteFile(file, "{\"id\":" + _obEnc(id) +
        ",\"name\":" + _obEnc(name || "Shape") +
        ",\"preview\":" + _obEnc(preview || "") +
        ",\"contents\":{" + _obDumpJson(dump) + "}}");
}

function _obJsonValue(value) {
    var i, parts;
    if (value === null || typeof value === "undefined") return "null";
    if (typeof value === "number") return isFinite(value) ? String(value) : "0";
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value === "string") return _obEnc(value);
    if (value instanceof Array || (typeof value === "object" && typeof value.length === "number" && typeof value.vertices === "undefined")) {
        parts = [];
        for (i = 0; i < value.length; i++) parts.push(_obJsonValue(value[i]));
        return "[" + parts.join(",") + "]";
    }
    return "null";
}

function _obDumpProp(prop) {
    var item = { match: String(prop.matchName || ""), name: String(prop.name || ""), children: null, value: null, shape: null, expression: "" };
    var i, child;
    try {
        if (prop.expressionEnabled && prop.expression) item.expression = String(prop.expression);
    } catch (eExpr) {}
    if (prop.propertyType === PropertyType.PROPERTY) {
        try {
            if (prop.propertyValueType === PropertyValueType.SHAPE) {
                item.shape = prop.value;
            } else if (prop.propertyValueType !== PropertyValueType.NO_VALUE && prop.propertyValueType !== PropertyValueType.CUSTOM_VALUE) {
                item.value = prop.value;
            }
        } catch (eVal) {}
        return item;
    }
    item.children = [];
    try {
        for (i = 1; i <= prop.numProperties; i++) {
            child = prop.property(i);
            if (child) item.children.push(_obDumpProp(child));
        }
    } catch (eKids) {}
    return item;
}

function _obDumpJson(item) {
    var parts = [];
    var i;
    parts.push("\"match\":" + _obEnc(item.match));
    parts.push("\"name\":" + _obEnc(item.name));
    if (item.expression) parts.push("\"expression\":" + _obEnc(item.expression));
    if (item.shape) {
        parts.push("\"shape\":{\"closed\":" + (item.shape.closed ? "true" : "false") +
            ",\"vertices\":" + _obJsonValue(item.shape.vertices) +
            ",\"inTangents\":" + _obJsonValue(item.shape.inTangents) +
            ",\"outTangents\":" + _obJsonValue(item.shape.outTangents) + "}");
    } else if (item.value !== null && typeof item.value !== "undefined") {
        parts.push("\"value\":" + _obJsonValue(item.value));
    }
    if (item.children) {
        var kids = [];
        for (i = 0; i < item.children.length; i++) kids.push("{" + _obDumpJson(item.children[i]) + "}");
        parts.push("\"children\":[" + kids.join(",") + "]");
    }
    return parts.join(",");
}

function _obFindChild(parent, match, name) {
    var i, child, fallback = null;
    if (!parent || !parent.numProperties) return null;
    for (i = 1; i <= parent.numProperties; i++) {
        child = parent.property(i);
        if (!child || child.matchName !== match) continue;
        if (child.name === name) return child;
        if (!fallback) fallback = child;
    }
    return fallback;
}

function _obApplyDump(parent, item) {
    var prop = _obFindChild(parent, item.match, item.name);
    var i, shape;
    if (!prop) {
        try { prop = parent.addProperty(item.match); } catch (eAdd) { prop = null; }
    }
    if (!prop) return;
    try { if (item.name) prop.name = item.name; } catch (eName) {}
    if (item.children) {
        for (i = 0; i < item.children.length; i++) _obApplyDump(prop, item.children[i]);
    }
    if (item.shape) {
        try {
            shape = new Shape();
            shape.vertices = item.shape.vertices;
            shape.inTangents = item.shape.inTangents;
            shape.outTangents = item.shape.outTangents;
            shape.closed = !!item.shape.closed;
            prop.setValue(shape);
        } catch (eShape) {}
    } else if (typeof item.value !== "undefined" && item.value !== null) {
        try { prop.setValue(item.value); } catch (eSet) {}
    }
    if (item.expression) {
        try { prop.expression = item.expression; } catch (eEx) {}
    }
}

function _obReadFile(file) {
    var text = "";
    if (!file || !file.exists) return "";
    file.encoding = "UTF-8";
    if (!file.open("r")) return "";
    text = file.read();
    file.close();
    return text;
}

function _obWriteFile(file, text) {
    file.encoding = "UTF-8";
    if (!file.open("w")) return false;
    file.write(text);
    file.close();
    return true;
}

function _obShapeFiles() {
    var dir = _obShapeDir();
    var files = dir.getFiles("*.json");
    return files || [];
}

function _obFindMatchItem(item, match) {
    var i, kids;
    kids = item && item.children;
    if (!kids) return null;
    for (i = 0; i < kids.length; i++) if (kids[i] && kids[i].match === match) return kids[i];
    return null;
}

function _obItemVal(item, match, fallback) {
    var child = _obFindMatchItem(item, match);
    if (!child || child.value === null || typeof child.value === "undefined") return fallback;
    return child.value;
}

function _obCssRgb(value) {
    var r, g, b;
    if (!value || value.length < 3) return "";
    r = Math.round(Math.max(0, Math.min(1, Number(value[0]))) * 255);
    g = Math.round(Math.max(0, Math.min(1, Number(value[1]))) * 255);
    b = Math.round(Math.max(0, Math.min(1, Number(value[2]))) * 255);
    return "rgb(" + r + "," + g + "," + b + ")";
}

function _obMtxMul(a, b) {
    return [
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5]
    ];
}

function _obMtxPt(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function _obMtxIdent() {
    return [1, 0, 0, 1, 0, 0];
}

function _obMtxScale(m) {
    return Math.sqrt(m[0] * m[0] + m[1] * m[1]);
}

function _obGroupMtx(group, parent) {
    var tr = _obFindMatchItem(group, "ADBE Vector Transform Group");
    var pos, sc, rot, anc, c, s, sx, sy, m;
    if (!tr) return parent;
    pos = _obItemVal(tr, "ADBE Vector Position", [0, 0]);
    sc = _obItemVal(tr, "ADBE Vector Scale", [100, 100]);
    rot = Number(_obItemVal(tr, "ADBE Vector Rotation", 0)) * Math.PI / 180;
    anc = _obItemVal(tr, "ADBE Vector Anchor", [0, 0]);
    c = Math.cos(rot);
    s = Math.sin(rot);
    sx = Number(sc[0]) / 100;
    sy = Number(sc[1]) / 100;
    m = [1, 0, 0, 1, -Number(anc[0]), -Number(anc[1])];
    m = _obMtxMul([sx, 0, 0, sy, 0, 0], m);
    m = _obMtxMul([c, s, -s, c, 0, 0], m);
    m = _obMtxMul([1, 0, 0, 1, Number(pos[0]), Number(pos[1])], m);
    return _obMtxMul(parent, m);
}

function _obN(n) {
    return (Math.round(Number(n) * 100) / 100).toFixed(2);
}

function _obLineCap(value) {
    value = parseInt(value, 10);
    if (value === 1) return "butt";
    if (value === 3) return "square";
    return "round";
}

function _obLineJoin(value) {
    value = parseInt(value, 10);
    if (value === 1) return "miter";
    if (value === 3) return "bevel";
    return "round";
}

function _obPathD(shape, m) {
    var verts = shape && shape.vertices;
    var inn = (shape && shape.inTangents) || [];
    var out = (shape && shape.outTangents) || [];
    var closed = !!(shape && shape.closed);
    var d = "";
    var pts = [];
    var i, j, n, p, c1, c2, t, last;
    if (!verts || !verts.length) return { d: "", pts: pts };
    function pt(idx) {
        return _obMtxPt(m, Number(verts[idx][0]), Number(verts[idx][1]));
    }
    function tan(idx, list) {
        t = (idx < list.length && list[idx]) ? list[idx] : [0, 0];
        return _obMtxPt(m, Number(verts[idx][0]) + Number(t[0]), Number(verts[idx][1]) + Number(t[1]));
    }
    p = pt(0);
    d = "M" + _obN(p[0]) + " " + _obN(p[1]);
    pts.push(p);
    n = verts.length;
    last = closed ? n : n - 1;
    for (i = 0; i < last; i++) {
        j = (i + 1) % n;
        c1 = tan(i, out);
        c2 = tan(j, inn);
        p = pt(j);
        d += "C" + _obN(c1[0]) + " " + _obN(c1[1]) + " " + _obN(c2[0]) + " " + _obN(c2[1]) + " " + _obN(p[0]) + " " + _obN(p[1]);
        pts.push(c1);
        pts.push(c2);
        pts.push(p);
    }
    if (closed) d += "Z";
    return { d: d, pts: pts };
}

function _obEllipseD(item, m) {
    var size = _obItemVal(item, "ADBE Vector Ellipse Size", [100, 100]);
    var pos = _obItemVal(item, "ADBE Vector Ellipse Position", [0, 0]);
    var rx = Number(size[0]) / 2;
    var ry = Number(size[1]) / 2;
    var cx = Number(pos[0]);
    var cy = Number(pos[1]);
    var k = 0.55228475;
    var local = [
        [cx + rx, cy], [cx + rx, cy + ry * k], [cx + rx * k, cy + ry], [cx, cy + ry],
        [cx - rx * k, cy + ry], [cx - rx, cy + ry * k], [cx - rx, cy],
        [cx - rx, cy - ry * k], [cx - rx * k, cy - ry], [cx, cy - ry],
        [cx + rx * k, cy - ry], [cx + rx, cy - ry * k], [cx + rx, cy]
    ];
    var pts = [];
    var d, i, p;
    for (i = 0; i < local.length; i++) pts.push(_obMtxPt(m, local[i][0], local[i][1]));
    p = pts[0];
    d = "M" + _obN(p[0]) + " " + _obN(p[1]);
    for (i = 1; i + 2 < pts.length; i += 3) {
        d += "C" + _obN(pts[i][0]) + " " + _obN(pts[i][1]) + " " + _obN(pts[i + 1][0]) + " " + _obN(pts[i + 1][1]) + " " + _obN(pts[i + 2][0]) + " " + _obN(pts[i + 2][1]);
    }
    return { d: d + "Z", pts: pts };
}

function _obRectD(item, m) {
    var size = _obItemVal(item, "ADBE Vector Rect Size", [100, 100]);
    var pos = _obItemVal(item, "ADBE Vector Rect Position", [0, 0]);
    var w = Number(size[0]);
    var h = Number(size[1]);
    var cx = Number(pos[0]);
    var cy = Number(pos[1]);
    var local = [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
    var pts = [];
    var i, d, p;
    for (i = 0; i < local.length; i++) pts.push(_obMtxPt(m, local[i][0], local[i][1]));
    p = pts[0];
    d = "M" + _obN(p[0]) + " " + _obN(p[1]);
    for (i = 1; i < pts.length; i++) d += "L" + _obN(pts[i][0]) + " " + _obN(pts[i][1]);
    return { d: d + "Z", pts: pts };
}

function _obStarD(item, m) {
    var type = parseInt(_obItemVal(item, "ADBE Vector Star Type", 2), 10);
    var points = Math.max(3, parseInt(_obItemVal(item, "ADBE Vector Star Points", 5), 10) || 5);
    var pos = _obItemVal(item, "ADBE Vector Star Position", [0, 0]);
    var rot = Number(_obItemVal(item, "ADBE Vector Star Rotation", 0)) * Math.PI / 180;
    var outer = Number(_obItemVal(item, "ADBE Vector Star Outer Radius", 50));
    var inner = Number(_obItemVal(item, "ADBE Vector Star Inner Radius", 25));
    var pts = [];
    var i, n, ang, r, p, d;
    n = (type === 1) ? points : points * 2;
    for (i = 0; i < n; i++) {
        r = (type === 1 || i % 2 === 0) ? outer : inner;
        ang = rot - Math.PI / 2 + i * Math.PI * 2 / n;
        pts.push(_obMtxPt(m, Number(pos[0]) + Math.cos(ang) * r, Number(pos[1]) + Math.sin(ang) * r));
    }
    if (!pts.length) return { d: "", pts: pts };
    p = pts[0];
    d = "M" + _obN(p[0]) + " " + _obN(p[1]);
    for (i = 1; i < pts.length; i++) d += "L" + _obN(pts[i][0]) + " " + _obN(pts[i][1]);
    return { d: d + "Z", pts: pts };
}

function _obCollectPreview(item, mtx, fills, strokes) {
    var kids, i, kid, match, shapes, fill, stroke, width, cap, join, scale, path, contents;
    if (!item) return;
    match = item.match;
    if (match === "ADBE Vector Group") {
        contents = _obFindMatchItem(item, "ADBE Vectors Group");
        _obCollectPreview(contents, _obGroupMtx(item, mtx), fills, strokes);
        return;
    }
    kids = item.children || [];
    shapes = [];
    fill = "";
    stroke = "";
    width = 2;
    cap = "round";
    join = "round";
    scale = _obMtxScale(mtx);
    for (i = 0; i < kids.length; i++) {
        kid = kids[i];
        match = kid && kid.match;
        if (match === "ADBE Vector Group") {
            _obCollectPreview(kid, mtx, fills, strokes);
        } else if (match === "ADBE Vector Shape - Group") {
            path = _obFindMatchItem(kid, "ADBE Vector Shape");
            if (path && path.shape) shapes.push(_obPathD(path.shape, mtx));
        } else if (match === "ADBE Vector Shape - Ellipse") {
            shapes.push(_obEllipseD(kid, mtx));
        } else if (match === "ADBE Vector Shape - Rect") {
            shapes.push(_obRectD(kid, mtx));
        } else if (match === "ADBE Vector Shape - Star") {
            shapes.push(_obStarD(kid, mtx));
        } else if (match === "ADBE Vector Graphic - Fill") {
            fill = _obCssRgb(_obItemVal(kid, "ADBE Vector Fill Color", null));
        } else if (match === "ADBE Vector Graphic - Stroke") {
            stroke = _obCssRgb(_obItemVal(kid, "ADBE Vector Stroke Color", null));
            width = Number(_obItemVal(kid, "ADBE Vector Stroke Width", 2));
            cap = _obLineCap(_obItemVal(kid, "ADBE Vector Stroke Line Cap", 2));
            join = _obLineJoin(_obItemVal(kid, "ADBE Vector Stroke Line Join", 2));
        }
    }
    for (i = 0; i < shapes.length; i++) {
        if (!shapes[i] || !shapes[i].d) continue;
        if (fill) fills.push({ d: shapes[i].d, pts: shapes[i].pts, color: fill });
        if (stroke) strokes.push({ d: shapes[i].d, pts: shapes[i].pts, color: stroke, width: Math.max(0.6, width * scale), cap: cap, join: join });
        if (!fill && !stroke) strokes.push({ d: shapes[i].d, pts: shapes[i].pts, color: "#ececec", width: Math.max(0.8, 2 * scale), cap: "round", join: "round" });
    }
}

function _obPreviewSvg(contents) {
    var fills = [];
    var strokes = [];
    var xs = [];
    var ys = [];
    var i, j, pad, minX, minY, maxX, maxY, w, h, size, svg, item;
    _obCollectPreview(contents, _obMtxIdent(), fills, strokes);
    function take(pts, extra) {
        for (j = 0; j < pts.length; j++) {
            xs.push(pts[j][0] - extra);
            xs.push(pts[j][0] + extra);
            ys.push(pts[j][1] - extra);
            ys.push(pts[j][1] + extra);
        }
    }
    for (i = 0; i < fills.length; i++) take(fills[i].pts, 0);
    for (i = 0; i < strokes.length; i++) take(strokes[i].pts, strokes[i].width / 2);
    if (!xs.length) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect x="8" y="8" width="20" height="20" rx="3" fill="none" stroke="#8d8d8d" stroke-width="1.5"/></svg>';
    minX = Math.min.apply(null, xs);
    minY = Math.min.apply(null, ys);
    maxX = Math.max.apply(null, xs);
    maxY = Math.max.apply(null, ys);
    w = Math.max(1, maxX - minX);
    h = Math.max(1, maxY - minY);
    size = Math.max(w, h);
    pad = size * 0.16;
    minX -= (size - w) / 2 + pad;
    minY -= (size - h) / 2 + pad;
    size += pad * 2;
    svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + _obN(minX) + " " + _obN(minY) + " " + _obN(size) + " " + _obN(size) + '">';
    for (i = 0; i < fills.length; i++) {
        item = fills[i];
        svg += '<path d="' + item.d + '" fill="' + item.color + '" stroke="none"/>';
    }
    for (i = 0; i < strokes.length; i++) {
        item = strokes[i];
        svg += '<path d="' + item.d + '" fill="none" stroke="' + item.color + '" stroke-width="' + _obN(item.width) + '" stroke-linecap="' + item.cap + '" stroke-linejoin="' + item.join + '"/>';
    }
    return svg + "</svg>";
}

function swissObjectListShapes() {
    var comp = _obComp();
    var parts = [];
    var i, layer;
    if (!comp) return _obFail("Open a composition");
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer instanceof ShapeLayer) {
            parts.push("{\"index\":" + i + ",\"name\":" + _obEnc(layer.name) + ",\"selected\":" + (layer.selected ? "true" : "false") + "}");
        }
    }
    return "{\"ok\":true,\"layers\":[" + parts.join(",") + "]}";
}

function swissObjectSaveShapes(raw) {
    var spec = _obParse(raw);
    var comp = _obComp();
    var indexes = spec.indexes || [];
    var saved = 0;
    var i, layer, dump, file, id;
    if (!comp) return _obFail("Open a composition");
    if (!indexes.length) {
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).selected && comp.layer(i) instanceof ShapeLayer) indexes.push(i);
        }
    }
    if (!indexes.length) return _obFail("Select a shape layer");
    for (i = 0; i < indexes.length; i++) {
        layer = comp.layer(parseInt(indexes[i], 10));
        if (!layer || !(layer instanceof ShapeLayer)) continue;
        dump = _obDumpProp(layer.property("ADBE Root Vectors Group"));
        id = _obSafeId(String(new Date().getTime()) + "-" + i);
        file = new File(_obShapeDir().fsName + "/" + id + ".json");
        if (_obWriteShapeRecord(file, id, layer.name, dump, _obPreviewSvg(dump))) saved++;
    }
    if (!saved) return _obFail("Could not save the shape");
    return _obOk(saved === 1 ? "Shape added" : ("Added " + saved + " shapes"));
}

function swissObjectSavedShapes(raw) {
    var spec = _obParse(raw);
    var files, parts, i, data, preview, item, stem;
    _obShapeDir();
    if (spec && spec.extra) _obIngestPath(spec.extra);
    files = _obShapeFiles();
    parts = [];
    for (i = 0; i < files.length; i++) {
        try {
            if (files[i].name === "index.json") continue;
            data = _obParse(_obReadFile(files[i]));
            if (!_obLooksLikeShape(data)) continue;
            stem = String(files[i].name || "").replace(/\.json$/i, "");
            item = _obNormalizeShape(data, stem, stem);
            preview = item.preview || "";
            if ((!data.id || data.id !== item.id || !data.preview || data.preview !== preview) && item.contents) {
                _obWriteShapeRecord(files[i], item.id, item.name, item.contents, preview);
            }
            parts.push("{\"id\":" + _obEnc(item.id) + ",\"name\":" + _obEnc(item.name) + ",\"preview\":" + _obEnc(preview) + "}");
        } catch (eRead) {}
    }
    return "{\"ok\":true,\"shapes\":[" + parts.join(",") + "]}";
}

function swissObjectInsertShape(raw) {
    var spec = _obParse(raw);
    var comp = _obComp();
    var file, data, layer;
    if (!comp) return _obFail("Open a composition");
    file = _obShapeFileById(spec.id);
    data = _obNormalizeShape(_obParse(_obReadFile(file)), spec.id, "Shape");
    if (!data || !data.contents) return _obFail("Shape file missing");
    app.beginUndoGroup("Create " + (data.name || "Shape"));
    try {
        layer = comp.layers.addShape();
        layer.name = data.name || "Shape";
        _obApplyDump(layer, data.contents);
        layer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);
        _obSelectOnly(comp, layer);
    } catch (eRun) {
        app.endUndoGroup();
        return _obFail(_obMsg(eRun));
    }
    app.endUndoGroup();
    return _obOk("Created " + layer.name);
}

function swissObjectDeleteShape(raw) {
    var spec = _obParse(raw);
    var file = _obShapeFileById(spec.id);
    if (file.exists) file.remove();
    return _obOk("Removed");
}

function swissObjectImportShapes(raw) {
    var spec = _obParse(raw);
    var added = 0;
    var seen = 0;
    var had = 0;
    var i, data, name, result, found, texts, paths;
    paths = spec.paths || [];
    texts = spec.texts || [];
    found = [];
    for (i = 0; i < paths.length; i++) _obCollectJson(String(paths[i] || ""), found);
    for (i = 0; i < found.length; i++) {
        name = String(found[i].name || "").replace(/\.json$/i, "");
        data = _obParse(_obReadFile(found[i]));
        if (!_obLooksLikeShape(data)) continue;
        seen++;
        result = _obAdoptShape(data, name, name, false);
        if (result === "new") added++;
        else if (result === "had") had++;
    }
    for (i = 0; i < texts.length; i++) {
        name = String((texts[i] && texts[i].name) || "Shape").replace(/\.json$/i, "");
        data = _obParse((texts[i] && texts[i].text) || texts[i]);
        if (!_obLooksLikeShape(data)) continue;
        seen++;
        result = _obAdoptShape(data, name, name, false);
        if (result === "new") added++;
        else if (result === "had") had++;
    }
    if (!seen) return _obFail("Drop ZwissKnife shape JSON files");
    if (!added && had) return _obOk("Already in library");
    if (!added) return _obFail("Could not add the files");
    return _obOk(added === 1 ? "Shape added" : ("Added " + added + " shapes"));
}

function swissObjectRevealLibrary() {
    var dir = _obLibraryDir();
    var path, cmd;
    _obShapeDir();
    path = dir.fsName;
    try {
        if (Folder.fs === "Windows") cmd = 'explorer "' + path.replace(/\//g, "\\") + '"';
        else cmd = 'open "' + String(path).replace(/"/g, '\\"') + '"';
        system.callSystem(cmd);
    } catch (eOpen) {}
    return '{"ok":true,"message":' + _obEnc("Library folder") + ',"path":' + _obEnc(path) + "}";
}

var _OB_PATH_ARROW = "SK Path Arrow";

function _obEscExpr(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function _obIsPathArrow(layer) {
    try { return String(layer.comment || "").indexOf(_OB_PATH_ARROW) === 0; } catch (e) { return false; }
}

function _obUniqueLayerName(comp, base) {
    var name = base;
    var n = 2;
    var i, taken;
    while (true) {
        taken = false;
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).name === name) { taken = true; break; }
        }
        if (!taken) return name;
        name = base + " " + n;
        n++;
    }
}

function _obLayerByName(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === name) return comp.layer(i);
    }
    return null;
}

function _obContentsOfPath(path) {
    var group = path;
    while (group && group.matchName !== "ADBE Vectors Group") group = group.parentProperty;
    return group;
}

function _obFindMatch(group, match) {
    var i, child;
    if (!group || !group.numProperties) return null;
    for (i = 1; i <= group.numProperties; i++) {
        child = group.property(i);
        if (child && child.matchName === match) return child;
    }
    return null;
}

function _obPathByChain(layer, chain) {
    var walk = layer.property("ADBE Root Vectors Group");
    var i;
    for (i = 0; i < chain.length; i++) {
        if (!walk) return null;
        walk = walk.property(chain[i]);
        if (walk && walk.matchName === "ADBE Vector Group") walk = walk.property("ADBE Vectors Group");
    }
    if (walk && walk.matchName === "ADBE Vector Shape - Group") return walk.property("ADBE Vector Shape");
    if (walk && (walk.matchName === "ADBE Vector Shape" || walk.matchName === "ADBE Mask Shape")) return walk;
    return _obFindPathProp(walk);
}

function _obFindDrawnPath(comp) {
    var path = _obSelectedPath(comp);
    var i, layer;
    if (path && path.matchName !== "ADBE Mask Shape") return path;
    for (i = 0; i < comp.selectedLayers.length; i++) {
        layer = comp.selectedLayers[i];
        if (layer instanceof ShapeLayer && !_obIsPathArrow(layer)) {
            path = _obFindPathProp(layer.property("ADBE Root Vectors Group"));
            if (path) return path;
        }
    }
    return null;
}

function _obAddCtrl(layer, match, name) {
    var fx = layer.property("ADBE Effect Parade").addProperty(match);
    fx.name = name;
    return fx;
}

function _obPathArrFx(layer) {
    try { return _skFindMatch(layer, "Pseudo/ZKPathArr"); } catch (eFx) { return null; }
}

function _obCtrlName(layer, suffix) {
    var ours = "Path Arrow " + suffix;
    var older = "Easy Arrow " + suffix;
    if (_obPathArrFx(layer)) return ours;
    try { if (layer && layer.effect(ours)) return ours; } catch (eOurs) {}
    try { if (layer && layer.effect(older)) return older; } catch (eOlder) {}
    return ours;
}

function _obWidthName(layer) {
    if (_obPathArrFx(layer)) return "Path Arrow Width";
    try { if (layer && layer.effect("Path Arrow Width")) return "Path Arrow Width"; } catch (eOurs) {}
    try { if (layer && layer.effect("Easy Arrow Width")) return "Easy Arrow Width"; } catch (eOlder) {}
    return _obCtrlName(layer, "Size");
}

function _obField(layer, suffix, oldProp) {
    var name = _obCtrlName(layer, suffix);
    var fx = _obPathArrFx(layer);
    var p = null;
    oldProp = oldProp || "Slider";
    if (fx) {
        try { p = fx.property(name); } catch (eName) { p = null; }
        if (!p) {
            try { p = fx.property("Path Arrow " + suffix); } catch (eOurs) { p = null; }
        }
        if (p) return p;
    }
    try { return layer.effect(name)(oldProp); } catch (eOld) {}
    try { return layer.effect("Path Arrow " + suffix)(oldProp); } catch (eOurs2) {}
    try { return layer.effect("Easy Arrow " + suffix)(oldProp); } catch (eEasy) {}
    return null;
}

function _obEnsureWidth(layer) {
    var size = 54;
    var fx;
    if (!layer) return;
    if (_obField(layer, "Width")) return;
    try { if (layer.effect("Easy Arrow Width")) return; } catch (eHas) {}
    try { size = _obField(layer, "Size").value; } catch (eSize) {}
    fx = _obPathArrFx(layer);
    if (fx) {
        _skSetCompact(fx, "Pseudo/ZKPathArr", "0008", size);
        return;
    }
    _obAddCtrl(layer, "ADBE Slider Control", "Path Arrow Width");
    try { layer.effect("Path Arrow Width")("Slider").setValue(size); } catch (eSet) {}
}

function _obScaleBase(layer, fallback) {
    var expr = "";
    var match;
    try { expr = String(layer.property("ADBE Transform Group").property("ADBE Scale").expression || ""); } catch (eExpr) { expr = ""; }
    match = expr.match(/\/\s*([0-9]+(?:\.[0-9]+)?)\s*\*\s*100/);
    if (match) return Number(match[1]);
    return fallback;
}

function _obFx(layer, suffix) {
    try { return layer.effect(_obCtrlName(layer, suffix)); } catch (eFx) { return null; }
}

function _obOwner(layer) {
    return 'thisComp.layer("' + _obEscExpr(layer.name) + '")';
}

function _obSlider(layer, name) {
    return _skFxOrExpr(_obOwner(layer), "Path Arrow", name, name, "Slider");
}

function _obCheck(layer, name) {
    return _skFxOrExpr(_obOwner(layer), "Path Arrow", name, name, "Checkbox");
}

function _obColor(layer, name) {
    return _skFxOrExpr(_obOwner(layer), "Path Arrow", name, name, "Color");
}

function _obPathAccess(path) {
    var expr = _obPathExprFromProp(path);
    return expr.replace(/^thisComp\.layer\("[^"]*"\)/, "srcLayer");
}

function _obGroupFn(path) {
    var groups = _obGroupChain(path);
    var chain = "srcLayer";
    var names = [];
    var i;
    for (i = 0; i < groups.length; i++) {
        chain += '.content("' + _obEscExpr(groups[i]) + '")';
        names.push(chain);
    }
    names.reverse();
    return [
        "var srcGroups = [" + names.join(", ") + "];",
        "function groupToLayer(p) {",
        "  for (var gi = 0; gi < srcGroups.length; gi++) {",
        "    var gt = srcGroups[gi].transform;",
        "    var a = gt.anchorPoint;",
        "    var sc = gt.scale;",
        "    var r = degreesToRadians(gt.rotation);",
        "    var x = (p[0] - a[0]) * sc[0] / 100;",
        "    var y = (p[1] - a[1]) * sc[1] / 100;",
        "    p = [gt.position[0] + x * Math.cos(r) - y * Math.sin(r), gt.position[1] + x * Math.sin(r) + y * Math.cos(r)];",
        "  }",
        "  return p;",
        "}"
    ].join("\n");
}

function _obTrimAccess(path) {
    var expr = _obPathExprFromProp(path).replace(/\.path$/, "");
    expr = expr.replace(/\.content\("[^"]*"\)$/, "");
    return expr.replace(/^thisComp\.layer\("[^"]*"\)/, "srcLayer") + '.content("Trim Paths 1")';
}

function _obFollowExpr(source, path, driver, atStart, wantAngle, seatBase) {
    var lines = [
        'var srcLayer = thisComp.layer("' + _obEscExpr(source.name) + '");',
        "var srcPath = " + _obPathAccess(path) + ";",
        _obGroupFn(path),
        "var complete = " + _obSlider(driver, _obCtrlName(driver, "Completion")) + " / 100;",
        "var length = " + _obSlider(driver, _obCtrlName(driver, "Length")) + " / 100;",
        "var enableEnd = " + _obCheck(driver, _obCtrlName(driver, "Enable End")) + " == 1;",
        "var endValue = " + _obSlider(driver, _obCtrlName(driver, "End")) + " / 100;",
        "var reverse = " + _obCheck(driver, _obCtrlName(driver, "Reverse Direction")) + " == 1;",
        "if (complete < 0) complete = 0;",
        "if (complete > 1) complete = 1;",
        "var tip = reverse ? (1 - complete) : complete;",
        "var tail = enableEnd ? endValue : Math.max(0, complete - length);",
        "if (reverse) tail = enableEnd ? (1 - endValue) : Math.min(1, (1 - complete) + length);",
        "var t = " + (atStart ? "tail" : "tip") + ";"
    ];
    if (seatBase) {
        lines.push("var trimPath = " + _obTrimAccess(path) + ";");
        lines.push(atStart
            ? "t = (reverse ? trimPath.end : trimPath.start) / 100;"
            : "t = (reverse ? trimPath.start : trimPath.end) / 100;");
    }
    lines.push("t = Math.max(0, Math.min(1, t));");
    lines.push("function onPath(u) { return srcLayer.toComp(groupToLayer(srcPath.pointOnPath(u))); }");
    lines.push("var p = onPath(t);");
    if (wantAngle) {
        lines.push("var t0 = Math.max(0, t - 0.002);");
        lines.push("var t1 = Math.min(1, t + 0.002);");
        lines.push("if (t1 <= t0) { t0 = Math.max(0, t - 0.01); t1 = Math.min(1, t + 0.01); }");
        lines.push("var a = onPath(t0);");
        lines.push("var b = onPath(t1);");
        lines.push("var ang = radiansToDegrees(Math.atan2(b[1] - a[1], b[0] - a[0]));");
        lines.push(atStart ? "if (!reverse) ang += 180;" : "if (reverse) ang += 180;");
        lines.push("ang;");
    } else {
        lines.push("p;");
    }
    return lines.join("\n");
}

var _OB_HEAD_BASE = 54;

function _obHeadInset(index, size) {
    var shapeSize = Math.max(18, size * 1.6) / 0.3;
    var spec = _obHeadShape(_obHeadIndex(index), shapeSize);
    if (spec.anchor) return Math.abs(spec.anchor[0]);
    return 0;
}

function _obTrimExprFor(driver, which, source, path, inset, hasEnd) {
    var lines = [
        "var complete = " + _obSlider(driver, _obCtrlName(driver, "Completion")) + ";",
        "var arrowLength = " + _obSlider(driver, _obCtrlName(driver, "Length")) + ";",
        "var enableEnd = " + _obCheck(driver, _obCtrlName(driver, "Enable End")) + " == 1;",
        "var endValue = " + _obSlider(driver, _obCtrlName(driver, "End")) + ";",
        "var reverse = " + _obCheck(driver, _obCtrlName(driver, "Reverse Direction")) + " == 1;",
        "var offset = " + _obSlider(driver, _obCtrlName(driver, "Line Offset")) + ";",
        "if (complete < 0) complete = 0;",
        "if (complete > 100) complete = 100;",
        "if (arrowLength < 0) arrowLength = 0;",
        "if (offset < 0) offset = 0;",
        "var tip = reverse ? (100 - complete) : complete;",
        "var tail = enableEnd ? endValue : (reverse ? Math.min(100, tip + arrowLength) : Math.max(0, tip - arrowLength));",
        "if (reverse) tip = Math.min(100, tip + offset);",
        "else tip = Math.max(0, tip - offset);"
    ];
    if (source && path && inset > 0) {
        lines.push("var lenPath = " + _obPathExprFromProp(path) + ";");
        lines.push('var lenLayer = thisComp.layer("' + _obEscExpr(source.name) + '");');
        lines.push("var lenPrev = lenLayer.toComp(lenPath.pointOnPath(0));");
        lines.push("var pathLen = 0;");
        lines.push("for (var li = 1; li <= 80; li++) {");
        lines.push("  var lenCur = lenLayer.toComp(lenPath.pointOnPath(li / 80));");
        lines.push("  pathLen += length(lenPrev, lenCur);");
        lines.push("  lenPrev = lenCur;");
        lines.push("}");
        lines.push("var headSize = " + _obSlider(driver, _obCtrlName(driver, "Size")) + ";");
        lines.push("var insetPx = " + inset + " * headSize / " + _OB_HEAD_BASE + ";");
        lines.push("var insetPct = pathLen > 0 ? insetPx / pathLen * 100 : 0;");
        lines.push("if (reverse) tip = Math.min(100, tip + insetPct);");
        lines.push("else tip = Math.max(0, tip - insetPct);");
        if (hasEnd) {
            lines.push("if (reverse) tail = Math.max(0, tail - insetPct);");
            lines.push("else tail = Math.min(100, tail + insetPct);");
        }
        lines.push("if (reverse) { if (tail < tip) tail = tip; }");
        lines.push("else if (tail > tip) tail = tip;");
    }
    lines.push("var startValue = Math.min(tip, tail);");
    lines.push("var endValueTrim = Math.max(tip, tail);");
    lines.push(which === "start" ? "startValue;" : "endValueTrim;");
    return lines.join("\n");
}

function _obEnsureStroke(contents, color, width) {
    var stroke = _obFindMatch(contents, "ADBE Vector Graphic - Stroke");
    if (!stroke) {
        stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
        try { stroke.property("ADBE Vector Stroke Color").setValue(color); } catch (eC) {}
        try { stroke.property("ADBE Vector Stroke Width").setValue(width); } catch (eW) {}
    }
    return stroke;
}

function _obEnsureTrim(contents) {
    var trim = _obFindMatch(contents, "ADBE Vector Filter - Trim");
    if (!trim) {
        trim = contents.addProperty("ADBE Vector Filter - Trim");
        trim.name = "Trim Paths 1";
    }
    return trim;
}

function _obAddHeadControls(layer, size, color) {
    var fx = _skApplyCompact(layer, "path-arrow.ffx", "Pseudo/ZKPathArr", "Path Arrow");
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0001", 0);
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0002", 20);
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0004", 0);
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0005", 0);
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0007", size);
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0008", size);
    _skSetCompact(fx, "Pseudo/ZKPathArr", "0009", [color[0], color[1], color[2], 1]);
}

function _obHeadIndex(value) {
    var index = parseInt(value, 10);
    if (isNaN(index) || index < 0 || index > 11) return 8;
    return index;
}

function _obHeadIndexOf(layer) {
    var match = String(layer && layer.comment || "").match(/:(\d+)\s*$/);
    return match ? _obHeadIndex(match[1]) : 8;
}

function _obPaintPathHead(layer, index, size, driver) {
    var root = layer.property("ADBE Root Vectors Group");
    var group = root.property("Arrow Head");
    var contents, headSpec, headPath, headStroke, headFill, colorExpr;
    var shapeSize = Math.max(18, _OB_HEAD_BASE * 1.6) / 0.3;
    var base, widthExpr;
    size = _OB_HEAD_BASE;
    index = _obHeadIndex(index);
    if (!group) {
        group = root.addProperty("ADBE Vector Group");
        group.name = "Arrow Head";
    }
    contents = group.property("ADBE Vectors Group");
    while (contents.numProperties > 0) contents.property(1).remove();
    headSpec = _obHeadShape(index, shapeSize);
    headPath = contents.addProperty("ADBE Vector Shape - Group");
    headPath.property("ADBE Vector Shape").setValue(_obShapeValue(headSpec.closed, headSpec.vertices, headSpec.inn, headSpec.out));
    colorExpr = _obColor(driver, _obCtrlName(driver, "Color"));
    if (headSpec.stroke) {
        headStroke = contents.addProperty("ADBE Vector Graphic - Stroke");
        headStroke.property("ADBE Vector Stroke Color").setValue([1, 1, 1]);
        headStroke.property("ADBE Vector Stroke Color").expression = colorExpr;
        base = _obScaleBase(layer, size);
        widthExpr = _obSlider(driver, _obWidthName(driver)) + " * " + base + " / Math.max(1, " + _obSlider(driver, _obCtrlName(driver, "Size")) + ")";
        headStroke.property("ADBE Vector Stroke Width").setValue(Math.max(2, size));
        headStroke.property("ADBE Vector Stroke Width").expression = widthExpr;
        headStroke.property("ADBE Vector Stroke Line Join").setValue(headSpec.join);
        headStroke.property("ADBE Vector Stroke Line Cap").setValue(headSpec.cap);
    }
    if (headSpec.fill) {
        headFill = contents.addProperty("ADBE Vector Graphic - Fill");
        headFill.property("ADBE Vector Fill Color").setValue([1, 1, 1]);
        headFill.property("ADBE Vector Fill Color").expression = colorExpr;
    }
    layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue(headSpec.anchor ? [headSpec.anchor[0], headSpec.anchor[1]] : [0, 0]);
    layer.comment = _OB_PATH_ARROW + (String(layer.comment).indexOf(" end") >= 0 ? " end:" : " head:") + index;
}

function _obMakeHeadLayer(comp, source, size, color, index, role) {
    var layer = comp.layers.addShape();
    layer.name = _obUniqueLayerName(comp, role === "end" ? "Arrow End" : "Arrow Head");
    layer.comment = _OB_PATH_ARROW + (role === "end" ? " end" : " head");
    layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([0, 0]);
    layer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);
    try { layer.startTime = source.startTime; } catch (eS) {}
    try { layer.inPoint = source.inPoint; layer.outPoint = source.outPoint; } catch (eT) {}
    _obAddHeadControls(layer, size, color);
    _obPaintPathHead(layer, index, _OB_HEAD_BASE, layer);
    layer.property("ADBE Transform Group").property("ADBE Scale").expression = "s = " + _obSlider(layer, _obCtrlName(layer, "Size")) + " / " + _OB_HEAD_BASE + " * 100; [s, s];";
    return layer;
}

function _obBindHead(head, source, path, driver, atStart) {
    var index = _obHeadIndexOf(head === driver ? head : driver);
    var seatBase = _obHeadInset(index, _OB_HEAD_BASE) > 0;
    _obPaintPathHead(head, index, _OB_HEAD_BASE, driver);
    if (head !== driver) {
        try { head.property("ADBE Transform Group").property("ADBE Scale").expression = 's = ' + _obSlider(driver, _obCtrlName(driver, "Size")) + ' / ' + _OB_HEAD_BASE + ' * 100; [s, s];'; } catch (eSc) {}
    }
    head.property("ADBE Transform Group").property("ADBE Position").expression = _obFollowExpr(source, path, driver, atStart, false, seatBase);
    head.property("ADBE Transform Group").property("ADBE Rotate Z").expression = _obFollowExpr(source, path, driver, atStart, true, seatBase);
}

function _obHasEndHead(comp) {
    var i, layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_obIsPathArrow(layer) && String(layer.comment).indexOf(" end") >= 0) return true;
    }
    return false;
}

function _obBindStroke(source, path, driver) {
    var chain = _obGroupChain(path);
    var live = _obPathByChain(source, chain) || path;
    var contents = _obContentsOfPath(live);
    var stroke, trim, color = [1, 1, 1], width = 54, size = 54, inset = 0;
    if (!contents) throw new Error("Select a drawn path");
    _obEnsureWidth(driver);
    try { color = _obField(driver, "Color", "Color").value; } catch (eC) {}
    try { size = _obField(driver, "Size").value; } catch (eS) {}
    try { width = _obField(driver, "Width").value; } catch (eW) { width = size; }
    inset = _obHeadInset(_obHeadIndexOf(driver), _OB_HEAD_BASE);
    _obEnsureStroke(contents, [color[0], color[1], color[2]], width);
    contents = _obContentsOfPath(_obPathByChain(source, chain) || live);
    _obEnsureTrim(contents);
    contents = _obContentsOfPath(_obPathByChain(source, chain) || live);
    stroke = _obFindMatch(contents, "ADBE Vector Graphic - Stroke");
    trim = _obFindMatch(contents, "ADBE Vector Filter - Trim");
    live = _obPathByChain(source, chain) || live;
    if (!stroke || !trim) throw new Error("Could not prepare the path");
    stroke.property("ADBE Vector Stroke Color").expression = _obColor(driver, _obCtrlName(driver, "Color"));
    stroke.property("ADBE Vector Stroke Width").expression = _obSlider(driver, _obWidthName(driver));
    try { stroke.property("ADBE Vector Stroke Line Cap").setValue(1); } catch (eCap) {}
    try { stroke.property("ADBE Vector Stroke Line Join").setValue(1); } catch (eJoin) {}
    trim.property("ADBE Vector Trim Start").expression = _obTrimExprFor(driver, "start", source, live, inset, _obHasEndHead(source.containingComp));
    trim.property("ADBE Vector Trim End").expression = _obTrimExprFor(driver, "end", source, live, inset, _obHasEndHead(source.containingComp));
    source.comment = _OB_PATH_ARROW + " stroke";
}

function _obFindPathArrowHead(comp) {
    var i, layer;
    for (i = 0; i < comp.selectedLayers.length; i++) {
        layer = comp.selectedLayers[i];
        if (_obIsPathArrow(layer) && String(layer.comment).indexOf("head") >= 0) return layer;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_obIsPathArrow(layer) && String(layer.comment).indexOf("head") >= 0 && layer.selected) return layer;
    }
    if (comp.selectedLayers.length === 1 && _obIsPathArrow(comp.selectedLayers[0])) {
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (_obIsPathArrow(layer) && String(layer.comment).indexOf("head") >= 0) return layer;
        }
    }
    return null;
}

function swissObjectCreatePathArrow(raw) {
    var spec = _obParse(raw);
    var comp = _obComp();
    var path, source, width = 54, color = [1, 1, 1];
    var head, endHead = null, made, chain, headIndex = _obHeadIndex(spec.head);
    if (!comp) return _obFail("Open a composition");
    path = _obFindDrawnPath(comp);
    if (!path) return _obFail("Select a drawn path");
    source = path.propertyGroup(path.propertyDepth);
    if (_obIsPathArrow(source)) return _obFail("Select the drawn path");
    chain = _obGroupChain(path);
    app.beginUndoGroup("Create Path Arrow");
    try {
        source.name = _obUniqueLayerName(comp, "Arrow Stroke");
        head = _obMakeHeadLayer(comp, source, width, [color[0], color[1], color[2]], headIndex, "head");
        try { _obField(head, "Completion").setValueAtTime(comp.time, 0); } catch (eKey) {}
        path = _obPathByChain(source, chain);
        if (!path) throw new Error("Select a drawn path");
        _obBindStroke(source, path, head);
        path = _obPathByChain(source, chain);
        _obBindHead(head, source, path, head, false);
        if (spec.endArrow) {
            endHead = _obMakeHeadLayer(comp, source, width, [color[0], color[1], color[2]], headIndex, "end");
            _obBindHead(endHead, source, path, head, true);
        }
        if (spec.precomp) {
            made = [source.index, head.index];
            if (endHead) made.push(endHead.index);
            comp.layers.precompose(made, "Arrow", true);
        } else {
            _obSelectOnly(comp, head);
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _obFail(_obMsg(eRun));
    }
    app.endUndoGroup();
    return _obOk("Created arrow");
}

function _obFavFile() {
    var root = new Folder(Folder.userData.fsName + "/ZwissKnife");
    var data = new Folder(root.fsName + "/data");
    var dir = new Folder(data.fsName + "/objects");
    if (!root.exists) root.create();
    if (!data.exists) data.create();
    if (!dir.exists) dir.create();
    return new File(dir.fsName + "/favorites.json");
}

function swissObjectFavorites() {
    var file = _obFavFile();
    var text;
    if (!file.exists) return '{"ok":true,"missing":true,"favorites":[]}';
    text = _obReadFile(file);
    if (!text) return '{"ok":true,"missing":true,"favorites":[]}';
    try {
        if (typeof JSON !== "undefined" && JSON.parse) JSON.parse(text);
        else eval("(" + text + ")");
    } catch (eParse) {
        return _obFail("Favorites file is damaged");
    }
    return '{"ok":true,"missing":false,"favorites":' + text + "}";
}

function swissObjectSaveFavorites(raw) {
    var spec = _obParse(raw);
    var list = spec.favorites || [];
    var text;
    if (typeof JSON !== "undefined" && JSON.stringify) text = JSON.stringify(list);
    else text = _obJsonValue(list);
    if (!_obWriteFile(_obFavFile(), text)) return _obFail("Could not save favorites");
    return _obOk("Favorites saved");
}

function _obPrefsFile() {
    return new File(_obFavFile().parent.fsName + "/create-prefs.json");
}

function swissObjectLoadPrefs() {
    var text = _obReadFile(_obPrefsFile());
    if (!text) return '{"ok":true,"missing":true}';
    try {
        if (typeof JSON !== "undefined" && JSON.parse) JSON.parse(text);
        else eval("(" + text + ")");
    } catch (eParse) {
        return '{"ok":true,"missing":true}';
    }
    return '{"ok":true,"missing":false,"prefs":' + text + "}";
}

function swissObjectSavePrefs(raw) {
    var spec = _obParse(raw);
    var data = spec.prefs || spec;
    var text;
    if (typeof JSON !== "undefined" && JSON.stringify) text = JSON.stringify(data);
    else return _obFail("Could not save prefs");
    if (!_obWriteFile(_obPrefsFile(), text)) return _obFail("Could not save prefs");
    return _obOk("Prefs saved");
}

function _obApplyPathHead(comp, head, index) {
    var i, layer, path;
    _obEnsureWidth(head);
    _obPaintPathHead(head, index, _OB_HEAD_BASE, head);
    try { head.property("ADBE Transform Group").property("ADBE Scale").expression = "s = " + _obSlider(head, _obCtrlName(head, "Size")) + " / " + _OB_HEAD_BASE + " * 100; [s, s];"; } catch (eScale) {}
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_obIsPathArrow(layer) && String(layer.comment).indexOf(" end") >= 0) {
            _obPaintPathHead(layer, index, _OB_HEAD_BASE, head);
            try { layer.property("ADBE Transform Group").property("ADBE Scale").expression = 's = ' + _obSlider(head, _obCtrlName(head, "Size")) + ' / ' + _OB_HEAD_BASE + ' * 100; [s, s];'; } catch (eEndScale) {}
        }
    }
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_obIsPathArrow(layer) && String(layer.comment).indexOf(" stroke") >= 0) {
            path = _obFindPathProp(layer.property("ADBE Root Vectors Group"));
            if (path) {
                _obBindStroke(layer, path, head);
                _obBindHead(head, layer, path, head, false);
            }
            break;
        }
    }
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_obIsPathArrow(layer) && String(layer.comment).indexOf(" end") >= 0) {
            path = null;
            for (var s = 1; s <= comp.numLayers; s++) {
                if (_obIsPathArrow(comp.layer(s)) && String(comp.layer(s).comment).indexOf(" stroke") >= 0) {
                    path = _obFindPathProp(comp.layer(s).property("ADBE Root Vectors Group"));
                    if (path) _obBindHead(layer, comp.layer(s), path, head, true);
                    break;
                }
            }
        }
    }
}

function swissObjectSetPathArrowHead(raw) {
    var spec = _obParse(raw);
    var comp = _obComp();
    var head;
    if (!comp) return _obFail("Open a composition");
    head = _obFindPathArrowHead(comp);
    if (!head) return _obFail("Select the arrow");
    app.beginUndoGroup("Change Arrow Head");
    try {
        _obApplyPathHead(comp, head, spec.head);
        _obSelectOnly(comp, head);
    } catch (eRun) {
        app.endUndoGroup();
        return _obFail(_obMsg(eRun));
    }
    app.endUndoGroup();
    return _obOk("Arrow head updated");
}

function swissObjectUpdatePathArrow(raw) {
    var spec = _obParse(raw);
    var comp = _obComp();
    var head, source, path, chain, i, layer, endHead = null;
    if (!comp) return _obFail("Open a composition");
    head = _obFindPathArrowHead(comp);
    path = _obFindDrawnPath(comp);
    source = path ? path.propertyGroup(path.propertyDepth) : null;
    if (!head) return _obFail("Select the arrow");
    if (!source || _obIsPathArrow(source)) {
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (_obIsPathArrow(layer) && String(layer.comment).indexOf("stroke") >= 0) { source = layer; break; }
        }
        path = source ? _obFindPathProp(source.property("ADBE Root Vectors Group")) : null;
    }
    if (!source || !path) return _obFail("Select the drawn path");
    chain = _obGroupChain(path);
    app.beginUndoGroup("Update Path Arrow");
    try {
        _obEnsureWidth(head);
        _obBindStroke(source, path, head);
        path = _obPathByChain(source, chain) || path;
        if (spec && spec.head !== undefined && spec.head !== null && spec.head !== "") _obApplyPathHead(comp, head, spec.head);
        _obBindHead(head, source, path, head, false);
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (_obIsPathArrow(layer) && String(layer.comment).indexOf("end") >= 0) endHead = layer;
        }
        if (endHead) _obBindHead(endHead, source, path, head, true);
        _obSelectOnly(comp, head);
    } catch (eRun) {
        app.endUndoGroup();
        return _obFail(_obMsg(eRun));
    }
    app.endUndoGroup();
    return _obOk("Updated arrow");
}

if (typeof $ !== "undefined" && $.global) {
    $.global.swissCreateObject = swissCreateObject;
    $.global.swissObjectCapturePath = swissObjectCapturePath;
    $.global.swissObjectListShapes = swissObjectListShapes;
    $.global.swissObjectSaveShapes = swissObjectSaveShapes;
    $.global.swissObjectSavedShapes = swissObjectSavedShapes;
    $.global.swissObjectInsertShape = swissObjectInsertShape;
    $.global.swissObjectDeleteShape = swissObjectDeleteShape;
    $.global.swissObjectImportShapes = swissObjectImportShapes;
    $.global.swissObjectRevealLibrary = swissObjectRevealLibrary;
    $.global.swissObjectCreatePathArrow = swissObjectCreatePathArrow;
    $.global.swissObjectUpdatePathArrow = swissObjectUpdatePathArrow;
    $.global.swissObjectSetPathArrowHead = swissObjectSetPathArrowHead;
    $.global.swissObjectFavorites = swissObjectFavorites;
    $.global.swissObjectSaveFavorites = swissObjectSaveFavorites;
    $.global.swissObjectLoadPrefs = swissObjectLoadPrefs;
    $.global.swissObjectSavePrefs = swissObjectSavePrefs;
}

