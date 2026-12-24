function flyPing() {
    return "ok";
}

var FLY_TAG = /FLY\|c:(\d+)\|s:(\d+)\|n:(\d+)\|o:(\d+)\|p:(\d+)/;
var FLY_MAX = 300;

function flyErr(msg) {
    return "err|" + String(msg || "Error").replace(/[\r\n]+/g, " ");
}

function flyOk(msg) {
    return "ok|" + String(msg || "Done").replace(/[\r\n]+/g, " ");
}

function flyParse(s) {
    if (s && typeof s === "object") return s;
    s = String(s || "");
    if (!s) return null;
    if (typeof JSON !== "undefined" && JSON.parse) {
        try { return JSON.parse(s); } catch (e) {}
    }
    try { return eval("(" + s + ")"); } catch (e2) { return null; }
}

function flyNum(v, fallback, min, max) {
    var n = parseFloat(v);
    if (isNaN(n)) n = fallback;
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
}

function flyQuote(s) {
    return '"' + String(s == null ? "" : s)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\r/g, "")
        .replace(/\n/g, " ") + '"';
}

function getActiveComp() {
    var item = app.project && app.project.activeItem;
    return (item && item instanceof CompItem) ? item : null;
}

function isFlyControllerName(name) {
    return /^FLY_CTRL(\b|_)/.test(name || "");
}

function paradeHas(layer, name) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return false; }
    if (!fx) return false;
    for (var i = 1; i <= fx.numProperties; i++) {
        try {
            if (fx.property(i).name === name) return true;
        } catch (e2) {}
    }
    return false;
}

function flyCompact(layer) {
    return _skFindMatch(layer, "Pseudo/ZKFly") || (paradeHas(layer, "Fly") ? layer.property("ADBE Effect Parade").property("Fly") : null);
}

function isFlyController(layer) {
    if (!layer) return false;
    try {
        if (isFlyControllerName(layer.name)) return true;
    } catch (e) {}
    try {
        if (flyCompact(layer)) return true;
        if ((paradeHas(layer, "Gap") || paradeHas(layer, "Delay (fr)")) && paradeHas(layer, "Curve Amount (px)")) return true;
    } catch (e2) {}
    return false;
}

function layerById(comp, id) {
    id = parseInt(id, 10);
    if (!id) return null;
    for (var i = 1; i <= comp.numLayers; i++) {
        var ly = comp.layer(i);
        if (ly && ly.id === id) return ly;
    }
    return null;
}

function getLayerByName(comp, name) {
    for (var i = 1; i <= comp.numLayers; i++) {
        var ly = comp.layer(i);
        if (ly && ly.name === name) return ly;
    }
    return null;
}

function eachLayer(comp, fn) {
    for (var i = 1; i <= comp.numLayers; i++) fn(comp.layer(i), i);
}

function readMeta(layer) {
    var comment = "";
    try { comment = layer.comment || ""; } catch (e) { return null; }
    var m = String(comment).match(FLY_TAG);
    if (!m) return null;
    return {
        c: parseInt(m[1], 10),
        s: parseInt(m[2], 10),
        n: parseInt(m[3], 10),
        o: parseInt(m[4], 10),
        p: parseInt(m[5], 10)
    };
}

function writeMeta(layer, ctrlId, sourceId, n, order, parentId) {
    var tag = "FLY|c:" + ctrlId + "|s:" + sourceId + "|n:" + n + "|o:" + order + "|p:" + (parentId || 0);
    var comment = "";
    try { comment = layer.comment || ""; } catch (e) { comment = ""; }
    if (FLY_TAG.test(comment)) comment = comment.replace(FLY_TAG, tag);
    else comment = comment ? (tag + "\n" + comment) : tag;
    try { layer.comment = comment; } catch (e2) {}
}

function clearMeta(layer) {
    var comment = "";
    try { comment = layer.comment || ""; } catch (e) { return; }
    comment = String(comment).replace(FLY_TAG, "");
    comment = comment.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
    try { layer.comment = comment; } catch (e2) {}
}

function hasTransform(layer) {
    try {
        var tr = layer.property("ADBE Transform Group");
        return !!(tr && tr.property("ADBE Position"));
    } catch (e) {
        return false;
    }
}

function exprText(layer) {
    try {
        var tr = layer.property("ADBE Transform Group");
        if (!tr) return "";
        var pos = tr.property("ADBE Position");
        if (pos && pos.dimensionsSeparated) {
            var x = tr.property("ADBE Position_0");
            return (x && x.expression) ? String(x.expression) : "";
        }
        return (pos && pos.expression) ? String(pos.expression) : "";
    } catch (e) {
        return "";
    }
}

function isFlyExpr(layer) {
    var e = exprText(layer);
    return e.indexOf("Flight Duration (fr)") !== -1 && e.indexOf("thisComp.layer(") !== -1;
}

function ctrlFromExpr(comp, layer) {
    var e = exprText(layer);
    var m = e.match(/thisComp\.layer\("((?:\\.|[^"\\])*)"\)/);
    if (!m) return null;
    var name = m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    var ly = getLayerByName(comp, name);
    if (ly && isFlyController(ly)) return ly;
    return null;
}

function generateNewCtrlName(comp) {
    var base = "FLY_CTRL";
    if (!getLayerByName(comp, base)) return base;
    var maxN = 1;
    for (var i = 1; i <= comp.numLayers; i++) {
        var m = String(comp.layer(i).name || "").match(/^FLY_CTRL_(\d+)$/);
        if (!m) continue;
        var n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxN) maxN = n;
    }
    var next = maxN + 1;
    var candidate = "";
    do {
        var pad = (next < 10) ? ("0" + next) : ("" + next);
        candidate = "FLY_CTRL_" + pad;
        next++;
    } while (getLayerByName(comp, candidate));
    return candidate;
}

function addOrGetEffect(layer, matchName, displayName) {
    var fx = layer.property("ADBE Effect Parade");
    for (var i = 1; i <= fx.numProperties; i++) {
        if (fx.property(i).name === displayName) return fx.property(i);
    }
    var e = fx.addProperty(matchName);
    e.name = displayName;
    return e;
}

function zeroController(ctrl) {
    try {
        var tr = ctrl.property("ADBE Transform Group");
        if (!tr) return;
        var three = false;
        try { three = !!ctrl.threeDLayer; } catch (e3) { three = false; }
        var ap = tr.property("ADBE Anchor Point");
        var pos = tr.property("ADBE Position");
        var sc = tr.property("ADBE Scale");
        var rz = tr.property("ADBE Rotate Z");
        if (ap) ap.setValue(three ? [0, 0, 0] : [0, 0]);
        if (pos) {
            if (pos.dimensionsSeparated) setPositionValue(tr, three ? [0, 0, 0] : [0, 0]);
            else pos.setValue(three ? [0, 0, 0] : [0, 0]);
        }
        if (sc) sc.setValue(three ? [100, 100, 100] : [100, 100]);
        if (rz) rz.setValue(0);
    } catch (e) {}
}

function removeNamedEffect(layer, name) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!fx) return;
    for (var i = fx.numProperties; i >= 1; i--) {
        try {
            if (fx.property(i).name === name) fx.property(i).remove();
        } catch (e2) {}
    }
}

function renameEffect(layer, fromName, toName) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!fx) return;
    var fromFx = null;
    var hasTo = false;
    for (var i = 1; i <= fx.numProperties; i++) {
        var p = fx.property(i);
        try {
            if (p.name === toName) hasTo = true;
            if (p.name === fromName) fromFx = p;
        } catch (e2) {}
    }
    if (hasTo || !fromFx) return;
    try { fromFx.name = toName; } catch (e3) {}
}

function effectNum(layer, names, fallback) {
    if (!layer) return fallback;
    var fly = flyCompact(layer);
    var fx = null;
    var n, i, p, v, slot;
    if (fly) {
        for (n = 0; n < names.length; n++) {
            try {
                slot = fly.property(names[n]);
                v = Number(slot.value);
                if (v === v && v < 1e9 && v > -1e9) return v;
            } catch (eFly) {}
        }
    }
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return fallback; }
    if (!fx) return fallback;
    for (n = 0; n < names.length; n++) {
        for (i = 1; i <= fx.numProperties; i++) {
            try {
                p = fx.property(i);
                if (p.name !== names[n]) continue;
                v = Number(p.property(1).value);
                if (v === v && v < 1e9 && v > -1e9) return v;
            } catch (e2) {}
        }
    }
    return fallback;
}

function readFlightTag(layer) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { return 0; }
    var m = c.match(/FLYFLIGHT\|(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
}

function writeFlightTag(layer, frames) {
    frames = Math.round(frames);
    if (!(frames > 0)) frames = 30;
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { c = ""; }
    var tag = "FLYFLIGHT|" + frames;
    if (/FLYFLIGHT\|\d+/.test(c)) c = c.replace(/FLYFLIGHT\|\d+/, tag);
    else c = c ? (c + "\n" + tag) : tag;
    try { layer.comment = c; } catch (e2) {}
}

function readLook(ctrl) {
    var flight = 30;
    if (ctrl) {
        var tagged = readFlightTag(ctrl);
        if (tagged > 0) flight = tagged;
        else flight = Math.round(effectNum(ctrl, ["Flight Duration (fr)"], 30));
        if (!(flight > 0)) flight = 30;
    }
    return {
        flight: flight,
        gap: effectNum(ctrl, ["Gap", "Delay (fr)"], 2),
        scaleIn: effectNum(ctrl, ["Scale In", "Scale In (fr)"], 5),
        scaleOut: effectNum(ctrl, ["Scale Out", "Scale Out (fr)"], 5),
        curve: effectNum(ctrl, ["Curve Amount (px)"], 200),
        vary: effectNum(ctrl, ["Curve Variance (px)"], 150),
        seed: effectNum(ctrl, ["Seed"], 1),
        shift: effectNum(ctrl, ["Curve Shift (%)"], 50),
        shiftVar: effectNum(ctrl, ["Curve Shift Var (%)"], 25),
        spreadX: effectPoint(ctrl, "Curve Spread (px)", [150, 150])[0],
        spreadY: effectPoint(ctrl, "Curve Spread (px)", [150, 150])[1]
    };
}

function effectPoint(layer, name, fallback) {
    if (!layer) return fallback;
    var fly = flyCompact(layer);
    var fx = null;
    var v, i;
    if (fly) {
        try {
            v = fly.property(name).value;
            if (v && v.length >= 2) return [Number(v[0]), Number(v[1])];
        } catch (eFly) {}
    }
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return fallback; }
    if (!fx) return fallback;
    for (i = 1; i <= fx.numProperties; i++) {
        try {
            if (fx.property(i).name !== name) continue;
            v = fx.property(i).property(1).value;
            if (v && v.length >= 2) return [Number(v[0]), Number(v[1])];
        } catch (e2) {}
    }
    return fallback;
}

function lookNum(v) {
    v = Math.round(Number(v) * 100) / 100;
    if (v !== v || v > 1e9 || v < -1e9) v = 0;
    return String(v);
}

function lookKey(look) {
    return lookNum(look.flight) + "," + lookNum(look.gap) + "," + lookNum(look.scaleIn) + "," +
        lookNum(look.scaleOut) + "," + lookNum(look.curve) + "," + lookNum(look.vary) + "," +
        lookNum(look.seed) + "," + lookNum(look.shift) + "," + lookNum(look.shiftVar) + "," +
        lookNum(look.spreadX) + "," + lookNum(look.spreadY);
}

function lookJson(look) {
    return '{"flight":' + lookNum(look.flight) + ',"gap":' + lookNum(look.gap) + ',"scaleIn":' + lookNum(look.scaleIn) +
        ',"scaleOut":' + lookNum(look.scaleOut) + ',"curve":' + lookNum(look.curve) + ',"vary":' + lookNum(look.vary) +
        ',"seed":' + lookNum(look.seed) + ',"shift":' + lookNum(look.shift) + ',"shiftVar":' + lookNum(look.shiftVar) +
        ',"spreadX":' + lookNum(look.spreadX) + ',"spreadY":' + lookNum(look.spreadY) + "}";
}

function adoptSlider(ctrl, displayName, legacyName) {
    var existed = paradeHas(ctrl, displayName);
    addOrGetEffect(ctrl, "ADBE Slider Control", displayName);
    if (!legacyName) return;
    var legacy = effectNum(ctrl, [legacyName], null);
    if (legacy === null || legacy === undefined) return;
    if (!existed) {
        setSlider(ctrl, displayName, legacy);
        return;
    }
    var current = effectNum(ctrl, [displayName], null);
    if ((current === null || current === 0) && legacy !== 0) setSlider(ctrl, displayName, legacy);
}

function ensureEffects(ctrl) {
    _skApplyCompact(ctrl, "fly.ffx", "Pseudo/ZKFly", "Fly");
}

function retireOldEffects(ctrl) {
    removeNamedEffect(ctrl, "Start");
    removeNamedEffect(ctrl, "End");
    removeNamedEffect(ctrl, "Global Offset");
    removeNamedEffect(ctrl, "Flight Duration (fr)");
    removeNamedEffect(ctrl, "Stagger Delay (by order)");
    removeNamedEffect(ctrl, "Count");
    removeNamedEffect(ctrl, "Delay (fr)");
    removeNamedEffect(ctrl, "Scale In (fr)");
    removeNamedEffect(ctrl, "Scale Out (fr)");
}

function setEffectValue(ctrl, name, value) {
    var fly = flyCompact(ctrl);
    var fx = null;
    var i;
    if (fly) {
        try { fly.property(name).setValue(value); return; } catch (eFly) {}
    }
    try { fx = ctrl.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!fx) return;
    for (i = 1; i <= fx.numProperties; i++) {
        try {
            if (fx.property(i).name !== name) continue;
            fx.property(i).property(1).setValue(value);
            return;
        } catch (e2) {}
    }
}

function setSlider(ctrl, name, value) {
    setEffectValue(ctrl, name, value);
}

function setCheck(ctrl, name, value) {
    setEffectValue(ctrl, name, value ? 1 : 0);
}

function setPoint(ctrl, name, value) {
    setEffectValue(ctrl, name, value);
}

function writeParams(comp, ctrl, p, created) {
    ensureEffects(ctrl);
    if (created) {
        setCheck(ctrl, "Enable", 1);
        setSlider(ctrl, "Seed", 1);
        setSlider(ctrl, "Curve Shift (%)", 50);
        setSlider(ctrl, "Curve Shift Var (%)", 25);
        setPoint(ctrl, "Curve Spread (px)", [150, 150]);
        setSlider(ctrl, "Gap", p.delay);
        setSlider(ctrl, "Scale In", p.scaleIn);
        setSlider(ctrl, "Scale Out", p.scaleOut);
        setSlider(ctrl, "Curve Amount (px)", p.curve);
        setSlider(ctrl, "Curve Variance (px)", p.vary);
    }
    setCheck(ctrl, "Enable", 1);
    if (effectNum(ctrl, ["Seed"], 0) === 0) setSlider(ctrl, "Seed", 1);
}

function safeLayerName(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function ctrlLineFor(ctrlName, hostCompName) {
    var cn = safeLayerName(ctrlName);
    if (hostCompName) return 'var ctrl = comp("' + safeLayerName(hostCompName) + '").layer("' + cn + '");';
    return 'var ctrl = thisComp.layer("' + cn + '");';
}

function fx1(name) {
    var oldProp = "Slider";
    if (name === "Enable") oldProp = "Checkbox";
    if (name === "Curve Spread (px)") oldProp = "Point";
    oldProp = oldProp || "Slider";
    return "(function(){try{return ctrl.effect(\"Fly\")(\"" + name + "\")}catch(eF){try{return ctrl.effect(\"Fly\")(\"" + name + "\")}catch(eA){return ctrl.effect(\"" + name + "\")(\"" + oldProp + "\")}}})()";
}

function flightClockLines(hostCompName, outerName, copyIndex, countN, flightFr) {
    var idx = copyIndex || 1;
    if (idx < 1) idx = 1;
    var copies = parseInt(countN, 10);
    if (!(copies > 0)) copies = 1;
    var flight = Math.round(flightFr);
    if (!(flight > 0)) flight = 30;
    return [
        '    var flightFr = ' + flight + ';',
        '    var delayFr = Math.max(0, ' + fx1("Gap", 0, "Delay (fr)") + ');',
        '    var countN = ' + copies + ';',
        '    var slots = flightFr + delayFr * Math.max(0, countN - 1);',
        '    var span = framesToTime(slots);',
        '    var flyOuter = comp("' + safeLayerName(hostCompName) + '").layer("' + safeLayerName(outerName) + '");',
        "    var parentT = time + flyOuter.startTime;",
        "    var baseT = flyOuter.inPoint;",
        "    var flyMk = ctrl.marker;",
        "    for (var flyI = 1; flyI <= flyMk.numKeys; flyI++) {",
        '      if (flyMk.key(flyI).comment == "Fly") {',
        "        baseT = flyMk.key(flyI).time;",
        "        if (flyMk.key(flyI).duration > 0.001) span = flyMk.key(flyI).duration;",
        "      }",
        "    }",
        "    var flightT = span * flightFr / slots;",
        "    var gapT = (countN > 1) ? (span - flightT) / (countN - 1) : 0;",
        "    var delayT = " + (idx - 1) + " * gapT;"
    ];
}

function pathPointLines(hostCompName, startName, endName) {
    var host = safeLayerName(hostCompName);
    var a = safeLayerName(startName);
    var b = safeLayerName(endName);
    return [
        '    var flyHost = comp("' + host + '");',
        '    var flyA = flyHost.layer("' + a + '").position;',
        '    var flyB = flyHost.layer("' + b + '").position;',
        "    var start = [flyA[0], flyA[1]];",
        "    var endp = [flyB[0], flyB[1]];"
    ];
}

function buildPositionExpression(ctrlName, component, orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr) {
    var ctrlLine = ctrlLineFor(ctrlName, hostCompName);
    var returnLine = "posFinal;";
    if (component === "x") returnLine = "posFinal[0];";
    else if (component === "y") returnLine = "posFinal[1];";
    else if (component === "z") returnLine = "value;";

    var lines = [
        "// Fly",
        ctrlLine,
        "if (!ctrl) {",
        "  value",
        "} else {",
        '  var en = ' + fx1("Enable", 1) + ';',
        "  if (en == 0) {",
        "    value",
        "  } else {",
        "    var orderId = " + orderId + ";",
        '    var seed = ' + fx1("Seed", 1) + ';',
        "    seedRandom(seed + orderId, true);",
        ""
    ];
    lines = lines.concat(flightClockLines(hostCompName, outerName, copyIndex, countN, flightFr));
    lines.push(
        "",
        "    var t = (parentT - baseT - delayT) / flightT;",
        "    t = clamp(t, 0, 1);",
        "    t = ease(t, 0, 1, 0, 1);",
        ""
    );
    lines = lines.concat(pathPointLines(hostCompName, startName, endName));
    lines.push(
        "    var p0 = start;",
        "    var p2 = endp;",
        "",
        "    var v = p2 - p0;",
        "    var L = length(v);",
        "    var n = (L > 0.0001) ? (v / L) : [1,0];",
        "    var perp = [-n[1], n[0]];",
        "",
        '    var curveAmt = ' + fx1("Curve Amount (px)") + ';',
        '    var curveVar = ' + fx1("Curve Variance (px)") + ';',
        "    var curve = curveAmt + random(-curveVar, curveVar);",
        "    curve *= (random() < 0.5) ? -1 : 1;",
        "",
        '    var shBase = ' + fx1("Curve Shift (%)") + ' / 100.0;',
        '    var shVar = ' + fx1("Curve Shift Var (%)") + ' / 100.0;',
        "    var sh = clamp(shBase + random(-shVar, shVar), 0, 1);",
        "",
        '    var spr = ' + fx1("Curve Spread (px)", "[0,0]") + ';',
        "    var sprOff = [random(-spr[0], spr[0]), random(-spr[1], spr[1])];",
        "",
        "    var p1 = p0 + v * sh + perp * curve + sprOff;",
        "    var pos2D = (1-t)*(1-t)*p0 + 2*(1-t)*t*p1 + (t*t)*p2;",
        "",
        "    var posFinal = pos2D;",
        "    if (thisLayer.hasParent) {",
        "      var p = thisLayer.parent;",
        "      if (value.length == 3) {",
        "        var pp = p.fromComp([pos2D[0], pos2D[1], 0]);",
        "        posFinal = [pp[0], pp[1], value[2]];",
        "      } else {",
        "        posFinal = p.fromComp(pos2D);",
        "      }",
        "    } else if (value.length == 3) {",
        "      posFinal = [pos2D[0], pos2D[1], value[2]];",
        "    }",
        "",
        "    " + returnLine,
        "  }",
        "}"
    );
    return lines.join("\n");
}

function buildScaleExpression(ctrlName, orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr) {
    var ctrlLine = ctrlLineFor(ctrlName, hostCompName);
    var lines = [
        "// Fly",
        ctrlLine,
        "if (!ctrl) {",
        "  value",
        "} else {",
        '  var en = ' + fx1("Enable", 1) + ';',
        "  if (en == 0) {",
        "    value",
        "  } else {",
        "    var orderId = " + orderId + ";",
        '    var seed = ' + fx1("Seed", 1) + ';',
        "    seedRandom(seed + orderId, true);",
        ""
    ];
    lines = lines.concat(flightClockLines(hostCompName, outerName, copyIndex, countN, flightFr));
    lines.push(
        "",
        "    var t0 = baseT + delayT;",
        "    var t1 = t0 + flightT;",
        "",
        '    var inFr = Math.max(0, ' + fx1("Scale In", 0, "Scale In (fr)") + ');',
        '    var outFr = Math.max(0, ' + fx1("Scale Out", 0, "Scale Out (fr)") + ');',
        "    var inT = flightT * inFr / Math.max(1, flightFr);",
        "    var outT = flightT * outFr / Math.max(1, flightFr);",
        "",
        "    inT = Math.min(inT, flightT);",
        "    outT = Math.min(outT, Math.max(0, flightT - inT));",
        "",
        "    var tInEnd = t0 + inT;",
        "    var tOutStart = t1 - outT;",
        "",
        "    var f = 0;",
        "    if (parentT <= t0) {",
        "      f = 0;",
        "    } else if (parentT < tInEnd) {",
        "      f = ease(parentT, t0, tInEnd, 0, 1);",
        "    } else if (parentT < tOutStart) {",
        "      f = 1;",
        "    } else if (parentT <= t1) {",
        "      f = ease(parentT, tOutStart, t1, 1, 0);",
        "    } else {",
        "      f = 0;",
        "    }",
        "",
        "    var base = value;",
        "    (base.length == 3) ? [base[0]*f, base[1]*f, base[2]*f] : [base[0]*f, base[1]*f];",
        "  }",
        "}"
    );
    return lines.join("\n");
}

function clearExpr(prop) {
    if (!prop) return;
    try {
        if (prop.expression && String(prop.expression).length) {
            var text = String(prop.expression);
            if (text.indexOf("// Fly") === -1 && text.indexOf("Flight Duration (fr)") === -1) return;
            prop.expression = "";
        }
    } catch (e) {}
}

function clearMotion(layer) {
    try {
        var tr = layer.property("ADBE Transform Group");
        if (!tr) return;
        var pos = tr.property("ADBE Position");
        if (pos && pos.dimensionsSeparated) {
            clearExpr(tr.property("ADBE Position_0"));
            clearExpr(tr.property("ADBE Position_1"));
            clearExpr(tr.property("ADBE Position_2"));
        } else {
            clearExpr(pos);
        }
        clearExpr(tr.property("ADBE Scale"));
    } catch (e) {}
}

function applyMotion(layer, ctrlName, orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr) {
    var tr = null;
    try { tr = layer.property("ADBE Transform Group"); } catch (e) { tr = null; }
    if (!tr) return;

    var exprPos = buildPositionExpression(ctrlName, null, orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr);
    var exprX = buildPositionExpression(ctrlName, "x", orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr);
    var exprY = buildPositionExpression(ctrlName, "y", orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr);
    var exprZ = buildPositionExpression(ctrlName, "z", orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr);
    var exprScale = buildScaleExpression(ctrlName, orderId, hostCompName, outerName, startName, endName, copyIndex, countN, flightFr);

    var pos = tr.property("ADBE Position");
    if (pos) {
        if (pos.dimensionsSeparated) {
            var xP = tr.property("ADBE Position_0");
            var yP = tr.property("ADBE Position_1");
            var zP = tr.property("ADBE Position_2");
            if (xP) xP.expression = exprX;
            if (yP) yP.expression = exprY;
            if (zP) zP.expression = exprZ;
        } else {
            pos.expression = exprPos;
        }
    }
    var sc = tr.property("ADBE Scale");
    if (sc) sc.expression = exprScale;
}

function setPositionValue(tr, arr) {
    try {
        var pos = tr.property("ADBE Position");
        if (!pos) return;
        if (pos.dimensionsSeparated) {
            var xP = tr.property("ADBE Position_0");
            var yP = tr.property("ADBE Position_1");
            var zP = tr.property("ADBE Position_2");
            if (xP) xP.setValue(arr[0]);
            if (yP) yP.setValue(arr[1]);
            if (zP && arr.length > 2) zP.setValue(arr[2]);
        } else {
            pos.setValue(arr);
        }
    } catch (e) {}
}

function parentPreserve(ly, newParent) {
    if (!ly) return;
    var tr = null;
    try { tr = ly.property("ADBE Transform Group"); } catch (e) { tr = null; }
    if (!tr) {
        try { ly.parent = newParent; } catch (e2) {}
        return;
    }
    var posProp = tr.property("ADBE Position");
    var ancProp = tr.property("ADBE Anchor Point");
    var anc = ancProp ? ancProp.value : [0, 0, 0];

    if (ly.threeDLayer) {
        var worldPt = null;
        try { worldPt = ly.toWorld(anc); } catch (e3) { worldPt = null; }
        try { ly.parent = newParent; } catch (e4) { return; }
        if (worldPt && posProp && newParent) {
            var newPos3 = null;
            try { newPos3 = newParent.fromWorld(worldPt); } catch (e5) { newPos3 = null; }
            if (newPos3) setPositionValue(tr, newPos3);
        } else if (worldPt && posProp) {
            setPositionValue(tr, worldPt);
        }
    } else {
        var compPt = null;
        try { compPt = ly.toComp([anc[0], anc[1]]); } catch (e6) { compPt = null; }
        try { ly.parent = newParent; } catch (e7) { return; }
        if (compPt && posProp && newParent) {
            var newPos2 = null;
            try { newPos2 = newParent.fromComp(compPt); } catch (e8) { newPos2 = null; }
            if (newPos2) setPositionValue(tr, newPos2);
        } else if (compPt && posProp) {
            setPositionValue(tr, compPt);
        }
    }
}

function rememberParent(layer) {
    var prev = readMeta(layer);
    if (prev && prev.p) return prev.p;
    try {
        if (layer.parent && !isFlyController(layer.parent)) return layer.parent.id;
    } catch (e) {}
    return 0;
}

function removeLayers(list) {
    if (!list || !list.length) return;
    list.sort(function (a, b) { return b.index - a.index; });
    for (var i = 0; i < list.length; i++) {
        try { list[i].remove(); } catch (e) {}
    }
}

function selectOnly(comp, layer) {
    try {
        for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
        if (layer) layer.selected = true;
    } catch (e) {}
}

function mastersOf(comp, ctrlId) {
    var out = [];
    var seen = {};
    eachLayer(comp, function (ly) {
        if (!ly || isFlyController(ly)) return;
        var meta = readMeta(ly);
        if (!meta || meta.c !== ctrlId || ly.id !== meta.s) return;
        if (seen[ly.id]) return;
        seen[ly.id] = true;
        out.push(ly);
    });
    out.sort(function (a, b) { return a.index - b.index; });
    return out;
}

function mapKeys(map) {
    var out = [];
    for (var k in map) {
        if (map.hasOwnProperty(k)) out.push(k);
    }
    return out;
}

function collectMasters(comp, ids) {
    var raw = [];
    var missing = 0;
    if (ids && ids.length) {
        for (var i = 0; i < ids.length; i++) {
            var found = layerById(comp, ids[i]);
            if (found) raw.push(found);
            else missing++;
        }
        if (!raw.length) return { error: "Those layers are not in the active comp." };
    } else {
        var sel = [];
        try { sel = comp.selectedLayers || []; } catch (e) { sel = []; }
        if (!sel.length) return { error: "Add layers, or select them and Fly." };
        for (var s = 0; s < sel.length; s++) raw.push(sel[s]);
    }

    var masters = [];
    var seen = {};
    var legacyMap = {};
    var lockedName = "";

    function addMaster(ly) {
        if (!ly || seen[ly.id] || isFlyController(ly) || isFlyPath(ly)) return;
        if (!hasTransform(ly)) return;
        try {
            if (ly.locked) {
                if (!lockedName) lockedName = ly.name;
                return;
            }
        } catch (e) {}
        seen[ly.id] = true;
        masters.push(ly);
    }

    for (var r = 0; r < raw.length; r++) {
        var ly = raw[r];
        if (!ly) continue;
        if (isFlyController(ly)) {
            var owned = mastersOf(comp, ly.id);
            if (owned.length) {
                for (var o = 0; o < owned.length; o++) addMaster(owned[o]);
            } else {
                legacyMap[ly.id] = ly;
            }
            continue;
        }
        var meta = readMeta(ly);
        if (meta) {
            var src = layerById(comp, meta.s);
            if (src) addMaster(src);
            else if (ly.id === meta.s) addMaster(ly);
            continue;
        }
        if (isFlyExpr(ly)) {
            var legacy = ctrlFromExpr(comp, ly);
            if (legacy) legacyMap[legacy.id] = legacy;
            else addMaster(ly);
            continue;
        }
        addMaster(ly);
    }

    if (lockedName && !masters.length) return { error: "Unlock " + lockedName + "." };
    if (lockedName) return { error: "Unlock " + lockedName + "." };

    var legacyKeys = mapKeys(legacyMap);
    if (!masters.length && legacyKeys.length === 1) {
        return { masters: [], legacyCtrl: legacyMap[legacyKeys[0]], missing: missing };
    }
    if (!masters.length && legacyKeys.length > 1) return { error: "These are in different fly groups." };
    if (!masters.length) return { error: "Nothing to fly." };
    if (legacyKeys.length) return { error: "That selection mixes a finished fly with new layers." };
    return { masters: masters, missing: missing };
}

function groupCtrl(comp, masters) {
    var map = {};
    for (var i = 0; i < masters.length; i++) {
        var meta = readMeta(masters[i]);
        if (!meta) continue;
        var ctrl = layerById(comp, meta.c);
        if (ctrl && isFlyController(ctrl)) map[ctrl.id] = ctrl;
    }
    var keys = mapKeys(map);
    if (keys.length > 1) return { error: "These are in different fly groups." };
    if (keys.length === 1) return { ctrl: map[keys[0]] };
    return { ctrl: null };
}

function chosenFor(comp, ctrl, source, count) {
    var byN = {};
    eachLayer(comp, function (ly) {
        if (!ly || ly.id === source.id) return;
        var meta = readMeta(ly);
        if (!meta || meta.c !== ctrl.id || meta.s !== source.id) return;
        if (meta.n >= 2 && !byN[meta.n]) byN[meta.n] = ly;
    });

    var chosen = [null];
    var after = source;
    for (var n = 1; n <= count; n++) {
        var ly = (n === 1) ? source : byN[n];
        var isNew = false;
        if (!ly) {
            ly = source.duplicate();
            isNew = true;
        }
        chosen.push(ly);
        if (isNew) {
            try { ly.moveAfter(after); } catch (e) {}
        }
        after = ly;
    }

    var keep = {};
    for (var k = 1; k < chosen.length; k++) keep[chosen[k].id] = true;
    var drop = [];
    eachLayer(comp, function (ly) {
        if (!ly || keep[ly.id] || isFlyController(ly)) return;
        var meta = readMeta(ly);
        if (!meta || meta.c !== ctrl.id || meta.s !== source.id) return;
        drop.push(ly);
    });
    removeLayers(drop);
    return chosen;
}

function fitPathTime(ctrl, startL, endL) {
    var inPt = 0;
    var outPt = 0;
    try { inPt = ctrl.inPoint; outPt = ctrl.outPoint; } catch (e) { return; }
    if (!(outPt > inPt)) return;
    setOuterSpan(startL, inPt, outPt);
    setOuterSpan(endL, inPt, outPt);
}

function fitControllerTime(comp, ctrl) {
    var minIn = null;
    var maxOut = null;
    eachLayer(comp, function (ly) {
        var meta = readMeta(ly);
        if (!meta || meta.c !== ctrl.id) return;
        try {
            if (minIn === null || ly.inPoint < minIn) minIn = ly.inPoint;
            if (maxOut === null || ly.outPoint > maxOut) maxOut = ly.outPoint;
        } catch (e) {}
    });
    if (minIn === null) return;
    try {
        if (maxOut > ctrl.outPoint) ctrl.outPoint = maxOut;
        ctrl.inPoint = minIn;
        ctrl.outPoint = maxOut;
    } catch (e2) {}
}

function topmost(layers) {
    var best = layers[0];
    for (var i = 1; i < layers.length; i++) {
        if (layers[i].index < best.index) best = layers[i];
    }
    return best;
}

function readSettings(payload) {
    var p = flyParse(payload);
    if (!p) return null;
    return {
        ids: (p.ids && p.ids.length) ? p.ids : [],
        items: (p.items && p.items.length) ? p.items : [],
        fromBin: !!p.fromBin,
        ctrlId: parseInt(p.ctrlId, 10) || 0,
        count: Math.round(flyNum(p.count, 8, 1, 5000)),
        size: Math.round(flyNum(p.size, 100, 1, 400)),
        parts: (p.parts && p.parts.length) ? p.parts : [],
        flight: Math.round(flyNum(p.flight, 30, 1, 2000)),
        delay: Math.round(flyNum(p.delay, 2, 0, 500)),
        stagger: !!p.stagger,
        curve: flyNum(p.curve, 200, 0, 4000),
        vary: flyNum(p.vary, 150, 0, 4000),
        scaleIn: Math.round(flyNum(p.scaleIn, 5, 0, 500)),
        scaleOut: Math.round(flyNum(p.scaleOut, 5, 0, 500))
    };
}

function flyStatus() {
    try {
        var comp = getActiveComp();
        if (!comp) return "ok|0";
        var n = 0;
        try { n = comp.selectedLayers.length; } catch (e) { n = 0; }
        return "ok|" + n;
    } catch (err) {
        return flyErr("status");
    }
}

function itemById(id) {
    id = parseInt(id, 10);
    if (!id || !app.project) return null;
    for (var i = 1; i <= app.project.numItems; i++) {
        if (app.project.item(i).id === id) return app.project.item(i);
    }
    return null;
}

function pathCtrlId(layer) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { return 0; }
    var m = c.match(/^FLYPATH\|(?:start|end)\|(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
}

function selectionController(comp) {
    var sel = [];
    try { sel = comp.selectedLayers || []; } catch (e) { sel = []; }
    if (!sel.length) return null;
    var ctrl = null;
    for (var i = 0; i < sel.length; i++) {
        var ly = sel[i];
        if (!ly) continue;
        var next = null;
        if (isFlyController(ly)) next = ly;
        else if (isFlyPath(ly)) {
            var pid = pathCtrlId(ly);
            if (pid) next = layerById(comp, pid);
        } else {
            var meta = readMeta(ly);
            if (meta && meta.c) next = layerById(comp, meta.c);
            else return null;
        }
        if (!next || !isFlyController(next)) return null;
        if (ctrl && ctrl.id !== next.id) return null;
        ctrl = next;
    }
    return ctrl;
}

function selectedProjectItems(activeComp) {
    var sel = [];
    try { sel = app.project.selection || []; } catch (e) { sel = []; }
    var out = [];
    var seen = {};
    for (var i = 0; i < sel.length; i++) {
        var it = sel[i];
        if (!it || seen[it.id]) continue;
        if (it instanceof FolderItem) continue;
        if (activeComp && it === activeComp) continue;
        if (!(it instanceof FootageItem) && !(it instanceof CompItem)) continue;
        var c = "";
        try { c = String(it.comment || ""); } catch (e2) { c = ""; }
        if (c.indexOf("FLY") === 0) continue;
        seen[it.id] = true;
        out.push(it);
    }
    return out;
}

function footageFile(item) {
    if (!(item instanceof FootageItem)) return null;
    try {
        if (item.mainSource && item.mainSource.file) return item.mainSource.file;
    } catch (e) {}
    try {
        if (item.file) return item.file;
    } catch (e2) {}
    return null;
}

function isImageFile(file) {
    try {
        if (!file || !file.exists) return false;
        return /\.(png|jpe?g|gif|webp|tif|tiff)$/i.test(String(file.name || ""));
    } catch (e) {
        return false;
    }
}

function thumbFolder() {
    var folder = new Folder(Folder.temp.fsName + "/Fly");
    if (!folder.exists) {
        try { folder.create(); } catch (e) { return null; }
    }
    return folder;
}

function originalSource(layer) {
    try {
        if (isFlyWrap(layer)) {
            var inners = innerLayers(layer);
            for (var i = 0; i < inners.length; i++) {
                var src = inners[i].source;
                if (!src) continue;
                var c = "";
                try { c = String(src.comment || ""); } catch (e) { c = ""; }
                if (c.indexOf("FLY") === 0) continue;
                return src;
            }
        }
    } catch (e2) {}
    try {
        if (layer.source) {
            var c2 = "";
            try { c2 = String(layer.source.comment || ""); } catch (e3) { c2 = ""; }
            if (c2.indexOf("FLY") !== 0) return layer.source;
        }
    } catch (e4) {}
    return null;
}

function thumbForItem(item) {
    if (!item) return "";
    var still = footageFile(item);
    if (isImageFile(still)) {
        try { return still.fsName; } catch (e) { return ""; }
    }
    if (!(item instanceof CompItem)) return "";
    try {
        if (String(item.comment || "").indexOf("FLY") === 0) return "";
    } catch (e2) {}
    var folder = thumbFolder();
    if (!folder) return "";
    var key = "c" + item.id;
    try { key += "l" + item.numLayers; } catch (e3) {}
    var out = new File(folder.fsName + "/fly-" + key + ".png");
    try {
        if (out.exists) return out.fsName;
    } catch (e4) {}
    try {
        var t = 0;
        try {
            if (item.duration > 0.05) t = Math.min(item.duration * 0.1, 0.5);
        } catch (e5) { t = 0; }
        item.saveFrameToPng(t, out);
        if (out.exists) return out.fsName;
    } catch (e6) {}
    return "";
}

function entryJson(kind, id, name, item, count, size) {
    var thumb = "";
    try { thumb = thumbForItem(item); } catch (e) { thumb = ""; }
    var c = parseInt(count, 10);
    if (!(c > 0)) c = 0;
    var z = parseInt(size, 10);
    if (!(z > 0)) z = 0;
    return '{"kind":' + flyQuote(kind) + ',"id":' + (id || 0) + ',"name":' + flyQuote(name || "Layer") + ',"thumb":' + flyQuote(thumb) + ',"count":' + c + ',"size":' + z + "}";
}

function readSizeTag(layer) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { return 0; }
    var m = c.match(/FLYSIZE\|(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
}

function writeSizeTag(layer, pct) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { c = ""; }
    var tag = "FLYSIZE|" + Math.round(pct);
    if (/FLYSIZE\|\d+/.test(c)) c = c.replace(/FLYSIZE\|\d+/, tag);
    else c = c ? (c + "\n" + tag) : tag;
    try { layer.comment = c; } catch (e2) {}
}

function setLayerScale(layer, pct) {
    pct = Math.round(pct);
    if (pct < 1) pct = 1;
    if (pct > 400) pct = 400;
    var tr = null;
    try { tr = layer.property("ADBE Transform Group"); } catch (e) { tr = null; }
    if (!tr) return;
    var sc = null;
    try { sc = tr.property("ADBE Scale"); } catch (e2) { sc = null; }
    if (!sc) return;
    var n = 2;
    try {
        if (sc.value && sc.value.length >= 3) n = 3;
    } catch (e3) {}
    var arr = [];
    for (var i = 0; i < n; i++) arr.push(pct);
    try { sc.setValue(arr); } catch (e4) {}
}

function layerSizeOf(layer) {
    var tagged = readSizeTag(layer);
    if (tagged > 0) return tagged;
    return 100;
}

function flyWatch(prev) {
    try {
        var comp = getActiveComp();
        if (!comp) return '{"ok":true,"sig":"none"}';
        var selCount = 0;
        try { selCount = (comp.selectedLayers || []).length; } catch (eSel) { selCount = 0; }
        var ctrl = selectionController(comp);
        if (!ctrl) {
            var idleSig = selCount ? ("idle:" + comp.id) : ("none:" + comp.id);
            if (String(prev || "") === idleSig) return "ok|same";
            return '{"ok":true,"sig":' + flyQuote(idleSig) + ',"compId":' + comp.id + '}';
        }
        var masters = mastersOf(comp, ctrl.id);
        var ids = [];
        for (var i = 0; i < masters.length; i++) ids.push(masters[i].id);
        var layerSig = "ctrl:" + comp.id + ":" + ctrl.id + ":" + ids.join(",");
        var look = readLook(ctrl);
        var sig = layerSig + "|" + lookKey(look);
        if (String(prev || "") === sig) return "ok|same";
        var prevLayer = String(prev || "").split("|")[0];
        if (prevLayer === layerSig) {
            return '{"ok":true,"sig":' + flyQuote(sig) + ',"lookOnly":true,"ctrlId":' + ctrl.id + ',"look":' + lookJson(look) + "}";
        }
        var body = [];
        for (var j = 0; j < masters.length; j++) {
            body.push(entryJson("layer", masters[j].id, masters[j].name, originalSource(masters[j]), copyCountOf(masters[j]), layerSizeOf(masters[j])));
        }
        return '{"ok":true,"sig":' + flyQuote(sig) + ',"compId":' + comp.id +
            ',"ctrlId":' + ctrl.id + ',"ctrlName":' + flyQuote(ctrl.name) +
            ',"look":' + lookJson(look) +
            ',"layers":[' + body.join(",") + "]}";
    } catch (err) {
        return flyErr("watch");
    }
}

function flyPick() {
    try {
    var comp = getActiveComp();
    if (!comp) return flyErr("Open a composition.");

    var proj = selectedProjectItems(comp);
    if (proj.length) {
        var fromProject = [];
        for (var p = 0; p < proj.length; p++) {
            fromProject.push(entryJson("item", proj[p].id, proj[p].name, proj[p]));
        }
        return '{"ok":true,"compId":' + comp.id + ',"from":"project","layers":[' + fromProject.join(",") + "]}";
    }

    var sel = [];
    try { sel = comp.selectedLayers || []; } catch (e) { sel = []; }
    if (!sel.length) return flyErr("Select footage in the Project panel, or layers on the timeline.");

    var items = [];
    var seen = {};
    for (var i = 0; i < sel.length; i++) {
        var ly = sel[i];
        if (!ly || isFlyController(ly) || isFlyPath(ly)) continue;
        var src = ly;
        var meta = readMeta(ly);
        if (meta) {
            var master = layerById(comp, meta.s);
            if (master) src = master;
            else if (ly.id !== meta.s) continue;
        } else if (isFlyExpr(ly)) {
            continue;
        }
        if (!hasTransform(src)) continue;
        if (seen[src.id]) continue;
        seen[src.id] = true;
        items.push(src);
    }
    if (!items.length) return flyErr("Select footage in the Project panel, or layers that are not the controller.");
    var body = [];
    for (var j = 0; j < items.length; j++) {
        body.push(entryJson("layer", items[j].id, items[j].name, originalSource(items[j]), copyCountOf(items[j]), layerSizeOf(items[j])));
    }
    return '{"ok":true,"compId":' + comp.id + ',"from":"timeline","layers":[' + body.join(",") + "]}";
    } catch (errPick) {
        return flyErr(errPick.toString());
    }
}

function placeProjectItem(comp, item) {
    if (!item || item === comp) return null;
    if (!(item instanceof FootageItem) && !(item instanceof CompItem)) return null;
    var ly = null;
    try { ly = comp.layers.add(item); } catch (e) { return null; }
    try { ly.startTime = comp.time; } catch (e2) {}
    return ly;
}

function itemByName(name) {
    for (var i = 1; i <= app.project.numItems; i++) {
        if (app.project.item(i).name === name) return app.project.item(i);
    }
    return null;
}

function uniqueItemName(base) {
    var name = base;
    var n = 2;
    while (itemByName(name)) {
        name = base + " " + n;
        n++;
    }
    return name;
}

function findFlyFolder() {
    for (var i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (it instanceof FolderItem && it.name === "FLY") return it;
    }
    return null;
}

function flyFolder() {
    var folder = findFlyFolder();
    if (folder) return folder;
    return app.project.items.addFolder("FLY");
}

function isFlyWrap(layer) {
    try {
        return !!(layer && layer.source && (layer.source instanceof CompItem) && String(layer.source.comment || "").indexOf("FLY") === 0);
    } catch (e) {
        return false;
    }
}

function flyMode(outer) {
    var c = "";
    try { c = String(outer.source.comment || ""); } catch (e) { c = ""; }
    if (c.indexOf("FLY|full") === 0) return "full";
    if (c.indexOf("FLY|span") === 0) return "span";
    return "";
}

function coversComp(comp, inPt, outPt) {
    var eps = comp.frameDuration * 0.51;
    var start = 0;
    try { start = comp.displayStartTime || 0; } catch (e) { start = 0; }
    return inPt <= start + eps && outPt >= start + comp.duration - eps;
}

function shiftLayerBy(layer, delta) {
    if (!delta) return;
    try { layer.startTime = layer.startTime + delta; } catch (e) {}
}

function compEnd(comp) {
    try { return (comp.displayStartTime || 0) + comp.duration; } catch (e) { return comp.duration; }
}

function fitOuterFrame(comp, outer) {
    var tr = null;
    try { tr = outer.property("ADBE Transform Group"); } catch (e) { tr = null; }
    if (!tr) return;
    var w = comp.width / 2;
    var h = comp.height / 2;
    try { tr.property("ADBE Anchor Point").setValue([w, h]); } catch (e2) {}
    try {
        var pos = tr.property("ADBE Position");
        if (pos && pos.dimensionsSeparated) setPositionValue(tr, [w, h, 0]);
        else if (pos) pos.setValue([w, h]);
    } catch (e3) {}
    try { tr.property("ADBE Scale").setValue([100, 100]); } catch (e4) {}
    try { tr.property("ADBE Rotate Z").setValue(0); } catch (e5) {}
}

function removeFlyMarkers(layer) {
    var prop = null;
    try { prop = layer.property("ADBE Marker"); } catch (e) { prop = null; }
    if (!prop) return;
    for (var i = prop.numKeys; i >= 1; i--) {
        var comment = "";
        try { comment = String(prop.keyValue(i).comment || ""); } catch (e2) { comment = ""; }
        if (comment === "Fly start" || comment === "Fly end") {
            try { prop.removeKey(i); } catch (e3) {}
        }
    }
}

function setOuterSpan(outer, inPt, outPt) {
    try { outer.stretch = 100; } catch (e) {}
    try { outer.startTime = inPt; } catch (e2) {}
    try {
        if (outer.outPoint < outPt) outer.outPoint = outPt;
    } catch (e3) {}
    try { outer.inPoint = inPt; } catch (e4) {}
    try { outer.outPoint = outPt; } catch (e5) {}
}

function trimPrecomp(src, dur) {
    try {
        if (src.duration < dur) src.duration = dur;
    } catch (e) {}
    for (var i = 1; i <= src.numLayers; i++) {
        var ly = src.layer(i);
        try {
            if (ly.inPoint < 0) ly.inPoint = 0;
        } catch (e2) {}
        try {
            if (ly.outPoint > dur) ly.outPoint = dur;
            else if (ly.outPoint < dur) ly.outPoint = dur;
        } catch (e3) {}
    }
    try { src.duration = dur; } catch (e4) {}
}

function placeEffectTime(comp, outer, full, shiftFrom, placeIn) {
    var src = null;
    try { src = outer.source; } catch (e) { src = null; }
    if (!(src instanceof CompItem)) return full ? "full" : "span";
    try { src.comment = full ? "FLY|full" : "FLY|span"; } catch (e2) {}
    removeFlyMarkers(outer);
    fitOuterFrame(comp, outer);
    if (full) return "full";

    if (shiftFrom !== null && shiftFrom !== undefined) {
        var inners = innerLayers(outer);
        for (var i = 0; i < inners.length; i++) shiftLayerBy(inners[i], -shiftFrom);
    }
    var dur = compEnd(comp) - placeIn;
    if (dur < comp.frameDuration * 2) dur = comp.frameDuration * 2;
    trimPrecomp(src, dur);
    setOuterSpan(outer, placeIn, placeIn + dur);
    fitOuterFrame(comp, outer);
    return "span";
}

function pathComment(kind, ctrlId) {
    return "FLYPATH|" + kind + "|" + ctrlId;
}

function isFlyPath(layer) {
    try { return String(layer.comment || "").indexOf("FLYPATH|") === 0; } catch (e) { return false; }
}

function findByComment(comp, comment) {
    var found = null;
    eachLayer(comp, function (ly) {
        if (found || !ly) return;
        var c = "";
        try { c = String(ly.comment || ""); } catch (e) { c = ""; }
        if (c === comment) found = ly;
    });
    return found;
}

function uniqueLayerName(comp, base) {
    if (!getLayerByName(comp, base)) return base;
    var i = 2;
    var name = base + " " + i;
    while (getLayerByName(comp, name)) {
        i++;
        name = base + " " + i;
    }
    return name;
}

function clampPoint(comp, pt) {
    var margin = 48;
    var x = pt[0];
    var y = pt[1];
    if (x < margin) x = margin;
    if (y < margin) y = margin;
    if (x > comp.width - margin) x = comp.width - margin;
    if (y > comp.height - margin) y = comp.height - margin;
    return [x, y];
}

function layerAnchor(layer) {
    try {
        var ap = layer.property("ADBE Transform Group").property("ADBE Anchor Point").value;
        if (ap && ap.length >= 2) return [ap[0], ap[1]];
    } catch (e) {}
    return [0, 0];
}

function compPosition(layer, time) {
    try {
        var pt = layer.toComp(layerAnchor(layer), time);
        if (pt && pt.length >= 2) return [pt[0], pt[1]];
    } catch (e) {}
    return null;
}

function artworkPoint(layer) {
    var t = 0;
    try { t = layer.inPoint; } catch (e) { t = 0; }
    if (isFlyWrap(layer)) {
        var inners = innerLayers(layer);
        for (var i = 0; i < inners.length; i++) {
            if (!hasTransform(inners[i])) continue;
            var local = null;
            try { local = inners[i].toComp(layerAnchor(inners[i]), t); } catch (e2) { local = null; }
            if (!local) continue;
            try {
                var pt = layer.toComp([local[0], local[1]], t);
                if (pt && pt.length >= 2) return [pt[0], pt[1]];
            } catch (e3) {}
        }
    }
    return compPosition(layer, t);
}

function setNullPoint(layer, pt) {
    var tr = null;
    try { tr = layer.property("ADBE Transform Group"); } catch (e) { tr = null; }
    if (!tr) return;
    try { tr.property("ADBE Anchor Point").setValue([0, 0]); } catch (e2) {}
    try {
        var pos = tr.property("ADBE Position");
        if (pos && pos.dimensionsSeparated) setPositionValue(tr, [pt[0], pt[1], 0]);
        else if (pos) pos.setValue([pt[0], pt[1]]);
    } catch (e3) {}
}

function makePathNull(comp, ctrl, kind, pt) {
    var existing = findByComment(comp, pathComment(kind, ctrl.id));
    if (existing) return existing;
    var base = (kind === "end") ? "FLY End" : "FLY Start";
    var n = comp.layers.addNull();
    n.name = uniqueLayerName(comp, base);
    try { n.threeDLayer = false; } catch (e) {}
    try { n.label = (kind === "end") ? 1 : 9; } catch (e3) {}
    try { n.comment = pathComment(kind, ctrl.id); } catch (e4) {}
    setNullPoint(n, pt);
    try { n.moveBefore(ctrl); } catch (e5) {}
    return n;
}

function ensurePath(comp, ctrl, seed) {
    var startPt = (seed && seed.length >= 2) ? seed : [comp.width * 0.32, comp.height * 0.62];
    var endPt = [startPt[0] + comp.width * 0.34, startPt[1] - comp.height * 0.26];
    startPt = clampPoint(comp, startPt);
    endPt = clampPoint(comp, endPt);
    if (Math.abs(endPt[0] - startPt[0]) < 12 && Math.abs(endPt[1] - startPt[1]) < 12) {
        endPt = clampPoint(comp, [startPt[0] - comp.width * 0.28, startPt[1] - comp.height * 0.22]);
    }
    var startL = makePathNull(comp, ctrl, "start", startPt);
    var endL = makePathNull(comp, ctrl, "end", endPt);
    return { startName: startL.name, endName: endL.name, startLayer: startL, endLayer: endL };
}

function ensureFlyMarker(ctrl, time, duration) {
    var prop = null;
    try { prop = ctrl.property("ADBE Marker"); } catch (e) { prop = null; }
    if (!prop) return;
    var at = time;
    var dur = duration;
    for (var i = prop.numKeys; i >= 1; i--) {
        var c = "";
        try { c = String(prop.keyValue(i).comment || ""); } catch (e2) { c = ""; }
        if (c === "Fly") {
            try { at = prop.keyTime(i); } catch (e3) {}
            try {
                var prev = prop.keyValue(i).duration;
                if (prev > 0.01) dur = prev;
            } catch (eDur) {}
            try { prop.removeKey(i); } catch (e4) {}
        }
    }
    removeFlyMarkers(ctrl);
    duration = dur;
    if (!(duration > 0.01)) duration = 0.01;
    var mv = new MarkerValue("Fly");
    try { mv.duration = duration; } catch (e5) {}
    try { prop.setValueAtTime(at, mv); } catch (e6) {}
}

function removePathNulls(comp, ctrl) {
    var drop = [];
    var startC = pathComment("start", ctrl.id);
    var endC = pathComment("end", ctrl.id);
    eachLayer(comp, function (ly) {
        var c = "";
        try { c = String(ly.comment || ""); } catch (e) { c = ""; }
        if (c === startC || c === endC) drop.push(ly);
    });
    removeLayers(drop);
}

function selectMany(comp, layers) {
    try {
        for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    } catch (e) {}
    for (var k = 0; k < layers.length; k++) {
        try { if (layers[k]) layers[k].selected = true; } catch (e2) {}
    }
}

function layerBySource(comp, src) {
    for (var i = 1; i <= comp.numLayers; i++) {
        try {
            if (comp.layer(i).source === src) return comp.layer(i);
        } catch (e) {}
    }
    return null;
}

function wrapLayer(comp, layer) {
    if (isFlyWrap(layer)) return layer;
    var name = "Layer";
    try { name = layer.name; } catch (e) {}
    try { if (layer.parent) parentPreserve(layer, null); } catch (e2) {}
    var created = null;
    try {
        created = comp.layers.precompose([layer.index], uniqueItemName(name + " fly"), true);
    } catch (e3) {
        return null;
    }
    try { created.comment = "FLY"; } catch (e4) {}
    try { created.parentFolder = flyFolder(); } catch (e5) {}
    var outer = layerBySource(comp, created);
    if (!outer) return null;
    try { outer.name = name; } catch (e6) {}
    try { outer.collapseTransformation = false; } catch (e7) {}
    try { outer.threeDLayer = false; } catch (e8) {}
    return outer;
}

function innerLayers(outer) {
    var out = [];
    var src = null;
    try { src = outer.source; } catch (e) { src = null; }
    if (!(src instanceof CompItem)) return out;
    for (var i = 1; i <= src.numLayers; i++) out.push(src.layer(i));
    return out;
}

function deletePhysicalCopies(comp) {
    var drop = [];
    eachLayer(comp, function (ly) {
        if (!ly || isFlyWrap(ly) || isFlyController(ly)) return;
        var meta = readMeta(ly);
        if (!meta || ly.id === meta.s) return;
        drop.push(ly);
    });
    removeLayers(drop);
}

function echoProp(echo, matchName, displayName) {
    try {
        var p = echo.property(matchName);
        if (p) return p;
    } catch (e) {}
    try { return echo.property(displayName); } catch (e2) {}
    return null;
}

function echoTimeExpr(ctrlName) {
    return [
        ctrlLineFor(ctrlName, null),
        "if (!ctrl) { 0 } else {",
        '  -framesToTime(Math.max(0, Math.round(' + fx1("Gap") + ')));',
        "}"
    ].join("\n");
}

function echoCountExpr(ctrlName) {
    return [
        ctrlLineFor(ctrlName, null),
        "if (!ctrl) { 0 } else {",
        '  Math.max(0, Math.round(' + fx1("Count") + ') - 1);',
        "}"
    ].join("\n");
}

function ensureEcho(layer, ctrlName) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!fx) return;
    var echo = null;
    for (var i = 1; i <= fx.numProperties; i++) {
        if (fx.property(i).name === "FLY Echo") { echo = fx.property(i); break; }
    }
    if (!echo) {
        try { echo = fx.addProperty("ADBE Echo"); } catch (e2) { return; }
        try { echo.name = "FLY Echo"; } catch (e3) {}
    }
    var timeProp = echoProp(echo, "ADBE Echo-0001", "Echo Time");
    var countProp = echoProp(echo, "ADBE Echo-0002", "Number of Echoes");
    try { if (timeProp) timeProp.expression = echoTimeExpr(ctrlName); } catch (e4) {}
    try { if (countProp) countProp.expression = echoCountExpr(ctrlName); } catch (e5) {}
    try { var intense = echoProp(echo, "ADBE Echo-0003", "Starting Intensity"); if (intense) intense.setValue(1); } catch (e6) {}
    try { var decay = echoProp(echo, "ADBE Echo-0004", "Decay"); if (decay) decay.setValue(1); } catch (e7) {}
    try { var op = echoProp(echo, "ADBE Echo-0005", "Echo Operator"); if (op) op.setValue(5); } catch (e8) {}
    try { echo.moveTo(fx.numProperties); } catch (e9) {}
}

function removeEcho(layer) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { fx = null; }
    if (!fx) return;
    for (var i = fx.numProperties; i >= 1; i--) {
        try {
            if (fx.property(i).name === "FLY Echo") fx.property(i).remove();
        } catch (e2) {}
    }
}

function readCopyIndex(layer) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { return 0; }
    var m = c.match(/FLYCOPY\|(\d+)/);
    if (!m) return 0;
    return parseInt(m[1], 10) || 0;
}

function writeCopyIndex(layer, n) {
    var c = "";
    try { c = String(layer.comment || ""); } catch (e) { c = ""; }
    var tag = "FLYCOPY|" + n;
    if (/FLYCOPY\|\d+/.test(c)) c = c.replace(/FLYCOPY\|\d+/, tag);
    else c = c ? (tag + "\n" + c) : tag;
    try { layer.comment = c; } catch (e2) {}
}

function copyCountOf(layer) {
    try {
        if (!layer || !isFlyWrap(layer)) return 0;
        var inners = innerLayers(layer);
        var n = 0;
        for (var i = 0; i < inners.length; i++) {
            if (readCopyIndex(inners[i]) > 0) n++;
        }
        return n;
    } catch (e) {
        return 0;
    }
}

function partCount(parts, kind, id) {
    if (!parts) return 0;
    id = parseInt(id, 10);
    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!part) continue;
        var pk = part.kind === "item" ? "item" : "layer";
        if (pk === kind && parseInt(part.id, 10) === id) {
            return Math.round(flyNum(part.count, 0, 1, 500));
        }
    }
    return 0;
}

function partSize(parts, kind, id) {
    if (!parts) return 0;
    id = parseInt(id, 10);
    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!part) continue;
        var pk = part.kind === "item" ? "item" : "layer";
        if (pk === kind && parseInt(part.id, 10) === id) {
            var n = parseInt(part.size, 10);
            if (n > 0) return Math.round(flyNum(n, 100, 1, 400));
        }
    }
    return 0;
}

function splitCounts(masters, countByLayer, total) {
    var out = [];
    var n = masters.length;
    var missing = false;
    for (var i = 0; i < n; i++) {
        var known = countByLayer[masters[i].id] || 0;
        if (!(known > 0)) missing = true;
        out.push(known);
    }
    if (!missing) return out;
    if (!(total > 0)) total = n;
    var base = Math.floor(total / n);
    var extra = total - base * n;
    if (base < 1) {
        base = 1;
        extra = 0;
    }
    for (var j = 0; j < n; j++) {
        var c = base + (j < extra ? 1 : 0);
        if (c < 1) c = 1;
        if (c > 500) c = 500;
        out[j] = c;
    }
    return out;
}

function syncInnerCopies(src, count) {
    var all = [];
    for (var i = 1; i <= src.numLayers; i++) {
        if (hasTransform(src.layer(i))) all.push(src.layer(i));
    }
    if (!all.length) return [];
    var master = null;
    var byN = {};
    for (var a = 0; a < all.length; a++) {
        var idx = readCopyIndex(all[a]);
        if (idx === 1 && !master) master = all[a];
        else if (idx > 1 && !byN[idx]) byN[idx] = all[a];
    }
    if (!master) {
        for (var b = 0; b < all.length; b++) {
            if (!readCopyIndex(all[b])) { master = all[b]; break; }
        }
    }
    if (!master) master = all[0];
    writeCopyIndex(master, 1);
    var kept = {};
    kept[master.id] = true;
    var out = [master];
    for (var n = 2; n <= count; n++) {
        var ly = byN[n];
        if (!ly || ly.id === master.id) ly = master.duplicate();
        writeCopyIndex(ly, n);
        try { ly.inPoint = 0; } catch (eIn) {}
        try { ly.outPoint = src.duration; } catch (eOut) {}
        kept[ly.id] = true;
        out.push(ly);
    }
    try { master.outPoint = src.duration; } catch (eMaster) {}
    var drop = [];
    for (var d = 1; d <= src.numLayers; d++) {
        var item = src.layer(d);
        if (!hasTransform(item) || kept[item.id]) continue;
        drop.push(item);
    }
    drop.sort(function (a, b) { return b.index - a.index; });
    for (var r = 0; r < drop.length; r++) {
        try { drop[r].remove(); } catch (eRm) {}
    }
    return out;
}

function flyDone(message, comp, ctrl, outers) {
    var body = [];
    for (var i = 0; i < outers.length; i++) {
        var id = 0;
        var nm = "";
        var src = null;
        try { id = outers[i].id; nm = outers[i].name; } catch (e) {}
        try { src = originalSource(outers[i]); } catch (e2) { src = null; }
        body.push(entryJson("layer", id, nm, src, copyCountOf(outers[i]), layerSizeOf(outers[i])));
    }
    var cid = 0;
    var cname = "";
    try { cid = ctrl.id; cname = ctrl.name; } catch (e3) {}
    var look = ctrl ? readLook(ctrl) : readLook(null);
    return '{"ok":true,"message":' + flyQuote(message) + ',"compId":' + comp.id +
        ',"ctrlId":' + cid + ',"ctrlName":' + flyQuote(cname) +
        ',"look":' + lookJson(look) +
        ',"layers":[' + body.join(",") + "]}";
}

function flyBuild(payload) {
    var p = readSettings(payload);
    if (!p) return flyErr("Bad settings.");
    var comp = getActiveComp();
    if (!comp) return flyErr("Open a composition.");

    try {
        if (String(comp.comment || "").indexOf("FLY") === 0) return flyErr("Fly from the main comp, not from inside the fly comp.");
    } catch (eComp) {}

    if (p.count > 5000) return flyErr("Count max is 5000.");

    app.beginUndoGroup("Fly");
    var result = flyErr("Fly failed.");
    try {
        var ids = [];
        var countByLayer = {};
        var sizeByLayer = {};
        if (p.fromBin) {
            for (var idn = 0; idn < p.ids.length; idn++) {
                ids.push(p.ids[idn]);
                var knownCount = partCount(p.parts, "layer", p.ids[idn]);
                if (knownCount > 0) countByLayer[p.ids[idn]] = knownCount;
                var knownSize = partSize(p.parts, "layer", p.ids[idn]);
                if (knownSize > 0) sizeByLayer[p.ids[idn]] = knownSize;
            }
            for (var pi = 0; pi < p.items.length; pi++) {
                var srcItem = itemById(p.items[pi]);
                if (!srcItem) continue;
                if (srcItem === comp) {
                    result = flyErr("That comp is the one you are in.");
                    app.endUndoGroup();
                    return result;
                }
                var placed = placeProjectItem(comp, srcItem);
                if (!placed) {
                    var placedName = "";
                    try { placedName = srcItem.name; } catch (ePlace) { placedName = "that item"; }
                    result = flyErr("Could not add " + placedName + ".");
                    app.endUndoGroup();
                    return result;
                }
                ids.push(placed.id);
                var itemCount = partCount(p.parts, "item", srcItem.id);
                if (itemCount > 0) countByLayer[placed.id] = itemCount;
                var itemSize = partSize(p.parts, "item", srcItem.id);
                if (itemSize > 0) sizeByLayer[placed.id] = itemSize;
            }
            if (!ids.length) {
                if (p.ctrlId) {
                    var emptyCtrl = layerById(comp, p.ctrlId);
                    if (emptyCtrl && isFlyController(emptyCtrl)) {
                        var ownedEmpty = mastersOf(comp, emptyCtrl.id);
                        for (var oe = ownedEmpty.length - 1; oe >= 0; oe--) {
                            if (isFlyWrap(ownedEmpty[oe])) unwrapFly(comp, ownedEmpty[oe]);
                            else releaseMaster(comp, ownedEmpty[oe]);
                        }
                        var emptyName = "";
                        try { emptyName = emptyCtrl.name; } catch (eEmpty) { emptyName = "the fly"; }
                        result = flyDone("Removed from " + emptyName, comp, emptyCtrl, []);
                    } else {
                        result = flyErr("The list is empty.");
                    }
                } else {
                    result = flyErr("The list is empty.");
                }
                app.endUndoGroup();
                return result;
            }
        }
        var found = p.fromBin ? collectMasters(comp, ids) : collectMasters(comp, []);
        if (found.error) {
            result = flyErr(found.error);
        } else if (found.legacyCtrl && !found.masters.length) {
            writeParams(comp, found.legacyCtrl, p, false);
            selectOnly(comp, found.legacyCtrl);
            result = flyOk(found.legacyCtrl.name + " updated, copies kept");
        } else {
            var grouped = groupCtrl(comp, found.masters);
            if (grouped.error) {
                result = flyErr(grouped.error);
            } else {
                var created = false;
                var ctrl = grouped.ctrl;
                var earlyIds = [];
                for (var ei = 0; ei < found.masters.length; ei++) {
                    try { earlyIds.push(found.masters[ei].id); } catch (eEarly) { earlyIds.push(0); }
                }
                function reloadMasters() {
                    var list = [];
                    for (var ri = 0; ri < earlyIds.length; ri++) {
                        var got = layerById(comp, earlyIds[ri]);
                        if (got) list.push(got);
                    }
                    found.masters = list;
                }
                if (p.ctrlId) {
                    var boundCtrl = layerById(comp, p.ctrlId);
                    if (boundCtrl && isFlyController(boundCtrl)) {
                        if (ctrl && ctrl.id !== boundCtrl.id) {
                            result = flyErr("These already belong to another fly.");
                            app.endUndoGroup();
                            return result;
                        }
                        if (!ctrl) ctrl = boundCtrl;
                    }
                }
                if (!ctrl) {
                    ctrl = comp.layers.addNull();
                    ctrl.name = generateNewCtrlName(comp);
                    ctrl.threeDLayer = false;
                    created = true;
                    reloadMasters();
                    try { ctrl.moveBefore(topmost(found.masters)); } catch (eMove) {}
                }
                reloadMasters();
                if (p.fromBin && !created) {
                    var keepMap = {};
                    for (var km = 0; km < found.masters.length; km++) keepMap[found.masters[km].id] = true;
                    var ownedNow = mastersOf(comp, ctrl.id);
                    for (var ow = ownedNow.length - 1; ow >= 0; ow--) {
                        if (keepMap[ownedNow[ow].id]) continue;
                        if (isFlyWrap(ownedNow[ow])) unwrapFly(comp, ownedNow[ow]);
                        else releaseMaster(comp, ownedNow[ow]);
                    }
                }
                if (created) zeroController(ctrl);
                var flightBake = readFlightTag(ctrl);
                if (!(flightBake >= 1)) {
                    flightBake = 0;
                    var prevFlight = effectNum(ctrl, ["Flight Duration (fr)"], 0);
                    if (prevFlight >= 1) flightBake = Math.round(prevFlight);
                    if (!(flightBake >= 1)) {
                        flightBake = Math.round(p.flight);
                        if (!(flightBake >= 1)) flightBake = 30;
                    }
                }
                writeFlightTag(ctrl, flightBake);
                var plan = splitCounts(found.masters, countByLayer, p.count);
                var planned = 0;
                var maxCount = 1;
                for (var ps = 0; ps < plan.length; ps++) {
                    planned += plan[ps];
                    if (plan[ps] > maxCount) maxCount = plan[ps];
                }
                if (planned > 0) p.count = planned;
                writeParams(comp, ctrl, p, created);
                deletePhysicalCopies(comp);

                var seedPt = null;
                try { seedPt = artworkPoint(found.masters[0]); } catch (eSeed) { seedPt = null; }
                var path = ensurePath(comp, ctrl, seedPt);

                var outers = [];
                var failed = "";
                var markerAt = null;
                var masterIds = earlyIds;
                var ctrlIdLive = 0;
                try { ctrlIdLive = ctrl.id; } catch (eCtrl) { ctrlIdLive = 0; }
                for (var m = 0; m < masterIds.length; m++) {
                    var master = layerById(comp, masterIds[m]);
                    if (!master) {
                        failed = "a layer";
                        break;
                    }
                    if (ctrlIdLive) {
                        var ctrlNow = layerById(comp, ctrlIdLive);
                        if (ctrlNow) ctrl = ctrlNow;
                    }
                    var wasWrap = isFlyWrap(master);
                    var full = false;
                    var shiftFrom = null;
                    var placeIn = 0;
                    if (!wasWrap) {
                        var beforeOut = 0;
                        try { placeIn = master.inPoint; } catch (eIn) { placeIn = 0; }
                        try { beforeOut = master.outPoint; } catch (eOut) { beforeOut = placeIn; }
                        full = coversComp(comp, placeIn, beforeOut);
                        if (!full) shiftFrom = placeIn;
                    }
                    var outer = wrapLayer(comp, master);
                    if (!outer) {
                        try { failed = master.name; } catch (eName) { failed = "a layer"; }
                        break;
                    }
                    if (wasWrap) {
                        var mode = flyMode(outer);
                        if (mode === "full") {
                            full = true;
                            try { placeIn = outer.inPoint; } catch (eFull) { placeIn = 0; }
                        } else if (mode === "span") {
                            full = false;
                            try { placeIn = outer.inPoint; } catch (ePlace) { placeIn = 0; }
                        } else {
                            var prior = innerLayers(outer);
                            var priorIn = 0;
                            var priorOut = 0;
                            if (prior.length) {
                                try { priorIn = prior[0].inPoint; } catch (ePrior) { priorIn = 0; }
                                try { priorOut = prior[0].outPoint; } catch (ePriorOut) { priorOut = priorIn; }
                            }
                            full = coversComp(comp, priorIn, priorOut);
                            if (!full) {
                                shiftFrom = priorIn;
                                placeIn = priorIn;
                            }
                        }
                    } else if (!full) {
                        var born = innerLayers(outer);
                        if (born.length) {
                            try { shiftFrom = born[0].inPoint; } catch (eBorn) {}
                        }
                    }
                    placeEffectTime(comp, outer, full, shiftFrom, placeIn);
                    if (markerAt === null || placeIn < markerAt) markerAt = placeIn;
                    removeEcho(outer);
                    var nCount = plan[m] || 1;
                    var nSize = sizeByLayer[masterIds[m]] || p.size || 100;
                    var copies = syncInnerCopies(outer.source, nCount);
                    for (var n = 0; n < copies.length; n++) {
                        setLayerScale(copies[n], nSize);
                        applyMotion(copies[n], ctrl.name, (m + 1) * 100 + (n + 1), comp.name, outer.name, path.startName, path.endName, n + 1, nCount, flightBake);
                    }
                    writeSizeTag(outer, nSize);
                    writeMeta(outer, ctrl.id, outer.id, 1, m + 1, 0);
                    outers.push(outer);
                }

                if (failed) {
                    result = flyErr("Could not fly " + failed + ".");
                } else {
                    if (ctrlIdLive) {
                        var ctrlDone = layerById(comp, ctrlIdLive);
                        if (ctrlDone) ctrl = ctrlDone;
                    }
                    retireOldEffects(ctrl);
                    fitControllerTime(comp, ctrl);
                    fitPathTime(ctrl, path.startLayer, path.endLayer);
                    if (markerAt === null) markerAt = 0;
                    var delayFr = p.delay;
                    if (!created) delayFr = effectNum(ctrl, ["Gap", "Delay (fr)"], p.delay);
                    var showFrames = flightBake + delayFr * Math.max(0, maxCount - 1);
                    ensureFlyMarker(ctrl, markerAt, showFrames * comp.frameDuration);
                    selectMany(comp, [ctrl, path.startLayer, path.endLayer]);
                    var noun = outers.length === 1 ? "layer" : "layers";
                    var msg = ctrl.name + " · " + outers.length + " " + noun + " · " + p.count + " copies";
                    msg += " · drag FLY Start and FLY End, marker sets the time";
                    if (found.missing) msg += " · some were not in this comp";
                    result = flyDone(msg, comp, ctrl, outers);
                }
            }
        }
    } catch (err) {
        result = flyErr(err.toString());
    }
    app.endUndoGroup();
    return result;
}

function flyResize(payload) {
    var p = flyParse(payload);
    if (!p) return flyErr("Bad settings.");
    var comp = getActiveComp();
    if (!comp) return flyErr("Open a composition.");
    var parts = p.parts || [];
    app.beginUndoGroup("Fly Size");
    try {
        for (var i = 0; i < parts.length; i++) {
            var part = parts[i];
            if (!part || part.kind === "item") continue;
            var ly = layerById(comp, part.id);
            if (!ly || !isFlyWrap(ly)) continue;
            var pct = Math.round(flyNum(part.size, 100, 1, 400));
            var inners = innerLayers(ly);
            for (var k = 0; k < inners.length; k++) setLayerScale(inners[k], pct);
            writeSizeTag(ly, pct);
        }
    } catch (err) {
        app.endUndoGroup();
        return flyErr(err.toString());
    }
    app.endUndoGroup();
    return flyOk("");
}

function releaseMaster(comp, layer) {
    var meta = readMeta(layer);
    var parentId = meta ? meta.p : 0;
    clearMotion(layer);
    clearMeta(layer);
    var dest = parentId ? layerById(comp, parentId) : null;
    if (dest && dest !== layer && !isFlyController(dest)) parentPreserve(layer, dest);
    else {
        try {
            if (layer.parent) parentPreserve(layer, null);
        } catch (e) {}
    }
}

function clearLegacy(comp, ctrl) {
    var name = "";
    try { name = ctrl.name; } catch (e) { name = ""; }
    var victims = [];
    eachLayer(comp, function (ly) {
        if (!ly || ly === ctrl) return;
        var hit = false;
        if (isFlyExpr(ly)) {
            var owner = ctrlFromExpr(comp, ly);
            if (owner && owner === ctrl) hit = true;
            else if (name && exprText(ly).indexOf('layer("' + safeLayerName(name) + '")') !== -1) hit = true;
        }
        try {
            if (ly.parent === ctrl) hit = true;
        } catch (e2) {}
        if (hit) victims.push(ly);
    });
    for (var i = 0; i < victims.length; i++) {
        clearMotion(victims[i]);
        clearMeta(victims[i]);
        try {
            if (victims[i].parent === ctrl) parentPreserve(victims[i], null);
        } catch (e3) {}
    }
    return victims.length;
}

function unwrapFly(comp, outer) {
    var src = null;
    var placeAt = 0;
    try { src = outer.source; } catch (e) { src = null; }
    try { placeAt = outer.inPoint; } catch (eAt) { placeAt = 0; }
    var inners = innerLayers(outer);
    for (var i = 0; i < inners.length; i++) {
        clearMotion(inners[i]);
        clearMeta(inners[i]);
    }
    var restore = [];
    for (var k0 = 0; k0 < inners.length; k0++) {
        if (readCopyIndex(inners[k0]) === 1) restore.push(inners[k0]);
    }
    if (!restore.length && inners.length) restore.push(inners[0]);
    var seen = {};
    for (var s = 1; s <= comp.numLayers; s++) seen[comp.layer(s).id] = true;
    var restoredAll = true;
    for (var k = 0; k < restore.length; k++) {
        try { restore[k].copyToComp(comp); }
        catch (e2) { restoredAll = false; break; }
    }
    var restored = [];
    for (var n = 1; n <= comp.numLayers; n++) {
        if (!seen[comp.layer(n).id]) restored.push(comp.layer(n));
    }
    if (!restoredAll) {
        for (var rX = 0; rX < restored.length; rX++) {
            try { restored[rX].remove(); } catch (eClean) {}
        }
        return false;
    }
    if (restore.length && !restored.length) return true;
    for (var r = 0; r < restored.length; r++) {
        var at = 0;
        try { at = restored[r].inPoint; } catch (eAt2) { at = 0; }
        shiftLayerBy(restored[r], placeAt - at);
        try { restored[r].moveBefore(outer); } catch (e3) {}
    }
    try { outer.remove(); } catch (e4) {}
    if (src && (src instanceof CompItem)) {
        try {
            if (!src.usedIn || src.usedIn.length === 0) src.remove();
        } catch (e5) {}
    }
    return true;
}

function removeGroup(comp, ctrl) {
    deletePhysicalCopies(comp);
    var outers = [];
    eachLayer(comp, function (ly) {
        if (!ly || ly === ctrl || isFlyController(ly)) return;
        var meta = readMeta(ly);
        if (meta && meta.c === ctrl.id) outers.push(ly);
    });
    if (!outers.length) {
        var n = clearLegacy(comp, ctrl);
        try { ctrl.remove(); } catch (e) {}
        return n;
    }
    for (var i = 0; i < outers.length; i++) {
        if (isFlyWrap(outers[i])) {
            if (unwrapFly(comp, outers[i]) === false) continue;
        } else releaseMaster(comp, outers[i]);
    }
    removePathNulls(comp, ctrl);
    try { ctrl.remove(); } catch (e2) {}
    try {
        var folder = findFlyFolder();
        if (folder && folder.numItems === 0) folder.remove();
    } catch (e3) {}
    return outers.length;
}

function flyRemove(payload) {
    var p = readSettings(payload);
    if (!p) return flyErr("Bad settings.");
    var comp = getActiveComp();
    if (!comp) return flyErr("Open a composition.");

    var raw = [];
    if (p.ids && p.ids.length) {
        for (var i = 0; i < p.ids.length; i++) {
            var ly = layerById(comp, p.ids[i]);
            if (ly) raw.push(ly);
        }
        if (!raw.length) return flyErr("Those layers are not in the active comp.");
    } else {
        try { raw = comp.selectedLayers || []; } catch (e) { raw = []; }
        if (!raw.length) return flyErr("Add layers, or select a fly and remove it.");
    }

    var ctrls = {};
    for (var r = 0; r < raw.length; r++) {
        var layer = raw[r];
        if (!layer) continue;
        if (isFlyController(layer)) {
            ctrls[layer.id] = layer;
            continue;
        }
        var meta = readMeta(layer);
        if (meta) {
            var ctrl = layerById(comp, meta.c);
            if (ctrl) ctrls[ctrl.id] = ctrl;
            continue;
        }
        if (isFlyExpr(layer)) {
            var legacy = ctrlFromExpr(comp, layer);
            if (legacy) ctrls[legacy.id] = legacy;
        }
    }
    var keys = mapKeys(ctrls);
    if (!keys.length) return flyErr("Nothing flying there.");

    app.beginUndoGroup("Fly Remove");
    var result = flyErr("Remove failed.");
    try {
        var groups = 0;
        for (var k = 0; k < keys.length; k++) {
            removeGroup(comp, ctrls[keys[k]]);
            groups++;
        }
        result = flyOk(groups === 1 ? "Removed the fly" : ("Removed " + groups + " fly groups"));
    } catch (err) {
        result = flyErr(err.toString());
    }
    app.endUndoGroup();
    return result;
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.flyPing = flyPing;
    $.global.flyStatus = flyStatus;
    $.global.flyWatch = flyWatch;
    $.global.flyPick = flyPick;
    $.global.flyBuild = flyBuild;
    $.global.flyResize = flyResize;
    $.global.flyRemove = flyRemove;
}


