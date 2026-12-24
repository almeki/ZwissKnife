/* Slider — ExtendScript host (After Effects)
   Puts selected layers on a circle. Scroll on the Slider null moves them
   together. Rotation follows the arc. */

var SLIDER_ROOT = "";
var SLIDER_ARC_READY = false;
(function () {
    try {
        var f = new File($.fileName);
        if (f && f.name === "index.jsx" && f.parent && f.parent.name === "host" && f.parent.parent) {
            SLIDER_ROOT = f.parent.parent.fsName;
        }
    } catch (eRoot) {}
})();

function sliderPing() {
    return '{"ok":true}';
}

function _sh(text) {
    return "'" + String(text).replace(/'/g, "'\\''") + "'";
}

function sliderPickScreen(spec) {
    try {
        var req = _parse(spec) || {};
        var root = String(SLIDER_ROOT || req.ext || "").replace(/\\/g, "/").replace(/\/+$/, "");
        var script = root + "/host/sample-color.swift";
        var out = Folder.temp.fsName + "/slider-eye-color.txt";
        var file = new File(out);
        var text = "";
        if (!root || !(new File(script)).exists) return _fail("Missing the color sampler.");
        if (file.exists) { try { file.remove(); } catch (eRm) {} }
        try { system.callSystem("/usr/bin/swift " + _sh(script) + " " + _sh(file.fsName)); } catch (eRun) { return _fail(eRun); }
        if (!file.exists) return '{"ok":true,"cancel":true}';
        file.encoding = "UTF-8";
        if (!file.open("r")) return '{"ok":true,"cancel":true}';
        text = String(file.read() || "").replace(/^\s+|\s+$/g, "");
        file.close();
        try { file.remove(); } catch (eDel) {}
        if (!/^#[0-9A-Fa-f]{6}$/.test(text)) return '{"ok":true,"cancel":true}';
        return '{"ok":true,"color":"' + text + '"}';
    } catch (e) {
        return _fail(e);
    }
}

function _compFps(comp) {
    var fps = 0;
    try { fps = comp.frameRate; } catch (eFps) { fps = 0; }
    if (!(fps > 0)) fps = 0;
    return fps;
}

function _scaleFrameKnob(ctrl, name, ratio) {
    var prop = _knob(_fx(ctrl, name));
    var i;
    var v;
    if (!prop || !(ratio > 0) || Math.abs(ratio - 1) < 0.0001) return;
    if (prop.numKeys > 0) {
        for (i = 1; i <= prop.numKeys; i++) {
            v = Math.round(prop.keyValue(i) * ratio);
            if (v < 0) v = 0;
            prop.setValueAtKey(i, v);
        }
    } else {
        v = Math.round(prop.value * ratio);
        if (v < 0) v = 0;
        prop.setValue(v);
    }
}

function _syncFadeFps(ctrl, comp) {
    var fps = _compFps(comp);
    var prev;
    var grouped = false;
    if (!(fps > 0)) return 0;
    prev = Number(_meta(ctrl).fps);
    if (!(prev > 0)) {
        _saveMeta(ctrl, { fps: fps });
        return fps;
    }
    if (Math.abs(prev - fps) < 0.01) return fps;
    app.beginUndoGroup("Slider Frame Rate");
    grouped = true;
    try {
        _scaleFrameKnob(ctrl, "Fade", fps / prev);
        _saveMeta(ctrl, { fps: fps });
    } catch (eScale) {
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
    return fps;
}

function _framesBetween(comp, t0, t1) {
    var step = 0;
    try { step = comp.frameDuration; } catch (eDur) { step = 0; }
    if (!(step > 0)) {
        step = _compFps(comp);
        if (!(step > 0)) return 0;
        step = 1 / step;
    }
    return Math.round(Math.abs(t1 - t0) / step);
}

function _swipeFramesAt(comp, ctrl) {
    var prop = _knob(_fx(ctrl, "Scroll"));
    var n;
    var i;
    var t;
    var best;
    var bestDist;
    var dist;
    var t0;
    var t1;
    var hold;
    var move;
    if (!prop || prop.numKeys < 2) return null;
    n = prop.numKeys;
    t = comp.time;
    best = 0;
    bestDist = 1e9;
    for (i = 1; i < n; i++) {
        if (Math.abs(prop.keyValue(i + 1) - prop.keyValue(i)) < 0.05) continue;
        t0 = prop.keyTime(i);
        t1 = prop.keyTime(i + 1);
        if (t >= t0 - 0.0005 && t <= t1 + 0.0005) dist = 0;
        else dist = Math.min(Math.abs(t - t0), Math.abs(t - t1));
        if (dist < bestDist) {
            bestDist = dist;
            best = i;
        }
    }
    if (!(best >= 1)) return null;
    move = _framesBetween(comp, prop.keyTime(best), prop.keyTime(best + 1));
    hold = 0;
    if (best > 1 && Math.abs(prop.keyValue(best) - prop.keyValue(best - 1)) < 0.05) {
        hold = _framesBetween(comp, prop.keyTime(best - 1), prop.keyTime(best));
    }
    if (!(move >= 1)) return null;
    return { hold: hold, move: move };
}

function sliderPeek(spec) {
    try {
        var req = _parse(spec) || {};
        if (!app.project) return '{"ok":true,"hasComp":false,"selected":0,"hasRig":false}';
        _load(req.ext);
        var comp = _comp();
        if (!comp) return '{"ok":true,"hasComp":false,"selected":0,"hasRig":false}';
        var selected = _selected(comp);
        var rigged = _rigged(comp, false);
        var ctrl = _findControl(comp);
        var fps = _compFps(comp);
        var swipe = null;
        var body = '{"ok":true,"hasComp":true'
            + ',"comp":"' + _esc(comp.name) + '"'
            + ',"width":' + comp.width
            + ',"height":' + comp.height
            + ',"fps":' + fps
            + ',"selected":' + selected.length
            + ',"rigged":' + rigged.length
            + ',"hasRig":' + (ctrl ? "true" : "false");
        if (ctrl) {
            var now = comp.time;
            _syncFadeFps(ctrl, comp);
            swipe = _swipeFramesAt(comp, ctrl);
            body += ',"radius":' + _round(_readNow(ctrl, "Radius", now, 5000), 2)
                + ',"span":' + _round(_readNow(ctrl, "Span", now, 38), 2)
                + ',"scroll":' + _round(_readNow(ctrl, "Scroll", now, 0), 3)
                + ',"tilt":' + _round(_readNow(ctrl, "Tilt", now, 100), 2)
                + ',"depth":' + _round(_readNow(ctrl, "Depth", now, 10), 2)
                + ',"z":' + _round(_readNow(ctrl, "Z", now, 0), 2)
                + ',"back":' + _round(_readNow(ctrl, "Back", now, 0), 2)
                + ',"turnX":' + _round(_readNow(ctrl, "Turn X", now, 0), 2)
                + ',"turnY":' + _round(_readNow(ctrl, "Turn Y", now, 0), 2)
                + ',"solid":' + (_meta(ctrl).solid === true ? "true" : "false")
                + ',"play":' + (_playEnabled(comp, ctrl) ? "true" : "false")
                + ',"outline":' + (_meta(ctrl).outline === true ? "true" : "false")
                + ',"outlineW":' + _round(_readNow(ctrl, "Outline", now, 8), 2)
                + ',"outlineColor":"' + _hexColor(ctrl, "Outline Color") + '"'
                + ',"glow":' + (_meta(ctrl).glow === true ? "true" : "false")
                + ',"glowRadius":' + _round(_readNow(ctrl, "Glow Radius", now, 40), 2)
                + ',"glowExposure":' + _round(_readNow(ctrl, "Glow Exposure", now, 1), 2)
                + ',"grow":' + _round(_readNow(ctrl, "Grow", now, 0), 2)
                + ',"spread":' + _round(_readNow(ctrl, "Spread", now, 0), 2)
                + ',"lift":' + _round(_readNow(ctrl, "Lift", now, 0), 2)
                + ',"sat":' + _round(_readNow(ctrl, "Saturation", now, 0), 2)
                + ',"blur":' + _round(_readNow(ctrl, "Blur", now, 0), 2)
                + ',"lag":' + _round(_readNow(ctrl, "Lag", now, 2), 2)
                + ',"fade":' + _round(_readNow(ctrl, "Fade", now, 10), 2)
                + (swipe && swipe.hold >= 0 ? ',"holdFrames":' + swipe.hold : "")
                + (swipe && swipe.move >= 1 ? ',"moveFrames":' + swipe.move : "")
                + ',"bend":"' + $.global.sliderBendName(_bendIdOf(ctrl)) + '"'
                + ',"count":' + rigged.length
                + ',"links":' + _json(_linkList(ctrl));
        }
        return body + "}";
    } catch (e) {
        return _fail(e);
    }
}

function sliderApply(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var selected = _selected(comp);
        if (!selected.length) return _fail("Select the slides.");

        var bend = $.global.sliderBendName(req.bend);
        var radius = _num(req.radius, 1, 20000, 5000);
        var span = _num(req.span, 0, 360, 38);
        var scroll = _num(req.scroll, -10000, 10000, 1);
        var tilt = _num(req.tilt, -400, 400, 100);
        var depth = _num(req.depth, 0, 100, 10);
        var grow = _num(req.grow, 0, 200, 0);
        var spread = _num(req.spread, 0, 100, 0);
        var lift = _num(req.lift, -100, 100, 0);
        var sat = _num(req.sat, -100, 100, 0);
        var blur = _num(req.blur, 0, 100, 0);
        var lag = _num(req.lag, 0, 60, 2);
        var i;
        var existing = _rigged(comp, true);
        var oldN = existing.length;
        var known = {};
        var fresh = [];
        for (i = 0; i < existing.length; i++) known[String(existing[i].id)] = true;
        for (i = 0; i < selected.length; i++) {
            if (!known[String(selected[i].id)]) fresh.push(selected[i]);
        }
        fresh = _sortLayers(fresh);

        app.beginUndoGroup("Slider");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}

        var made = _ensureControl(comp);
        var ctrl = made.layer;
        var oldSpan = _read(ctrl, "Span", span);
        var oldScroll = _read(ctrl, "Scroll", scroll);
        var appended = !made.created && oldN >= 1 && fresh.length > 0;
        if (!made.created && _arcVersion(ctrl) < 2) {
            scroll = _layerScroll(scroll, Math.max(oldN, 1));
            _migrateScroll(ctrl, Math.max(oldN, 1));
        }
        if (appended && oldSpan) span = $.global.sliderAppendSpan(oldSpan, oldN, oldN + fresh.length);
        _centerControl(ctrl, comp);
        if (made.created) {
            try { ctrl.moveToBeginning(); } catch (eMove) {}
        }

        var time = comp.time;
        if (made.created) {
            _writeLoose(ctrl, "Radius", radius, time);
            _writeLoose(ctrl, "Span", span, time);
            _writeLoose(ctrl, "Scroll", scroll, time);
            _writeLoose(ctrl, "Tilt", tilt, time);
            _setBend(ctrl, bend);
            _writeLoose(ctrl, "Depth", depth, time);
            _writeLoose(ctrl, "Z", _num(req.z, -4000, 4000, 0), time);
            _writeLoose(ctrl, "Back", _num(req.back, -4000, 4000, 0), time);
            _writeLoose(ctrl, "Turn X", _num(req.turnX, -180, 180, 0), time);
            _writeLoose(ctrl, "Turn Y", _num(req.turnY, -180, 180, 0), time);
            _writeLoose(ctrl, "Grow", grow, time);
            _writeLoose(ctrl, "Spread", spread, time);
            _writeLoose(ctrl, "Lift", lift, time);
            _writeLoose(ctrl, "Saturation", sat, time);
            _writeLoose(ctrl, "Blur", blur, time);
            _writeLoose(ctrl, "Lag", lag, time);
            _writeLoose(ctrl, "Fade", _num(req.fade, 0, 900, 10), time);
        } else {
            _setBend(ctrl, bend);
            fresh = _sortLayers(fresh);
            if (appended && oldSpan && _knob(_fx(ctrl, "Span")) && _knob(_fx(ctrl, "Span")).numKeys > 0) {
                _scaleKnob(ctrl, "Span", span / oldSpan);
            } else if (appended) {
                _writeLoose(ctrl, "Span", span, time);
            }
        }
        _markCurrent(ctrl);
        if (req.solid === true || req.solid === false) _saveMeta(ctrl, { solid: req.solid === true });
        if (req.play === true || req.play === false) _saveMeta(ctrl, { play: req.play === true });
        if (req.outline === true || req.outline === false) _saveMeta(ctrl, { outline: req.outline === true });
        if (req.glow === true || req.glow === false) _saveMeta(ctrl, { glow: req.glow === true });
        _ensureKnob(ctrl, "Outline", _num(req.outlineW, 0, 64, 8), time);
        _ensureKnob(ctrl, "Glow Radius", _num(req.glowRadius, 0, 500, 40), time);
        _ensureKnob(ctrl, "Glow Exposure", _num(req.glowExposure, 0, 5, 1), time);
        _ensureColor(ctrl, "Outline Color", _parseHex(req.outlineColor));
        _ensureKnob(ctrl, "Z", _num(req.z, -4000, 4000, 0), time);
        _ensureKnob(ctrl, "Back", _num(req.back, -4000, 4000, 0), time);
        _ensureKnob(ctrl, "Turn X", _num(req.turnX, -180, 180, 0), time);
        _ensureKnob(ctrl, "Turn Y", _num(req.turnY, -180, 180, 0), time);
        _ensureKnob(ctrl, "Fade", _num(req.fade, 0, 900, 10), time);
        span = _read(ctrl, "Span", span);
        scroll = _read(ctrl, "Scroll", scroll);

        var skipped = 0;
        var placed = 0;
        var next = 0;
        var name = ctrl.name;
        var idx;
        for (i = 0; i < fresh.length; i++) {
            if (_isRigged(fresh[i])) _detachCopy(comp, ctrl, fresh[i]);
        }
        for (i = 0; i < existing.length; i++) {
            idx = _read(existing[i], "Arc Index", i);
            if (idx + 1 > next) next = idx + 1;
            if (_bind(existing[i], ctrl, idx, false, name, bend)) placed++;
            else skipped++;
        }
        for (i = 0; i < fresh.length; i++) {
            if (_bind(fresh[i], ctrl, next, true, name, bend)) {
                placed++;
                next++;
            } else skipped++;
        }

        var actual = _rigged(comp, true).length;
        _ensureGuide(comp, ctrl);
        _replant(comp, ctrl, bend);

        return '{"ok":true,"placed":' + placed
            + ',"added":' + fresh.length
            + ',"count":' + actual
            + ',"skipped":' + skipped
            + ',"span":' + _round(span, 2)
            + ',"scroll":' + _round(scroll, 3)
            + ',"created":' + (made.created ? "true" : "false")
            + ',"appended":' + (appended ? "true" : "false") + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function sliderAddOne(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Create the circle first.");
        if (ctrl.locked) return _fail("Unlock the Slider layer, then add.");
        var existing = _rigged(comp, true);
        if (!existing.length) return _fail("Create the circle first.");
        var known = {};
        var fresh = [];
        var selected = _selected(comp);
        var i;
        var bend = $.global.sliderBendName(_bendIdOf(ctrl));
        for (i = 0; i < existing.length; i++) known[String(existing[i].id)] = true;
        for (i = 0; i < selected.length; i++) {
            if (!known[String(selected[i].id)]) fresh.push(selected[i]);
        }
        fresh = _sortLayers(fresh);
        app.beginUndoGroup("Slider Add");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        for (i = 0; i < fresh.length; i++) {
            if (_isRigged(fresh[i])) _detachCopy(comp, ctrl, fresh[i]);
        }
        if (!fresh.length) {
            var copy = _cloneSlide(comp, ctrl, _lastSlide(existing));
            fresh = [copy];
        }
        var oldN = existing.length;
        var oldSpan = _read(ctrl, "Span", 38);
        var newSpan = $.global.sliderAppendSpan(oldSpan, oldN, oldN + fresh.length);
        var next = 0;
        var idx;
        var added = 0;
        var name = ctrl.name;
        for (i = 0; i < existing.length; i++) {
            idx = _read(existing[i], "Arc Index", i);
            if (idx + 1 > next) next = idx + 1;
        }
        for (i = 0; i < fresh.length; i++) {
            if (_bind(fresh[i], ctrl, next, true, name, bend)) {
                added++;
                next++;
            }
        }
        if (!added) return _fail("Couldn't add a slide.");
        if (oldSpan && newSpan !== oldSpan) {
            var spanProp = _knob(_fx(ctrl, "Span"));
            if (spanProp && spanProp.numKeys > 0) _scaleKnob(ctrl, "Span", newSpan / oldSpan);
            else _writeLoose(ctrl, "Span", newSpan, comp.time);
        }
        var actual = _rigged(comp, true).length;
        _ensureGuide(comp, ctrl);
        _replant(comp, ctrl, bend);
        return '{"ok":true,"added":' + added
            + ',"count":' + actual
            + ',"span":' + _round(_read(ctrl, "Span", newSpan), 2) + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function sliderSet(spec) {
    var grouped = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _noRig();
        var time = comp.time;
        var bend = $.global.sliderBendName(_bendIdOf(ctrl));
        var wrote = false;
        app.beginUndoGroup("Slider");
        grouped = true;
        if (_arcVersion(ctrl) < 2) {
            var count = _rigged(comp, true).length;
            if (!(count >= 1)) count = 1;
            if (_sent(req, "scroll")) req.scroll = _layerScroll(req.scroll, count);
            _migrateScroll(ctrl, count);
        }
        if (_sent(req, "radius")) { _write(ctrl, "Radius", _num(req.radius, 1, 20000, _read(ctrl, "Radius", 5000)), time); wrote = true; }
        if (_sent(req, "span")) { _write(ctrl, "Span", _num(req.span, 0, 360, _read(ctrl, "Span", 38)), time); wrote = true; }
        if (_sent(req, "scroll")) { _write(ctrl, "Scroll", _num(req.scroll, -10000, 10000, _read(ctrl, "Scroll", 0)), time); wrote = true; }
        if (_sent(req, "tilt")) { _write(ctrl, "Tilt", _num(req.tilt, -400, 400, _read(ctrl, "Tilt", 100)), time); wrote = true; }
        if (_sent(req, "depth")) { _write(ctrl, "Depth", _num(req.depth, 0, 100, _read(ctrl, "Depth", 10)), time); wrote = true; }
        if (_sent(req, "grow")) { _write(ctrl, "Grow", _num(req.grow, 0, 200, _read(ctrl, "Grow", 0)), time); wrote = true; }
        if (_sent(req, "spread")) { _write(ctrl, "Spread", _num(req.spread, 0, 100, _read(ctrl, "Spread", 0)), time); wrote = true; }
        if (_sent(req, "lift")) { _write(ctrl, "Lift", _num(req.lift, -100, 100, _read(ctrl, "Lift", 0)), time); wrote = true; }
        if (_sent(req, "sat")) { _write(ctrl, "Saturation", _num(req.sat, -100, 100, _read(ctrl, "Saturation", 0)), time); _applySat(comp, ctrl); wrote = true; }
        if (_sent(req, "blur")) { _write(ctrl, "Blur", _num(req.blur, 0, 100, _read(ctrl, "Blur", 0)), time); _applyBlur(comp, ctrl); wrote = true; }
        if (_sent(req, "lag")) { _write(ctrl, "Lag", _num(req.lag, 0, 60, _read(ctrl, "Lag", 2)), time); wrote = true; }
        if (_sent(req, "fade")) { _write(ctrl, "Fade", _num(req.fade, 0, 900, _read(ctrl, "Fade", 10)), time); _saveMeta(ctrl, { fps: _compFps(comp) }); wrote = true; }
        if (_sent(req, "z")) { _write(ctrl, "Z", _num(req.z, -4000, 4000, _read(ctrl, "Z", 0)), time); wrote = true; }
        if (_sent(req, "back")) { _write(ctrl, "Back", _num(req.back, -4000, 4000, _read(ctrl, "Back", 0)), time); wrote = true; }
        if (_sent(req, "turnX")) { _write(ctrl, "Turn X", _num(req.turnX, -180, 180, _read(ctrl, "Turn X", 0)), time); wrote = true; }
        if (_sent(req, "turnY")) { _write(ctrl, "Turn Y", _num(req.turnY, -180, 180, _read(ctrl, "Turn Y", 0)), time); wrote = true; }
        if (req.solid === true || req.solid === false) {
            _setSolid(comp, ctrl, req.solid === true);
            wrote = true;
        }
        if (req.play === true || req.play === false) {
            _setPlay(comp, ctrl, req.play === true);
            wrote = true;
        }
        if (_sent(req, "outlineW")) { _write(ctrl, "Outline", _num(req.outlineW, 0, 64, _read(ctrl, "Outline", 8)), time); wrote = true; }
        if (_sent(req, "outlineColor")) { _writeColor(ctrl, "Outline Color", _parseHex(req.outlineColor)); wrote = true; }
        if (_sent(req, "glowRadius")) { _write(ctrl, "Glow Radius", _num(req.glowRadius, 0, 500, _read(ctrl, "Glow Radius", 40)), time); wrote = true; }
        if (_sent(req, "glowExposure")) { _write(ctrl, "Glow Exposure", _num(req.glowExposure, 0, 5, _read(ctrl, "Glow Exposure", 1)), time); wrote = true; }
        if (req.glow === true || req.glow === false) {
            _setGlow(comp, ctrl, req.glow === true);
            wrote = true;
        } else if ((_sent(req, "glowRadius") || _sent(req, "glowExposure")) && _meta(ctrl).glow === true && _meta(ctrl).outline === true && _glowNeedsRefresh(comp)) {
            _setGlow(comp, ctrl, true);
        }
        if (req.outline === true || req.outline === false) {
            _setOutline(comp, ctrl, req.outline === true);
            wrote = true;
        }
        if (_sent(req, "bend")) {
            bend = $.global.sliderBendName(req.bend);
            _setBend(ctrl, bend);
            _replant(comp, ctrl, bend);
            wrote = true;
        }
        return '{"ok":true,"hasRig":true,"wrote":' + (wrote ? "true" : "false")
            + ',"bend":"' + $.global.sliderBendName(_bendIdOf(ctrl)) + '"}';
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function _layerScroll(old, count) {
    var n = count < 1 ? 1 : count;
    var v = parseFloat(old);
    if (isNaN(v)) v = 0;
    return (n - 1) / 2 - v + 1;
}

function _migrateScroll(ctrl, count) {
    var prop;
    var i;
    if (_arcVersion(ctrl) >= 2) return false;
    prop = _knob(_fx(ctrl, "Scroll"));
    if (prop) {
        if (prop.numKeys > 0) {
            for (i = 1; i <= prop.numKeys; i++) prop.setValueAtKey(i, _layerScroll(prop.keyValue(i), count));
        } else {
            prop.setValue(_layerScroll(prop.value, count));
        }
    }
    _markCurrent(ctrl);
    return true;
}

function sliderPlant() {
    var grouped = false;
    try {
        if (!app.project) return '{"ok":true}';
        _load("");
        var comp = _comp();
        if (!comp) return '{"ok":true}';
        var ctrl = _findControl(comp);
        if (!ctrl) return '{"ok":true}';
        var bend = $.global.sliderBendName(_bendIdOf(ctrl));
        var rigged = _rigged(comp, false);
        var i;
        var next;
        var needs = _arcVersion(ctrl) < 2 || !!_fx(ctrl, "Arc Version") || !_fx(ctrl, "Bend") || !!_fx(ctrl, "Count") || !_fx(ctrl, "Grow") || !_fx(ctrl, "Spread") || !_fx(ctrl, "Lift") || !_fx(ctrl, "Saturation") || !_fx(ctrl, "Blur");
        var glowFix = false;
        var turnFix = false;
        var playFix = false;
        var playOffFix = false;
        var count = rigged.length;
        if (!(count >= 1)) count = rigged.length || 1;
        if (!needs && rigged.length) {
            var sample = _pos(rigged[0]);
            var oldExpr = sample.separated ? _expr(sample.x) : _expr(sample.pos);
            if (oldExpr.indexOf("Math.abs(i - shown)") >= 0 || oldExpr.indexOf("vel > 0.0001) behind = Math.max(0, i - shown)") >= 0) needs = true;
            if (oldExpr.indexOf("effect(\"Count\")") >= 0) needs = true;
            if (oldExpr.indexOf("s.effect(\"Bend\")") < 0) needs = true;
            if (oldExpr.indexOf("if (bend >= 0.5)") < 0) needs = true;
            if (oldExpr.indexOf("effect(\"Grow\")") < 0) needs = true;
            if (oldExpr.indexOf("hero * s.effect(\"Z\")") < 0) needs = true;
            if (_meta(ctrl).solid === true) {
                var turnProp = _turnProp(rigged[0], "x");
                if (!_fx(ctrl, "Turn X") || !_fx(ctrl, "Turn Y") || !turnProp || _expr(turnProp).indexOf("slider-arc-turn") < 0) turnFix = true;
            }
            if (_meta(ctrl).outline === true) {
                var edge = _fx(rigged[0], "Slider Outline Edge");
                var edgeProp = edge ? _propByMatch(edge, "ADBE Simple Choker-0002") : null;
                var edgeExpr = "";
                try { edgeExpr = edgeProp ? String(edgeProp.expression || "") : ""; } catch (eStroke) { edgeExpr = ""; }
                if (!edge || edgeExpr.indexOf("slider-arc-stroke") < 0) needs = true;
                var oldStroke = _fx(rigged[0], "Slider Outline");
                if (oldStroke && String(oldStroke.matchName) === "ADBE Stroke") needs = true;
                var oldStyle = _strokeGroup(rigged[0]);
                try { if (oldStyle && oldStyle.enabled) needs = true; } catch (eStyle) {}
                if (_meta(ctrl).glow === true && _glowNeedsRefresh(comp)) glowFix = true;
            }
            if (oldExpr.indexOf("effect(\"Spread\")") >= 0 && oldExpr.indexOf("var hero") < 0) needs = true;
            if (oldExpr.indexOf("1 - cs") < 0) needs = true;
            if (_expr(_scaleProp(rigged[0])).indexOf("1 - Math.cos") >= 0) needs = true;
        }
        for (i = 0; i < rigged.length; i++) {
            if (rigged[i].locked) continue;
            next = _anchorTarget(rigged[i]);
            if (next && !_samePoint(rigged[i].anchorPoint.value, next)) needs = true;
        }
        if (!needs) {
            var guide = _findGuide(comp);
            var gpos = null;
            if (guide) {
                try { gpos = guide.property("ADBE Transform Group").property("ADBE Position"); } catch (eGp) { gpos = null; }
                if (gpos && (_expr(gpos).indexOf("effect(\"Bend\")") < 0 || _expr(gpos).indexOf("if (bend >= 0.5)") < 0)) needs = true;
            }
        }
        if (!needs) {
            if (_playEnabled(comp, ctrl)) playFix = _playNeeds(comp, ctrl);
            else playOffFix = _stillNeeds(comp, ctrl);
        }
        if (!needs && !glowFix && !turnFix && !playFix && !playOffFix) return '{"ok":true,"n":0}';
        app.beginUndoGroup("Slider");
        grouped = true;
        if (!needs) {
            if (glowFix) _setGlow(comp, ctrl, true);
            if (turnFix) _plantTurn(comp, ctrl);
            if (playFix) _plantPlay(comp, ctrl);
            if (playOffFix) _plantStill(comp, ctrl);
            return '{"ok":true,"n":0,"glow":' + (glowFix ? "true" : "false") + "}";
        }
        _migrateScroll(ctrl, count);
        _setBend(ctrl, bend);
        _markCurrent(ctrl);
        return '{"ok":true,"n":' + _replant(comp, ctrl, bend) + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function sliderOrder(spec) {
    var grouped = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Create the circle first.");
        var dir = parseFloat(req.dir);
        if (isNaN(dir) || dir === 0) dir = 1;
        dir = dir < 0 ? -1 : 1;
        var rigged = _rigged(comp, true);
        if (rigged.length < 2) return _fail("Need at least two slides to reorder.");
        var selected = [];
        var rawSelected = [];
        var pick = {};
        var picks = 0;
        var i;
        var order;
        var flags;
        var moved;
        var tmp;
        var layer;
        try { rawSelected = comp.selectedLayers || []; } catch (eSel) { rawSelected = []; }
        for (i = 0; i < rawSelected.length; i++) {
            layer = rawSelected[i];
            if (layer && layer.comment === "slider-arc-poster") {
                try { layer = layer.parent; } catch (ePar) { layer = null; }
            }
            if (!layer || !_isSlide(layer)) continue;
            selected.push(layer);
        }
        for (i = 0; i < selected.length; i++) {
            if (!_isRigged(selected[i])) continue;
            if (pick[String(selected[i].id)]) continue;
            pick[String(selected[i].id)] = true;
            picks++;
        }
        if (!picks) {
            if (rawSelected.length) return _fail("Select a slide that's on the arc.");
            return _fail("Select the slides to move.");
        }
        for (i = 0; i < rigged.length; i++) {
            if (rigged[i].locked) return _fail("Unlock the slides, then move them.");
        }
        order = [];
        for (i = 0; i < rigged.length; i++) order.push(rigged[i]);
        order.sort(function (a, b) {
            var d = _read(a, "Arc Index", 0) - _read(b, "Arc Index", 0);
            if (d) return d;
            return a.index - b.index;
        });
        flags = [];
        for (i = 0; i < order.length; i++) flags.push(pick[String(order[i].id)] ? 1 : 0);
        moved = false;
        if (dir < 0) {
            for (i = 1; i < order.length; i++) {
                if (flags[i] && !flags[i - 1]) {
                    tmp = order[i];
                    order[i] = order[i - 1];
                    order[i - 1] = tmp;
                    flags[i] = 0;
                    flags[i - 1] = 1;
                    moved = true;
                }
            }
        } else {
            for (i = order.length - 2; i >= 0; i--) {
                if (flags[i] && !flags[i + 1]) {
                    tmp = order[i];
                    order[i] = order[i + 1];
                    order[i + 1] = tmp;
                    flags[i] = 0;
                    flags[i + 1] = 1;
                    moved = true;
                }
            }
        }
        if (!moved) return _fail(dir < 0 ? "Already at the start." : "Already at the end.");
        app.beginUndoGroup("Slider Order");
        grouped = true;
        for (i = 0; i < order.length; i++) _write(order[i], "Arc Index", i, comp.time);
        return '{"ok":true,"dir":' + dir + ',"count":' + order.length + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function sliderSwipe(spec) {
    var grouped = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Place the slides on the arc first.");
        var dir = parseFloat(req.dir);
        if (isNaN(dir) || dir === 0) dir = 1;
        dir = dir < 0 ? -1 : 1;
        var move = Math.round(_num(req.frames, 1, 900, 30));
        var hold = Math.round(_num(req.hold, 0, 900, 0));
        var fps;
        var prop;
        var hadKeys;
        var cur;
        var count;
        var startT;
        var startIndex;
        var departT;
        var departIndex;
        var endT;
        var endIndex;
        count = _slideCount(comp, ctrl);
        prop = _knob(_fx(ctrl, "Scroll"));
        if (prop) {
            try { cur = prop.valueAtTime(comp.time, false); } catch (eCur) { cur = prop.value; }
        } else cur = _read(ctrl, "Scroll", 1);
        if (cur + dir < 0.999) {
            return _fail("Already on the first slide.");
        }
        if (cur + dir > count + 0.001) {
            return _fail("Already on the last slide (" + count + " of " + count + ").");
        }
        app.beginUndoGroup("Slider Swipe");
        grouped = true;
        if (!_fx(ctrl, "Scroll")) _write(ctrl, "Scroll", cur, comp.time);
        prop = _knob(_fx(ctrl, "Scroll"));
        fps = comp.frameRate;
        if (!(fps > 0)) fps = 30;
        startT = comp.time;
        try { cur = prop.valueAtTime(startT, false); } catch (eCur2) { cur = prop.value; }
        departT = startT + (hold > 0 ? hold / fps : 0);
        endT = departT + move / fps;
        _clearKeysBetween(prop, startT, endT);
        prop.setValueAtTime(startT, cur);
        startIndex = _keyNear(prop, startT);
        hadKeys = _keyBefore(prop, startT);
        departIndex = startIndex;
        if (hold > 0) {
            prop.setValueAtTime(departT, cur);
            departIndex = _keyNear(prop, departT);
        }
        prop.setValueAtTime(endT, cur + dir);
        endIndex = _keyNear(prop, endT);
        if (hold > 0) {
            _easeKey(prop, startIndex, false, false);
            _easeKey(prop, departIndex, false, true);
        } else if (hadKeys) {
            _easeKey(prop, departIndex, true, true);
        } else {
            _easeKey(prop, departIndex, false, true);
        }
        _easeKey(prop, endIndex, true, false);
        if (endT > comp.duration) comp.duration = endT + 1 / fps;
        comp.time = endT;
        return '{"ok":true,"scroll":' + _round(cur + dir, 3) + ',"frames":' + move + ',"hold":' + hold + '}';
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function _slideCount(comp, ctrl) {
    var n = 0;
    try { n = _rigged(comp, true).length; } catch (eN) { n = 0; }
    if (!(n >= 1)) n = 1;
    return n;
}

function _clampSlide(value, count) {
    var v = Math.round(value);
    if (v < 1) v = 1;
    if (v > count) v = count;
    return v;
}

function sliderRun(spec) {
    var grouped = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Place the slides on the arc first.");
        var move = Math.round(_num(req.frames, 1, 900, 30));
        var hold = Math.round(_num(req.hold, 0, 900, 0));
        var count = _slideCount(comp, ctrl);
        var fromScroll;
        var toScroll;
        var askedFrom;
        var askedTo;
        var clamped;
        var cur;
        var prop;
        var dir;
        var steps;
        if (String(req.mode) === "steps") {
            prop = _knob(_fx(ctrl, "Scroll"));
            if (prop) {
                try { cur = prop.valueAtTime(comp.time, false); } catch (eCur) { cur = prop.value; }
            } else cur = _read(ctrl, "Scroll", 1);
            dir = parseFloat(req.dir);
            if (isNaN(dir) || dir === 0) dir = 1;
            dir = dir < 0 ? -1 : 1;
            steps = Math.round(_num(req.steps, 1, 10000, 1));
            fromScroll = Math.round(cur);
            toScroll = fromScroll + dir * steps;
        } else {
            fromScroll = Math.round(_num(req.from, 1, 10000, 1));
            toScroll = Math.round(_num(req.to, 1, 10000, 1));
        }
        askedFrom = fromScroll;
        askedTo = toScroll;
        fromScroll = _clampSlide(fromScroll, count);
        toScroll = _clampSlide(toScroll, count);
        clamped = fromScroll !== askedFrom || toScroll !== askedTo;
        if (fromScroll === toScroll) {
            return _fail("This circle has " + count + (count === 1 ? " slide" : " slides") + ". From and To both land on slide " + fromScroll + ".");
        }
        app.beginUndoGroup("Slider Run");
        grouped = true;
        if (!_fx(ctrl, "Scroll")) _write(ctrl, "Scroll", fromScroll, comp.time);
        _keyRun(comp, ctrl, fromScroll, toScroll, hold, move);
        return '{"ok":true,"scroll":' + toScroll
            + ',"from":' + fromScroll
            + ',"frames":' + move
            + ',"hold":' + hold
            + ',"count":' + count
            + ',"clamped":' + (clamped ? "true" : "false")
            + ',"steps":' + Math.abs(toScroll - fromScroll) + '}';
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function sliderRemove(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Nothing is on the arc.");
        if (ctrl.locked) return _fail("Unlock the Slider layer, then remove.");
        var selected = _selected(comp);
        var picks = [];
        var i;
        var layer;
        for (i = 0; i < selected.length; i++) {
            if (_isRigged(selected[i])) picks.push(selected[i]);
        }
        if (!picks.length) {
            if (selected.length) return _fail("Select a slide that's on the arc.");
            var last = _lastSlide(_rigged(comp, true));
            if (!last) return _fail("Nothing is on the arc.");
            picks = [last];
        }
        for (i = 0; i < picks.length; i++) {
            if (picks[i].locked) return _fail("Unlock the slide, then remove it.");
        }
        var rigged = _rigged(comp, true);
        var snaps = _loadSnaps(ctrl);
        var removed = 0;
        var missed = 0;
        var gone = [];
        var indexes = [];
        var snap;
        var oldIndex;
        app.beginUndoGroup("Slider Remove");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        for (i = 0; i < picks.length; i++) {
            layer = picks[i];
            snap = _findSnap(snaps, layer.id);
            if (!snap) {
                missed++;
                continue;
            }
            oldIndex = _read(layer, "Arc Index", 0);
            try {
                _restore(layer, snap, comp, ctrl);
                _clearOwned(layer);
                gone.push(layer.id);
                indexes.push(oldIndex);
                removed++;
            } catch (eR) {
                missed++;
            }
        }
        if (!removed) {
            return _fail("These slides were placed before their original look was saved.");
        }
        _dropSnaps(ctrl, gone);
        var keep = [];
        for (i = 0; i < rigged.length; i++) {
            if (!_isRigged(rigged[i])) continue;
            keep.push(rigged[i]);
        }
        var time = comp.time;
        var oldN = rigged.length;
        var newN = keep.length;
        var span = _read(ctrl, "Span", 38);
        var factor = 1;
        if (oldN > 1 && newN > 1) factor = (newN - 1) / (oldN - 1);
        if (newN < 1) {
            var guide = _findGuide(comp);
            if (guide) {
                try { guide.locked = false; } catch (eLock) {}
                guide.remove();
            }
            ctrl.remove();
            return '{"ok":true,"removed":' + removed + ',"missed":' + missed + ',"count":0,"scroll":1,"span":' + _round(span, 2) + "}";
        }
        keep.sort(function (a, b) {
            return _read(a, "Arc Index", 0) - _read(b, "Arc Index", 0);
        });
        var bend = $.global.sliderBendName(_bendIdOf(ctrl));
        var name = ctrl.name;
        for (i = 0; i < keep.length; i++) _bind(keep[i], ctrl, i, false, name, bend);
        if (Math.abs(factor - 1) > 1e-6) _scaleKnob(ctrl, "Span", factor);
        _shiftScroll(ctrl, indexes, newN);
        _ensureGuide(comp, ctrl);
        _replant(comp, ctrl, bend);
        return '{"ok":true,"removed":' + removed
            + ',"missed":' + missed
            + ',"count":' + newN
            + ',"scroll":' + _round(_read(ctrl, "Scroll", 1), 3)
            + ',"span":' + _round(_read(ctrl, "Span", span), 2) + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function _dropSnaps(ctrl, ids) {
    var snaps = _loadSnaps(ctrl);
    var keep = [];
    var i;
    var j;
    var drop;
    for (i = 0; i < snaps.length; i++) {
        drop = false;
        if (!snaps[i]) continue;
        for (j = 0; j < ids.length; j++) {
            if (Number(snaps[i].id) === Number(ids[j])) drop = true;
        }
        if (!drop) keep.push(snaps[i]);
    }
    _saveSnaps(ctrl, keep);
}

function _scaleKnob(ctrl, name, factor) {
    var prop = _knob(_fx(ctrl, name));
    var i;
    if (!prop) return;
    if (prop.numKeys > 0) {
        for (i = 1; i <= prop.numKeys; i++) prop.setValueAtKey(i, prop.keyValue(i) * factor);
    } else {
        prop.setValue(prop.value * factor);
    }
}

function _shiftScroll(ctrl, removedIndexes, count) {
    var prop = _knob(_fx(ctrl, "Scroll"));
    var i;
    if (!prop) return;
    function shift(v) {
        var before = 0;
        var k;
        var next;
        for (k = 0; k < removedIndexes.length; k++) {
            if (removedIndexes[k] + 1 < v - 1e-6) before++;
        }
        next = v - before;
        if (next < 1) next = 1;
        if (count >= 1 && next > count) next = count;
        return next;
    }
    if (prop.numKeys > 0) {
        for (i = 1; i <= prop.numKeys; i++) prop.setValueAtKey(i, shift(prop.keyValue(i)));
    } else {
        prop.setValue(shift(prop.value));
    }
}

function sliderRelease() {
    var grouped = false;
    var suppressed = false;
    try {
        if (!app.project) return _fail("Open a project.");
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        var rigged = _rigged(comp, true);
        var snaps = ctrl ? _loadSnaps(ctrl) : [];
        var todo = [];
        var missed = 0;
        var restored = 0;
        var i;
        var layer;
        var snap;
        var guide;
        if (!ctrl && !rigged.length) return _fail("Nothing is on the arc.");
        if (ctrl && ctrl.locked) return _fail("Unlock the Slider layer, then release.");
        for (i = 0; i < rigged.length; i++) {
            if (rigged[i].locked) return _fail("Unlock the slides on the arc, then release.");
            todo.push(rigged[i]);
        }
        app.beginUndoGroup("Slider Release");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        for (i = 0; i < todo.length; i++) {
            layer = todo[i];
            snap = _findSnap(snaps, layer.id);
            try {
                if (snap) _restore(layer, snap, comp, ctrl);
                else _stripArc(layer, ctrl);
                _clearOwned(layer);
                restored++;
                if (!snap) missed++;
            } catch (eR) {
                try { _stripArc(layer, ctrl); restored++; missed++; }
                catch (eStrip) {}
            }
        }
        if (restored === rigged.length) {
            _purgePosters(comp);
            guide = _findGuide(comp);
            if (guide) {
                try { guide.locked = false; } catch (eLock) {}
                guide.remove();
            }
            if (ctrl) ctrl.remove();
        }
        return '{"ok":true,"released":' + restored + ',"restored":' + restored + ',"missed":' + missed + ',"cleared":' + (restored === rigged.length ? "true" : "false") + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function _load(ext) {
    var root;
    var file;
    var code;
    var colorOk = false;
    try { colorOk = $.global.sliderStrokeColorExpr && String($.global.sliderStrokeColorExpr("Slider")).indexOf("c[3]") >= 0; } catch (eColor) { colorOk = false; }
    var blurOk = false;
    try { blurOk = $.global.sliderBlurExpr && String($.global.sliderBlurExpr("Slider", 1)).indexOf("effect(\"Blur\")") >= 0; } catch (eBlur) { blurOk = false; }
    var pathOk = false;
    try { pathOk = $.global.sliderStrokePathExpr && String($.global.sliderStrokePathExpr("Slider")).indexOf("createPath") >= 0; } catch (ePath) { pathOk = false; }
    var spreadOk = false;
    try { spreadOk = $.global.sliderStrokeSpreadExpr && String($.global.sliderStrokeSpreadExpr("Slider")).indexOf("slider-arc-stroke") >= 0; } catch (eSpread) { spreadOk = false; }
    var glowOk = false;
    try {
        glowOk = $.global.sliderStrokeGlowExpr && String($.global.sliderStrokeGlowExpr("Slider", 4)).indexOf("Glow Radius") >= 0 && $.global.sliderStrokeGlowAmountExpr && String($.global.sliderStrokeGlowAmountExpr("Slider", 4)).indexOf("Glow Exposure") >= 0 && $.global.sliderStrokeSizeExpr && String($.global.sliderStrokeSizeExpr("Slider")).indexOf("Glow Radius") >= 0;
    } catch (eGlow) { glowOk = false; }
    var turnOk = false;
    try {
        turnOk = $.global.sliderTurnExpr && String($.global.sliderTurnExpr("Slider", 4, "x")).indexOf("Turn X") >= 0 && String($.global.sliderTurnExpr("Slider", 4, "y")).indexOf("Turn Y") >= 0;
    } catch (eTurn) { turnOk = false; }
    var zOk = false;
    try {
        zOk = $.global.sliderPositionExpr && String($.global.sliderPositionExpr("Slider")).indexOf("hero * s.effect(\"Z\")") >= 0;
    } catch (eZOnly) { zOk = false; }
    var playOk = false;
    try {
        playOk = $.global.sliderPlayExpr && String($.global.sliderPlayExpr("Slider", 4)).indexOf("play = play % dur;") >= 0 && $.global.sliderPosterExpr && String($.global.sliderPosterExpr("Slider", 4)).indexOf("effect(\"Fade\")") >= 0 && $.global.sliderSatExpr && String($.global.sliderSatExpr("Slider", 4, true)).indexOf("parent.effect(\"Arc Index\")") >= 0;
    } catch (ePlay) { playOk = false; }
    var bendOk = false;
    try {
        bendOk = $.global.SLIDER_ARC_VERSION === 3 && $.global.sliderPositionExpr && String($.global.sliderPositionExpr("Slider")).indexOf("s.effect(\"Bend\")") >= 0 && String($.global.sliderPositionExpr("Slider")).indexOf("if (bend >= 0.5)") >= 0;
    } catch (eBend) { bendOk = false; }
    if (SLIDER_ARC_READY && $.global.sliderPositionExpr && colorOk && blurOk && pathOk && spreadOk && glowOk && turnOk && zOk && playOk && bendOk) return;
    root = SLIDER_ROOT;
    if (!root && ext) root = String(ext);
    root = String(root || "").replace(/\\/g, "/").replace(/\/+$/, "");
    if (!root) throw new Error("Panel path is unknown. Reopen the panel.");
    file = new File(root + "/client/js/arc.js");
    if (!file.exists) throw new Error("Missing arc.js");
    file.encoding = "UTF-8";
    if (!file.open("r")) throw new Error("Cannot read arc.js");
    code = file.read();
    file.close();
    eval(code);
    SLIDER_ARC_READY = true;
}

function _parse(spec) {
    if (!spec) return {};
    if (typeof spec === "object") return spec;
    try { return eval("(" + spec + ")"); } catch (e) { return null; }
}

function _comp() {
    var comp = null;
    try { comp = app.project.activeItem; } catch (e) { comp = null; }
    if (comp && (comp instanceof CompItem)) return comp;
    return null;
}

function _fail(e) {
    var msg = e && e.message ? String(e.message) : String(e);
    msg = msg.replace(/^Error:\s*/, "");
    if (e && e.line) msg += " (" + e.line + ")";
    return '{"ok":false,"error":"' + _esc(msg) + '"}';
}

function _esc(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ").replace(/\r/g, " ");
}

function _num(v, min, max, fallback) {
    var n = parseFloat(v);
    if (isNaN(n) || !isFinite(n)) n = fallback;
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
}

function _round(n, d) {
    var p = Math.pow(10, d);
    return Math.round(n * p) / p;
}

function _fx(layer, name) {
    var g = layer.property("ADBE Effect Parade");
    var i;
    if (!g) return null;
    for (i = 1; i <= g.numProperties; i++) {
        if (g.property(i).name === name) return g.property(i);
    }
    return null;
}

function _knob(fx) {
    return fx ? fx.property(1) : null;
}

function _sent(req, key) {
    return !!(req && req[key] != null && String(req[key]) !== "");
}

function _read(layer, name, fallback) {
    var fx = _fx(layer, name);
    var prop = _knob(fx);
    if (!prop) return fallback;
    try { return prop.value; } catch (e) { return fallback; }
}

function _readNow(layer, name, time, fallback) {
    var prop = _knob(_fx(layer, name));
    if (!prop) return fallback;
    try { return prop.valueAtTime(time, false); }
    catch (e) {
        try { return prop.value; } catch (e2) { return fallback; }
    }
}

function _ensureKnob(layer, name, value, time) {
    if (_fx(layer, name)) return;
    _write(layer, name, value, time);
}

function _writeLoose(layer, name, value, time) {
    var fx = _fx(layer, name);
    var prop;
    if (!fx) return _write(layer, name, value, time);
    prop = _knob(fx);
    if (!prop) return _write(layer, name, value, time);
    if (prop.numKeys > 0) return fx;
    prop.setValue(value);
    return fx;
}

function _lastSlide(layers) {
    var i;
    var best = null;
    var bestI = -1;
    var idx;
    for (i = 0; i < layers.length; i++) {
        idx = _read(layers[i], "Arc Index", i);
        if (!best || idx > bestI) {
            best = layers[i];
            bestI = idx;
        }
    }
    return best;
}

function _snapCopy(snap, id) {
    var o = {};
    var k;
    for (k in snap) {
        if (snap.hasOwnProperty(k)) o[k] = snap[k];
    }
    o.id = id;
    return o;
}

function _cloneSlide(comp, ctrl, source) {
    var snap = _findSnap(_loadSnaps(ctrl), source.id);
    var copy;
    if (!source) throw new Error("No slide to copy.");
    if (source.locked) throw new Error("Unlock the last slide, then add.");
    if (!snap) throw new Error("This slide was placed before its original look was saved, so it can't be copied.");
    copy = source.duplicate();
    try { copy.moveAfter(source); } catch (eMove) {}
    _restore(copy, _snapCopy(snap, copy.id), comp, ctrl);
    _removeFx(copy, "Arc Index");
    _removeFx(copy, "Arc Nudge");
    return copy;
}

function _write(layer, name, value, time) {
    var fx = _fx(layer, name);
    var prop;
    if (!fx) {
        fx = layer.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        fx.name = name;
    }
    prop = _knob(fx);
    if (!prop) {
        try { prop = fx.property("ADBE Slider Control-0001"); } catch (eKnob) { prop = null; }
    }
    if (!prop) return fx;
    if (prop.numKeys > 0) prop.setValueAtTime(time, value);
    else prop.setValue(value);
    return fx;
}

function _removeFx(layer, name) {
    var fx = _fx(layer, name);
    if (!fx) return;
    try { fx.remove(); } catch (e) {}
}

function _expr(prop) {
    try {
        if (!prop) return "";
        return String(prop.expression || "");
    } catch (e) { return ""; }
}

function _pos(layer) {
    var g = null;
    var pos = null;
    try { g = layer.property("ADBE Transform Group"); } catch (eG) { g = null; }
    if (!g) return { separated: false, pos: null };
    try { pos = g.property("ADBE Position"); } catch (eP) { pos = null; }
    if (pos && pos.dimensionsSeparated) {
        return {
            separated: true,
            x: g.property("ADBE Position_0"),
            y: g.property("ADBE Position_1"),
            z: g.property("ADBE Position_2")
        };
    }
    if (!pos) {
        try { pos = layer.position; } catch (ePos) { pos = null; }
    }
    return { separated: false, pos: pos };
}

function _isRigged(layer) {
    var p;
    try { p = _pos(layer); } catch (e) { return false; }
    if (!p) return false;
    if (p.separated) return !!(p.x && _expr(p.x).indexOf("slider-arc") >= 0);
    return !!(p.pos && _expr(p.pos).indexOf("slider-arc") >= 0);
}

function _isSlide(layer) {
    if (!layer) return false;
    if (layer.comment === "slider-arc" || layer.comment === "slider-arc-guide" || layer.comment === "slider-arc-poster") return false;
    if (layer.nullLayer || layer.locked) return false;
    try {
        if (layer instanceof CameraLayer) return false;
        if (layer instanceof LightLayer) return false;
    } catch (eKind) {}
    try {
        if (!layer.position) return false;
    } catch (ePos) { return false; }
    return true;
}

function _selected(comp) {
    var raw = [];
    var out = [];
    var i;
    try { raw = comp.selectedLayers || []; } catch (e) { raw = []; }
    for (i = 0; i < raw.length; i++) {
        if (_isSlide(raw[i])) out.push(raw[i]);
    }
    return out;
}

function _memberIds(ctrl) {
    var snaps = _loadSnaps(ctrl);
    var ids = {};
    var i;
    var any = false;
    for (i = 0; i < snaps.length; i++) {
        if (!snaps[i] || snaps[i].id == null) continue;
        ids[String(snaps[i].id)] = true;
        any = true;
    }
    ids.any = any;
    return ids;
}

function _liveArcSlides(comp) {
    var out = [];
    var i;
    var layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer.comment === "slider-arc" || layer.comment === "slider-arc-guide" || layer.comment === "slider-arc-poster") continue;
        if (layer.nullLayer) continue;
        try {
            if (layer instanceof CameraLayer || layer instanceof LightLayer) continue;
        } catch (eKind) {}
        if (_isRigged(layer)) out.push(layer);
    }
    out.sort(function (a, b) {
        var d = _read(a, "Arc Index", 0) - _read(b, "Arc Index", 0);
        if (d) return d;
        return a.index - b.index;
    });
    return out;
}

function _healMembers(comp, ctrl) {
    var snaps;
    var hits;
    var live;
    var next;
    var i;
    var snap;
    if (!comp || !ctrl) return false;
    snaps = _loadSnaps(ctrl);
    if (!snaps.length) return false;
    hits = 0;
    for (i = 0; i < snaps.length; i++) {
        if (snaps[i] && _layerById(comp, snaps[i].id)) hits++;
    }
    if (hits > 0) return false;
    live = _liveArcSlides(comp);
    if (!live.length) return false;
    next = [];
    for (i = 0; i < live.length; i++) {
        if (i < snaps.length) {
            snap = _snapCopy(snaps[i], live[i].id);
            if (snap.parent && !_layerById(comp, snap.parent)) snap.parent = 0;
            next.push(snap);
        } else {
            next.push(_capture(live[i]));
        }
    }
    _saveSnaps(ctrl, next);
    return true;
}

function _rigged(comp, includeOff) {
    var out = [];
    var i;
    var layer;
    var ctrl = _findControl(comp);
    var members;
    if (ctrl) _healMembers(comp, ctrl);
    members = ctrl ? _memberIds(ctrl) : null;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (!includeOff && layer.locked) continue;
        if (layer.comment === "slider-arc" || layer.comment === "slider-arc-guide" || layer.comment === "slider-arc-poster") continue;
        if (layer.nullLayer) continue;
        try {
            if (layer instanceof CameraLayer || layer instanceof LightLayer) continue;
        } catch (eKind) {}
        if (members && members.any && !members[String(layer.id)]) continue;
        if (_isRigged(layer)) out.push(layer);
    }
    return out;
}

function _sourceOfCopy(comp, ctrl, layer) {
    var index = _read(layer, "Arc Index", -999999);
    var members = _rigged(comp, true);
    var snaps = _loadSnaps(ctrl);
    var i;
    var snap;
    for (i = 0; i < members.length; i++) {
        if (_read(members[i], "Arc Index", -999998) !== index) continue;
        snap = _findSnap(snaps, members[i].id);
        if (snap) return snap;
    }
    return null;
}

function _clearTurn(layer) {
    var x = _turnProp(layer, "x");
    var y = _turnProp(layer, "y");
    try { if (x) x.expression = ""; } catch (eX) {}
    try { if (y) y.expression = ""; } catch (eY) {}
}

function _detachCopy(comp, ctrl, layer) {
    var snap = _sourceOfCopy(comp, ctrl, layer);
    if (snap) {
        try { _restore(layer, _snapCopy(snap, layer.id), comp, ctrl); }
        catch (eRestore) { _stripArc(layer, ctrl); }
    } else {
        _stripArc(layer, ctrl);
    }
    _clearOwned(layer);
    _clearTurn(layer);
}

function _findControl(comp) {
    var i;
    var layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer.nullLayer && _isControlComment(layer.comment)) return layer;
    }
    return null;
}

function _findGuide(comp) {
    var i;
    var layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer.comment === "slider-arc-guide") return layer;
    }
    return null;
}

function _ensureControl(comp) {
    var ctrl = _findControl(comp);
    if (ctrl) return { layer: ctrl, created: false };
    ctrl = comp.layers.addNull();
    ctrl.name = "Slider";
    ctrl.comment = "slider-arc";
    try { ctrl.label = 9; } catch (eLabel) {}
    return { layer: ctrl, created: true };
}

function _sortLayers(layers) {
    var rows = [];
    var out = [];
    var i;
    for (i = 0; i < layers.length; i++) rows.push({ layer: layers[i], key: layers[i].index });
    rows.sort(function (a, b) { return a.key - b.key; });
    for (i = 0; i < rows.length; i++) out.push(rows[i].layer);
    return out;
}

function _cycle(layer, ctrl) {
    var p = ctrl;
    while (p) {
        if (p === layer) return true;
        p = p.parent;
    }
    return false;
}

function _anchorTarget(layer) {
    var ap = layer.anchorPoint;
    var r = null;
    var next;
    try {
        if (ap.expression && String(ap.expression).length && ap.expressionEnabled !== false) return null;
    } catch (e0) {}
    if (ap.numKeys > 0) return null;
    try { r = layer.sourceRectAtTime(layer.containingComp.time, false); } catch (e) { return null; }
    if (!r || !(r.width || r.height)) return null;
    next = [r.left + r.width / 2, r.top + r.height / 2];
    if (ap.value.length > 2) next.push(ap.value[2]);
    return next;
}

function _samePoint(a, b) {
    var i;
    var n = Math.min(a.length, b.length);
    for (i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > 0.05) return false;
    return true;
}

function _plantAnchor(layer, bend) {
    var next = _anchorTarget(layer);
    var cur;
    if (!next) return false;
    cur = layer.anchorPoint.value;
    if (_samePoint(cur, next)) return false;
    layer.anchorPoint.setValue(next);
    return true;
}

function _findRigComp() {
    var i;
    var item;
    var j;
    var layer;
    if (!app.project) return "";
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (!(item instanceof CompItem)) continue;
        for (j = 1; j <= item.numLayers; j++) {
            layer = item.layer(j);
            if (String(layer.comment || "").indexOf("slider-arc ") === 0) return item.name;
        }
    }
    return "";
}

function _noRig() {
    var where = _findRigComp();
    if (where) return '{"ok":true,"hasRig":false,"where":"' + _esc(where) + '"}';
    return '{"ok":true,"hasRig":false}';
}

function _applySat(comp, ctrl) {
    var amount = _read(ctrl, "Saturation", 0);
    var rigged = _rigged(comp, false);
    var i;
    var fx;
    var prop;
    var parade;
    var any = false;
    for (i = 0; i < rigged.length; i++) {
        if (_fx(rigged[i], "Slider Saturation")) any = true;
    }
    if (!amount && !any) return;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        fx = _fx(rigged[i], "Slider Saturation");
        if (fx && fx.matchName !== "ADBE Vibrance") {
            try { fx.remove(); } catch (eOld) {}
            fx = null;
        }
        if (!fx) {
            try { parade = rigged[i].property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
            if (!parade) continue;
            try { fx = parade.addProperty("ADBE Vibrance"); } catch (eAdd) { fx = null; }
            if (!fx) continue;
            try { fx.name = "Slider Saturation"; } catch (eName) {}
        }
        prop = _propByMatch(fx, "ADBE Vibrance-0002");
        if (!prop) continue;
        try { prop.expression = $.global.sliderSatExpr(ctrl.name, rigged.length); } catch (eExpr) {}
    }
}

function _applyBlur(comp, ctrl) {
    var amount = _read(ctrl, "Blur", 0);
    var rigged = _rigged(comp, false);
    var i;
    var fx;
    var prop;
    var edge;
    var parade;
    var any = false;
    for (i = 0; i < rigged.length; i++) {
        if (_fx(rigged[i], "Slider Blur")) any = true;
    }
    if (!amount && !any) return;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        fx = _fx(rigged[i], "Slider Blur");
        if (fx && fx.matchName !== "ADBE Gaussian Blur 2") {
            try { fx.remove(); } catch (eOld) {}
            fx = null;
        }
        if (!fx) {
            try { parade = rigged[i].property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
            if (!parade) continue;
            try { fx = parade.addProperty("ADBE Gaussian Blur 2"); } catch (eAdd) { fx = null; }
            if (!fx) continue;
            try { fx.name = "Slider Blur"; } catch (eName) {}
        }
        edge = _propByMatch(fx, "ADBE Gaussian Blur 2-0003");
        try { if (edge && edge.numKeys < 1) edge.setValue(1); } catch (eEdge) {}
        prop = _propByMatch(fx, "ADBE Gaussian Blur 2-0001");
        if (!prop) continue;
        try { prop.expression = $.global.sliderBlurExpr(ctrl.name, rigged.length); } catch (eExpr) {}
    }
}

function _replant(comp, ctrl, bend) {
    var rigged = _rigged(comp, false);
    var i;
    var n = 0;
    if (!_fx(ctrl, "Lag")) _write(ctrl, "Lag", 0, comp.time);
    _ensureKnob(ctrl, "Bend", $.global.sliderBendId(bend), comp.time);
    _ensureKnob(ctrl, "Grow", 0, comp.time);
    _ensureKnob(ctrl, "Spread", 0, comp.time);
    _ensureKnob(ctrl, "Lift", 0, comp.time);
    _ensureKnob(ctrl, "Saturation", 0, comp.time);
    _ensureKnob(ctrl, "Blur", 0, comp.time);
    _ensureKnob(ctrl, "Z", 0, comp.time);
    _ensureKnob(ctrl, "Back", 0, comp.time);
    _ensureKnob(ctrl, "Turn X", 0, comp.time);
    _ensureKnob(ctrl, "Turn Y", 0, comp.time);
    _ensureKnob(ctrl, "Fade", 10, comp.time);
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        try {
            if (_plantAnchor(rigged[i], bend)) n++;
            _applyExprs(rigged[i], ctrl.name, bend, rigged.length);
        } catch (ePlant) {}
    }
    _removeFx(ctrl, "Count");
    try { _retargetGuide(comp, ctrl); } catch (eGuide) {}
    try { _applyLinks(comp, ctrl); } catch (eLinks) {}
    try { _applySat(comp, ctrl); } catch (eSat) {}
    try { _applyBlur(comp, ctrl); } catch (eBlur) {}
    return n;
}

function _bind(layer, ctrl, index, isNew, name, bend) {
    try {
        if (layer.locked) return false;
        if (_cycle(layer, ctrl)) return false;
        if (isNew) _remember(ctrl, layer);
        _plantAnchor(layer, bend);
        if (layer.parent !== ctrl) layer.parent = ctrl;
        try { layer.threeDLayer = _meta(ctrl).solid === true; } catch (eSolid) {}
        _write(layer, "Arc Index", index, layer.containingComp.time);
        if (isNew || !_fx(layer, "Arc Nudge")) _write(layer, "Arc Nudge", 0, layer.containingComp.time);
        _applyExprs(layer, name, bend);
        return true;
    } catch (e) {
        return false;
    }
}

function _rot(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Rotate Z");
}

function _turnProp(layer, axis) {
    var match = axis === "y" ? "ADBE Rotate Y" : "ADBE Rotate X";
    try { return layer.property("ADBE Transform Group").property(match); } catch (eTurn) { return null; }
}

function _applyTurn(layer, name, count) {
    var x;
    var y;
    var n = Math.round(count);
    if (!layer || layer.threeDLayer !== true) return;
    if (!(n >= 1)) n = 1;
    x = _turnProp(layer, "x");
    y = _turnProp(layer, "y");
    try { if (x) x.expression = $.global.sliderTurnExpr(name, n, "x"); } catch (eX) {}
    try { if (y) y.expression = $.global.sliderTurnExpr(name, n, "y"); } catch (eY) {}
}

function _plantTurn(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    _ensureKnob(ctrl, "Turn X", 0, comp.time);
    _ensureKnob(ctrl, "Turn Y", 0, comp.time);
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        _applyTurn(rigged[i], ctrl.name, rigged.length);
    }
}

function _isCompLayer(layer) {
    try { return !!(layer.source && (layer.source instanceof CompItem)); }
    catch (eComp) { return false; }
}

function _remap(layer) {
    try { return layer.property("ADBE Time Remapping"); }
    catch (eRemap) { return null; }
}

function _hasPlayStuff(comp) {
    var rigged = _rigged(comp, true);
    var i;
    var remap;
    var expr;
    for (i = 0; i < rigged.length; i++) {
        if (!_isCompLayer(rigged[i])) continue;
        remap = _remap(rigged[i]);
        expr = remap ? _expr(remap) : "";
        if (expr.indexOf("// slider-arc-play") === 0) return true;
        if (_findPoster(rigged[i])) return true;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).comment === "slider-arc-poster") return true;
    }
    return false;
}

function _playEnabled(comp, ctrl) {
    var meta;
    if (!ctrl) return false;
    meta = _meta(ctrl);
    if (meta.play === true) return true;
    if (meta.play === false) return false;
    if (_hasPlayStuff(comp)) {
        _saveMeta(ctrl, { play: true });
        return true;
    }
    _saveMeta(ctrl, { play: false });
    return false;
}

function _holdPlay(layer) {
    var remap;
    var expr;
    if (!_isCompLayer(layer)) {
        remap = _remap(layer);
        expr = remap ? _expr(remap) : "";
        if (expr.indexOf("// slider-arc-play") === 0 || expr.indexOf("// slider-arc-still") === 0) {
            try { remap.expression = ""; } catch (eClr) {}
        }
        _removePoster(layer);
        return;
    }
    try { if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true; } catch (eOn) {}
    remap = _remap(layer);
    if (remap) {
        try { remap.expression = "// slider-arc-still\n0"; } catch (eExpr) {}
    }
    _removePoster(layer);
}

function _applyPlay(layer, name, count) {
    var remap;
    var n = Math.round(count);
    if (!(n >= 1)) n = 1;
    if (!_isCompLayer(layer)) {
        _holdPlay(layer);
        return;
    }
    try { if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true; } catch (eOn) {}
    remap = _remap(layer);
    if (!remap) return;
    try { remap.expression = $.global.sliderPlayExpr(name, n); } catch (eExpr) {}
    _ensurePoster(layer, name, n);
}

function _plantPlay(comp, ctrl) {
    var rigged = _rigged(comp, false);
    _ensureKnob(ctrl, "Fade", 10, comp.time);
    var i;
    var n = rigged.length;
    if (!(n >= 1)) n = 1;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        _applyPlay(rigged[i], ctrl.name, n);
    }
}

function _plantStill(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        _holdPlay(rigged[i]);
    }
    _purgePosters(comp);
}

function _setPlay(comp, ctrl, on) {
    _saveMeta(ctrl, { play: on === true });
    if (on === true) _plantPlay(comp, ctrl);
    else _plantStill(comp, ctrl);
}

function _playNeeds(comp, ctrl) {
    var rigged = _rigged(comp, false);
    var i;
    var remap;
    var expr = "";
    if (ctrl && !_playEnabled(comp, ctrl)) return false;
    for (i = 0; i < rigged.length; i++) {
        if (!_isCompLayer(rigged[i])) continue;
        remap = _remap(rigged[i]);
        expr = remap ? _expr(remap) : "";
        if (!remap || expr.indexOf("// slider-arc-play") !== 0 || expr.indexOf("play = play % dur;") < 0) return true;
        if (!_findPoster(rigged[i])) return true;
        if (_posterLookNeeds(_findPoster(rigged[i]))) return true;
    }
    return false;
}

function _stillNeeds(comp, ctrl) {
    var rigged;
    var i;
    var remap;
    var expr;
    if (ctrl && _playEnabled(comp, ctrl)) return false;
    rigged = _rigged(comp, false);
    for (i = 0; i < rigged.length; i++) {
        if (!_isCompLayer(rigged[i])) continue;
        if (_findPoster(rigged[i])) return true;
        try { if (!rigged[i].timeRemapEnabled) return true; } catch (eOn) { return true; }
        remap = _remap(rigged[i]);
        expr = remap ? _expr(remap) : "";
        if (expr.indexOf("// slider-arc-still") !== 0) return true;
    }
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).comment === "slider-arc-poster") return true;
    }
    return false;
}

function _findPoster(layer) {
    var comp = layer.containingComp;
    var i;
    var other;
    for (i = 1; i <= comp.numLayers; i++) {
        other = comp.layer(i);
        if (other.comment !== "slider-arc-poster") continue;
        try { if (other.parent === layer) return other; } catch (eParent) {}
    }
    return null;
}

function _removePoster(layer) {
    var comp = layer.containingComp;
    var i;
    var other;
    if (!comp) return;
    for (i = comp.numLayers; i >= 1; i--) {
        other = comp.layer(i);
        if (other.comment !== "slider-arc-poster") continue;
        try { if (other.parent !== layer) continue; } catch (eParent) { continue; }
        try { other.locked = false; } catch (eLock) {}
        try { other.parent = null; } catch (ePar) {}
        try { other.remove(); } catch (eRm) {}
    }
}

function _purgePosters(comp) {
    var i;
    var layer;
    for (i = comp.numLayers; i >= 1; i--) {
        layer = comp.layer(i);
        if (layer.comment !== "slider-arc-poster") continue;
        try { layer.locked = false; } catch (eLock) {}
        try { layer.parent = null; } catch (ePar) {}
        try { layer.remove(); } catch (eRm) {}
    }
}

function _stripPosterEffects(layer) {
    var parade = null;
    var i;
    var suppressed = false;
    try { app.beginSuppressDialogs(); suppressed = true; } catch (eSup) {}
    try { parade = layer.property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
    if (parade) {
        for (i = parade.numProperties; i >= 1; i--) {
            try { parade.property(i).remove(); } catch (eRm) {}
        }
    }
    _dropOutlineMask(layer);
    if (suppressed) { try { app.endSuppressDialogs(false); } catch (eEnd) {} }
}

function _ensurePoster(layer, name, count) {
    var poster = _findPoster(layer);
    var position;
    var scale;
    var opacity;
    var remap;
    var orient;
    if (!poster) {
        poster = layer.duplicate();
        try { poster.comment = "slider-arc-poster"; } catch (eNote) {}
        try { poster.name = layer.name + " poster"; } catch (eName) {}
        try { poster.moveBefore(layer); } catch (eMove) {}
    }
    try { poster.locked = false; } catch (eUnlock) {}
    _clearPosExpr(poster);
    try { _rot(poster).expression = ""; } catch (eRot) {}
    try { _scaleProp(poster).expression = ""; } catch (eScale) {}
    _clearTurn(poster);
    _stripPosterEffects(poster);
    try { poster.threeDLayer = layer.threeDLayer === true; } catch (eSolid) {}
    try { if (poster.parent !== layer) poster.parent = layer; } catch (ePar) {}
    try { poster.collapseTransformation = false; } catch (eCol) {}
    try { poster.audioEnabled = false; } catch (eAud) {}
    try { poster.shy = true; } catch (eShy) {}
    try {
        position = poster.property("ADBE Transform Group").property("ADBE Position");
        if (position.dimensionsSeparated) position.dimensionsSeparated = false;
        position.expression = "parent.anchorPoint";
    } catch (ePos) {}
    try { poster.property("ADBE Transform Group").property("ADBE Anchor Point").expression = "parent.anchorPoint"; } catch (eAnchor) {}
    try { _rot(poster).expression = "0"; } catch (eRot2) {}
    try {
        orient = poster.property("ADBE Transform Group").property("ADBE Orientation");
        if (orient) orient.expression = "[0,0,0]";
    } catch (eOri) {}
    try {
        var xr = _turnProp(poster, "x");
        var yr = _turnProp(poster, "y");
        if (xr) xr.expression = "0";
        if (yr) yr.expression = "0";
    } catch (eTurn) {}
    try {
        scale = _scaleProp(poster);
        scale.expression = "";
        if (scale.value.length > 2) scale.setValue([100, 100, 100]);
        else scale.setValue([100, 100]);
    } catch (eSet) {}
    try { if (!poster.timeRemapEnabled) poster.timeRemapEnabled = true; } catch (eOn) {}
    remap = _remap(poster);
    try { if (remap) remap.expression = "// slider-arc-poster\n0"; } catch (eMap) {}
    try {
        opacity = poster.property("ADBE Transform Group").property("ADBE Opacity");
        opacity.expression = $.global.sliderPosterExpr(name, count);
    } catch (eOp) {}
    _posterLook(poster, name, count);
}

function _posterLookNeeds(poster) {
    var sat = _fx(poster, "Slider Saturation");
    var blur = _fx(poster, "Slider Blur");
    var satProp;
    var blurProp;
    if (!sat || String(sat.matchName) !== "ADBE Vibrance") return true;
    if (!blur || String(blur.matchName) !== "ADBE Gaussian Blur 2") return true;
    satProp = _propByMatch(sat, "ADBE Vibrance-0002");
    blurProp = _propByMatch(blur, "ADBE Gaussian Blur 2-0001");
    if (!satProp || _expr(satProp).indexOf("parent.effect(\"Arc Index\")") < 0) return true;
    if (!blurProp || _expr(blurProp).indexOf("parent.effect(\"Arc Index\")") < 0) return true;
    return false;
}

function _posterLook(poster, name, count) {
    var parade = null;
    var sat = _fx(poster, "Slider Saturation");
    var blur = _fx(poster, "Slider Blur");
    var prop;
    var edge;
    try { parade = poster.property("ADBE Effect Parade"); } catch (eParade) { parade = null; }
    if (!parade) return;
    if (!sat || String(sat.matchName) !== "ADBE Vibrance") {
        try { if (sat) sat.remove(); } catch (eOld) {}
        try { sat = parade.addProperty("ADBE Vibrance"); } catch (eAdd) { sat = null; }
        try { if (sat) sat.name = "Slider Saturation"; } catch (eName) {}
    }
    if (sat) {
        prop = _propByMatch(sat, "ADBE Vibrance-0002");
        try { if (prop) prop.expression = $.global.sliderSatExpr(name, count, true); } catch (eSat) {}
    }
    if (!blur || String(blur.matchName) !== "ADBE Gaussian Blur 2") {
        try { if (blur) blur.remove(); } catch (eOldBlur) {}
        try { blur = parade.addProperty("ADBE Gaussian Blur 2"); } catch (eAddBlur) { blur = null; }
        try { if (blur) blur.name = "Slider Blur"; } catch (eBlurName) {}
    }
    if (!blur) return;
    edge = _propByMatch(blur, "ADBE Gaussian Blur 2-0003");
    try { if (edge && edge.numKeys < 1) edge.setValue(1); } catch (eEdge) {}
    prop = _propByMatch(blur, "ADBE Gaussian Blur 2-0001");
    try { if (prop) prop.expression = $.global.sliderBlurExpr(name, count, true); } catch (eBlur) {}
}

function _scaleProp(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Scale");
}

function _setSolid(comp, ctrl, on) {
    var rigged = _rigged(comp, false);
    var i;
    _saveMeta(ctrl, { solid: on === true });
    _ensureKnob(ctrl, "Z", 0, comp.time);
    _ensureKnob(ctrl, "Back", 0, comp.time);
    _ensureKnob(ctrl, "Turn X", 0, comp.time);
    _ensureKnob(ctrl, "Turn Y", 0, comp.time);
    for (i = 0; i < rigged.length; i++) {
        try { rigged[i].threeDLayer = on === true; } catch (eSolid) {}
    }
    _replant(comp, ctrl, $.global.sliderBendName(_bendIdOf(ctrl)));
}

function _applyExprs(layer, name, bend, count) {
    var g = $.global;
    var n = Math.round(count);
    var pos;
    if (!(n >= 1)) n = 1;
    pos = _pos(layer);
    if (pos.separated) {
        pos.x.expression = g.sliderPositionExpr(name, "x", bend, n);
        try { pos.x.expressionEnabled = true; } catch (eXOn) {}
        pos.y.expression = g.sliderPositionExpr(name, "y", bend, n);
        try { pos.y.expressionEnabled = true; } catch (eYOn) {}
        if (pos.z) {
            try { pos.z.expression = g.sliderPositionExpr(name, "z", bend, n); } catch (eZ) {}
            try { pos.z.expressionEnabled = true; } catch (eZOn) {}
        }
    } else {
        pos.pos.expression = g.sliderPositionExpr(name, "", bend, n);
        try { pos.pos.expressionEnabled = true; } catch (ePOn) {}
    }
    _rot(layer).expression = g.sliderRotationExpr(name, bend, n);
    try { _rot(layer).expressionEnabled = true; } catch (eROn) {}
    _applyTurn(layer, name, n);
    _scaleProp(layer).expression = g.sliderScaleExpr(name, n);
    try {
        if (layer.parent && _isControlComment(layer.parent.comment) && _meta(layer.parent).play === true) {
            _applyPlay(layer, name, n);
        } else {
            _holdPlay(layer);
        }
    } catch (ePlay) {
        _holdPlay(layer);
    }
    try {
        if (layer.parent && _isControlComment(layer.parent.comment)) _paintStroke(layer, layer.parent, n);
    } catch (eStroke) {}
}

function _layerStyles(layer) {
    var g = null;
    try { g = layer.property("ADBE Layer Styles"); } catch (e) { g = null; }
    return g;
}

function _findStyle(group, matchName) {
    var i;
    var p;
    if (!group) return null;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        try { if (p && p.matchName === matchName) return p; } catch (e) {}
    }
    return null;
}

function _strokeGroup(layer) {
    var g = _layerStyles(layer);
    var i;
    var p;
    if (!g) return null;
    for (i = 1; i <= g.numProperties; i++) {
        p = g.property(i);
        if (p && String(p.matchName) === "frameFX/enabled") return p;
    }
    return null;
}

function _clearStroke(layer) {
    var g = _layerStyles(layer);
    var fx = _strokeGroup(layer);
    var op = null;
    var i;
    var p;
    var any = false;
    if (!fx) return;
    op = _propByMatch(fx, "frameFX/opacity");
    try {
        if (!op || String(op.expression || "").indexOf("// slider-arc-stroke") !== 0) return;
    } catch (eMark) { return; }
    _setStyleExpr(fx, "frameFX/opacity", "");
    _setStyleExpr(fx, "frameFX/size", "");
    _setStyleExpr(fx, "frameFX/color", "");
    try { fx.enabled = false; } catch (eOff) {}
    if (!g) return;
    for (i = 1; i <= g.numProperties; i++) {
        p = g.property(i);
        try {
            if (p && p.enabled && String(p.matchName).indexOf("Blend") < 0) any = true;
        } catch (eAny) {}
    }
    if (!any) {
        try { g.enabled = false; } catch (eGroup) {}
    }
}

function _setStyleExpr(style, match, expr) {
    var p = _propByMatch(style, match);
    if (!p) return;
    try { p.expression = expr; } catch (e) {}
}

function _strokeCommand() {
    var id = 0;
    try { id = app.findMenuCommandId("Stroke"); } catch (eId) { id = 0; }
    if (!(id > 0)) id = 9008;
    return id;
}

function _armStroke(layer) {
    var fx = _strokeGroup(layer);
    var comp = layer.containingComp;
    var prev = [];
    var i;
    var on = false;
    if (!fx || !comp) return fx;
    try { on = fx.enabled === true; } catch (eOn) { on = false; }
    if (on) return fx;
    for (i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).selected) prev.push(comp.layer(i));
        comp.layer(i).selected = false;
    }
    layer.selected = true;
    try { app.executeCommand(_strokeCommand()); } catch (eCmd) {}
    for (i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    for (i = 0; i < prev.length; i++) {
        try { prev[i].selected = true; } catch (eSel) {}
    }
    return _strokeGroup(layer);
}

function _outlineMask(layer) {
    var parade = null;
    var i;
    var mask = null;
    try { parade = layer.property("ADBE Mask Parade"); } catch (e) { parade = null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        mask = parade.property(i);
        if (mask && mask.name === "Slider Outline") return mask;
    }
    try { mask = parade.addProperty("ADBE Mask Atom"); } catch (eAdd) { return null; }
    if (!mask) return null;
    try { mask.name = "Slider Outline"; } catch (eName) {}
    try { mask.maskMode = MaskMode.NONE; } catch (eMode) {}
    return mask;
}

function _dropOutlineMask(layer) {
    var parade = null;
    var i;
    var mask;
    try { parade = layer.property("ADBE Mask Parade"); } catch (e) { parade = null; }
    if (!parade) return;
    for (i = parade.numProperties; i >= 1; i--) {
        mask = parade.property(i);
        if (mask && mask.name === "Slider Outline") {
            try { mask.remove(); } catch (eRem) {}
        }
    }
}

function _ensureNamed(layer, name, matchName) {
    var fx = _fx(layer, name);
    if (fx && String(fx.matchName) !== matchName) {
        try { fx.remove(); } catch (eOld) {}
        fx = null;
    }
    if (!fx) {
        try { fx = layer.property("ADBE Effect Parade").addProperty(matchName); } catch (eAdd) { return null; }
        if (!fx) return null;
        try { fx.name = name; } catch (eName) {}
    }
    return fx;
}

function _dropOutlineChain(layer) {
    _removeFx(layer, "Slider Outline");
    _removeFx(layer, "Slider Outline Grow");
    _removeFx(layer, "Slider Outline Fill");
    _removeFx(layer, "Slider Outline Edge");
    _removeFx(layer, "Slider Outline Over");
    _removeFx(layer, "Slider Outline Glow");
    _dropOutlineMask(layer);
}

function _paintStroke(layer, ctrl, count) {
    var n = Math.round(count);
    var grow = null;
    var fill = null;
    var edge = null;
    var over = null;
    if (!(n >= 1)) n = 1;
    _clearStroke(layer);
    _dropOutlineChain(layer);
    if (!ctrl || _meta(ctrl).outline !== true) return;
    _ensureKnob(ctrl, "Outline", 8, layer.containingComp.time);
    _ensureKnob(ctrl, "Glow Radius", 40, layer.containingComp.time);
    _ensureKnob(ctrl, "Glow Exposure", 1, layer.containingComp.time);
    _ensureColor(ctrl, "Outline Color", [1, 1, 1, 1]);
    grow = _ensureNamed(layer, "Slider Outline Grow", "ADBE GROW BOUNDS");
    fill = _ensureNamed(layer, "Slider Outline Fill", "ADBE Fill");
    edge = _ensureNamed(layer, "Slider Outline Edge", "ADBE Simple Choker");
    over = _ensureNamed(layer, "Slider Outline Over", "CC Composite");
    if (!grow || !fill || !edge || !over) return;
    try { _fx(layer, "Slider Outline Grow").moveTo(1); } catch (eMove) {}
    try { _fx(layer, "Slider Outline Edge").moveTo(2); } catch (eMove2) {}
    try { _fx(layer, "Slider Outline Fill").moveTo(3); } catch (eMove3) {}
    try { _fx(layer, "Slider Outline Over").moveTo(4); } catch (eMove4) {}
    grow = _fx(layer, "Slider Outline Grow");
    fill = _fx(layer, "Slider Outline Fill");
    edge = _fx(layer, "Slider Outline Edge");
    over = _fx(layer, "Slider Outline Over");
    if (!grow || !fill || !edge || !over) return;
    _setStyleExpr(grow, "ADBE GROW BOUNDS-0001", $.global.sliderStrokeSizeExpr(ctrl.name));
    _setStyleExpr(fill, "ADBE Fill-0002", $.global.sliderStrokeColorExpr(ctrl.name));
    try {
        var baseColor = _propByMatch(fill, "ADBE Fill-0002");
        if (baseColor && baseColor.numKeys < 1) baseColor.setValue([1, 1, 1, 1]);
    } catch (eBase) {}
    _setStyleExpr(fill, "ADBE Fill-0005", $.global.sliderStrokeOpacityExpr(ctrl.name, n));
    _setStyleExpr(edge, "ADBE Simple Choker-0002", $.global.sliderStrokeSpreadExpr(ctrl.name));
    try {
        var mode = _propByMatch(over, "CC Composite-0002");
        var rgb = _propByMatch(over, "CC Composite-0003");
        if (mode && mode.numKeys < 1) mode.setValue(3);
        if (rgb && rgb.numKeys < 1) rgb.setValue(0);
    } catch (eOver) {}
    _ensureGlow(layer, ctrl, _meta(ctrl).glow === true, n);
}

function _glowNeedsRefresh(comp) {
    var rigged = _rigged(comp, false);
    var layer = rigged.length ? rigged[0] : null;
    var glow = layer ? _fx(layer, "Slider Outline Glow") : null;
    var over = layer ? _fx(layer, "Slider Outline Over") : null;
    var grow = layer ? _fx(layer, "Slider Outline Grow") : null;
    var radExpr = "";
    var amtExpr = "";
    var growExpr = "";
    if (!layer || !glow || String(glow.matchName) !== "PEDG2" || !over || glow.propertyIndex > over.propertyIndex) return true;
    try { radExpr = String(_propByMatch(glow, "PEDG2-0017").expression || ""); } catch (eRad) { radExpr = ""; }
    try { amtExpr = String(_propByMatch(glow, "PEDG2-0018").expression || ""); } catch (eAmt) { amtExpr = ""; }
    try { growExpr = String(_propByMatch(grow, "ADBE GROW BOUNDS-0001").expression || ""); } catch (eGrow) { growExpr = ""; }
    if (radExpr.indexOf("Glow Radius") < 0) return true;
    if (amtExpr.indexOf("Glow Exposure") < 0) return true;
    if (growExpr.indexOf("Glow Radius") < 0) return true;
    return false;
}

function _ensureGlow(layer, ctrl, on, count) {
    var over = _fx(layer, "Slider Outline Over");
    var grow = _fx(layer, "Slider Outline Grow");
    var glow = null;
    var thr = null;
    if (!over || !ctrl) return;
    _ensureKnob(ctrl, "Glow Radius", 40, layer.containingComp.time);
    _ensureKnob(ctrl, "Glow Exposure", 1, layer.containingComp.time);
    if (grow) _setStyleExpr(grow, "ADBE GROW BOUNDS-0001", $.global.sliderStrokeSizeExpr(ctrl.name));
    var suppressed = false;
    try { app.beginSuppressDialogs(); suppressed = true; } catch (eSup) {}
    try { glow = _ensureNamed(layer, "Slider Outline Glow", "PEDG2"); } catch (eGlow) { glow = null; }
    if (suppressed) { try { app.endSuppressDialogs(false); } catch (eEnd) {} }
    if (!glow) return;
    over = _fx(layer, "Slider Outline Over");
    if (!over) return;
    if (glow.propertyIndex !== over.propertyIndex - 1) {
        try { _fx(layer, "Slider Outline Glow").moveTo(over.propertyIndex); } catch (eMove) {}
        glow = _fx(layer, "Slider Outline Glow");
        over = _fx(layer, "Slider Outline Over");
        if (!glow || !over) return;
    }
    try { glow.enabled = on === true; } catch (eOn) {}
    _setStyleExpr(glow, "PEDG2-0017", $.global.sliderStrokeGlowExpr(ctrl.name, count));
    _setStyleExpr(glow, "PEDG2-0018", $.global.sliderStrokeGlowAmountExpr(ctrl.name, count));
    thr = _propByMatch(glow, "PEDG2-0020");
    try { if (thr && thr.numKeys < 1 && !thr.expression) thr.setValue(0); } catch (eThr) {}
}

function _setGlow(comp, ctrl, on) {
    var rigged = _rigged(comp, false);
    var i;
    _saveMeta(ctrl, { glow: on === true });
    if (_meta(ctrl).outline !== true) return;
    for (i = 0; i < rigged.length; i++) {
        try { _ensureGlow(rigged[i], ctrl, on === true, rigged.length); } catch (eGlow) {}
    }
}

function _setOutline(comp, ctrl, on) {
    _saveMeta(ctrl, { outline: on === true });
    _ensureKnob(ctrl, "Outline", 8, comp.time);
    _ensureColor(ctrl, "Outline Color", [1, 1, 1, 1]);
    _replant(comp, ctrl, $.global.sliderBendName(_bendIdOf(ctrl)));
}

function _colorProp(layer, name) {
    var fx = _fx(layer, name);
    var prop = null;
    if (!fx) {
        try {
            fx = layer.property("ADBE Effect Parade").addProperty("ADBE Color Control");
            try { fx.name = name; } catch (eName) {}
        } catch (eAdd) { return null; }
    }
    try { prop = fx.property("ADBE Color Control-0001"); } catch (eProp) { prop = null; }
    if (!prop) {
        try { prop = fx.property(1); } catch (e1) { prop = null; }
    }
    return prop;
}

function _ensureColor(layer, name, rgba) {
    var existed = !!_fx(layer, name);
    var prop = _colorProp(layer, name);
    if (!prop || existed) return prop;
    try { if (prop.numKeys < 1) prop.setValue(rgba); } catch (e) {}
    return prop;
}

function _writeColor(layer, name, rgba) {
    var prop = _colorProp(layer, name);
    if (!prop) return;
    try {
        if (prop.numKeys > 0) prop.setValueAtTime(layer.containingComp.time, rgba);
        else prop.setValue(rgba);
    } catch (e) {}
}

function _parseHex(text) {
    var s = String(text || "").replace("#", "");
    var n;
    if (s.length < 6) return [1, 1, 1, 1];
    n = parseInt(s.substring(0, 6), 16);
    if (isNaN(n)) return [1, 1, 1, 1];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
}

function _hexByte(x) {
    var n = Math.round(Math.max(0, Math.min(1, Number(x) || 0)) * 255);
    var s = n.toString(16);
    return s.length < 2 ? "0" + s : s;
}

function _hexColor(layer, name) {
    var prop = _fx(layer, name) ? _colorProp(layer, name) : null;
    var v = null;
    if (!prop) return "ffffff";
    try { v = prop.value; } catch (e) { return "ffffff"; }
    if (!v || v.length < 3) return "ffffff";
    return _hexByte(v[0]) + _hexByte(v[1]) + _hexByte(v[2]);
}

function _isControlComment(c) {
    c = String(c || "");
    return c.indexOf("slider-arc") === 0 && c.indexOf("slider-arc-guide") !== 0;
}

function _meta(ctrl) {
    var c = String(ctrl.comment || "");
    var data;
    if (c.indexOf("slider-arc ") !== 0) return { layers: [] };
    data = _parse(c.substring("slider-arc ".length));
    if (!data || typeof data !== "object") return { layers: [] };
    if (!(data.layers instanceof Array)) data.layers = [];
    return data;
}

function _saveMeta(ctrl, patch) {
    var data = _meta(ctrl);
    var k;
    for (k in patch) {
        if (patch.hasOwnProperty(k)) data[k] = patch[k];
    }
    ctrl.comment = "slider-arc " + _json(data);
}

function _loadSnaps(ctrl) {
    return _meta(ctrl).layers;
}

function _saveSnaps(ctrl, layers) {
    _saveMeta(ctrl, { layers: layers });
}

function _arcVersion(ctrl) {
    var meta;
    if (_fx(ctrl, "Arc Version")) return _read(ctrl, "Arc Version", 0);
    meta = _meta(ctrl);
    if (meta.version != null && meta.version !== "") return Number(meta.version) || 0;
    return 0;
}

function _markCurrent(ctrl) {
    _saveMeta(ctrl, { version: 2 });
    _removeFx(ctrl, "Arc Version");
}

function _bendIdOf(ctrl) {
    var meta;
    if (_fx(ctrl, "Bend")) return $.global.sliderBendId(_read(ctrl, "Bend", 0));
    meta = _meta(ctrl);
    if (meta.bend != null && meta.bend !== "") return $.global.sliderBendId(meta.bend);
    return 0;
}

function _setBend(ctrl, bend) {
    var id = $.global.sliderBendId(bend);
    var time = 0;
    try { time = ctrl.containingComp.time; } catch (eT) { time = 0; }
    _saveMeta(ctrl, { bend: id });
    _write(ctrl, "Bend", id, time);
}

function _findSnap(snaps, id) {
    var i;
    var want = Number(id);
    for (i = 0; i < snaps.length; i++) {
        if (snaps[i] && Number(snaps[i].id) === want) return snaps[i];
    }
    return null;
}

function _remember(ctrl, layer) {
    var snaps = _loadSnaps(ctrl);
    if (_findSnap(snaps, layer.id)) return;
    snaps.push(_capture(layer));
    _saveSnaps(ctrl, snaps);
}

function _capture(layer) {
    var pos = _pos(layer);
    var snap = {
        id: layer.id,
        parent: layer.parent ? layer.parent.id : 0,
        sep: !!pos.separated,
        anchor: _capProp(_anchor(layer)),
        rot: _capProp(_rot(layer)),
        scale: _capProp(_scaleProp(layer))
    };
    if (pos.separated) {
        snap.x = _capProp(pos.x);
        snap.y = _capProp(pos.y);
        if (pos.z) snap.z = _capProp(pos.z);
    } else {
        snap.pos = _capProp(pos.pos);
    }
    return snap;
}

function _anchor(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Anchor Point");
}

function _capProp(prop) {
    var o = { keys: [] };
    var i;
    var k;
    if (!prop) return null;
    try { o.expr = String(prop.expression || ""); } catch (e0) { o.expr = ""; }
    try { o.on = prop.expressionEnabled !== false; } catch (e1) { o.on = true; }
    if (prop.numKeys < 1) {
        o.v = _copyVal(prop.value);
        o.keys = [];
        return o;
    }
    for (i = 1; i <= prop.numKeys; i++) {
        k = { t: prop.keyTime(i), v: _copyVal(prop.keyValue(i)) };
        try { k.ii = _interpName(prop.keyInInterpolationType(i)); } catch (e2) { k.ii = "linear"; }
        try { k.oi = _interpName(prop.keyOutInterpolationType(i)); } catch (e3) { k.oi = "linear"; }
        k.ei = _capEase(prop, i, true);
        k.eo = _capEase(prop, i, false);
        try { k.sa = !!prop.keySpatialAutoBezier(i); } catch (e4) {}
        try { k.sc = !!prop.keySpatialContinuous(i); } catch (e5) {}
        try { k.ta = !!prop.keyTemporalAutoBezier(i); } catch (e6) {}
        try { k.tc = !!prop.keyTemporalContinuous(i); } catch (e7) {}
        try { k.rv = !!prop.keyRoving(i); } catch (e8) {}
        try {
            k.it = _copyVal(prop.keyInSpatialTangent(i));
            k.ot = _copyVal(prop.keyOutSpatialTangent(i));
        } catch (e9) {}
        o.keys.push(k);
    }
    return o;
}

function _capEase(prop, index, incoming) {
    var eases;
    var i;
    var a = [];
    try { eases = incoming ? prop.keyInTemporalEase(index) : prop.keyOutTemporalEase(index); }
    catch (e) { return a; }
    if (!eases) return a;
    for (i = 0; i < eases.length; i++) a.push([eases[i].speed, eases[i].influence]);
    return a;
}

function _copyVal(v) {
    var i;
    var a;
    if (v instanceof Array) {
        a = [];
        for (i = 0; i < v.length; i++) a.push(v[i]);
        return a;
    }
    return v;
}

function _interpName(t) {
    try {
        if (t === KeyframeInterpolationType.HOLD) return "hold";
        if (t === KeyframeInterpolationType.BEZIER) return "bezier";
    } catch (e) {}
    return "linear";
}

function _interpType(name) {
    if (name === "hold") return KeyframeInterpolationType.HOLD;
    if (name === "bezier") return KeyframeInterpolationType.BEZIER;
    return KeyframeInterpolationType.LINEAR;
}

function _layerById(comp, id) {
    var i;
    var want = Number(id);
    if (!want) return null;
    for (i = 1; i <= comp.numLayers; i++) {
        if (Number(comp.layer(i).id) === want) return comp.layer(i);
    }
    return null;
}

function _stripArc(layer, ctrl) {
    _clearPosExpr(layer);
    try { _rot(layer).expression = ""; } catch (eRot) {}
    try { _scaleProp(layer).expression = ""; } catch (eScale) {}
    if (ctrl && layer.parent === ctrl) {
        try { layer.parent = null; } catch (ePar) {}
    }
    _clearOwned(layer);
}

function _clearOwned(layer) {
    _clearStroke(layer);
    _dropOutlineChain(layer);
    _removeFx(layer, "Slider Saturation");
    _removeFx(layer, "Slider Blur");
    _removeFx(layer, "Arc Index");
    _removeFx(layer, "Arc Nudge");
    _clearTurn(layer);
    _clearPlay(layer);
    _removePoster(layer);
}

function _clearPlay(layer) {
    var remap = _remap(layer);
    var expr = remap ? _expr(remap) : "";
    if (remap && expr.indexOf("// slider-arc-play") === 0) {
        try { remap.expression = ""; } catch (ePlay) {}
        try { layer.timeRemapEnabled = false; } catch (eOff) {}
    }
}

function _clearPosExpr(layer) {
    var p = _pos(layer);
    if (p.separated) {
        try { p.x.expression = ""; } catch (e) {}
        try { p.y.expression = ""; } catch (e2) {}
        if (p.z) { try { p.z.expression = ""; } catch (e3) {} }
    } else {
        try { p.pos.expression = ""; } catch (e4) {}
    }
}

function _restore(layer, snap, comp, ctrl) {
    var parent = null;
    var pos;
    if (!snap) throw new Error("No original");
    if (snap.parent) {
        parent = _layerById(comp, snap.parent);
        if (!parent || parent === layer || parent === ctrl) throw new Error("Original parent is missing.");
    }
    _clearPosExpr(layer);
    try { _rot(layer).expression = ""; } catch (e) {}
    try { _scaleProp(layer).expression = ""; } catch (e2) {}
    layer.parent = parent;
    pos = layer.property("ADBE Transform Group").property("ADBE Position");
    if (!!pos.dimensionsSeparated !== !!snap.sep) pos.dimensionsSeparated = !!snap.sep;
    _putProp(_anchor(layer), snap.anchor);
    if (snap.sep) {
        _putProp(layer.property("ADBE Transform Group").property("ADBE Position_0"), snap.x);
        _putProp(layer.property("ADBE Transform Group").property("ADBE Position_1"), snap.y);
        if (snap.z) _putProp(layer.property("ADBE Transform Group").property("ADBE Position_2"), snap.z);
    } else {
        _putProp(layer.position, snap.pos);
    }
    _putProp(_rot(layer), snap.rot);
    _putProp(_scaleProp(layer), snap.scale);
}

function _putProp(prop, snap) {
    var i;
    var k;
    var easeIn;
    var easeOut;
    if (!prop || !snap) return;
    try { prop.expression = ""; } catch (e0) {}
    while (prop.numKeys > 0) prop.removeKey(1);
    if (snap.keys && snap.keys.length) {
        for (i = 0; i < snap.keys.length; i++) {
            k = snap.keys[i];
            prop.setValueAtTime(k.t, _asValue(prop, k.v));
        }
        for (i = 0; i < snap.keys.length; i++) {
            k = snap.keys[i];
            try { prop.setInterpolationTypeAtKey(i + 1, _interpType(k.ii), _interpType(k.oi)); } catch (e1) {}
            try { if (k.sa != null) prop.setSpatialAutoBezierAtKey(i + 1, false); } catch (e2) {}
            try { if (k.ta != null) prop.setTemporalAutoBezierAtKey(i + 1, false); } catch (e3) {}
            easeIn = _makeEase(k.ei);
            easeOut = _makeEase(k.eo);
            if (easeIn && easeOut) {
                try { prop.setTemporalEaseAtKey(i + 1, easeIn, easeOut); } catch (e4) {}
            }
            if (k.it && k.ot) {
                try { prop.setSpatialTangentsAtKey(i + 1, k.it, k.ot); } catch (e5) {}
            }
            try { if (k.sc != null) prop.setSpatialContinuousAtKey(i + 1, !!k.sc); } catch (e6) {}
            try { if (k.sa === true) prop.setSpatialAutoBezierAtKey(i + 1, true); } catch (e7) {}
            try { if (k.tc != null) prop.setTemporalContinuousAtKey(i + 1, !!k.tc); } catch (e8) {}
            try { if (k.ta === true) prop.setTemporalAutoBezierAtKey(i + 1, true); } catch (e9) {}
            try { if (k.rv != null) prop.setRovingAtKey(i + 1, !!k.rv); } catch (e10) {}
        }
    } else {
        prop.setValue(_asValue(prop, snap.v));
    }
    if (snap.expr) {
        prop.expression = snap.expr;
        try { prop.expressionEnabled = snap.on !== false; } catch (e11) {}
    }
}

function _makeEase(list) {
    var i;
    var out = [];
    var inf;
    if (!list || !list.length) return null;
    for (i = 0; i < list.length; i++) {
        inf = list[i][1];
        if (!(inf >= 0.1)) inf = 0.1;
        if (inf > 100) inf = 100;
        out.push(new KeyframeEase(list[i][0], inf));
    }
    return out;
}

function _asValue(prop, v) {
    var kind;
    if (!(v instanceof Array)) return v;
    try { kind = prop.propertyValueType; } catch (e) { kind = null; }
    if (kind === PropertyValueType.OneD) return v.length ? v[0] : 0;
    if ((kind === PropertyValueType.TwoD || kind === PropertyValueType.TwoD_SPATIAL) && v.length > 2) return [v[0], v[1]];
    if ((kind === PropertyValueType.ThreeD || kind === PropertyValueType.ThreeD_SPATIAL) && v.length < 3) return [v[0] || 0, v[1] || 0, 0];
    return v;
}

function _linkList(ctrl) {
    var links = _meta(ctrl).links;
    var out = [];
    var i;
    var link;
    if (!(links instanceof Array)) return out;
    for (i = 0; i < links.length; i++) {
        link = links[i];
        if (!link || !link.name) continue;
        out.push({ name: String(link.name), prop: String(link.prop || ""), mode: link.mode === "sides" ? "sides" : "center" });
    }
    return out;
}

function _effectOf(prop) {
    var p = prop;
    var guard = 0;
    while (p && guard < 12) {
        if (p.parentProperty && p.parentProperty.matchName === "ADBE Effect Parade") return p;
        p = p.parentProperty;
        guard++;
    }
    return null;
}

function _isOneD(prop) {
    return !!(prop && prop.propertyType === PropertyType.PROPERTY && prop.propertyValueType === PropertyValueType.OneD && prop.canSetExpression);
}

function _scoreProp(prop) {
    var n = String(prop.name || "").toLowerCase();
    var m = String(prop.matchName || "");
    if (m === "ADBE Glo2-0004" || m === "PEDG2-0018") return 100;
    if (m === "PEDG2-0017") return 85;
    if (m === "ADBE Drop Shadow-0002") return 90;
    if (m === "ADBE Gaussian Blur 2-0001") return 90;
    if (n.indexOf("intensity") >= 0 || n.indexOf("интенсив") >= 0) return 80;
    if (n.indexOf("opacity") >= 0 || n.indexOf("непрозрач") >= 0) return 70;
    if (n.indexOf("amount") >= 0 || n.indexOf("количеств") >= 0) return 60;
    if (n.indexOf("blurriness") >= 0 || n.indexOf("размыт") >= 0) return 55;
    return 0;
}

function _walkOneD(group, visit) {
    var i;
    var p;
    if (!group || group.propertyType === PropertyType.PROPERTY) return;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        if (!p) continue;
        if (p.propertyType === PropertyType.PROPERTY) {
            if (_isOneD(p)) visit(p);
        } else _walkOneD(p, visit);
    }
}

function _strengthProp(effect) {
    var best = null;
    var score = 0;
    var only = null;
    var count = 0;
    _walkOneD(effect, function (prop) {
        var s = _scoreProp(prop);
        count++;
        only = prop;
        if (s > score) {
            score = s;
            best = prop;
        }
    });
    if (best) return best;
    if (count === 1) return only;
    return null;
}

function _propByMatch(group, matchName) {
    var i;
    var p;
    var found;
    if (!group || !matchName || group.propertyType === PropertyType.PROPERTY) return null;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        if (!p) continue;
        if (p.matchName === matchName) return p;
        if (p.propertyType !== PropertyType.PROPERTY) {
            found = _propByMatch(p, matchName);
            if (found) return found;
        }
    }
    return null;
}

function _propByName(group, name) {
    var i;
    var p;
    var found;
    if (!group || !name || group.propertyType === PropertyType.PROPERTY) return null;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        if (!p) continue;
        if (p.name === name) return p;
        if (p.propertyType !== PropertyType.PROPERTY) {
            found = _propByName(p, name);
            if (found) return found;
        }
    }
    return null;
}

function _rawValue(prop) {
    var expr = "";
    var value = null;
    try { expr = prop.expression || ""; } catch (eExpr) { expr = ""; }
    if (expr) {
        try { prop.expression = ""; } catch (eOff) {}
        try { value = prop.value; } catch (eVal) { value = null; }
        try { prop.expression = expr; } catch (eOn) {}
        return value;
    }
    try { return prop.value; } catch (ePlain) { return null; }
}

function _copyEffectValues(src, dst) {
    var i;
    var p;
    var q;
    var value;
    if (!src || !dst) return;
    try { dst.enabled = src.enabled; } catch (eEn) {}
    if (src.propertyType === PropertyType.PROPERTY) {
        if (src.canSetValue === false) return;
        value = _rawValue(src);
        if (value === null || value === undefined) return;
        try { dst.setValue(value); } catch (eSet) {}
        return;
    }
    for (i = 1; i <= src.numProperties; i++) {
        p = null;
        q = null;
        try { p = src.property(i); } catch (eProp) { p = null; }
        if (!p) continue;
        try { q = dst.property(p.matchName); } catch (eMatch) { q = null; }
        if (!q) {
            try { q = dst.property(p.name); } catch (eName) { q = null; }
        }
        if (q) {
            try { _copyEffectValues(p, q); } catch (eCopy) {}
        }
    }
}

function _addEffect(layer, donor) {
    var parade = layer.property("ADBE Effect Parade");
    var fx = null;
    if (!parade || !donor) return null;
    try { fx = parade.addProperty(donor.matchName); } catch (eAdd) { fx = null; }
    if (!fx) return null;
    try { fx.name = donor.name; } catch (eName) {}
    _copyEffectValues(donor, fx);
    return fx;
}

function _linkedProp(effect, link) {
    return _propByMatch(effect, link.propMatch) || _propByName(effect, link.prop);
}

function _gateProp(effect) {
    return _propByMatch(effect, "ADBE Effect Mask Opacity");
}

function _setCenterExpr(effect, link, ctrlName, count) {
    var gate = _gateProp(effect);
    var prop = gate || _linkedProp(effect, link);
    var expr = "";
    var err = "";
    if (!prop) return "Couldn't find a slider for " + link.name + ".";
    if (gate) _clearCenterExpr(effect, link);
    try {
        prop.expression = $.global.sliderCenterExpr(ctrlName, count, link.mode === "sides" ? "sides" : "center");
    } catch (eSet) {
        return "This effect can't fade. For Glow, select Glow Intensity.";
    }
    try { expr = prop.expression || ""; } catch (eExpr) { expr = ""; }
    if (expr.indexOf("// slider-arc-fx") !== 0) return "This effect can't fade. For Glow, select Glow Intensity.";
    try { err = prop.expressionError || ""; } catch (eErr) { err = ""; }
    if (err) {
        try { prop.expression = ""; } catch (eOff) {}
        return err;
    }
    return "";
}

function _clearCenterExpr(effect, link) {
    var prop = _linkedProp(effect, link);
    var expr = "";
    if (!prop) return;
    try { expr = prop.expression || ""; } catch (eExpr) { expr = ""; }
    if (expr.indexOf("// slider-arc-fx") === 0) {
        try { prop.expression = ""; } catch (eOff) {}
    }
}

function _effectLayer(effect) {
    var parade;
    try { parade = effect.parentProperty; } catch (eP) { return null; }
    try { return parade.parentProperty; } catch (eL) { return null; }
}

function _installLink(comp, ctrl, link, donor) {
    var rigged = _rigged(comp, false);
    var donorLayer = null;
    var added = [];
    var i;
    var fx;
    var existed;
    var err = "";
    if (!donor) {
        for (i = 0; i < rigged.length && !donor; i++) {
            if (_fx(rigged[i], link.name)) donor = _fx(rigged[i], link.name);
        }
    }
    if (!donor) return "Select an effect on a slide.";
    donorLayer = _effectLayer(donor);
    for (i = 0; i < rigged.length; i++) {
        if (rigged[i].locked) continue;
        existed = !!_fx(rigged[i], link.name);
        fx = existed ? _fx(rigged[i], link.name) : null;
        if (!fx) {
            fx = _addEffect(rigged[i], donor);
            if (fx) added.push(rigged[i]);
        } else if (rigged[i] !== donorLayer) {
            try { _copyEffectValues(donor, fx); } catch (eCopy) {}
        }
        if (!fx) continue;
        err = _setCenterExpr(fx, link, ctrl.name, rigged.length);
        if (err) break;
    }
    if (err) {
        for (i = 0; i < added.length; i++) {
            fx = _fx(added[i], link.name);
            if (fx) { try { fx.remove(); } catch (eRm) {} }
        }
        for (i = 0; i < rigged.length; i++) {
            fx = _fx(rigged[i], link.name);
            if (fx) _clearCenterExpr(fx, link);
        }
        return err;
    }
    return "";
}

function _applyLinks(comp, ctrl) {
    var links = _meta(ctrl).links;
    var i;
    if (!(links instanceof Array)) return;
    for (i = 0; i < links.length; i++) {
        if (links[i] && links[i].name) _installLink(comp, ctrl, links[i]);
    }
}

function _pickLink(comp) {
    var layers = _selected(comp);
    var i;
    var j;
    var props;
    var prop;
    var effect;
    var chosen = null;
    var fallback = null;
    var sawLayer = false;
    for (i = 0; i < layers.length; i++) {
        if (!_isRigged(layers[i])) continue;
        sawLayer = true;
        props = [];
        try { props = layers[i].selectedProperties || []; } catch (eSel) { props = []; }
        for (j = 0; j < props.length; j++) {
            prop = props[j];
            effect = _effectOf(prop);
            if (!effect) continue;
            if (effect.name === "Arc Index" || effect.name === "Arc Nudge") continue;
            if (_isOneD(prop)) chosen = { effect: effect, prop: prop };
            else if (!fallback) fallback = { effect: effect, prop: null };
        }
    }
    if (!chosen && fallback) {
        chosen = fallback;
        chosen.prop = _strengthProp(chosen.effect);
        if (!chosen.prop) return { error: "Select the slider inside the effect that should fade. For Glow, select Glow Intensity." };
    }
    if (!chosen && sawLayer) return { error: "Select the effect itself, or the slider inside it. For Glow, select Glow or Glow Intensity." };
    return chosen;
}

function _linkLabel(link) {
    if (!link || !link.prop || link.prop === link.name) return link && link.name ? link.name : "Effect";
    if (String(link.prop).indexOf(String(link.name)) >= 0) return String(link.prop);
    return String(link.name) + " · " + String(link.prop);
}

function sliderLink(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        if (!ctrl) return _fail("Create the circle first.");
        var picked = _pickLink(comp);
        var meta;
        var links;
        var link;
        var i;
        var same;
        if (!picked) return _fail("Select an effect on a slide.");
        if (picked.error) return _fail(picked.error);
        link = {
            name: String(picked.effect.name),
            match: String(picked.effect.matchName),
            prop: String(picked.prop.name),
            propMatch: String(picked.prop.matchName || ""),
            mode: req.mode === "sides" ? "sides" : "center"
        };
        meta = _meta(ctrl);
        links = meta.links instanceof Array ? meta.links : [];
        same = false;
        for (i = 0; i < links.length; i++) {
            if (links[i] && links[i].name === link.name && links[i].prop === link.prop) {
                links[i].mode = link.mode;
                same = true;
            }
        }
        if (!same) links.push(link);
        app.beginUndoGroup("Slider");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        var installed = _installLink(comp, ctrl, link, picked.effect);
        if (installed) return _fail(installed);
        _saveMeta(ctrl, { links: links });
        return '{"ok":true,"name":' + _jsonStr(_linkLabel(link)) + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (eEndS) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function sliderUnlink(spec) {
    var grouped = false;
    try {
        var req = _parse(spec) || {};
        if (!app.project) return _fail("Open a project.");
        _load(req.ext);
        var comp = _comp();
        if (!comp) return _fail("Open a composition.");
        var ctrl = _findControl(comp);
        var meta;
        var links;
        var next = [];
        var keep = [];
        var i;
        var link;
        var rigged;
        var fx;
        if (!ctrl) return _fail("Create the circle first.");
        meta = _meta(ctrl);
        links = meta.links instanceof Array ? meta.links : [];
        for (i = 0; i < links.length; i++) {
            link = links[i];
            if (link && link.name === req.name && String(link.prop || "") === String(req.prop || "")) continue;
            next.push(link);
            if (link && link.name === req.name) keep.push(link);
        }
        app.beginUndoGroup("Slider");
        grouped = true;
        rigged = _rigged(comp, false);
        for (i = 0; i < rigged.length; i++) {
            fx = _fx(rigged[i], req.name);
            if (!fx) continue;
            if (keep.length) _clearCenterExpr(fx, { prop: req.prop, propMatch: "" });
            else {
                try { fx.remove(); } catch (eRm) {}
            }
        }
        for (i = 0; i < keep.length; i++) _installLink(comp, ctrl, keep[i]);
        _saveMeta(ctrl, { links: next });
        return '{"ok":true,"name":' + _jsonStr(_linkLabel({ name: req.name, prop: req.prop })) + "}";
    } catch (e) {
        return _fail(e);
    } finally {
        if (grouped) { try { app.endUndoGroup(); } catch (eEnd) {} }
    }
}

function _json(v) {
    var i;
    var k;
    var parts;
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "string") return _jsonStr(v);
    if (v instanceof Array) {
        parts = [];
        for (i = 0; i < v.length; i++) parts.push(_json(v[i]));
        return "[" + parts.join(",") + "]";
    }
    parts = [];
    for (k in v) {
        if (!v.hasOwnProperty(k) || v[k] === undefined) continue;
        parts.push(_jsonStr(k) + ":" + _json(v[k]));
    }
    return "{" + parts.join(",") + "}";
}

function _jsonStr(s) {
    return "\"" + String(s)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, "\\\"")
        .replace(/\r/g, "\\r")
        .replace(/\n/g, "\\n")
        .replace(/\t/g, "\\t") + "\"";
}

function _centerControl(ctrl, comp) {
    var point = [comp.width / 2, comp.height / 2];
    var group = null;
    var pos = null;
    var cur;
    var next;
    if (ctrl.parent) {
        try { point = ctrl.parent.fromComp(point); } catch (eFrom) {}
    }
    try { group = ctrl.property("ADBE Transform Group"); } catch (eG) { group = null; }
    if (!group) return;
    try { pos = group.property("ADBE Position"); } catch (eP) { pos = null; }
    if (!pos) return;
    if (pos.dimensionsSeparated) {
        _setNumber(group.property("ADBE Position_0"), point[0], comp.time);
        _setNumber(group.property("ADBE Position_1"), point[1], comp.time);
        return;
    }
    cur = pos.value;
    next = [point[0], point[1]];
    if (cur && cur.length > 2) next.push(cur[2]);
    if (pos.numKeys > 0) pos.setValueAtTime(comp.time, next);
    else pos.setValue(next);
}

function _setNumber(prop, value, time) {
    if (!prop) return;
    if (prop.numKeys > 0) prop.setValueAtTime(time, value);
    else prop.setValue(value);
}

function _keyRun(comp, ctrl, fromScroll, toScroll, hold, move) {
    var prop = _knob(_fx(ctrl, "Scroll"));
    var fps = comp.frameRate;
    var dir;
    var startT;
    var endT;
    var t;
    var departT;
    var arriveT;
    var value;
    var steps;
    var hadKeys;
    var next;
    if (!prop) return;
    fromScroll = Math.round(fromScroll);
    toScroll = Math.round(toScroll);
    if (toScroll === fromScroll) return;
    if (!(fps > 0)) fps = 30;
    hold = Math.round(hold);
    move = Math.round(move);
    if (hold < 0) hold = 0;
    if (!(move >= 1)) move = 30;
    dir = toScroll > fromScroll ? 1 : -1;
    steps = Math.abs(toScroll - fromScroll);
    startT = comp.time;
    endT = startT + steps * (hold + move) / fps;
    _clearKeysBetween(prop, startT, endT);
    hadKeys = _keyBefore(prop, startT);
    prop.setValueAtTime(startT, fromScroll);
    t = startT;
    value = fromScroll;
    while (value !== toScroll) {
        next = value + dir;
        departT = t + (hold > 0 ? hold / fps : 0);
        arriveT = departT + move / fps;
        if (hold > 0) prop.setValueAtTime(departT, value);
        prop.setValueAtTime(arriveT, next);
        t = arriveT;
        value = next;
    }
    if (hold > 0) _easeKey(prop, _keyNear(prop, startT), hadKeys, false);
    else _easeKey(prop, _keyNear(prop, startT), hadKeys, true);
    t = startT;
    value = fromScroll;
    while (value !== toScroll) {
        next = value + dir;
        departT = t + (hold > 0 ? hold / fps : 0);
        arriveT = departT + move / fps;
        if (hold > 0) {
            _easeKey(prop, _keyNear(prop, departT), false, true);
            _easeKey(prop, _keyNear(prop, arriveT), true, false);
        } else {
            _easeKey(prop, _keyNear(prop, arriveT), true, next !== toScroll);
        }
        t = arriveT;
        value = next;
    }
    if (endT > comp.duration) comp.duration = endT + 1 / fps;
    comp.time = endT;
}

function _clearKeysBetween(prop, fromT, toT) {
    var i;
    var t;
    for (i = prop.numKeys; i >= 1; i--) {
        t = prop.keyTime(i);
        if (t > fromT + 0.0005 && t < toT - 0.0005) prop.removeKey(i);
    }
}

function _keyBefore(prop, time) {
    var i;
    for (i = 1; i <= prop.numKeys; i++) {
        if (prop.keyTime(i) < time - 0.0005) return true;
    }
    return false;
}

function _keyNear(prop, time) {
    var i;
    var best = 0;
    var gap = 1e9;
    var d;
    for (i = 1; i <= prop.numKeys; i++) {
        d = Math.abs(prop.keyTime(i) - time);
        if (d < gap) {
            gap = d;
            best = i;
        }
    }
    return best;
}

function _easeKey(prop, index, inn, out) {
    var easeIn;
    var easeOut;
    var soft = 70;
    if (!index) return;
    if (inn !== false) inn = true;
    if (out !== false) out = true;
    try {
        easeIn = new KeyframeEase(0, inn ? soft : 0.1);
        easeOut = new KeyframeEase(0, out ? soft : 0.1);
        prop.setInterpolationTypeAtKey(
            index,
            inn ? KeyframeInterpolationType.BEZIER : KeyframeInterpolationType.LINEAR,
            out ? KeyframeInterpolationType.BEZIER : KeyframeInterpolationType.LINEAR
        );
        try { prop.setTemporalAutoBezierAtKey(index, false); } catch (eAuto) {}
        prop.setTemporalEaseAtKey(index, [easeIn], [easeOut]);
        if (inn && out) {
            try { prop.setTemporalContinuousAtKey(index, true); } catch (eCont) {}
        }
    } catch (eEase) {}
}

function _vectors(group) {
    var direct = null;
    if (!group) return null;
    try { direct = group.property("ADBE Root Vectors Group"); } catch (e) { direct = null; }
    if (direct) return direct;
    try { direct = group.property("ADBE Vectors Group"); } catch (e2) { direct = null; }
    if (direct) return direct;
    try { direct = group.property("Contents"); } catch (e3) { direct = null; }
    return direct;
}

function _guideSize(guide) {
    var contents = _vectors(guide);
    var i;
    var j;
    var grp;
    var inner;
    var item;
    if (!contents) return null;
    for (i = 1; i <= contents.numProperties; i++) {
        grp = contents.property(i);
        inner = _vectors(grp);
        if (!inner) continue;
        for (j = 1; j <= inner.numProperties; j++) {
            item = inner.property(j);
            if (item.matchName === "ADBE Vector Shape - Ellipse") return item.property("ADBE Vector Ellipse Size");
        }
    }
    return null;
}

function _ensureGuide(comp, ctrl) {
    var guide = _findGuide(comp);
    var contents;
    var grp;
    var stroke;
    var size;
    var pos;
    if (guide && guide.locked) return guide;
    if (!guide) {
        guide = comp.layers.addShape();
        guide.name = "Slider Guide";
        guide.comment = "slider-arc-guide";
        guide.guideLayer = true;
        guide.enabled = false;
        contents = _vectors(guide);
        if (!contents) return guide;
        grp = contents.addProperty("ADBE Vector Group");
        grp.name = "Circle";
        var vecs = _vectors(grp);
        if (!vecs) return guide;
        vecs.addProperty("ADBE Vector Shape - Ellipse");
        stroke = vecs.addProperty("ADBE Vector Graphic - Stroke");
        try { stroke.property("ADBE Vector Stroke Color").setValue([1, 1, 1]); } catch (eC) {}
        try { stroke.property("ADBE Vector Stroke Width").setValue(2); } catch (eW) {}
        try { guide.property("ADBE Transform Group").property("ADBE Opacity").setValue(45); } catch (eO) {}
        try { guide.moveToEnd(); } catch (eM) {}
    }
    if (guide.parent !== ctrl) {
        try { guide.parent = ctrl; } catch (ePar) {}
    }
    _retargetGuide(comp, ctrl);
    return guide;
}

function _retargetGuide(comp, ctrl) {
    var guide = _findGuide(comp);
    var tr = null;
    var pos = null;
    var size = null;
    if (!guide || guide.locked) return;
    try { tr = guide.property("ADBE Transform Group"); } catch (eTr) { tr = null; }
    if (!tr) return;
    try { pos = tr.property("ADBE Position"); } catch (ePos) { pos = null; }
    if (pos && pos.dimensionsSeparated) {
        var px = tr.property("ADBE Position_0");
        var py = tr.property("ADBE Position_1");
        if (px) px.expression = $.global.sliderGuidePosExpr(ctrl.name, "x", _bendIdOf(ctrl));
        if (py) py.expression = $.global.sliderGuidePosExpr(ctrl.name, "y", _bendIdOf(ctrl));
    } else if (pos) {
        pos.expression = $.global.sliderGuidePosExpr(ctrl.name, "", _bendIdOf(ctrl));
    }
    size = _guideSize(guide);
    if (size) size.expression = $.global.sliderGuideExpr(ctrl.name);
    return guide;
}
