/* ZwissKnife — thick card: one 3D layer with depth and a back image. */

var _CD_MARK = "ZK Card";
var _CD_CTRL = "ZK Card Ctrl";
var _CD_FRONT = "ZK Card Front";
var _CD_BACK = "ZK Card Back";
var _CD_EDGE = "ZK Card Edge ";
var _CD_THICK = "Thickness";
var _CD_BACK_FLIP = "Back Flip";
var _CD_FLIP_V = "Flip Vertical";
var _CD_BACK_PIC = "ZK Card Back Pic";
var _CD_STRIP = 64;

function _cdEnc(s) {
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

function _cdFail(msg) {
    return '{"ok":false,"error":' + _cdEnc(msg) + '}';
}

function _cdOk(obj) {
    var parts = ['"ok":true'];
    var k, v, i;
    if (!obj) obj = {};
    for (k in obj) {
        if (!obj.hasOwnProperty(k)) continue;
        v = obj[k];
        if (v === null || typeof v === "undefined") parts.push(_cdEnc(k) + ":null");
        else if (typeof v === "number") parts.push(_cdEnc(k) + ":" + (isFinite(v) ? String(v) : "null"));
        else if (typeof v === "boolean") parts.push(_cdEnc(k) + ":" + (v ? "true" : "false"));
        else if (v instanceof Array) {
            var items = [];
            for (i = 0; i < v.length; i++) {
                items.push("{" +
                    '"id":' + Number(v[i].id) + "," +
                    '"name":' + _cdEnc(v[i].name) +
                    "}");
            }
            parts.push(_cdEnc(k) + ":[" + items.join(",") + "]");
        } else parts.push(_cdEnc(k) + ":" + _cdEnc(v));
    }
    return "{" + parts.join(",") + "}";
}

function _cdMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _cdParse(raw) {
    var parsed;
    if (raw == null || raw === "") return {};
    if (typeof raw === "object") return raw;
    raw = String(raw);
    if (typeof JSON !== "undefined" && JSON.parse) {
        try { return JSON.parse(raw); } catch (eJson) {}
    }
    try { parsed = eval("(" + raw + ")"); } catch (eEval) { parsed = null; }
    if (!parsed || typeof parsed !== "object") throw new Error("Could not read Volume settings");
    return parsed;
}

function _cdNum(v, fallback) {
    var n = parseFloat(v);
    return isNaN(n) ? fallback : n;
}

function _cdComp() {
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

function _cdQuote(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function _cdSelected(comp) {
    var out = [];
    var i, layer;
    try {
        for (i = 0; i < comp.selectedLayers.length; i++) {
            layer = comp.selectedLayers[i];
            if (layer) out.push(layer);
        }
    } catch (e) {}
    return out;
}

function _cdCan(layer) {
    if (!layer) return false;
    try { if (layer.locked) return false; } catch (eL) {}
    try { if (layer instanceof CameraLayer || layer instanceof LightLayer) return false; } catch (eC) {}
    try { if (layer.nullLayer) return false; } catch (eN) {}
    try { if (layer.adjustmentLayer) return false; } catch (eA) {}
    try { if (layer.source) return true; } catch (eS) {}
    try { if (layer instanceof ShapeLayer || layer instanceof TextLayer) return true; } catch (eT) {}
    return false;
}

function _cdSources() {
    var out = [];
    var i, item;
    if (!app.project) return out;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (!item) continue;
        try {
            if (item instanceof CompItem) {
                if (String(item.comment || "").indexOf(_CD_MARK) === 0) continue;
                out.push({ id: item.id, name: item.name });
            } else if (item instanceof FootageItem && item.mainSource) {
                out.push({ id: item.id, name: item.name });
            }
        } catch (eItem) {}
    }
    return out;
}

function _cdItemById(id) {
    var i, item;
    id = parseInt(id, 10);
    if (!id || !app.project) return null;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item && item.id === id) return item;
    }
    return null;
}

function _cdClearKeys(prop) {
    var i;
    if (!prop) return;
    try {
        for (i = prop.numKeys; i >= 1; i--) prop.removeKey(i);
    } catch (e) {}
}

function _cdCopyKeys(src, dst) {
    var i, t;
    if (!src || !dst) return;
    try {
        if (src.numKeys < 1) {
            dst.setValue(src.value);
            return;
        }
        _cdClearKeys(dst);
        for (i = 1; i <= src.numKeys; i++) {
            t = src.keyTime(i);
            dst.setValueAtTime(t, src.keyValue(i));
            try {
                dst.setInterpolationTypeAtKey(dst.nearestKeyIndex(t), src.keyInInterpolationType(i), src.keyOutInterpolationType(i));
            } catch (eI) {}
        }
    } catch (e) {
        try { dst.setValue(src.value); } catch (e2) {}
    }
}

function _cdMaskShapeFlipX(shape, width) {
    var verts = shape.vertices;
    var ins = shape.inTangents;
    var outs = shape.outTangents;
    var nv = [];
    var ni = [];
    var no = [];
    var i;
    for (i = 0; i < verts.length; i++) {
        nv.push([width - verts[i][0], verts[i][1]]);
        ni.push([-ins[i][0], ins[i][1]]);
        no.push([-outs[i][0], outs[i][1]]);
    }
    shape.vertices = nv;
    shape.inTangents = ni;
    shape.outTangents = no;
    return shape;
}

function _cdFlipMasksX(layer) {
    var count = 0;
    var m, prop, k, shape;
    try { count = layer.mask.numProperties; } catch (eC) { return; }
    for (m = 1; m <= count; m++) {
        prop = layer.mask.property(m).property("ADBE Mask Shape");
        try {
            if (prop.numKeys > 0) {
                for (k = 1; k <= prop.numKeys; k++) {
                    shape = _cdMaskShapeFlipX(prop.keyValue(k), layer.width);
                    prop.setValueAtKey(k, shape);
                }
            } else {
                prop.setValue(_cdMaskShapeFlipX(prop.value, layer.width));
            }
        } catch (eF) {}
    }
}

function _cdCopyMasksMapped(from, to) {
    var count = 0;
    var sx, sy, m, src, dst, shape, verts, ins, outs, i, nv, ni, no;
    try { count = from.mask.numProperties; } catch (eC) { return; }
    if (!count) return;
    try { if (to.mask.numProperties > 0) return; } catch (eT) { return; }
    sx = to.width / Math.max(1, from.width);
    sy = to.height / Math.max(1, from.height);
    for (m = 1; m <= count; m++) {
        src = from.mask.property(m);
        dst = to.mask.addProperty("ADBE Mask Atom");
        try { dst.name = src.name; } catch (eN) {}
        try { dst.maskMode = src.maskMode; } catch (eM) {}
        try { dst.inverted = src.inverted; } catch (eI) {}
        shape = src.property("ADBE Mask Shape").value;
        verts = shape.vertices;
        ins = shape.inTangents;
        outs = shape.outTangents;
        nv = [];
        ni = [];
        no = [];
        for (i = 0; i < verts.length; i++) {
            nv.push([verts[i][0] * sx, verts[i][1] * sy]);
            ni.push([ins[i][0] * sx, ins[i][1] * sy]);
            no.push([outs[i][0] * sx, outs[i][1] * sy]);
        }
        shape.vertices = nv;
        shape.inTangents = ni;
        shape.outTangents = no;
        try { dst.property("ADBE Mask Shape").setValue(shape); } catch (eS) {}
        try { dst.property("ADBE Mask Feather").setValue(src.property("ADBE Mask Feather").value); } catch (eFe) {}
        try { dst.property("ADBE Mask Opacity").setValue(src.property("ADBE Mask Opacity").value); } catch (eOp) {}
        try { dst.property("ADBE Mask Offset").setValue(src.property("ADBE Mask Offset").value); } catch (eOf) {}
    }
}

function _cdShiftPos(prop, dx, dy, dz) {
    function moved(p) {
        var out = [p[0] + dx, p[1] + dy];
        if (p.length > 2) out.push((p[2] || 0) + dz);
        return out;
    }
    var k;
    try {
        if (prop.numKeys > 0) {
            for (k = 1; k <= prop.numKeys; k++) prop.setValueAtKey(k, moved(prop.keyValue(k)));
        } else {
            prop.setValue(moved(prop.value));
        }
    } catch (eP) {}
}

function _cdRotateDelta(layer, dx, dy, dz) {
    var tr = layer.property("ADBE Transform Group");
    var rz = 0;
    var ry = 0;
    var rx = 0;
    var x1, y1, z1, x2, y2, z2;
    try { rz = tr.property("ADBE Rotate Z").value * Math.PI / 180; } catch (eZ) {}
    try { if (layer.threeDLayer) ry = tr.property("ADBE Rotate Y").value * Math.PI / 180; } catch (eY) {}
    try { if (layer.threeDLayer) rx = tr.property("ADBE Rotate X").value * Math.PI / 180; } catch (eX) {}
    x1 = dx * Math.cos(rz) - dy * Math.sin(rz);
    y1 = dx * Math.sin(rz) + dy * Math.cos(rz);
    z1 = dz;
    x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
    y2 = y1;
    z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
    return [
        x2,
        y2 * Math.cos(rx) - z2 * Math.sin(rx),
        y2 * Math.sin(rx) + z2 * Math.cos(rx)
    ];
}

function _cdCenterAnchor(layer, cx, cy) {
    var tr = layer.property("ADBE Transform Group");
    var anchorProp = tr.property("ADBE Anchor Point");
    var posProp = tr.property("ADBE Position");
    var oldA = [cx, cy, 0];
    var scale = [100, 100, 100];
    var delta;
    try { oldA = anchorProp.value; } catch (eA0) {}
    try { scale = tr.property("ADBE Scale").value; } catch (eS) {}
    delta = _cdRotateDelta(
        layer,
        (cx - oldA[0]) * (scale[0] || 100) / 100,
        (cy - oldA[1]) * (scale[1] || 100) / 100,
        0
    );
    try { anchorProp.setValue([cx, cy, 0]); } catch (eA) {
        try { anchorProp.setValue([cx, cy]); } catch (eA2) {}
    }
    _cdShiftPos(posProp, delta[0], delta[1], delta[2]);
    try {
        anchorProp.expression =
            'var t = 10;\n' +
            'try { t = effect("' + _CD_THICK + '")("Slider"); } catch (eT) {}\n' +
            'if (t < 0.1) t = 0.1;\n' +
            'var a = value;\n' +
            'a[2] = t / 2;\n' +
            'a;';
    } catch (eAx) {}
    try {
        posProp.expression =
            'var t = 10;\n' +
            'try { t = effect("' + _CD_THICK + '")("Slider"); } catch (eT) {}\n' +
            'if (t < 0.1) t = 0.1;\n' +
            'var p = value;\n' +
            'p[2] = value[2] + t / 2;\n' +
            'p;';
    } catch (ePx) {}
}

function _cdPlaceInner(layer, ctrl, ax, ay) {
    var tr = layer.property("ADBE Transform Group");
    try { layer.threeDLayer = true; } catch (e3) {}
    try { layer.parent = ctrl; } catch (eP0) {}
    _cdClearKeys(tr.property("ADBE Anchor Point"));
    _cdClearKeys(tr.property("ADBE Position"));
    _cdClearKeys(tr.property("ADBE Scale"));
    _cdClearKeys(tr.property("ADBE Rotate Z"));
    try { _cdClearKeys(tr.property("ADBE Rotate X")); } catch (eX) {}
    try { _cdClearKeys(tr.property("ADBE Rotate Y")); } catch (eY) {}
    try { _cdClearKeys(tr.property("ADBE Orientation")); } catch (eO) {}
    try { tr.property("ADBE Anchor Point").setValue([ax, ay]); } catch (eA) {}
    try { tr.property("ADBE Position").setValue([0, 0, 0]); } catch (eP) {}
    try { tr.property("ADBE Scale").setValue([100, 100, 100]); } catch (eS) {}
    try { tr.property("ADBE Rotate Z").setValue(0); } catch (eR) {}
    try { tr.property("ADBE Opacity").setValue(100); } catch (eOp) {}
}

function _cdPlaceEdgeSource(layer, w, h, side) {
    var tr = layer.property("ADBE Transform Group");
    var anc = [w / 2, h / 2];
    var x, y;
    try { anc = tr.property("ADBE Anchor Point").value; } catch (eA) {}
    if (!anc || anc.length < 2) anc = [w / 2, h / 2];
    x = anc[0];
    y = anc[1];
    if (side === "R") x = _CD_STRIP - (w - anc[0]);
    if (side === "B") y = _CD_STRIP - (h - anc[1]);
    try { layer.parent = null; } catch (eP) {}
    try { layer.threeDLayer = false; } catch (e3) {}
    _cdClearKeys(tr.property("ADBE Position"));
    _cdClearKeys(tr.property("ADBE Scale"));
    _cdClearKeys(tr.property("ADBE Rotate Z"));
    try { tr.property("ADBE Scale").setValue([100, 100]); } catch (eS) {}
    try { tr.property("ADBE Rotate Z").setValue(0); } catch (eR) {}
    try { tr.property("ADBE Position").setValue([x, y]); } catch (ePos) {}
}

function _cdMakeEdgeComp(baseName, layer, w, h, side, duration, fps, pa) {
    var ew = (side === "L" || side === "R") ? _CD_STRIP : Math.max(1, Math.round(w));
    var eh = (side === "T" || side === "B") ? _CD_STRIP : Math.max(1, Math.round(h));
    var edgeComp = app.project.items.addComp(_cdUniqueName(baseName), ew, eh, pa || 1, duration, fps);
    var copy;
    try { edgeComp.comment = _CD_MARK; } catch (eC) {}
    layer.copyToComp(edgeComp);
    copy = edgeComp.layer(1);
    if (!copy) throw new Error("Could not copy the card edge");
    _cdPlaceEdgeSource(copy, w, h, side);
    return edgeComp;
}

function _cdEdgeRot(deg) {
    var th = deg * Math.PI / 180;
    var cx = Math.cos(th);
    var sy = Math.sin(th);
    var r00 = cx;
    var r01 = 0;
    var r02 = sy;
    var r12 = -cx;
    var r22 = 0;
    var ry = Math.asin(Math.max(-1, Math.min(1, r02)));
    var cy = Math.cos(ry);
    var rx = 0;
    var rz = 0;
    if (Math.abs(cy) > 0.00001) {
        rz = Math.atan2(-r01, r00);
        rx = Math.atan2(-r12, r22);
    } else if (r02 > 0) {
        rx = Math.atan2(sy, 0);
    } else {
        rx = Math.atan2(-sy, 0);
    }
    return [rx * 180 / Math.PI, ry * 180 / Math.PI, rz * 180 / Math.PI];
}

function _cdPlaceSide(layer, ctrl, anchor, pos, rotX, rotY, rotZ) {
    var tr = layer.property("ADBE Transform Group");
    try { layer.threeDLayer = true; } catch (e3) {}
    try { layer.parent = ctrl; } catch (eP) {}
    _cdClearKeys(tr.property("ADBE Anchor Point"));
    _cdClearKeys(tr.property("ADBE Position"));
    _cdClearKeys(tr.property("ADBE Scale"));
    _cdClearKeys(tr.property("ADBE Rotate Z"));
    try { _cdClearKeys(tr.property("ADBE Rotate X")); } catch (eX) {}
    try { _cdClearKeys(tr.property("ADBE Rotate Y")); } catch (eY) {}
    try { _cdClearKeys(tr.property("ADBE Orientation")); } catch (eO) {}
    try { tr.property("ADBE Anchor Point").setValue(anchor); } catch (eA) {}
    try { tr.property("ADBE Position").setValue(pos); } catch (ePos) {}
    try { tr.property("ADBE Scale").setValue([100, 100, 100]); } catch (eS) {}
    try { tr.property("ADBE Rotate Z").setValue(rotZ || 0); } catch (eR) {}
    try { tr.property("ADBE Rotate X").setValue(rotX); } catch (eRX) {}
    try { tr.property("ADBE Rotate Y").setValue(rotY); } catch (eRY) {}
    try { tr.property("ADBE Opacity").setValue(100); } catch (eOp) {}
}

function _cdSideScaleExpr(thickHead, axis, strip) {
    return thickHead +
        "var s = value;\n" +
        "s[" + axis + "] = (t / " + strip + ") * 100;\n" +
        "s;";
}

function _cdSidePosExpr(thickHead) {
    return thickHead +
        "var p = value;\n" +
        "p[2] = t / 2;\n" +
        "p;";
}

function _cdFitBack(layer, w, h) {
    var src = null;
    var sw, sh, sx, sy;
    try { src = layer.source; } catch (eS) { src = null; }
    if (!src) return;
    sw = src.width;
    sh = src.height;
    if (!(sw > 0) || !(sh > 0)) return;
    sx = (w / sw) * 100;
    sy = (h / sh) * 100;
    try { layer.property("ADBE Transform Group").property("ADBE Scale").setValue([sx, sy, 100]); } catch (eSc) {}
}

function _cdHostFindExpr(compName, matchLine) {
    return 'var C = comp("' + _cdQuote(compName) + '");\n' +
        'var L = null;\n' +
        'var i, cand;\n' +
        'for (i = 1; i <= C.numLayers; i++) {\n' +
        '  cand = C.layer(i);\n' +
        '  try {\n' +
        matchLine +
        '  } catch (eL) {}\n' +
        '}\n';
}

function _cdThickExpr(compName) {
    return 'var t = 10;\n' +
        'try {\n' +
        _cdHostFindExpr(
            compName,
            '    if (cand.source == thisComp) { L = cand; break; }\n'
        ) +
        '  if (L) t = L.effect("' + _CD_THICK + '")("Slider");\n' +
        '} catch (eT) {}\n' +
        'if (t < 0.1) t = 0.1;\n';
}

function _cdAddCheck(layer, name, on) {
    var parade = layer.property("ADBE Effect Parade");
    var fx = null;
    var i;
    try {
        for (i = 1; i <= parade.numProperties; i++) {
            if (parade.property(i).name === name) { fx = parade.property(i); break; }
        }
    } catch (eF) {}
    if (!fx) fx = parade.addProperty("ADBE Checkbox Control");
    try { fx.name = name; } catch (eN) {}
    try { fx.property("ADBE Checkbox Control-0001").setValue(on ? 1 : 0); } catch (eV) {
        try { fx.property(1).setValue(on ? 1 : 0); } catch (eV2) {}
    }
    return fx;
}

function _cdBackFlipExpr(compName, cardCompName) {
    return 'var flip = 1;\n' +
        'var vert = 0;\n' +
        'try {\n' +
        _cdHostFindExpr(
            compName,
            '    if (cand.source && cand.source.name == "' + _cdQuote(cardCompName) + '") { L = cand; break; }\n'
        ) +
        '  if (L) {\n' +
        '    flip = L.effect("' + _CD_BACK_FLIP + '")("Checkbox") == 1;\n' +
        '    vert = L.effect("' + _CD_FLIP_V + '")("Checkbox") == 1;\n' +
        '  }\n' +
        '} catch (eF) {}\n' +
        'var s = value;\n' +
        'var sx = Math.abs(s[0]);\n' +
        'var sy = Math.abs(s[1]);\n' +
        's[0] = flip ? sx : -sx;\n' +
        's[1] = vert ? -sy : sy;\n' +
        's;';
}

function _cdClearMasks(layer) {
    try {
        while (layer.mask && layer.mask.numProperties > 0) layer.mask.property(1).remove();
    } catch (eM) {}
}

function _cdAddThickness(layer, value) {
    var parade = layer.property("ADBE Effect Parade");
    var fx = null;
    var i;
    try {
        for (i = 1; i <= parade.numProperties; i++) {
            if (parade.property(i).name === _CD_THICK) { fx = parade.property(i); break; }
        }
    } catch (eF) {}
    if (!fx) fx = parade.addProperty("ADBE Slider Control");
    try { fx.name = _CD_THICK; } catch (eN) {}
    try { fx.property("ADBE Slider Control-0001").setValue(value); } catch (eV) {
        try { fx.property(1).setValue(value); } catch (eV2) {}
    }
    return fx;
}

function _cdUniqueName(base) {
    var name = base;
    var n = 2;
    var i, item, taken;
    while (true) {
        taken = false;
        for (i = 1; i <= app.project.numItems; i++) {
            item = app.project.item(i);
            if (item && item.name === name) { taken = true; break; }
        }
        if (!taken) return name;
        name = base + " " + n;
        n++;
    }
}

function swissCardInfo() {
    try {
        if (!app.project) return _cdFail("Open a project");
        var comp = _cdComp();
        var selected = _cdSelected(comp);
        var layer = null;
        var i;
        for (i = 0; i < selected.length; i++) {
            if (_cdCan(selected[i])) { layer = selected[i]; break; }
        }
        return _cdOk({
            layerName: layer ? layer.name : "",
            sources: _cdSources()
        });
    } catch (e) {
        return _cdFail(_cdMsg(e));
    }
}

function _cdFilePath(item) {
    try {
        if (item && item.mainSource && item.mainSource.file && item.mainSource.file.exists) {
            return item.mainSource.file.fsName;
        }
    } catch (e) {}
    return "";
}

function _cdIsPicture(path) {
    return /\.(png|jpg|jpeg)$/i.test(String(path || ""));
}

function _cdOutDir() {
    var folder = null;
    try {
        if (app.project.file) folder = app.project.file.parent;
    } catch (eF) {}
    if (!folder) folder = Folder.temp;
    var dir = new Folder(folder.fsName + "/ZK Volume");
    if (!dir.exists) dir.create();
    return dir.fsName;
}

function _cdSafeStem(name) {
    var s = String(name || "card").replace(/[\\\/:\*\?"<>\|]/g, "_");
    if (!s) s = "card";
    return s + " " + (new Date().getTime());
}

function _cdWaitFile(file) {
    var n = 0;
    while (file && !file.exists && n < 80) {
        $.sleep(100);
        n++;
    }
    return file && file.exists;
}

function _cdRenderItem(item, time, outPath) {
    var w = Math.max(4, Math.round(item.width));
    var h = Math.max(4, Math.round(item.height));
    var tmp = app.project.items.addComp(_cdUniqueName("ZK Volume tmp"), w, h, item.pixelAspect || 1, Math.max(item.duration || 1, 1), item.frameRate || 30);
    var layer = tmp.layers.add(item);
    try {
        layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([w / 2, h / 2]);
        layer.property("ADBE Transform Group").property("ADBE Position").setValue([w / 2, h / 2]);
    } catch (eP) {}
    var file = new File(outPath);
    if (file.exists) file.remove();
    tmp.saveFrameToPng(time || 0, file);
    var ok = _cdWaitFile(file);
    try { tmp.remove(); } catch (eR) {}
    if (!ok) throw new Error("Could not render the picture");
    return outPath;
}

function _cdRenderLayer(comp, layer, outPath) {
    var src = null;
    try { src = layer.source; } catch (eS) { src = null; }
    var w = 0;
    var h = 0;
    if (src) {
        w = src.width;
        h = src.height;
    }
    if (!(w > 0) || !(h > 0)) {
        var rect = layer.sourceRectAtTime(comp.time, false);
        w = Math.max(4, Math.ceil(rect.width));
        h = Math.max(4, Math.ceil(rect.height));
    }
    w = Math.max(4, Math.round(w));
    h = Math.max(4, Math.round(h));
    var tmp = app.project.items.addComp(_cdUniqueName("ZK Volume tmp"), w, h, src && src.pixelAspect ? src.pixelAspect : 1, Math.max(comp.duration, 1), comp.frameRate);
    layer.copyToComp(tmp);
    var copy = tmp.layer(1);
    if (!copy) {
        try { tmp.remove(); } catch (eT) {}
        throw new Error("Could not render the picture");
    }
    var anc = [w / 2, h / 2];
    try { anc = copy.property("ADBE Transform Group").property("ADBE Anchor Point").value; } catch (eA) {}
    try { copy.property("ADBE Transform Group").property("ADBE Scale").setValue([100, 100]); } catch (eSc) {}
    try { copy.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(0); } catch (eR) {}
    try { copy.property("ADBE Transform Group").property("ADBE Position").setValue([anc[0], anc[1]]); } catch (eP) {}
    var file = new File(outPath);
    if (file.exists) file.remove();
    tmp.time = 0;
    tmp.saveFrameToPng(0, file);
    var ok = _cdWaitFile(file);
    try { tmp.remove(); } catch (eRm) {}
    if (!ok) throw new Error("Could not render the picture");
    return outPath;
}

function _cdCompById(id) {
    var i, item;
    id = parseInt(id, 10);
    if (!id || !app.project) return null;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item && item.id === id && item instanceof CompItem) return item;
    }
    return null;
}

function _cdImportPic(path) {
    var file = new File(path);
    if (!file.exists) throw new Error("Missing edge picture");
    var io = new ImportOptions(file);
    return app.project.importFile(io);
}

function swissCardPrepare(raw) {
    try {
        if (!app.project) return _cdFail("Open a project");
        var spec = _cdParse(raw);
        var comp = _cdComp();
        var selected = _cdSelected(comp);
        var layer = null;
        var i;
        for (i = 0; i < selected.length; i++) {
            if (_cdCan(selected[i])) { layer = selected[i]; break; }
        }
        if (!layer) throw new Error("Select the front layer");
        var src = null;
        try { src = layer.source; } catch (eSrc) { src = null; }
        var anc = [0, 0];
        try { anc = layer.property("ADBE Transform Group").property("ADBE Anchor Point").value; } catch (eAnc) {}
        var dir = _cdOutDir();
        var stem = _cdSafeStem(layer.name);
        var frontPath = "";
        var frontReady = false;
        var clean = true;
        try { if (layer.mask && layer.mask.numProperties > 0) clean = false; } catch (eM) {}
        try { if (layer.property("ADBE Effect Parade").numProperties > 0) clean = false; } catch (eE) {}
        var srcPath = src ? _cdFilePath(src) : "";
        if (clean && _cdIsPicture(srcPath)) {
            frontPath = srcPath;
            frontReady = true;
        } else {
            frontPath = dir + "/" + stem + " front.png";
            _cdRenderLayer(comp, layer, frontPath);
            frontReady = true;
        }
        var backItem = _cdItemById(spec.backId);
        var backPath = frontPath;
        var backReady = true;
        if (backItem) {
            var backFile = (backItem instanceof FootageItem) ? _cdFilePath(backItem) : "";
            if (_cdIsPicture(backFile)) {
                backPath = backFile;
            } else if (backItem instanceof CompItem || backItem instanceof FootageItem) {
                backPath = dir + "/" + stem + " back.png";
                _cdRenderItem(backItem, 0, backPath);
            }
        }
        return _cdOk({
            frontPath: frontPath,
            backPath: backPath,
            frontReady: frontReady,
            backReady: backReady,
            anchorX: anc[0],
            anchorY: anc[1],
            layerIndex: layer.index,
            compId: comp.id,
            outDir: dir,
            stem: stem
        });
    } catch (e) {
        return _cdFail(_cdMsg(e));
    }
}

function swissCardBuild(raw) {
    var grouped = false;
    try {
        if (!app.project) return _cdFail("Open a project");
        var spec = _cdParse(raw);
        var comp = _cdCompById(spec.compId) || _cdComp();
        var layer = null;
        try { layer = comp.layer(parseInt(spec.layerIndex, 10)); } catch (eL) { layer = null; }
        if (!layer || !_cdCan(layer)) {
            var selected = _cdSelected(comp);
            var i;
            for (i = 0; i < selected.length; i++) {
                if (_cdCan(selected[i])) { layer = selected[i]; break; }
            }
        }
        if (!layer) throw new Error("Select the front layer");
        if (!spec.edges || !spec.edges.length) throw new Error("Could not build the picture edge");

        var thickness = _cdNum(spec.thickness, 10);
        if (thickness < 1) thickness = 1;
        if (thickness > 200) thickness = 200;
        var backItem = _cdItemById(spec.backId);
        var src = null;
        try { src = layer.source; } catch (eSrc) { src = null; }

        var w = 0;
        var h = 0;
        var anc = [0, 0];
        if (src) {
            w = src.width;
            h = src.height;
        }
        if (!(w > 0) || !(h > 0)) {
            try {
                var rect = layer.sourceRectAtTime(comp.time, false);
                w = Math.max(1, Math.ceil(rect.width));
                h = Math.max(1, Math.ceil(rect.height));
            } catch (eR) {}
        }
        if (!(w > 0) || !(h > 0)) throw new Error("Could not read the layer size");
        try { anc = layer.property("ADBE Transform Group").property("ADBE Anchor Point").value; } catch (eAnc) { anc = [w / 2, h / 2]; }
        if (!anc || anc.length < 2) anc = [w / 2, h / 2];

        var strip = _cdNum(spec.strip, _CD_STRIP);
        if (strip < 1) strip = _CD_STRIP;

        app.beginUndoGroup("ZwissKnife — Card");
        grouped = true;

        var keepRenderer = "";
        try { keepRenderer = String(comp.renderer || ""); } catch (eRen) {}

        var cardComp = app.project.items.addComp(
            _cdUniqueName(layer.name + " Card"),
            Math.max(4, Math.round(w)),
            Math.max(4, Math.round(h)),
            src && src.pixelAspect ? src.pixelAspect : 1,
            comp.duration,
            comp.frameRate
        );
        try { cardComp.comment = _CD_MARK; } catch (eC) {}
        try { cardComp.bgColor = [0, 0, 0]; } catch (eBg) {}
        try { if (keepRenderer) cardComp.renderer = keepRenderer; } catch (eCr) {}

        layer.copyToComp(cardComp);
        var front = cardComp.layer(1);
        if (!front) throw new Error("Could not copy the front layer");
        try { front.name = _CD_FRONT; } catch (eFn) {}
        try { front.startTime = 0; } catch (eSt) {}
        try { front.inPoint = 0; } catch (eIn) {}
        try { front.outPoint = cardComp.duration; } catch (eOut) {}

        var ctrl = cardComp.layers.addNull();
        ctrl.name = _CD_CTRL;
        ctrl.threeDLayer = true;
        ctrl.property("ADBE Transform Group").property("ADBE Position").setValue([anc[0], anc[1], 0]);

        _cdPlaceInner(front, ctrl, anc[0], anc[1]);

        var keepName = layer.name;
        try { layer.name = keepName + " ZK tmp"; } catch (eTmp) {}
        var thickHead = _cdThickExpr(comp.name);
        var si, specSide, edgeItem, sideLayer, dx, dy, len, ang, footW, footH, sx, rot;
        for (si = 0; si < spec.edges.length; si++) {
            specSide = spec.edges[si];
            if (!specSide || !specSide.path) continue;
            dx = _cdNum(specSide.x1, 0) - _cdNum(specSide.x0, 0);
            dy = _cdNum(specSide.y1, 0) - _cdNum(specSide.y0, 0);
            len = Math.sqrt(dx * dx + dy * dy);
            if (!(len > 0.5)) continue;
            ang = Math.atan2(dy, dx) * 180 / Math.PI;
            rot = _cdEdgeRot(ang);
            edgeItem = _cdImportPic(specSide.path);
            footW = edgeItem.width || _cdNum(specSide.width, strip);
            footH = edgeItem.height || strip;
            sideLayer = cardComp.layers.add(edgeItem);
            sideLayer.name = _CD_EDGE + (si + 1);
            _cdPlaceSide(
                sideLayer,
                ctrl,
                [footW / 2, footH / 2],
                [(_cdNum(specSide.x0, 0) + _cdNum(specSide.x1, 0)) / 2 - anc[0], (_cdNum(specSide.y0, 0) + _cdNum(specSide.y1, 0)) / 2 - anc[1], thickness / 2],
                rot[0],
                rot[1],
                rot[2]
            );
            sx = (len / Math.max(1, footW)) * 100;
            try { sideLayer.property("ADBE Transform Group").property("ADBE Scale").setValue([sx, 100, 100]); } catch (eSc0) {}
            try { sideLayer.property("ADBE Transform Group").property("ADBE Scale").expression = _cdSideScaleExpr(thickHead, 1, strip); } catch (eSc) {}
            try { sideLayer.property("ADBE Transform Group").property("ADBE Position").expression = _cdSidePosExpr(thickHead); } catch (eSp) {}
        }

        var backFlip = !(spec.backFlip === false || spec.backFlip === 0 || spec.backFlip === "false");
        var flipVertical = spec.flipVertical === true || spec.flipVertical === 1 || spec.flipVertical === "true";
        var backComp = app.project.items.addComp(
            _cdUniqueName(layer.name + " Back"),
            Math.max(4, Math.round(w)),
            Math.max(4, Math.round(h)),
            src && src.pixelAspect ? src.pixelAspect : 1,
            comp.duration,
            comp.frameRate
        );
        try { if (keepRenderer) backComp.renderer = keepRenderer; } catch (eBr) {}
        var pic = null;
        if (backItem && (backItem instanceof FootageItem || backItem instanceof CompItem)) {
            pic = backComp.layers.add(backItem);
            try { pic.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([pic.width / 2, pic.height / 2]); } catch (ePa) {}
            try { pic.property("ADBE Transform Group").property("ADBE Position").setValue([w / 2, h / 2]); } catch (ePp) {}
            _cdFitBack(pic, w, h);
        } else {
            var frontParent = null;
            try { frontParent = front.parent; } catch (eFpar) {}
            try { front.parent = null; } catch (eFun) {}
            front.copyToComp(backComp);
            try { front.parent = frontParent; } catch (eFre) {}
            pic = backComp.layer(1);
        }
        if (!pic) throw new Error("Could not build the back image");
        try { pic.name = _CD_BACK_PIC; } catch (ePn) {}
        try { pic.threeDLayer = false; } catch (eP3) {}
        try { pic.parent = null; } catch (ePpar) {}
        _cdClearMasks(pic);
        if (!(backItem && (backItem instanceof FootageItem || backItem instanceof CompItem))) {
            try { pic.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([pic.width / 2, pic.height / 2]); } catch (eFa) {}
            try { pic.property("ADBE Transform Group").property("ADBE Position").setValue([w / 2, h / 2]); } catch (eFp) {}
            try { pic.property("ADBE Transform Group").property("ADBE Scale").setValue([100, 100]); } catch (eFs) {}
            try { pic.property("ADBE Transform Group").property("ADBE Rotate Z").setValue(0); } catch (eFr) {}
        }
        try { pic.property("ADBE Transform Group").property("ADBE Scale").expression = _cdBackFlipExpr(comp.name, cardComp.name); } catch (eFe) {}

        var back = cardComp.layers.add(backComp);
        back.name = _CD_BACK;
        try { back.startTime = 0; } catch (eBs) {}
        _cdPlaceInner(back, ctrl, anc[0], anc[1]);
        _cdCopyMasksMapped(front, back);
        back.property("ADBE Transform Group").property("ADBE Rotate Y").setValue(180);
        _cdFlipMasksX(back);
        try {
            back.property("ADBE Transform Group").property("ADBE Position").expression =
                thickHead + "var p = value;\np[2] = t;\np;";
        } catch (eBp) {}
        try { back.moveToEnd(); } catch (eBe) {}
        try { front.moveToBeginning(); } catch (eFm) {}
        try { ctrl.moveToBeginning(); } catch (eCm) {}

        var outer = comp.layers.add(cardComp);
        outer.name = keepName;
        try { outer.startTime = layer.startTime; } catch (eOs) {}
        try { outer.inPoint = layer.inPoint; } catch (eOi) {}
        try { outer.outPoint = layer.outPoint; } catch (eOo) {}
        try { if (layer.parent) outer.parent = layer.parent; } catch (eOp) {}
        try { outer.threeDLayer = true; } catch (eO3) {}
        try { outer.collapseTransformation = true; } catch (eOc) {}
        try { outer.motionBlur = layer.motionBlur; } catch (eOm) {}
        try { outer.blendingMode = layer.blendingMode; } catch (eObl) {}
        try { outer.moveBefore(layer); } catch (eOb) {}

        var srcTr = layer.property("ADBE Transform Group");
        var dstTr = outer.property("ADBE Transform Group");
        try { dstTr.property("ADBE Anchor Point").setValue([anc[0], anc[1], 0]); } catch (eAa) {
            try { dstTr.property("ADBE Anchor Point").setValue([anc[0], anc[1]]); } catch (eAa2) {}
        }
        _cdCopyKeys(srcTr.property("ADBE Position"), dstTr.property("ADBE Position"));
        _cdCopyKeys(srcTr.property("ADBE Scale"), dstTr.property("ADBE Scale"));
        _cdCopyKeys(srcTr.property("ADBE Opacity"), dstTr.property("ADBE Opacity"));
        try {
            if (layer.threeDLayer) {
                _cdCopyKeys(srcTr.property("ADBE Rotate X"), dstTr.property("ADBE Rotate X"));
                _cdCopyKeys(srcTr.property("ADBE Rotate Y"), dstTr.property("ADBE Rotate Y"));
                _cdCopyKeys(srcTr.property("ADBE Rotate Z"), dstTr.property("ADBE Rotate Z"));
                _cdCopyKeys(srcTr.property("ADBE Orientation"), dstTr.property("ADBE Orientation"));
            } else {
                _cdCopyKeys(srcTr.property("ADBE Rotate Z"), dstTr.property("ADBE Rotate Z"));
            }
        } catch (eRot) {}

        _cdAddThickness(outer, thickness);
        _cdAddCheck(outer, _CD_BACK_FLIP, backFlip);
        _cdAddCheck(outer, _CD_FLIP_V, flipVertical);
        var cx = _cdNum(spec.centerX, anc[0]);
        var cy = _cdNum(spec.centerY, anc[1]);
        _cdCenterAnchor(outer, cx, cy);
        try { layer.remove(); } catch (eRm) {}
        try { outer.selected = true; } catch (eSel) {}
        try { if (keepRenderer && comp.renderer !== keepRenderer) comp.renderer = keepRenderer; } catch (eKeep) {}

        app.endUndoGroup();
        grouped = false;
        return _cdOk({ message: "Card · thickness " + thickness });
    } catch (e) {
        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return _cdFail(_cdMsg(e));
    }
}

if (typeof $ !== "undefined" && $.global) {
    $.global.swissCardInfo = swissCardInfo;
    $.global.swissCardPrepare = swissCardPrepare;
    $.global.swissCardBuild = swissCardBuild;
}
