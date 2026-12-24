/* ZwissKnife Loop, loaded with this panel so the Loop tab can call zkLoop. */
/* ZwissKnife Loop — ExtendScript host (After Effects) */

var LM_TAG = "ZwissKnife Loop";

function _lmHasTag(expr) {
    expr = String(expr || "");
    return expr.indexOf(LM_TAG + ":") !== -1;
}
var LM_WIGGLE_FX = ["Wiggle Speed", "Wiggle Strength", "Wiggle FPS", "Wiggle Time Reference"];
var LM_SPIN_FX = ["Spin Speed", "Spin Distance", "Spin Origin X", "Spin Origin Y", "Spin Start Angle", "Spin FPS", "Spin Time Reference"];
var LM_ORBIT_FX = ["Orbit Speed", "Orbit Distance", "Orbit Origin X", "Orbit Origin Y", "Orbit Origin Z", "Orbit Trajectory", "Orbit Orientation", "Orbit Time Reference"];
var LM_REF_ITEMS = ["Composition", "Layer", "Markers"];

function zkLoopPing() {
    return '{"ok":true}';
}

function zkLoop(spec) {
    try {
        return _lmRun(spec);
    } catch (e) {
        var line = "";
        try { line = e.line ? " (line " + e.line + ")" : ""; } catch (e2) {}
        return _lmJson({ ok: false, error: String(e) + line });
    }
}

function _lmEscJson(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, " ").replace(/\n/g, " ").replace(/\t/g, " ");
}

function _lmJson(obj) {
    var msg = "";
    if (obj.message) msg = _lmEscJson(obj.message);
    var err = "";
    if (obj.error) err = _lmEscJson(obj.error);
    return '{"ok":' + (obj.ok ? "true" : "false") + ',"message":"' + msg + '","error":"' + err + '"}';
}

function _lmParse(spec) {
    var o;
    try { o = eval("(" + spec + ")"); } catch (e) { return null; }
    if (!o || !o.op) return null;
    return { op: String(o.op), ping: !!o.ping, alt: !!o.alt };
}

function _lmRun(spec) {
    var req = _lmParse(spec);
    if (!req) return _lmJson({ ok: false, error: "Bad request" });

    var comp = null;
    try {
        if (app.project && app.project.activeItem instanceof CompItem) comp = app.project.activeItem;
    } catch (eComp) {}
    if (!comp) return _lmJson({ ok: false, error: "Open a composition" });

    var layers = [];
    try { layers = comp.selectedLayers; } catch (eSel) { layers = []; }

    if (req.op === "markers") return req.alt ? _lmRemoveMarkers(comp, layers) : _lmMarkers(comp, layers);

    if (!layers || !layers.length) return _lmJson({ ok: false, error: "Select layers" });

    if (req.alt) return _lmRemove(comp, layers, req);

    app.beginUndoGroup("ZwissKnife Loop");
    var result;
    try {
        if (req.op === "wiggle" || req.op === "wiggle3d") result = _lmWiggle(comp, layers, req);
        else if (req.op === "spin") result = _lmSpin(comp, layers, req);
        else if (req.op === "orbit") result = _lmOrbit(comp, layers, req);
        else if (req.op === "keys") result = _lmKeys(comp, layers, req);
        else if (req.op === "item") result = _lmItem(comp, layers, req);
        else if (req.op === "clear") result = _lmClearAll(comp, layers);
        else result = _lmJson({ ok: false, error: "Unknown tool" });
    } catch (eRun) {
        app.endUndoGroup();
        throw eRun;
    }
    app.endUndoGroup();
    return result;
}

function _lmExpr(tag, body) {
    return "// " + LM_TAG + ":" + tag + "\n" + body;
}

function _lmLocked(layer) {
    try { return !!layer.locked; } catch (e) { return true; }
}

function _lmHasExpr(prop) {
    try { return !!(prop && prop.expression && String(prop.expression).length); } catch (e) { return false; }
}

function _lmIsOurs(prop, tag) {
    try { return _lmTagHit(prop.expression, tag); } catch (e) { return false; }
}

function _lmSetExpr(prop, expr) {
    var had = _lmHasExpr(prop);
    var ours = false;
    try { ours = _lmHasTag(prop.expression); } catch (e) {}
    prop.expression = expr;
    try { prop.expressionEnabled = true; } catch (e2) {}
    var err = "";
    try { err = String(prop.expressionError || ""); } catch (e3) { err = ""; }
    if (err) return "error:" + err;
    return (had && !ours) ? "replaced" : "set";
}

function _lmClearExpr(prop) {
    try {
        prop.expression = "";
        return true;
    } catch (e) { return false; }
}

function _lmTagHit(expr, tag) {
    var text = String(expr || "");
    var key = LM_TAG + ":" + tag;
    var i = text.indexOf(key);
    var after = "";
    if (i < 0) return false;
    after = String(expr).charAt(i + key.length);
    return !after || after === " " || after === "\n" || after === "\r";
}

function _lmSavedOut(expr) {
    var key = " out=";
    var i = String(expr || "").indexOf(key);
    var s = "";
    var c, n;
    if (i < 0) return -1;
    i += key.length;
    while (i < expr.length) {
        c = expr.charAt(i);
        if ((c >= "0" && c <= "9") || c === "." || c === "-") {
            s += c;
            i++;
        } else break;
    }
    n = parseFloat(s);
    if (isNaN(n) || n < 0) return -1;
    return n;
}

function _lmIsTimeRemap(prop) {
    try { return prop.matchName === "ADBE Time Remapping"; } catch (e) { return false; }
}

function _lmRestoreTimeRemap(layer, tag) {
    var tr = null;
    var expr = "";
    var saved = -1;
    try {
        if (!layer.timeRemapEnabled) return false;
        tr = layer.property("ADBE Time Remapping");
    } catch (e) { return false; }
    if (!tr) return false;
    try { expr = String(tr.expression || ""); } catch (e2) { expr = ""; }
    if (tag) {
        if (!_lmTagHit(expr, tag)) return false;
    } else if (!_lmHasTag(expr)) return false;
    saved = _lmSavedOut(expr);
    try { tr.expression = ""; } catch (e3) {}
    try { layer.timeRemapEnabled = false; } catch (e4) { return 0; }
    if (saved >= 0) {
        try { layer.outPoint = saved; } catch (e5) { saved = -1; }
    }
    return saved >= 0 ? 2 : 1;
}

function _lmJoinItemKeys(layer, tr, frame, outT) {
    var vStart;
    try {
        if (tr.numKeys < 1) return false;
        vStart = tr.keyValue(1);
        tr.addKey(outT - frame);
        tr.setValueAtTime(outT, vStart);
    } catch (eK) {
        return false;
    }
    try { return tr.numKeys >= 3; } catch (e2) { return false; }
}

function _lmWriteItemLoop(layer, comp, ping) {
    var tr = null;
    var frame = comp.frameDuration;
    var tag = ping ? "itemPing" : "item";
    var outT = layer.outPoint;
    var exprNow = "";
    var savedOut = -1;
    try {
        if (layer.timeRemapEnabled) tr = layer.property("ADBE Time Remapping");
    } catch (e0) { tr = null; }
    if (tr) {
        try { exprNow = String(tr.expression || ""); } catch (eEx) { exprNow = ""; }
        if (_lmHasTag(exprNow)) {
            savedOut = _lmSavedOut(exprNow);
            if (savedOut >= 0) outT = savedOut;
        }
    }
    try { layer.timeRemapEnabled = false; } catch (eOff) {}
    try { layer.outPoint = outT; } catch (eLen) {}
    try { layer.timeRemapEnabled = true; } catch (eOn) { return 0; }
    try { tr = layer.property("ADBE Time Remapping"); } catch (eP) { tr = null; }
    if (!tr || !tr.canSetExpression) return 0;
    var joined = _lmJoinItemKeys(layer, tr, frame, outT);
    _lmSetExpr(tr, _lmExpr(tag + " out=" + outT, ping ? "loopOut('pingpong');" : "loopOut();"));
    try {
        if (layer.outPoint < comp.duration - frame * 0.5) layer.outPoint = comp.duration;
    } catch (eOut) {}
    return joined ? 2 : 1;
}

function _lmFindFx(layer, name) {
    var fx, i, p;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return null; }
    if (!fx) return null;
    for (i = 1; i <= fx.numProperties; i++) {
        p = fx.property(i);
        if (p && p.name === name) return p;
    }
    return null;
}

function _lmSlider(layer, name, value) {
    var s = _lmFindFx(layer, name);
    if (s) return s;
    s = layer.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
    s.name = name;
    try { s.property(1).setValue(value); } catch (e) {}
    return s;
}

function _lmMenu(layer, name) {
    var fx = null;
    var s = null;
    var menu = null;
    var created = false;
    var i, p, idx;
    try { fx = layer.property("ADBE Effect Parade"); } catch (eFx) { return null; }
    if (!fx) return null;
    for (i = 1; i <= fx.numProperties; i++) {
        p = fx.property(i);
        if (p && p.name === name) return p;
    }
    for (i = 1; i <= fx.numProperties; i++) {
        p = fx.property(i);
        try {
            if (p.matchName === "ADBE Dropdown Control" && String(p.name).indexOf("Dropdown") === 0) {
                s = p;
                break;
            }
        } catch (e0) {}
    }
    if (!s) {
        try { s = fx.addProperty("ADBE Dropdown Control"); } catch (eAdd) { return null; }
        created = true;
    }
    if (!s) return null;
    try { idx = s.propertyIndex; } catch (eI) { idx = 0; }
    if (!(idx >= 1)) return s;
    try { s = fx.property(idx); } catch (eR) { return s; }
    try { menu = s.property(1); } catch (eP) { menu = null; }
    if (created && menu) {
        try { menu.setPropertyParameters(LM_REF_ITEMS); } catch (e) {}
        try { s = fx.property(idx); } catch (eR2) {}
        try { menu = s.property(1); } catch (eP2) { menu = null; }
        try { if (menu) menu.setValue(1); } catch (eV) {}
    }
    try { s = fx.property(idx); } catch (eR3) {}
    try { s.name = name; } catch (eN) {}
    try { s = fx.property(idx); } catch (eR4) {}
    try { if (s.name !== name) s.name = name; } catch (eN2) {}
    try { s = fx.property(idx); } catch (eR5) {}
    return s;
}

function _lmFxName(fx, fallback) {
    try { if (fx && fx.name) return String(fx.name); } catch (e) {}
    return fallback;
}

function _lmCheck(layer, name) {
    var s = _lmFindFx(layer, name);
    if (s) return s;
    s = layer.property("ADBE Effect Parade").addProperty("ADBE Checkbox Control");
    s.name = name;
    try { s.property(1).setValue(0); } catch (e) {}
    return s;
}

function _lmIsLeftoverMenu(p) {
    var n = "";
    var m = "";
    try { m = String(p.matchName || ""); } catch (e) { return false; }
    if (m !== "ADBE Dropdown Control") return false;
    try { n = String(p.name || ""); } catch (e2) { return false; }
    if (n.indexOf("Time Reference") !== -1) return true;
    if (n.indexOf("Dropdown") === 0) return true;
    return false;
}

function _lmRemoveMenus(layer) {
    var fx, i, p, n;
    n = 0;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return 0; }
    if (!fx) return 0;
    for (i = fx.numProperties; i >= 1; i--) {
        p = fx.property(i);
        if (!p || !_lmIsLeftoverMenu(p)) continue;
        try { p.remove(); n++; } catch (e2) {}
    }
    return n;
}

function _lmRemoveNamed(layer, names) {
    var fx, i, p, k;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!fx) return;
    for (i = fx.numProperties; i >= 1; i--) {
        p = fx.property(i);
        if (!p) continue;
        for (k = 0; k < names.length; k++) {
            if (p.name === names[k]) {
                try { p.remove(); } catch (e2) {}
                break;
            }
        }
    }
    _lmRemoveMenus(layer);
}

function _lmXform(layer, match) {
    try { return layer.property("ADBE Transform Group").property(match); } catch (e) { return null; }
}

function _lmPropLayer(prop) {
    try { return prop.propertyGroup(prop.propertyDepth); } catch (e) { return null; }
}

function _lmSelectedProps(comp) {
    var all = [];
    var out = [];
    var i, p;
    try { all = comp.selectedProperties; } catch (e) { all = []; }
    if (!all) return out;
    for (i = 0; i < all.length; i++) {
        p = all[i];
        try {
            if (p.propertyType === PropertyType.PROPERTY && p.canSetExpression) out.push(p);
        } catch (e2) {}
    }
    return out;
}

function _lmWalk(group, list) {
    var n, i, p, kind;
    if (!group) return;
    try { kind = group.propertyType; } catch (e) { return; }
    if (kind === PropertyType.PROPERTY) {
        list.push(group);
        return;
    }
    try { n = group.numProperties; } catch (e2) { return; }
    for (i = 1; i <= n; i++) {
        try { p = group.property(i); } catch (e3) { continue; }
        _lmWalk(p, list);
    }
}

function _lmLayerProps(layer) {
    var list = [];
    _lmWalk(layer, list);
    return list;
}

function _lmScanMarkers(src) {
    return "  for (lmI = 1; lmI <= " + src + ".numKeys; lmI++) {\n" +
        "    lmMk = " + src + ".key(lmI);\n" +
        "    if (lmMk.comment == \"Loop Start\") lmMarkA = lmMk.time;\n" +
        "    if (lmMk.comment == \"Loop End\") lmMarkB = lmMk.time;\n" +
        "  }\n";
}

function _lmUseMarkers(extra) {
    var block = "  var lmMarkA = -1;\n" +
        "  var lmMarkB = -1;\n" +
        "  var lmI;\n" +
        "  var lmMk;\n" +
        _lmScanMarkers("marker");
    if (extra) {
        block += "  if (!(lmMarkA >= 0 && lmMarkB > lmMarkA)) {\n" +
            "    lmMarkA = -1;\n" +
            "    lmMarkB = -1;\n" +
            _lmScanMarkers(extra) +
            "  }\n";
    }
    block += "  if (!(lmMarkA >= 0 && lmMarkB > lmMarkA)) {\n" +
        "    lmMarkA = -1;\n" +
        "    lmMarkB = -1;\n" +
        _lmScanMarkers("thisComp.marker") +
        "  }\n" +
        "  if (lmMarkA >= 0 && lmMarkB > lmMarkA) {\n" +
        "    lmStart = lmMarkA;\n" +
        "    lmDur = Math.max(lmMarkB - lmMarkA, thisComp.frameDuration);\n" +
        "    lmHold = 1;\n" +
        "  }\n";
    return block;
}

function _lmRefHead(effectCall) {
    return "var lmPick = " + effectCall + ";\n" +
        "var lmRef = lmPick;\n" +
        "if (lmPick == \"Layer\") lmRef = 2;\n" +
        "if (lmPick == \"Markers\") lmRef = 3;\n" +
        "var lmStart = 0;\n" +
        "var lmDur = Math.max(thisComp.duration, thisComp.frameDuration);\n" +
        "var lmHold = 0;\n" +
        "if (lmRef == 2) {\n" +
        "  lmStart = inPoint;\n" +
        "  lmDur = Math.max(outPoint - inPoint, thisComp.frameDuration);\n" +
        "} else if (lmRef == 3) {\n";
}

function _lmHoldWrap() {
    return "var lmT = lmNow - lmStart;\n" +
        "if (lmHold > 0) {\n" +
        "  if (lmT < 0) lmT = 0;\n" +
        "  if (lmT > lmDur) lmT = lmDur;\n" +
        "} else {\n" +
        "  lmT = lmT - Math.floor(lmT / lmDur) * lmDur;\n" +
        "  if (lmT < 0) lmT += lmDur;\n" +
        "}\n";
}

function _lmClock(prefix, refName) {
    var ref = refName ? String(refName) : (prefix + " Time Reference");
    return _lmRefHead(_skFxOrExpr("", prefix, ref, ref, "Menu")) +
        _lmUseMarkers("") +
        "}\n" +
        "var lmFps = " + _skFxOrExpr("", prefix, prefix + " FPS") + ";\n" +
        "var lmNow = time;\n" +
        "if (lmFps > 0.5 && lmFps < thisComp.frameRate - 0.01) lmNow = Math.floor(time * lmFps) / lmFps;\n" +
        _lmHoldWrap();
}

function _lmCompAnchor(layer) {
    var a, pt;
    try { a = _lmXform(layer, "ADBE Anchor Point").value; } catch (e) { a = [0, 0, 0]; }
    try {
        if (a && a.length > 2) pt = layer.toComp([a[0], a[1], a[2]]);
        else pt = layer.toComp([a[0], a[1]]);
    } catch (e2) {
        try { pt = _lmXform(layer, "ADBE Position").value; } catch (e3) { pt = [0, 0, 0]; }
    }
    if (!pt || pt.length < 2) pt = [0, 0, 0];
    if (pt.length < 3) pt = [pt[0], pt[1], 0];
    return pt;
}

function _lmWorldAnchor(layer) {
    var a, pt;
    try { a = _lmXform(layer, "ADBE Anchor Point").value; } catch (e) { a = [0, 0, 0]; }
    try {
        if (a && a.length > 2) pt = layer.toWorld([a[0], a[1], a[2]]);
        else pt = layer.toWorld([a[0], a[1], 0]);
    } catch (e2) {
        try { pt = _lmXform(layer, "ADBE Position").value; } catch (e3) { pt = [0, 0, 0]; }
    }
    if (!pt || pt.length < 2) pt = [0, 0, 0];
    if (pt.length < 3) pt = [pt[0], pt[1], 0];
    return pt;
}

function _lmWiggleBody(threeD, scalar, refName) {
    var end = (scalar || threeD)
        ? "linear(lmT, 0, lmDur, lmA, lmB);"
        : "var lmW = linear(lmT, 0, lmDur, lmA, lmB);\nif (lmW.length > 2) lmW = [lmW[0], lmW[1], value[2]];\nlmW;";
    return _lmClock("Wiggle", refName) +
        "var lmFreq = Math.max(0, " + _skFxOrExpr("", "Wiggle", "Wiggle Speed") + ");\n" +
        "var lmAmp = " + _skFxOrExpr("", "Wiggle", "Wiggle Strength") + ";\n" +
        "var lmA = wiggle(lmFreq, lmAmp, 1, 0.5, lmStart + lmT);\n" +
        "var lmB = wiggle(lmFreq, lmAmp, 1, 0.5, lmStart + lmT - lmDur);\n" +
        end;
}

function _lmIsScalar(prop) {
    try { return typeof prop.value === "number"; } catch (e) { return false; }
}

function _lmWiggleProps(layer, threeD) {
    var props = [];
    var pos = _lmXform(layer, "ADBE Position");
    var scale = _lmXform(layer, "ADBE Scale");
    var rot = _lmXform(layer, "ADBE Rotate Z");
    var op = _lmXform(layer, "ADBE Opacity");
    var x, y, z;
    if (pos && pos.dimensionsSeparated) {
        x = _lmXform(layer, "ADBE Position_0");
        y = _lmXform(layer, "ADBE Position_1");
        z = _lmXform(layer, "ADBE Position_2");
        if (x) props.push(x);
        if (y) props.push(y);
        if (threeD && z) props.push(z);
    } else if (pos) {
        props.push(pos);
    }
    if (scale) props.push(scale);
    if (rot) props.push(rot);
    if (op) props.push(op);
    return props;
}

function _lmWiggle(comp, layers, req) {
    var threeD = req.op === "wiggle3d";
    var done = 0;
    var i, p, layer, props, how, refFx, refName, exprArr, exprNum;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        if (_lmLocked(layer)) continue;
        if (threeD) {
            try { layer.threeDLayer = true; } catch (e3) {}
        }
        _skApplyCompact(layer, "wiggle.ffx", "Pseudo/ZKWiggle", "Wiggle");
        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKWiggle"), "Pseudo/ZKWiggle", "0002", threeD ? 80 : 40);
        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKWiggle"), "Pseudo/ZKWiggle", "0003", comp.frameRate);
        refName = "Wiggle Time Reference";
        exprArr = _lmExpr(req.op, _lmWiggleBody(threeD, false, refName));
        exprNum = _lmExpr(req.op, _lmWiggleBody(threeD, true, refName));
        props = _lmWiggleProps(layer, threeD);
        for (p = 0; p < props.length; p++) {
            if (!props[p].canSetExpression) continue;
            how = _lmSetExpr(props[p], _lmIsScalar(props[p]) ? exprNum : exprArr);
            if (how && String(how).indexOf("error:") === 0) return _lmJson({ ok: false, error: String(how).substring(6) });
            if (how) done++;
        }
    }
    if (!done) return _lmJson({ ok: false, error: "Nothing here can take a wiggle" });
    return _lmJson({
        ok: true,
        message: (threeD ? "3D wiggle" : "Wiggle") + " on " + done + (done === 1 ? " property" : " properties") + " · Speed, Strength, FPS, Time Reference"
    });
}

function _lmSpin(comp, layers, req) {
    var done = 0;
    var i, layer, pos, rot, pt, how, refFx, refName, posExpr, rotExpr;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        if (_lmLocked(layer)) continue;
        pos = _lmXform(layer, "ADBE Position");
        rot = _lmXform(layer, "ADBE Rotate Z");
        if (!pos || !rot || !pos.canSetExpression || !rot.canSetExpression) continue;
        if (pos.dimensionsSeparated) return _lmJson({ ok: false, error: "Position dimensions are separated on " + layer.name });
        pt = _lmCompAnchor(layer);
        _skApplyCompact(layer, "lm-spin.ffx", "Pseudo/ZKLmSpin", "Spin");
        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKLmSpin"), "Pseudo/ZKLmSpin", "0003", pt[0]);
        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKLmSpin"), "Pseudo/ZKLmSpin", "0004", pt[1]);
        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKLmSpin"), "Pseudo/ZKLmSpin", "0006", comp.frameRate);
        refName = "Spin Time Reference";
        posExpr = _lmExpr("spin", _lmClock("Spin", refName) +
            "var lmSpeed = " + _skFxOrExpr("", "Spin", "Spin Speed") + ";\n" +
            "var lmDist = " + _skFxOrExpr("", "Spin", "Spin Distance") + ";\n" +
            "var lmOx = " + _skFxOrExpr("", "Spin", "Spin Origin X") + ";\n" +
            "var lmOy = " + _skFxOrExpr("", "Spin", "Spin Origin Y") + ";\n" +
            "var lmAng = (" + _skFxOrExpr("", "Spin", "Spin Start Angle") + " + (lmT / lmDur) * lmSpeed * 360) * Math.PI / 180;\n" +
            "var lmP = [lmOx + Math.cos(lmAng) * lmDist, lmOy + Math.sin(lmAng) * lmDist];\n" +
            "if (hasParent) lmP = parent.fromComp(lmP);\n" +
            "if (value.length && value.length > 2) lmP = [lmP[0], lmP[1], value[2]];\n" +
            "lmP;");
        rotExpr = _lmExpr("spin", _lmClock("Spin", refName) +
            "value + " + _skFxOrExpr("", "Spin", "Spin Start Angle") + " + (lmT / lmDur) * " + _skFxOrExpr("", "Spin", "Spin Speed") + " * 360;");
        how = _lmSetExpr(pos, posExpr);
        if (how && String(how).indexOf("error:") === 0) return _lmJson({ ok: false, error: String(how).substring(6) });
        how = _lmSetExpr(rot, rotExpr);
        if (how && String(how).indexOf("error:") === 0) return _lmJson({ ok: false, error: String(how).substring(6) });
        done++;
    }
    if (!done) return _lmJson({ ok: false, error: "Nothing here can spin" });
    return _lmJson({
        ok: true,
        message: "Spin on " + done + (done === 1 ? " layer" : " layers") + " · Distance 0 stays put · Speed is turns per loop"
    });
}

function _lmEsc(name) {
    return String(name).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function _lmFindLayer(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === name) return comp.layer(i);
    }
    return null;
}

function _lmUniqueNullName(comp, base) {
    var name = base;
    var n = 2;
    while (_lmFindLayer(comp, name)) {
        name = base + " " + n;
        n++;
    }
    return name;
}

function _lmIsOrbitNull(layer) {
    try { return !!(layer.nullLayer && layer.name.indexOf("Orbit ") === 0); } catch (e) { return false; }
}

function _lmOrbitHead(ctrlName, refName) {
    var ref = refName ? String(refName) : "Orbit Time Reference";
    return "var lmCtrl = thisComp.layer(\"" + _lmEsc(ctrlName) + "\");\n" +
        _lmRefHead(_skFxOrExpr("lmCtrl", "Orbit", ref, ref, "Menu")) +
        _lmUseMarkers("lmCtrl.marker") +
        "}\n" +
        "var lmNow = time;\n" +
        _lmHoldWrap() +
        "var lmSpeed = " + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Speed") + ";\n";
}

function _lmOrbit(comp, layers, req) {
    var done = 0;
    var i, layer, pos, rot, ctrl, pt, p, body, name, refFx, refName;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        if (_lmLocked(layer)) continue;
        if (_lmIsOrbitNull(layer)) continue;
        pos = _lmXform(layer, "ADBE Position");
        rot = _lmXform(layer, "ADBE Rotate Z");
        if (!pos || !pos.canSetExpression) continue;
        if (pos.dimensionsSeparated) return _lmJson({ ok: false, error: "Position dimensions are separated on " + layer.name });
        try { layer.threeDLayer = true; } catch (e3) {}
        try { p = pos.value; } catch (eP) { p = [comp.width / 2, comp.height / 2, 0]; }
        pt = _lmWorldAnchor(layer);

        name = "Orbit " + layer.name;
        ctrl = _lmFindLayer(comp, name);
        if (!ctrl) {
            ctrl = comp.layers.addNull(comp.duration);
            ctrl.name = _lmUniqueNullName(comp, name);
            try { ctrl.moveBefore(layer); } catch (eMove) {}
            try { ctrl.threeDLayer = true; } catch (eN) {}
            try { if (layer.parent) ctrl.parent = layer.parent; } catch (ePar) {}
            try {
                if (p.length > 2) ctrl.position.setValue([p[0], p[1], p[2]]);
                else ctrl.position.setValue([p[0], p[1], 0]);
            } catch (ePos) {}
        }
        _skApplyCompact(ctrl, "orbit.ffx", "Pseudo/ZKOrbit", "Orbit");
        _skSetCompact(_skFindMatch(ctrl, "Pseudo/ZKOrbit"), "Pseudo/ZKOrbit", "0003", pt[0]);
        _skSetCompact(_skFindMatch(ctrl, "Pseudo/ZKOrbit"), "Pseudo/ZKOrbit", "0004", pt[1]);
        _skSetCompact(_skFindMatch(ctrl, "Pseudo/ZKOrbit"), "Pseudo/ZKOrbit", "0005", pt[2]);
        refName = "Orbit Time Reference";

        body = _lmOrbitHead(ctrl.name, refName) +
            "var lmDist = " + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Distance") + ";\n" +
            "var lmOx = " + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Origin X") + ";\n" +
            "var lmOy = " + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Origin Y") + ";\n" +
            "var lmOz = " + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Origin Z") + ";\n" +
            "var lmTilt = " + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Trajectory") + " * Math.PI / 180;\n" +
            "var lmAng = (lmT / lmDur) * lmSpeed * Math.PI * 2;\n" +
            "var lmX = Math.cos(lmAng) * lmDist;\n" +
            "var lmY = Math.sin(lmAng) * lmDist;\n" +
            "var lmP = [lmOx + lmX, lmOy + lmY * Math.cos(lmTilt), lmOz + lmY * Math.sin(lmTilt)];\n" +
            "if (hasParent) lmP = parent.fromWorld(lmP);\n" +
            "lmP;";
        _lmSetExpr(pos, _lmExpr("orbit", body));
        if (rot && rot.canSetExpression) {
            _lmSetExpr(rot, _lmExpr("orbit", _lmOrbitHead(ctrl.name, refName) +
                "if (" + _skFxOrExpr("lmCtrl", "Orbit", "Orbit Orientation", "Orbit Orientation", "Checkbox") + " < 1) value;\n" +
                "else value + (lmT / lmDur) * lmSpeed * 360;"));
        }
        done++;
    }
    if (!done) return _lmJson({ ok: false, error: "Nothing here can orbit" });
    return _lmJson({
        ok: true,
        message: "Orbit on " + done + (done === 1 ? " layer" : " layers") + " · controls are on the null above · Speed is turns per loop"
    });
}

function _lmSkipKeyProp(prop) {
    var name = "";
    try { name = prop.matchName; } catch (e) { return true; }
    if (name === "ADBE Marker") return true;
    if (name === "ADBE Time Remapping") return true;
    return false;
}

function _lmKeys(comp, layers, req) {
    var picked = _lmSelectedProps(comp);
    var kind = req.ping ? "pingpong" : "cycle";
    var tag = req.ping ? "keysPing" : "keys";
    var expr = _lmExpr(tag, "loopOut('" + kind + "');");
    var done = 0;
    var i, p;
    if (!picked.length) return _lmJson({ ok: false, error: "Select one or more properties" });
    for (i = 0; i < picked.length; i++) {
        p = picked[i];
        try { if (p.numKeys < 2 || !p.canSetExpression) continue; } catch (e2) { continue; }
        if (_lmSkipKeyProp(p)) continue;
        try { if (_lmLocked(_lmPropLayer(p))) continue; } catch (eLock) { continue; }
        _lmSetExpr(p, expr);
        done++;
    }
    if (!done) return _lmJson({ ok: false, error: "Need a property with at least 2 keyframes" });
    return _lmJson({
        ok: true,
        message: (req.ping ? "Ping-pong" : "Loop") + " on " + done + (done === 1 ? " property" : " properties") + " · loopOut('" + kind + "')"
    });
}

function _lmSourceDur(layer) {
    try {
        if (layer.source && layer.source.duration > 0.01) return layer.source.duration;
    } catch (e) {}
    return 0;
}

function _lmTrimmed(layer) {
    var dur = _lmSourceDur(layer);
    if (!(dur > 0.05)) return false;
    var start = 0;
    try { start = layer.startTime; } catch (e) { start = 0; }
    if (layer.inPoint > start + 0.02) return true;
    if (layer.outPoint < start + dur - 0.02) return true;
    return false;
}

function _lmItemSource(layer) {
    try {
        if (layer.nullLayer) return false;
        if (layer.source && layer.source.mainSource && layer.source.mainSource instanceof SolidSource) return false;
        if (layer.timeRemapEnabled) return true;
        return layer.canSetTimeRemapEnabled === true;
    } catch (e) { return false; }
}

function _lmUniqueCompName(base) {
    var name = base;
    var n = 2;
    var i, item;
    function exists(nm) {
        if (!app.project) return false;
        for (i = 1; i <= app.project.numItems; i++) {
            item = app.project.item(i);
            if (item instanceof CompItem && item.name === nm) return true;
        }
        return false;
    }
    while (exists(name)) {
        name = base + " " + n;
        n++;
    }
    return name;
}

function _lmPrecomp(comp, layer) {
    var idx = layer.index;
    var trim = Math.max(layer.outPoint - layer.inPoint, comp.frameDuration);
    var name = _lmUniqueCompName("Loop Item");
    var created = null;
    var outer = null;
    var inner = null;
    var shift = 0;
    try { created = comp.layers.precompose([idx], name, true); } catch (e) { return null; }
    try { outer = comp.layer(idx); } catch (e2) { outer = null; }
    if (!created || !outer) return null;
    try { inner = created.layer(1); } catch (e3) { inner = null; }
    if (inner) {
        try { shift = inner.inPoint; } catch (eIn) { shift = 0; }
        try {
            inner.startTime = inner.startTime - shift;
            created.duration = trim;
        } catch (e4) {}
    }
    return { layer: outer, dur: trim };
}

function _lmItem(comp, layers, req) {
    var done = 0;
    var joined = 0;
    var pre = 0;
    var skipped = 0;
    var i, layer, outer, packed, wrote;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        if (_lmLocked(layer)) { skipped++; continue; }
        if (!_lmItemSource(layer)) { skipped++; continue; }
        outer = layer;
        if (_lmTrimmed(layer)) {
            packed = _lmPrecomp(comp, layer);
            if (packed && packed.layer) {
                outer = packed.layer;
                pre++;
            }
        }
        wrote = _lmWriteItemLoop(outer, comp, req.ping);
        if (wrote) done++;
        else skipped++;
        if (wrote === 2) joined++;
    }
    if (!done) return _lmJson({ ok: false, error: "Select a footage layer or a precomp" });
    var msg = (req.ping ? "Ping-pong" : "Loop") + " on " + done + (done === 1 ? " layer" : " layers") + " · Time Remap, " + (req.ping ? "loopOut('pingpong')" : "loopOut()");
    if (joined) msg += " · loop continues past the last key";
    if (pre) msg += " · trimmed clip precomposed";
    msg += " · layer extended to the end of the comp";
    return _lmJson({ ok: true, message: msg });
}

function _lmMarkerGroup(layer) {
    try { if (layer && layer.marker) return layer.marker; } catch (e) {}
    try { return layer.property("ADBE Marker"); } catch (e2) { return null; }
}

function _lmStampMarkers(group, startT, endT) {
    if (!group) return 0;
    _lmStripMarkers(group);
    group.setValueAtTime(startT, new MarkerValue("Loop Start"));
    group.setValueAtTime(endT, new MarkerValue("Loop End"));
    return 1;
}

function _lmStripMarkers(group) {
    var i, comment, n;
    n = 0;
    if (!group) return 0;
    for (i = group.numKeys; i >= 1; i--) {
        try { comment = group.keyValue(i).comment; } catch (e) { comment = ""; }
        if (comment === "Loop Start" || comment === "Loop End") {
            try { group.removeKey(i); n++; } catch (e2) {}
        }
    }
    return n;
}

function _lmMarkers(comp, layers) {
    var i, layer, group, how, added, startT, endT;
    if (!layers || !layers.length) return _lmJson({ ok: false, error: "Select a layer" });
    added = 0;
    app.beginUndoGroup("ZwissKnife Loop Markers");
    try {
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (_lmLocked(layer)) continue;
            group = _lmMarkerGroup(layer);
            try { startT = layer.inPoint; } catch (eI) { startT = 0; }
            try { endT = comp.time; } catch (eS) { endT = startT; }
            endT = Math.round(endT / comp.frameDuration) * comp.frameDuration;
            if (!(endT > startT)) endT = startT + comp.frameDuration;
            how = _lmStampMarkers(group, startT, endT);
            if (how) added++;
        }
    } catch (e2) {
        app.endUndoGroup();
        throw e2;
    }
    app.endUndoGroup();
    if (!added) return _lmJson({ ok: false, error: "Select a layer" });
    return _lmJson({ ok: true, message: "Loop Start at the layer start, Loop End on the playhead" });
}

function _lmRemoveMarkers(comp, layers) {
    var i, n;
    n = 0;
    app.beginUndoGroup("ZwissKnife Loop Markers");
    try {
        n += _lmStripMarkers(comp.markerProperty);
        if (layers) {
            for (i = 0; i < layers.length; i++) n += _lmStripMarkers(_lmMarkerGroup(layers[i]));
        }
    } catch (e2) {
        app.endUndoGroup();
        throw e2;
    }
    app.endUndoGroup();
    if (!n) return _lmJson({ ok: false, error: "No Loop Start or Loop End markers" });
    return _lmJson({ ok: true, message: "Loop Start and Loop End removed" });
}

function _lmRemove(comp, layers, req) {
    var op = req.op;
    if (op === "orbit") return _lmRemoveOrbit(comp, layers);
    var tag = op;
    if (op === "keys") tag = req.ping ? "keysPing" : "keys";
    if (op === "item") tag = req.ping ? "itemPing" : "item";
    var cleared = 0;
    var restoredLen = 0;
    var i, k, layer, props, p, targets, restored;
    app.beginUndoGroup("ZwissKnife Loop Remove");
    try {
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (_lmLocked(layer)) continue;
            if (op === "item") {
                restored = _lmRestoreTimeRemap(layer, tag);
                if (restored) cleared++;
                if (restored === 2) restoredLen++;
            }
            if (op === "keys") {
                targets = _lmSelectedProps(comp);
                props = [];
                for (k = 0; k < targets.length; k++) {
                    if (_lmPropLayer(targets[k]) === layer) props.push(targets[k]);
                }
                if (!props.length) props = _lmLayerProps(layer);
            } else {
                props = _lmLayerProps(layer);
            }
            for (k = 0; k < props.length; k++) {
                p = props[k];
                if (op === "item" && _lmIsTimeRemap(p)) continue;
                if (_lmIsOurs(p, tag)) {
                    if (_lmClearExpr(p)) cleared++;
                }
            }
            if ((op === "wiggle" || op === "wiggle3d") && !_lmLayerTagged(layer, "wiggle") && !_lmLayerTagged(layer, "wiggle3d")) {
                _lmRemoveNamed(layer, LM_WIGGLE_FX);
            }
            if (op === "spin" && !_lmLayerTagged(layer, "spin")) _lmRemoveNamed(layer, LM_SPIN_FX);
        }
    } catch (e) {
        app.endUndoGroup();
        throw e;
    }
    app.endUndoGroup();
    if (!cleared) return _lmJson({ ok: false, error: "Nothing from this tool to remove" });
    var msg = "Removed " + cleared + (cleared === 1 ? " expression" : " expressions");
    if (op === "item") {
        msg += " · Time Remap off";
        if (restoredLen) msg += ", layer length restored";
    }
    return _lmJson({ ok: true, message: msg });
}

function _lmOrbitName(expr) {
    var key = "thisComp.layer(\"";
    var i = expr.indexOf(key);
    var name = "";
    if (i < 0) return "";
    i += key.length;
    while (i < expr.length) {
        if (expr.charAt(i) === "\\" && i + 1 < expr.length) {
            name += expr.charAt(i + 1);
            i += 2;
            continue;
        }
        if (expr.charAt(i) === "\"") break;
        name += expr.charAt(i);
        i++;
    }
    return name;
}

function _lmClearAll(comp, layers) {
    var cleared = 0;
    var fx = 0;
    var remap = 0;
    var restoredLen = 0;
    var leftNull = 0;
    var marks = 0;
    var i, k, layer, props, p, expr, name, ctrl, before, restored;
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        if (_lmLocked(layer)) continue;
        marks += _lmStripMarkers(_lmMarkerGroup(layer));
        restored = _lmRestoreTimeRemap(layer, "");
        if (restored) remap++;
        if (restored === 2) restoredLen++;
        if (_lmIsOrbitNull(layer)) {
            leftNull++;
            cleared += _lmClearOrbit(comp, layer);
            before = _lmCountNamed(layer, LM_ORBIT_FX);
            _lmRemoveNamed(layer, LM_ORBIT_FX);
            fx += before;
            continue;
        }
        props = _lmLayerProps(layer);
        for (k = 0; k < props.length; k++) {
            p = props[k];
            try { expr = String(p.expression || ""); } catch (e) { expr = ""; }
            if (!_lmHasTag(expr)) continue;
            name = _lmOrbitName(expr);
            if (_lmClearExpr(p)) cleared++;
            if (!name) continue;
            ctrl = _lmFindLayer(comp, name);
            if (!ctrl) continue;
            before = _lmCountNamed(ctrl, LM_ORBIT_FX);
            _lmRemoveNamed(ctrl, LM_ORBIT_FX);
            fx += before;
        }
        before = _lmCountNamed(layer, LM_WIGGLE_FX);
        _lmRemoveNamed(layer, LM_WIGGLE_FX);
        fx += before;
        before = _lmCountNamed(layer, LM_SPIN_FX);
        _lmRemoveNamed(layer, LM_SPIN_FX);
        fx += before;
    }
    marks += _lmStripMarkers(comp.markerProperty);
    if (!cleared && !fx && !remap && !marks) return _lmJson({ ok: false, error: "Nothing from ZwissKnife Loop on the selection" });
    var msg = "Removed ZwissKnife Loop";
    if (cleared) msg += " · " + cleared + (cleared === 1 ? " expression" : " expressions");
    if (remap) {
        msg += " · Time Remap off";
        if (restoredLen) msg += ", layer length restored";
    }
    if (leftNull) msg += " · orbit null stays";
    if (marks) msg += " · markers removed";
    return _lmJson({ ok: true, message: msg });
}

function _lmCountNamed(layer, names) {
    var n = 0;
    var k;
    for (k = 0; k < names.length; k++) {
        if (_lmFindFx(layer, names[k])) n++;
    }
    return n;
}

function _lmLayerTagged(layer, tag) {
    var props = _lmLayerProps(layer);
    var i;
    for (i = 0; i < props.length; i++) {
        if (_lmIsOurs(props[i], tag)) return true;
    }
    return false;
}

function _lmRemoveOrbit(comp, layers) {
    var nulls = [];
    var i, n, cleared;
    for (i = 0; i < layers.length; i++) {
        if (_lmIsOrbitNull(layers[i])) nulls.push(layers[i]);
    }
    if (!nulls.length) return _lmJson({ ok: false, error: "Select the orbit null, then Alt-click" });
    cleared = 0;
    app.beginUndoGroup("ZwissKnife Loop Remove");
    try {
        for (n = 0; n < nulls.length; n++) {
            cleared += _lmClearOrbit(comp, nulls[n]);
            _lmRemoveNamed(nulls[n], LM_ORBIT_FX);
        }
    } catch (e) {
        app.endUndoGroup();
        throw e;
    }
    app.endUndoGroup();
    if (!cleared) return _lmJson({ ok: true, message: "Orbit controls removed from the null" });
    return _lmJson({ ok: true, message: "Orbit removed · null stays in the comp" });
}

function _lmClearOrbit(comp, ctrl) {
    var i, k, layer, props, p, expr, cleared;
    cleared = 0;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer === ctrl) continue;
        props = _lmLayerProps(layer);
        for (k = 0; k < props.length; k++) {
            p = props[k];
            try { expr = String(p.expression || ""); } catch (e) { expr = ""; }
            if ((expr.indexOf(LM_TAG + ":orbit") !== -1) && expr.indexOf(ctrl.name) !== -1) {
                if (_lmClearExpr(p)) cleared++;
            }
        }
    }
    return cleared;
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.zkLoopPing = zkLoopPing;
    $.global.zkLoop = zkLoop;
}

