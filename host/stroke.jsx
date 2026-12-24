/* ZwissKnife — stacked outline stroke on the selected layer. */

var _ST_MARK = "SK Stroke ";
var _ST_ORIG = "SK Stroke Original";
var _ST_WIDTH = 10;
var _ST_OPACITY = 100;
var _ST_COLOR = [1, 1, 1, 1];
var _ST_POS = 1;
var _ST_ID = "ZKStrokeCtrl2";
var _ST_HOST = "";
try {
    if (typeof $ !== "undefined" && $.fileName) _ST_HOST = new File($.fileName).parent.fsName;
} catch (eHost) { _ST_HOST = ""; }

function _stEnc(s) {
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

function _stFail(msg) {
    return '{"ok":false,"error":' + _stEnc(msg) + '}';
}

function _stOk(msg) {
    return '{"ok":true,"message":' + _stEnc(msg) + '}';
}

function _stMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _stQuote(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function _stComp() {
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

function _stFindComp(name) {
    var i, item;
    if (!app.project) return null;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem && item.name === name) return item;
    }
    return null;
}

function _stUniqueName(base) {
    var name = String(base || "Stroke");
    var n = 2;
    if (!_stFindComp(name)) return name;
    while (_stFindComp(name + " " + n)) n++;
    return name + " " + n;
}

function _stParade(layer) {
    try { return layer.property("ADBE Effect Parade"); } catch (e) { return null; }
}

function _stFindFx(layer, name) {
    var parade = _stParade(layer);
    var i, fx;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && fx.name === name) return fx;
    }
    return null;
}

function _stFindStrokeFx(layer, n) {
    var parade = _stParade(layer);
    var i, fx, match;
    var want = "Stroke " + n;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (fx.name === want && match === "Pseudo/" + _ST_ID) return fx;
    }
    return _stFindFx(layer, want);
}

function _stCount(layer) {
    var n = 0;
    while (_stFindStrokeFx(layer, n + 1) || _stFindFx(layer, "Stroke " + (n + 1) + " Color")) n++;
    return n;
}

function _stPresetFile() {
    var file = null;
    if (_ST_HOST) file = new File(_ST_HOST + "/stroke.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/stroke.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Stroke preset missing");
    return file;
}

function _stSetCtrl(fx, index, value) {
    try { fx.property("Pseudo/" + _ST_ID + "-" + index).setValue(value); } catch (eV) {}
}

function _stCanStroke(layer) {
    if (!layer) return false;
    try { if (layer.locked) return false; } catch (eL) {}
    try { if (layer instanceof CameraLayer || layer instanceof LightLayer) return false; } catch (eT) {}
    try { if (layer.adjustmentLayer) return false; } catch (eA) {}
    try { if (layer.nullLayer) return false; } catch (eN) {}
    try { if (layer.guideLayer) return false; } catch (eG) {}
    try { if (!layer.hasVideo && !(layer instanceof TextLayer) && !(layer instanceof ShapeLayer)) return false; } catch (eV) {}
    return true;
}

function _stStrokeCmd() {
    var names = ["Stroke", "Обводка", "Kontur", "Trazo"];
    var i, id;
    for (i = 0; i < names.length; i++) {
        try {
            id = app.findMenuCommandId(names[i]);
            if (id) return id;
        } catch (eId) {}
    }
    return 9008;
}

function _stEnableStroke(comp, layer) {
    var i, styles, stroke, cmd;
    styles = layer.property("ADBE Layer Styles");
    stroke = styles ? styles.property("frameFX/enabled") : null;
    if (stroke && stroke.canSetEnabled && stroke.enabled) return stroke;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eSel) {}
    }
    layer.selected = true;
    try { comp.openInViewer(); } catch (eOpen) {}
    cmd = _stStrokeCmd();
    app.executeCommand(cmd);
    styles = layer.property("ADBE Layer Styles");
    stroke = styles ? styles.property("frameFX/enabled") : null;
    if (!stroke || !stroke.enabled) throw new Error("Could not add a stroke to " + layer.name);
    return stroke;
}

function _stAddControls(layer, n) {
    var fx;
    layer.applyPreset(_stPresetFile());
    fx = _stFindStrokeFx(layer, n);
    if (!fx) {
        var parade = _stParade(layer);
        var i, cand, match;
        if (parade) {
            for (i = parade.numProperties; i >= 1; i--) {
                try { cand = parade.property(i); } catch (eCand) { cand = null; }
                if (!cand) continue;
                try { match = String(cand.matchName || ""); } catch (eMatch) { match = ""; }
                if (match === "Pseudo/" + _ST_ID) { fx = cand; break; }
            }
        }
    }
    if (!fx) throw new Error("Could not add Stroke controls");
    try { fx.name = "Stroke " + n; } catch (eName) {}
    fx = _stFindStrokeFx(layer, n) || fx;
    _stSetCtrl(fx, "0001", 1);
    _stSetCtrl(fx, "0002", _ST_COLOR);
    _stSetCtrl(fx, "0003", _ST_WIDTH);
    _stSetCtrl(fx, "0004", _ST_POS);
    _stSetCtrl(fx, "0005", _ST_OPACITY);
    return fx;
}

function _stRef(compName, layerName) {
    return 'comp("' + _stQuote(compName) + '").layer("' + _stQuote(layerName) + '")';
}

function _stCtrl(compName, layerName, n, index) {
    return _stRef(compName, layerName) + '.effect("Stroke ' + n + '")("Pseudo/' + _ST_ID + '-' + index + '")';
}

function _stWire(stroke, compName, layerName, n) {
    var on = _stCtrl(compName, layerName, n, "0001");
    try { stroke.property("frameFX/color").expression = _stCtrl(compName, layerName, n, "0002") + ";"; } catch (eC) {}
    try {
        stroke.property("frameFX/size").expression =
            'var x = ' + _stCtrl(compName, layerName, n, "0003") + ';\n' +
            '(' + on + ' == true || ' + on + ' == 1) ? x : 1;';
    } catch (eS) {}
    try {
        stroke.property("frameFX/opacity").expression =
            'var x = ' + _stCtrl(compName, layerName, n, "0005") + ';\n' +
            '(' + on + ' == true || ' + on + ' == 1) ? x : 0;';
    } catch (eO) {}
    try {
        stroke.property("frameFX/style").expression = _stCtrl(compName, layerName, n, "0004") + ";";
    } catch (eP) {
        try { stroke.property("frameFX/style").setValue(_ST_POS); } catch (eP2) {}
    }
}

function _stMark(layer, n) {
    try { layer.comment = _ST_MARK + n; } catch (eC) {}
}

function _stMarkIndex(layer) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (eC) { return 0; }
    if (c.indexOf(_ST_MARK) !== 0) return 0;
    return parseInt(c.substring(_ST_MARK.length), 10) || 0;
}

function _stRewireComp(comp, topName, outerName) {
    var i, layer, n, stroke, src;
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        n = _stMarkIndex(layer);
        if (n) {
            try {
                stroke = layer.property("ADBE Layer Styles").property("frameFX/enabled");
                if (stroke) _stWire(stroke, topName, outerName, n);
            } catch (eW) {}
        }
        try { src = layer.source; } catch (eS) { src = null; }
        if (src && src instanceof CompItem) _stRewireComp(src, topName, outerName);
    }
}

function _stOuterFrom(comp, pre, fallbackIndex) {
    var i, layer;
    try {
        layer = comp.layer(fallbackIndex);
        if (layer && layer.source === pre) return layer;
    } catch (eF) {}
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try { if (layer.source === pre) return layer; } catch (eS) {}
    }
    return null;
}

function _stContentLayer(pre) {
    if (!pre || pre.numLayers < 1) throw new Error("Stroke composition is empty");
    return pre.layer(1);
}

function _stMarkOriginal(layer) {
    try { layer.comment = _ST_ORIG; } catch (eC) {}
}

function _stFindOriginal(comp, outer) {
    var i, layer, below;
    if (!comp) return null;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try {
            if (layer !== outer && String(layer.comment || "") === _ST_ORIG) return layer;
        } catch (eC) {}
    }
    if (!outer) return null;
    try { below = comp.layer(outer.index + 1); } catch (eB) { below = null; }
    if (below && below !== outer) {
        try { if (!below.enabled) return below; } catch (eOn) {}
    }
    return null;
}

function _stParentOriginal(original, outer) {
    if (!original || !outer || original === outer) return;
    try {
        if (original.parent === outer) return;
    } catch (eSame) {}
    // Assigning parent keeps the layer in place. setParentWithJump leaves the
    // position values unchanged, so the original would jump.
    try { original.parent = outer; } catch (ePar) {}
}

function _stApplyOne(comp, layer) {
    var count = _stCount(layer);
    var next = count + 1;
    var moveAll = count === 0;
    var work = layer;
    var dup, pre, outer, inner, stroke, idx, preName;

    if (!_stCanStroke(layer)) throw new Error("Select a footage, text, shape or comp layer");

    if (count === 0) {
        dup = layer.duplicate();
        try { layer.enabled = false; } catch (eOff) {}
        try { layer.audioEnabled = false; } catch (eAud) {}
        try { layer.moveAfter(dup); } catch (eMove) {}
        _stMarkOriginal(layer);
        work = dup;
    }

    idx = work.index;
    preName = _stUniqueName(work.name + " Stroke");
    pre = comp.layers.precompose([idx], preName, moveAll);
    if (!pre) throw new Error("Could not precompose " + work.name);
    outer = _stOuterFrom(comp, pre, idx);
    if (!outer) throw new Error("Could not find the stroke layer");

    inner = _stContentLayer(pre);
    stroke = _stEnableStroke(pre, inner);
    _stMark(inner, next);
    try { stroke.property("frameFX/size").setValue(_ST_WIDTH); } catch (eW) {}
    try { stroke.property("frameFX/opacity").setValue(_ST_OPACITY); } catch (eO) {}
    try { stroke.property("frameFX/style").setValue(_ST_POS); } catch (eP) {}
    try { stroke.property("frameFX/color").setValue(_ST_COLOR); } catch (eC) {}

    if (count > 0) {
        // Controls stayed on the previous outer layer; precompose(false) keeps them here.
    }
    _stAddControls(outer, next);
    _stWire(stroke, comp.name, outer.name, next);
    if (count > 0) _stRewireComp(pre, comp.name, outer.name);

    _stParentOriginal(_stFindOriginal(comp, outer), outer);

    try { outer.selected = true; } catch (eSel) {}
    return outer;
}

function swissStroke() {
    var grouped = false;
    var comp, layers, i, made, names;
    try {
        if (!app.project) return _stFail("Open a project");
        comp = _stComp();
        layers = [];
        try {
            for (i = 0; i < comp.selectedLayers.length; i++) layers.push(comp.selectedLayers[i]);
        } catch (eSel) { layers = []; }
        if (!layers.length) return _stFail("Select a layer");

        layers.sort(function (a, b) { return b.index - a.index; });

        app.beginUndoGroup("ZwissKnife — Stroke");
        grouped = true;
        made = [];
        for (i = 0; i < layers.length; i++) {
            made.push(_stApplyOne(comp, layers[i]));
        }
        try { comp.openInViewer(); } catch (eView) {}
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eClr) {}
        }
        names = [];
        for (i = 0; i < made.length; i++) {
            if (!made[i]) continue;
            try { made[i].selected = true; } catch (eOn) {}
            names.push(made[i].name);
        }
        app.endUndoGroup();
        grouped = false;
        if (made.length === 1) return _stOk("Stroke " + _stCount(made[0]));
        return _stOk("Stroke on " + made.length + " layers");
    } catch (e) {
        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return _stFail(_stMsg(e));
    }
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.swissStroke = swissStroke;
}
