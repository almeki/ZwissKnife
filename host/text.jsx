/* ZwissKnife — text tools: find, fonts, split, typewriter, box, limiter, wiggly, reveal, highlight. */

var _TX_HOST = "";
try {
    if (typeof $ !== "undefined" && $.fileName) _TX_HOST = new File($.fileName).parent.fsName;
} catch (eTxHost) { _TX_HOST = ""; }
if (typeof _skApplyCompact !== "function") {
    try { $.evalFile(new File((_TX_HOST || new File($.fileName).parent.fsName) + "/compact.jsx")); } catch (eCompact) {}
}

var _TX_TYPE_ID = "ZKSwissTypewriter";
var _TX_BOX_ID = "ZKSwissTextBox";
var _TX_LIMIT_ID = "ZKSwissLimiter";
var _TX_WIGGLY_ID = "ZKSwissWiggly";
var _TX_REVEAL_ID = "ZKSwissReveal";

function _txEnc(s) {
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

function _txFail(msg) {
    return '{"ok":false,"error":' + _txEnc(msg) + '}';
}

function _txOk(msg, extra) {
    var out = '{"ok":true,"message":' + _txEnc(msg);
    if (extra) out += "," + extra;
    return out + "}";
}

function _txMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _txParse(raw) {
    if (!raw) return {};
    if (typeof raw === "object") return raw;
    try { if (typeof JSON !== "undefined" && JSON.parse) return JSON.parse(String(raw)); } catch (eJson) {}
    return eval("(" + String(raw) + ")");
}

function _txComp() {
    var item = null;
    try { item = app.project.activeItem; } catch (e) { item = null; }
    if (item && item instanceof CompItem) return item;
    return null;
}

function _txIsText(layer) {
    try { return layer instanceof TextLayer; } catch (e) { return false; }
}

function _txDocProp(layer) {
    return layer.property("ADBE Text Properties").property("ADBE Text Document");
}

function _txParade(layer) {
    try { return layer.property("ADBE Effect Parade"); } catch (e) { return null; }
}

function _txFindFx(layer, name) {
    var parade = _txParade(layer);
    var i, fx;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && fx.name === name) return fx;
    }
    return null;
}

function _txAddFx(layer, match, name) {
    var parade = _txParade(layer);
    var fx = _txFindFx(layer, name);
    if (fx) return fx;
    if (!parade) throw new Error("This layer cannot take effects");
    fx = parade.addProperty(match);
    if (!fx) throw new Error("Could not add " + name);
    try { fx.name = name; } catch (eName) {}
    return fx;
}

function _txSlider(layer, name, value) {
    var fx = _txAddFx(layer, "ADBE Slider Control", name);
    var prop = fx.property("ADBE Slider Control-0001");
    if (value != null) prop.setValue(value);
    return prop;
}

function _txCheck(layer, name, value) {
    var fx = _txAddFx(layer, "ADBE Checkbox Control", name);
    var prop = fx.property("ADBE Checkbox Control-0001");
    if (value != null) prop.setValue(value ? 1 : 0);
    return prop;
}

function _txColor(layer, name, rgb) {
    var fx = _txAddFx(layer, "ADBE Color Control", name);
    var prop = fx.property("ADBE Color Control-0001");
    if (rgb) prop.setValue(rgb);
    return prop;
}

function _txPoint(layer, name, xy) {
    var fx = _txAddFx(layer, "ADBE Point Control", name);
    var prop = fx.property("ADBE Point Control-0001");
    if (xy) prop.setValue(xy);
    return prop;
}

function _txDropdown(layer, name, items, index) {
    var fx = _txFindFx(layer, name);
    var prop;
    if (!fx) {
        try { fx = _txParade(layer).addProperty("ADBE Dropdown Control"); } catch (eDrop) { fx = null; }
        if (fx) {
            try {
                prop = fx.property(1);
                if (prop && prop.setPropertyParameters) prop.setPropertyParameters(items);
            } catch (eItems) {}
            fx = _txFindFx(layer, "Dropdown Menu Control") || fx;
            try { fx.name = name; } catch (eName) {}
        }
    }
    if (!fx) {
        _txSlider(layer, name, index);
        return;
    }
    try {
        prop = _txFindFx(layer, name).property(1);
        if (prop && index != null) prop.setValue(index);
    } catch (eSet) {}
}

function _txWrite(prop, expr) {
    if (!prop) return;
    prop.expression = expr;
    try { prop.expressionEnabled = true; } catch (eOn) {}
}

function _txSelectOnly(comp, layer) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _txSelectedText(comp) {
    var out = [];
    var i, layer;
    if (!comp) return out;
    for (i = 0; i < comp.selectedLayers.length; i++) {
        layer = comp.selectedLayers[i];
        if (_txIsText(layer)) out.push(layer);
    }
    return out;
}

function _txAskText(comp, title) {
    var typed = prompt(title, "");
    var layer, rect;
    if (typed === null) return null;
    typed = String(typed);
    if (!typed) typed = "Text";
    layer = comp.layers.addText(typed);
    try {
        rect = layer.sourceRectAtTime(comp.time, false);
        layer.property("ADBE Transform Group").property("ADBE Position").setValue([
            comp.width / 2 - (rect.left + rect.width / 2),
            comp.height / 2 - (rect.top + rect.height / 2)
        ]);
    } catch (ePos) {}
    return layer;
}

function _txCount(n, one, many) {
    if (n === 1) return one;
    return many.replace("{n}", String(n));
}

function _txEnsureJs() {
    try {
        if (app.project.expressionEngine === "extendscript") app.project.expressionEngine = "javascript-1.0";
    } catch (eEng) {}
    try {
        if (app.project.expressionEngine === "extendscript") return false;
    } catch (eRead) {}
    return true;
}

/* ---------- Typewriter ---------- */

function _txTypeCtrl(index) {
    return "effect(\"Typewriter\")(\"Pseudo/" + _TX_TYPE_ID + "-" + index + "\")";
}

function _txTypeSourceExpr() {
    return [
        "try {",
        "  var cursorSymbol = \"|\";",
        "  var sourceTextLength = text.sourceText.length;",
        "  var typingAnimation = " + _txTypeCtrl("0001") + ";",
        "  var progress = linear(typingAnimation, 0, 100, 0, sourceTextLength);",
        "  var mbTyped = substring(0, progress);",
        "  var mbRtl = /[\\u0590-\\u08FF\\uFB1D-\\uFDFF\\uFE70-\\uFEFC][^A-Za-z\\u00C0-\\u024F\\u0370-\\u052F]*$/.test(mbTyped.length ? mbTyped : String(value));",
        "  var mbJoin = (mbTyped.length > 0 && /[\\u0626\\u0628\\u062A-\\u062E\\u0633-\\u0647\\u0649\\u064A\\u066E\\u066F\\u0678-\\u0687\\u069A-\\u06BF\\u06C1\\u06C2\\u06CC\\u06CE\\u06D0\\u06D1]/.test(mbTyped.charAt(mbTyped.length - 1)) && /[\\u0622-\\u064A\\u066E-\\u06D3]/.test(String(value).charAt(mbTyped.length))) ? \"\\u200D\" : \"\";",
        "  mbTyped + mbJoin + cursorSymbol + (mbRtl ? \"\\u200F\" : \"\\u200E\");",
        "} catch (err) { text.sourceText; }"
    ].join("\n");
}

function _txTypeOpacityExpr() {
    return [
        "try {",
        "  var cursorOn = " + _txTypeCtrl("0002") + ".value;",
        "  var hideAfter = " + _txTypeCtrl("0003") + ".value;",
        "  var typing = " + _txTypeCtrl("0001") + ";",
        "  var speed = cursorOn ? " + _txTypeCtrl("0004") + ".value : 0;",
        "  var startAt = typing.numKeys > 0 ? typing.key(1).time : inPoint;",
        "  var blink = Math.sin(-(time - startAt) * speed - 0.0001);",
        "  if (!cursorOn) 0;",
        "  else if (hideAfter && typing.value == 100 && typing.numKeys > 0 && time > typing.key(typing.numKeys).time) 0;",
        "  else (blink >= 0 ? 0 : 100);",
        "} catch (err) { value; }"
    ].join("\n");
}

function _txTypewriterPresetFile() {
    var file = null;
    if (_TX_HOST) file = new File(_TX_HOST + "/typewriter.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/typewriter.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Typewriter preset missing");
    return file;
}

function _txFindTypewriter(layer) {
    var parade = _txParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === "Pseudo/" + _TX_TYPE_ID || fx.name === "Typewriter") return fx;
    }
    return null;
}

function _txTypeProp(fx, index) {
    var prop = null;
    try { prop = fx.property("Pseudo/" + _TX_TYPE_ID + "-" + index); } catch (eProp) { prop = null; }
    if (!prop) throw new Error("Typewriter control missing");
    return prop;
}

function _txApplyTypewriter(layer) {
    var comp = layer.containingComp;
    var docProp = _txDocProp(layer);
    var animators, animator, selector, props, fx, typing, start, end, frame;
    if (_txFindTypewriter(layer) || _txFindFx(layer, "Typing Animation")) return false;
    if (docProp.expression) throw new Error(layer.name + " already has a Source Text expression");
    var cursorColor = [0.92, 0.92, 0.92, 1];
    try { cursorColor = docProp.value.fillColor; } catch (eFill) {}
    _txSelectOnly(comp, layer);
    layer.applyPreset(_txTypewriterPresetFile());
    fx = _txFindTypewriter(layer);
    if (!fx) throw new Error("Could not add Typewriter");
    try { fx.name = "Typewriter"; } catch (eName) {}
    try { _txTypeProp(fx, "0008").setValue(cursorColor); } catch (eColor) {}
    typing = _txTypeProp(fx, "0001");
    frame = comp.frameDuration;
    start = layer.inPoint;
    end = Math.min(layer.outPoint, start + frame * 20);
    if (end <= start) end = start + frame;
    typing.setValueAtTime(start, 0);
    typing.setValueAtTime(end, 100);
    _txWrite(docProp, _txTypeSourceExpr());
    animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    animator = animators.addProperty("ADBE Text Animator");
    animator.name = "Cursor Blinking";
    selector = animator.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
    _txWrite(selector.property("ADBE Text Expressible Amount"), "textIndex === textTotal - 1 ? 100 : 0;");
    var mark = animators.addProperty("ADBE Text Animator");
    mark.name = "Direction Mark";
    mark.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
    _txWrite(mark.property("ADBE Text Selectors").property(1).property("ADBE Text Expressible Amount"), "textIndex === textTotal ? 100 : 0;");
    mark.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(0);
    animator = animators.property("Cursor Blinking");
    props = animator.property("ADBE Text Animator Properties");
    props.addProperty("ADBE Text Position 3D");
    props.addProperty("ADBE Text Scale 3D");
    props.addProperty("ADBE Text Opacity");
    props.addProperty("ADBE Text Fill Color");
    _txWrite(props.property("ADBE Text Position 3D"), "try { " + _txTypeCtrl("0005") + "; } catch (err) { value; }");
    _txWrite(props.property("ADBE Text Scale 3D"), "try { [" + _txTypeCtrl("0006") + ", " + _txTypeCtrl("0007") + "]; } catch (err) { value; }");
    _txWrite(props.property("ADBE Text Opacity"), _txTypeOpacityExpr());
    _txWrite(props.property("ADBE Text Fill Color"), "try { " + _txTypeCtrl("0008") + "; } catch (err) { value; }");
    return true;
}

function swissTextTypewriter() {
    var comp = _txComp();
    var layers, made = 0, skipped = 0, i, created = null;
    if (!comp) return _txFail("Open a composition");
    layers = _txSelectedText(comp);
    app.beginUndoGroup("Typewriter");
    try {
        if (!layers.length) {
            created = _txAskText(comp, "Type your text");
            if (!created) {
                app.endUndoGroup();
                return _txFail("Cancelled");
            }
            layers = [created];
        }
        for (i = 0; i < layers.length; i++) {
            if (layers[i].locked) { skipped++; continue; }
            if (_txApplyTypewriter(layers[i])) made++;
            else skipped++;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < layers.length; i++) {
            try { layers[i].selected = true; } catch (eOn) {}
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) return _txFail(skipped ? "Typewriter is already on the selected text" : "Select a text layer");
    return _txOk(_txCount(made, "Typewriter on 1 layer", "Typewriter on {n} layers"));
}

/* ---------- Wiggly ---------- */

function _txWigglyCtrl(index) {
    return "effect(\"Wiggly Text\")(\"Pseudo/" + _TX_WIGGLY_ID + "-" + index + "\")";
}

function _txWigglyPresetFile() {
    var file = null;
    if (_TX_HOST) file = new File(_TX_HOST + "/wiggly-text.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/wiggly-text.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Wiggly Text preset missing");
    return file;
}

function _txFindWiggly(layer) {
    var parade = _txParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === "Pseudo/" + _TX_WIGGLY_ID || fx.name === "Wiggly Text") return fx;
    }
    return null;
}

function _txApplyWiggly(layer) {
    var comp = layer.containingComp;
    var animators, animator, selector, props, fx;
    if (_txFindWiggly(layer) || _txFindFx(layer, "Wiggly Enable")) return false;
    _txSelectOnly(comp, layer);
    layer.applyPreset(_txWigglyPresetFile());
    fx = _txFindWiggly(layer);
    if (!fx) throw new Error("Could not add Wiggly Text");
    try { fx.name = "Wiggly Text"; } catch (eName) {}
    animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    animator = animators.addProperty("ADBE Text Animator");
    animator.name = "Wiggly Text";
    selector = animator.property("ADBE Text Selectors").addProperty("ADBE Text Wiggly Selector");
    try { selector.property("ADBE Text Temporal Freq").setValue(0); } catch (eFreq) {}
    try { selector.property("ADBE Text Range Type2").setValue(2); } catch (eBased) {}
    _txWrite(selector.property("ADBE Text Wiggly Random Seed"), [
        "try {",
        "  var fps = " + _txWigglyCtrl("0002") + ";",
        "  var seed = " + _txWigglyCtrl("0005") + ";",
        "  posterizeTime(fps);",
        "  seedRandom(seed);",
        "  gaussRandom(0, 10000);",
        "} catch (err) { value; }"
    ].join("\n"));
    props = animator.property("ADBE Text Animator Properties");
    props.addProperty("ADBE Text Position 3D");
    _txWrite(props.property("ADBE Text Position 3D"), [
        "try {",
        "  if (!" + _txWigglyCtrl("0001") + ".value) value;",
        "  else {",
        "    var fps = " + _txWigglyCtrl("0002") + ";",
        "    var x = " + _txWigglyCtrl("0003") + ";",
        "    var y = " + _txWigglyCtrl("0004") + ";",
        "    posterizeTime(fps);",
        "    seedRandom(" + _txWigglyCtrl("0005") + ");",
        "    [gaussRandom() * x, gaussRandom() * y];",
        "  }",
        "} catch (err) { value; }"
    ].join("\n"));
    return true;
}

function swissTextWiggly() {
    var comp = _txComp();
    var layers, made = 0, i, created = null;
    if (!comp) return _txFail("Open a composition");
    layers = _txSelectedText(comp);
    app.beginUndoGroup("Wiggly Text");
    try {
        if (!layers.length) {
            created = _txAskText(comp, "Type your text");
            if (!created) {
                app.endUndoGroup();
                return _txFail("Cancelled");
            }
            layers = [created];
        }
        for (i = 0; i < layers.length; i++) {
            if (layers[i].locked) continue;
            if (_txApplyWiggly(layers[i])) made++;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < layers.length; i++) {
            try { layers[i].selected = true; } catch (eOn) {}
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) return _txFail("Wiggly Text is already on the selected text");
    return _txOk(_txCount(made, "Wiggly Text on 1 layer", "Wiggly Text on {n} layers"));
}

/* ---------- Text Area Limiter ---------- */

function _txLimitCtrl(index) {
    return "effect(\"Text Area Limiter\")(\"Pseudo/" + _TX_LIMIT_ID + "-" + index + "\")";
}

function _txLimitPresetFile() {
    var file = null;
    if (_TX_HOST) file = new File(_TX_HOST + "/text-area-limiter.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/text-area-limiter.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Text Area Limiter preset missing");
    return file;
}

function _txFindLimiter(layer) {
    var parade = _txParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === "Pseudo/" + _TX_LIMIT_ID || fx.name === "Text Area Limiter") return fx;
    }
    return null;
}

function _txLimitAnchorExpr() {
    return [
        "try {",
        "  var mode = " + _txLimitCtrl("0004") + ";",
        "  var sample = " + _txLimitCtrl("0005") + ";",
        "  var t = sample == 0 ? time : sample;",
        "  if (mode == 1) value;",
        "  else {",
        "    var spots = [[0,0],[50,0],[100,0],[0,50],[50,50],[100,50],[0,100],[50,100],[100,100]];",
        "    var loc = spots[Math.max(0, Math.min(8, mode - 2))];",
        "    var r = sourceRectAtTime(t, false);",
        "    var x = r.left + r.width * loc[0] / 100;",
        "    var y = r.top + r.height * loc[1] / 100;",
        "    value.length > 2 ? [x, y, value[2]] : [x, y];",
        "  }",
        "} catch (err) { value; }"
    ].join("\n");
}

function _txLimitScaleExpr() {
    return [
        "try {",
        "  if (!" + _txLimitCtrl("0001") + ".value) value;",
        "  else {",
        "    var sample = " + _txLimitCtrl("0005") + ";",
        "    var t = sample == 0 ? time : sample;",
        "    var r = sourceRectAtTime(t, false);",
        "    var maxW = " + _txLimitCtrl("0002") + ";",
        "    var maxH = " + _txLimitCtrl("0003") + ";",
        "    var sx = (maxW > 0 && r.width > maxW) ? maxW / r.width : 1;",
        "    var sy = (maxH > 0 && r.height > maxH) ? maxH / r.height : 1;",
        "    var c = Math.min(sx, sy);",
        "    [value[0] * c, value[1] * c];",
        "  }",
        "} catch (err) { value; }"
    ].join("\n");
}

function swissTextLimiter() {
    var comp = _txComp();
    var layers, made = 0, skipped = 0, boxed = 0, i, layer, rect, doc, fx;
    if (!comp) return _txFail("Open a composition");
    if (!_txEnsureJs()) return _txFail("Text Area Limiter needs the JavaScript expression engine");
    layers = _txSelectedText(comp);
    if (!layers.length) return _txFail("Select point text layers");
    app.beginUndoGroup("Text Area Limiter");
    try {
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (layer.locked) { skipped++; continue; }
            if (_txFindLimiter(layer) || _txFindFx(layer, "Limit Enable")) { skipped++; continue; }
            doc = _txDocProp(layer).value;
            if (doc.boxText) { boxed++; continue; }
            rect = layer.sourceRectAtTime(comp.time, true);
            _txSelectOnly(comp, layer);
            layer.applyPreset(_txLimitPresetFile());
            fx = _txFindLimiter(layer);
            if (!fx) throw new Error("Could not add Text Area Limiter");
            try { fx.name = "Text Area Limiter"; } catch (eName) {}
            fx = _txFindLimiter(layer);
            fx.property("Pseudo/" + _TX_LIMIT_ID + "-0002").setValue(rect.width + 10);
            fx.property("Pseudo/" + _TX_LIMIT_ID + "-0003").setValue(rect.height + 10);
            _txWrite(layer.property("ADBE Transform Group").property("ADBE Anchor Point"), _txLimitAnchorExpr());
            _txWrite(layer.property("ADBE Transform Group").property("ADBE Scale"), _txLimitScaleExpr());
            made++;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < layers.length; i++) {
            try { layers[i].selected = true; } catch (eOn) {}
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) {
        if (boxed) return _txFail("Box text is not supported. Switch the layer to point text");
        return _txFail("Nothing to limit");
    }
    return _txOk(_txCount(made, "Limiter on 1 layer", "Limiter on {n} layers"));
}

/* ---------- Text Box ---------- */

function _txBoxCtrl(index) {
    return "effect(\"Text Box\")(\"Pseudo/" + _TX_BOX_ID + "-" + index + "\")";
}

function _txBoxPresetFile() {
    var file = null;
    if (_TX_HOST) file = new File(_TX_HOST + "/text-box.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/text-box.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Text Box preset missing");
    return file;
}

function _txFindBoxFx(layer) {
    var parade = _txParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === "Pseudo/" + _TX_BOX_ID || fx.name === "Text Box") return fx;
    }
    return null;
}

function _txBoxSizeExpr(strokePad) {
    var lines = [
        "try {",
        "  var L = thisLayer.parent;",
        "  var sample = " + _txBoxCtrl("0002") + ";",
        "  var t = sample > 0 ? sample - L.startTime : time - L.startTime;",
        "  var r = L.sourceRectAtTime(t, false);",
        "  var ml = " + _txBoxCtrl("0023") + ";",
        "  var mr = " + _txBoxCtrl("0024") + ";",
        "  var mt = " + _txBoxCtrl("0025") + ";",
        "  var mb = " + _txBoxCtrl("0026") + ";",
        "  var mode = " + _txBoxCtrl("0001") + ";",
        "  var w = r.width + ml + mr;",
        "  var h = r.height + mt + mb;",
        "  if (mode == 2) {",
        "    if (r.width > r.height) { w = r.width + ml + mr; h = r.width + mt + mb; }",
        "    else { w = r.height + ml + mr; h = r.height + mt + mb; }",
        "  }",
        "  if (mode == 3) h = 0;",
        "  if (mode == 4) w = 0;",
        "  var sx = " + _txBoxCtrl("0030") + " / 100;",
        "  var sy = " + _txBoxCtrl("0031") + " / 100;",
        "  var uni = " + _txBoxCtrl("0029") + ";",
        "  var size = [w * sx * uni, h * sy * uni];"
    ];
    if (strokePad) {
        lines.push("  var dist = " + _txBoxCtrl("0012") + ";");
        lines.push("  size + [dist, dist];");
    } else {
        lines.push("  size;");
    }
    lines.push("} catch (err) { value; }");
    return lines.join("\n");
}

function _txShapeParts(shape, groupName) {
    var root = shape.property("ADBE Root Vectors Group");
    var group = root.property(groupName);
    var contents;
    if (!group) return null;
    contents = group.property("ADBE Vectors Group");
    return {
        group: group,
        contents: contents,
        rect: contents.property("Rectangle Path 1"),
        fill: contents.property("Fill 1"),
        stroke: contents.property("Stroke 1")
    };
}

function _txBoxRect(shape) {
    var root = shape.property("ADBE Root Vectors Group");
    var group = root.addProperty("ADBE Vector Group");
    var contents, rect, fill, stroke;
    group.name = "Text Box";
    contents = group.property("ADBE Vectors Group");
    rect = contents.addProperty("ADBE Vector Shape - Rect");
    rect.name = "Rectangle Path 1";
    fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fill.name = "Fill 1";
    stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
    stroke.name = "Stroke 1";
    return _txShapeParts(shape, "Text Box");
}

function _txBoxShape(shape) {
    var root = shape.property("ADBE Root Vectors Group");
    var group = root.addProperty("ADBE Vector Group");
    var contents, strokeGroup, fillGroup, strokeContents, fillContents;
    var strokeRect, fillRect, stroke, fill, line, offset;
    group.name = "Text Box";
    contents = group.property("ADBE Vectors Group");
    strokeGroup = contents.addProperty("ADBE Vector Group");
    strokeGroup.name = "Stroke Group";
    strokeContents = strokeGroup.property("ADBE Vectors Group");
    strokeRect = strokeContents.addProperty("ADBE Vector Shape - Rect");
    strokeRect.name = "Rectangle Path 1";
    stroke = strokeContents.addProperty("ADBE Vector Graphic - Stroke");
    stroke.name = "Stroke 1";
    offset = strokeContents.addProperty("ADBE Vector Filter - Offset");
    offset.name = "Offset Paths 1";
    line = contents.addProperty("ADBE Vector Graphic - Stroke");
    line.name = "Line";
    fillGroup = contents.addProperty("ADBE Vector Group");
    fillGroup.name = "Fill Group";
    fillContents = fillGroup.property("ADBE Vectors Group");
    fillRect = fillContents.addProperty("ADBE Vector Shape - Rect");
    fillRect.name = "Rectangle Path 1";
    fill = fillContents.addProperty("ADBE Vector Graphic - Fill");
    fill.name = "Fill 1";
    group = shape.property("ADBE Root Vectors Group").property("Text Box");
    contents = group.property("ADBE Vectors Group");
    strokeGroup = contents.property("Stroke Group");
    fillGroup = contents.property("Fill Group");
    strokeContents = strokeGroup.property("ADBE Vectors Group");
    fillContents = fillGroup.property("ADBE Vectors Group");
    return {
        group: group,
        strokeGroup: strokeGroup,
        fillGroup: fillGroup,
        strokeRect: strokeContents.property("Rectangle Path 1"),
        fillRect: fillContents.property("Rectangle Path 1"),
        stroke: strokeContents.property("Stroke 1"),
        fill: fillContents.property("Fill 1"),
        line: contents.property("Line"),
        offset: strokeContents.property("Offset Paths 1")
    };
}

function _txApplyBox(textLayer) {
    var comp = textLayer.containingComp;
    var shape, parts, boxName, fx, dashes, dash, gap;
    boxName = textLayer.name + "-TextBox";
    shape = comp.layers.addShape();
    shape.name = boxName;
    shape.moveAfter(textLayer);
    shape.parent = textLayer;
    shape.inPoint = textLayer.inPoint;
    shape.outPoint = textLayer.outPoint;
    if (textLayer.threeDLayer) shape.threeDLayer = true;
    _txSelectOnly(comp, shape);
    shape.applyPreset(_txBoxPresetFile());
    fx = _txFindBoxFx(shape);
    if (!fx) throw new Error("Could not add Text Box");
    try { fx.name = "Text Box"; } catch (eName) {}
    parts = _txBoxShape(shape);
    try { parts.line.property("ADBE Vector Stroke Opacity").setValue(100); } catch (eLine) {}
    _txWrite(parts.fillRect.property("ADBE Vector Rect Size"), _txBoxSizeExpr(false));
    _txWrite(parts.strokeRect.property("ADBE Vector Rect Size"), _txBoxSizeExpr(true));
    _txWrite(parts.fillRect.property("ADBE Vector Rect Roundness"), _txBoxCtrl("0003") + ";");
    _txWrite(parts.strokeRect.property("ADBE Vector Rect Roundness"), _txBoxCtrl("0003") + ";");
    _txWrite(parts.fillRect.property("ADBE Vector Rect Position"), [
        "try {",
        "  var L = thisLayer.parent;",
        "  var sample = " + _txBoxCtrl("0002") + ";",
        "  var t = sample > 0 ? sample - L.startTime : time - L.startTime;",
        "  var r = L.sourceRectAtTime(t, false);",
        "  if (" + _txBoxCtrl("0001") + " == 2) {",
        "    r.width > r.height ? [0, -r.height / 4] : [r.width / 2 - r.height / 2, 0];",
        "  } else {",
        "    [0, 0];",
        "  }",
        "} catch (err) { value; }"
    ].join("\n"));
    _txWrite(parts.strokeRect.property("ADBE Vector Rect Position"), "content(\"Text Box\").content(\"Fill Group\").content(\"Rectangle Path 1\").position;");
    _txWrite(parts.fill.property("ADBE Vector Fill Color"), _txBoxCtrl("0006") + ";");
    _txWrite(parts.fillGroup.property("ADBE Vector Transform Group").property("ADBE Vector Group Opacity"), _txBoxCtrl("0005") + ".value && " + _txBoxCtrl("0001") + " < 3 ? " + _txBoxCtrl("0007") + " : 0;");
    _txWrite(parts.stroke.property("ADBE Vector Stroke Color"), _txBoxCtrl("0011") + ";");
    _txWrite(parts.stroke.property("ADBE Vector Stroke Width"), _txBoxCtrl("0013") + ";");
    _txWrite(parts.strokeGroup.property("ADBE Vector Transform Group").property("ADBE Vector Group Opacity"), _txBoxCtrl("0010") + ".value && " + _txBoxCtrl("0001") + " < 3 ? " + _txBoxCtrl("0014") + " : 0;");
    _txWrite(parts.offset.property("ADBE Vector Offset Amount"), "content(\"Text Box\").content(\"Stroke Group\").content(\"Stroke 1\").strokeWidth / 2;");
    try {
        dashes = parts.stroke.property("ADBE Vector Stroke Dashes");
        dash = dashes.addProperty("ADBE Vector Stroke Dash 1");
        gap = dashes.addProperty("ADBE Vector Stroke Gap 1");
        _txWrite(dash, _txBoxCtrl("0016") + ".value ? " + _txBoxCtrl("0017") + " : 0;");
        _txWrite(gap, _txBoxCtrl("0016") + ".value ? " + _txBoxCtrl("0018") + " : 0;");
        _txWrite(dashes.property("ADBE Vector Stroke Offset"), _txBoxCtrl("0019") + ";");
    } catch (eDash) {}
    _txWrite(parts.line.property("ADBE Vector Stroke Color"), _txBoxCtrl("0011") + ";");
    _txWrite(parts.line.property("ADBE Vector Stroke Width"), _txBoxCtrl("0013") + ";");
    _txWrite(parts.line.property("ADBE Vector Stroke Opacity"), _txBoxCtrl("0010") + ".value && " + _txBoxCtrl("0001") + " > 2 ? " + _txBoxCtrl("0014") + " : 0;");
    _txWrite(parts.group.property("ADBE Vector Transform Group").property("ADBE Vector Skew"), _txBoxCtrl("0036") + ";");
    _txWrite(shape.property("ADBE Transform Group").property("ADBE Anchor Point"), [
        "function cal(i, h, e, k, j) {",
        "  if (h > e) { var f = h; h = e; e = f; f = k; k = j; j = f; }",
        "  var g = (i - h) / (e - h);",
        "  return k + (j - k) * g;",
        "}",
        "var ancX = " + _txBoxCtrl("0032") + ";",
        "var ancY = " + _txBoxCtrl("0033") + ";",
        "var sample = " + _txBoxCtrl("0002") + ";",
        "var d = sample > 0 ? sample : time;",
        "var b = sourceRectAtTime(d);",
        "[cal(ancX, 0, 100, b.left, b.left + b.width), cal(ancY, 0, 100, b.top, b.top + b.height)];"
    ].join("\n"));
    _txWrite(shape.property("ADBE Transform Group").property("ADBE Position"), [
        "try {",
        "  var L = thisLayer.parent;",
        "  var sample = " + _txBoxCtrl("0002") + ";",
        "  var t = sample > 0 ? sample - L.startTime : time - L.startTime;",
        "  var r = L.sourceRectAtTime(t, false);",
        "  var mode = " + _txBoxCtrl("0001") + ";",
        "  var sx = " + _txBoxCtrl("0030") + ";",
        "  var sy = " + _txBoxCtrl("0031") + ";",
        "  var ox = " + _txBoxCtrl("0034") + " / 100;",
        "  var oy = " + _txBoxCtrl("0035") + " / 100;",
        "  var ml = (" + _txBoxCtrl("0023") + " / 2) / 100 * sx;",
        "  var mr = (" + _txBoxCtrl("0024") + " / 2) / 100 * sx;",
        "  var mt = (" + _txBoxCtrl("0025") + " / 2) / 100 * sy;",
        "  var mb = (" + _txBoxCtrl("0026") + " / 2) / 100 * sy;",
        "  var p;",
        "  if (mode == 1) p = transform.anchorPoint + [r.left + r.width / 2, r.top + r.height / 2];",
        "  else if (mode == 2) {",
        "    if (r.width > r.height) p = transform.anchorPoint + [r.left + r.width / 2, r.top + r.height / 1.333];",
        "    else p = transform.anchorPoint + [r.left + r.height / 2, r.top + r.height / 2];",
        "  } else if (mode == 3) p = transform.anchorPoint + [r.left + r.width / 2, r.top + r.height];",
        "  else p = transform.anchorPoint + [r.left + r.width, r.top + r.height / 2];",
        "  p = p + [-ml + mr, -mt + mb];",
        "  p + [r.width * ox, r.height * oy];",
        "} catch (err) { value; }"
    ].join("\n"));
    return shape;
}

function swissTextBox() {
    var comp = _txComp();
    var layers, made = 0, i, created = null;
    if (!comp) return _txFail("Open a composition");
    if (!_txEnsureJs()) return _txFail("Text Box needs the JavaScript expression engine");
    layers = _txSelectedText(comp);
    app.beginUndoGroup("Text Box");
    try {
        if (!layers.length) {
            created = _txAskText(comp, "Create a new text");
            if (!created) {
                app.endUndoGroup();
                return _txFail("Cancelled");
            }
            layers = [created];
        }
        for (i = 0; i < layers.length; i++) {
            if (layers[i].locked) continue;
            _txApplyBox(layers[i]);
            made++;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            try { comp.layer(i).selected = false; } catch (eOff) {}
        }
        for (i = 0; i < layers.length; i++) {
            try { layers[i].selected = true; } catch (eOn) {}
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) return _txFail("Select a text layer");
    return _txOk(_txCount(made, "Text box on 1 layer", "Text boxes on {n} layers"));
}

/* ---------- Split ---------- */

function _txPlain(text) {
    return String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function _txComposedText(doc) {
    var text = String(doc && doc.text || "");
    var out = "";
    var start = 0, line = 0, end, range, ch;
    if (!doc || !doc.boxText || typeof doc.composedLineRange !== "function") return _txPlain(text);
    try {
        while (start < text.length && line < 400) {
            range = doc.composedLineRange(line, line + 1);
            end = range.characterEnd;
            if (!(end > start)) break;
            out += text.substring(start, end);
            ch = text.charAt(end - 1);
            if (ch !== "\r" && ch !== "\n" && end < text.length) out += "\n";
            start = end;
            line++;
        }
        if (start < text.length) out += text.substring(start);
        return _txPlain(out);
    } catch (eComp) {
        return _txPlain(text);
    }
}

function _txSplitPieces(text, mode) {
    var src = _txPlain(text);
    var out = [];
    var i, parts, line, words, w, cursor;
    parts = src.split("\n");
    if (mode === "lines") {
        for (i = 0; i < parts.length; i++) {
            if (parts[i] !== "") out.push({ text: parts[i], line: i, start: 0, before: "", lineText: parts[i] });
        }
        return out;
    }
    for (i = 0; i < parts.length; i++) {
        line = parts[i];
        if (mode === "words") {
            words = line.split(/(\s+)/);
            cursor = 0;
            for (w = 0; w < words.length; w++) {
                if (!words[w] || /^\s+$/.test(words[w])) { cursor += words[w].length; continue; }
                out.push({ text: words[w], line: i, start: cursor, before: line.substring(0, cursor), lineText: line });
                cursor += words[w].length;
            }
        } else {
            for (w = 0; w < line.length; w++) {
                if (/\s/.test(line.charAt(w))) continue;
                out.push({ text: line.charAt(w), line: i, start: w, before: line.substring(0, w), lineText: line });
            }
        }
    }
    return out;
}

function _txFreezeText(layer) {
    var prop = _txDocProp(layer);
    var doc = prop.value;
    try { prop.expression = ""; } catch (eExpr) {}
    try { prop.expressionEnabled = false; } catch (eOff) {}
    try { while (prop.numKeys > 0) prop.removeKey(1); } catch (eKeys) {}
    prop.setValue(doc);
    return doc;
}

function _txMeasureText(layer, text, time) {
    var rect;
    if (!text) return { left: 0, top: 0, width: 0, height: 0 };
    _txSetText(layer, text);
    rect = layer.sourceRectAtTime(time, false);
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function _txParentKeep(child, parent) {
    var pos, ppos, next;
    if (!child || !parent) return;
    pos = child.property("ADBE Transform Group").property("ADBE Position").value;
    try { child.setParentWithJump(parent); } catch (eJump) {
        try { child.parent = parent; } catch (ePar) { return; }
    }
    try {
        if (child.sourcePointToComp && parent.sourcePointToComp) {
            var childOrigin = child.sourcePointToComp([0, 0]);
            var parentOrigin = parent.sourcePointToComp([0, 0]);
            if (Math.abs(childOrigin[0] - (pos[0])) > 0.5 || Math.abs(childOrigin[1] - pos[1]) > 0.5) {
                ppos = parent.property("ADBE Transform Group").property("ADBE Position").value;
                next = [pos[0] - ppos[0], pos[1] - ppos[1]];
                if (pos.length > 2) next.push((pos[2] || 0) - (ppos[2] || 0));
                child.property("ADBE Transform Group").property("ADBE Position").setValue(next);
            }
        }
    } catch (eFix) {}
}

function _txPieceShift(layer, piece, doc, time) {
    var just = ParagraphJustification.LEFT_JUSTIFY;
    var lineRect, beforeRect, throughRect, pieceRect, pieceRight, pieceCenter;
    try { just = doc.justification; } catch (eJust) {}
    pieceRect = _txMeasureText(layer, piece.text, time);
    pieceRight = pieceRect.left + pieceRect.width;
    pieceCenter = pieceRect.left + pieceRect.width / 2;
    if (!piece.before) {
        throughRect = pieceRect;
    } else {
        throughRect = _txMeasureText(layer, piece.before + piece.text, time);
    }
    if (just === ParagraphJustification.CENTER_JUSTIFY || just === ParagraphJustification.FULL_JUSTIFY_LASTLINE_CENTER) {
        lineRect = _txMeasureText(layer, piece.lineText, time);
        beforeRect = _txMeasureText(layer, piece.before, time);
        return (beforeRect.width + (throughRect.width - beforeRect.width) / 2 - lineRect.width / 2) - pieceCenter;
    }
    if (just === ParagraphJustification.RIGHT_JUSTIFY || just === ParagraphJustification.FULL_JUSTIFY_LASTLINE_RIGHT) {
        lineRect = _txMeasureText(layer, piece.lineText, time);
        return -(lineRect.width - throughRect.width) - pieceRight;
    }
    return (throughRect.left + throughRect.width) - pieceRight;
}

function _txSetText(layer, text) {
    var prop = _txDocProp(layer);
    var doc = prop.value;
    doc.text = text;
    prop.setValue(doc);
}

function _txMeasure(layer, text, time) {
    _txSetText(layer, text);
    return layer.sourceRectAtTime(time, false);
}

function _txRemoveAnimators(layer) {
    var animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    while (animators && animators.numProperties > 0) animators.property(1).remove();
}

function _txToShapes(comp, layer) {
    var before = comp.numLayers;
    var i, found = null;
    _txSelectOnly(comp, layer);
    app.executeCommand(3781);
    if (comp.numLayers > before) {
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).selected && !(comp.layer(i) instanceof TextLayer)) found = comp.layer(i);
        }
        if (!found) found = comp.layer(layer.index > 1 ? layer.index - 1 : 1);
    }
    return found;
}

function swissTextSplit(raw) {
    var spec = _txParse(raw);
    var mode = spec.mode === "words" || spec.mode === "lines" ? spec.mode : "characters";
    var comp = _txComp();
    var layers, made = 0, i, layer, pieces, p, copy, time, full, pos, lineH, base, doc, srcText, pieceLayer, shaped, kids;
    var deleteOriginal = !!spec.deleteOriginal;
    var convert = !!spec.convert;
    var removeAnim = !!spec.removeAnimators;
    if (!comp) return _txFail("Open a composition");
    layers = _txSelectedText(comp);
    if (!layers.length) return _txFail("Select a text layer");
    time = comp.time;
    app.beginUndoGroup("Split Text");
    try {
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (layer.locked) continue;
            doc = _txDocProp(layer).value;
            srcText = _txComposedText(doc);
            pieces = _txSplitPieces(srcText, mode);
            if (!pieces.length) continue;
            full = layer.sourceRectAtTime(time, false);
            base = layer.property("ADBE Transform Group").property("ADBE Position").value;
            lineH = 0;
            try { lineH = doc.autoLeading ? doc.fontSize * 1.2 : doc.leading; } catch (eLead) { lineH = 0; }
            if (!(lineH > 0)) lineH = full.height / Math.max(1, srcText.split("\n").length);
            kids = [];
            for (p = 0; p < pieces.length; p++) {
                copy = layer.duplicate();
                copy.name = pieces[p].text;
                _txFreezeText(copy);
                if (removeAnim) _txRemoveAnimators(copy);
                if (mode === "lines") {
                    _txSetText(copy, pieces[p].text);
                    pos = [base[0], base[1] + pieces[p].line * lineH];
                    if (base.length > 2) pos.push(base[2]);
                } else {
                    pos = [base[0] + _txPieceShift(copy, pieces[p], doc, time), base[1] + pieces[p].line * lineH];
                    if (base.length > 2) pos.push(base[2]);
                    _txSetText(copy, pieces[p].text);
                }
                copy.property("ADBE Transform Group").property("ADBE Position").setValue(pos);
                pieceLayer = copy;
                if (convert) {
                    shaped = _txToShapes(comp, copy);
                    if (shaped && shaped !== copy) {
                        try { shaped.name = pieces[p].text; } catch (eName) {}
                        try { copy.remove(); } catch (eDrop) { try { copy.enabled = false; } catch (eHide) {} }
                        pieceLayer = shaped;
                    }
                }
                try { pieceLayer.moveBefore(layer); } catch (eMove) {}
                if (!deleteOriginal) _txParentKeep(pieceLayer, layer);
                kids.push(pieceLayer);
                made++;
            }
            if (deleteOriginal) layer.remove();
            else layer.enabled = false;
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) return _txFail("Nothing to split");
    return _txOk(_txCount(made, "Split into 1 layer", "Split into {n} layers"));
}

/* ---------- Reveal ---------- */

function _txRevealCtrl(index) {
    return "fx(\"Pseudo/" + _TX_REVEAL_ID + "-" + index + "\")";
}

function _txRevealPresetFile() {
    var file = null;
    if (_TX_HOST) file = new File(_TX_HOST + "/text-reveal.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/text-reveal.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Text Reveal preset missing");
    return file;
}

function _txFindRevealFx(layer) {
    var parade = _txParade(layer);
    var i, fx, match;
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (!fx) continue;
        try { match = String(fx.matchName || ""); } catch (eMatch) { match = ""; }
        if (match === "Pseudo/" + _TX_REVEAL_ID || fx.name === "Text Reveal") return fx;
    }
    return null;
}

function _txRevealFollowExpr(owner) {
    return _skFxOrExpr(owner || "", "Reveal Follow", "Reveal Follow", "Reveal Follow", "Checkbox");
}

function _txRevealSourceExpr() {
    return [
        "var src = thisLayer;",
        "try {",
        "  if (" + _txRevealFollowExpr("") + " == 1) {",
        "    var ctrl = effect(\"Reveal Controller\")(\"Layer\");",
        "    if (ctrl) src = ctrl;",
        "  }",
        "} catch (eFollow) {}"
    ].join("\n");
}

function _txRevealMatteSourceExpr() {
    return [
        "var L = thisLayer.parent;",
        "var src = L;",
        "try {",
        "  if (" + _txRevealFollowExpr("L") + " == 1) {",
        "    var ctrl = L.effect(\"Reveal Controller\")(\"Layer\");",
        "    if (ctrl) src = ctrl;",
        "  }",
        "} catch (eFollow) {}"
    ].join("\n");
}

function _txRevealExpr() {
    return [
        "var L = thisLayer;",
        "try {",
        "  function easing(t, b, c, d, e) {",
        "    switch (e) {",
        "      case 2:",
        "        if ((t /= d / 2) < 1) return -c / 2 * (Math.sqrt(1 - t * t) - 1) + b;",
        "        return c / 2 * (Math.sqrt(1 - (t -= 2) * t) + 1) + b;",
        "      case 3:",
        "        if ((t /= d / 2) < 1) return c / 2 * t * t * t + b;",
        "        return c / 2 * ((t -= 2) * t * t + 2) + b;",
        "      case 4:",
        "        if ((t /= d / 2) < 1) return c / 2 * t * t + b;",
        "        return -c / 2 * ((--t) * (t - 2) - 1) + b;",
        "      case 5:",
        "        if ((t /= d / 2) < 1) return c / 2 * t * t * t * t + b;",
        "        return -c / 2 * ((t -= 2) * t * t * t - 2) + b;",
        "      case 6:",
        "        if ((t /= d / 2) < 1) return c / 2 * t * t * t * t * t + b;",
        "        return c / 2 * ((t -= 2) * t * t * t * t + 2) + b;",
        "      case 7:",
        "        return -c / 2 * (Math.cos(Math.PI * t / d) - 1) + b;",
        "    }",
        "    return b + c * (d ? t / d : 1);",
        "  }",
        "  function checkDirection(x, s) {",
        "    switch (x) {",
        "      case 1: return -[s[0] + " + _txRevealCtrl("0020") + ", 0];",
        "      case 2: return [s[0] + " + _txRevealCtrl("0019") + ", 0];",
        "      case 3: return -[0, s[1] + " + _txRevealCtrl("0022") + "];",
        "      case 4: return [0, s[1] + " + _txRevealCtrl("0021") + "];",
        "    }",
        "    return [0, 0];",
        "  }",
        "  " + _txRevealSourceExpr().replace(/\n/g, "\n  "),
        "  var fx = src.effect(\"Text Reveal\");",
        "  var enableIn = " + _txRevealCtrl("0002") + ".value;",
        "  var enableOut = " + _txRevealCtrl("0010") + ".value;",
        "  var dIn = " + _txRevealCtrl("0003") + ".value;",
        "  var dOut = " + _txRevealCtrl("0011") + ".value;",
        "  var easeInVal = " + _txRevealCtrl("0004") + ".value;",
        "  var easeOutVal = " + _txRevealCtrl("0012") + ".value;",
        "  var manInEase = " + _txRevealCtrl("0005") + ";",
        "  var manOutEase = " + _txRevealCtrl("0013") + ";",
        "  var inDis = " + _txRevealCtrl("0007") + ";",
        "  var outDis = " + _txRevealCtrl("0015") + ";",
        "  var inSpeed = " + _txRevealCtrl("0006") + ";",
        "  var outSpeed = " + _txRevealCtrl("0014") + ";",
        "  var inDur = linear(inSpeed, 0, 100, 2, 0.1);",
        "  var outDur = linear(outSpeed, 0, 100, 2, 0.1);",
        "  var padding = " + _txRevealCtrl("0018") + ";",
        "  var matteLayer = thisComp.layer(index - 1);",
        "  var ratioX = (matteLayer.toWorld([1, 0, 0]) - matteLayer.toWorld([0, 0, 0]));",
        "  var ratioY = (matteLayer.toWorld([0, 1, 0]) - matteLayer.toWorld([0, 0, 0]));",
        "  var scaleX = ratioX * 100 * matteLayer(\"Contents\")(1)(\"Contents\")(1)(\"Size\")[0] / 100;",
        "  var scaleY = ratioY * 100 * matteLayer(\"Contents\")(1)(\"Contents\")(1)(\"Size\")[1] / 100;",
        "  var boxSize = [scaleX[0], scaleY[1]] - [padding * ratioX[0], padding * ratioY[1]] + [1, 1];",
        "  var val = effect(\"Reveal Transform\")(\"ADBE Geometry2-0001\");",
        "  var pIn = checkDirection(dIn, boxSize) * (1 + inDis / 100);",
        "  var pOut = checkDirection(dOut, boxSize) * (1 + outDis / 100);",
        "  var inValue = [0, 0];",
        "  var outValue = [0, 0];",
        "  var fdur = thisComp.frameDuration;",
        "  if (enableIn) {",
        "    if (easeInVal == 1) inValue = pIn - linear(manInEase, 0, 100, [0, 0], pIn);",
        "    else if (time >= inPoint - fdur && time <= inPoint + inDur) inValue = pIn - easing(time - inPoint - fdur, [0, 0], pIn, inDur, easeInVal);",
        "  }",
        "  if (enableOut) {",
        "    if (easeOutVal == 1) outValue = linear(manOutEase, 0, 100, [0, 0], pOut);",
        "    else if (time <= outPoint + fdur && time >= outPoint - outDur) outValue = easing(time - outPoint + outDur + fdur, [0, 0], pOut, outDur, easeOutVal);",
        "  }",
        "  val + inValue + outValue;",
        "} catch (err) {",
        "  effect(\"Reveal Transform\")(\"ADBE Geometry2-0001\");",
        "}"
    ].join("\n");
}

function _txRevealMatteSizeExpr() {
    return [
        _txRevealMatteSourceExpr(),
        "try {",
        "  var fx = src.effect(\"Text Reveal\");",
        "  var padding = " + _txRevealCtrl("0018") + ";",
        "  var r = L.sourceRectAtTime(L.inPoint, true);",
        "  var textSize = [r.width + padding * 2 + " + _txRevealCtrl("0019") + " + " + _txRevealCtrl("0020") + ", r.height + padding * 2 + " + _txRevealCtrl("0021") + " + " + _txRevealCtrl("0022") + "];",
        "  textSize[0] == 0 ? [0, 0] : textSize;",
        "} catch (err) { [0, 0]; }"
    ].join("\n");
}

function _txRevealMattePosExpr() {
    return [
        _txRevealMatteSourceExpr(),
        "try {",
        "  var fx = src.effect(\"Text Reveal\");",
        "  var padding = " + _txRevealCtrl("0018") + ";",
        "  var r = L.sourceRectAtTime(L.inPoint, true);",
        "  var boxsize = content(\"Rectangle 1\").content(\"Rectangle Path 1\").size;",
        "  [r.left + boxsize[0] / 2 - padding - " + _txRevealCtrl("0019") + ", r.top + boxsize[1] / 2 - padding - " + _txRevealCtrl("0021") + "];",
        "} catch (err) { [0, 0]; }"
    ].join("\n");
}

function _txSetRevealValue(fx, index, value) {
    var prop;
    if (!fx || value == null) return;
    try { prop = fx.property("Pseudo/" + _TX_REVEAL_ID + "-" + index); } catch (eProp) { prop = null; }
    if (!prop) return;
    try { prop.setValue(value); } catch (eSet) {}
}

function _txApplyRevealControls(layer, spec) {
    var comp = layer.containingComp;
    var fx = _txFindRevealFx(layer);
    if (!fx) {
        _txSelectOnly(comp, layer);
        layer.applyPreset(_txRevealPresetFile());
        fx = _txFindRevealFx(layer);
    }
    if (!fx) throw new Error("Could not add Text Reveal");
    try { fx.name = "Text Reveal"; } catch (eName) {}
    fx = _txFindRevealFx(layer);
    _txSetRevealValue(fx, "0002", spec.enableIn === false ? 0 : 1);
    _txSetRevealValue(fx, "0003", spec.dirIn || 4);
    _txSetRevealValue(fx, "0004", spec.easeIn || 5);
    _txSetRevealValue(fx, "0010", spec.enableOut === false ? 0 : 1);
    _txSetRevealValue(fx, "0011", spec.dirOut || 3);
    _txSetRevealValue(fx, "0012", spec.easeOut || 5);
    if (spec.speed != null) {
        _txSetRevealValue(fx, "0006", spec.speed);
        _txSetRevealValue(fx, "0014", spec.speed);
    }
    if (spec.padding != null) _txSetRevealValue(fx, "0018", spec.padding);
    return fx;
}

function _txRevealMatteName(comp) {
    var base = "Text Matte";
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

function _txMatteFor(layer) {
    var comp = layer.containingComp;
    var matte = comp.layers.addShape();
    var parts;
    matte.name = _txRevealMatteName(comp);
    matte.moveBefore(layer);
    matte.parent = layer;
    matte.inPoint = layer.inPoint;
    matte.outPoint = layer.outPoint;
    if (layer.threeDLayer) matte.threeDLayer = true;
    parts = _txBoxRect(matte);
    parts.group.name = "Rectangle 1";
    parts = _txShapeParts(matte, "Rectangle 1");
    try { parts.stroke.remove(); } catch (eStroke) {}
    parts = _txShapeParts(matte, "Rectangle 1");
    _txWrite(parts.rect.property("ADBE Vector Rect Size"), _txRevealMatteSizeExpr());
    _txWrite(parts.rect.property("ADBE Vector Rect Position"), _txRevealMattePosExpr());
    _txWrite(parts.group.property("ADBE Vector Transform Group").property("ADBE Vector Anchor"), [
        "s = content(\"Rectangle 1\").content(\"Rectangle Path 1\").size[0];",
        "[s / 2, 0];"
    ].join("\n"));
    _txWrite(parts.group.property("ADBE Vector Transform Group").property("ADBE Vector Position"), "content(\"Rectangle 1\").transform.anchorPoint;");
    try { parts.fill.property("ADBE Vector Fill Color").setValue([0.14, 0.76, 0.33, 1]); } catch (eFill) {}
    _txWrite(matte.property("ADBE Transform Group").property("ADBE Position"), "//locked - do not change this property\n[0, 0];");
    try {
        if (parseFloat(app.version) >= 23) layer.setTrackMatte(matte, TrackMatteType.ALPHA);
        else layer.trackMatteType = TrackMatteType.ALPHA;
    } catch (eMatte) {
        try { layer.trackMatteType = TrackMatteType.ALPHA; } catch (eOld) {}
    }
    try { layer.enabled = true; } catch (eOn) {}
    try { matte.enabled = false; } catch (eOff) {}
    return matte;
}

function swissTextReveal(raw) {
    var spec = _txParse(raw);
    var comp = _txComp();
    var layers = [];
    var i, layer, ctrl = null, made = 0, geo;
    if (!comp) return _txFail("Open a composition");
    if (!_txEnsureJs()) return _txFail("Text Reveal needs the JavaScript expression engine");
    for (i = 0; i < comp.selectedLayers.length; i++) layers.push(comp.selectedLayers[i]);
    if (!layers.length) return _txFail("Select layers to reveal");
    if (spec.speed == null) spec.speed = 50;
    if (spec.padding == null) spec.padding = 10;
    app.beginUndoGroup("Text Reveal");
    try {
        if (spec.controller) {
            ctrl = comp.layers.addNull();
            ctrl.name = "Text Reveal Controller";
            ctrl.guideLayer = true;
            _txApplyRevealControls(ctrl, spec);
        }
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (layer.locked || layer.guideLayer) continue;
            if (_txFindFx(layer, "Reveal Transform")) continue;
            if (!ctrl) _txApplyRevealControls(layer, spec);
            else _skApplyCompact(layer, "reveal-follow.ffx", "Pseudo/ZKRevFol", "Reveal Follow");
            _txMatteFor(layer);
            geo = _txAddFx(layer, "ADBE Geometry2", "Reveal Transform");
            try { geo.property("ADBE Geometry2-0001").setValue([comp.width / 2, comp.height / 2]); } catch (eAnc) {}
            _txWrite(geo.property("ADBE Geometry2-0002"), _txRevealExpr());
            try { layer.enabled = true; } catch (eKeep) {}
            made++;
        }
        if (ctrl) {
            for (i = 0; i < layers.length; i++) {
                layer = layers[i];
                if (layer.locked || layer.guideLayer) continue;
                if (!_txFindFx(layer, "Reveal Follow")) continue;
                _txAddFx(layer, "ADBE Layer Control", "Reveal Controller").property(1).setValue(ctrl.index);
            }
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) return _txFail("No layers to reveal");
    return _txOk(_txCount(made, "Reveal on 1 layer", "Reveal on {n} layers"));
}

/* ---------- Highlight ---------- */

function _txHex(rgb) {
    return rgb;
}

function _txHiLabel(text) {
    var clean = String(text || "").replace(/[\r\n\3]/g, " ");
    if (clean.length > 20) clean = clean.substring(0, 20) + "...";
    return clean;
}

function _txHiStyleIndex(style) {
    if (style === "scribble") return 1;
    if (style === "textbox") return 2;
    if (style === "marker") return 3;
    return 0;
}

function _txHiFx(layer) {
    return _skApplyCompact(layer, "highlight.ffx", "Pseudo/ZKHiLite", "Highlight");
}

function _txHiProp(layer, name) {
    var fx = _txHiFx(layer);
    var p = null;
    try { p = fx.property(name); } catch (eProp) { p = null; }
    if (p) return p;
    try {
        fx = _txFindFx(layer, name);
        if (fx) return fx.property(1);
    } catch (eOld) {}
    return null;
}

function _txHiSet(layer, name, value) {
    var p = _txHiProp(layer, name);
    if (!p || value == null) return p;
    try { p.setValue(value); } catch (eSet) {}
    return p;
}

function _txHiExpr(field, oldProp) {
    return _skFxOrExpr("", "Highlight", field, field, oldProp || "Slider");
}

function _txHiLayerExpr(layerName, field, oldProp) {
    return _skFxOrExpr("thisComp.layer(\"" + String(layerName).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + "\")", "Highlight", field, field, oldProp || "Slider");
}

function _txHiEase(prop) {
    var ease = new KeyframeEase(0, 33.33);
    var i;
    for (i = 1; i <= prop.numKeys; i++) {
        try { prop.setTemporalEaseAtKey(i, [ease], [ease]); } catch (eEase) {}
    }
}

function _txHiReveal(layer, start) {
    var slider = _txHiProp(layer, "Reveal Animation");
    slider.setValueAtTime(start, 0);
    slider.setValueAtTime(start + 1, 100);
    _txHiEase(slider);
    return slider;
}

function _txHiParent(shape, text) {
    var tr = shape.property("ADBE Transform Group");
    shape.parent = text;
    shape.moveAfter(text);
    shape.inPoint = text.inPoint;
    shape.outPoint = text.outPoint;
    try { tr.property("ADBE Scale").setValue([100, 100]); } catch (eSc) {}
    try { tr.property("ADBE Rotate Z").setValue(0); } catch (eRot) {}
    try { tr.property("ADBE Position").setValue([0, 0]); } catch (ePos) {}
    try { tr.property("ADBE Anchor Point").setValue([0, 0]); } catch (eAnc) {}
}

function _txHiMeasure(text, time) {
    var doc = text.property("ADBE Text Properties").property("ADBE Text Document").value;
    var raw = String(doc.text || "");
    var scale = text.property("ADBE Transform Group").property("ADBE Scale").value;
    var probe = null;
    var layer = null;
    var full = null;
    var xRect = null;
    var descRect = null;
    var fullHeight = 0;
    var lines = [];
    var rtl = false;
    var just = doc.justification;
    try {
        rtl = typeof ParagraphDirection !== "undefined" && doc.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT;
    } catch (eDir) { rtl = false; }
    probe = app.project.items.addComp("SK Highlight Probe", 64, 64, 1, 1, 30);
    try {
        layer = probe.layers.addText(doc);
        var probeDoc = layer.property("ADBE Text Properties").property("ADBE Text Document");
        probeDoc.setValue(raw || "X");
        full = layer.sourceRectAtTime(0, false);
        fullHeight = full.height;
        probeDoc.setValue("X");
        xRect = layer.sourceRectAtTime(0, false);
        probeDoc.setValue("Xgqyjp");
        descRect = layer.sourceRectAtTime(0, false);
        var parts = raw.split(/\r\n|\n|\r/);
        var i, rect, left;
        if (!parts.length) parts = [raw];
        for (i = 0; i < parts.length; i++) {
            probeDoc.setValue(parts[i] === "" ? " " : parts[i]);
            rect = layer.sourceRectAtTime(0, false);
            if (rect.width === 0) continue;
            if (just === ParagraphJustification.CENTER_JUSTIFY || just === ParagraphJustification.FULL_JUSTIFY_LASTLINE_CENTER) {
                left = full.left + full.width / 2 - rect.width / 2;
            } else if (just === ParagraphJustification.RIGHT_JUSTIFY || just === ParagraphJustification.FULL_JUSTIFY_LASTLINE_RIGHT) {
                left = full.left + full.width - rect.width;
            } else {
                left = full.left;
            }
            lines.push({ left: left, right: left + rect.width, index: i });
        }
    } finally {
        try { if (probe) probe.remove(); } catch (eRm) {}
    }
    return {
        doc: doc,
        text: raw,
        full: full,
        xRect: xRect,
        xHeight: xRect ? xRect.height : 0,
        fullHeight: fullHeight,
        descRect: descRect,
        descenders: /[gjpqy,;]/.test(raw),
        ascenders: /[A-Zfhlktbd]/.test(raw),
        lines: lines,
        rtl: rtl,
        scaleX: scale[0] || 100,
        scaleY: scale[1] || 100,
        leading: doc.leading || doc.fontSize * 1.2
    };
}

function _txHiLineName(n) {
    return "Line-" + (n < 10 ? "0" : "") + n;
}

function _txHiPath(group, x1, x2, y, rtl) {
    var path = group.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape");
    var sh = new Shape();
    sh.vertices = rtl ? [[x2, y], [x1, y]] : [[x1, y], [x2, y]];
    sh.inTangents = [[0, 0], [0, 0]];
    sh.outTangents = [[0, 0], [0, 0]];
    sh.closed = false;
    path.setValue(sh);
}

function _txHiTrim(shape) {
    var root = shape.property("ADBE Root Vectors Group");
    var groups = [];
    var total = 0;
    var i, group, path, verts, width, walked, startPct, endPct, trim;
    for (i = 1; i <= root.numProperties; i++) {
        group = root.property(i);
        if (group.matchName !== "ADBE Vector Group") continue;
        path = group.property("ADBE Vectors Group").property(1).property("ADBE Vector Shape").value;
        verts = path.vertices;
        width = Math.abs(verts[1][0] - verts[0][0]);
        total += width;
        groups.push({ group: group, width: width });
    }
    if (total <= 0) total = 1;
    walked = 0;
    for (i = 0; i < groups.length; i++) {
        startPct = walked / total * 100;
        walked += groups[i].width;
        endPct = walked / total * 100;
        trim = groups[i].group.property("ADBE Vectors Group").addProperty("ADBE Vector Filter - Trim");
        _txWrite(trim.property("ADBE Vector Trim End"), "var s = " + _txHiExpr("Reveal Animation") + ";\nlinear(s, " + startPct.toFixed(2) + ", " + endPct.toFixed(2) + ", 0, 100);");
    }
}

function _txHiWave(layer) {
    var wave = layer.property("ADBE Effect Parade").addProperty("ADBE Wave Warp");
    try { wave.property("ADBE Wave Warp-0001").setValue(9); } catch (e1) {}
    try { wave.property("ADBE Wave Warp-0002").setValue(7); } catch (e2) {}
    try { wave.property("ADBE Wave Warp-0003").setValue(300); } catch (e3) {}
    try { wave.property("ADBE Wave Warp-0005").setValue(0); } catch (e5) {}
    try { wave.property("ADBE Wave Warp-0008").setValue(2); } catch (e8) {}
}

function _txHiBackground(comp, text, spec, metrics, styleIndex, start) {
    var shape = comp.layers.addShape();
    var root, stroke, i, line, pad, y, half, box, shift, round;
    var strokeW = spec.stroke || 5;
    var marginW = spec.marginW || 10;
    var marginH = spec.marginH || 10;
    var offset = spec.offset || 0;
    var color = spec.color || [1, 0.682, 0, 1];
    var metricZ = 0;
    _txHiParent(shape, text);
    shape.label = styleIndex === 0 ? 10 : (styleIndex === 1 ? 9 : 2);
    root = shape.property("ADBE Root Vectors Group");
    if (styleIndex <= 1) {
        box = strokeW;
        metricZ = box;
        half = box / 2;
        pad = 2;
        shift = 0;
    } else {
        if (spec.recolor && metrics.descenders && metrics.descRect) {
            metricZ = metrics.descRect.height;
            box = metricZ + marginH;
            half = metrics.descRect.top + metrics.descRect.height / 2;
        } else {
            metricZ = metrics.full.height;
            box = metricZ + marginH;
            half = metrics.full.top + metrics.full.height / 2;
        }
        pad = marginW;
        shift = 0;
    }
    for (i = 0; i < metrics.lines.length; i++) {
        line = metrics.lines[i];
        y = ((line.index * metrics.leading * metrics.scaleY / 100) + half - (metricZ * shift)) / (metrics.scaleX / 100);
        if (metrics.doc.boxText) y += box;
        var group = root.addProperty("ADBE Vector Group");
        group.name = _txHiLineName(i + 1);
        _txHiPath(group, line.left - pad, line.right + pad + 4, y, metrics.rtl);
        if (styleIndex <= 1) {
            _txWrite(group.property("ADBE Vector Transform Group").property("ADBE Vector Position"), "[0, " + _txHiExpr("Offset") + "]");
        }
    }
    stroke = root.addProperty("ADBE Vector Graphic - Stroke");
    _txHiFx(shape);
    _txHiReveal(shape, start);
    _txHiSet(shape, "Background Color", color);
    _txHiSet(shape, "Stroke Width", styleIndex <= 1 ? strokeW : box);
    _txWrite(stroke.property("ADBE Vector Stroke Width"), _txHiExpr("Stroke Width"));
    _txWrite(stroke.property("ADBE Vector Stroke Color"), _txHiExpr("Background Color", "Color"));
    if (styleIndex <= 1) _txHiSet(shape, "Offset", offset);
    _txHiTrim(shape);
    shape.name = "Text Background: " + _txHiLabel(metrics.text);
    round = styleIndex === 1 || styleIndex === 3;
    if (round) {
        try { stroke.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (eCap) {}
        try { stroke.property("ADBE Vector Stroke Line Join").setValue(2); } catch (eJoin) {}
        _txHiWave(shape);
    }
    return shape;
}

function _txHiRecolor(comp, text, spec, metrics, styleIndex, start, background) {
    var shape = comp.layers.addShape();
    var root, stroke, i, line, y, sample, strokeW;
    var textColor = spec.textColor || [0, 0, 0, 1];
    var marginH = spec.marginH || 10;
    _txHiParent(shape, text);
    shape.moveBefore(text);
    shape.label = 6;
    shape.name = "Text Highlight: " + _txHiLabel(metrics.text);
    sample = metrics.descenders ? metrics.descRect : metrics.xRect;
    root = shape.property("ADBE Root Vectors Group");
    strokeW = sample.height;
    if (styleIndex > 1 && metrics.descenders) strokeW += marginH;
    else if (styleIndex > 1) strokeW = metrics.xHeight + marginH;
    for (i = 0; i < metrics.lines.length; i++) {
        line = metrics.lines[i];
        if (styleIndex <= 1 || metrics.descenders) {
            y = ((line.index * metrics.leading * metrics.scaleY / 100) + sample.top + sample.height / 2) / (metrics.scaleX / 100);
        } else {
            y = ((line.index * metrics.leading * metrics.scaleY / 100) + (metrics.xHeight + marginH) / 2 - metrics.xHeight * 0.5) / (metrics.scaleX / 100);
        }
        var group = root.addProperty("ADBE Vector Group");
        group.name = _txHiLineName(i + 1);
        _txHiPath(group, line.left - (styleIndex <= 1 ? 2 : (spec.marginW || 10)), line.right + (styleIndex <= 1 ? 2 : (spec.marginW || 10)) + 4, y, metrics.rtl);
    }
    stroke = root.addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Width").setValue(strokeW + 4);
    _txHiSet(shape, "Highlight Color", textColor);
    _txWrite(stroke.property("ADBE Vector Stroke Color"), _txHiExpr("Highlight Color", "Color"));
    if (styleIndex === 3 && spec.shape !== false) {
        try { stroke.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (eCap) {}
        try { stroke.property("ADBE Vector Stroke Line Join").setValue(2); } catch (eJoin) {}
    }
    if (background) {
        _txWrite(_txHiProp(shape, "Reveal Animation"), _txHiLayerExpr(background.name, "Reveal Animation"));
    } else {
        _txHiReveal(shape, start);
    }
    _txHiTrim(shape);
    try {
        if (parseFloat(app.version) >= 23) shape.setTrackMatte(text, TrackMatteType.ALPHA);
        else {
            var matte = shape.property("ADBE Effect Parade").addProperty("ADBE Set Matte3");
            matte.property(1).setValue(text.index);
        }
    } catch (eMatte) {}
    try { text.enabled = true; } catch (eOn) {}
    return shape;
}

function _txHiAnimator(text, textColor, start, comp) {
    var animators = text.property("ADBE Text Properties").property("ADBE Text Animators");
    var animator = animators.addProperty("ADBE Text Animator");
    var props = animator.property("ADBE Text Animator Properties");
    var selector, end;
    animator.name = "Highlight Color";
    props.addProperty("ADBE Text Fill Color");
    props.property("ADBE Text Fill Color").setValue([textColor[0], textColor[1], textColor[2], 1]);
    selector = animator.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    end = Math.min(text.outPoint, start + 1);
    if (end <= start) end = Math.min(text.outPoint, start + comp.frameDuration);
    selector.property("ADBE Text Percent End").setValueAtTime(start, 0);
    selector.property("ADBE Text Percent End").setValueAtTime(end, 100);
    _txHiEase(selector.property("ADBE Text Percent End"));
}

function swissTextHighlight(raw) {
    var spec = _txParse(raw);
    var comp = _txComp();
    var layers, i, layer, made = 0;
    var styleIndex = _txHiStyleIndex(spec.style || "scribble");
    var textColor = spec.textColor || [0, 0, 0, 1];
    var start, metrics, background;
    if (!comp) return _txFail("Open a composition");
    if (!_txEnsureJs()) return _txFail("Highlight needs the JavaScript expression engine");
    layers = _txSelectedText(comp);
    if (!layers.length) return _txFail("Select a text layer");
    app.beginUndoGroup("Highlight Text");
    try {
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            if (layer.locked) continue;
            start = comp.time;
            if (start < layer.inPoint) start = layer.inPoint;
            if (start > layer.outPoint - comp.frameDuration) start = layer.inPoint;
            metrics = _txHiMeasure(layer, comp.time);
            if (!metrics.lines.length) continue;
            background = null;
            if (spec.shape !== false) background = _txHiBackground(comp, layer, spec, metrics, styleIndex, start);
            if (spec.recolor) {
                _txHiAnimator(layer, textColor, start, comp);
                _txHiRecolor(comp, layer, spec, metrics, styleIndex, start, background);
            }
            made++;
        }
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!made) return _txFail("Nothing to highlight");
    return _txOk(_txCount(made, "Highlight on 1 layer", "Highlight on {n} layers"));
}

/* ---------- Find and Replace Text ---------- */

function _txWordChar(ch) {
    return /[0-9A-Za-z\u00C0-\u024F]/.test(ch);
}

function _txFindHits(text, find, matchCase, notInside) {
    var src = String(text || "");
    var needle = String(find || "");
    var hay = matchCase ? src : src.toLowerCase();
    var pin = matchCase ? needle : needle.toLowerCase();
    var hits = [];
    var at = 0, idx, before, after;
    if (!pin) return hits;
    while (at <= hay.length - pin.length) {
        idx = hay.indexOf(pin, at);
        if (idx < 0) break;
        before = idx > 0 ? src.charAt(idx - 1) : "";
        after = idx + needle.length < src.length ? src.charAt(idx + needle.length) : "";
        if (!notInside || (!_txWordChar(before) && !_txWordChar(after))) hits.push(idx);
        at = idx + Math.max(1, pin.length);
    }
    return hits;
}

function _txReplaceText(text, find, repl, matchCase, notInside) {
    var hits = _txFindHits(text, find, matchCase, notInside);
    var out = String(text || "");
    var i;
    for (i = hits.length - 1; i >= 0; i--) {
        out = out.substring(0, hits[i]) + repl + out.substring(hits[i] + find.length);
    }
    return { text: out, count: hits.length };
}

function _txWalkComps(scope, cb) {
    var comp = _txComp();
    var i, j, item, layer;
    function walkComp(target) {
        if (!target) return;
        for (j = 1; j <= target.numLayers; j++) {
            layer = target.layer(j);
            if (_txIsText(layer)) cb(target, layer);
        }
    }
    if (scope === "layers") {
        if (!comp) return;
        for (i = 0; i < comp.selectedLayers.length; i++) {
            if (_txIsText(comp.selectedLayers[i])) cb(comp, comp.selectedLayers[i]);
        }
        return;
    }
    if (scope === "comp") {
        walkComp(comp);
        return;
    }
    if (scope === "comps") {
        for (i = 1; i <= app.project.numItems; i++) {
            item = app.project.item(i);
            if (item instanceof CompItem && item.selected) walkComp(item);
        }
        return;
    }
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem) walkComp(item);
    }
}

function _txLayerText(layer) {
    var prop = _txDocProp(layer);
    var doc;
    try {
        if (prop.numKeys > 0) return String(prop.keyValue(1).text);
        doc = prop.value;
        return String(doc.text || "");
    } catch (e) { return ""; }
}

function swissTextFindPreview(raw) {
    var spec = _txParse(raw);
    var rows = [];
    var find = String(spec.find || "");
    if (!find) return _txFail("Type the text to find");
    _txWalkComps(spec.scope || "layers", function (comp, layer) {
        var current = _txLayerText(layer);
        var next = _txReplaceText(current, find, String(spec.replace || ""), !!spec.matchCase, !!spec.notInside);
        if (!next.count) return;
        rows.push("{\"comp\":" + _txEnc(comp.name) + ",\"compId\":" + comp.id + ",\"layer\":" + layer.index + ",\"name\":" + _txEnc(layer.name) + ",\"current\":" + _txEnc(current) + ",\"next\":" + _txEnc(next.text) + ",\"count\":" + next.count + "}");
    });
    return '{"ok":true,"rows":[' + rows.join(",") + "]}";
}

function _txApplyReplace(layer, find, repl, matchCase, notInside) {
    var prop = _txDocProp(layer);
    var changed = 0;
    function rewrite(doc) {
        var result = _txReplaceText(doc.text, find, repl, matchCase, notInside);
        if (!result.count) return doc;
        changed += result.count;
        doc.text = result.text;
        return doc;
    }
    if (prop.numKeys > 0) {
        var k, doc;
        for (k = 1; k <= prop.numKeys; k++) {
            doc = rewrite(prop.keyValue(k));
            prop.setValueAtTime(prop.keyTime(k), doc);
        }
    } else {
        prop.setValue(rewrite(prop.value));
    }
    return changed;
}

function swissTextFindReplace(raw) {
    var spec = _txParse(raw);
    var find = String(spec.find || "");
    var changed = 0, layers = 0;
    if (!find) return _txFail("Type the text to find");
    app.beginUndoGroup("Find and Replace Text");
    try {
        _txWalkComps(spec.scope || "layers", function (comp, layer) {
            var n;
            if (layer.locked) return;
            n = _txApplyReplace(layer, find, String(spec.replace || ""), !!spec.matchCase, !!spec.notInside);
            if (n) { changed += n; layers++; }
        });
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!changed) return _txFail("No matches");
    return _txOk("Replaced " + changed + (changed === 1 ? " match" : " matches") + " in " + layers + (layers === 1 ? " layer" : " layers"));
}

function swissTextShowLayer(raw) {
    var spec = _txParse(raw);
    var i, item, comp = null, layer;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem && item.id === spec.compId) { comp = item; break; }
    }
    if (!comp) return _txFail("Composition not found");
    comp.openInViewer();
    for (i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    layer = comp.layer(spec.layer);
    if (layer) layer.selected = true;
    return _txOk("Selected");
}

/* ---------- Replace Fonts ---------- */

function _txFontName(layer) {
    try { return String(_txDocProp(layer).value.font || ""); } catch (e) { return ""; }
}

function _txFontLabel(post) {
    var fonts, fam, style;
    post = String(post || "");
    try {
        fonts = app.fonts.getFontsByPostScriptName(post);
        if (fonts && fonts.length) {
            fam = String(fonts[0].familyName || "");
            style = String(fonts[0].styleName || "");
            if (fam && style) return fam + " " + style;
            if (fam) return fam;
        }
    } catch (eFont) {}
    return post;
}

function _txDocFonts(doc) {
    var text = "";
    var counts = {};
    var i, font, len;
    try { text = String(doc.text || ""); } catch (eText) { text = ""; }
    len = text.length;
    if (typeof doc.characterRange === "function" && len > 0) {
        for (i = 0; i < len; i++) {
            font = "";
            try { font = String(doc.characterRange(i, i + 1).font || ""); } catch (eRange) { font = ""; }
            if (!font) {
                try { font = String(doc.font || ""); } catch (eDoc) { font = ""; }
            }
            if (!font) continue;
            counts[font] = (counts[font] || 0) + 1;
        }
    } else {
        try { font = String(doc.font || ""); } catch (eOne) { font = ""; }
        if (font) counts[font] = len || 1;
    }
    return { counts: counts, len: len };
}

function _txLayerFontInfo(layer) {
    var prop = _txDocProp(layer);
    var info = { fonts: {}, keys: 0, len: 0 };
    var k, doc, usage, key;
    try { info.keys = prop.numKeys; } catch (eKeys) { info.keys = 0; }
    if (info.keys > 0) {
        for (k = 1; k <= info.keys; k++) {
            doc = prop.keyValue(k);
            usage = _txDocFonts(doc);
            if (usage.len > info.len) info.len = usage.len;
            for (key in usage.counts) {
                if (!usage.counts.hasOwnProperty(key)) continue;
                if (!info.fonts[key]) info.fonts[key] = { chars: 0, keys: 0 };
                info.fonts[key].chars += usage.counts[key];
                info.fonts[key].keys += 1;
            }
        }
    } else {
        usage = _txDocFonts(prop.value);
        info.len = usage.len;
        for (key in usage.counts) {
            if (!usage.counts.hasOwnProperty(key)) continue;
            info.fonts[key] = { chars: usage.counts[key], keys: 0 };
        }
    }
    return info;
}

function _txWhereFont(info, post) {
    var hit = info.fonts[post];
    if (!hit) return "";
    if (info.keys > 0) return "In " + hit.keys + " of " + info.keys + (info.keys === 1 ? " keyframe" : " keyframes");
    if (hit.chars >= info.len) return "All text";
    return hit.chars + " of " + info.len + " characters";
}

function _txReplaceDocFont(doc, from, to) {
    var usage = _txDocFonts(doc);
    var hit = usage.counts[from] || 0;
    var i, range, changed = 0;
    if (!hit) return 0;
    if (hit >= usage.len && usage.len > 0) {
        doc.font = to;
        return hit;
    }
    if (typeof doc.characterRange !== "function") {
        if (doc.font === from) {
            doc.font = to;
            return hit;
        }
        return 0;
    }
    for (i = 0; i < usage.len; i++) {
        try {
            range = doc.characterRange(i, i + 1);
            if (String(range.font || "") === from) {
                range.font = to;
                changed++;
            }
        } catch (eRange) {}
    }
    return changed;
}

function _txFontStillThere(doc, from) {
    var usage = _txDocFonts(doc);
    return (usage.counts[from] || 0) > 0;
}

function _txCollectFontLayers(scope, nested, cb) {
    var seen = {};
    function walk(comp, depth) {
        var j, layer, src;
        if (!comp || seen[comp.id]) return;
        seen[comp.id] = true;
        for (j = 1; j <= comp.numLayers; j++) {
            layer = comp.layer(j);
            if (_txIsText(layer)) cb(comp, layer);
            if (nested && depth < 8) {
                try {
                    src = layer.source;
                    if (src && src instanceof CompItem) walk(src, depth + 1);
                } catch (eSrc) {}
            }
        }
    }
    var comp = _txComp();
    var i, item, layer, src;
    if (scope === "layers") {
        if (!comp) return;
        for (i = 0; i < comp.selectedLayers.length; i++) {
            layer = comp.selectedLayers[i];
            if (_txIsText(layer)) cb(comp, layer);
            if (nested) {
                try {
                    src = layer.source;
                    if (src && src instanceof CompItem) walk(src, 1);
                } catch (eSel) {}
            }
        }
        return;
    }
    if (scope === "comp") { walk(comp, 0); return; }
    if (scope === "comps") {
        for (i = 1; i <= app.project.numItems; i++) {
            item = app.project.item(i);
            if (item instanceof CompItem && item.selected) walk(item, 0);
        }
        return;
    }
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem) walk(item, 0);
    }
}

function swissTextFontScan(raw) {
    var spec = _txParse(raw);
    var fonts = {};
    var rows = [];
    var names = [];
    var key, want, info, locked;
    want = String(spec.font || "");
    _txCollectFontLayers(spec.scope || "comp", !!spec.nested, function (comp, layer) {
        var post;
        info = _txLayerFontInfo(layer);
        locked = false;
        try { locked = !!layer.locked; } catch (eLock) { locked = false; }
        for (post in info.fonts) {
            if (!info.fonts.hasOwnProperty(post)) continue;
            if (!fonts[post]) fonts[post] = { count: 0, locked: 0 };
            fonts[post].count += 1;
            if (locked) fonts[post].locked += 1;
        }
        if (!want || !info.fonts[want]) return;
        rows.push("{\"comp\":" + _txEnc(comp.name) + ",\"compId\":" + comp.id + ",\"layer\":" + layer.index + ",\"name\":" + _txEnc(layer.name) + ",\"where\":" + _txEnc(_txWhereFont(info, want)) + ",\"locked\":" + (locked ? "true" : "false") + "}");
    });
    for (key in fonts) {
        if (!fonts.hasOwnProperty(key)) continue;
        names.push("{\"post\":" + _txEnc(key) + ",\"label\":" + _txEnc(_txFontLabel(key)) + ",\"count\":" + fonts[key].count + ",\"locked\":" + fonts[key].locked + "}");
    }
    names.sort();
    return '{"ok":true,"fonts":[' + names.join(",") + "]," + '"rows":[' + rows.join(",") + "]}";
}

function _txPushFont(out, font) {
    try {
        if (!font || !font.postScriptName) return;
        out.push("{\"post\":" + _txEnc(font.postScriptName) + ",\"family\":" + _txEnc(font.familyName) + ",\"style\":" + _txEnc(font.styleName) + "}");
    } catch (eFont) {}
}

function swissTextFontList() {
    var out = [];
    var i, j, font, all, group;
    try { all = app.fonts.allFonts; } catch (eAll) { all = null; }
    if (!all) return '{"ok":true,"fonts":[]}';
    for (i = 0; i < all.length; i++) {
        group = all[i];
        if (group && typeof group.postScriptName === "undefined" && group.length) {
            for (j = 0; j < group.length; j++) _txPushFont(out, group[j]);
        } else {
            _txPushFont(out, group);
        }
    }
    return '{"ok":true,"fonts":[' + out.join(",") + "]}";
}

function swissTextFontReplace(raw) {
    var spec = _txParse(raw);
    var from = String(spec.font || "");
    var to = String(spec.replace || "");
    var changed = 0, locked = 0, partly = 0, failed = 0;
    if (!from || !to) return _txFail("Pick the font to find and the replacement");
    if (from === to) return _txFail("Same font");
    app.beginUndoGroup("Replace Fonts");
    try {
        _txCollectFontLayers(spec.scope || "comp", !!spec.nested, function (comp, layer) {
            var prop, doc, k, n, hit, left;
            try {
                if (!_txLayerFontInfo(layer).fonts[from]) return;
                if (layer.locked) { locked++; return; }
                prop = _txDocProp(layer);
                hit = 0;
                left = false;
                if (prop.numKeys > 0) {
                    for (k = 1; k <= prop.numKeys; k++) {
                        doc = prop.keyValue(k);
                        n = _txReplaceDocFont(doc, from, to);
                        if (!n) continue;
                        prop.setValueAtTime(prop.keyTime(k), doc);
                        hit += n;
                        if (_txFontStillThere(prop.keyValue(k), from)) left = true;
                    }
                } else {
                    doc = prop.value;
                    n = _txReplaceDocFont(doc, from, to);
                    if (n) {
                        prop.setValue(doc);
                        hit = n;
                        if (_txFontStillThere(prop.value, from)) left = true;
                    }
                }
                if (!hit) { failed++; return; }
                changed++;
                if (left) partly++;
            } catch (eLayer) {
                failed++;
            }
        });
    } catch (eRun) {
        app.endUndoGroup();
        return _txFail(_txMsg(eRun));
    }
    app.endUndoGroup();
    if (!changed && locked) return _txFail("Only locked layers use it");
    if (!changed) return _txFail("No layers use that font");
    var msg = "Replaced in " + changed + (changed === 1 ? " layer" : " layers");
    if (partly) msg += " · " + partly + " partly";
    if (locked) msg += " · " + locked + " locked";
    if (failed) msg += " · " + failed + " failed";
    return _txOk(msg);
}

if (typeof $ !== "undefined" && $.global) {
    $.global.swissTextTypewriter = swissTextTypewriter;
    $.global.swissTextWiggly = swissTextWiggly;
    $.global.swissTextLimiter = swissTextLimiter;
    $.global.swissTextBox = swissTextBox;
    $.global.swissTextSplit = swissTextSplit;
    $.global.swissTextReveal = swissTextReveal;
    $.global.swissTextHighlight = swissTextHighlight;
    $.global.swissTextFindPreview = swissTextFindPreview;
    $.global.swissTextFindReplace = swissTextFindReplace;
    $.global.swissTextShowLayer = swissTextShowLayer;
    $.global.swissTextFontScan = swissTextFontScan;
    $.global.swissTextFontList = swissTextFontList;
    $.global.swissTextFontReplace = swissTextFontReplace;
}
