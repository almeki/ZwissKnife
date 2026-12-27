/* Grid tab. layout.js is client/js/layout.js in this panel. */
/* Grid — ExtendScript host (After Effects) */

var GRID_ROOT = "";
(function () {
    try {
        var f = new File($.fileName);
        if (f && f.parent && f.parent.parent) GRID_ROOT = f.parent.parent.fsName;
    } catch (e) {}
})();

function gridPing() {
    return '{"ok":true}';
}

function gridReplace(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project");
        _loadLayout(req.ext);
        app.beginUndoGroup("Grid Replace");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        return _replace(req);
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function gridEssential(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project");
        app.beginUndoGroup(req.essential ? "Grid Essential Graphics" : "Grid Remove Essential Graphics");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        return _essential(req);
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function gridPeek(spec) {
    try {
        return _peek(_parse(spec) || { source: "project" });
    } catch (e) {
        return _fail(e);
    }
}

function gridBuild(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project");
        _loadLayout(req.ext);
        app.beginUndoGroup("Grid");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        return _build(req);
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function gridReflow(spec) {
    var grouped = false;
    var suppressed = false;
    var label = "Grid Frame";
    try {
        var req = _parse(spec);
        if (!req) return _fail("Bad request");
        if (!app.project) return _fail("Open a project");
        if (req.formats && req.formats.length) label = "Grid " + String(req.formats[0].label).replace("x", ":");
        _loadLayout(req.ext);
        app.beginUndoGroup(label);
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        return _reflow(req);
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

function gridStatic(spec) {
    var grouped = false;
    var suppressed = false;
    try {
        if (!app.project) return _fail("Open a project");
        var turnOn = true;
        try {
            var asked = _parse(spec);
            if (asked && asked.on === false) turnOn = false;
        } catch (eOn) {}
        app.beginUndoGroup(turnOn ? "Grid Static" : "Grid Static Off");
        grouped = true;
        try { app.beginSuppressDialogs(); suppressed = true; } catch (eS) {}
        var req = _parse(spec) || {};
        return req.on === false ? _viewsRemove() : _viewsApply(req);
    } catch (e) {
        return _fail(e);
    } finally {
        if (suppressed) { try { app.endSuppressDialogs(false); } catch (e1) {} }
        if (grouped) { try { app.endUndoGroup(); } catch (e2) {} }
    }
}

var VIEW_TAG = "zwissknife-views";
var VIEW_TAG_OLD = "zk-views";

function _viewsTagged(layer) {
    var note = "";
    try { note = String(layer.comment); } catch (e) { return false; }
    return note === VIEW_TAG || note === VIEW_TAG_OLD;
}
var VIEW_COUNTS = [
    "350K", "450K", "178,9K", "98,9K", "1M", "392K",
    "67,4K", "1,2M", "523K", "89,1K", "2,4M", "210K",
    "76,5K", "1,8M", "940K", "34,2K", "612K", "3,1M",
    "155K", "48,7K", "780K", "2,1M", "19,4K", "864K",
    "125K", "5,6M", "41,3K", "990K", "2,8M", "73,6K",
    "318K", "1,5M", "56,2K", "447K", "8,2M", "22,9K",
    "671K", "1,1M", "308K", "64,8K", "4,3M", "136K",
    "812K", "27,5K", "2,6M", "509K", "91,7K", "1,9M"
];

function _viewLabel(index) {
    if (index >= 0 && index < VIEW_COUNTS.length) return VIEW_COUNTS[index];
    return String(20 + index) + "K";
}

function _viewsRef(name) {
    return 'thisComp.layer("' + _escExpr(name) + '")';
}

function _viewsClear(comp) {
    var found = [];
    var i;
    var layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try { if (_viewsTagged(layer)) found.push(layer); } catch (e) {}
    }
    found.sort(function (a, b) { return b.index - a.index; });
    for (i = 0; i < found.length; i++) {
        try { found[i].locked = false; } catch (eL) {}
        try { found[i].remove(); } catch (eR) {}
    }
}

function _viewsTag(layer, name, label) {
    layer.name = name;
    layer.label = label;
    layer.comment = VIEW_TAG;
    layer.inPoint = 0;
    layer.outPoint = layer.containingComp.duration;
    try { layer.startTime = 0; } catch (eS) {}
}

function _viewsUnlock(layer) {
    var locked = false;
    try { locked = !!layer.locked; } catch (e) {}
    if (locked) { try { layer.locked = false; } catch (e2) {} }
    return locked;
}

function _viewsLock(layer, locked) {
    if (locked) { try { layer.locked = true; } catch (e) {} }
}

function _viewsPath(verts, ins, outs, closed) {
    var path = new Shape();
    path.vertices = verts;
    path.inTangents = ins;
    path.outTangents = outs;
    path.closed = !!closed;
    return path;
}

function _viewsColor(prop, rgb) {
    try { prop.setValue([rgb[0], rgb[1], rgb[2], 1]); return; } catch (e4) {}
    prop.setValue([rgb[0], rgb[1], rgb[2]]);
}

function _viewsFont(doc) {
    var fonts = ["SFPro-Semibold", "SFProDisplay-Semibold", "SFProText-Semibold", "HelveticaNeue-Medium", "Helvetica-Bold"];
    var i;
    for (i = 0; i < fonts.length; i++) {
        try { doc.font = fonts[i]; return doc.font; } catch (e) {}
    }
    return "";
}

function _viewsFade(comp, win, footage) {
    var name = win.name + " Fade";
    var ref = _viewsRef(win.name);
    var layer = comp.layers.addShape();
    var root;
    var group;
    var vectors;
    var rect;
    var fill;
    var fx;
    var ramp;
    var xform;
    var sizeExpr = 'var w=' + ref + ';var s=w.content("Window").content("Rect").size;';
    _viewsTag(layer, name, 8);
    root = layer.property("ADBE Root Vectors Group");
    group = root.addProperty("ADBE Vector Group");
    group.name = "Fade";
    vectors = group.property("ADBE Vectors Group");
    rect = vectors.addProperty("ADBE Vector Shape - Rect");
    rect.name = "Rect";
    rect.property("ADBE Vector Rect Size").setValue([100, 100]);
    rect.property("ADBE Vector Rect Position").setValue([0, 0]);
    rect.property("ADBE Vector Rect Size").expression = sizeExpr + 'var bh=s[1]*0.168;[s[0],bh]';
    rect.property("ADBE Vector Rect Position").expression = sizeExpr + 'var bh=s[1]*0.168;[0,s[1]/2-bh/2]';
    fill = vectors.addProperty("ADBE Vector Graphic - Fill");
    _viewsColor(fill.property("ADBE Vector Fill Color"), [1, 1, 1]);
    fx = layer.property("ADBE Effect Parade");
    ramp = fx.addProperty("ADBE Ramp");
    ramp.property("ADBE Ramp-0001").expression = sizeExpr + 'var p=w.toComp([0,s[1]/2-s[1]*0.168]);[p[0],p[1]]';
    _viewsColor(ramp.property("ADBE Ramp-0002"), [1, 1, 1]);
    ramp.property("ADBE Ramp-0003").expression = sizeExpr + 'var p=w.toComp([0,s[1]/2]);[p[0],p[1]]';
    _viewsColor(ramp.property("ADBE Ramp-0004"), [85 / 255, 85 / 255, 85 / 255]);
    try { ramp.property("ADBE Ramp-0005").setValue(1); } catch (eShape) {}
    try { ramp.property("ADBE Ramp-0006").setValue(0); } catch (eScatter) {}
    try { ramp.property("ADBE Ramp-0007").setValue(0); } catch (eBlend) {}
    xform = layer.property("ADBE Transform Group");
    try { if (win.parent) layer.parent = win.parent; } catch (eParent) {}
    xform.property("ADBE Anchor Point").expression = ref + ".transform.anchorPoint";
    xform.property("ADBE Position").expression = ref + ".transform.position";
    xform.property("ADBE Opacity").setValue(96);
    try { layer.blendingMode = BlendingMode.MULTIPLY; } catch (eMul) {}
    try { layer.setTrackMatte(win, TrackMatteType.ALPHA); } catch (eMatte) {}
    try { layer.moveBefore(footage); } catch (eMove) {}
    return layer;
}

function _viewsEye(comp, parentNull) {
    var layer = comp.layers.addShape();
    var root;
    var lid;
    var lidVectors;
    var lidPath;
    var stroke;
    var pupil;
    var pupilVectors;
    var pupilPath;
    var fill;
    var xform;
    _viewsTag(layer, parentNull.name.replace(/ Views$/, "") + " Eye", 5);
    root = layer.property("ADBE Root Vectors Group");
    lid = root.addProperty("ADBE Vector Group");
    lid.name = "Lid";
    lidVectors = lid.property("ADBE Vectors Group");
    lidPath = lidVectors.addProperty("ADBE Vector Shape - Group");
    lidPath.property("ADBE Vector Shape").setValue(_viewsPath(
        [[-9.4, -0.199], [0, -6.399], [9.4, -0.199]],
        [[0, 0], [-4, 0], [-2, -3.9]],
        [[2, -3.9], [4, 0], [0, 0]],
        false
    ));
    stroke = lidVectors.addProperty("ADBE Vector Graphic - Stroke");
    _viewsColor(stroke.property("ADBE Vector Stroke Color"), [1, 1, 1]);
    stroke.property("ADBE Vector Stroke Width").setValue(2);
    stroke.property("ADBE Vector Stroke Line Cap").setValue(2);
    stroke.property("ADBE Vector Stroke Line Join").setValue(2);
    pupil = root.addProperty("ADBE Vector Group");
    pupil.name = "Pupil";
    pupilVectors = pupil.property("ADBE Vectors Group");
    pupilPath = pupilVectors.addProperty("ADBE Vector Shape - Group");
    pupilPath.property("ADBE Vector Shape").setValue(_viewsPath(
        [[1.32, -1.789], [-3.512, -0.1], [-3.124, 5.004], [1.908, 5.942], [4.11, 1.321], [1.311, 1.025]],
        [[-0.724, 0.797], [1.042, -1.593], [-1.271, -1.417], [-1.696, 0.864], [0.398, 1.861], [0.719, 0.802]],
        [[-1.807, -0.597], [-1.042, 1.593], [1.271, 1.417], [1.696, -0.864], [-0.871, 0.634], [-0.719, -0.802]],
        true
    ));
    fill = pupilVectors.addProperty("ADBE Vector Graphic - Fill");
    _viewsColor(fill.property("ADBE Vector Fill Color"), [1, 1, 1]);
    xform = layer.property("ADBE Transform Group");
    layer.parent = parentNull;
    _setVec2(xform.property("ADBE Anchor Point"), 0, 0, "eye anchor");
    _setScale(xform.property("ADBE Scale"), 704.42, "eye scale");
    _setVec2(xform.property("ADBE Position"), -90.444, 50, "eye position");
    return layer;
}

function _viewsText(comp, parentNull, label) {
    var layer = comp.layers.addText(label);
    var doc;
    var prop;
    var rect;
    var xform;
    _viewsTag(layer, label, 1);
    prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    doc = prop.value;
    _viewsFont(doc);
    doc.fontSize = 100;
    doc.applyFill = true;
    doc.fillColor = [1, 1, 1];
    doc.tracking = -4;
    try { doc.leading = 120; } catch (eLead) {}
    try { doc.justification = ParagraphJustification.LEFT_JUSTIFY; } catch (eJust) {}
    try { prop.setValue(doc); } catch (eFont) {
        doc = prop.value;
        doc.fontSize = 100;
        doc.applyFill = true;
        doc.fillColor = [1, 1, 1];
        doc.tracking = -4;
        try { doc.justification = ParagraphJustification.LEFT_JUSTIFY; } catch (eJust2) {}
        prop.setValue(doc);
    }
    xform = layer.property("ADBE Transform Group");
    layer.parent = parentNull;
    try {
        rect = layer.sourceRectAtTime(0, false);
        _setVec2(xform.property("ADBE Anchor Point"), rect.left, rect.top + rect.height / 2, "count anchor");
    } catch (eRect) {
        _setVec2(xform.property("ADBE Anchor Point"), 0, 0, "count anchor");
    }
    _setVec2(xform.property("ADBE Position"), 22.227, 50, "count position");
    return layer;
}

function _viewsBadge(comp, win, fade, label) {
    var holder = comp.layers.addNull();
    var xform;
    var eye;
    var text;
    var sizeExpr = 'var s=parent.content("Window").content("Rect").size;var k=Math.min(s[0],s[1])/540;';
    _viewsTag(holder, win.name + " Views", 2);
    xform = holder.property("ADBE Transform Group");
    _setVec2(xform.property("ADBE Anchor Point"), 50, 50, "views anchor");
    eye = _viewsEye(comp, holder);
    text = _viewsText(comp, holder, label);
    holder.parent = win;
    xform.property("ADBE Position").expression = sizeExpr + '[-s[0]/2+105*k,s[1]/2-49*k,0]';
    xform.property("ADBE Scale").expression = sizeExpr + '[35*k,35*k,100]';
    try { text.setTrackMatte(win, TrackMatteType.ALPHA); } catch (eT) {}
    try { eye.setTrackMatte(win, TrackMatteType.ALPHA); } catch (eE) {}
    try { holder.moveBefore(fade); } catch (eM1) {}
    try { eye.moveBefore(holder); } catch (eM2) {}
    try { text.moveBefore(eye); } catch (eM3) {}
    return holder;
}

function _viewsOn(comp) {
    var i;
    var layer;
    if (!comp) return false;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try { if (_viewsTagged(layer)) return true; } catch (e) {}
    }
    return false;
}

function _viewsFlag(comp) {
    if (!comp) return "none";
    if (_viewsOn(comp)) return "on";
    try { if (!_gridSlots(comp).length) return "none"; } catch (e) { return "none"; }
    return "off";
}

function _viewsRemove() {
    var comp = _activeComp();
    if (!comp) throw new Error("Open the grid composition");
    if (!_viewsOn(comp)) return '{"ok":true,"message":"' + _esc("Static off · " + comp.name) + '"}';
    _viewsClear(comp);
    return '{"ok":true,"message":"' + _esc("Static off · " + comp.name) + '"}';
}

function _viewsApply(req) {
    var comp = _activeComp();
    var slots;
    var i;
    var locked;
    var word;
    if (!comp) throw new Error("Open the grid composition");
    slots = _gridSlots(comp);
    if (!slots.length) throw new Error("This composition has no grid clips");
    _viewsClear(comp);
    slots = _gridSlots(comp);
    if (!slots.length) throw new Error("This composition has no grid clips");
    for (i = 0; i < slots.length; i++) {
        locked = _viewsUnlock(slots[i].shape);
        _viewsBadge(comp, slots[i].shape, _viewsFade(comp, slots[i].shape, slots[i].layer), _viewLabel(i));
        _viewsLock(slots[i].shape, locked);
    }
    word = slots.length === 1 ? " cell" : " cells";
    return '{"ok":true,"message":"' + _esc("Static · " + slots.length + word + " · " + comp.name) + '"}';
}

function _loadLayout(ext) {
    var root = GRID_ROOT;
    if (!root && ext) root = String(ext);
    root = String(root || "").replace(/\\/g, "/").replace(/\/+$/, "");
    if (!root) throw new Error("Panel path is unknown. Reopen the panel.");
    var file = new File(root + "/client/js/layout.js");
    if (!file.exists) throw new Error("Missing layout.js");
    $.evalFile(file);
    if (typeof $.global.gridLayout !== "function" || typeof $.global.gridPair !== "function" || typeof $.global.gridStack !== "function") throw new Error("layout.js did not load");
}

function _parse(spec) {
    if (!spec) return { source: "project" };
    var o;
    try { o = eval("(" + spec + ")"); } catch (e) { return null; }
    if (!o) return null;
    var cols = _int(o.cols, 1, 12, 0);
    var rows = _int(o.rows, 1, 12, 0);
    var focus = String(o.focus || "");
    if (focus !== "timeline" && focus !== "project") focus = "";
    var fit = String(o.fit || "cover") === "fit" ? "fit" : "cover";
    var mode = String(o.layout || "");
    if (mode !== "pair" && mode !== "stack") mode = "grid";
    return {
        cols: cols || 2,
        rows: rows || 2,
        margin: 0,
        band: _int(o.band, 0, 400, 10),
        gap: _int(o.gap, 0, 400, 10),
        separate: !!o.separate,
        stripes: o.stripes !== false,
        fit: fit,
        fill: String(o.fill || "across") === "down" ? "down" : "across",
        focus: focus,
        formats: _formats(o.formats),
        width: _int(o.width, 16, 8000, 1080),
        height: _int(o.height, 16, 8000, 1920),
        fps: _num(o.fps, 1, 120, 30),
        duration: _num(o.duration, 0, 3600, 0),
        essential: !!o.essential,
        on: o.on !== false,
        skip: _skip(o.skip, mode === "stack" ? 3 : (mode === "pair" ? 2 : (cols || 2)), mode === "grid" ? (rows || 2) : 1),
        layout: mode,
        ext: o.ext ? String(o.ext) : ""
    };
}

function _context(hint) {
    var viewer = null;
    try { viewer = app.activeViewer; } catch (e) {}
    if (viewer && viewer.type === ViewerType.VIEWER_COMPOSITION && viewer.active) return "timeline";
    if (hint === "timeline") return "timeline";
    return "project";
}

function _peek(req) {
    var comp = _activeComp();
    var project = _project();
    var timeline = _timeline(comp);
    var focus = _context("");
    var picked = focus === "timeline" ? timeline : project;
    var names = [];
    var i;
    var limit = picked.entries.length < 8 ? picked.entries.length : 8;
    for (i = 0; i < limit; i++) names.push(_name(picked.entries[i]));
    return '{"ok":true'
        + ',"count":' + picked.entries.length
        + ',"focus":"' + focus + '"'
        + ',"projectCount":' + project.entries.length
        + ',"layerCount":' + timeline.entries.length
        + ',"selectedCount":' + (timeline.selected || 0)
        + ',"hasComp":' + (comp ? "true" : "false")
        + ',"comp":"' + _esc(comp ? comp.name : "") + '"'
        + ',"width":' + (comp ? comp.width : 0)
        + ',"height":' + (comp ? comp.height : 0)
        + ',"eg":"' + _egFlag(comp) + '"'
        + ',"views":"' + _viewsFlag(comp) + '"'
        + ',"names":' + _jsonArray(names)
        + '}';
}

function _formats(raw) {
    var known = { "9x16": [1080, 1920], "4x5": [1080, 1350], "1x1": [1080, 1080], "16x9": [1920, 1080] };
    var order = ["9x16", "4x5", "1x1", "16x9"];
    var seen = {};
    var out = [];
    var i;
    var id;
    if (!raw || !raw.length) return out;
    for (i = 0; i < raw.length; i++) {
        id = String(raw[i] && raw[i].label || "");
        if (known[id]) seen[id] = true;
    }
    for (i = 0; i < order.length; i++) {
        id = order[i];
        if (seen[id]) out.push({ label: id, w: known[id][0], h: known[id][1] });
    }
    return out;
}

function _layerSources(entries) {
    var items = [];
    var i;
    var src;
    for (i = 0; i < entries.length; i++) {
        src = null;
        try { src = entries[i].source; } catch (e) {}
        if (src) items.push(src);
    }
    return items;
}

function _build(req) {
    var comp = _activeComp();
    var entries = [];
    var fromTimeline = false;
    var picked;
    var context = _context(req.focus);
    var formats = req.formats || [];
    var titles = [];
    var tail = "";
    var result;
    var i;
    if (context === "timeline") {
        if (!comp && !formats.length) throw new Error("Open a composition, or pick a format");
        if (comp) {
            picked = _pick("timeline", comp, req.layout !== "grid");
            entries = picked.entries;
            fromTimeline = entries.length > 0;
        }
    } else {
        picked = _pick("project", comp);
        entries = picked.entries;
    }
    if (entries.length && req.layout === "grid") _sortName(entries);
    else if (entries.length) entries = _firstClickFirst(entries);

    if (formats.length) {
        if (fromTimeline) entries = _layerSources(entries);
        for (i = 0; i < formats.length; i++) {
            result = _buildOne(req, null, formats[i].w, formats[i].h, entries, false, formats[i].label);
            titles.push(result.title);
            tail = result.tail;
        }
    } else {
        if (!comp) throw new Error("Open a composition, or pick a format");
        result = _buildOne(req, comp, comp.width, comp.height, entries, fromTimeline, "");
        titles.push(result.title);
        tail = result.tail;
    }
    return '{"ok":true,"message":"' + _esc(titles.join(" · ") + tail) + '"}';
}

function _buildOne(req, comp, compW, compH, entries, fromTimeline, label) {
    var layout;
    if (req.layout === "pair") {
        layout = gridPair(compW, compH);
        if (!layout) throw new Error("This frame has no Pair");
    } else if (req.layout === "stack") {
        layout = gridStack(compW, compH);
        if (!layout) throw new Error("This frame has no Stack");
    } else {
        layout = gridLayout({
            cols: req.cols,
            rows: req.rows,
            margin: req.margin,
            band: req.band,
            gap: 0,
            separate: false,
            stripes: true,
            compW: compW,
            compH: compH
        });
    }
    var ordered = gridOrder(layout.cells, layout.cols, layout.rows, req.fill === "down");
    ordered = _withoutSkip(ordered, req.skip);
    if (!ordered.length) throw new Error("Leave at least one cell");
    var blank = !entries.length;
    var placeCount = blank ? ordered.length : (entries.length < ordered.length ? entries.length : ordered.length);

    var base = layout.stack ? "Grid_Stack" : (layout.pair ? "Grid_Pair" : ("Grid_" + layout.cols + "x" + layout.rows));
    if (label) base += "_" + label;
    if (!comp) {
        var folder = _gridFolder();
        var dur = req.duration > 0 ? req.duration : (blank ? 10 : _span(entries, false));
        comp = app.project.items.addComp(_freeName(folder, base), compW, compH, 1, dur, req.fps);
        comp.parentFolder = folder;
    } else {
        comp.name = base;
    }

    var stripeRgb = [1, 1, 1];
    var slots = [];
    var lines = [];
    var i;
    var shortClips = 0;
    var seam;
    var lineName;
    var slot;
    var emptySrc = blank ? _emptySolid(comp) : null;

    for (i = 0; i < ordered.length; i++) {
        slot = { matte: _window(comp, i + 1, ordered[i], layout.cols, layout.rows), layer: null, ctrl: null, endsEarly: false, front: !!ordered[i].front };
        if (i < placeCount) {
            if (blank) {
                _placeEmpty(comp, emptySrc, ordered[i], req.fit, layout.cols, layout.rows, slot, i + 1);
            } else {
                _placeSlot(comp, entries[i], ordered[i], fromTimeline, req.fit, layout.cols, layout.rows, slot);
                if (slot.endsEarly) shortClips++;
            }
        }
        slots.push(slot);
    }

    for (i = 0; i < layout.stripes.length; i++) {
        seam = layout.stripes[i];
        lineName = _lineName(seam.axis, layout.stripes, i);
        lines.push(_strokeLine(comp, lineName, seam, stripeRgb));
    }

    var control = _control(comp, req.band, !!layout.pair || !!layout.stack);
    _linkControls(control, slots, lines);
    for (i = 0; i < slots.length; i++) slots[i].stroke = _cellStroke(comp, slots[i].matte.layer, control.name);

    var stack = [];
    for (i = 0; i < lines.length; i++) stack.push(lines[i]);
    for (i = 0; i < slots.length; i++) {
        if (slots[i].stroke) stack.push(slots[i].stroke);
        stack.push(slots[i].matte.layer);
        if (slots[i].ctrl) stack.push(slots[i].ctrl);
        if (slots[i].layer) stack.push(slots[i].layer);
    }
    for (i = stack.length - 1; i >= 0; i--) stack[i].moveToBeginning();
    _raiseFront(slots);
    control.moveToBeginning();

    for (i = 0; i < slots.length; i++) {
        if (!slots[i].layer || !slots[i].ctrl) continue;
        slots[i].layer.parent = slots[i].ctrl;
        _setMatte(slots[i].layer, slots[i].matte.layer);
    }
    var egAdded = 0;
    var egSkipped = false;
    var ctrlCount = 0;
    if (req.essential) {
        for (i = 0; i < slots.length; i++) {
            if (slots[i].ctrl) ctrlCount++;
        }
        if (ctrlCount) {
            try { comp.openInEssentialGraphics(); } catch (eEgOpen) {}
            try { comp.motionGraphicsTemplateName = comp.name; } catch (eEgName) {}
            for (i = 0; i < slots.length; i++) {
                if (!slots[i].ctrl) continue;
                try {
                    if (_addEG(comp, slots[i].ctrl)) egAdded++;
                    else egSkipped = true;
                } catch (eEg) {
                    egSkipped = true;
                }
            }
        }
    }

    var move = _gridMover(comp);
    _parentToMover(move, slots, lines);
    _linkGap(control, slots, lines, layout.cols, layout.rows);

    if (layout.pair) _placePairLabels(comp, slots);
    control.moveToBeginning();
    move.moveToBeginning();

    try { comp.openInViewer(); } catch (eOpen) {}
    _selectCtrls(comp, [], null);
    try { move.selected = true; } catch (eMoveSel) {}
    _lockMattes(slots);

    var extra = entries.length - placeCount;
    var shown = layout.stack ? "Stack" : (layout.pair ? "Pair" : (layout.cols + "×" + layout.rows));
    if (label) shown += " " + label.replace("x", ":");
    var title = blank ? "Empty " + shown : shown + " · " + placeCount + (placeCount === 1 ? " clip" : " clips");
    title += " · " + comp.name;
    if (!blank && extra > 0) title += " · left out " + extra;
    if (shortClips > 0) title += " · shorter " + shortClips;
    if (req.essential && ctrlCount && (egSkipped || egAdded !== ctrlCount)) title += " · Essential Graphics failed";

    return { title: title, tail: "" };
}

/* Resize the open grid. Clips stay in their cells. The frame and the seams rebuild. */
function _reflow(req) {
    var comp = _activeComp();
    var fmt;
    var oldW;
    var oldH;
    var newW;
    var newH;
    var found;
    var mode;
    var layout;
    var band;
    var move;
    var control;
    var oldCenter;
    var newCenter;
    var drag;
    var owned;
    var i;
    var win;
    var cell;
    var corner;
    var spot;
    var parentPos;
    var matte;
    var clip;
    var fit;
    var place;
    var wh;
    var xform;
    var seams;
    var line;
    var seam;
    var shown;
    var held;
    var missed;
    if (!comp) throw new Error("Open the grid composition");
    fmt = (req.formats && req.formats.length) ? req.formats[0] : null;
    if (!fmt) throw new Error("Pick a format");
    newW = fmt.w;
    newH = fmt.h;
    if (!(newW >= 16) || !(newH >= 16)) throw new Error("Frame is too small");
    found = _gridFrame(comp);
    if (!found.windows.length) throw new Error("This composition has no grid");
    oldW = comp.width;
    oldH = comp.height;
    mode = _gridMode(comp, found);
    band = _lineWidth(found.control);
    if (mode === "pair") {
        layout = gridPair(newW, newH);
        if (!layout) throw new Error("This frame has no Pair");
    } else if (mode === "stack") {
        layout = gridStack(newW, newH);
        if (!layout) throw new Error("This frame has no Stack");
    } else {
        layout = gridLayout({
            cols: found.cols,
            rows: found.rows,
            margin: 0,
            band: band > 0 ? band : 1,
            gap: 0,
            separate: false,
            stripes: true,
            compW: newW,
            compH: newH
        });
    }
    move = found.move;
    control = found.control;
    if (!control) throw new Error("This grid has no CONTROL");
    if (move) _gridMoveStill(move);
    oldCenter = [oldW / 2, oldH / 2];
    newCenter = [newW / 2, newH / 2];
    drag = move ? [_layerPos(move)[0] - oldCenter[0], _layerPos(move)[1] - oldCenter[1]] : [0, 0];
    spot = _layerPos(control);
    owned = {};
    if (move) owned[move.index] = true;
    if (control) owned[control.index] = true;
    for (i = 0; i < found.windows.length; i++) owned[found.windows[i].layer.index] = true;
    for (i = 0; i < found.nulls.length; i++) owned[found.nulls[i].index] = true;
    for (i = 0; i < found.lines.length; i++) owned[found.lines[i].index] = true;
    for (i = 0; i < found.windows.length; i++) {
        clip = _clipFor(comp, found.windows[i].layer);
        if (clip) owned[clip.index] = true;
    }

    if (oldW !== newW || oldH !== newH) {
        comp.width = newW;
        comp.height = newH;
        if (move) _setVec2(move.property("ADBE Transform Group").property("ADBE Position"), newCenter[0] + drag[0], newCenter[1] + drag[1], "Move position");
        _setVec2(control.property("ADBE Transform Group").property("ADBE Position"), newCenter[0] + (spot[0] - oldCenter[0]), newCenter[1] + (spot[1] - oldCenter[1]), "CONTROL position");
    }

    missed = [];
    for (i = 0; i < found.windows.length; i++) {
        win = found.windows[i];
        try {
            cell = _cellBy(layout.cells, win.col, win.row);
            if (!cell) throw new Error("No cell for row " + (win.row + 1) + ", column " + (win.col + 1));
            corner = gridCorner(cell.col, cell.row, layout.cols, layout.rows);
            parentPos = _cellSpot(cell, corner);
            if (win.layer.parent) {
                if (!move || win.layer.parent.index !== move.index) throw new Error("Grid windows must stay parented to Move");
                parentPos = [parentPos[0] - newCenter[0], parentPos[1] - newCenter[1]];
            } else {
                parentPos = [parentPos[0] + drag[0], parentPos[1] + drag[1]];
            }
            matte = { w: cell.w, h: cell.h, hx: corner.hx, hy: corner.hy, col: cell.col, row: cell.row };
            _viewsUnlock(win.layer);
            _setRectBase(win.layer, cell.w, cell.h);
            _setBaseThenExpr(win.layer.property("ADBE Transform Group").property("ADBE Anchor Point"), function (prop) {
                _setVec2(prop, corner.hx * cell.w / 2, corner.hy * cell.h / 2, win.layer.name + " anchor");
            }, _windowAnchorExpr(control ? control.name : "CONTROL", matte));
            _setBaseThenExpr(win.layer.property("ADBE Transform Group").property("ADBE Position"), function (prop) {
                _setVec2(prop, parentPos[0], parentPos[1], win.layer.name + " position");
            }, _windowPositionExpr(control ? control.name : "CONTROL", matte, layout.cols, layout.rows));
            if (win.locked) {
                try { win.layer.locked = true; } catch (eLock) {}
            }
            if (win.knob) {
                held = _viewsUnlock(win.knob);
                _setBaseKeepExpr(win.knob.property("ADBE Transform Group").property("ADBE Position"), function (prop) {
                    _setVec2(prop, parentPos[0], parentPos[1], win.knob.name + " position");
                });
                if (held) {
                    try { win.knob.locked = true; } catch (eNull) {}
                }
            }
            clip = _clipFor(comp, win.layer);
            if (clip && clip.source) {
                fit = _clipFit(clip);
                wh = _wh(clip.source);
                place = gridPlacement(wh[0], wh[1], cell, fit, corner);
                held = _viewsUnlock(clip);
                xform = clip.property("ADBE Transform Group");
                _setUnderStill(xform.property("ADBE Scale"), function (prop) {
                    _setScale(prop, place.scale, clip.name + " scale");
                });
                _setUnderStill(xform.property("ADBE Anchor Point"), function (prop) {
                    _setVec2(prop, place.anchor[0], place.anchor[1], clip.name + " anchor");
                });
                if (held) {
                    try { clip.locked = true; } catch (eClip) {}
                }
            }
        } catch (eCell) {
            missed.push(win.layer.name);
            try { if (win.locked) win.layer.locked = true; } catch (eRelock) {}
        }
    }

    seams = layout.stripes || [];
    for (i = 0; i < found.lines.length && i < seams.length; i++) {
        line = found.lines[i];
        seam = seams[i];
        held = _viewsUnlock(line);
        if (line.parent && move && line.parent.index === move.index) {
            _setVec2(line.property("ADBE Transform Group").property("ADBE Position"), -newCenter[0], -newCenter[1], line.name + " position");
        } else if (!line.parent) {
            _setVec2(line.property("ADBE Transform Group").property("ADBE Position"), 0, 0, line.name + " position");
        }
        _setLinePath(line, seam);
        if (held) {
            try { line.locked = true; } catch (eLine) {}
        }
    }

    if (oldW !== newW || oldH !== newH) _reflowLoose(comp, owned, oldW, oldH, newW, newH);
    _renameFrame(comp, fmt.label);

    shown = fmt.label ? String(fmt.label).replace("x", ":") : (newW + "×" + newH);
    shown += " · " + newW + "×" + newH + " · " + comp.name;
    if (missed.length) shown += " · skipped " + missed.join(", ");
    return '{"ok":true,"message":"' + _esc(shown) + '"}';
}

function _gridFrame(comp) {
    var windows = [];
    var nulls = [];
    var vert = [];
    var horz = [];
    var move = null;
    var control = null;
    var i;
    var layer;
    var cell;
    var name;
    var cols;
    var rows;
    var n;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        name = String(layer.name);
        if (name === "Move" && layer.nullLayer) move = layer;
        else if (name === "CONTROL" && layer.nullLayer) control = layer;
        else if (name.indexOf("Vertical Line") === 0) vert.push(layer);
        else if (name.indexOf("Horizontal Line") === 0) horz.push(layer);
        else if (layer.nullLayer && layer.comment && String(layer.comment).indexOf("Row ") === 0) nulls.push(layer);
        if (layer.matchName !== "ADBE Vector Layer") continue;
        n = parseInt(name, 10);
        if (String(n) !== name) continue;
        if (!_rectSize(layer)) continue;
        cell = _commentCell(layer.comment);
        if (!cell) continue;
        windows.push({
            layer: layer,
            col: cell.col,
            row: cell.row,
            locked: !!layer.locked,
            knob: null
        });
    }
    cols = 0;
    rows = 0;
    for (i = 0; i < windows.length; i++) {
        if (windows[i].col + 1 > cols) cols = windows[i].col + 1;
        if (windows[i].row + 1 > rows) rows = windows[i].row + 1;
        windows[i].knob = _nullFor(nulls, windows[i].layer.comment);
    }
    vert.sort(_lineSort);
    horz.sort(_lineSort);
    if (vert.length + 1 > cols) cols = vert.length + 1;
    if (horz.length + 1 > rows) rows = horz.length + 1;
    return {
        windows: windows,
        nulls: nulls,
        lines: vert.concat(horz),
        move: move,
        control: control,
        cols: cols || 1,
        rows: rows || 1
    };
}

function _gridMode(comp, found) {
    var name = String(comp.name);
    if (name.indexOf("Grid_Stack") === 0) return "stack";
    if (name.indexOf("Grid_Pair") === 0) return "pair";
    if (!found.lines.length && found.cols === 3 && found.rows === 1) return "stack";
    if (!found.lines.length && found.cols === 2 && found.rows === 1) return "pair";
    return "grid";
}

function _commentCell(text) {
    var bits = String(text || "").match(/Row\s+(\d+)\s*,\s*column\s+(\d+)/i);
    var row;
    var col;
    if (!bits) return null;
    row = parseInt(bits[1], 10) - 1;
    col = parseInt(bits[2], 10) - 1;
    if (!(row >= 0) || !(col >= 0)) return null;
    return { row: row, col: col };
}

function _nullFor(nulls, comment) {
    var i;
    for (i = 0; i < nulls.length; i++) {
        if (String(nulls[i].comment) === String(comment)) return nulls[i];
    }
    return null;
}

function _lineSort(a, b) {
    return _lineIndex(a.name) - _lineIndex(b.name);
}

function _lineIndex(name) {
    var bits = String(name).match(/(\d+)\s*$/);
    if (!bits) return 1;
    return parseInt(bits[1], 10);
}

function _lineWidth(control) {
    var fx;
    var effect;
    var value;
    if (!control) return 10;
    try { fx = control.property("ADBE Effect Parade"); } catch (e) { return 10; }
    try { effect = fx.property("Line Width"); } catch (e2) { effect = null; }
    if (!effect) return 10;
    try { value = effect.property("ADBE Slider Control-0001").value; } catch (e3) { return 10; }
    if (!(value > 0)) return 10;
    return value;
}

function _gridMoveStill(move) {
    var xform = move.property("ADBE Transform Group");
    var scale;
    var rot = 0;
    scale = xform.property("ADBE Scale").value;
    try { rot = xform.property("ADBE Rotate Z").value; } catch (e) {}
    if (Math.abs(scale[0] - 100) > 0.5 || Math.abs(scale[1] - 100) > 0.5 || Math.abs(rot) > 0.5) {
        throw new Error("Set Move back to 100% and 0° before changing the frame");
    }
}

function _layerPos(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Position").value;
}

function _cellBy(cells, col, row) {
    var i;
    for (i = 0; i < cells.length; i++) {
        if (cells[i].col === col && cells[i].row === row) return cells[i];
    }
    return null;
}

function _cellSpot(cell, corner) {
    var x = cell.cx;
    var y = cell.cy;
    if (corner.hx < 0) x = cell.x;
    else if (corner.hx > 0) x = cell.x + cell.w;
    if (corner.hy < 0) y = cell.y;
    else if (corner.hy > 0) y = cell.y + cell.h;
    return [x, y];
}

function _clipFor(comp, shape) {
    var i;
    var layer;
    var matte;
    var src;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer === shape || layer.nullLayer) continue;
        try { if (_viewsTagged(layer)) continue; } catch (e) {}
        matte = null;
        try { matte = layer.trackMatteLayer; } catch (e2) {}
        if (!matte || (matte !== shape && matte.index !== shape.index)) continue;
        src = null;
        try { src = layer.source; } catch (e3) {}
        if (src) return layer;
    }
    return null;
}

function _clipFit(layer) {
    var wh;
    var anchor;
    try { wh = _wh(layer.source); } catch (e) { return "cover"; }
    if (!(wh[0] > 0) || !(wh[1] > 0)) return "cover";
    anchor = layer.property("ADBE Transform Group").property("ADBE Anchor Point").value;
    if (Math.abs(anchor[0] - wh[0] / 2) / wh[0] < 0.2 && Math.abs(anchor[1] - wh[1] / 2) / wh[1] < 0.2) return "fit";
    return "cover";
}

/* Still value under an expression. Keyframes stay. The expression is put back even if the write fails. */
function _exprState(prop) {
    var expr = "";
    var on = false;
    var keys = 0;
    try { expr = String(prop.expression || ""); } catch (e) {}
    try { on = !!prop.expressionEnabled && !!expr; } catch (e2) {}
    try { keys = prop.numKeys; } catch (e3) {}
    return { expr: expr, on: on, keys: keys };
}

function _restoreExpr(prop, state) {
    if (!state || !state.expr) return;
    try { prop.expression = state.expr; } catch (e) {}
    try { prop.expressionEnabled = state.on; } catch (e2) {}
}

function _setUnderStill(prop, writer) {
    var state = _exprState(prop);
    if (state.keys > 0) return;
    if (state.on) {
        try { prop.expressionEnabled = false; } catch (e) {}
    }
    try {
        writer(prop);
    } finally {
        _restoreExpr(prop, state);
    }
}

function _setBaseKeepExpr(prop, writer) {
    var state = _exprState(prop);
    if (state.keys > 0) return;
    if (state.on) {
        try { prop.expressionEnabled = false; } catch (e) {}
    }
    try {
        writer(prop);
    } finally {
        _restoreExpr(prop, state);
    }
}

function _setBaseThenExpr(prop, writer, expression) {
    var state = _exprState(prop);
    if (state.on) {
        try { prop.expressionEnabled = false; } catch (e) {}
    }
    try {
        writer(prop);
    } catch (eW) {
        _restoreExpr(prop, state);
        throw eW;
    }
    if (expression) {
        try { prop.expression = expression; } catch (e2) {}
    }
}

function _rectProp(layer) {
    var contents;
    var group;
    var vectors;
    var prop;
    var i;
    var j;
    try { contents = layer.property("ADBE Root Vectors Group"); } catch (e) { return null; }
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e2) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName === "ADBE Vector Shape - Rect") return prop.property("ADBE Vector Rect Size");
        }
    }
    return null;
}

function _setRectBase(layer, w, h) {
    var prop = _rectProp(layer);
    if (!prop) throw new Error(layer.name + " has no window");
    _setBaseKeepExpr(prop, function (size) {
        size.setValue([w, h]);
    });
}

function _setLinePath(layer, seam) {
    var contents;
    var group;
    var vectors;
    var prop;
    var i;
    var j;
    var x = seam.x + seam.w / 2;
    var y = seam.y + seam.h / 2;
    var shape = new Shape();
    if (seam.axis === "v") shape.vertices = [[x, seam.y], [x, seam.y + seam.h]];
    else shape.vertices = [[seam.x, y], [seam.x + seam.w, y]];
    shape.inTangents = [[0, 0], [0, 0]];
    shape.outTangents = [[0, 0], [0, 0]];
    shape.closed = false;
    contents = layer.property("ADBE Root Vectors Group");
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName !== "ADBE Vector Shape - Group") continue;
            _setBaseKeepExpr(prop.property("ADBE Vector Shape"), function (path) {
                path.setValue(shape);
            });
            return;
        }
    }
}

function _reflowLoose(comp, owned, oldW, oldH, newW, newH) {
    var sx = newW / oldW;
    var sy = newH / oldH;
    var i;
    var layer;
    var pos;
    var locked;
    if (Math.abs(sx - 1) < 0.0001 && Math.abs(sy - 1) < 0.0001) return;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (owned[layer.index]) continue;
        if (layer.parent) continue;
        if (layer.matchName === "ADBE Camera Layer" || layer.matchName === "ADBE Light Layer") continue;
        pos = null;
        try { pos = layer.property("ADBE Transform Group").property("ADBE Position"); } catch (e) {}
        if (!pos) continue;
        locked = _viewsUnlock(layer);
        try { _scalePos(pos, sx, sy); } catch (ePos) {}
        if (locked) {
            try { layer.locked = true; } catch (eLock) {}
        }
    }
}

function _scalePos(prop, sx, sy) {
    var expr = "";
    var cur;
    var i;
    var v;
    var group;
    var xp;
    var yp;
    try { expr = String(prop.expression || ""); } catch (e) {}
    try { if (prop.expressionEnabled && expr) return; } catch (e2) {}
    try {
        if (prop.dimensionsSeparated) {
            group = prop.propertyGroup(1);
            xp = group.property(prop.matchName + "_0");
            yp = group.property(prop.matchName + "_1");
            if (xp && yp) {
                _scaleAxis(xp, sx);
                _scaleAxis(yp, sy);
            }
            return;
        }
    } catch (eSep) {}
    if (prop.numKeys > 0) {
        for (i = 1; i <= prop.numKeys; i++) {
            v = prop.keyValue(i);
            if (v.length > 2) prop.setValueAtKey(i, [v[0] * sx, v[1] * sy, v[2]]);
            else prop.setValueAtKey(i, [v[0] * sx, v[1] * sy]);
        }
        return;
    }
    cur = prop.value;
    if (cur && cur.length > 2) prop.setValue([cur[0] * sx, cur[1] * sy, cur[2]]);
    else prop.setValue([cur[0] * sx, cur[1] * sy]);
}

function _scaleAxis(prop, scale) {
    var expr = "";
    var i;
    var v;
    try { expr = String(prop.expression || ""); } catch (e) {}
    try { if (prop.expressionEnabled && expr) return; } catch (e2) {}
    if (prop.numKeys > 0) {
        for (i = 1; i <= prop.numKeys; i++) {
            v = prop.keyValue(i);
            prop.setValueAtKey(i, v * scale);
        }
        return;
    }
    prop.setValue(prop.value * scale);
}

function _renameFrame(comp, label) {
    var name;
    var next;
    if (!label) return;
    name = String(comp.name);
    if (!/_(9x16|4x5|1x1|16x9)$/.test(name)) return;
    next = name.replace(/_(9x16|4x5|1x1|16x9)$/, "_" + label);
    if (next !== name) comp.name = next;
}

function _replace(req) {
    var comp = _activeComp();
    var files;
    var slots;
    var targets;
    var i;
    var src;
    var clipName;
    var layer;
    var ctrl;
    if (!comp) throw new Error("Open the grid composition");
    files = _project().entries;
    if (!files.length) throw new Error("Select the new files in Project");
    _sortName(files);
    slots = _gridSlots(comp);
    if (!slots.length) throw new Error("This composition has no grid clips");
    targets = _chosenSlots(slots);
    if (files.length > targets.length) {
        if (targets.length < slots.length) throw new Error(targets.length + " clips selected, " + files.length + " files selected");
        throw new Error("Grid has " + slots.length + " clips, " + files.length + " files selected");
    }
    for (i = 0; i < files.length; i++) {
        src = _clipComp(files[i], comp);
        clipName = _name(files[i]);
        layer = targets[i].layer;
        if (layer.source !== src) {
            try { layer.replaceSource(src, false); } catch (eRep) {
                throw new Error("Could not replace " + clipName + ". A composition cannot contain itself.");
            }
        }
        layer.name = src.name;
        layer.comment = targets[i].shape.comment;
        ctrl = layer.parent;
        if (ctrl) ctrl.name = clipName + " Null 1";
        _refitClip(layer, targets[i].shape, src, req.fit);
        if (_isStill(files[i])) {
            layer.inPoint = 0;
            layer.outPoint = comp.duration;
        }
    }
    return '{"ok":true,"message":"' + _esc("Replaced " + files.length + (files.length < slots.length ? " of " + slots.length : "") + " clips in " + comp.name) + '"}';
}

function _chosenSlots(slots) {
    var picked = [];
    var i;
    for (i = 0; i < slots.length; i++) {
        if (_slotSelected(slots[i])) picked.push(slots[i]);
    }
    return picked.length ? picked : slots;
}

function _slotSelected(slot) {
    var parent;
    try { if (slot.layer.selected) return true; } catch (e) {}
    try { if (slot.shape.selected) return true; } catch (e2) {}
    try {
        parent = slot.layer.parent;
        if (parent && parent.selected) return true;
    } catch (e3) {}
    return false;
}

function _gridSlots(comp) {
    var shapes = [];
    var slots = [];
    var i;
    var layer;
    var n;
    var video;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer.matchName !== "ADBE Vector Layer") continue;
        n = parseInt(layer.name, 10);
        if (String(n) !== String(layer.name)) continue;
        if (!_rectSize(layer)) continue;
        shapes.push(layer);
    }
    shapes.sort(function (a, b) { return parseInt(a.name, 10) - parseInt(b.name, 10); });
    for (i = 0; i < shapes.length; i++) {
        video = _mattedBy(comp, shapes[i]);
        if (video) slots.push({ shape: shapes[i], layer: video });
    }
    return slots;
}

function _mattedBy(comp, shape) {
    var i;
    var layer;
    var matte;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer === shape || layer.nullLayer) continue;
        matte = null;
        try { matte = layer.trackMatteLayer; } catch (e) {}
        if (matte && (matte === shape || matte.index === shape.index)) return layer;
    }
    return null;
}

function _rectSize(layer) {
    var contents;
    var group;
    var vectors;
    var prop;
    var size;
    var i;
    var j;
    try { contents = layer.property("ADBE Root Vectors Group"); } catch (e) { return null; }
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e2) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName !== "ADBE Vector Shape - Rect") continue;
            size = prop.property("ADBE Vector Rect Size").value;
            if (size && size[0] > 0 && size[1] > 0) return size;
        }
    }
    return null;
}

function _refitClip(layer, shape, src, fit) {
    var wh = _wh(src);
    var size = _rectSize(shape);
    var xform = shape.property("ADBE Transform Group");
    var anchor = xform.property("ADBE Anchor Point").value;
    var pos = xform.property("ADBE Position").value;
    var corner;
    var w;
    var h;
    var x;
    var y;
    var cell;
    var place;
    var local;
    if (!size) throw new Error("Grid window has no size");
    corner = {
        hx: anchor[0] > 1 ? 1 : (anchor[0] < -1 ? -1 : 0),
        hy: anchor[1] > 1 ? 1 : (anchor[1] < -1 ? -1 : 0)
    };
    w = size[0];
    h = size[1];
    x = pos[0];
    y = pos[1];
    if (corner.hx > 0) x = pos[0] - w;
    else if (corner.hx === 0) x = pos[0] - w / 2;
    if (corner.hy > 0) y = pos[1] - h;
    else if (corner.hy === 0) y = pos[1] - h / 2;
    cell = { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2 };
    place = gridPlacement(wh[0], wh[1], cell, fit, corner);
    local = layer.property("ADBE Transform Group");
    _setScale(local.property("ADBE Scale"), place.scale, layer.name + " scale");
    _setVec2(local.property("ADBE Anchor Point"), place.anchor[0], place.anchor[1], layer.name + " anchor");
    if (layer.parent) _setVec2(local.property("ADBE Position"), 0, 0, layer.name + " position");
    else _setVec2(local.property("ADBE Position"), place.position[0], place.position[1], layer.name + " position");
}

function _placeSlot(comp, entry, cell, fromTimeline, fit, cols, rows, slot) {
    var raw = fromTimeline ? entry.source : entry;
    var clipName = _name(fromTimeline ? entry : raw);
    var src = _clipComp(raw, comp);
    var wh = _wh(src);
    var corner = gridCorner(cell.col, cell.row, cols, rows);
    var place = gridPlacement(wh[0], wh[1], cell, fit, corner);
    var layer;
    var endsEarly = false;
    var keepLayer = fromTimeline && raw === src;

    if (fromTimeline && entry.locked) throw new Error("Unlock the layers first");

    if (keepLayer) {
        try { if (entry.parent) entry.parent = null; } catch (eParent) {}
        layer = entry;
    } else {
        try {
            layer = comp.layers.add(src);
        } catch (eAdd) {
            throw new Error("Could not add " + clipName + ". A composition cannot contain itself.");
        }
        layer.startTime = 0;
        if (_isStill(raw)) {
            layer.inPoint = 0;
            layer.outPoint = comp.duration;
        } else if (src.duration < comp.duration - 0.05) {
            endsEarly = true;
        }
        if (fromTimeline) {
            try { entry.remove(); } catch (eRemove) {}
        }
    }

    var xform = layer.property("ADBE Transform Group");
    _setScale(xform.property("ADBE Scale"), place.scale, clipName + " scale");
    _setVec2(xform.property("ADBE Anchor Point"), place.anchor[0], place.anchor[1], clipName + " anchor");
    _setVec2(xform.property("ADBE Position"), place.position[0], place.position[1], clipName + " position");

    slot.layer = layer;
    slot.ctrl = _null(comp, clipName + " Null 1", place.position[0], place.position[1], 1, "Row " + (cell.row + 1) + ", column " + (cell.col + 1));
    slot.endsEarly = endsEarly;
}

function _placeEmpty(comp, src, cell, fit, cols, rows, slot, number) {
    var name = "Empty " + number;
    var wh = _wh(src);
    var corner = gridCorner(cell.col, cell.row, cols, rows);
    var place = gridPlacement(wh[0], wh[1], cell, fit, corner);
    var layer = comp.layers.add(src);
    var xform;
    layer.name = name;
    layer.comment = "Row " + (cell.row + 1) + ", column " + (cell.col + 1);
    layer.startTime = 0;
    layer.inPoint = 0;
    layer.outPoint = comp.duration;
    xform = layer.property("ADBE Transform Group");
    _setScale(xform.property("ADBE Scale"), place.scale, name + " scale");
    _setVec2(xform.property("ADBE Anchor Point"), place.anchor[0], place.anchor[1], name + " anchor");
    _setVec2(xform.property("ADBE Position"), place.position[0], place.position[1], name + " position");
    slot.layer = layer;
    slot.ctrl = _null(comp, String(number) + " Null 1", place.position[0], place.position[1], 1, layer.comment);
}

function _emptySolid(comp) {
    var folder = _gridFolder();
    var i;
    var item;
    var layer;
    var src;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (!(item instanceof FootageItem)) continue;
        if (item.parentFolder !== folder) continue;
        if (item.name.indexOf("Empty") !== 0) continue;
        try {
            if (!(item.mainSource instanceof SolidSource)) continue;
        } catch (eSolid) { continue; }
        if (item.width === comp.width && item.height === comp.height) return item;
    }
    layer = comp.layers.addSolid([0.55, 0.55, 0.55], "Empty", comp.width, comp.height, comp.pixelAspect, comp.duration);
    src = layer.source;
    src.parentFolder = folder;
    layer.remove();
    return src;
}

function _window(comp, number, cell, cols, rows) {
    var corner = gridCorner(cell.col, cell.row, cols, rows);
    var posX = cell.cx;
    var posY = cell.cy;
    var name = String(number);
    var layer = comp.layers.addShape();
    var contents;
    var group;
    var vectors;
    var rect;
    var fill;
    var xform;
    if (corner.hx < 0) posX = cell.x;
    else if (corner.hx > 0) posX = cell.x + cell.w;
    if (corner.hy < 0) posY = cell.y;
    else if (corner.hy > 0) posY = cell.y + cell.h;
    layer.name = name;
    layer.label = 9;
    layer.comment = "Row " + (cell.row + 1) + ", column " + (cell.col + 1);
    layer.inPoint = 0;
    layer.outPoint = comp.duration;
    contents = layer.property("ADBE Root Vectors Group");
    group = contents.addProperty("ADBE Vector Group");
    group.name = "Window";
    vectors = group.property("ADBE Vectors Group");
    rect = vectors.addProperty("ADBE Vector Shape - Rect");
    rect.name = "Rect";
    rect.property("ADBE Vector Rect Size").setValue([cell.w, cell.h]);
    rect.property("ADBE Vector Rect Position").setValue([0, 0]);
    fill = vectors.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue([0.55, 0.55, 0.55]);
    xform = layer.property("ADBE Transform Group");
    _setVec2(xform.property("ADBE Anchor Point"), corner.hx * cell.w / 2, corner.hy * cell.h / 2, name + " anchor");
    _setVec2(xform.property("ADBE Position"), posX, posY, name + " position");
    try { layer.collapseTransformation = true; } catch (eCol) {}
    return { layer: layer, x: posX, y: posY, col: cell.col, row: cell.row, w: cell.w, h: cell.h, hx: corner.hx, hy: corner.hy };
}

function _cellStroke(comp, matte, controlName) {
    var name = matte.name + " Stroke";
    var layer = comp.layers.addShape();
    var contents;
    var group;
    var vectors;
    var rect;
    var stroke;
    var xform;
    var ref = 'thisComp.layer("' + _escExpr(matte.name) + '")';
    var ctrl = 'thisComp.layer("' + _escExpr(controlName) + '")';
    layer.name = name;
    layer.label = 11;
    layer.comment = matte.comment;
    layer.inPoint = 0;
    layer.outPoint = comp.duration;
    contents = layer.property("ADBE Root Vectors Group");
    group = contents.addProperty("ADBE Vector Group");
    group.name = "Stroke";
    vectors = group.property("ADBE Vectors Group");
    rect = vectors.addProperty("ADBE Vector Shape - Rect");
    rect.name = "Rect";
    rect.property("ADBE Vector Rect Size").setValue([100, 100]);
    rect.property("ADBE Vector Rect Position").setValue([0, 0]);
    rect.property("ADBE Vector Rect Size").expression = ref + '.content("Window").content("Rect").size';
    rect.property("ADBE Vector Rect Roundness").expression = ref + '.content("Window").content("Rect").roundness';
    stroke = vectors.addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").expression = _skFxOrExpr(ctrl, "Grid", "Stroke Color", "Stroke Color", "Color");
    stroke.property("ADBE Vector Stroke Width").expression = _skFxOrExpr(ctrl, "Grid", "Stroke Width");
    stroke.property("ADBE Vector Stroke Line Cap").setValue(2);
    stroke.property("ADBE Vector Stroke Line Join").setValue(2);
    xform = layer.property("ADBE Transform Group");
    xform.property("ADBE Anchor Point").expression = ref + ".transform.anchorPoint";
    xform.property("ADBE Position").expression = ref + ".transform.position";
    xform.property("ADBE Opacity").expression = _skFxOrExpr(ctrl, "Grid", "Stroke", "Stroke", "Checkbox") + "*100";
    try { layer.collapseTransformation = true; } catch (eStroke) {}
    return layer;
}

function _gridMover(comp) {
    var layer = comp.layers.addNull();
    var xform = layer.property("ADBE Transform Group");
    layer.name = "Move";
    layer.label = 14;
    layer.comment = "Drag to move the grid";
    _setVec2(xform.property("ADBE Anchor Point"), 0, 0, "Move anchor");
    _setVec2(xform.property("ADBE Position"), comp.width / 2, comp.height / 2, "Move position");
    return layer;
}

function _parentToMover(parent, slots, lines) {
    var i;
    var slot;
    for (i = 0; i < lines.length; i++) {
        try { lines[i].parent = parent; } catch (eLine) {}
    }
    for (i = 0; i < slots.length; i++) {
        slot = slots[i];
        if (slot.stroke) {
            try { slot.stroke.parent = parent; } catch (eStroke) {}
        }
        if (slot.matte && slot.matte.layer) {
            try { slot.matte.layer.parent = parent; } catch (eMatte) {}
        }
        if (slot.ctrl) {
            try { slot.ctrl.parent = parent; } catch (eCtrl) {}
        }
    }
}

function _control(comp, band, pair) {
    var layer = comp.layers.addNull();
    var fx;
    var xform;
    layer.name = "CONTROL";
    layer.label = 10;
    layer.comment = pair
        ? "Roundness, gap, inside, shape color, stroke"
        : "Roundness, gap, inside, shape color, lines, line color, line width, stroke";
    xform = layer.property("ADBE Transform Group");
    _setVec2(xform.property("ADBE Anchor Point"), 0, 0, "CONTROL anchor");
    _setVec2(xform.property("ADBE Position"), comp.width / 2, comp.height / 2, "CONTROL position");
    fx = _skApplyCompact(layer, "grid-control.ffx", "Pseudo/ZKGrid", "Grid");
    _skSetCompact(fx, "Pseudo/ZKGrid", "0001", pair ? 50 : 0);
    if (!pair) _skSetCompact(fx, "Pseudo/ZKGrid", "0007", band);
    _skSetCompact(fx, "Pseudo/ZKGrid", "0010", pair ? 4 : 0);
    return layer;
}

function _slider(fx, name, value) {
    var effect = fx.addProperty("ADBE Slider Control");
    effect.name = name;
    effect.property("ADBE Slider Control-0001").setValue(value);
}

function _checkControl(fx, name, on) {
    var effect = fx.addProperty("ADBE Checkbox Control");
    effect.name = name;
    effect.property("ADBE Checkbox Control-0001").setValue(on ? 1 : 0);
}

function _colorControl(fx, name, rgba) {
    var effect = fx.addProperty("ADBE Color Control");
    effect.name = name;
    effect.property("ADBE Color Control-0001").setValue(rgba);
}

function _linkControls(control, slots, lines) {
    var name = control.name;
    var roundness = _fxExpr(name, "Roundness", "Slider");
    var shapeColor = _fxExpr(name, "Shape Color", "Color");
    var lineColor = _fxExpr(name, "Line Color", "Color");
    var lineWidth = _fxExpr(name, "Line Width", "Slider");
    var lineOpacity = _fxExpr(name, "Lines", "Checkbox") + "*100";
    var i;
    for (i = 0; i < slots.length; i++) _linkWindow(slots[i].matte.layer, roundness, shapeColor);
    for (i = 0; i < lines.length; i++) _linkLine(lines[i], lineColor, lineWidth, lineOpacity);
}

function _linkWindow(layer, roundness, shapeColor) {
    var contents = layer.property("ADBE Root Vectors Group");
    var group;
    var vectors;
    var prop;
    var i;
    var j;
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName === "ADBE Vector Shape - Rect") prop.property("ADBE Vector Rect Roundness").expression = roundness;
            else if (prop.matchName === "ADBE Vector Graphic - Fill") prop.property("ADBE Vector Fill Color").expression = shapeColor;
        }
    }
}

function _linkLine(layer, lineColor, lineWidth, lineOpacity) {
    var contents = layer.property("ADBE Root Vectors Group");
    var group;
    var vectors;
    var prop;
    var i;
    var j;
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName !== "ADBE Vector Graphic - Stroke") continue;
            prop.property("ADBE Vector Stroke Color").expression = lineColor;
            prop.property("ADBE Vector Stroke Width").expression = lineWidth;
        }
    }
    try {
        layer.property("ADBE Transform Group").property("ADBE Opacity").expression = lineOpacity;
    } catch (eOp) {}
}

function _linkGap(control, slots, lines, cols, rows) {
    var name = control.name;
    var vCount = cols - 1;
    var v = 0;
    var h = 0;
    var i;
    var slot;
    var axis;
    var index;
    for (i = 0; i < slots.length; i++) {
        slot = slots[i];
        _setPositionExpr(slot.matte.layer, _windowPositionExpr(name, slot.matte, cols, rows));
        _setAnchorExpr(slot.matte.layer, _windowAnchorExpr(name, slot.matte));
        _setRectSizeExpr(slot.matte.layer, _windowSizeExpr(name));
        if (slot.ctrl) _setPositionExpr(slot.ctrl, _nullPositionExpr(name, slot.matte.col, slot.matte.row, cols, rows));
    }
    for (i = 0; i < lines.length; i++) {
        if (i < vCount) {
            axis = "v";
            index = v;
            v++;
        } else {
            axis = "h";
            index = h;
            h++;
        }
        _setPathExpr(lines[i], _gapPathExpr(name, axis, index, cols, rows));
    }
}

function _setPositionExpr(layer, expression) {
    try {
        layer.property("ADBE Transform Group").property("ADBE Position").expression = expression;
    } catch (e) {}
}

function _setAnchorExpr(layer, expression) {
    try {
        layer.property("ADBE Transform Group").property("ADBE Anchor Point").expression = expression;
    } catch (e) {}
}

function _setRectSizeExpr(layer, expression) {
    var contents = layer.property("ADBE Root Vectors Group");
    var group;
    var vectors;
    var prop;
    var i;
    var j;
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName !== "ADBE Vector Shape - Rect") continue;
            prop.property("ADBE Vector Rect Size").expression = expression;
        }
    }
}

function _setPathExpr(layer, expression) {
    var contents = layer.property("ADBE Root Vectors Group");
    var group;
    var vectors;
    var prop;
    var i;
    var j;
    for (i = 1; i <= contents.numProperties; i++) {
        group = contents.property(i);
        vectors = null;
        try { vectors = group.property("ADBE Vectors Group"); } catch (e) {}
        if (!vectors) continue;
        for (j = 1; j <= vectors.numProperties; j++) {
            prop = vectors.property(j);
            if (prop.matchName !== "ADBE Vector Shape - Group") continue;
            prop.property("ADBE Vector Shape").expression = expression;
        }
    }
}

function _gapHead(layerName) {
    var layer = _escExpr(layerName);
    var L = "thisComp.layer(\"" + layer + "\")";
    return "var g=Math.max(0," + _skFxOrExpr(L, "Grid", "Gap") + ");var inside=" + _skFxOrExpr(L, "Grid", "Inside", "Inside", "Checkbox") + "==1;";
}

function _windowPositionExpr(layerName, matte, cols, rows) {
    return _gapHead(layerName) + "if(inside){var gw=Math.min(g," + matte.w + "-1);var gh=Math.min(g," + matte.h + "-1);value+[" + (-matte.hx) + "*gw/2," + (-matte.hy) + "*gh/2]}else value+[" + _spread(matte.col, cols) + "*g," + _spread(matte.row, rows) + "*g]";
}

function _nullPositionExpr(layerName, col, row, cols, rows) {
    return _gapHead(layerName) + "inside?value:value+[" + _spread(col, cols) + "*g," + _spread(row, rows) + "*g]";
}

function _windowSizeExpr(layerName) {
    return _gapHead(layerName) + "inside?[Math.max(1,value[0]-g),Math.max(1,value[1]-g)]:value";
}

function _windowAnchorExpr(layerName, matte) {
    return _gapHead(layerName) + "if(inside){var gw=Math.min(g," + matte.w + "-1);var gh=Math.min(g," + matte.h + "-1);[" + matte.hx + "*(" + matte.w + "-gw)/2," + matte.hy + "*(" + matte.h + "-gh)/2]}else value";
}

function _gapPathExpr(layerName, axis, index, cols, rows) {
    var head = _gapHead(layerName);
    if (axis === "v") {
        return head + "var dx=inside?0:" + _seam(index, cols) + "*g;var grow=inside?0:(" + rows + "-1)*g/2;var p=thisProperty;var v=p.points();var cut=0;if(inside){var len=Math.abs(v[1][1]-v[0][1]);cut=Math.min(g/2,Math.max(0,len/2-0.5));}createPath([[v[0][0]+dx,v[0][1]-grow+cut],[v[1][0]+dx,v[1][1]+grow-cut]],p.inTangents(),p.outTangents(),false)";
    }
    return head + "var dy=inside?0:" + _seam(index, rows) + "*g;var grow=inside?0:(" + cols + "-1)*g/2;var p=thisProperty;var v=p.points();var cut=0;if(inside){var len=Math.abs(v[1][0]-v[0][0]);cut=Math.min(g/2,Math.max(0,len/2-0.5));}createPath([[v[0][0]-grow+cut,v[0][1]+dy],[v[1][0]+grow-cut,v[1][1]+dy]],p.inTangents(),p.outTangents(),false)";
}

function _spread(index, count) {
    return "(" + index + "-(" + count + "-1)/2)";
}

function _seam(index, count) {
    return "(" + index + "+0.5-(" + count + "-1)/2)";
}

function _fxExpr(layerName, effect, prop) {
    var L = 'thisComp.layer("' + _escExpr(layerName) + '")';
    return _skFxOrExpr(L, "Grid", effect, effect, prop);
}

function _escExpr(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function _skip(raw, cols, rows) {
    var out = [];
    var seen = {};
    var i;
    var item;
    var col;
    var row;
    var key;
    if (!raw || !raw.length) return out;
    for (i = 0; i < raw.length; i++) {
        item = raw[i];
        if (!item) continue;
        col = parseInt(item.col, 10);
        row = parseInt(item.row, 10);
        if (!(col >= 0) || !(row >= 0) || !(col < cols) || !(row < rows)) continue;
        key = col + "," + row;
        if (seen[key]) continue;
        seen[key] = true;
        out.push({ col: col, row: row });
    }
    if (out.length >= cols * rows) return [];
    return out;
}

function _withoutSkip(ordered, skip) {
    var out = [];
    var i;
    var cell;
    var key;
    var drop = {};
    if (!skip || !skip.length) return ordered;
    for (i = 0; i < skip.length; i++) drop[skip[i].col + "," + skip[i].row] = true;
    for (i = 0; i < ordered.length; i++) {
        cell = ordered[i];
        key = cell.col + "," + cell.row;
        if (!drop[key]) out.push(cell);
    }
    return out;
}

var LABEL_SIZE_EXPR = 'let a, b, f;try {f = parent.text.sourceText.style.fontSize;} catch (e) {f = 65;}const g = thisProperty.propertyGroup(3).propertyIndex;const n = thisLayer("ADBE Root Vectors Group")("ADBE Vector Group")("ADBE Vectors Group").numProperties - 3;const w = parent.sourceRectAtTime(-100 - (g - 1)).width;let x = w + f;let y = f * 1.5;if (g < n) {a = thisLayer("ADBE Root Vectors Group")("ADBE Vector Group")("ADBE Vectors Group")(g + 1)("ADBE Vectors Group")("ADBE Vector Shape - Rect")("ADBE Vector Rect Size").valueAtTime(-1);if (a[0] > x && a[0] < x + f) {x = a[0];}}if (g > 1) {b = thisLayer("ADBE Root Vectors Group")("ADBE Vector Group")("ADBE Vectors Group")(g - 1)("ADBE Vectors Group")("ADBE Vector Shape - Rect")("ADBE Vector Rect Size").valueAtTime(-1);if (b[0] > x && b[0] < x + f) {x = b[0];}if (b[0] < f * 2 && x < f * 2) {x = 0;}}if (x <= f) {x = 0;y = 0;}[x, y];';
var LABEL_POS_EXPR = 'let f = 65;try { f = parent.text.sourceText.style.fontSize; } catch (e) {};const g = thisProperty.propertyGroup(3).propertyIndex;const i = parent.sourceRectAtTime();const j = ["left","center","right"][clamp(Math.round(-2 * i.left / i.width), 0, 2)];const l = i.left;const lw = i.width;const rw = thisProperty.propertyGroup(1)("Size")[0];const tw = rw / 2;const p = f / 2;let x = 0;let y = (-f / 4) + (f * (g - 1)) + (10 * (g - 1));if (j === "left") {x = l + tw - p;} else if (j == "right") {x = l + lw - tw + p;}[x, y];';

function _labelTextExpr(word) {
    var table = word === "After"
        ? '  1: "After",     // EN\n  2: "Despu\u00e9s",   // ES\n  3: "Depois",    // PT\n  4: "Apr\u00e8s",     // FR\n  5: "Nachher",   // DE\n  6: "\u041f\u043e\u0441\u043b\u0435",     // RU\n  7: "Dopo",      // IT\n  8: "\uc774\ud6c4"        // KO'
        : '  1: "Before",   // EN\n  2: "Antes",    // ES\n  3: "Antes",    // PT\n  4: "Avant",    // FR\n  5: "Vorher",   // DE\n  6: "\u0414\u043e",       // RU\n  7: "Prima",    // IT\n  8: "\uc774\uc804"       // KO';
    return 'var lang = comp("_Change ALL").layer("_CONTROL").effect("Localization")("Menu");\n\nvar translations = {\n' + table + '\n};\n\nvar word = translations[lang];\nif (word == null) word = value;\n\nvar latinFont = "SFProDisplay-Bold";\nvar koreanFont = "NotoSansKR-Bold";\n\nvar s = text.sourceText.style;\ntry {\n  s = (lang == 8) ? s.setFont(koreanFont) : s.setFont(latinFont);\n} catch (err) {}\ns.setText(word);';
}

function _findCompNamed(name) {
    var i;
    var item;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof CompItem && item.name === name) return item;
    }
    return null;
}

function _buildLabelComp(word) {
    var comp = app.project.items.addComp(word, 600, 100, 1, 15, 30);
    var text;
    var doc;
    var box;
    var root;
    var group;
    var contents;
    var line;
    var rect;
    var merge;
    var round;
    var fill;
    var anim;
    var selector;
    var advanced;
    var i;
    comp.parentFolder = _gridFolder();
    text = comp.layers.addText(word);
    text.name = word === "Before" ? "Before EN" : word;
    doc = text.property("ADBE Text Properties").property("ADBE Text Document").value;
    try { doc.font = "SFProDisplay-Bold"; } catch (eFont) {}
    doc.fontSize = 65;
    doc.applyFill = true;
    doc.fillColor = [0, 0, 0];
    doc.tracking = 0;
    try { doc.leading = 78; } catch (eLead) {}
    try { doc.justification = ParagraphJustification.CENTER_JUSTIFY; } catch (eJust) {}
    text.property("ADBE Text Properties").property("ADBE Text Document").setValue(doc);
    text.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([0, -23]);
    text.property("ADBE Transform Group").property("ADBE Position").setValue([300, 50]);
    text.property("ADBE Text Properties").property("ADBE Text Document").expression = _labelTextExpr(word);
    try {
        anim = text.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
        anim.name = "TikTokText";
        selector = anim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
        selector.property("ADBE Text Index End").setValue(1);
        selector.property("ADBE Text Index Offset").expression = "Math.floor(-(time - startTime) - 100);";
        advanced = selector.property("ADBE Text Range Advanced");
        advanced.property("ADBE Text Range Units").setValue(2);
        advanced.property("ADBE Text Range Type2").setValue(4);
        advanced.property("ADBE Text Selector Mode").expression = "(time - startTime) <= -100 ? 2 : 1;";
        anim.property("ADBE Text Animator Properties").addProperty("ADBE Text Scale 3D").setValue([0, 0, 100]);
    } catch (eAnim) {}
    box = comp.layers.addShape();
    box.name = "Text-box-" + word;
    box.parent = text;
    box.property("ADBE Transform Group").property("ADBE Anchor Point").setValue(word === "After" ? [-82, -16] : [0, -16.25]);
    box.property("ADBE Transform Group").property("ADBE Position").setValue(word === "After" ? [-82, -20] : [0, -20.25]);
    root = box.property("ADBE Root Vectors Group");
    group = root.addProperty("ADBE Vector Group");
    group.name = "TikTokText";
    contents = group.property("ADBE Vectors Group");
    for (i = 1; i <= 5; i++) {
        line = contents.addProperty("ADBE Vector Group");
        line.name = "Line " + i + " box";
        rect = line.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
        rect.property("ADBE Vector Rect Size").expression = LABEL_SIZE_EXPR;
        rect.property("ADBE Vector Rect Position").expression = LABEL_POS_EXPR;
    }
    merge = contents.addProperty("ADBE Vector Filter - Merge");
    try { merge.property("ADBE Vector Merge Type").setValue(2); } catch (eMerge) {}
    round = contents.addProperty("ADBE Vector Filter - RC");
    try { round.property("ADBE Vector RoundCorner Radius").setValue(20); } catch (eRound) {}
    fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
    text.moveToBeginning();
    return comp;
}

function _labelComp(word) {
    var found = _findCompNamed(word);
    if (found) return found;
    return _buildLabelComp(word);
}

function _placePairLabels(comp, slots) {
    var i;
    var matte;
    var word;
    var scale;
    var src;
    var layer;
    var xform;
    var locked;
    for (i = 0; i < slots.length && i < 2; i++) {
        matte = slots[i].matte.layer;
        word = slots[i].matte.col === 0 ? "Before" : "After";
        scale = slots[i].matte.col === 0 ? 75 : 85;
        src = _labelComp(word);
        layer = comp.layers.add(src);
        layer.name = word;
        layer.startTime = 0;
        layer.inPoint = 0;
        layer.outPoint = comp.duration;
        xform = layer.property("ADBE Transform Group");
        xform.property("ADBE Anchor Point").setValue([src.width / 2, src.height / 2]);
        xform.property("ADBE Scale").setValue([scale, scale, 100]);
        locked = false;
        try {
            locked = matte.locked;
            if (locked) matte.locked = false;
        } catch (eLock) {}
        layer.parent = matte;
        if (locked) {
            try { matte.locked = true; } catch (eLockBack) {}
        }
        xform.property("ADBE Position").expression = 'var s=parent.content("Window").content("Rect").size;var h=thisLayer.source.height*thisLayer.scale[1]/100;[0,-s[1]/2-19-h/2];';
        layer.moveToBeginning();
    }
}

function _raiseFront(slots) {
    var i;
    var slot;
    var layers;
    var n;
    for (i = 0; i < slots.length; i++) {
        slot = slots[i];
        if (!slot.front) continue;
        layers = [];
        if (slot.layer) layers.push(slot.layer);
        if (slot.ctrl) layers.push(slot.ctrl);
        if (slot.matte && slot.matte.layer) layers.push(slot.matte.layer);
        if (slot.stroke) layers.push(slot.stroke);
        for (n = 0; n < layers.length; n++) {
            try { layers[n].moveToBeginning(); } catch (eFront) {}
        }
    }
}

function _lockMattes(slots) {
    var i;
    var layer;
    for (i = 0; i < slots.length; i++) {
        layer = slots[i].matte && slots[i].matte.layer;
        if (!layer) continue;
        try { layer.locked = true; } catch (eLock) {}
    }
}

function _setMatte(layer, matte) {
    layer.setTrackMatte(matte, TrackMatteType.ALPHA);
    matte.enabled = false;
}

function _lineName(axis, stripes, index) {
    var count = 0;
    var n = 0;
    var i;
    for (i = 0; i < stripes.length; i++) {
        if (stripes[i].axis === axis) count++;
    }
    for (i = 0; i <= index; i++) {
        if (stripes[i].axis === axis) n++;
    }
    var base = axis === "v" ? "Vertical Line" : "Horizontal Line";
    if (count < 2) return base;
    return base + " " + n;
}

function _strokeLine(comp, name, seam, rgb) {
    var layer = comp.layers.addShape();
    var contents;
    var group;
    var inner;
    var pathProp;
    var shape;
    var stroke;
    var x = seam.x + seam.w / 2;
    var y = seam.y + seam.h / 2;
    layer.name = name;
    layer.label = 11;
    _zeroLayer(layer);
    contents = layer.property("ADBE Root Vectors Group");
    group = contents.addProperty("ADBE Vector Group");
    group.name = name;
    inner = group.property("ADBE Vectors Group");
    pathProp = inner.addProperty("ADBE Vector Shape - Group");
    shape = new Shape();
    if (seam.axis === "v") {
        shape.vertices = [[x, seam.y], [x, seam.y + seam.h]];
    } else {
        shape.vertices = [[seam.x, y], [seam.x + seam.w, y]];
    }
    shape.closed = false;
    pathProp.property("ADBE Vector Shape").setValue(shape);
    stroke = inner.addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").setValue(rgb);
    stroke.property("ADBE Vector Stroke Width").setValue(seam.w < seam.h ? seam.w : seam.h);
    stroke.property("ADBE Vector Stroke Line Cap").setValue(2);
    stroke.property("ADBE Vector Stroke Line Join").setValue(2);
    try { layer.collapseTransformation = true; } catch (e) {}
    return layer;
}

function _null(comp, name, x, y, label, comment) {
    var layer = comp.layers.addNull();
    var xform = layer.property("ADBE Transform Group");
    layer.name = name;
    layer.label = label;
    layer.comment = comment;
    _setVec2(xform.property("ADBE Anchor Point"), 0, 0, name + " anchor");
    _setVec2(xform.property("ADBE Position"), x, y, name + " position");
    return layer;
}

function _zeroLayer(layer) {
    var xform = layer.property("ADBE Transform Group");
    xform.property("ADBE Anchor Point").setValue([0, 0]);
    xform.property("ADBE Position").setValue([0, 0]);
}

function _essential(req) {
    var comp = _activeComp();
    var nulls;
    var i;
    var ok = 0;
    if (!comp) throw new Error("Open the grid composition");
    nulls = _gridNulls(comp);
    if (!nulls.length) throw new Error("This composition has no grid");
    if (req.essential) {
        try { comp.openInEssentialGraphics(); } catch (eOpen) {}
        try {
            if (!comp.motionGraphicsTemplateName) comp.motionGraphicsTemplateName = comp.name;
        } catch (eName) {}
        for (i = 0; i < nulls.length; i++) {
            if (_addEG(comp, nulls[i])) ok++;
        }
        if (!ok) throw new Error("Essential Graphics could not be added");
        if (ok < nulls.length) return '{"ok":true,"message":"' + _esc("Essential Graphics added for " + ok + " of " + nulls.length) + '"}';
        return '{"ok":true,"message":"' + _esc("Essential Graphics on · " + comp.name) + '"}';
    }
    try { comp.openInEssentialGraphics(); } catch (eOpen) {}
    for (i = 0; i < nulls.length; i++) {
        if (!_nullInTemplate(comp, nulls[i])) continue;
        _replaceNull(nulls[i]);
        ok++;
    }
    if (!ok) throw new Error("Essential Graphics could not be removed");
    if (ok < nulls.length) return '{"ok":true,"message":"' + _esc("Essential Graphics removed from " + ok + " of " + nulls.length) + '"}';
    return '{"ok":true,"message":"' + _esc("Essential Graphics off · " + comp.name) + '"}';
}

function _gridNulls(comp) {
    var found = [];
    var i;
    var layer;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try {
            if (!layer.nullLayer) continue;
            if (layer.name === "CONTROL") continue;
            if (layer.comment && layer.comment.indexOf("Row ") === 0) found.push(layer);
        } catch (e) {}
    }
    return found;
}

function _egFlag(comp) {
    var count = 0;
    if (!comp || !_gridNulls(comp).length) return "none";
    try { count = comp.motionGraphicsTemplateControllerCount; } catch (e) { count = 0; }
    return count > 0 ? "on" : "off";
}

function _nullInTemplate(comp, layer) {
    var xform = layer.property("ADBE Transform Group");
    return _propInTemplate(comp, xform.property("ADBE Position")) || _propInTemplate(comp, xform.property("ADBE Scale"));
}

function _propInTemplate(comp, prop) {
    var expr = "";
    var had = false;
    var can = true;
    if (!prop) return false;
    try {
        expr = prop.expression;
        if (expr) {
            prop.expression = "";
            had = true;
        }
    } catch (eExpr) {}
    try { can = prop.canAddToMotionGraphicsTemplate(comp); } catch (eCan) { can = true; }
    if (had) {
        try { prop.expression = expr; } catch (eBack) {}
    }
    return can === false;
}

function _replaceNull(layer) {
    var comp = layer.containingComp;
    var name = layer.name;
    var kids = [];
    var locks = [];
    var i;
    var other;
    var dup;
    var locked = false;
    try {
        locked = layer.locked;
        if (locked) layer.locked = false;
    } catch (eLock) {}
    for (i = 1; i <= comp.numLayers; i++) {
        other = comp.layer(i);
        try {
            if (other !== layer && other.parent === layer) kids.push(other);
        } catch (eKid) {}
    }
    dup = layer.duplicate();
    try { if (dup.locked) dup.locked = false; } catch (eDup) {}
    for (i = 0; i < kids.length; i++) {
        locks.push(false);
        try {
            locks[i] = kids[i].locked;
            if (locks[i]) kids[i].locked = false;
        } catch (eKidLock) {}
        try { kids[i].parent = dup; } catch (eParent) {}
        if (locks[i]) {
            try { kids[i].locked = true; } catch (eKidBack) {}
        }
    }
    layer.remove();
    dup.name = name;
    if (locked) {
        try { dup.locked = true; } catch (eLockBack) {}
    }
    return dup;
}

function _addEG(comp, layer) {
    var xform = layer.property("ADBE Transform Group");
    var position = _addOne(comp, xform.property("ADBE Position"));
    var scale = _addOne(comp, xform.property("ADBE Scale"));
    return position && scale;
}

function _addOne(comp, prop) {
    var expr = "";
    var had = false;
    var ok = false;
    if (!prop) return false;
    try {
        expr = prop.expression;
        if (expr) {
            prop.expression = "";
            had = true;
        }
    } catch (eExpr) {}
    try {
        if (prop.canAddToMotionGraphicsTemplate(comp)) ok = prop.addToMotionGraphicsTemplate(comp) !== false;
    } catch (eAdd) { ok = false; }
    if (had) {
        try { prop.expression = expr; } catch (eBack) {}
    }
    return ok;
}

function _selectCtrls(comp, slots, control) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (e) {}
    }
    for (i = 0; i < slots.length; i++) {
        try { slots[i].ctrl.selected = true; } catch (e3) {}
    }
    if (control) {
        try { control.selected = true; } catch (e4) {}
    }
}

function _pick(source, comp, keepOrder) {
    if (source === "timeline") return _timeline(comp, keepOrder);
    return _project();
}

function _project() {
    var sel = [];
    var entries = [];
    var skipped = 0;
    var i;
    var item;
    try { sel = app.project.selection; } catch (e) { sel = []; }
    for (i = 0; i < sel.length; i++) {
        item = sel[i];
        if (_visualItem(item)) entries.push(item);
        else if (!(item instanceof FolderItem)) skipped++;
    }
    return { entries: entries, skipped: skipped, selected: sel.length };
}

function _timeline(comp, keepOrder) {
    var layers = [];
    var entries = [];
    var skipped = 0;
    var i;
    if (!comp) return { entries: [], skipped: 0, selected: 0 };
    try { layers = comp.selectedLayers; } catch (e) { layers = []; }
    for (i = 0; i < layers.length; i++) {
        if (_usableLayer(layers[i])) entries.push(layers[i]);
        else skipped++;
    }
    if (!keepOrder) entries.sort(function (a, b) { return a.index - b.index; });
    return { entries: entries, skipped: skipped, selected: layers.length };
}

function _visualItem(item) {
    if (!item) return false;
    try {
        if (item instanceof FolderItem) return false;
        if (item instanceof CompItem) return item.width > 0 && item.height > 0;
        if (item instanceof FootageItem) {
            if (item.mainSource instanceof SolidSource) return false;
            if (item.hasVideo && item.width > 0 && item.height > 0) return true;
        }
    } catch (e) {}
    return false;
}

function _usableLayer(layer) {
    var src;
    try {
        if (!layer || layer.nullLayer || layer.guideLayer) return false;
        if (layer instanceof CameraLayer || layer instanceof LightLayer) return false;
        src = layer.source;
        if (!src || !(src.width > 0) || !(src.height > 0)) return false;
        if (src instanceof FootageItem && src.mainSource instanceof SolidSource) return false;
        return true;
    } catch (e) {}
    return false;
}

function _activeComp() {
    try {
        if (app.project && app.project.activeItem instanceof CompItem) return app.project.activeItem;
    } catch (e) {}
    return null;
}

function _gridFolder() {
    var i;
    var item;
    for (i = 1; i <= app.project.numItems; i++) {
        item = app.project.item(i);
        if (item instanceof FolderItem && item.name === "Grid" && item.parentFolder === app.project.rootFolder) return item;
    }
    return app.project.items.addFolder("Grid");
}

function _clipFolder() {
    var root = _gridFolder();
    var i;
    var item;
    var folder;
    for (i = 1; i <= root.numItems; i++) {
        item = root.item(i);
        if (item instanceof FolderItem && item.name === "Clips") return item;
    }
    folder = app.project.items.addFolder("Clips");
    folder.parentFolder = root;
    return folder;
}

function _reuseClip(folder, footage) {
    var i;
    var item;
    var layer;
    for (i = 1; i <= folder.numItems; i++) {
        item = folder.item(i);
        if (!(item instanceof CompItem) || item.numLayers < 1) continue;
        try {
            layer = item.layer(1);
            if (layer.source === footage) return item;
        } catch (e) {}
    }
    return null;
}

function _freeName(folder, base) {
    var name = base || "Clip";
    var n = 2;
    var i;
    var taken;
    while (true) {
        taken = false;
        for (i = 1; i <= folder.numItems; i++) {
            if (folder.item(i).name === name) taken = true;
        }
        if (!taken) return name;
        name = base + " " + n;
        n++;
    }
}

function _clipComp(item, gridComp) {
    var folder;
    var found;
    var wh;
    var par;
    var dur;
    var clip;
    var layer;
    if (!item) throw new Error("No source");
    if (item instanceof CompItem) return item;
    folder = _clipFolder();
    found = _reuseClip(folder, item);
    if (found) return found;
    wh = _wh(item);
    if (!(wh[0] > 0) || !(wh[1] > 0)) throw new Error("Clip has no size");
    par = 1;
    try { if (item.pixelAspect > 0) par = item.pixelAspect; } catch (ePar) {}
    dur = _itemDuration(item);
    if (!(dur > 0)) dur = gridComp.duration > 0 ? gridComp.duration : 10;
    clip = app.project.items.addComp(_freeName(folder, _name(item)), wh[0], wh[1], par, dur, gridComp.frameRate);
    clip.parentFolder = folder;
    layer = clip.layers.add(item);
    layer.startTime = 0;
    if (_isStill(item)) {
        layer.inPoint = 0;
        layer.outPoint = clip.duration;
    }
    return clip;
}

function _span(entries, fromTimeline) {
    var best = 0;
    var i;
    var d;
    var item;
    for (i = 0; i < entries.length; i++) {
        item = fromTimeline ? entries[i].source : entries[i];
        d = _itemDuration(item);
        if (d > best) best = d;
    }
    if (best < 0.1) best = 10;
    return best;
}

function _itemDuration(item) {
    try {
        if (_isStill(item)) return 0;
        if (item.duration > 0) return item.duration;
    } catch (e) {}
    return 0;
}

function _isStill(item) {
    try { return !!(item && item.mainSource && item.mainSource.isStill); } catch (e) {}
    return false;
}

function _wh(item) {
    var w = 0;
    var h = 0;
    try { w = item.width; h = item.height; } catch (e) {}
    return [w, h];
}

function _name(item) {
    try { return String(item.name); } catch (e) {}
    return "";
}

function _firstClickFirst(list) {
    var out = [];
    var i;
    for (i = list.length - 1; i >= 0; i--) out.push(list[i]);
    return out;
}

function _sortName(list) {
    list.sort(function (a, b) {
        var na = _name(a).toLowerCase();
        var nb = _name(b).toLowerCase();
        if (na < nb) return -1;
        if (na > nb) return 1;
        return 0;
    });
}

function _setScale(prop, s, label) {
    var why = _blocked(prop);
    var cur;
    if (why) throw new Error(label + " " + why);
    cur = prop.value;
    if (cur && cur.length > 2) prop.setValue([s, s, cur[2]]);
    else prop.setValue([s, s]);
}

function _setVec2(prop, x, y, label) {
    var why;
    var cur;
    var group;
    var xp;
    var yp;
    try { if (prop && prop.dimensionsSeparated) prop.dimensionsSeparated = false; } catch (eSep) {}
    why = _blocked(prop);
    if (why === "is separated") {
        try { group = prop.propertyGroup(1); } catch (eGroup) { group = null; }
        xp = group ? group.property(prop.matchName + "_0") : null;
        yp = group ? group.property(prop.matchName + "_1") : null;
        if (xp && yp && !_blocked(xp) && !_blocked(yp)) {
            xp.setValue(x);
            yp.setValue(y);
            return;
        }
    }
    if (why) throw new Error(label + " " + why);
    cur = prop.value;
    if (cur && cur.length > 2) prop.setValue([x, y, cur[2]]);
    else prop.setValue([x, y]);
}

function _blocked(prop) {
    if (!prop) return "is missing";
    try { if (prop.numKeys > 0) return "has keyframes"; } catch (e) {}
    try { if (prop.expressionEnabled) return "has an expression"; } catch (e2) {}
    try { if (prop.dimensionsSeparated) return "is separated"; } catch (e3) {}
    return "";
}

function _pad(n) {
    n = Math.round(n);
    if (n < 10) return "0" + n;
    return String(n);
}

function _int(n, min, max, fallback) {
    n = parseInt(n, 10);
    if (!(n <= max) || !(n >= min)) {
        if (n !== n) return fallback;
        if (n < min) return min;
        if (n > max) return max;
        return fallback;
    }
    return n;
}

function _num(n, min, max, fallback) {
    n = parseFloat(n);
    if (!(n <= max) || !(n >= min)) {
        if (n !== n) return fallback;
        if (n < min) return min;
        if (n > max) return max;
        return fallback;
    }
    return n;
}

function _jsonArray(list) {
    var s = "[";
    var i;
    for (i = 0; i < list.length; i++) {
        if (i) s += ",";
        s += '"' + _esc(list[i]) + '"';
    }
    return s + "]";
}

function _esc(s) {
    return String(s == null ? "" : s)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/[\u0000-\u001f]/g, " ");
}

function _fail(e) {
    var msg = "";
    var line = "";
    try { msg = e && e.message ? String(e.message) : String(e); } catch (e1) { msg = "Failed"; }
    try { if (e && e.line) line = " (line " + e.line + ")"; } catch (e2) {}
    return '{"ok":false,"error":"' + _esc(msg + line) + '"}';
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.gridPing = gridPing;
    $.global.gridReplace = gridReplace;
    $.global.gridEssential = gridEssential;
    $.global.gridPeek = gridPeek;
    $.global.gridBuild = gridBuild;
    $.global.gridReflow = gridReflow;
    $.global.gridStatic = gridStatic;
}

