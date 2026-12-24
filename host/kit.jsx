/* ZwissKnife — composition tools: guides, duplicate, effects, export, screenshot, trim. */

var _KIT_HOST = "";
try {
    if (typeof $ !== "undefined" && $.fileName) _KIT_HOST = new File($.fileName).parent.fsName;
} catch (eKitHost) { _KIT_HOST = ""; }

var _KIT_TRIM_ID = "ZKSwissTrimCtrl";

function _kitEnc(s) {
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

function _kitMsg(e) {
    if (!e) return "Failed";
    try { if (e.message) return String(e.message); } catch (e1) {}
    return String(e);
}

function _kitFail(msg) {
    return '{"ok":false,"error":' + _kitEnc(msg) + '}';
}

function _kitParse(raw) {
    if (raw == null || raw === "") return {};
    if (typeof raw === "object") return raw;
    try { return JSON.parse(String(raw)); } catch (e) { return {}; }
}

function _kitNum(v, fallback) {
    var n = parseFloat(v);
    return isNaN(n) ? fallback : n;
}

function _kitInt(v, fallback) {
    var n = parseInt(v, 10);
    return isNaN(n) ? fallback : n;
}

function _kitComp() {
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

function _kitRun(title, fn) {
    var grouped = false;
    try {
        if (!app.project) return _kitFail("Open a project");
        app.beginUndoGroup("ZwissKnife — " + title);
        grouped = true;
        var result = fn();
        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd) {}
        }
        return result;
    } catch (e) {
        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd2) {}
        }
        return _kitFail(_kitMsg(e));
    }
}

function _kitIsCamOrLight(layer) {
    try { if (layer instanceof CameraLayer) return true; } catch (eCam) {}
    try { if (layer.matchName === "ADBE Light Layer") return true; } catch (eLight) {}
    return false;
}

function _kitPropValue(prop) {
    if (!prop) return null;
    try { return prop.value; } catch (e) { return null; }
}

function _kitManualToComp(layer, xy) {
    var x = xy[0];
    var y = xy[1];
    var guard = 0;
    var tr, anc, pos, sc, rot, rad, c, s, dx, dy;
    while (layer && guard < 30) {
        guard++;
        tr = null;
        try { tr = layer.transform || layer.property("ADBE Transform Group"); } catch (eTr) { tr = null; }
        anc = _kitPropValue(tr && tr.anchorPoint) || [0, 0];
        pos = _kitPropValue(tr && tr.position) || [0, 0];
        sc = _kitPropValue(tr && tr.scale) || [100, 100];
        try { rot = tr && tr.rotation ? tr.rotation.value : 0; } catch (eRot) { rot = 0; }
        if (isNaN(rot)) rot = 0;
        rad = rot * Math.PI / 180;
        c = Math.cos(rad);
        s = Math.sin(rad);
        dx = (x - anc[0]) * ((sc[0] || 100) / 100);
        dy = (y - anc[1]) * ((sc.length > 1 ? sc[1] : 100) / 100);
        x = pos[0] + dx * c - dy * s;
        y = pos[1] + dx * s + dy * c;
        try { layer = layer.parent; } catch (eParent) { layer = null; }
    }
    return [x, y];
}

function _kitToComp(layer, pt, time) {
    var xy = [pt[0], pt[1]];
    var xyz = [pt[0], pt[1], pt.length > 2 ? pt[2] : 0];
    var out = null;
    // AE 2026 dropped layer.toComp. sourcePointToComp wants exactly two numbers.
    if (layer.sourcePointToComp) {
        try { out = layer.sourcePointToComp(xy); } catch (e1) { out = null; }
    }
    if ((!out || out.length < 2) && layer.toComp) {
        try { out = layer.toComp(xy, time); } catch (e2) { out = null; }
        if (!out || out.length < 2) {
            try { out = layer.toComp(xyz, time); } catch (e3) { out = null; }
        }
    }
    if (out && out.length >= 2) return out;
    return _kitManualToComp(layer, xy);
}

function _kitLerp(pct, a, b) {
    return a + ((b - a) * (pct / 100));
}

function _kitCorner(comp, layer, pct) {
    var rect, left, top, right, bottom, local;
    rect = layer.sourceRectAtTime(comp.time, false);
    left = rect.left;
    top = rect.top;
    right = left + rect.width;
    bottom = top + rect.height;
    local = [_kitLerp(pct[0], left, right), _kitLerp(pct[1], top, bottom)];
    return _kitToComp(layer, local, comp.time);
}

function _kitMinMax(values) {
    var min = values[0];
    var max = values[0];
    var minI = 0;
    var maxI = 0;
    var i;
    for (i = 1; i < values.length; i++) {
        if (values[i] < min) { min = values[i]; minI = i; }
        if (values[i] > max) { max = values[i]; maxI = i; }
    }
    return { min: min, max: max, minI: minI, maxI: maxI };
}

function _kitCorners(comp, layer) {
    var pts = [
        _kitCorner(comp, layer, [0, 0]),
        _kitCorner(comp, layer, [100, 0]),
        _kitCorner(comp, layer, [0, 100]),
        _kitCorner(comp, layer, [100, 100])
    ];
    var xs = [pts[0][0], pts[1][0], pts[2][0], pts[3][0]];
    var ys = [pts[0][1], pts[1][1], pts[2][1], pts[3][1]];
    var x = _kitMinMax(xs);
    var y = _kitMinMax(ys);
    return {
        left: pts[x.minI][0],
        right: pts[x.maxI][0],
        top: pts[y.minI][1],
        bottom: pts[y.maxI][1],
        center: _kitCorner(comp, layer, [50, 50])
    };
}

function _kitShowGuides() {
    try {
        if (app.activeViewer && app.activeViewer.views && app.activeViewer.views[0]) {
            app.activeViewer.views[0].options.guidesVisibility = true;
            app.activeViewer.views[0].options.guidesSnap = true;
        }
    } catch (e) {}
}

function _kitSelected(comp) {
    var out = [];
    var sel, i;
    try { sel = comp.selectedLayers; } catch (e) { sel = []; }
    if (!sel) return out;
    for (i = 0; i < sel.length; i++) out.push(sel[i]);
    return out;
}

function swissKitGuides(mode) {
    return _kitRun("Guides", function () {
        var comp = _kitComp();
        var layers = _kitSelected(comp);
        var i, layer, box, added = 0;
        mode = String(mode || "");

        if (mode === "clear") {
            if (!comp.guides || comp.guides.length === 0) throw new Error("There are no guides to clear");
            for (i = comp.guides.length - 1; i >= 0; i--) comp.removeGuide(i);
            return '{"ok":true,"message":"Cleared guides"}';
        }

        if (layers.length === 0) {
            if (mode === "around") {
                comp.addGuide(1, 0); comp.addGuide(1, comp.width);
                comp.addGuide(0, 0); comp.addGuide(0, comp.height);
                added = 4;
            } else if (mode === "left") { comp.addGuide(1, 0); added = 1; }
            else if (mode === "right") { comp.addGuide(1, comp.width); added = 1; }
            else if (mode === "top") { comp.addGuide(0, 0); added = 1; }
            else if (mode === "bottom") { comp.addGuide(0, comp.height); added = 1; }
            else if (mode === "center") { comp.addGuide(1, comp.width / 2); added = 1; }
            else if (mode === "middle") { comp.addGuide(0, comp.height / 2); added = 1; }
            else if (mode === "anchor") {
                comp.addGuide(1, comp.width / 2);
                comp.addGuide(0, comp.height / 2);
                added = 2;
            } else throw new Error("Unknown guide mode");
        } else {
            for (i = 0; i < layers.length; i++) {
                layer = layers[i];
                if (_kitIsCamOrLight(layer)) continue;
                if (mode === "anchor") {
                    var anc = layer.anchorPoint ? layer.anchorPoint.value : [0, 0];
                    var pos = _kitToComp(layer, anc, comp.time);
                    comp.addGuide(1, pos[0]);
                    comp.addGuide(0, pos[1]);
                    added += 2;
                    continue;
                }
                box = _kitCorners(comp, layer);
                if (mode === "around") {
                    comp.addGuide(1, box.left); comp.addGuide(1, box.right);
                    comp.addGuide(0, box.top); comp.addGuide(0, box.bottom);
                    added += 4;
                } else if (mode === "left") { comp.addGuide(1, box.left); added++; }
                else if (mode === "right") { comp.addGuide(1, box.right); added++; }
                else if (mode === "top") { comp.addGuide(0, box.top); added++; }
                else if (mode === "bottom") { comp.addGuide(0, box.bottom); added++; }
                else if (mode === "center") { comp.addGuide(1, box.center[0]); added++; }
                else if (mode === "middle") { comp.addGuide(0, box.center[1]); added++; }
                else throw new Error("Unknown guide mode");
            }
        }
        _kitShowGuides();
        return '{"ok":true,"message":' + _kitEnc("Added " + added + (added === 1 ? " guide" : " guides")) + "}";
    });
}

function _kitAddOffset(prop, delta, clampOpacity) {
    function bump(v) {
        var i, out;
        if (v instanceof Array) {
            out = [];
            for (i = 0; i < v.length; i++) out.push(v[i] + delta);
            return out;
        }
        v = v + delta;
        if (clampOpacity) v = Math.max(0, Math.min(100, v));
        return v;
    }
    var k;
    if (!prop) return;
    try {
        if (!prop.numKeys) prop.setValue(bump(prop.value));
        else {
            for (k = 1; k <= prop.numKeys; k++) prop.setValueAtKey(k, bump(prop.keyValue(k)));
        }
    } catch (e) {}
}

function _kitOffsetLayer(layer, spec, withOpacity) {
    var pos, x, y, z;
    if (spec.x || spec.y || spec.z) {
        try {
            pos = layer.transform.position;
            if (pos.dimensionsSeparated) {
                x = layer.transform.xPosition;
                y = layer.transform.yPosition;
                z = layer.transform.zPosition;
                if (spec.x) _kitAddOffset(x, spec.x, false);
                if (spec.y) _kitAddOffset(y, spec.y, false);
                if (spec.z && z) _kitAddOffset(z, spec.z, false);
            } else {
                if (!pos.numKeys) {
                    var v = pos.value;
                    pos.setValue([v[0] + spec.x, v[1] + spec.y, (v.length > 2 ? v[2] : 0) + spec.z]);
                } else {
                    var k, kv;
                    for (k = 1; k <= pos.numKeys; k++) {
                        kv = pos.keyValue(k);
                        pos.setValueAtKey(k, [kv[0] + spec.x, kv[1] + spec.y, (kv.length > 2 ? kv[2] : 0) + spec.z]);
                    }
                }
            }
        } catch (ePos) {}
    }
    if (spec.rotation) _kitAddOffset(layer.property("ADBE Transform Group").property("ADBE Rotate Z"), spec.rotation, false);
    if (spec.scale) _kitAddOffset(layer.property("ADBE Transform Group").property("ADBE Scale"), spec.scale, false);
    if (withOpacity && spec.opacity) _kitAddOffset(layer.property("ADBE Transform Group").property("ADBE Opacity"), spec.opacity, true);
    if (spec.time) {
        try { layer.startTime += spec.time; } catch (eT) {}
    }
}

function _kitMatteOf(layer) {
    try {
        if (layer.trackMatteLayer !== undefined) return layer.trackMatteLayer;
        if (layer.hasTrackMatte && layer.index > 1) return layer.containingComp.layer(layer.index - 1);
    } catch (e) {}
    return null;
}

function swissKitDuplicate(raw) {
    return _kitRun("Duplicate Layers", function () {
        var spec = _kitParse(raw);
        var comp = _kitComp();
        var selected = _kitSelected(comp);
        var count = Math.max(1, Math.min(1000, _kitInt(spec.count, 1)));
        var parenting = _kitInt(spec.parenting, 0);
        var above = spec.above === true || spec.above === 1 || spec.above === "1";
        var offsets = {
            x: _kitNum(spec.x, 0),
            y: _kitNum(spec.y, 0),
            z: _kitNum(spec.z, 0),
            rotation: _kitNum(spec.rotation, 0),
            scale: _kitNum(spec.scale, 0),
            opacity: _kitNum(spec.opacity, 0),
            time: 0
        };
        var frames = _kitNum(spec.frames, 0);
        var skip = {};
        var copies = [];
        var made = 0;
        var mattes = 0;
        var i, j, layer, matte, copy, matteCopy, src, parentOf, ride, matteType;

        if (!selected.length) throw new Error("Select some layers");
        offsets.time = comp.frameDuration * frames;

        for (i = 0; i < selected.length; i++) {
            matte = _kitMatteOf(selected[i]);
            if (!matte) continue;
            for (j = 0; j < selected.length; j++) {
                if (selected[j].index === matte.index) skip[i] = true;
            }
        }

        for (i = 0; i < selected.length; i++) {
            if (skip[i]) continue;
            src = selected[i];
            layer = selected[i];
            matte = _kitMatteOf(src);
            matteType = null;
            if (matte) {
                try { matteType = src.trackMatteType; } catch (eType) { matteType = null; }
            }
            for (j = 1; j <= count; j++) {
                matteCopy = null;
                if (matte) {
                    if (above) {
                        matteCopy = matte.duplicate();
                        copy = layer.duplicate();
                        copy.moveBefore(matte);
                    } else {
                        copy = layer.duplicate();
                        copy.moveAfter(layer);
                        matteCopy = matte.duplicate();
                        matteCopy.moveBefore(copy);
                    }
                    try {
                        layer.trackMatteType = matteType;
                        copy.trackMatteType = matteType;
                    } catch (eSet) {}
                    ride = false;
                    try { ride = matte.parent && matte.parent.index === layer.index; } catch (eRide) { ride = false; }
                    if (ride) {
                        try { matteCopy.setParentWithJump(copy); } catch (eJump) { ride = false; }
                    }
                    if (ride) {
                        if (offsets.time) matteCopy.startTime += offsets.time;
                    } else {
                        _kitOffsetLayer(matteCopy, offsets, false);
                    }
                    mattes++;
                } else {
                    copy = layer.duplicate();
                    if (above) copy.moveBefore(layer);
                    else {
                        var after = layer;
                        try {
                            if (layer.trackMatteLayer === undefined && layer.isTrackMatte && layer.index < comp.numLayers &&
                                comp.layer(layer.index + 1).index !== copy.index) {
                                after = comp.layer(layer.index + 1);
                            }
                        } catch (eUnder) { after = layer; }
                        copy.moveAfter(after);
                    }
                }
                _kitOffsetLayer(copy, offsets, true);
                parentOf = null;
                if (parenting === 1) parentOf = src;
                else if (parenting === 2) parentOf = layer;
                copies.push([copy, parentOf]);
                made++;
                layer = copy;
                if (matteCopy) matte = matteCopy;
            }
        }

        for (i = 0; i < copies.length; i++) {
            if (copies[i][1]) {
                try { copies[i][0].parent = copies[i][1]; } catch (ePar) {}
            }
            try { copies[i][0].selected = true; } catch (eSel) {}
        }
        return '{"ok":true,"message":' + _kitEnc("Made " + made + (made === 1 ? " copy" : " copies") + (mattes ? " + mattes" : "")) + ',"count":' + made + "}";
    });
}

function _kitWordChar(ch) {
    return /[A-Za-z0-9_]/.test(ch);
}

function _kitMatchName(text, search, matchCase, wholeWord) {
    text = String(text || "");
    search = String(search || "");
    if (!search) return true;
    var hay = matchCase ? text : text.toLowerCase();
    var needle = matchCase ? search : search.toLowerCase();
    var at = 0;
    var found;
    while (at <= hay.length - needle.length) {
        found = hay.indexOf(needle, at);
        if (found < 0) return false;
        if (!wholeWord) return true;
        var before = found === 0 || !_kitWordChar(text.charAt(found - 1));
        var after = found + needle.length >= text.length || !_kitWordChar(text.charAt(found + needle.length));
        if (before && after) return true;
        at = found + 1;
    }
    return false;
}

function _kitEffectMissing(effect) {
    var i, inst, match;
    try { match = String(effect.matchName || ""); } catch (e) { return true; }
    if (match.indexOf("Pseudo/") === 0) return false;
    try {
        if (!$.global.installedEffects) return false;
        for (i = 0; i < $.global.installedEffects.length; i++) {
            inst = $.global.installedEffects[i];
            if (match === inst.matchName) {
                if (String(inst.version || "").indexOf("0.0") === 0 && match.indexOf("ADBE") === -1) return true;
                return false;
            }
        }
        return true;
    } catch (e2) {
        return false;
    }
}

function _kitScanLayer(comp, layer, out) {
    var parade, i, fx, rec;
    try { parade = layer.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!parade) return;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { continue; }
        if (!fx) continue;
        rec = {
            compId: 0,
            layerIndex: layer.index,
            effectIndex: i,
            compName: "",
            layerName: "",
            effectName: "",
            matchName: "",
            enabled: true,
            missing: false,
            locked: false
        };
        try { rec.compId = comp.id; } catch (e1) {}
        try { rec.compName = comp.name; } catch (e2) {}
        try { rec.layerName = layer.name; } catch (e3) {}
        try { rec.effectName = fx.name; } catch (e4) {}
        try { rec.matchName = String(fx.matchName); } catch (e5) {}
        try { rec.enabled = fx.enabled === true; } catch (e6) {}
        try { rec.missing = _kitEffectMissing(fx); } catch (e7) {}
        try { rec.locked = layer.locked === true; } catch (e8) {}
        rec.key = rec.compId + ":" + rec.layerIndex + ":" + rec.effectIndex;
        out.push(rec);
    }
}

function _kitScanComp(comp, out) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) _kitScanLayer(comp, comp.layer(i), out);
}

function _kitFindRows(spec) {
    var scope = _kitInt(spec.scope, 1);
    var filter = _kitInt(spec.filter, 0);
    var search = String(spec.search || "");
    var matchCase = spec.matchCase === true || spec.matchCase === 1;
    var wholeWord = spec.wholeWord === true || spec.wholeWord === 1;
    var rows = [];
    var scanned = [];
    var i, j, comp, item, layer, rec, kept = [];

    if (scope === 0 || scope === 1) {
        comp = _kitComp();
        if (scope === 1) _kitScanComp(comp, scanned);
        else {
            var sel = _kitSelected(comp);
            if (!sel.length) throw new Error("Select layers in the timeline");
            for (i = 0; i < sel.length; i++) _kitScanLayer(comp, sel[i], scanned);
        }
    } else if (scope === 2) {
        var items = app.project.selection || [];
        for (i = 0; i < items.length; i++) {
            if (items[i] instanceof CompItem) _kitScanComp(items[i], scanned);
        }
    } else {
        for (i = 1; i <= app.project.numItems; i++) {
            item = app.project.item(i);
            if (item instanceof CompItem) _kitScanComp(item, scanned);
        }
    }

    for (i = 0; i < scanned.length; i++) {
        rec = scanned[i];
        if (filter === 1 && rec.enabled !== true) continue;
        if (filter === 2 && rec.enabled === true) continue;
        if (filter === 3 && rec.missing !== true) continue;
        if (search && !_kitMatchName(rec.effectName, search, matchCase, wholeWord)) continue;
        kept.push(rec);
    }
    return kept;
}

function _kitFindJson(rows) {
    var parts = [];
    var i, r;
    for (i = 0; i < rows.length; i++) {
        r = rows[i];
        parts.push("{" +
            '"key":' + _kitEnc(r.key) +
            ',"compId":' + r.compId +
            ',"layerIndex":' + r.layerIndex +
            ',"effectIndex":' + r.effectIndex +
            ',"compName":' + _kitEnc(r.compName) +
            ',"layerName":' + _kitEnc(r.layerName) +
            ',"effectName":' + _kitEnc(r.effectName) +
            ',"matchName":' + _kitEnc(r.matchName) +
            ',"enabled":' + (r.enabled ? "true" : "false") +
            ',"missing":' + (r.missing ? "true" : "false") +
            ',"locked":' + (r.locked ? "true" : "false") +
            "}");
    }
    return "[" + parts.join(",") + "]";
}

function swissKitFindEffects(raw) {
    try {
        if (!app.project) return _kitFail("Open a project");
        var rows = _kitFindRows(_kitParse(raw));
        return '{"ok":true,"rows":' + _kitFindJson(rows) + ',"count":' + rows.length + "}";
    } catch (e) {
        return _kitFail(_kitMsg(e));
    }
}

function _kitFindComp(id) {
    var i, item;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem && item.id === id) return item;
    }
    return null;
}

function swissKitFindAction(raw) {
    return _kitRun("Find Effects", function () {
        var spec = _kitParse(raw);
        var action = String(spec.action || "");
        var keys = spec.keys || [];
        var i, rec, comp, layer, fx, done = 0, skipped = 0;
        if (!keys.length) throw new Error("Select effects in the list");
        for (i = 0; i < keys.length; i++) {
            rec = keys[i];
            comp = _kitFindComp(rec.compId);
            if (!comp) { skipped++; continue; }
            try { layer = comp.layer(rec.layerIndex); } catch (eL) { skipped++; continue; }
            if (!layer) { skipped++; continue; }
            if (layer.locked) { skipped++; continue; }
            try { fx = layer.property("ADBE Effect Parade").property(rec.effectIndex); } catch (eF) { fx = null; }
            if (!fx) { skipped++; continue; }
            if (action === "reveal") {
                try { comp.openInViewer(); } catch (eO) {}
                try { layer.selected = true; } catch (eS) {}
                try { fx.selected = true; } catch (eSel) {}
                done++;
            } else if (action === "enable") {
                fx.enabled = true; done++;
            } else if (action === "disable") {
                fx.enabled = false; done++;
            } else if (action === "delete") {
                fx.remove(); done++;
            } else throw new Error("Unknown action");
        }
        return '{"ok":true,"message":' + _kitEnc(done + " updated" + (skipped ? ", " + skipped + " skipped" : "")) + "}";
    });
}

function swissKitPickFolder() {
    try {
        var folder = Folder.selectDialog("Choose a folder");
        if (!folder) return '{"ok":false,"error":"Cancelled"}';
        return '{"ok":true,"path":' + _kitEnc(folder.fsName) + "}";
    } catch (e) {
        return _kitFail(_kitMsg(e));
    }
}

function _kitSafeName(name) {
    name = String(name || "Comp").replace(/[\\\/:\*\?"<>\|]/g, "_").replace(/[\s.]+$/g, "");
    if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(name)) name = "_" + name;
    return name || "Comp";
}

function _kitPad(n, size) {
    var s = String(n);
    while (s.length < size) s = "0" + s;
    return s;
}

function _kitDateParts() {
    var d = new Date();
    return {
        date: d.getFullYear() + "-" + _kitPad(d.getMonth() + 1, 2) + "-" + _kitPad(d.getDate(), 2),
        YYYY: String(d.getFullYear()),
        YY: _kitPad(d.getFullYear() % 100, 2),
        MM: _kitPad(d.getMonth() + 1, 2),
        DD: _kitPad(d.getDate(), 2),
        HH: _kitPad(d.getHours(), 2),
        mm: _kitPad(d.getMinutes(), 2),
        ss: _kitPad(d.getSeconds(), 2)
    };
}

function _kitProjectName() {
    try {
        if (app.project.file) return app.project.file.displayName.replace(/\.[^\.]+$/, "");
    } catch (e) {}
    return "Untitled";
}

function _kitExpandExportName(pattern, comp) {
    var parts = _kitDateParts();
    var name = String(pattern || "$comp");
    name = name.replace(/\$comp/g, comp.name);
    name = name.replace(/\$project/g, _kitProjectName());
    name = name.replace(/\$prj/g, _kitProjectName());
    name = name.replace(/\$date/g, parts.date);
    return _kitSafeName(name);
}

function _kitCollectExprNames(text, into) {
    var re = /comp\s*\(\s*["']([^"']+)["']\s*\)/g;
    var m;
    text = String(text || "");
    while ((m = re.exec(text))) {
        if (!into[m[1]]) into[m[1]] = true;
    }
}

function _kitWalkExpr(prop, into) {
    var i, child;
    if (!prop) return;
    try {
        if (prop.canSetExpression && prop.expressionEnabled && prop.expression) {
            _kitCollectExprNames(prop.expression, into);
        }
    } catch (e) {}
    try {
        if (prop.numProperties) {
            for (i = 1; i <= prop.numProperties; i++) {
                try { child = prop.property(i); } catch (eC) { child = null; }
                _kitWalkExpr(child, into);
            }
        }
    } catch (e2) {}
}

function _kitFindCompByName(name) {
    var i, item;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem && item.name === name) return item;
    }
    return null;
}

function _kitLinkedComps(comp, seen, out) {
    var names = {};
    var key, linked, i;
    if (!comp || seen[comp.id]) return;
    seen[comp.id] = true;
    out.push(comp);
    for (i = 1; i <= comp.numLayers; i++) _kitWalkExpr(comp.layer(i), names);
    for (key in names) {
        if (!names.hasOwnProperty(key)) continue;
        linked = _kitFindCompByName(key);
        if (linked) _kitLinkedComps(linked, seen, out);
    }
    for (i = 1; i <= comp.numLayers; i++) {
        try {
            if (comp.layer(i).source instanceof CompItem) _kitLinkedComps(comp.layer(i).source, seen, out);
        } catch (eS) {}
    }
}

function _kitSelectItems(comps) {
    var i, item;
    for (i = 1; i <= app.project.numItems; i++) {
        try { app.project.item(i).selected = false; } catch (e) {}
    }
    for (i = 0; i < comps.length; i++) {
        try { comps[i].selected = true; } catch (e2) {}
    }
}

function _kitUniqueDest(folder, fileName) {
    var dest = new File(folder.fsName + "/" + fileName);
    var dot = String(fileName || "").lastIndexOf(".");
    var base = dot > 0 ? fileName.slice(0, dot) : fileName;
    var ext = dot > 0 ? fileName.slice(dot) : "";
    var n = 2;
    while (dest.exists) {
        dest = new File(folder.fsName + "/" + base + "-" + n + ext);
        n++;
        if (n > 9999) break;
    }
    return dest;
}

function _kitSequenceFrames(file) {
    var name = String(file.name || "");
    var match = /^(.*?)(\d+)(\.[^\.]+)$/.exec(name);
    var folder, files, i, frames = [];
    var prefix, digits, ext, re;
    if (!match) return [file];
    prefix = match[1];
    digits = match[2].length;
    ext = match[3];
    folder = file.parent;
    if (!folder || !folder.exists) return [file];
    files = folder.getFiles();
    re = new RegExp("^" + prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\d{" + digits + "}" + ext.replace(".", "\\.") + "$", "i");
    for (i = 0; i < files.length; i++) {
        if (files[i] instanceof File && re.test(files[i].name)) frames.push(files[i]);
    }
    return frames.length > 1 ? frames : [file];
}

function _kitCopyFootage(folder) {
    var i, f, item, file, dest, frames, first, copied = 0, missing = 0;
    var seen = {};
    if (!folder.exists) folder.create();
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        try {
            if (!(item instanceof FootageItem) || !item.file) continue;
            file = item.file;
            if (!file.exists) { missing++; continue; }
            frames = _kitSequenceFrames(file);
            first = null;
            for (f = 0; f < frames.length; f++) {
                dest = seen[frames[f].fsName];
                if (!dest) {
                    dest = _kitUniqueDest(folder, frames[f].name);
                    if (!frames[f].copy(dest)) throw new Error("Could not copy " + frames[f].name);
                    seen[frames[f].fsName] = dest;
                    copied++;
                }
                if (!first) first = dest;
            }
            if (frames.length > 1 && item.replaceWithSequence) item.replaceWithSequence(first, false);
            else item.replace(first || dest);
        } catch (e) {
            missing++;
        }
    }
    return { copied: copied, missing: missing };
}

function _kitReduceTo(comps) {
    var i;
    for (i = 1; i <= app.project.numItems; i++) {
        try { app.project.item(i).selected = false; } catch (eOff) {}
    }
    for (i = 0; i < comps.length; i++) {
        try { comps[i].selected = true; } catch (eOn) {}
    }
    app.project.reduceProject(comps);
}

function _kitExportTargets(mode) {
    var out = [];
    var i, item, sel;
    if (mode === "active") {
        out.push(_kitComp());
        return out;
    }
    sel = app.project.selection || [];
    for (i = 0; i < sel.length; i++) {
        if (sel[i] instanceof CompItem) out.push(sel[i]);
    }
    if (!out.length && app.project.activeItem instanceof CompItem) out.push(app.project.activeItem);
    if (!out.length) throw new Error("Select compositions to export");
    return out;
}

function swissKitExportComps(raw) {
    var spec = _kitParse(raw);
    var original = null;
    var temp = null;
    var grouped = false;
    try {
        if (!app.project) return _kitFail("Open a project");
        var folderPath = String(spec.folder || "");
        if (!folderPath) return _kitFail("Choose a folder");
        var folder = new Folder(folderPath);
        if (!folder.exists && !folder.create()) return _kitFail("Could not create folder");

        var mode = String(spec.mode || "selected");
        var pattern = String(spec.pattern || "$comp");
        var linked = spec.linked !== false && spec.linked !== 0 && spec.linked !== "0";
        var collect = spec.collect !== false && spec.collect !== 0 && spec.collect !== "0";
        var saveFirst = spec.saveFirst !== false && spec.saveFirst !== 0 && spec.saveFirst !== "0";
        var targets = _kitExportTargets(mode);
        var groups = [];
        var names = [];
        var i, pack, seen, list, name, outFolder;

        if (mode === "each") {
            for (i = 0; i < targets.length; i++) groups.push([targets[i]]);
        } else {
            groups.push(targets);
        }

        try { original = app.project.file; } catch (eF) { original = null; }
        if (saveFirst) {
            if (original) app.project.save();
            else {
                temp = new File(Folder.temp.fsName + "/swiss-export-" + (new Date().getTime()) + ".aep");
                app.project.save(temp);
                original = temp;
            }
        } else if (!original) {
            temp = new File(Folder.temp.fsName + "/swiss-export-" + (new Date().getTime()) + ".aep");
            app.project.save(temp);
            original = temp;
        }

        app.beginUndoGroup("ZwissKnife — Export Comps");
        grouped = true;

        var exported = [];
        for (i = 0; i < groups.length; i++) {
            if (i > 0) app.open(original);
            pack = groups[i];
            seen = {};
            list = [];
            if (linked) {
                for (var p = 0; p < pack.length; p++) _kitLinkedComps(pack[p], seen, list);
            } else {
                list = pack.slice(0);
            }
            name = _kitExpandExportName(pattern, pack[0]);
            if (groups.length > 1) {
                var unique = name;
                var n = 2;
                while ((new Folder(folder.fsName + "/" + unique)).exists || (new File(folder.fsName + "/" + unique + ".aep")).exists) {
                    unique = name + "-" + n;
                    n++;
                }
                name = unique;
            }
            _kitReduceTo(list);
            outFolder = folder;
            if (collect) {
                outFolder = new Folder(folder.fsName + "/" + name);
                if (!outFolder.exists && !outFolder.create()) throw new Error("Could not create folder");
            }
            var dest = new File(outFolder.fsName + "/" + name + ".aep");
            app.project.save(dest);
            if (collect) {
                _kitCopyFootage(new Folder(outFolder.fsName + "/Footage"));
                app.project.save();
            }
            exported.push(collect ? name + "/" + name + ".aep" : name + ".aep");
            app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
        }

        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd) {}
            grouped = false;
        }
        if (original) app.open(original);
        if (temp) {
            try { temp.remove(); } catch (eT) {}
        }
        return '{"ok":true,"message":' + _kitEnc(exported.length === 1 ? "Saved " + exported[0] : "Saved " + exported.length + " projects") + ',"files":' + exported.length + "}";
    } catch (e) {
        if (grouped) {
            try { app.endUndoGroup(); } catch (eEnd2) {}
        }
        try { if (original) app.open(original); } catch (eOpen) {}
        return _kitFail(_kitMsg(e));
    }
}

function _kitShotName(pattern, info) {
    var parts = _kitDateParts();
    var name = String(pattern || "$comp_$frame");
    name = name.replace(/\$comp/g, info.comp);
    name = name.replace(/\$prj/g, info.prj);
    name = name.replace(/\$project/g, info.prj);
    name = name.replace(/\$frame/g, info.frame);
    name = name.replace(/\$marker/g, info.marker || "");
    name = name.replace(/\$nnnn/g, _kitPad(info.index, 4));
    name = name.replace(/\$nnn/g, _kitPad(info.index, 3));
    name = name.replace(/\$nn/g, _kitPad(info.index, 2));
    name = name.replace(/\$n/g, String(info.index));
    name = name.replace(/\$res/g, info.res);
    name = name.replace(/\$fps/g, info.fps);
    name = name.replace(/\$date/g, parts.date);
    name = name.replace(/\$YYYY/g, parts.YYYY);
    name = name.replace(/\$YY/g, parts.YY);
    name = name.replace(/\$MM/g, parts.MM);
    name = name.replace(/\$DD/g, parts.DD);
    name = name.replace(/\$HH/g, parts.HH);
    name = name.replace(/\$mm/g, parts.mm);
    name = name.replace(/\$ss/g, parts.ss);
    return name;
}

function _kitEnsureDir(path) {
    var folder = new Folder(path);
    if (!folder.exists) folder.create();
    return folder;
}

function _kitUniqueFile(folder, base, ext, increment) {
    var file = new File(folder + "/" + base + "." + ext);
    var n = 2;
    if (!increment) return file;
    while (file.exists) {
        file = new File(folder + "/" + base + "-" + _kitPad(n, 2) + "." + ext);
        n++;
        if (n > 9999) break;
    }
    return file;
}

function _kitJpgTemplate(comp) {
    var rq, item, templates, i, tempComp = null;
    try {
        rq = app.project.renderQueue;
        if (!comp) {
            tempComp = app.project.items.addComp("tempJPGComp", 1080, 1080, 1, 2, 30);
            comp = tempComp;
            comp.openInViewer();
        }
        app.executeCommand(2104);
        rq.showWindow(false);
        item = rq.item(rq.numItems);
        templates = item.outputModule(1).templates;
        var found = -1;
        for (i = 0; i < templates.length; i++) {
            if (templates[i] === "JPG") found = i;
        }
        item.remove();
        if (tempComp) tempComp.remove();
        return found;
    } catch (e) {
        try { if (tempComp) tempComp.remove(); } catch (e2) {}
        return -1;
    }
}

function _kitSaveFrame(comp, time, file, format, resMode) {
    var oldRes = comp.resolutionFactor;
    var factor = resMode === 1 ? [2, 2] : resMode === 2 ? [3, 3] : [1, 1];
    var oldTime = comp.time;
    try {
        comp.resolutionFactor = factor;
        comp.time = time;
        if (format === "png" && typeof comp.saveFrameToPng === "function") {
            comp.saveFrameToPng(time, file);
            return file.fsName;
        }
        app.project.renderQueue.showWindow(false);
        app.executeCommand(2104);
        var item = app.project.renderQueue.item(app.project.renderQueue.numItems);
        item.render = true;
        var om = item.outputModule(1);
        if (format === "jpg") {
            var templates = om.templates;
            var idx = -1;
            var i;
            for (i = 0; i < templates.length; i++) if (templates[i] === "JPG") idx = i;
            if (idx < 0) throw new Error("Create a JPG output module template named JPG");
            om.applyTemplate("JPG");
        } else {
            om.applyTemplate(om.templates[om.templates.length - 1]);
        }
        om.file = file;
        item.timeSpanStart = time;
        item.timeSpanDuration = comp.frameDuration;
        app.project.renderQueue.render();
        var outPath = item.outputModule(1).file.fsName;
        item.remove();
        return outPath;
    } finally {
        try { comp.resolutionFactor = oldRes; } catch (eR) {}
        try { comp.time = oldTime; } catch (eT) {}
    }
}

function _kitCompMarkers(comp) {
    var out = [];
    var mp, i, t, comment;
    try { mp = comp.markerProperty; } catch (e) { return out; }
    if (!mp) return out;
    for (i = 1; i <= mp.numKeys; i++) {
        t = mp.keyTime(i);
        if (t < 0 || t > comp.duration) continue;
        comment = "";
        try { comment = mp.keyValue(i).comment; } catch (eC) {}
        out.push({ time: t, comment: comment });
    }
    return out;
}

function _kitShotDir(folderPath) {
    var leaf, sep;
    folderPath = String(folderPath || "").replace(/[\\\/]+$/, "");
    if (!folderPath) return "";
    leaf = folderPath.split(/[\\\/]/).pop();
    if (leaf === "Screenshots") return folderPath;
    if (leaf === "скриншоты") return folderPath.replace(/скриншоты$/, "Screenshots");
    sep = folderPath.indexOf("\\") >= 0 && folderPath.indexOf("/") < 0 ? "\\" : "/";
    return folderPath + sep + "Screenshots";
}

function swissKitShotFolder() {
    try {
        if (!app.project || !app.project.file || !app.project.file.parent) {
            return _kitFail("Save the project first");
        }
        return '{"ok":true,"path":' + _kitEnc(app.project.file.parent.fsName) + "}";
    } catch (e) {
        return _kitFail(_kitMsg(e));
    }
}

function swissKitScreenshot(raw) {
    return _kitRun("Save Screenshot", function () {
        var spec = _kitParse(raw);
        var folderPath = _kitShotDir(spec.folder);
        if (!folderPath) throw new Error("Choose a folder");
        var format = String(spec.format || "png").toLowerCase() === "jpg" ? "jpg" : "png";
        var resMode = _kitInt(spec.resolution, 0);
        var scope = String(spec.scope || "current");
        var pattern = String(spec.pattern || "$comp_$frame");
        var increment = spec.increment !== false && spec.increment !== 0 && spec.increment !== "0";
        var comps = [];
        var i, j, comp, times, markers, saved = 0, index = 1;
        var folder, parts, rel, destFolder, base, file, info, frameNo;
        var lastFolder = folderPath;
        var lastFile = "";

        if (format === "jpg" && _kitJpgTemplate(null) < 0) {
            throw new Error("Create a JPG output module template named JPG");
        }

        if (scope === "selectedCurrent" || scope === "selectedMarked") {
            var sel = app.project.selection || [];
            for (i = 0; i < sel.length; i++) if (sel[i] instanceof CompItem) comps.push(sel[i]);
            if (!comps.length) throw new Error("Select compositions");
        } else {
            comps.push(_kitComp());
        }

        _kitEnsureDir(folderPath);

        for (i = 0; i < comps.length; i++) {
            comp = comps[i];
            times = [];
            if (scope === "marked" || scope === "selectedMarked") {
                markers = _kitCompMarkers(comp);
                if (!markers.length) throw new Error("No markers in " + comp.name);
                for (j = 0; j < markers.length; j++) times.push(markers[j]);
            } else {
                times.push({ time: comp.time, comment: "" });
            }
            for (j = 0; j < times.length; j++) {
                frameNo = Math.round(times[j].time / comp.frameDuration) + (comp.displayStartFrame || 0);
                info = {
                    comp: comp.name,
                    prj: _kitProjectName(),
                    frame: _kitPad(frameNo, 4),
                    marker: times[j].comment || "",
                    index: index,
                    res: comp.width + "x" + comp.height,
                    fps: String(comp.frameRate)
                };
                rel = _kitShotName(pattern, info);
                parts = rel.split("/");
                base = _kitSafeName(parts.pop());
                destFolder = folderPath;
                if (parts.length) {
                    destFolder = folderPath + "/" + parts.join("/");
                    _kitEnsureDir(destFolder);
                }
                file = _kitUniqueFile(destFolder, base, format, increment);
                _kitSaveFrame(comp, times[j].time, file, format, resMode);
                lastFolder = destFolder;
                lastFile = file.fsName || (destFolder + "/" + file.name);
                saved++;
                index++;
            }
        }
        return '{"ok":true,"message":' + _kitEnc("Saved " + saved + (saved === 1 ? " frame" : " frames")) + ',"count":' + saved + ',"folder":' + _kitEnc(lastFolder) + ',"path":' + _kitEnc(lastFile) + "}";
    });
}

function _kitShQuote(s) {
    return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function swissKitRevealFolder(raw) {
    try {
        var path = String(raw || "");
        var file = new File(path);
        var folder = new Folder(path);
        var isWin = false;
        var cmd;
        try { isWin = String($.os || "").indexOf("Windows") >= 0; } catch (eOs) {}
        if (file.exists) {
            if (isWin) cmd = "explorer.exe /select," + _kitShQuote(String(file.fsName).replace(/\//g, "\\"));
            else cmd = "/usr/bin/open -R " + _kitShQuote(file.fsName);
        } else if (folder.exists) {
            if (isWin) cmd = "explorer.exe " + _kitShQuote(String(folder.fsName).replace(/\//g, "\\"));
            else cmd = "/usr/bin/open " + _kitShQuote(folder.fsName);
        } else {
            return _kitFail("File not found");
        }
        system.callSystem(cmd);
        return '{"ok":true}';
    } catch (e) {
        return _kitFail(_kitMsg(e));
    }
}

function _kitAddControl(layer, match, name) {
    var fx = layer.property("ADBE Effect Parade").addProperty(match);
    fx.name = name;
    return fx;
}

function _kitExprQuote(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function _kitTrimExpr(ctrl, kind) {
    var q = _kitExprQuote(ctrl);
    var swap = 'fx("Pseudo/' + _KIT_TRIM_ID + '-0001")';
    var start = 'fx("Pseudo/' + _KIT_TRIM_ID + '-0002")';
    var end = 'fx("Pseudo/' + _KIT_TRIM_ID + '-0003")';
    if (kind === "start") return 'try{fx=effect("' + q + '");(' + swap + '.value)?100-' + end + ':' + start + '}catch(err){value}';
    if (kind === "end") return 'try{fx=effect("' + q + '");(' + swap + '.value)?100-' + start + ':' + end + '}catch(err){value}';
    return 'try{fx=effect("' + q + '")("Pseudo/' + _KIT_TRIM_ID + '-0004")}catch(err){value}';
}

function _kitSetTrimExpr(trim, match, expr) {
    var prop = null;
    try { prop = trim.property(match); } catch (eProp) { prop = null; }
    if (!prop) throw new Error("Trim Paths property missing");
    prop.expression = expr;
    try { prop.expressionEnabled = true; } catch (eOn) {}
    if (!prop.expression) throw new Error("Could not bind Trim Paths");
}

function _kitBindTrim(trim, ctrl) {
    if (!trim) throw new Error("Could not add Trim Paths");
    _kitSetTrimExpr(trim, "ADBE Vector Trim Start", _kitTrimExpr(ctrl, "start"));
    _kitSetTrimExpr(trim, "ADBE Vector Trim End", _kitTrimExpr(ctrl, "end"));
    _kitSetTrimExpr(trim, "ADBE Vector Trim Offset", _kitTrimExpr(ctrl, "offset"));
}

function _kitAddTrim(parent) {
    var trim = parent.addProperty("ADBE Vector Filter - Trim");
    if (!trim) throw new Error("Could not add Trim Paths");
    return trim;
}

function _kitTrimPresetFile() {
    var file = null;
    if (_KIT_HOST) file = new File(_KIT_HOST + "/trim-controller.ffx");
    if (!file || !file.exists) {
        try { file = new File(new File($.fileName).parent.fsName + "/trim-controller.ffx"); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error("Trim controller preset missing");
    return file;
}

function _kitSelectOnly(comp, layer) {
    var i, other;
    for (i = 1; i <= comp.numLayers; i++) {
        try {
            other = comp.layer(i);
            other.selected = other === layer;
        } catch (eSel) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _kitRestoreSelection(comp, layers) {
    var i, layer;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        try { layer.selected = true; } catch (eOn) {}
    }
}

function _kitAppliedTrimEffect(layer) {
    var parade, fx, i;
    try {
        if (layer.selectedProperties && layer.selectedProperties.length) {
            fx = layer.selectedProperties[0];
            if (fx && String(fx.matchName || "").indexOf("Pseudo/" + _KIT_TRIM_ID) === 0) return fx;
        }
    } catch (eSel) {}
    try { parade = layer.property("ADBE Effect Parade"); } catch (ePar) { parade = null; }
    if (!parade) return null;
    for (i = parade.numProperties; i >= 1; i--) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && String(fx.matchName || "") === "Pseudo/" + _KIT_TRIM_ID) return fx;
    }
    return null;
}

function _kitApplyTrimPreset(layer) {
    var fx;
    layer.applyPreset(_kitTrimPresetFile());
    fx = _kitAppliedTrimEffect(layer);
    if (!fx) throw new Error("Could not add Trim Controller");
    return fx;
}

function _kitApplyTrim(comp, layer, parent, rename) {
    var trim, fx;
    _kitSelectOnly(comp, layer);
    trim = _kitAddTrim(parent);
    fx = _kitApplyTrimPreset(layer);
    if (rename) {
        try { fx.name = rename; } catch (eName) {}
        try { fx.selected = false; } catch (eUnsel) {}
    }
    _kitBindTrim(trim, fx.name);
    return fx.name;
}

function _kitSelectedGroups(layer) {
    var out = [];
    var props, i, p;
    try { props = layer.selectedProperties; } catch (e) { props = []; }
    if (!props) return out;
    for (i = 0; i < props.length; i++) {
        p = props[i];
        try {
            if (p.matchName === "ADBE Vector Group") out.push(p);
        } catch (e2) {}
    }
    return out;
}

function swissKitTrimPaths() {
    return _kitRun("Trim Paths Controller", function () {
        var comp = _kitComp();
        var layers = _kitSelected(comp);
        var i, layer, groups, g, made = 0;
        if (!layers.length) throw new Error("Select a shape layer or shape properties");
        for (i = 0; i < layers.length; i++) {
            if (!(layers[i] instanceof ShapeLayer)) throw new Error("Select shape layers only");
        }
        try {
            if (layers.length > 1) {
                for (i = 0; i < layers.length; i++) {
                    layer = layers[i];
                    _kitApplyTrim(comp, layer, layer.property("ADBE Root Vectors Group"), "");
                    made++;
                }
            } else {
                layer = layers[0];
                groups = _kitSelectedGroups(layer);
                if (!groups.length) {
                    _kitApplyTrim(comp, layer, layer.property("ADBE Root Vectors Group"), "");
                    made++;
                } else {
                    for (g = 0; g < groups.length; g++) {
                        _kitApplyTrim(comp, layer, groups[g].property("ADBE Vectors Group"), "Trim - " + groups[g].name);
                        made++;
                    }
                }
            }
        } catch (eTrim) {
            _kitRestoreSelection(comp, layers);
            throw eTrim;
        }
        _kitRestoreSelection(comp, layers);
        return '{"ok":true,"message":' + _kitEnc("Added " + made + (made === 1 ? " trim controller" : " trim controllers")) + "}";
    });
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.swissKitGuides = swissKitGuides;
    $.global.swissKitDuplicate = swissKitDuplicate;
    $.global.swissKitFindEffects = swissKitFindEffects;
    $.global.swissKitFindAction = swissKitFindAction;
    $.global.swissKitPickFolder = swissKitPickFolder;
    $.global.swissKitExportComps = swissKitExportComps;
    $.global.swissKitShotFolder = swissKitShotFolder;
    $.global.swissKitScreenshot = swissKitScreenshot;
    $.global.swissKitRevealFolder = swissKitRevealFolder;
    $.global.swissKitTrimPaths = swissKitTrimPaths;
}
