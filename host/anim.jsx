/* ZwissKnife — animation tools: bend, delay, fade, blink, spin, stop motion, connect. */

var _AN_HOST = "";
var _AN_BEND_ID = "ZKSwissBendTool";
try {
    if (typeof $ !== "undefined" && $.fileName) _AN_HOST = new File($.fileName).parent.fsName;
} catch (eAnHost) { _AN_HOST = ""; }
if (typeof _skApplyCompact !== "function") {
    try { $.evalFile(new File((_AN_HOST || new File($.fileName).parent.fsName) + "/compact.jsx")); } catch (eCompact) {}
}

function _anEnc(s) {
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

function _anMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _anFail(msg) {
    return '{"ok":false,"error":' + _anEnc(msg) + '}';
}

function _anOk(msg, extra) {
    var out = '{"ok":true,"message":' + _anEnc(msg);
    if (extra) out += "," + extra;
    return out + "}";
}

function _anParse(raw) {
    if (raw == null || raw === "") return {};
    if (typeof raw === "object") return raw;
    try { return JSON.parse(String(raw)); } catch (e) { return {}; }
}

function _anNum(v, fallback) {
    var n = parseFloat(v);
    return isNaN(n) ? fallback : n;
}

function _anInt(v, fallback) {
    var n = parseInt(v, 10);
    return isNaN(n) ? fallback : n;
}

function _anRun(title, fn) {
    var grouped = false;
    var result;
    try {
        if (!app.project) return _anFail("Open a project");
        app.beginUndoGroup("ZwissKnife — " + title);
        grouped = true;
        result = fn();
    } catch (e) {
        result = _anFail(_anMsg(e));
    }
    if (grouped) {
        try { app.endUndoGroup(); } catch (eEnd) {}
    }
    return result;
}

function _anComp() {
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

function _anSelected(comp) {
    var out = [];
    var sel, i;
    try { sel = comp.selectedLayers; } catch (e) { sel = []; }
    if (!sel) return out;
    for (i = 0; i < sel.length; i++) out.push(sel[i]);
    return out;
}

function _anLayers() {
    var layers = _anSelected(_anComp());
    if (!layers.length) throw new Error("Select layers in the timeline");
    return layers;
}

function _anParade(layer) {
    try { return layer.property("ADBE Effect Parade"); } catch (e) { return null; }
}

function _anFindFx(layer, name) {
    var parade = _anParade(layer);
    var i, fx;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && fx.name === name) return fx;
    }
    return null;
}

function _anHasFx(layer, name) {
    return !!_anFindFx(layer, name);
}

function _anAddFx(layer, match, name) {
    var parade = _anParade(layer);
    var fx;
    if (!parade) throw new Error("This layer cannot take effects");
    fx = _anFindFx(layer, name);
    if (fx) return fx;
    try { fx = parade.addProperty(match); } catch (eAdd) { fx = null; }
    if (!fx) throw new Error("Could not add " + name);
    try { fx.name = name; } catch (eName) {}
    return fx;
}

function _anSlider(layer, name, value) {
    var fx = _anAddFx(layer, "ADBE Slider Control", name);
    var prop = fx.property("ADBE Slider Control-0001");
    if (!prop) throw new Error("Could not add " + name);
    if (value != null) prop.setValue(value);
    return fx;
}

function _anCheck(layer, name, value) {
    var fx = _anAddFx(layer, "ADBE Checkbox Control", name);
    var prop = fx.property("ADBE Checkbox Control-0001");
    if (!prop) throw new Error("Could not add " + name);
    if (value != null) prop.setValue(value ? 1 : 0);
    return fx;
}

function _anAngle(layer, name, value) {
    var fx = _anAddFx(layer, "ADBE Angle Control", name);
    var prop = fx.property("ADBE Angle Control-0001");
    if (!prop) throw new Error("Could not add " + name);
    if (value != null) prop.setValue(value);
    return fx;
}

function _anColor(layer, name, rgb) {
    var fx = _anAddFx(layer, "ADBE Color Control", name);
    var prop = fx.property("ADBE Color Control-0001");
    if (!prop) throw new Error("Could not add " + name);
    if (rgb) prop.setValue(rgb);
    return fx;
}

function _anPoint(layer, name, xy) {
    var fx = _anAddFx(layer, "ADBE Point Control", name);
    var prop = fx.property("ADBE Point Control-0001");
    if (!prop) throw new Error("Could not add " + name);
    if (xy) prop.setValue(xy);
    return fx;
}

function _anLayerCtrl(layer, name, targetIndex) {
    var fx = _anAddFx(layer, "ADBE Layer Control", name);
    var prop = fx.property("ADBE Layer Control-0001");
    if (!prop) throw new Error("Could not add " + name);
    if (targetIndex != null) prop.setValue(targetIndex);
    return fx;
}

function _anFreshDropdown(layer) {
    var parade = _anParade(layer);
    var i, fx, match, name;
    if (!parade) return null;
    for (i = parade.numProperties; i >= 1; i--) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        try { name = String(fx.name || ""); } catch (eName) { name = ""; }
        if (match.indexOf("Pseudo/@@") === 0 && name.indexOf("Dropdown Menu Control") === 0) return fx;
    }
    return null;
}

function _anDropdown(layer, name, items, index) {
    var fx = _anFindFx(layer, name);
    var prop;
    var matches = ["ADBE Dropdown Control", "ADBE Dropdown Menu Control"];
    var m;
    if (!fx) {
        for (m = 0; m < matches.length; m++) {
            try { fx = _anParade(layer).addProperty(matches[m]); } catch (eDrop) { fx = null; }
            if (fx) break;
        }
        if (fx) {
            try {
                prop = fx.property(1);
                if (prop && prop.setPropertyParameters) prop.setPropertyParameters(items);
            } catch (eItems) {}
            fx = _anFindFx(layer, name) || _anFreshDropdown(layer);
            if (fx) {
                try { fx.name = name; } catch (eName) {}
            }
        }
    }
    if (!fx) {
        fx = _anSlider(layer, name, index);
        return fx;
    }
    try {
        prop = fx.property(1);
        if (prop && index != null) prop.setValue(index);
    } catch (eSet) {}
    return fx;
}

function _anWrite(prop, expr) {
    if (!prop) return false;
    try {
        if (prop.canSetExpression === false) return false;
    } catch (eCan) {}
    prop.expression = expr;
    try { prop.expressionEnabled = true; } catch (eOn) {}
    return true;
}

function _anUnlocked(layer, fn) {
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

function _anQuote(s) {
    return '"' + String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function _anIsCamOrLight(layer) {
    try { if (layer instanceof CameraLayer) return true; } catch (eCam) {}
    try { if (layer.matchName === "ADBE Light Layer") return true; } catch (eLight) {}
    return false;
}

function _anTransform(layer, match) {
    var group = null;
    try { group = layer.property("ADBE Transform Group"); } catch (eGroup) { group = null; }
    if (!group) return null;
    try { return group.property(match); } catch (eProp) { return null; }
}

function _anCountMsg(done, one, many) {
    if (done === 1) return one;
    return many.replace("{n}", String(done));
}

/* ---------- Bend ---------- */

function _anBendPointFn() {
    return [
        "function bendPct(layer, p) {",
        "  r = layer.sourceRectAtTime(time);",
        "  x = r.left + r.width * p[0] / 100;",
        "  y = r.top + r.height * p[1] / 100;",
        "  return layer.toComp([x, y], time);",
        "}"
    ].join("\n");
}

function _anBendStartExpr() {
    return [
        _anBendPointFn(),
        'fx = effect("Bend Tool");',
        'dir = fx("Direction").value;',
        'sty = fx("Style").value;',
        "if (sty == 3) { center = 50; flip = false; }",
        'else { center = 0; flip = fx("Flip").value; }',
        "if (sty == 2) {",
        "  if (dir == 1) { rFix = flip ? 0.7 : 0; fix = 0.2; }",
        "  else { rFix = 0.2; fix = -2; }",
        "} else { rFix = 0; fix = 0; }",
        "up = bendPct(thisLayer, [50, -fix / 2]);",
        "down = bendPct(thisLayer, [50, 100 + fix - center]);",
        "left = bendPct(thisLayer, [fix / 2 + center, 50]);",
        "right = bendPct(thisLayer, [100 - rFix, 50]);",
        "if (flip) pos = (dir == 1) ? right : up;",
        "else pos = (dir == 1) ? left : down;",
        "pos;"
    ].join("\n");
}

function _anBendEndExpr() {
    return [
        _anBendPointFn(),
        "function bendExtend(len, rot, dir) {",
        "  add = (dir == 1) ? 0 : 90;",
        "  rad = degreesToRadians(rot + add);",
        "  return [len * Math.cos(rad), len * Math.sin(rad)];",
        "}",
        "function bendMeasure(w, h, size, dir, rot) {",
        "  ratio = w / h;",
        "  if (ratio < 1.56 && ratio > 1) t = ratio * 1.4292;",
        "  else if (h >= w) t = (dir == 1) ? (h / w) * 1.4292 : ratio * 1.4292;",
        "  else if (w > h && ratio < 1.56) t = ratio * 1.4292;",
        "  else if (dir == 2) t = ratio * 1.4292;",
        "  else return [0, 0];",
        "  return bendExtend(size * t, rot, dir);",
        "}",
        'fx = effect("Bend Tool");',
        'dir = fx("Direction").value;',
        'sty = fx("Style").value;',
        "if (sty == 3) { center = 50; flip = false; }",
        'else { center = 0; flip = fx("Flip").value; }',
        "up = bendPct(thisLayer, [50, -center]);",
        "down = bendPct(thisLayer, [50, 100 + center]);",
        "left = bendPct(thisLayer, [center, 50]);",
        "right = bendPct(thisLayer, [100 + center, 50]);",
        "w = length(left, right);",
        "h = length(up, down);",
        "if (w == 0) w = 1;",
        "if (h == 0) h = 1;",
        "L = thisLayer;",
        "rot = L.rotation;",
        "while (L.hasParent) { rot += L.parent.rotation; L = L.parent; }",
        "if (flip) pos = (dir == 1) ? left - bendMeasure(w, h, w, dir, rot) : down + bendMeasure(w, h, h, dir, rot);",
        "else pos = (dir == 1) ? right + bendMeasure(w, h, w, dir, rot) : up - bendMeasure(w, h, h, dir, rot);",
        "pos;"
    ].join("\n");
}

function _anPresetFile(name) {
    var file = null;
    if (_AN_HOST) file = new File(_AN_HOST + "/" + name);
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/" + name); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error(name + " preset missing");
    return file;
}

function _anBendPresetFile() {
    return _anPresetFile("bend-tool.ffx");
}

function _anFindMatch(layer, matchName, effectName) {
    var parade = _anParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === matchName || (effectName && fx.name === effectName)) return fx;
    }
    return null;
}

function _anApplyDummy(layer, fileName, matchName, effectName) {
    var fx = _anFindMatch(layer, matchName, effectName);
    var comp = null;
    if (fx) return fx;
    try { comp = layer.containingComp; } catch (eComp) { comp = null; }
    _anSelectOnly(comp, layer);
    layer.applyPreset(_anPresetFile(fileName));
    fx = _anFindMatch(layer, matchName, effectName);
    if (!fx) throw new Error("Could not add " + effectName);
    try { fx.name = effectName; } catch (eName) {}
    return fx;
}

function _anRestoreSel(comp, layers) {
    var i;
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    for (i = 0; i < layers.length; i++) {
        try { layers[i].selected = true; } catch (eOn) {}
    }
}

function _anFindBendTool(layer) {
    var parade = _anParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === "Pseudo/" + _AN_BEND_ID || fx.name === "Bend Tool") return fx;
    }
    return null;
}

function _anSelectOnly(comp, layer) {
    var i, other;
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        try {
            other = comp.layer(i);
            other.selected = other === layer;
        } catch (eSel) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _anBendLayer(layer) {
    var grow, bend, start, end, pre, distort, tool, comp;
    if (_anIsCamOrLight(layer)) return false;
    if (_anFindBendTool(layer) && (_anHasFx(layer, "CC Bend It") || _anHasFx(layer, "(fx) CC Bend It"))) return false;
    _anUnlocked(layer, function () {
        try { comp = layer.containingComp; } catch (eComp) { comp = null; }
        _anSelectOnly(comp, layer);
        if (!_anFindBendTool(layer)) layer.applyPreset(_anBendPresetFile());
        tool = _anFindBendTool(layer);
        if (!tool) throw new Error("Could not add Bend Tool");
        try { tool.name = "Bend Tool"; } catch (eName) {}
        grow = _anAddFx(layer, "ADBE GROW BOUNDS", "(fx) Grow Bounds");
        try { grow.property("ADBE GROW BOUNDS-0001").setValue(500); } catch (eGrow) {}
        bend = _anAddFx(layer, "CC Bend It", "(fx) CC Bend It");
        try { start = bend.property("CC Bend It-0002") || bend.property("Start"); } catch (eS) { start = null; }
        try { end = bend.property("CC Bend It-0003") || bend.property("End"); } catch (eE) { end = null; }
        try { pre = bend.property("CC Bend It-0004") || bend.property("Render Prestart"); } catch (eP) { pre = null; }
        try { distort = bend.property("CC Bend It-0005") || bend.property("Distort"); } catch (eD) { distort = null; }
        try { if (start) start.setValue([0, 0]); } catch (eS0) {}
        try { if (end) end.setValue([0, 0]); } catch (eE0) {}
        _anWrite(bend.property("CC Bend It-0001") || bend.property("Bend"), [
            'fx = effect("Bend Tool");',
            'b = fx("Bend Power").value;',
            "if (b == 0) b = 0.01;",
            'fx("Flip").value ? -b : b;'
        ].join("\n"));
        _anWrite(start, _anBendStartExpr());
        _anWrite(end, _anBendEndExpr());
        _anWrite(pre, 'effect("Bend Tool")("Style").value == 2 ? 4 : 3;');
        if (distort) {
            try { distort.setValue(2); } catch (eDist) {}
        }
    });
    return true;
}

function swissAnimBend() {
    return _anRun("Bend", function () {
        var comp = _anComp();
        var layers = _anLayers();
        var done = 0;
        var i;
        for (i = 0; i < layers.length; i++) {
            if (_anBendLayer(layers[i])) done++;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < layers.length; i++) {
            try { layers[i].selected = true; } catch (eOn) {}
        }
        if (!done) throw new Error("Select a layer that can take Bend");
        return _anOk(_anCountMsg(done, "Bend", "Bend on {n} layers"));
    });
}

/* ---------- Spin ---------- */

function _anSpinLayer(layer) {
    var rot = _anTransform(layer, "ADBE Rotate Z");
    if (!rot) return false;
    if (_anFindMatch(layer, "Pseudo/ZKSpinControl1", "Spin")) return false;
    _anUnlocked(layer, function () {
        _anApplyDummy(layer, "spin.ffx", "Pseudo/ZKSpinControl1", "Spin");
        _anWrite(rot, [
            'fx = effect("Spin");',
            'if (!fx("Enable").value) value;',
            "else {",
            '  dir = fx("Reverse").value ? -1 : 1;',
            '  value + fx("Calibration").value + dir * fx("Speed(sec)").value * time;',
            "}"
        ].join("\n"));
    });
    return true;
}

function swissAnimSpin() {
    return _anRun("Spin", function () {
        var comp = _anComp();
        var layers = _anLayers();
        var done = 0;
        var i;
        for (i = 0; i < layers.length; i++) {
            if (_anSpinLayer(layers[i])) done++;
        }
        _anRestoreSel(comp, layers);
        if (!done) throw new Error("Select a layer with Rotation");
        return _anOk(_anCountMsg(done, "Spin", "Spin on {n} layers"));
    });
}

/* ---------- Auto Fader ---------- */

function _anFadeExpr(kind) {
    var pair = kind === "audio";
    return [
        "val = value;",
        "function fadeDur(ctrl) {",
        '  d = ctrl("Duration").value;',
        '  if (ctrl("Time").value == 1) d = framesToTime(d);',
        "  return d;",
        "}",
        "function fadeAmt(t, a, b, linearOn) {",
        "  return linearOn ? linear(t, a, b, 0, 1) : ease(t, a, b, 0, 1);",
        "}",
        'inn = effect("Auto Fader - IN");',
        'outt = effect("Auto Fader - OUT");',
        'inOn = inn("Enable").value;',
        'inStart = inn("Start Value").value;',
        'inEnd = inn("End Value").value;',
        "inDur = fadeDur(inn);",
        'inLin = inn("Interpolation").value == 1;',
        'outOn = outt("Enable").value;',
        'outStart = outt("Start Value").value;',
        'outEnd = outt("End Value").value;',
        "outDur = fadeDur(outt);",
        'outLin = outt("Interpolation").value == 1;',
        "if (inOn && time <= inPoint + inDur) {",
        "  a = fadeAmt(time, inPoint, inPoint + inDur, inLin);",
        "  val = " + (pair ? "[linear(a, 0, 1, inStart, inEnd), linear(a, 0, 1, inStart, inEnd)]" : "linear(a, 0, 1, inStart, inEnd)") + ";",
        "} else if (outOn && time >= outPoint - outDur) {",
        "  a = fadeAmt(time, outPoint - outDur, outPoint, outLin);",
        "  val = " + (pair ? "[linear(a, 0, 1, outStart, outEnd), linear(a, 0, 1, outStart, outEnd)]" : "linear(a, 0, 1, outStart, outEnd)") + ";",
        "} else if (inOn || outOn) {",
        "  val = " + (pair ? "[inEnd, inEnd]" : "inEnd") + ";",
        "}",
        "val;"
    ].join("\n");
}

function _anFadeLayer(layer) {
    var opac = _anTransform(layer, "ADBE Opacity");
    var audio = null;
    var hasAudio = false;
    var blend, mixer;
    try { hasAudio = !!layer.hasAudio; } catch (eAud) { hasAudio = false; }
    if (hasAudio) {
        try { audio = layer.property("ADBE Audio Group").property("ADBE Audio Levels"); } catch (eLv) { audio = null; }
    }
    if (!opac && !audio) return false;
    if (_anFindMatch(layer, "Pseudo/ZKFadeInCtrl01", "Auto Fader - IN")) return false;
    _anUnlocked(layer, function () {
        try { _anSelectOnly(layer.containingComp, layer); } catch (eSel) {}
        layer.applyPreset(_anPresetFile("auto-fader.ffx"));
        if (!_anFindMatch(layer, "Pseudo/ZKFadeInCtrl01", "Auto Fader - IN")) throw new Error("Could not add Auto Fader");
        if (opac) {
            blend = _anAddFx(layer, "ADBE Blend", "(Fade Effect)");
            try { blend.property("ADBE Blend-0003").setValue(100); } catch (eBl) {}
            _anWrite(blend.property("ADBE Blend-0003"), _anFadeExpr("opacity"));
        }
        if (audio) {
            mixer = _anAddFx(layer, "ADBE Aud Stereo Mixer", "(Fade Effect - Audio)");
            _anWrite(mixer.property("ADBE Aud Stereo Mixer-0001"), _anFadeExpr("level"));
            _anWrite(mixer.property("ADBE Aud Stereo Mixer-0002"), 'effect("(Fade Effect - Audio)")("Left Level");');
        }
    });
    return true;
}

function swissAnimAutoFader() {
    return _anRun("Auto Fader", function () {
        var comp = _anComp();
        var layers = _anLayers();
        var done = 0;
        var i;
        for (i = 0; i < layers.length; i++) {
            if (_anFadeLayer(layers[i])) done++;
        }
        _anRestoreSel(comp, layers);
        if (!done) throw new Error("Select a layer that can fade");
        return _anOk(_anCountMsg(done, "Auto Fader", "Auto Fader on {n} layers"));
    });
}

/* ---------- Blinker Flicker ---------- */

function _anBlinkDrive(enableIndex, minIndex, maxIndex) {
    return [
        'fx = effect("Blinker Flicker");',
        "speed = fx(3).value;",
        "custom = fx(5).value;",
        "minV = fx(" + minIndex + ").value;",
        "maxV = fx(" + maxIndex + ").value;",
        "if (!fx(1).value || !fx(" + enableIndex + ").value) value;",
        "else if (fx(2).value == 1) {",
        "  rate = (speed == 6) ? custom : [5, 2.5, 1, 0.75, 0.5][Math.max(0, Math.min(4, speed - 1))];",
        "  (Math.sin(time * rate * 10) < 0) ? minV : maxV;",
        "} else {",
        "  n = (speed == 6) ? Math.max(1, Math.round(custom)) : [2, 6, 10, 15, 25][Math.max(0, Math.min(4, speed - 1))];",
        "  seed = Math.floor(timeToFrames(time) / n);",
        "  (Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1 < 0.5) ? minV : maxV;",
        "}"
    ].join("\n");
}

function _anBlinkLayer(layer) {
    var blend, tint, exposure;
    try { if (layer.locked) return false; } catch (eLock) {}
    if (_anIsCamOrLight(layer)) return false;
    if (_anFindMatch(layer, "Pseudo/ZKBlinkerCtrl1", "Blinker Flicker")) return false;
    if (!_anTransform(layer, "ADBE Opacity")) return false;
    _anUnlocked(layer, function () {
        _anApplyDummy(layer, "blinker.ffx", "Pseudo/ZKBlinkerCtrl1", "Blinker Flicker");
        blend = _anAddFx(layer, "ADBE Blend", "(fx) Transparency");
        try { blend.property("ADBE Blend-0003").setValue(100); } catch (eBl) {}
        _anWrite(blend.property("ADBE Blend-0003"), _anBlinkDrive(10, 11, 12));
        tint = _anAddFx(layer, "ADBE Tint", "(fx) Color");
        try { tint.property("ADBE Tint-0003").setValue(0); } catch (eTint) {}
        _anWrite(tint.property("ADBE Tint-0001"), _anBlinkDrive(15, 16, 17));
        _anWrite(tint.property("ADBE Tint-0002"), 'effect("(fx) Color")(1);');
        _anWrite(tint.property("ADBE Tint-0003"), 'fx = effect("Blinker Flicker"); (fx(1).value && fx(15).value) ? 100 : 0;');
        exposure = _anAddFx(layer, "ADBE Exposure2", "(fx) Exposure");
        _anWrite(exposure.property("ADBE Exposure2-0003"), [
            'fx = effect("Blinker Flicker");',
            "if (!fx(1).value || !fx(20).value) 0;",
            "else {",
            _anBlinkDrive(20, 21, 22),
            "}"
        ].join("\n"));
    });
    return true;
}

function swissAnimBlinker() {
    return _anRun("Blinker Flicker", function () {
        var comp = _anComp();
        var layers = _anLayers();
        var done = 0;
        var i;
        for (i = 0; i < layers.length; i++) {
            if (_anBlinkLayer(layers[i])) done++;
        }
        _anRestoreSel(comp, layers);
        if (!done) throw new Error("Select an unlocked layer that can blink");
        return _anOk(_anCountMsg(done, "Blinker Flicker", "Blinker Flicker on {n} layers"));
    });
}

/* ---------- Stop Motion ---------- */

function _anFindNamed(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === name) return comp.layer(i);
    }
    return null;
}

function _anStopCtrl(comp) {
    var layer = _anFindNamed(comp, "Stop Motion Controls") || _anFindNamed(comp, "Stop Motion");
    if (!layer) {
        layer = comp.layers.addNull();
        layer.name = "Stop Motion Controls";
        try { layer.guideLayer = true; } catch (eGuide) {}
    }
    if (!_anFindMatch(layer, "Pseudo/ZKStopMotion01", "Stop Motion Controls")) {
        _anApplyDummy(layer, "stop-motion.ffx", "Pseudo/ZKStopMotion01", "Stop Motion Controls");
    }
    return layer;
}

function _anStopFx() {
    return 'fx = thisComp.layer("Stop Motion Controls").effect("Stop Motion Controls");';
}

function _anStopJitter(kind) {
    var amount = kind === "rot" ? "Random Rotation" : "Random Position";
    return [
        _anStopFx(),
        'if (!fx("Enable").value) value;',
        "else {",
        '  fps = Math.max(1, fx("Frame rate").value);',
        '  amp = fx("' + amount + '").value * fx("Sensitivity").value / 100;',
        '  soft = fx("Softness").value;',
        "  t = Math.floor(time * fps) / fps;",
        "  seedRandom(Math.round(t * fps) + " + (kind === "rot" ? "17" : "3") + ", true);",
        kind === "rot"
            ? "  n = random(-amp, amp);"
            : "  n = [random(-amp, amp), random(-amp, amp)];",
        "  if (soft > 0) {",
        "    seedRandom(Math.round(t * fps) + " + (kind === "rot" ? "31" : "9") + ", true);",
        kind === "rot"
            ? "    n = n * (1 - soft / 100) + random(-amp, amp) * (soft / 100);"
            : "    n = [n[0] * (1 - soft / 100) + random(-amp, amp) * (soft / 100), n[1] * (1 - soft / 100) + random(-amp, amp) * (soft / 100)];",
        "  }",
        "  value + n;",
        "}"
    ].join("\n");
}

function _anStopLayer(layer) {
    var pos, rot, post;
    if (layer.name === "Stop Motion" || layer.name === "Stop Motion Controls") return false;
    if (_anIsCamOrLight(layer)) return false;
    pos = _anTransform(layer, "ADBE Position");
    rot = _anTransform(layer, "ADBE Rotate Z");
    if (!pos && !rot) return false;
    _anUnlocked(layer, function () {
        post = _anAddFx(layer, "ADBE Posterize Time", "Stop Motion Time");
        _anWrite(post.property("ADBE Posterize Time-0001"), [
            _anStopFx(),
            'fx("Enable").value ? Math.max(1, fx("Frame rate").value) : thisComp.frameRate;'
        ].join("\n"));
        if (pos) _anWrite(pos, _anStopJitter("pos"));
        if (rot) _anWrite(rot, _anStopJitter("rot"));
    });
    return true;
}

function _anStopCamera(comp) {
    var cam = null;
    var i, layer, opac;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try {
            if (layer instanceof CameraLayer) { cam = layer; break; }
        } catch (eCam) {}
    }
    if (!cam) {
        cam = comp.layers.addCamera("Stop Motion Camera", [comp.width / 2, comp.height / 2]);
    }
    _anUnlocked(cam, function () {
        _anWrite(_anTransform(cam, "ADBE Position"), [
            _anStopFx(),
            'if (!fx("Enable").value || !fx("Enable Camera").value) value;',
            "else {",
            '  fps = Math.max(1, fx("Frame rate").value);',
            '  amp = fx("Camera Shake").value;',
            "  t = Math.floor(time * fps);",
            "  seedRandom(t + 41, true);",
            "  value + [random(-amp, amp), random(-amp, amp), 0];",
            "}"
        ].join("\n"));
        _anWrite(_anTransform(cam, "ADBE Rotate Z"), [
            _anStopFx(),
            'if (!fx("Enable").value || !fx("Enable Camera").value) value;',
            "else {",
            '  fps = Math.max(1, fx("Frame rate").value);',
            '  amp = fx("Camera Rotation").value;',
            "  t = Math.floor(time * fps);",
            "  seedRandom(t + 73, true);",
            "  value + random(-amp, amp);",
            "}"
        ].join("\n"));
    });
    opac = null;
    return cam;
}

function swissAnimStopMotion() {
    return _anRun("Stop Motion", function () {
        var comp = _anComp();
        var layers = _anLayers();
        var done = 0;
        var i;
        _anStopCtrl(comp);
        for (i = 0; i < layers.length; i++) {
            if (_anStopLayer(layers[i])) done++;
        }
        if (!done) throw new Error("Select a layer that can take Stop Motion");
        return _anOk(_anCountMsg(done, "Stop Motion", "Stop Motion on {n} layers"));
    });
}

/* ---------- Connect Elements ---------- */

function _anConnectExpr() {
    return [
        'fx = effect("Connect Elements");',
        'fromL = fx("From");',
        'toL = fx("To");',
        "if (!fromL || !toL) createPath([[0, 0], [0, 0]], [], [], false);",
        "else {",
        "  a = fromComp(fromL.toComp(fromL.anchorPoint));",
        "  b = fromComp(toL.toComp(toL.anchorPoint));",
        '  arcOn = fx("Arc Mode On/Off").value;',
        '  sqOn = fx("Square Mode On/Off").value;',
        "  if (sqOn) {",
        '    horiz = fx("Horizontal").value;',
        '    prop = Math.max(0, Math.min(1, fx("Corner Proportion").value / 100));',
        "    if (horiz) {",
        "      mid = a[0] + (b[0] - a[0]) * prop;",
        "      createPath([a, [mid, a[1]], [mid, b[1]], b], [], [], false);",
        "    } else {",
        "      mid = a[1] + (b[1] - a[1]) * prop;",
        "      createPath([a, [a[0], mid], [b[0], mid], b], [], [], false);",
        "    }",
        "  } else if (arcOn) {",
        '    size = fx("Size").value;',
        '    rev = fx("Reverse").value ? -1 : 1;',
        "    dx = b[0] - a[0];",
        "    dy = b[1] - a[1];",
        "    len = Math.max(0.001, length([dx, dy]));",
        "    nx = -dy / len * size * rev;",
        "    ny = dx / len * size * rev;",
        "    mid = [(a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + ny];",
        "    createPath([a, b], [[mid[0] - a[0], mid[1] - a[1]], [0, 0]], [[0, 0], [mid[0] - b[0], mid[1] - b[1]]], false);",
        "  } else {",
        "    createPath([a, b], [], [], false);",
        "  }",
        "}"
    ].join("\n");
}

function _anMakeNull(comp, name, xy) {
    var layer = comp.layers.addNull();
    layer.name = name;
    try { layer.property("ADBE Transform Group").property("ADBE Position").setValue(xy); } catch (ePos) {}
    return layer;
}

function swissAnimConnect() {
    return _anRun("Connect Elements", function () {
        var comp = _anComp();
        var layers = _anSelected(comp);
        var a, b, line, contents, group, vectors, path, stroke, trim, ctrl;
        if (layers.length > 2) throw new Error("Select exactly 2 layers");
        if (layers.length === 2) {
            a = layers[0];
            b = layers[1];
        } else {
            a = _anMakeNull(comp, "Point A", [comp.width * 0.3, comp.height * 0.5]);
            b = _anMakeNull(comp, "Point B", [comp.width * 0.7, comp.height * 0.5]);
        }
        line = comp.layers.addShape();
        line.name = "Connect " + a.name + " → " + b.name;
        try { line.moveBefore(a.index < b.index ? a : b); } catch (eMove) {}
        contents = line.property("ADBE Root Vectors Group");
        group = contents.addProperty("ADBE Vector Group");
        group.name = "Line";
        vectors = group.property("ADBE Vectors Group");
        path = vectors.addProperty("ADBE Vector Shape - Group");
        stroke = vectors.addProperty("ADBE Vector Graphic - Stroke");
        trim = vectors.addProperty("ADBE Vector Filter - Trim");
        ctrl = _anApplyDummy(line, "connect-elements.ffx", "Pseudo/ZKConnectCtrl1", "Connect Elements");
        try { ctrl.property("From").setValue(a.index); } catch (eFrom) {}
        try { ctrl.property("To").setValue(b.index); } catch (eTo) {}
        group = line.property("ADBE Root Vectors Group").property("Line");
        vectors = group.property("ADBE Vectors Group");
        path = vectors.property("ADBE Vector Shape - Group");
        stroke = vectors.property("ADBE Vector Graphic - Stroke");
        trim = vectors.property("ADBE Vector Filter - Trim");
        _anWrite(path.property("ADBE Vector Shape"), _anConnectExpr());
        _anWrite(stroke.property("ADBE Vector Stroke Width"), 'effect("Connect Elements")("Stroke Size").value;');
        _anWrite(stroke.property("ADBE Vector Stroke Color"), 'effect("Connect Elements")("Line Color").value;');
        _anWrite(trim.property("ADBE Vector Trim Start"), 'effect("Connect Elements")("Trim Start").value;');
        _anWrite(trim.property("ADBE Vector Trim End"), 'effect("Connect Elements")("Trim End").value;');
        _anWrite(trim.property("ADBE Vector Trim Offset"), 'effect("Connect Elements")("Trim Offset").value;');
        try { stroke.property("ADBE Vector Stroke Width").setValue(6); } catch (eW) {}
        try { a.selected = false; b.selected = false; line.selected = true; } catch (eSel) {}
        return _anOk("Connect Elements");
    });
}

/* ---------- Delayer ---------- */

function _anPropAnimated(prop) {
    if (!prop) return false;
    try { if (prop.numKeys > 0) return true; } catch (eKeys) {}
    try { if (prop.expression) return true; } catch (eExpr) {}
    return false;
}

function _anDelayProps(layer, selectedOnly) {
    var names = [
        ["position", "ADBE Position", "transform.position"],
        ["scale", "ADBE Scale", "transform.scale"],
        ["rotation", "ADBE Rotate Z", "transform.rotation"],
        ["opacity", "ADBE Opacity", "transform.opacity"]
    ];
    var out = [];
    var i, prop, sel, s;
    if (selectedOnly) {
        try { sel = layer.selectedProperties; } catch (eSel) { sel = []; }
        if (sel && sel.length) {
            for (s = 0; s < sel.length; s++) {
                prop = sel[s];
                try {
                    if (prop && prop.canSetExpression) {
                        out.push({ prop: prop, path: null, match: prop.matchName });
                    }
                } catch (eCan) {}
            }
            if (out.length) return out;
        }
    }
    for (i = 0; i < names.length; i++) {
        prop = _anTransform(layer, names[i][1]);
        if (_anPropAnimated(prop)) out.push({ prop: prop, path: names[i][2], match: names[i][1] });
    }
    return out;
}

function _anLayerAnimated(layer) {
    return _anDelayProps(layer, false).length > 0;
}

function _anSortLayers(layers, order, seed) {
    var list = layers.slice();
    var i, j, tmp, rnd;
    if (order === "descending") {
        list.sort(function (a, b) { return b.index - a.index; });
    } else if (order === "random") {
        rnd = Math.abs(Math.sin((seed || 1) * 12.9898) * 43758.5453);
        for (i = list.length - 1; i > 0; i--) {
            rnd = (rnd * 9301 + 49297) % 233280;
            j = Math.floor((rnd / 233280) * (i + 1));
            tmp = list[i];
            list[i] = list[j];
            list[j] = tmp;
        }
    } else if (order === "ascending") {
        list.sort(function (a, b) { return a.index - b.index; });
    }
    return list;
}

function _anDelayCtrlName(propName) {
    return "Delayer - " + String(propName || "Property");
}

function _anDelayRead(match, path) {
    if (match === "ADBE Position") return "L.transform.position";
    if (match === "ADBE Scale") return "L.transform.scale";
    if (match === "ADBE Rotate Z") return "L.transform.rotation";
    if (match === "ADBE Opacity") return "L.transform.opacity";
    if (path) return "L." + path;
    return "L.transform.position";
}

function _anDelayIndexExpr(count, stagger) {
    var t = Math.max(0, count);
    var lines = [
        "  i = " + (typeof _skFxOrExpr === "function" ? _skFxOrExpr("", "Delay Index", "Delay Index") : "effect(\"Delay Index\")(1)") + ";",
        '  o = framesToTime(fx("Delay (Frames)"));',
        '  oo = fx("Order");',
        '  rs = fx("Random Seed");',
        "  if (oo == 2) { i = " + (stagger ? (t + " - i") : (t + " + 1 - i")) + "; }",
        "  else if (oo == 3) {",
        "    seedRandom(index + rs, true);",
        stagger ? ("    i = Math.floor(random(0, " + (t + 1) + "));") : ("    i = Math.floor(random(1, " + (t + 1) + "));"),
        "  }"
    ];
    return lines.join("\n");
}

function _anDelayFollowExpr(leaderName, ctrlName, match, path, count, offset) {
    return [
        "try {",
        "  t = " + Math.max(1, count) + ";",
        "  L = thisComp.layer(" + _anQuote(leaderName) + ");",
        "  fx = L.effect(" + _anQuote(ctrlName) + ");",
        '  e = fx("Enable").value;',
        _anDelayIndexExpr(Math.max(1, count), false),
        "  prob = " + _anDelayRead(match, path) + ";",
        "  if (e) {",
        "    ref = prob.numKeys > 0 ? prob.key(1).value : prob.valueAtTime(0);",
        offset
            ? "    value + prob.valueAtTime(time - o * i) - ref;"
            : "    prob.valueAtTime(time - o * i);",
        "  } else {",
        "    value;",
        "  }",
        "} catch (err) {",
        "  value;",
        "}"
    ].join("\n");
}

function _anDelayStaggerExpr(ctrlLayerName, ctrlName, count) {
    return [
        "try {",
        "  t = " + Math.max(0, count) + ";",
        "  fx = thisComp.layer(" + _anQuote(ctrlLayerName) + ").effect(" + _anQuote(ctrlName) + ");",
        '  e = fx("Enable").value;',
        _anDelayIndexExpr(Math.max(0, count), true),
        "  if (e) {",
        "    valueAtTime(time - o * i);",
        "  } else {",
        "    value;",
        "  }",
        "} catch (err) {",
        "  value;",
        "}"
    ].join("\n");
}

function _anDelayFindCtrl(layer, effectName) {
    var parade = _anParade(layer);
    var i, fx;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && fx.name === effectName) return fx;
    }
    return null;
}

function _anDelayApplyCtrl(layer, effectName) {
    var fx = _anDelayFindCtrl(layer, effectName);
    var comp = null;
    if (fx) return fx;
    try { comp = layer.containingComp; } catch (eComp) { comp = null; }
    _anSelectOnly(comp, layer);
    layer.applyPreset(_anPresetFile("delayer.ffx"));
    fx = null;
    (function () {
        var parade = _anParade(layer);
        var i, cur, match;
        if (!parade) return;
        for (i = parade.numProperties; i >= 1; i--) {
            try { cur = parade.property(i); } catch (eCur) { cur = null; }
            if (!cur) continue;
            try { match = String(cur.matchName || ""); } catch (eMatch) { match = ""; }
            if (match === "Pseudo/ZKDly" && cur.name === "Delayer") {
                fx = cur;
                break;
            }
        }
    })();
    if (!fx) throw new Error("Could not add " + effectName);
    try { fx.name = effectName; } catch (eName) {}
    fx = _anDelayFindCtrl(layer, effectName);
    if (!fx) throw new Error("Could not add " + effectName);
    return fx;
}

function _anDelaySetCtrl(fx, delay, order, seed) {
    try { fx.property("Enable").setValue(1); } catch (eEn) {}
    try { fx.property("Delay (Frames)").setValue(delay); } catch (eDelay) {}
    try { fx.property("Order").setValue(order); } catch (eOrder) {}
    try { fx.property("Random Seed").setValue(seed); } catch (eSeed) {}
}

function _anDelayOrderValue(order) {
    if (order === "descending") return 2;
    if (order === "random") return 3;
    return 1;
}

function _anDelayFollowers(layers, leader, order) {
    var list = [];
    var i;
    for (i = 0; i < layers.length; i++) {
        if (layers[i] !== leader) list.push(layers[i]);
    }
    if (order === "selected") return list;
    list.sort(function (a, b) { return a.index - b.index; });
    return list;
}

function swissAnimDelayerInfo() {
    try {
        var comp = _anComp();
        var selected = _anSelected(comp);
        var layers = selected;
        var i, animated = 0, names = [], extra, ready = true, err = "";
        if (!layers.length) {
            layers = [];
            for (i = 1; i <= comp.numLayers; i++) layers.push(comp.layer(i));
        }
        for (i = 0; i < layers.length; i++) {
            names.push(layers[i].name);
            if (_anLayerAnimated(layers[i])) animated++;
        }
        extra = '"mode":' + _anEnc(animated === 1 ? "follow" : "stagger") +
            ',"animated":' + animated +
            ',"layers":[' + (function () {
                var bits = [];
                for (i = 0; i < names.length; i++) bits.push(_anEnc(names[i]));
                return bits.join(",");
            })() + "]";
        if (selected.length < 2) {
            ready = false;
            err = "Select two or more layers";
        } else if (!animated) {
            ready = false;
            err = "At least one selected layer needs keyframes";
        }
        if (!ready) return '{"ok":false,"error":' + _anEnc(err) + "," + extra + "}";
        return _anOk("Ready", extra);
    } catch (e) {
        return _anFail(_anMsg(e));
    }
}

function swissAnimDelayer(raw) {
    return _anRun("Delayer", function () {
        var spec = _anParse(raw);
        var comp = _anComp();
        var layers = _anSelected(comp);
        var mode = String(spec.mode || "");
        var order = String(spec.order || "ascending");
        var delay = Math.max(0, _anNum(spec.delay, 2));
        var offset = !!spec.offset;
        var seed = _anInt(spec.seed, 1);
        var leaderName = String(spec.leader || "");
        var ordered, leader, ctrl, i, props, p, done = 0, animated = 0;
        var selectedOnly = false;
        if (layers.length < 2) throw new Error("Select two or more layers");
        for (i = 0; i < layers.length; i++) {
            if (_anLayerAnimated(layers[i])) animated++;
            try {
                if (layers[i].selectedProperties && layers[i].selectedProperties.length) selectedOnly = true;
            } catch (eSel) {}
        }
        if (!animated) throw new Error("At least one selected layer needs keyframes");
        if (mode !== "follow" && mode !== "stagger") mode = animated === 1 ? "follow" : "stagger";
        ordered = _anSortLayers(layers, order === "descending" || order === "random" ? "ascending" : order, seed);
        leader = ordered[0];
        if (mode === "follow") {
            if (leaderName) {
                for (i = 0; i < layers.length; i++) {
                    if (layers[i].name === leaderName) leader = layers[i];
                }
            } else {
                for (i = 0; i < layers.length; i++) {
                    if (_anLayerAnimated(layers[i])) { leader = layers[i]; break; }
                }
            }
        } else {
            ordered = _anSortLayers(layers, order === "selected" ? "selected" : "ascending", seed);
            leader = ordered[0];
            for (i = 0; i < layers.length; i++) {
                if (layers[i].index < leader.index) leader = layers[i];
            }
        }
        ctrl = leader;
        props = mode === "follow" ? _anDelayProps(leader, selectedOnly) : [];
        if (mode === "stagger") {
            for (i = 0; i < layers.length; i++) {
                props = props.concat(_anDelayProps(layers[i], selectedOnly));
            }
        }
        if (!props.length && mode === "follow") props = _anDelayProps(leader, false);
        (function (ctrlLayer, delayProps) {
            var seen = {};
            var n, item, fx, ctrlName;
            _anUnlocked(ctrlLayer, function () {
                for (n = 0; n < delayProps.length; n++) {
                    item = delayProps[n];
                    ctrlName = _anDelayCtrlName(item.prop && item.prop.name ? item.prop.name : "Position");
                    if (seen[ctrlName]) continue;
                    seen[ctrlName] = true;
                    fx = _anDelayApplyCtrl(ctrlLayer, ctrlName);
                    _anDelaySetCtrl(fx, delay, _anDelayOrderValue(order), seed);
                }
            });
        })(ctrl, props.length ? props : _anDelayProps(leader, false));
        if (mode === "follow") {
            ordered = _anDelayFollowers(order === "selected" ? layers : layers, leader, order === "selected" ? "selected" : "ascending");
            for (i = 0; i < ordered.length; i++) {
                (function (layer, index) {
                    _anUnlocked(layer, function () {
                        var leadProps = _anDelayProps(leader, selectedOnly);
                        var q, target, ctrlName;
                        _skApplyCompact(layer, "delay-index.ffx", "Pseudo/ZKDlyIdx", "Delay Index");
                        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKDlyIdx"), "Pseudo/ZKDlyIdx", "0001", index);
                        for (q = 0; q < leadProps.length; q++) {
                            target = leadProps[q].path ? _anTransform(layer, leadProps[q].match) : leadProps[q].prop;
                            if (!target && leadProps[q].match) target = _anTransform(layer, leadProps[q].match);
                            if (!target) continue;
                            ctrlName = _anDelayCtrlName(leadProps[q].prop && leadProps[q].prop.name ? leadProps[q].prop.name : "Position");
                            _anWrite(target, _anDelayFollowExpr(leader.name, ctrlName, leadProps[q].match, leadProps[q].path, ordered.length, offset));
                            done++;
                        }
                    });
                })(ordered[i], i + 1);
            }
        } else {
            ordered = _anSortLayers(layers, order === "selected" ? "selected" : "ascending", seed);
            for (i = 0; i < ordered.length; i++) {
                (function (layer, index) {
                    _anUnlocked(layer, function () {
                        var own = _anDelayProps(layer, selectedOnly);
                        var q, ctrlName;
                        _skApplyCompact(layer, "delay-index.ffx", "Pseudo/ZKDlyIdx", "Delay Index");
                        _skSetCompact(_skFindMatch(layer, "Pseudo/ZKDlyIdx"), "Pseudo/ZKDlyIdx", "0001", index);
                        if (!own.length) own = _anDelayProps(layer, false);
                        for (q = 0; q < own.length; q++) {
                            ctrlName = _anDelayCtrlName(own[q].prop && own[q].prop.name ? own[q].prop.name : "Position");
                            _anWrite(own[q].prop, _anDelayStaggerExpr(ctrl.name, ctrlName, Math.max(0, ordered.length - 1)));
                            done++;
                        }
                    });
                })(ordered[i], i);
            }
        }
        _anRestoreSel(comp, layers);
        if (!done && mode === "stagger") throw new Error("No animated properties to delay");
        if (!done && mode === "follow") throw new Error("No animated properties to delay");
        return _anOk("Delayer");
    });
}

if (typeof $ !== "undefined" && $.global) {
    $.global.swissAnimBend = swissAnimBend;
    $.global.swissAnimSpin = swissAnimSpin;
    $.global.swissAnimAutoFader = swissAnimAutoFader;
    $.global.swissAnimBlinker = swissAnimBlinker;
    $.global.swissAnimStopMotion = swissAnimStopMotion;
    $.global.swissAnimConnect = swissAnimConnect;
    $.global.swissAnimDelayerInfo = swissAnimDelayerInfo;
    $.global.swissAnimDelayer = swissAnimDelayer;
}
