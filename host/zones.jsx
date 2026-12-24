/* Zones tab. Merged from the Zones panel. */
/* Zones — ExtendScript host (After Effects).
   One guide shape layer. A full-frame rect minus the safe rects, Merge Paths → Subtract.
   Margins are fractions of the comp, so the zone follows a resize.
*/

var ZN_ROOT = "";
(function () {
    try {
        var f = new File($.fileName);
        if (f && f.parent && f.parent.parent) ZN_ROOT = f.parent.parent.fsName;
    } catch (e) {}
})();

function zonesPing() {
    return '{"ok":true}';
}

function _znEsc(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r|\n/g, " ");
}

function _znFail(e) {
    var msg = e;
    if (e && e.message) msg = e.message;
    return '{"ok":false,"message":"' + _znEsc(msg || "Failed") + '"}';
}

function _znOk(msg) {
    return '{"ok":true,"message":"' + _znEsc(msg) + '"}';
}

function _znParse(spec) {
    var o;
    if (spec && typeof spec === "object") return spec;
    try { return JSON.parse(spec); } catch (e1) {}
    try {
        o = eval("(" + spec + ")");
        if (typeof o === "string") {
            try { return JSON.parse(o); } catch (e2) {}
        }
        return o;
    } catch (e3) {}
    return null;
}

function _znLib(ext) {
    var root, file;
    root = ZN_ROOT;
    if (!root && ext) root = String(ext);
    root = String(root || "").replace(/\\/g, "/").replace(/\/+$/, "");
    if (!root) throw new Error("Panel path is unknown. Reopen the panel.");
    file = new File(root + "/client/js/zones.js");
    if (!file.exists) throw new Error("Missing zones.js");
    $.evalFile(file);
    if (!$.global.ZONES || !$.global.ZONES.normalize) throw new Error("zones.js did not load");
    return $.global.ZONES;
}

function _znComps() {
    var out = [];
    var sel = app.project.selection;
    var i;
    if (sel && sel.length) {
        for (i = 0; i < sel.length; i++) {
            if (sel[i] instanceof CompItem) out.push(sel[i]);
        }
    }
    if (!out.length && app.project.activeItem instanceof CompItem) out.push(app.project.activeItem);
    return out;
}

function _znRgb(hex) {
    var h = String(hex || "").replace("#", "");
    if (h.length !== 6) return [1, 0.231, 0.306];
    return [
        parseInt(h.substring(0, 2), 16) / 255,
        parseInt(h.substring(2, 4), 16) / 255,
        parseInt(h.substring(4, 6), 16) / 255
    ];
}

function _znClear(layer) {
    var contents = layer.property("ADBE Root Vectors Group");
    while (contents.numProperties > 0) contents.property(1).remove();
    return contents;
}

function _znRect(contents, name, w, h, cx, cy, sizeExpr, posExpr) {
    var rect = contents.addProperty("ADBE Vector Shape - Rect");
    var size, pos;
    rect.name = name;
    size = rect.property("ADBE Vector Rect Size");
    pos = rect.property("ADBE Vector Rect Position");
    size.setValue([w, h]);
    pos.setValue([cx, cy]);
    if (sizeExpr) size.expression = sizeExpr;
    if (posExpr) pos.expression = posExpr;
    return rect;
}

/* addProperty appends. The fill has to be added after the paths, in the same
   group, or it sits above them and paints nothing. Subtract keeps the first
   path (the full frame) and cuts the later path (the safe area) out of it. */
function _znMerge(contents, mode) {
    var merge = contents.addProperty("ADBE Vector Filter - Merge");
    merge.name = mode === 2 ? "Add" : "Cut";
    merge.property("ADBE Vector Merge Type").setValue(mode);
    return merge;
}

function _znFill(contents, zone) {
    var fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fill.name = "Fill";
    fill.property("ADBE Vector Fill Color").setValue(_znRgb(zone.color));
    fill.property("ADBE Vector Fill Opacity").setValue(zone.opacity);
    return fill;
}

function _znPaint(comp, zone, lib, name) {
    var list = lib.pieces(zone);
    var boxes = lib.safeBoxes(comp.width, comp.height, zone);
    var layer, contents, safe, i, box, piece;
    var sizeExpr, posExpr, cx, cy, w, h, overlap;
    var xform, pos;
    if (!boxes.length || boxes[0].w < 2 || boxes[0].h < 2) throw new Error("Margins leave no safe area");

    layer = comp.layers.addShape();
    layer.name = name;
    layer.comment = lib.comment(zone);
    layer.inPoint = 0;
    layer.outPoint = comp.duration;
    layer.guideLayer = !!zone.guide;
    layer.shy = false;
    layer.enabled = true;

    xform = layer.property("ADBE Transform Group");
    xform.property("ADBE Anchor Point").setValue([0, 0]);
    pos = xform.property("ADBE Position");
    pos.setValue([comp.width / 2, comp.height / 2]);
    pos.expression = "[thisComp.width/2,thisComp.height/2]";

    contents = _znClear(layer);
    contents = contents.addProperty("ADBE Vector Group");
    contents.name = "Zone";
    contents = contents.property("ADBE Vectors Group");

    _znRect(
        contents,
        "Frame",
        comp.width,
        comp.height,
        0,
        0,
        "[thisComp.width,thisComp.height]",
        "[0,0]"
    );

    if (list.length === 1) {
        box = boxes[0];
        piece = list[0];
        _znRect(
            contents,
            "Safe",
            box.w,
            box.h,
            box.x + box.w / 2 - comp.width / 2,
            box.y + box.h / 2 - comp.height / 2,
            lib.exprSize(piece),
            lib.exprPos(piece)
        );
    } else {
        safe = contents.addProperty("ADBE Vector Group");
        safe.name = "Safe";
        safe = safe.property("ADBE Vectors Group");
        for (i = 0; i < list.length; i++) {
            box = boxes[i];
            piece = list[i];
            overlap = i === 0;
            w = box.w;
            h = box.h + (overlap ? 1 : 0);
            cx = box.x + box.w / 2 - comp.width / 2;
            cy = box.y + box.h / 2 - comp.height / 2 + (overlap ? 0.5 : 0);
            sizeExpr = lib.exprSize(piece);
            posExpr = lib.exprPos(piece);
            if (overlap) {
                sizeExpr = sizeExpr.replace(/\]$/, "+1]");
                posExpr = posExpr.replace(/\]$/, "+0.5]");
            }
            _znRect(safe, i === 0 ? "Upper" : "Lower", w, h, cx, cy, sizeExpr, posExpr);
        }
        _znMerge(safe, 2);
    }

    _znMerge(contents, 3);
    _znFill(contents, zone);

    layer.moveToBeginning();
    layer.label = _znSwatch(zone.swatch);
    layer.locked = !!zone.lock;
    _znRemoveNamedExcept(comp, name, layer);
    return layer;
}

function _znSwatch(n) {
    n = Math.round(Number(n));
    if (!n || n < 1 || n > 16) return 1;
    return n;
}

function _znRemoveNamedExcept(comp, name, keep) {
    var i, layer, n = 0;
    for (i = comp.numLayers; i >= 1; i--) {
        layer = comp.layer(i);
        if (layer === keep) continue;
        if (name) { if (layer.name !== name) continue; }
        else if (layer.name.indexOf("Zone / ") !== 0) continue;
        if (layer.locked) layer.locked = false;
        layer.remove();
        n++;
    }
    return n;
}

function _znRemoveNamed(comp, name) {
    var i, layer, n = 0;
    for (i = comp.numLayers; i >= 1; i--) {
        layer = comp.layer(i);
        if (name) {
            if (layer.name !== name) continue;
        } else if (layer.name.indexOf("Zone / ") !== 0) continue;
        if (layer.locked) layer.locked = false;
        layer.remove();
        n++;
    }
    return n;
}

function _znRatioOff(comp, zone) {
    var d = comp.width / comp.height - zone.ratioW / zone.ratioH;
    if (d < 0) d = -d;
    return d > 0.02;
}

function _znRun(title, fn) {
    var grouped = false;
    var suppressed = false;
    try {
        if (!app.project) return _znFail("Open a project");
        app.beginUndoGroup(title);
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        return _znOk(fn());
    } catch (e) {
        return _znFail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function zonesApply(spec) {
    var req = _znParse(spec);
    if (!req) return _znFail("Bad request");
    return _znRun("Add Zone", function () {
        var lib = _znLib(req.ext);
        var zone = lib.normalize(req);
        var comps = _znComps();
        var name, warned, i;
        if (!comps.length) throw new Error("Open a composition");
        name = lib.layerName(zone);
        warned = [];
        for (i = 0; i < comps.length; i++) {
            _znPaint(comps[i], zone, lib, name);
            if (_znRatioOff(comps[i], zone)) warned.push(comps[i].name);
        }
        var msg = name + " in " + comps.length + (comps.length === 1 ? " comp" : " comps");
        if (warned.length) msg += ". Different ratio: " + warned.join(", ");
        return msg;
    });
}

function zonesRemove(spec) {
    var req = _znParse(spec);
    if (!req) return _znFail("Bad request");
    return _znRun(req.all ? "Clear Zones" : "Remove Zone", function () {
        var lib = _znLib(req.ext);
        var comps = _znComps();
        var name = req.all ? "" : lib.layerName(req);
        var n = 0;
        var i;
        if (!comps.length) throw new Error("Open a composition");
        for (i = 0; i < comps.length; i++) n += _znRemoveNamed(comps[i], name);
        if (!n) return req.all ? "No zone layers" : "No " + name + " layer";
        if (req.all) return "Removed " + n + (n === 1 ? " zone" : " zones");
        return "Removed " + name;
    });
}

function zonesPeek() {
    try {
        var comp, names, i, layer;
        if (!app.project || !(app.project.activeItem instanceof CompItem)) {
            return '{"ok":true,"comp":"","width":0,"height":0,"zones":[]}';
        }
        comp = app.project.activeItem;
        names = [];
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (layer.name.indexOf("Zone / ") === 0) names.push('"' + _znEsc(layer.name.substring(7)) + '"');
        }
        return '{"ok":true,"comp":"' + _znEsc(comp.name) + '","width":' + comp.width + ',"height":' + comp.height + ',"zones":[' + names.join(",") + ']}';
    } catch (e) {
        return _znFail(e);
    }
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.zonesPing = zonesPing;
    $.global.zonesApply = zonesApply;
    $.global.zonesRemove = zonesRemove;
    $.global.zonesPeek = zonesPeek;
}

