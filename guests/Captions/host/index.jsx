/*
 * Captions — After Effects host.
 * Places caption text layers from a JSON job written by the panel.
 */

function acJson(obj) {
    return JSON.stringify(obj);
}

function acTrim(s) {
    return String(s || "").replace(/^\s+|\s+$/g, "");
}

function acActiveComp() {
    var comp = app.project ? app.project.activeItem : null;
    if (!comp || !(comp instanceof CompItem)) return null;
    return comp;
}

function acReadText(path) {
    var file = new File(path);
    file.encoding = "UTF-8";
    if (!file.exists) throw new Error("File not found.");
    if (!file.open("r")) throw new Error("Could not read the file.");
    var text = file.read();
    file.close();
    return text;
}

function acLayerFile(layer) {
    try {
        var src = layer.source;
        if (!src) return "";
        if (src.file) return src.file.fsName;
        if (src.mainSource && src.mainSource.file) return src.mainSource.file.fsName;
    } catch (eFile) {}
    return "";
}

function acLayerHasAudio(layer) {
    try { return !!layer.hasAudio; } catch (eAudio) { return false; }
}

function acIsAudioPath(path) {
    var p = String(path || "").toLowerCase();
    var dot = p.lastIndexOf(".");
    if (dot < 0) return false;
    var ext = p.substring(dot + 1);
    var ok = { wav: 1, mp3: 1, m4a: 1, aac: 1, aif: 1, aiff: 1, flac: 1, ogg: 1 };
    return !!ok[ext];
}

function acLayerStretch(layer) {
    var stretch = 100;
    try { stretch = layer.stretch; } catch (eStretch) {}
    return stretch;
}

function acIsCompSource(layer) {
    try { return !!(layer.source && (layer.source instanceof CompItem)); } catch (eComp) { return false; }
}

function acCollectLayer(layer, origin, factor, winIn, winOut, hits, depth, via) {
    if (!layer || depth > 8 || !(factor > 0)) return;
    if (!(layer instanceof AVLayer)) return;
    try { if (layer.audioEnabled === false) return; } catch (eMute) {}
    try { if (layer.guideLayer) return; } catch (eGuide) {}
    var stretch = acLayerStretch(layer);
    if (!(stretch > 0)) return;
    var unit = stretch / 100;
    var compIn = origin + layer.inPoint / factor;
    var compOut = origin + layer.outPoint / factor;
    if (compIn < winIn) compIn = winIn;
    if (compOut > winOut) compOut = winOut;
    if (!(compOut > compIn)) return;
    var filePath = acLayerFile(layer);
    if (filePath && (acLayerHasAudio(layer) || acIsAudioPath(filePath))) {
        hits.push({
            path: filePath,
            name: via ? (via + " / " + layer.name) : layer.name,
            startTime: origin + layer.startTime / factor,
            inPoint: compIn,
            outPoint: compOut,
            stretch: factor * unit * 100,
            hasAudio: true
        });
    } else if (acIsCompSource(layer)) {
        var nextVia = via ? (via + " / " + layer.name) : layer.name;
        acCollectAudio(layer.source, origin + layer.startTime / factor, factor * unit, compIn, compOut, hits, depth + 1, nextVia);
    }
}

function acCollectAudio(comp, origin, factor, winIn, winOut, hits, depth, via) {
    if (!comp || depth > 8 || !(factor > 0)) return;
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        acCollectLayer(comp.layer(i), origin, factor, winIn, winOut, hits, depth, via);
    }
}

function acProbe() {
    try {
        var comp = acActiveComp();
        if (!comp) return acJson({ error: "Open a composition." });
        var hits = [];
        var selected = [];
        var s;
        try {
            var sel = comp.selectedLayers;
            for (s = 0; s < sel.length; s++) selected.push(sel[s]);
        } catch (eSel) {}
        var fromSelection = selected.length > 0;
        if (fromSelection) {
            for (s = 0; s < selected.length; s++) {
                acCollectLayer(selected[s], 0, 1, -100000, 100000, hits, 0, "");
            }
        } else {
            acCollectAudio(comp, 0, 1, -100000, 100000, hits, 0, "");
        }
        if (!hits.length) {
            if (fromSelection) {
                return acJson({ error: "The selection has no audio. Select the video layers, or deselect everything to use the whole composition." });
            }
            return acJson({ error: "No audio footage in this composition. Turn on the speaker for the layers that should be heard." });
        }
        return acJson({
            ok: true,
            comp: comp.name,
            duration: comp.duration,
            width: comp.width,
            height: comp.height,
            frameRate: comp.frameRate,
            workStart: comp.workAreaStart,
            workDuration: comp.workAreaDuration,
            scope: fromSelection ? "selection" : "comp",
            layers: hits.length,
            hits: hits
        });
    } catch (e) {
        return acJson({ error: String(e.message || e) });
    }
}

function acExportSrt(tempPath) {
    try {
        var body = acReadText(tempPath);
        var dest = File.saveDialog("Export SRT", "SRT:*.srt");
        if (!dest) return acJson({ cancelled: true });
        if (dest.name.indexOf(".") < 0) dest = new File(dest.fsName + ".srt");
        dest.encoding = "UTF-8";
        if (dest.exists) dest.remove();
        if (!dest.open("w")) return acJson({ error: "Could not write the SRT file." });
        dest.write(body);
        dest.close();
        return acJson({ ok: true, path: dest.fsName });
    } catch (e) {
        return acJson({ error: String(e.message || e) });
    }
}

function acIsCaptionName(name) {
    return name === "Caption" || String(name).indexOf("Caption ") === 0;
}

function acRemoveCaptions(comp) {
    var i;
    for (i = comp.numLayers; i >= 1; i--) {
        var name = String(comp.layer(i).name);
        if (acIsCaptionName(name) || name.indexOf("[Bubble] Caption") === 0 || name.indexOf("[Scale] Caption") === 0) comp.layer(i).remove();
    }
}

function acStyleDoc(layer, text, font, fontSize) {
    var prop = layer.property("Source Text");
    var doc = prop.value;
    doc.text = String(text || "").toUpperCase();
    doc.fontSize = fontSize;
    doc.applyFill = true;
    doc.fillColor = [1, 1, 1];
    doc.applyStroke = true;
    doc.strokeColor = [0, 0, 0];
    doc.strokeWidth = 5;
    doc.strokeOverFill = false;
    try { doc.allCaps = true; } catch (eCaps) {}
    doc.justification = ParagraphJustification.CENTER_JUSTIFY;
    if (String(text).indexOf("\r") !== -1) {
        try {
            doc.autoLeading = false;
            doc.leading = Math.round(fontSize * 1.15);
        } catch (eLead) {}
    }
    var warn = "";
    if (font) {
        try { doc.font = font; } catch (eFont) { warn = "Font was not found. Using the default font."; }
    }
    prop.setValue(doc);
    return warn;
}

function acApplyText(layer, text, font, fontSize) {
    var warn = "";
    try {
        warn = acStyleDoc(layer, text, font, fontSize);
    } catch (eSet) {
        acStyleDoc(layer, text, "", fontSize);
        warn = "Font was not found. Using the default font.";
    }
    try { layer.label = 9; } catch (eLabel) {}
    acAddDropShadow(layer);
    return warn;
}

function acAddDropShadow(layer) {
    var effects = null;
    try { effects = layer.property("ADBE Effect Parade"); } catch (eParade) {}
    if (!effects) return;
    var i;
    for (i = 1; i <= effects.numProperties; i++) {
        try {
            if (effects.property(i).matchName === "ADBE Drop Shadow") return;
        } catch (eHave) {}
    }
    var fx = null;
    try { fx = effects.addProperty("ADBE Drop Shadow"); } catch (eAdd) { return; }
    if (!fx) return;
    try { fx.property("Shadow Color").setValue([0, 0, 0, 1]); } catch (eColor) {}
    try { fx.property("Opacity").setValue(255); } catch (eOp) {}
    try { fx.property("Distance").setValue(5); } catch (eDist) {}
    try { fx.property("Softness").setValue(0); } catch (eSoft) {}
}

function acRect(layer) {
    return layer.sourceRectAtTime(0, false);
}

function acPlaceCaption(layer) {
    layer.property("Position").setValue([540, 1500]);
}

function acClearExpression(prop) {
    try {
        if (prop && prop.canSetExpression && prop.expression) prop.expression = "";
    } catch (eExpr) {}
}

function acSetRange(layer, t0, t1) {
    if (t0 < 0) t0 = 0;
    if (t1 < t0 + 0.04) t1 = t0 + 0.04;
    layer.startTime = t0;
    layer.inPoint = t0;
    layer.outPoint = t1;
}

function acSpanComp(layer, comp) {
    var dur = comp.duration;
    if (!(dur > 0.04)) dur = 0.04;
    layer.startTime = 0;
    layer.inPoint = 0;
    layer.outPoint = dur;
    return dur;
}

function acShortName(index, text) {
    var t = String(text || "").replace(/[\r\n]+/g, " ");
    if (t.length > 22) t = t.substring(0, 22);
    var n = index + 1;
    var num = (n < 10 ? "0" : "") + n;
    return "Caption " + num + " " + t;
}

function acY(comp, percent) {
    var p = Number(percent);
    if (!(p > 0)) p = 80;
    if (p > 96) p = 96;
    if (p < 4) p = 4;
    return comp.height * p / 100;
}

function acCueText(cue) {
    return String(cue.text || "").replace(/\n/g, "\r").toUpperCase();
}

function acCreateLineLayers(comp, cues, job) {
    var font = acTrim(job.font);
    var fontSize = Number(job.fontSize);
    if (!(fontSize > 0)) fontSize = 55;
    var y = acY(comp, job.yPercent);
    var warn = "";
    var count = 0;
    var i;
    for (i = 0; i < cues.length; i++) {
        var text = acCueText(cues[i]);
        if (!acTrim(text)) continue;
        var layer = comp.layers.addText("");
        layer.name = acShortName(i, text);
        var w = acApplyText(layer, text, font, fontSize);
        if (w && !warn) warn = w;
        acPlaceCaption(layer);
        acSetRange(layer, cues[i].start, cues[i].end);
        count++;
    }
    return { count: count, warn: warn };
}


function acMarkerHead() {
    return [
        "var m = thisLayer.marker;",
        "var n = 0;",
        "var i;",
        "for (i = 1; i <= m.numKeys; i++) {",
        "  if (m.key(i).time <= time) n = i;",
        "  else break;",
        "}",
        "var cap = \"\";",
        "var startT = inPoint;",
        "var endT = outPoint;",
        "if (n >= 1) {",
        "  cap = m.key(n).comment;",
        "  startT = m.key(n).time;",
        "  if (n < m.numKeys) endT = m.key(n + 1).time;",
        "}"
    ];
}

function acSingleExpression() {
    return acMarkerHead().concat([
        "if (n < 1 || !cap) {",
        "  \"\";",
        "} else {",
        "  cap;",
        "}"
    ]).join("\n");
}

function acTypewriterExpression() {
    return ["// Typewriter"].concat(acMarkerHead()).concat([
        "if (m.numKeys < 1) {",
        "  cap = value;",
        "  startT = inPoint;",
        "  endT = outPoint;",
        "}",
        "if (!cap) {",
        "  \"\";",
        "} else {",
        "  var typingEnd = startT + (endT - startT) * 0.85;",
        "  if (typingEnd <= startT) typingEnd = startT + 0.05;",
        "  var count = Math.round(linear(time, startT, typingEnd, 0, cap.length));",
        "  if (count < 0) count = 0;",
        "  if (count > cap.length) count = cap.length;",
        "  if (count >= cap.length) cap;",
        "  else if (count <= 0) \"|\";",
        "  else cap.substr(0, count) + \"|\";",
        "}"
    ]).join("\n");
}

function acGold() {
    return [1, 231 / 255, 0];
}

function acEnsureControl(comp, name, specs, above) {
    var found = null;
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === name) {
            found = comp.layer(i);
            break;
        }
    }
    var layer = found;
    if (!layer) {
        layer = comp.layers.addNull();
        layer.name = name;
        try { layer.shy = true; } catch (eShy) {}
        try { layer.label = 9; } catch (eLabel) {}
        layer.startTime = 0;
        layer.inPoint = 0;
        var dur = comp.duration;
        if (!(dur > 0.04)) dur = 0.04;
        layer.outPoint = dur;
        for (i = 0; i < specs.length; i++) {
            var spec = specs[i];
            var effect = null;
            if (spec.type === "slider") effect = layer.Effects.addProperty("ADBE Slider Control");
            else if (spec.type === "color") effect = layer.Effects.addProperty("ADBE Color Control");
            else if (spec.type === "point") effect = layer.Effects.addProperty("ADBE Point Control");
            if (!effect) continue;
            effect.name = spec.name;
            if (spec.type === "slider") effect.property("Slider").setValue(spec.value);
            else if (spec.type === "color") effect.property("Color").setValue(spec.value);
            else effect.property("Point").setValue(spec.value);
        }
    }
    if (above && above !== layer) {
        try { layer.moveBefore(above); } catch (eMove) {}
    }
    return layer;
}

function acBubbleName(layer, part) {
    return "[Bubble] " + layer.name + (part ? " | " + part : "");
}

function acScaleMeasureName(layer) {
    return "[Scale] " + layer.name + " | word";
}

function acRemoveHelpers(comp, layer) {
    var wanted = [
        acBubbleName(layer, ""),
        acBubbleName(layer, "prefix"),
        acBubbleName(layer, "word"),
        acBubbleName(layer, "line"),
        acScaleMeasureName(layer)
    ];
    var i;
    var w;
    for (i = comp.numLayers; i >= 1; i--) {
        for (w = 0; w < wanted.length; w++) {
            if (comp.layer(i).name === wanted[w]) {
                try { comp.layer(i).remove(); } catch (eRemove) {}
                break;
            }
        }
    }
}

function acBubbleLogic(sn) {
    return [
        "var tgt = thisComp.layer(\"" + sn + "\");",
        "var live = true;",
        "var startT = tgt.inPoint;",
        "var endT = tgt.outPoint;",
        "var mm = tgt.marker;",
        "if (mm.numKeys > 0) {",
        "  var n = 0;",
        "  var i;",
        "  for (i = 1; i <= mm.numKeys; i++) {",
        "    if (mm.key(i).time <= time) n = i;",
        "    else break;",
        "  }",
        "  if (n < 1 || !mm.key(n).comment) live = false;",
        "  else {",
        "    startT = mm.key(n).time;",
        "    if (n < mm.numKeys) endT = mm.key(n + 1).time;",
        "    else endT = Math.max(tgt.outPoint, startT + 1);",
        "  }",
        "}",
        "var span = endT - startT;",
        "if (span < 0.08) span = 0.08;",
        "var u = (time - startT) / span;",
        "if (u < 0) u = 0;",
        "if (u > 1) u = 1;",
        "var rowsTxt = tgt.text.sourceText.toString().split(/[\\r\\n\\u0003]+/);",
        "var rows = [];",
        "var total = 0;",
        "var r;",
        "var w;",
        "for (r = 0; r < rowsTxt.length; r++) {",
        "  var bits = rowsTxt[r].split(/\\s+/);",
        "  var kept = [];",
        "  for (w = 0; w < bits.length; w++) if (bits[w].length) kept.push(bits[w]);",
        "  if (kept.length) { rows.push(kept); total += kept.length; }",
        "}",
        "var hasWord = live && total > 0;",
        "var li = 0;",
        "var wi = 0;",
        "if (hasWord) {",
        "  var active = Math.floor(u * total);",
        "  if (active >= total) active = total - 1;",
        "  var acc = 0;",
        "  for (r = 0; r < rows.length; r++) {",
        "    if (active < acc + rows[r].length) { li = r; wi = active - acc; break; }",
        "    acc += rows[r].length;",
        "  }",
        "}"
    ].join("\n");
}

function acAddMeasure(comp, layer, after, name, pick) {
    var m = comp.layers.addText("");
    m.name = name;
    m.startTime = 0;
    m.inPoint = 0;
    var dur = comp.duration;
    if (!(dur > 0.04)) dur = 0.04;
    m.outPoint = dur;
    try { m.shy = true; } catch (eShy) {}
    try { m.guideLayer = true; } catch (eGuide) {}
    try { m.label = 11; } catch (eLabel) {}
    try { m.moveAfter(after); } catch (eMove) {}
    m.property("Source Text").expression = acBubbleLogic(acQuoteName(layer.name)) + "\n" +
        "var out = hasWord ? " + pick + " : \"\";\n" +
        "tgt.text.sourceText.style.setText(out);";
    m.enabled = false;
    return m;
}

function acQuoteName(name) {
    return String(name || "").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function acApplyBubble(comp, layer) {
    acEnsureControl(comp, "Caption Bubble", [
        { name: "Corner Radius", type: "slider", value: 15 },
        { name: "Bubble Color", type: "color", value: acGold() },
        { name: "Bubble Opacity", type: "slider", value: 100 },
        { name: "Padding X", type: "slider", value: 10 },
        { name: "Padding Y", type: "slider", value: 5 }
    ], layer);
    var sn = acQuoteName(layer.name);
    var shape = comp.layers.addShape();
    shape.name = acBubbleName(layer, "");
    try { shape.label = 11; } catch (eLabel) {}
    shape.startTime = 0;
    shape.inPoint = 0;
    var dur = comp.duration;
    if (!(dur > 0.04)) dur = 0.04;
    shape.outPoint = dur;
    var contents = shape.property("Contents");
    var grp = contents.addProperty("ADBE Vector Group");
    grp.name = "Bubble";
    var inner = grp.property("Contents");
    inner.addProperty("ADBE Vector Shape - Rect");
    inner.addProperty("ADBE Vector Graphic - Fill");
    try { shape.moveAfter(layer); } catch (eMove) {}
    try { shape.parent = layer; } catch (eParent) {}
    var linePart = acAddMeasure(comp, layer, shape, acBubbleName(layer, "line"), "rows[li].join(\" \")");
    var wordPart = acAddMeasure(comp, layer, linePart, acBubbleName(layer, "word"), "rows[li][wi]");
    acAddMeasure(comp, layer, wordPart, acBubbleName(layer, "prefix"), "rows[li].slice(0, wi + 1).join(\" \")");
    // Adding to a property group invalidates earlier child references, so look them up again.
    inner = shape.property("Contents").property("Bubble").property("Contents");
    var rect = inner.property("ADBE Vector Shape - Rect");
    var fl = inner.property("ADBE Vector Graphic - Fill");
    rect.property("ADBE Vector Rect Size").setValue([200, 50]);
    rect.property("ADBE Vector Rect Roundness").setValue(15);
    fl.property("ADBE Vector Fill Color").setValue([1, 231 / 255, 0, 1]);
    var logic = acBubbleLogic(sn) + "\n" + [
        "var b = tgt.sourceRectAtTime(time, false);",
        "var mp = thisComp.layer(\"" + acQuoteName(acBubbleName(layer, "prefix")) + "\").sourceRectAtTime(time, false);",
        "var mw = thisComp.layer(\"" + acQuoteName(acBubbleName(layer, "word")) + "\").sourceRectAtTime(time, false);",
        "var ml = thisComp.layer(\"" + acQuoteName(acBubbleName(layer, "line")) + "\").sourceRectAtTime(time, false);",
        "var nRows = Math.max(rows.length, 1);",
        "var lineH = b.height / nRows;",
        "var lineLeft = nRows <= 1 ? b.left : b.left + (b.width - ml.width) / 2;",
        "var x2 = lineLeft + mp.width;",
        "var x1 = x2 - mw.width;",
        "var y1 = b.top + li * lineH;",
        "var y2 = y1 + lineH;"
    ].join("\n");
    var ctrl = "thisComp.layer(\"Caption Bubble\")";
    rect.property("ADBE Vector Rect Size").expression = logic + "\nvar padX = " + ctrl + ".effect(\"Padding X\")(\"Slider\");\nvar padY = " + ctrl + ".effect(\"Padding Y\")(\"Slider\");\nif (!hasWord) [0, 0];\nelse [Math.max(x2 - x1, 1) + padX * 2, Math.max(y2 - y1, 1) + padY * 2];";
    rect.property("ADBE Vector Rect Roundness").expression = ctrl + ".effect(\"Corner Radius\")(\"Slider\")";
    fl.property("ADBE Vector Fill Color").expression = ctrl + ".effect(\"Bubble Color\")(\"Color\")";
    shape.property("Opacity").expression = logic + "\nif (!hasWord) 0;\nelse " + ctrl + ".effect(\"Bubble Opacity\")(\"Slider\");";
    shape.property("Position").expression = logic + "\nif (!hasWord) [0, 0];\nelse [(x1 + x2) / 2, (y1 + y2) / 2];";
    return "";
}

function acApplyWiggle(comp, layer) {
    acEnsureControl(comp, "Caption Wiggle Control", [
        { name: "Position Amount", type: "slider", value: 5 },
        { name: "Rotation Amount", type: "slider", value: 2 },
        { name: "Frequency", type: "slider", value: 3 }
    ], layer);
    layer.property("Position").expression = [
        "// Caption Wiggle",
        "var ctrl = thisComp.layer(\"Caption Wiggle Control\");",
        "var amp = ctrl.effect(\"Position Amount\")(\"Slider\");",
        "var freq = ctrl.effect(\"Frequency\")(\"Slider\");",
        "wiggle(freq, amp);"
    ].join("\n");
    layer.property("Rotation").expression = [
        "// Caption Wiggle",
        "var ctrl = thisComp.layer(\"Caption Wiggle Control\");",
        "var amp = ctrl.effect(\"Rotation Amount\")(\"Slider\");",
        "var freq = ctrl.effect(\"Frequency\")(\"Slider\");",
        "wiggle(freq, amp);"
    ].join("\n");
    return "";
}

function acPutMarker(marker, time, text, dur, lastTime) {
    var at = time;
    if (at <= lastTime) at = lastTime + 0.01;
    var mv = new MarkerValue(text || "");
    if (!(dur > 0.04)) dur = 0.04;
    try { mv.duration = dur; } catch (eDur) {}
    marker.setValueAtTime(at, mv);
    return at;
}

function acCreateSingleLayer(comp, cues, job) {
    var font = acTrim(job.font);
    var fontSize = Number(job.fontSize);
    if (!(fontSize > 0)) fontSize = 55;
    var y = acY(comp, job.yPercent);
    var first = acCueText(cues[0]);
    var layer = comp.layers.addText("");
    layer.name = "Caption";
    var warn = acApplyText(layer, first, font, fontSize);
    acPlaceCaption(layer);
    var marker = layer.property("Marker");
    var i;
    var marks = [];
    var lastEnd = 0;
    for (i = 0; i < cues.length; i++) {
        var text = acCueText(cues[i]);
        if (!acTrim(text)) continue;
        var at = Number(cues[i].start);
        var visibleEnd = Number(cues[i].end);
        if (!(visibleEnd > at)) visibleEnd = at + 0.04;
        marks.push({ time: at, text: text, dur: visibleEnd - at });
        if (visibleEnd > lastEnd) lastEnd = visibleEnd;
        var nextAt = -1;
        var n;
        for (n = i + 1; n < cues.length; n++) {
            if (acTrim(acCueText(cues[n]))) {
                nextAt = Number(cues[n].start);
                break;
            }
        }
        if (nextAt >= 0) {
            var gap = nextAt - visibleEnd;
            if (gap >= 0.02) {
                marks.push({ time: visibleEnd, text: "", dur: gap });
                if (nextAt > lastEnd) lastEnd = nextAt;
            }
        }
    }
    if (!marks.length) return { count: 0, warn: warn };
    var compDur = acSpanComp(layer, comp);
    if (lastEnd < compDur - 0.02) {
        marks.push({ time: lastEnd, text: "", dur: compDur - lastEnd });
    }
    var lastMarker = -1;
    for (i = 0; i < marks.length; i++) {
        var mt = marks[i].time;
        if (mt < 0) mt = 0;
        if (mt > compDur - 0.01) mt = compDur - 0.01;
        lastMarker = acPutMarker(marker, mt, marks[i].text, marks[i].dur, lastMarker);
    }
    layer.property("Source Text").expression = acSingleExpression();
    return { count: 1, warn: warn };
}

function acClearKeys(prop) {
    var i;
    for (i = prop.numKeys; i >= 1; i--) prop.removeKey(i);
}

function acNearlyZero(n) {
    return n < 0.01 && n > -0.01;
}

function acResetOpacity(layer) {
    var opacity = layer.property("Opacity");
    if (!opacity) return;
    acClearExpression(opacity);
    acClearKeys(opacity);
    opacity.setValue(100);
}

function acResetScale(layer) {
    var scale = layer.property("Scale");
    if (!scale) return;
    acClearExpression(scale);
    acClearKeys(scale);
    var current = scale.value;
    var next = [];
    var i;
    for (i = 0; i < current.length; i++) next.push(100);
    scale.setValue(next);
}

function acResetAnchor(layer) {
    var anchor = layer.property("Anchor Point");
    var position = layer.property("Position");
    if (!anchor || !position) return;
    if (anchor.numKeys > 0) acClearKeys(anchor);
    var a = anchor.value;
    var ax = a[0];
    var ay = a[1];
    var az = a.length > 2 ? a[2] : 0;
    if (acNearlyZero(ax) && acNearlyZero(ay) && acNearlyZero(az)) return;
    if (position.numKeys > 0) {
        var k;
        for (k = 1; k <= position.numKeys; k++) {
            var p = position.keyValue(k);
            var moved = [p[0] - ax, p[1] - ay];
            if (p.length > 2) moved.push(p[2] - az);
            position.setValueAtKey(k, moved);
        }
    } else {
        var p0 = position.value;
        var moved0 = [p0[0] - ax, p0[1] - ay];
        if (p0.length > 2) moved0.push(p0[2] - az);
        position.setValue(moved0);
    }
    var zero = [0, 0];
    if (a.length > 2) zero.push(0);
    anchor.setValue(zero);
}

function acClearTextAnimators(layer) {
    var textProps = layer.property("ADBE Text Properties");
    if (!textProps) return;
    var animators = textProps.property("ADBE Text Animators");
    if (!animators) return;
    var i;
    for (i = animators.numProperties; i >= 1; i--) animators.property(i).remove();
    acSetWordGrouping(layer, false);
}

function acSetWordGrouping(layer, on) {
    var more = null;
    try { more = layer.property("ADBE Text Properties").property("ADBE Text More Options"); } catch (eMore) {}
    if (!more) return;
    try { more.property("ADBE Text Anchor Point Option").setValue(on ? 2 : 1); } catch (eGroup) {}
    try { more.property("ADBE Text Anchor Point Align").setValue(on ? [0, -50] : [0, 0]); } catch (eAlign) {}
}

function acResetSourceTextKeys(layer) {
    var prop = layer.property("Source Text");
    if (!prop) return;
    var expr = "";
    try { expr = String(prop.expression || ""); } catch (eExpr) {}
    if (expr.indexOf("Typewriter") !== -1) prop.expression = acSingleExpression();
    if (prop.numKeys < 1) return;
    var last = prop.keyValue(prop.numKeys);
    var text = String(last.text || "");
    var font = "";
    var fontSize = 55;
    try { font = String(last.font || ""); } catch (eFont) {}
    try { if (last.fontSize > 0) fontSize = last.fontSize; } catch (eSize) {}
    acClearKeys(prop);
    acStyleDoc(layer, text, font, fontSize);
}

function acClearMotionExpr(layer) {
    var pos = null;
    var rot = null;
    try { pos = layer.property("Position"); } catch (ePos) {}
    try { rot = layer.property("Rotation"); } catch (eRot) {}
    try {
        if (pos && pos.expression && String(pos.expression).indexOf("Caption Wiggle") !== -1) pos.expression = "";
    } catch (ePosExpr) {}
    try {
        if (rot && rot.expression && String(rot.expression).indexOf("Caption Wiggle") !== -1) rot.expression = "";
    } catch (eRotExpr) {}
}

function acExprMentions(prop, name, depth) {
    if (!prop || depth > 14) return false;
    var n = 0;
    try { n = prop.numProperties; } catch (eCount) { n = 0; }
    if (n > 0) {
        var i;
        for (i = 1; i <= n; i++) {
            try {
                if (acExprMentions(prop.property(i), name, depth + 1)) return true;
            } catch (eChild) {}
        }
        return false;
    }
    try {
        if (prop.expression && String(prop.expression).indexOf("\"" + name + "\"") !== -1) return true;
    } catch (eExpr) {}
    return false;
}

function acRemoveControlNulls(comp) {
    var names = [
        "Caption Fade",
        "Caption Color",
        "Caption Fill",
        "Caption Letters",
        "Caption Scale",
        "Caption Bubble",
        "Caption Wiggle Control"
    ];
    var n;
    for (n = 0; n < names.length; n++) {
        var name = names[n];
        var used = false;
        var i;
        for (i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (layer.name === name) continue;
            if (acExprMentions(layer, name, 0)) {
                used = true;
                break;
            }
        }
        if (used) continue;
        for (i = comp.numLayers; i >= 1; i--) {
            if (comp.layer(i).name === name) {
                try { comp.layer(i).remove(); } catch (eRemove) {}
            }
        }
    }
}

function acResetLayer(comp, layer) {
    if (!(layer instanceof TextLayer)) return false;
    acResetOpacity(layer);
    acResetScale(layer);
    acResetAnchor(layer);
    acClearMotionExpr(layer);
    acClearTextAnimators(layer);
    acRemoveHelpers(comp, layer);
    acResetSourceTextKeys(layer);
    return true;
}

function acRestoreCaptionText(layer) {
    var prop = layer.property("Source Text");
    if (!prop) return;
    var expr = "";
    try { expr = String(prop.expression || ""); } catch (eExpr) {}
    if (expr.indexOf("Typewriter") === -1) return;
    var markers = 0;
    try { markers = layer.property("Marker").numKeys; } catch (eMark) {}
    if (markers > 0) prop.expression = acSingleExpression();
    else acClearExpression(prop);
}

function acMarkerClock() {
    return [
        "var m = thisLayer.marker;",
        "var t0 = inPoint;",
        "var t1 = outPoint;",
        "var live = true;",
        "if (m.numKeys > 0) {",
        "  var k = 0;",
        "  var i;",
        "  for (i = 1; i <= m.numKeys; i++) {",
        "    if (m.key(i).time <= time) k = i;",
        "    else break;",
        "  }",
        "  if (k < 1) live = false;",
        "  else {",
        "    t0 = m.key(k).time;",
        "    t1 = (k < m.numKeys) ? m.key(k + 1).time : Math.max(outPoint, t0 + 1);",
        "    if (!m.key(k).comment) live = false;",
        "  }",
        "}",
        "var span = t1 - t0;",
        "if (span < 0.08) span = 0.08;",
        "var u = (time - t0) / span;",
        "if (u < 0) u = 0;",
        "if (u > 1) u = 1;"
    ].join("\n");
}

function acActiveWordAmount() {
    return acMarkerClock() + "\n" + [
        "var total = textTotal;",
        "if (total < 1) total = 1;",
        "var amt = 0;",
        "if (live) {",
        "  var local = (u * total) - (textIndex - 1);",
        "  if (local > 0 && local < 1) {",
        "    if (local < 0.2) amt = linear(local, 0, 0.2, 0, 100);",
        "    else if (local < 0.8) amt = 100;",
        "    else amt = linear(local, 0.8, 1, 100, 0);",
        "  }",
        "}",
        "[amt, amt, amt];"
    ].join("\n");
}

function acPushAmount(sn) {
    return acBubbleLogic(sn) + "\n" + [
        "var a = 0;",
        "if (hasWord) {",
        "  var pos = u * total;",
        "  var act = Math.floor(pos);",
        "  if (act >= total) act = total - 1;",
        "  var local = pos - act;",
        "  var amt = 0;",
        "  if (local > 0 && local < 1) {",
        "    if (local < 0.2) amt = linear(local, 0, 0.2, 0, 100);",
        "    else if (local < 0.8) amt = 100;",
        "    else amt = linear(local, 0.8, 1, 100, 0);",
        "  }",
        "  var me = textIndex - 1;",
        "  var before = 0;",
        "  var myRow = -1;",
        "  for (r = 0; r < rows.length; r++) {",
        "    if (me >= before && me < before + rows[r].length) { myRow = r; break; }",
        "    before += rows[r].length;",
        "  }",
        "  if (myRow === li && me !== act) a = me < act ? -amt : amt;",
        "}",
        "[a, a, a];"
    ].join("\n");
}

function acFillWordAmount() {
    return acMarkerClock() + "\n" + [
        "var total = textTotal;",
        "if (total < 1) total = 1;",
        "var amt = 0;",
        "if (live && u >= (textIndex - 1) / total) amt = 100;",
        "[amt, amt, amt];"
    ].join("\n");
}

function acLetterAmount() {
    return acMarkerClock() + "\n" + [
        "var total = textTotal;",
        "if (total < 1) total = 1;",
        "var play = u / 0.9;",
        "if (play > 1) play = 1;",
        "var amt = 0;",
        "if (live && textIndex <= play * total) amt = 100;",
        "[amt, amt, amt];"
    ].join("\n");
}

function acAddAnimator(layer, animName, basedOn, amountExpr) {
    var animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var animator = animators.addProperty("ADBE Text Animator");
    animator.name = animName;
    var selectors = animator.property("ADBE Text Selectors");
    var s;
    for (s = selectors.numProperties; s >= 1; s--) {
        try { selectors.property(s).remove(); } catch (eSel) {}
    }
    var sel = selectors.addProperty("ADBE Text Expressible Selector");
    sel.property("ADBE Text Range Type2").setValue(basedOn);
    sel.property("ADBE Text Expressible Amount").expression = amountExpr;
    return animator.property("ADBE Text Animator Properties");
}

function acBindHighlight(prop, nullName) {
    try { prop.setValue([1, 231 / 255, 0, 1]); } catch (e4) {
        try { prop.setValue([1, 231 / 255, 0]); } catch (e3) {}
    }
    prop.expression = "thisComp.layer(\"" + acQuoteName(nullName) + "\").effect(\"Highlight\")(\"Color\")";
}

function acBindRise(prop, nullName) {
    prop.expression = [
        "var p = thisComp.layer(\"" + acQuoteName(nullName) + "\").effect(\"Rise\")(\"Point\");",
        "var v = value;",
        "if (v.length > 2) [p[0], p[1], v[2]];",
        "else [p[0], p[1]];"
    ].join("\n");
}

function acBindScale(prop, nullName) {
    prop.expression = [
        "var s = thisComp.layer(\"" + acQuoteName(nullName) + "\").effect(\"Scale\")(\"Slider\");",
        "var v = value;",
        "if (v.length > 2) [s, s, v[2]];",
        "else [s, s];"
    ].join("\n");
}

function acHighlightSpecs() {
    return [{ name: "Highlight", type: "color", value: acGold() }];
}

function acApplyKind(comp, layer, kind) {
    acResetOpacity(layer);
    acResetScale(layer);
    acResetAnchor(layer);
    acClearMotionExpr(layer);
    acClearTextAnimators(layer);
    acRemoveHelpers(comp, layer);
    if (kind !== "type") acRestoreCaptionText(layer);
    if (kind === "fade") {
        var fadeName = "Caption Fade";
        acEnsureControl(comp, fadeName, [
            { name: "Rise", type: "point", value: [0, -12] },
            { name: "Highlight", type: "color", value: acGold() }
        ], layer);
        var fadeProps = acAddAnimator(layer, "Fade", 3, acActiveWordAmount());
        acBindRise(fadeProps.addProperty("ADBE Text Position 3D"), fadeName);
        acBindHighlight(fadeProps.addProperty("ADBE Text Fill Color"), fadeName);
        return "";
    }
    if (kind === "bubble") return acApplyBubble(comp, layer);
    if (kind === "type") {
        layer.property("Source Text").expression = acTypewriterExpression();
        return "";
    }
    if (kind === "color") {
        var colorName = "Caption Color";
        acEnsureControl(comp, colorName, acHighlightSpecs(), layer);
        var colorProps = acAddAnimator(layer, "Color", 3, acActiveWordAmount());
        acBindHighlight(colorProps.addProperty("ADBE Text Fill Color"), colorName);
        return "";
    }
    if (kind === "wiggle") return acApplyWiggle(comp, layer);
    if (kind === "fill") {
        var fillName = "Caption Fill";
        acEnsureControl(comp, fillName, acHighlightSpecs(), layer);
        var fillProps = acAddAnimator(layer, "Fill", 3, acFillWordAmount());
        acBindHighlight(fillProps.addProperty("ADBE Text Fill Color"), fillName);
        return "";
    }
    if (kind === "letters") {
        var letterName = "Caption Letters";
        acEnsureControl(comp, letterName, acHighlightSpecs(), layer);
        var letterProps = acAddAnimator(layer, "Letters", 1, acLetterAmount());
        acBindHighlight(letterProps.addProperty("ADBE Text Fill Color"), letterName);
        return "";
    }
    if (kind === "scale") {
        var scaleName = "Caption Scale";
        acEnsureControl(comp, scaleName, [
            { name: "Highlight", type: "color", value: acGold() },
            { name: "Scale", type: "slider", value: 120 }
        ], layer);
        var measureName = acScaleMeasureName(layer);
        acAddMeasure(comp, layer, layer, measureName, "rows[li][wi]");
        acSetWordGrouping(layer, true);
        var scaleProps = acAddAnimator(layer, "Scale", 3, acActiveWordAmount());
        acBindHighlight(scaleProps.addProperty("ADBE Text Fill Color"), scaleName);
        acBindScale(scaleProps.addProperty("ADBE Text Scale 3D"), scaleName);
        var pushProps = acAddAnimator(layer, "Push", 3, acPushAmount(acQuoteName(layer.name)));
        pushProps.addProperty("ADBE Text Position 3D").expression = [
            "var s = thisComp.layer(\"" + acQuoteName(scaleName) + "\").effect(\"Scale\")(\"Slider\");",
            "var w = thisComp.layer(\"" + acQuoteName(measureName) + "\").sourceRectAtTime(time, false).width;",
            "var d = w * (s / 100 - 1) / 2;",
            "var v = value;",
            "if (v.length > 2) [d, 0, 0];",
            "else [d, 0];"
        ].join("\n");
        return "";
    }
    return "";
}

function acSelectedTextLayers(comp) {
    var selected = comp.selectedLayers;
    var layers = [];
    if (!selected) return layers;
    var i;
    for (i = 0; i < selected.length; i++) {
        if (selected[i] instanceof TextLayer) layers.push(selected[i]);
    }
    return layers;
}

function acApplySelected(kind) {
    var started = false;
    try {
        kind = String(kind || "");
        if (kind !== "fade" && kind !== "bubble" && kind !== "type" && kind !== "color" && kind !== "wiggle" && kind !== "fill" && kind !== "letters" && kind !== "scale") {
            return acJson({ error: "Unknown animation." });
        }
        var comp = acActiveComp();
        if (!comp) return acJson({ error: "Open a composition." });
        var layers = acSelectedTextLayers(comp);
        if (!layers.length) return acJson({ error: "Select a text layer." });
        app.beginUndoGroup("Captions");
        started = true;
        var warn = "";
        var i;
        for (i = 0; i < layers.length; i++) {
            var w = acApplyKind(comp, layers[i], kind);
            if (w && !warn) warn = w;
        }
        acRemoveControlNulls(comp);
        app.endUndoGroup();
        started = false;
        var label = "Animation";
        if (kind === "fade") label = "Fade";
        else if (kind === "bubble") label = "Bubble";
        else if (kind === "type") label = "Typewriter";
        else if (kind === "color") label = "Color";
        else if (kind === "wiggle") label = "Wiggle";
        else if (kind === "fill") label = "Fill";
        else if (kind === "letters") label = "Letters";
        else if (kind === "scale") label = "Scale";
        var noun = layers.length === 1 ? "layer" : "layers";
        var message = label + " on " + layers.length + " " + noun + ".";
        if (warn) message += " " + warn;
        return acJson({ ok: true, message: message });
    } catch (e) {
        if (started) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return acJson({ error: String(e.message || e) });
    }
}

function acResetSelected() {
    var started = false;
    try {
        var comp = acActiveComp();
        if (!comp) return acJson({ error: "Open a composition." });
        var layers = acSelectedTextLayers(comp);
        if (!layers.length) return acJson({ error: "Select a text layer." });
        app.beginUndoGroup("Reset Caption Animations");
        started = true;
        var i;
        for (i = 0; i < layers.length; i++) acResetLayer(comp, layers[i]);
        acRemoveControlNulls(comp);
        app.endUndoGroup();
        started = false;
        var noun = layers.length === 1 ? "layer" : "layers";
        return acJson({
            ok: true,
            message: "Cleared animations on " + layers.length + " " + noun + ". Text is unchanged."
        });
    } catch (e) {
        if (started) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return acJson({ error: String(e.message || e) });
    }
}

function acCreate(jobPath) {
    var started = false;
    try {
        var job = JSON.parse(acReadText(jobPath));
        var cues = job.cues || [];
        if (!cues.length) return acJson({ error: "No captions to place." });
        var comp = acActiveComp();
        if (!comp) return acJson({ error: "Open a composition." });
        app.beginUndoGroup("Captions");
        started = true;
        if (job.replace) acRemoveCaptions(comp);
        var result;
        if (job.singleLayer) result = acCreateSingleLayer(comp, cues, job);
        else result = acCreateLineLayers(comp, cues, job);
        app.endUndoGroup();
        started = false;
        if (!result.count) return acJson({ error: "No caption layers were created." });
        var message = "Placed " + result.count + " layer" + (result.count === 1 ? "" : "s") + ".";
        if (result.warn) message += " " + result.warn;
        return acJson({ ok: true, layers: result.count, message: message });
    } catch (e) {
        if (started) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return acJson({ error: String(e.message || e) });
    }
}
