/* Rail tab. */
/*
 * Rail — ExtendScript host.
 * Rides selected layers on a shape path or a mask.
 * Animation lives on ordinary effect controls, so the path itself stays editable.
 * Path draws a line across the comp on a layer named CNTRL. Attach rides
 * selected layers on that path. CNTRL stays the top layer.
 */

var RAIL_MARK = "/* Rail */";

var RAIL_SLIDE = "Rail Slide";
var RAIL_LIFT = "Rail Lift";
var RAIL_DERAIL = "Rail Derail";
var RAIL_OFFSET = "Rail Offset";
var RAIL_SPIN = "Rail Spin";
var RAIL_POS = "Rail Position";
var RAIL_ROT = "Rail Rotation";
var RAIL_ACCURACY = "Rail Accuracy";

var RAIL_CHILD_FX = [RAIL_SLIDE, RAIL_LIFT, RAIL_DERAIL, RAIL_OFFSET, RAIL_SPIN, RAIL_POS, RAIL_ROT, RAIL_ACCURACY];
var RAIL_PARENT_FX = [RAIL_SLIDE, RAIL_LIFT, RAIL_DERAIL, RAIL_OFFSET, RAIL_SPIN, RAIL_POS, RAIL_ROT];

function railPing() {
    return "ok|ready";
}

function railSelection() {
    var comp = _rlActiveComp();
    if (!comp) return "err|Open a composition";
    var pathProp = null;
    try { pathProp = _rlFindSelectedPath(comp); } catch (e) { pathProp = null; }
    if (!pathProp) {
        var selectedCount = 0;
        try { selectedCount = _rlSelectedLayers(comp).length; } catch (eSel) { selectedCount = 0; }
        var many = false;
        try { many = _rlCountSelectedPaths(comp) > 1; } catch (eMany) { many = false; }
        return "ok||0|" + selectedCount + "|" + (many ? "many" : "none");
    }
    var layer = _rlOwnerLayer(pathProp);
    if (!layer) return "ok|||";
    var label = layer.name;
    try {
        if (pathProp.matchName === "ADBE Mask Shape") label += " · " + pathProp.propertyGroup(1).name;
    } catch (eMask) {}
    var points = 0;
    try { points = pathProp.value.vertices.length; } catch (eShape) { points = 0; }
    var riders = _rlOtherSelected(comp, layer).length;
    return "ok|" + String(label).replace(/\|/g, "/") + "|" + points + "|" + riders;
}

/* count 0 means Auto: one shape per path point, or exactly the selected layers. */
function railAttach(target, source, count, accuracy, force) {
    var comp = _rlActiveComp();
    if (!comp) return "err|Open a composition first.";

    source = String(source || "curve");
    count = _rlClampInt(count, 0, 500, 0);
    force = !!force;
    accuracy = _rlClampInt(accuracy, 1, 64, 12);

    if (source !== "points" && source !== "curve") {
        return "err|Unknown path mode.";
    }

    var pathProp = _rlFindSelectedPath(comp);
    if (!pathProp && _rlCountSelectedPaths(comp) > 1) {
        return "err|Several paths are selected. Click the path that should be the rail.";
    }
    if (!pathProp) return "err|No path yet. Press Path.";

    var pathLayer = _rlOwnerLayer(pathProp);
    if (!pathLayer) return "err|Could not find the layer that owns the path.";
    if (_rlIsLocked(pathLayer)) return "err|The path layer is locked.";

    var shape;
    try { shape = pathProp.value; } catch (eShape) { shape = null; }
    if (!shape || !shape.vertices || shape.vertices.length < 1) {
        return "err|That path has no points.";
    }
    var vertexCount = shape.vertices.length;

    var riders = _rlOtherSelected(comp, pathLayer);
    if (!riders.length) return "err|Select the path and at least one other layer.";
    riders = _rlSortByIndex(riders);
    if (count > 0 && count < riders.length) riders = riders.slice(0, count);

    var desired = count > 0 ? count : riders.length;
    if (desired < 1) return "err|Nothing to attach.";

    var props = _rlCollectAnimProps(riders);
    var foreign = _rlCountForeign(props);
    if (foreign > 0 && !force) {
        return "ask|" + foreign + (foreign === 1 ? " property already has" : " properties already have") + " an expression. Replace " + (foreign === 1 ? "it?" : "them?");
    }

    app.beginUndoGroup("Rail Attach");
    var renamed = 0;
    var skipped = 0;
    var made = 0;
    var attached = 0;
    var controllerRenamed = false;
    var controllerName = "";
    try {
        controllerRenamed = _rlNameController(pathLayer);
        try { controllerName = pathLayer.name; } catch (eName) { controllerName = "CNTRL"; }

        var i;
        for (i = 0; i < riders.length; i++) renamed += _rlUniqueLayerName(riders[i]) ? 1 : 0;

        var chain = _rlTraceChain(pathProp);
        if (!chain.length) return "err|Could not describe the path.";
        var pathExpr = _rlChainExpr(chain);

        _rlEnsureParentEffects(pathLayer);

        var originals = riders.slice(0);
        var top = _rlTopmost(originals);
        var finalRiders = [];

        for (i = 0; i < desired; i++) {
            var layer = null;
            try {
                layer = originals[i % originals.length];
                if (layer && i >= originals.length) {
                    layer = layer.duplicate();
                    if (layer && top) {
                        try { layer.moveBefore(top); } catch (eMove) {}
                    }
                    made++;
                }
            } catch (eMake) {
                layer = null;
            }
            if (!layer || _rlIsLocked(layer)) {
                skipped++;
                continue;
            }
            try {
                if (layer.canSetEnabled && !layer.enabled) layer.enabled = true;
            } catch (eEn) {}
            _rlUniqueLayerName(layer);
            finalRiders.push(layer);
        }

        var total = finalRiders.length;
        for (i = 0; i < total; i++) {
            var rider = finalRiders[i];
            try {
                _rlEnsureChildEffects(rider, accuracy);
                var pointIndex = _rlVertexSpread(i, total, vertexCount, shape.closed);
                var t = _rlDistributeT(i, total, shape.closed);
                _rlApplyRiderExpressions(rider, pathExpr, source, pointIndex, t);
                attached++;
            } catch (eRider) {
                skipped++;
            }
        }

        _rlSelectLayers(comp, [pathLayer].concat(finalRiders));
        _rlKeepControllerOnTop(pathLayer);
    } catch (e) {
        return "err|" + _rlErrorText(e);
    } finally {
        app.endUndoGroup();
    }

    if (!attached) return "err|Nothing was attached." + (skipped ? " Skipped " + skipped + "." : "");
    var msg = "Attached " + attached + (attached === 1 ? " layer" : " layers");
    msg += source === "points" ? " to path points." : " along the path.";
    if (controllerRenamed) msg += " Controller layer is " + controllerName + ".";
    if (made) msg += " Copied " + made + ".";
    if (renamed) msg += " Renamed " + renamed + " so names stay unique.";
    if (skipped) msg += " Skipped " + skipped + ".";
    return "ok|" + msg;
}

function railCreatePath() {
    var comp = _rlActiveComp();
    if (!comp) return "err|Open a composition first.";

    app.beginUndoGroup("Rail Path");
    var name = "CNTRL";
    try {
        /* Keep the layer itself: the Path reference can go stale once Stroke is added next to it. */
        var pathLayer = _rlCreateDefaultPath(comp);
        if (!pathLayer) return "err|Could not create a path.";
        _rlNameController(pathLayer);
        _rlEnsureParentEffects(pathLayer);
        _rlKeepControllerOnTop(pathLayer);
        _rlSelectLayers(comp, [pathLayer]);
        try { _rlDefaultPathProp(pathLayer).selected = true; } catch (eSel) {}
        try { name = pathLayer.name; } catch (eName) {}
    } catch (e) {
        return "err|" + _rlErrorText(e);
    } finally {
        app.endUndoGroup();
    }
    return "ok|Created " + name + ". Line across the comp.";
}

function railDetach() {
    var comp = _rlActiveComp();
    if (!comp) return "err|Open a composition first.";
    var selected = comp.selectedLayers;
    if (!selected || !selected.length) return "err|Select the layers to detach.";

    app.beginUndoGroup("Rail Detach");
    var cleared = 0;
    try {
        var i, layer;
        for (i = 0; i < selected.length; i++) {
            layer = selected[i];
            if (!layer || _rlIsLocked(layer)) continue;
            if (_rlRemoveEffects(layer, RAIL_CHILD_FX)) cleared++;
            if (_rlRemoveEffects(layer, RAIL_PARENT_FX)) cleared++;
            if (_rlRemoveCompact(layer)) cleared++;
            if (_rlClearOurs(layer)) cleared++;
        }
    } catch (e) {
        return "err|" + _rlErrorText(e);
    } finally {
        app.endUndoGroup();
    }
    if (!cleared) return "err|No Rail controls on the selected layers.";
    return "ok|Detached.";
}

function _rlActiveComp() {
    var comp = null;
    try { comp = app.project.activeItem; } catch (e) { comp = null; }
    if (comp && (comp instanceof CompItem)) return comp;
    return null;
}

function _rlClampInt(n, min, max, fallback) {
    n = parseInt(n, 10);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
}

function _rlErrorText(e) {
    var msg = "";
    try { msg = e && e.toString ? e.toString() : String(e); } catch (e2) { msg = "Unknown error"; }
    msg = msg.replace(/^\s*Error:\s*/, "");
    if (msg.length > 180) msg = msg.substring(0, 180);
    return msg || "Unknown error";
}

function _rlIsLocked(layer) {
    try { return !!layer.locked; } catch (e) { return false; }
}

function _rlIsPathProperty(item) {
    var mn = "";
    try { mn = item.matchName; } catch (e) { return false; }
    return mn === "ADBE Vector Shape" || mn === "ADBE Mask Shape";
}

function _rlWalk(item, visit) {
    if (!item) return false;
    if (visit(item)) return true;
    var n = 0;
    try { n = item.numProperties; } catch (e) { n = 0; }
    if (!n) return false;
    var i, child;
    for (i = 1; i <= n; i++) {
        try { child = item.property(i); } catch (e2) { child = null; }
        if (child && _rlWalk(child, visit)) return true;
    }
    return false;
}

function _rlPreferredPath(root) {
    var shape = null;
    var mask = null;
    _rlWalk(root, function (item) {
        var mn = "";
        try { mn = item.matchName; } catch (e) { return false; }
        if (!shape && mn === "ADBE Vector Shape") shape = item;
        if (!mask && mn === "ADBE Mask Shape") mask = item;
        return false;
    });
    return shape || mask;
}

function _rlFindSelectedPath(comp) {
    var props = [];
    try { props = comp.selectedProperties; } catch (e) { props = []; }
    var i, found = null;
    for (i = 0; i < props.length; i++) {
        if (_rlIsPathProperty(props[i])) return props[i];
    }
    for (i = 0; i < props.length; i++) {
        try {
            if (!props[i] || (props[i] instanceof Property)) continue;
        } catch (eSkip) { continue; }
        found = _rlPreferredPath(props[i]);
        if (found) return found;
    }

    var layers = [];
    try { layers = comp.selectedLayers; } catch (eLayers) { layers = []; }
    var only = null;
    var pathCount = 0;
    for (i = 0; i < layers.length; i++) {
        found = _rlPreferredPath(layers[i]);
        if (!found) continue;
        pathCount++;
        only = found;
    }
    if (pathCount === 1) return only;
    return null;
}

function _rlSelectedLayers(comp) {
    var all = [];
    try { all = comp.selectedLayers; } catch (e) { all = []; }
    var out = [];
    var i;
    for (i = 0; i < all.length; i++) if (all[i]) out.push(all[i]);
    return out;
}

function _rlCountSelectedPaths(comp) {
    var layers = _rlSelectedLayers(comp);
    var n = 0;
    var i;
    for (i = 0; i < layers.length; i++) {
        if (_rlPreferredPath(layers[i])) n++;
    }
    return n;
}

function _rlOwnerLayer(prop) {
    try {
        var top = prop.propertyGroup(prop.propertyDepth);
        if (top && top.containingComp) return top;
    } catch (e) {}
    return null;
}

function _rlOtherSelected(comp, pathLayer) {
    var all = [];
    try { all = comp.selectedLayers; } catch (e) { all = []; }
    var out = [];
    var i;
    for (i = 0; i < all.length; i++) {
        if (all[i] && all[i] !== pathLayer) out.push(all[i]);
    }
    return out;
}

function _rlSortByIndex(layers) {
    var copy = layers.slice(0);
    copy.sort(function (a, b) {
        var ai = 0;
        var bi = 0;
        try { ai = a.index; } catch (e1) { ai = 0; }
        try { bi = b.index; } catch (e2) { bi = 0; }
        return ai - bi;
    });
    return copy;
}

function _rlTopmost(layers) {
    var best = null;
    var i;
    for (i = 0; i < layers.length; i++) {
        if (!best || layers[i].index < best.index) best = layers[i];
    }
    return best;
}

function _rlNameTaken(comp, name, selfLayer) {
    var i, other;
    for (i = 1; i <= comp.numLayers; i++) {
        other = comp.layer(i);
        if (other !== selfLayer && other.name === name) return true;
    }
    return false;
}

function _rlUniqueLayerName(layer) {
    var comp = null;
    try { comp = layer.containingComp; } catch (e) { return false; }
    if (!comp) return false;
    var original = layer.name;
    if (!_rlNameTaken(comp, original, layer)) return false;
    var stem = original.replace(/\s+\d+$/, "");
    var n = 2;
    while (n < 500) {
        var candidate = stem + " " + n;
        if (!_rlNameTaken(comp, candidate, layer)) {
            layer.name = candidate;
            return true;
        }
        n++;
    }
    return false;
}

function _rlKeepControllerOnTop(layer) {
    try { if (layer) layer.moveToBeginning(); } catch (e) {}
}

/* The main controls live on the path layer. Name it CNTRL so that layer is obvious. */
function _rlNameController(layer) {
    var before = "";
    try { before = layer.name; } catch (e) { before = ""; }
    if (!/^CNTRL( \d+)?$/.test(before)) {
        try { layer.name = "CNTRL"; } catch (eName) {}
    }
    _rlUniqueLayerName(layer);
    var after = before;
    try { after = layer.name; } catch (eAfter) {}
    return after !== before;
}

/* Straight stroke from the left edge to the right edge, 1px, acid green. */
function _rlCreateDefaultPath(comp) {
    var layer = comp.layers.addShape();
    layer.name = "CNTRL";
    _rlUniqueLayerName(layer);
    try { layer.label = 9; } catch (eLabel) {}

    var xform = layer.property("ADBE Transform Group");
    xform.property("ADBE Anchor Point").setValue([0, 0]);
    xform.property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);

    var root = layer.property("ADBE Root Vectors Group");
    var group = root.addProperty("ADBE Vector Group");
    group.name = "Rail";
    var vectors = group.property("ADBE Vectors Group");
    var pathGroup = vectors.addProperty("ADBE Vector Shape - Group");
    pathGroup.name = "Path";
    var pathProp = pathGroup.property("ADBE Vector Shape");

    var half = comp.width / 2;
    var shape = new Shape();
    shape.vertices = [[-half, 0], [half, 0]];
    shape.closed = false;
    pathProp.setValue(shape);

    var stroke = vectors.addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Width").setValue(1);
    stroke.property("ADBE Vector Stroke Color").setValue([0.749, 1, 0]);
    try { stroke.property("ADBE Vector Stroke Line Cap").setValue(1); } catch (eCap) {}
    return layer;
}

/* Fresh reference to the Path of the layer made by _rlCreateDefaultPath (looked up after all edits). */
function _rlDefaultPathProp(layer) {
    try {
        return layer.property("ADBE Root Vectors Group").property("Rail").property("ADBE Vectors Group").property("Path").property("ADBE Vector Shape");
    } catch (e) {}
    return null;
}

function _rlTraceChain(prop) {
    var names = [];
    var depth = 0;
    try { depth = prop.propertyDepth; } catch (e) { depth = 0; }
    var i, group, original, temp, renamable;
    for (i = depth; i >= 0; i--) {
        group = i === 0 ? prop : prop.propertyGroup(i);
        if (!group) continue;
        try {
            if (group instanceof AVLayer) {
                names.push(group.name);
                continue;
            }
        } catch (eLayer) {}
        renamable = false;
        original = "";
        try { original = group.name; } catch (eName) { original = ""; }
        temp = "railalm-probe-" + i;
        try {
            group.name = temp;
            renamable = group.name === temp;
            group.name = original;
        } catch (eRename) { renamable = false; }
        names.push(renamable ? original : group.matchName);
    }
    return names;
}

function _rlJsString(value) {
    return '"' + String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function _rlChainExpr(names) {
    var expr = "thisComp.layer(" + _rlJsString(names[0]) + ")";
    var i;
    for (i = 1; i < names.length; i++) expr += "(" + _rlJsString(names[i]) + ")";
    return expr;
}

function _rlParade(layer) {
    try { return layer.property("ADBE Effect Parade"); } catch (e) { return null; }
}

function _rlOldName(name) {
    name = String(name || "");
    if (name === "Rail") return "RailAlm";
    if (name.indexOf("Rail ") === 0) return "RailAlm " + name.substring(5);
    return "";
}

function _rlFindEffect(layer, name) {
    var fxGroup = _rlParade(layer);
    if (!fxGroup) return null;
    var i, fx, oldName = _rlOldName(name);
    for (i = 1; i <= fxGroup.numProperties; i++) {
        try { fx = fxGroup.property(i); } catch (e) { fx = null; }
        if (!fx) continue;
        if (fx.name === name) return fx;
        if (oldName && fx.name === oldName) {
            try { fx.name = name; } catch (eN) {}
            return fx;
        }
    }
    return null;
}

function _rlRenameRailProps(fx) {
    var i, prop, name, next;
    if (!fx) return;
    try { if (fx.name === "RailAlm") fx.name = "Rail"; } catch (eFx) {}
    for (i = 1; i <= fx.numProperties; i++) {
        try { prop = fx.property(i); } catch (eP) { prop = null; }
        if (!prop) continue;
        try { name = String(prop.name || ""); } catch (eN) { name = ""; }
        if (name.indexOf("RailAlm ") === 0) {
            next = "Rail " + name.substring(8);
            try { prop.name = next; } catch (eR) {}
        }
    }
}

function _rlAddSlider(layer, name, initial) {
    if (_rlFindEffect(layer, name)) return;
    var fxGroup = _rlParade(layer);
    if (!fxGroup) return;
    var fx = fxGroup.addProperty("ADBE Slider Control");
    fx.name = name;
    try { fx.property("ADBE Slider Control-0001").setValue(initial); } catch (e) {}
}

function _rlAddPoint(layer, name) {
    if (_rlFindEffect(layer, name)) return;
    var fxGroup = _rlParade(layer);
    if (!fxGroup) return;
    var fx = fxGroup.addProperty("ADBE Point3D Control");
    fx.name = name;
    try { fx.property("ADBE Point3D Control-0001").setValue([0, 0, 0]); } catch (e) {}
}

function _rlAddAngle(layer, name) {
    if (_rlFindEffect(layer, name)) return;
    var fxGroup = _rlParade(layer);
    if (!fxGroup) return;
    var fx = fxGroup.addProperty("ADBE Angle Control");
    fx.name = name;
    try { fx.property("ADBE Angle Control-0001").setValue(0); } catch (e) {}
}

function _rlEnsureParentEffects(layer) {
    var fx = _skApplyCompact(layer, "rail.ffx", "Pseudo/ZKRail", "Rail");
    _rlRenameRailProps(fx);
    _rlAddPoint(layer, RAIL_OFFSET);
}

function _rlEnsureChildEffects(layer, accuracy) {
    var fx = _skApplyCompact(layer, "rail.ffx", "Pseudo/ZKRail", "Rail");
    _rlRenameRailProps(fx);
    _skSetCompact(fx, "Pseudo/ZKRail", "0007", accuracy);
    _rlAddPoint(layer, RAIL_OFFSET);
}

function _rlPositionSlots(layer) {
    var slots = [];
    var pos = null;
    try { pos = layer.position; } catch (e) { return slots; }
    if (!pos) return slots;
    try {
        if (pos.dimensionsSeparated) {
            slots.push({ prop: pos.getSeparationFollower(0), axis: 0 });
            slots.push({ prop: pos.getSeparationFollower(1), axis: 1 });
            if (layer.threeDLayer) slots.push({ prop: pos.getSeparationFollower(2), axis: 2 });
            return slots;
        }
    } catch (eSep) {}
    slots.push({ prop: pos, axis: -1 });
    return slots;
}

function _rlRotationSlot(layer) {
    try {
        var z = layer.property("ADBE Transform Group").property("ADBE Rotate Z");
        if (z) return z;
    } catch (e) {}
    try { return layer.rotation; } catch (e2) { return null; }
}

function _rlCollectAnimProps(layers) {
    var out = [];
    var i, j, slots, rot;
    for (i = 0; i < layers.length; i++) {
        slots = _rlPositionSlots(layers[i]);
        for (j = 0; j < slots.length; j++) if (slots[j].prop) out.push(slots[j].prop);
        rot = _rlRotationSlot(layers[i]);
        if (rot) out.push(rot);
    }
    return out;
}

function _rlExpressionOf(prop) {
    try {
        if (!prop || !prop.canSetExpression) return "";
        return String(prop.expression || "");
    } catch (e) { return ""; }
}

function _rlCountForeign(props) {
    var n = 0;
    var i, expr;
    for (i = 0; i < props.length; i++) {
        expr = _rlExpressionOf(props[i]);
        if (expr && expr.indexOf(RAIL_MARK) === -1 && expr.indexOf("/* RailAlm */") === -1) n++;
    }
    return n;
}

function _rlNumLit(n) {
    if (isNaN(n) || !isFinite(n)) return "0";
    var rounded = Math.round(n * 1000000) / 1000000;
    var text = String(rounded);
    if (text.indexOf("e") !== -1 || text.indexOf("E") !== -1) return "0";
    return text;
}

function _rlDistributeT(index, count, closed) {
    if (closed) {
        if (count <= 0) return 0;
        return index / count;
    }
    if (count <= 1) return 0.5;
    return index / (count - 1);
}

/* Up to one rider per point sits exactly on a point; more riders share the segments evenly. */
function _rlVertexSpread(index, count, vertexCount, closed) {
    var span = closed ? vertexCount : vertexCount - 1;
    if (span <= 0) return 0;
    var base;
    if (closed) base = index * vertexCount / count;
    else base = count > 1 ? index * span / (count - 1) : 0;
    if (count <= vertexCount) base = Math.round(base);
    return base;
}

function _rlApplyRiderExpressions(layer, pathExpr, source, pointIndex, t) {
    var slots = _rlPositionSlots(layer);
    var i, slot, expr;
    for (i = 0; i < slots.length; i++) {
        slot = slots[i];
        if (!slot.prop || !slot.prop.canSetExpression) continue;
        expr = _rlBuildExpression(pathExpr, source, source === "points" ? pointIndex : t, slot.axis);
        slot.prop.expression = expr;
    }
    var rot = _rlRotationSlot(layer);
    if (rot && rot.canSetExpression) {
        rot.expression = _rlBuildExpression(pathExpr, source === "points" ? "points-rot" : "curve-rot", source === "points" ? pointIndex : t, -1);
    }
}

function _rlRemoveCompact(layer) {
    var fx = null;
    try { fx = _skFindMatch(layer, "Pseudo/ZKRail"); } catch (eFx) { fx = null; }
    if (!fx) fx = _rlFindEffect(layer, "Rail");
    if (!fx) return false;
    try { fx.remove(); return true; } catch (eRm) { return false; }
}

function _rlRemoveEffects(layer, names) {
    var removed = false;
    var i, fx;
    for (i = 0; i < names.length; i++) {
        fx = _rlFindEffect(layer, names[i]);
        if (!fx) continue;
        try { fx.remove(); removed = true; } catch (e) {}
    }
    return removed;
}

function _rlClearOurs(layer) {
    var cleared = false;
    var slots = _rlPositionSlots(layer);
    var i;
    for (i = 0; i < slots.length; i++) {
        if (_rlClearIfOurs(slots[i].prop)) cleared = true;
    }
    if (_rlClearIfOurs(_rlRotationSlot(layer))) cleared = true;
    return cleared;
}

function _rlClearIfOurs(prop) {
    var expr = _rlExpressionOf(prop);
    if (!expr || (expr.indexOf(RAIL_MARK) === -1 && expr.indexOf("/* RailAlm */") === -1)) return false;
    try {
        prop.expression = "";
        return true;
    } catch (e) { return false; }
}

function _rlSelectLayers(comp, layers) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (e) {}
    }
    for (i = 0; i < layers.length; i++) {
        try { if (layers[i]) layers[i].selected = true; } catch (e2) {}
    }
}

function _rlLayerOnlyExpr(pathExpr) {
    var cut = pathExpr.indexOf(")(");
    if (cut < 0) return pathExpr;
    return pathExpr.substring(0, cut + 1);
}

function _rlBuildExpression(pathExpr, mode, base, axis) {
    return [
        RAIL_MARK,
        "try {",
        "var pathLayer = " + _rlLayerOnlyExpr(pathExpr) + ";",
        "var pathProp = " + pathExpr + ";",
        "var MODE = " + _rlJsString(mode) + ";",
        "var BASE = " + _rlNumLit(base) + ";",
        "var AXIS = " + String(axis) + ";",
        _rlExpressionBody(),
        "} catch (err) {",
        "value;",
        "}"
    ].join("\n");
}

function _rlExpressionBody() {
    return [
        "function fxValue(layer, name, fallback) {",
        "var oldName = name.indexOf(\"Rail \") === 0 ? (\"RailAlm \" + name.substring(5)) : name;",
        "try { return layer.effect(\"Rail\")(name); } catch (e1) {}",
        "try { return layer.effect(\"Rail\")(oldName); } catch (e2) {}",
        "try { return layer.effect(\"RailAlm\")(name); } catch (e3) {}",
        "try { return layer.effect(\"RailAlm\")(oldName); } catch (e4) {}",
        "try { return layer.effect(name)(1).value; } catch (e5) {}",
        "try { return layer.effect(oldName)(1).value; } catch (e6) {}",
        "return fallback;",
        "}",
        "function is3D(layer) {",
        "try { return layer.transform.position.value.length > 2; }",
        "catch (e) { return false; }",
        "}",
        "function mix(a, b, t) {",
        "if (a !== null && typeof a === 'object' && a.length !== undefined) {",
        "var out = [];",
        "for (var k = 0; k < a.length; k++) out.push(a[k] + ((b[k] !== undefined ? b[k] : a[k]) - a[k]) * t);",
        "return out;",
        "}",
        "return a + (b - a) * t;",
        "}",
        "function wrapIndex(n, max, allowEnd) {",
        "if (!(max > 0)) return 0;",
        "if (allowEnd && n === max) return max;",
        "var r = n % max;",
        "if (r < 0) r += max;",
        "return r;",
        "}",
        "function lerp(a, b, t) { return a + (b - a) * t; }",
        "function lerp2(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }",
        "function dist2(a, b) {",
        "var dx = a[0] - b[0];",
        "var dy = a[1] - b[1];",
        "return Math.sqrt(dx * dx + dy * dy);",
        "}",
        "function samePt(a, b) {",
        "return Math.abs(a[0] - b[0]) < 0.0001 && Math.abs(a[1] - b[1]) < 0.0001;",
        "}",
        "function norm2(v) {",
        "var len = Math.sqrt(v[0] * v[0] + v[1] * v[1]);",
        "if (len < 0.0000001) return [1, 0];",
        "return [v[0] / len, v[1] / len];",
        "}",
        "function cubic(p0, p1, p2, p3, t) {",
        "var a = lerp2(p0, p1, t);",
        "var b = lerp2(p1, p2, t);",
        "var c = lerp2(p2, p3, t);",
        "return lerp2(lerp2(a, b, t), lerp2(b, c, t), t);",
        "}",
        "function cubicTan(p0, p1, p2, p3, t) {",
        "var u = 1 - t;",
        "var x = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);",
        "var y = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);",
        "return [x, y];",
        "}",
        "function arcT(p0, p1, p2, p3, t, samples) {",
        "if (samePt(p0, p1) && samePt(p3, p2)) return t;",
        "if (t <= 0.00000001) return 0.00000001;",
        "if (t >= 0.99999999) return 0.99999999;",
        "var n = Math.max(1, Math.round(samples));",
        "var lengths = [0];",
        "var prev = p0;",
        "var total = 0;",
        "var i, ti, pt, span, seg, target;",
        "for (i = 1; i <= n; i++) {",
        "ti = i / n;",
        "pt = cubic(p0, p1, p2, p3, ti);",
        "total += dist2(pt, prev);",
        "lengths.push(total);",
        "prev = pt;",
        "}",
        "if (total < 0.0000001) return t;",
        "target = t * total;",
        "for (i = 0; i < n; i++) {",
        "if (lengths[i] <= target && target <= lengths[i + 1]) {",
        "span = lengths[i + 1] - lengths[i];",
        "seg = span < 0.0000001 ? 0 : (target - lengths[i]) / span;",
        "return lerp(i / n, (i + 1) / n, seg);",
        "}",
        "}",
        "return t;",
        "}",
        "function readXform(group) {",
        "return {",
        "pos: group('ADBE Vector Position').value,",
        "anc: group('ADBE Vector Anchor').value,",
        "sc: group('ADBE Vector Scale').value,",
        "rot: group('ADBE Vector Rotation').value",
        "};",
        "}",
        "function shapeTransforms(prop) {",
        "var groups = [];",
        "var current = prop;",
        "var guard = 0;",
        "var parent, xf;",
        "while (guard < 24) {",
        "guard++;",
        "try { parent = current.propertyGroup(1); }",
        "catch (e) { break; }",
        "if (!parent || parent === current) break;",
        "current = parent;",
        "try {",
        "xf = current('ADBE Vector Transform Group');",
        "groups.push(readXform(xf));",
        "} catch (e2) {}",
        "}",
        "return groups;",
        "}",
        "function xformPoint(p, xf) {",
        "var x = p[0] - xf.anc[0];",
        "var y = p[1] - xf.anc[1];",
        "if (xf.sc[0] !== 100) x *= xf.sc[0] / 100;",
        "if (xf.sc[1] !== 100) y *= xf.sc[1] / 100;",
        "if ((xf.rot % 360) !== 0) {",
        "var rad = degreesToRadians(xf.rot);",
        "var c = Math.cos(rad);",
        "var s = Math.sin(rad);",
        "var rx = x * c - y * s;",
        "var ry = x * s + y * c;",
        "return [rx + xf.pos[0], ry + xf.pos[1]];",
        "}",
        "return [x + xf.pos[0], y + xf.pos[1]];",
        "}",
        "function xformDir(v, xf) {",
        "var x = v[0];",
        "var y = v[1];",
        "if (xf.sc[0] !== 100) x *= xf.sc[0] / 100;",
        "if (xf.sc[1] !== 100) y *= xf.sc[1] / 100;",
        "if ((xf.rot % 360) !== 0) {",
        "var rad = degreesToRadians(xf.rot);",
        "var c = Math.cos(rad);",
        "var s = Math.sin(rad);",
        "return [x * c - y * s, x * s + y * c];",
        "}",
        "return [x, y];",
        "}",
        "function applyGroupsToPoint(p, groups) {",
        "var i;",
        "for (i = 0; i < groups.length; i++) p = xformPoint(p, groups[i]);",
        "return p;",
        "}",
        "function applyGroupsToDir(v, groups) {",
        "var i;",
        "for (i = 0; i < groups.length; i++) v = xformDir(v, groups[i]);",
        "return norm2(v);",
        "}",
        "function sampleVertex(floatIndex, samples, wantTan) {",
        "var pts = pathProp.points();",
        "var inn = pathProp.inTangents();",
        "var outT = pathProp.outTangents();",
        "var closed = pathProp.isClosed();",
        "var count = pts.length;",
        "if (count < 2) {",
        "var only = count ? pts[0] : [0, 0];",
        "only = applyGroupsToPoint(only, shapeTransforms(pathProp));",
        "return { point: only, tangent: [1, 0], normal: [0, 1] };",
        "}",
        "var wrapAt = closed ? count : count - 1;",
        "var idx = wrapIndex(floatIndex, wrapAt, !closed);",
        "var edge = 0.00000001;",
        "if (idx < edge) idx = edge;",
        "if (idx > wrapAt - edge) idx = wrapAt - edge;",
        "var start = wrapIndex(Math.floor(idx), wrapAt, !closed);",
        "var end = wrapIndex(Math.floor(idx + 1), wrapAt, !closed);",
        "var t = idx - Math.floor(idx);",
        "if (t < edge) t = edge;",
        "if (t > 0.99999999) t = 0.99999999;",
        "var p0 = pts[start];",
        "var p3 = pts[end];",
        "var ot = outT[start] || [0, 0];",
        "var it = inn[end] || [0, 0];",
        "var p1 = [ot[0] + p0[0], ot[1] + p0[1]];",
        "var p2 = [it[0] + p3[0], it[1] + p3[1]];",
        "var groups = shapeTransforms(pathProp);",
        "var g;",
        "for (g = 0; g < groups.length; g++) {",
        "p0 = xformPoint(p0, groups[g]);",
        "p1 = xformPoint(p1, groups[g]);",
        "p2 = xformPoint(p2, groups[g]);",
        "p3 = xformPoint(p3, groups[g]);",
        "}",
        "var at = arcT(p0, p1, p2, p3, t, samples);",
        "var point = cubic(p0, p1, p2, p3, at);",
        "var tangent = [1, 0];",
        "if (wantTan) tangent = norm2(cubicTan(p0, p1, p2, p3, at));",
        "return { point: point, tangent: tangent, normal: [-tangent[1], tangent[0]] };",
        "}",
        "function sampleCurve(t, wantTan) {",
        "var closed = pathProp.isClosed();",
        "var searchAt = wrapIndex(t, 1, true);",
        "if (!closed) {",
        "if (searchAt < 0.000000000001) searchAt = 0.000000000001;",
        "if (searchAt > 0.999999999999) searchAt = 0.999999999999;",
        "}",
        "var groups = shapeTransforms(pathProp);",
        "var point = applyGroupsToPoint(pathProp.pointOnPath(searchAt), groups);",
        "var tangent = [1, 0];",
        "if (wantTan) tangent = applyGroupsToDir(pathProp.tangentOnPath(searchAt), groups);",
        "return { point: point, tangent: tangent, normal: [-tangent[1], tangent[0]] };",
        "}",
        "function toParentSpace(layerPoint) {",
        "var self3 = is3D(thisLayer);",
        "var path3 = is3D(pathLayer);",
        "var p = [layerPoint[0], layerPoint[1]];",
        "var world = (self3 && path3) ? pathLayer.toWorld([p[0], p[1], 0]) : pathLayer.toComp(p);",
        "if (thisLayer.hasParent) {",
        "var parent = thisLayer.parent;",
        "var parent3 = is3D(parent);",
        "world = (self3 && parent3) ? parent.fromWorld(world) : parent.fromComp(world);",
        "}",
        "return world;",
        "}",
        "function addOffset(p, offset) {",
        "var x = p[0] + offset[0];",
        "var y = p[1] + offset[1];",
        "var z = (p.length > 2 ? p[2] : 0) + (offset.length > 2 ? offset[2] : 0);",
        "if (p.length > 2 || is3D(thisLayer)) return [x, y, z];",
        "return [x, y];",
        "}",
        "var selfSlide = fxValue(thisLayer, 'Rail Slide', 0);",
        "var selfLift = fxValue(thisLayer, 'Rail Lift', 0);",
        "var selfDerail = fxValue(thisLayer, 'Rail Derail', 0);",
        "var selfOffset = fxValue(thisLayer, 'Rail Offset', [0, 0, 0]);",
        "var selfSpin = fxValue(thisLayer, 'Rail Spin', 0);",
        "var selfPos = fxValue(thisLayer, 'Rail Position', 100);",
        "var selfRot = fxValue(thisLayer, 'Rail Rotation', 100);",
        "var selfAccuracy = fxValue(thisLayer, 'Rail Accuracy', 12);",
        "var parentSlide = fxValue(pathLayer, 'Rail Slide', 0);",
        "var parentLift = fxValue(pathLayer, 'Rail Lift', 0);",
        "var parentDerail = fxValue(pathLayer, 'Rail Derail', 0);",
        "var parentOffset = fxValue(pathLayer, 'Rail Offset', [0, 0, 0]);",
        "var parentSpin = fxValue(pathLayer, 'Rail Spin', 0);",
        "var parentPos = fxValue(pathLayer, 'Rail Position', 100);",
        "var parentRot = fxValue(pathLayer, 'Rail Rotation', 100);",
        "var slide = (selfSlide + parentSlide) / 100;",
        "var lift = selfLift + parentLift;",
        "var derail = selfDerail + parentDerail;",
        "var offset = [selfOffset[0] + parentOffset[0], selfOffset[1] + parentOffset[1], (selfOffset.length > 2 ? selfOffset[2] : 0) + (parentOffset.length > 2 ? parentOffset[2] : 0)];",
        "var spin = selfSpin + parentSpin;",
        "var result = value;",
        "if (MODE === 'points-rot' || MODE === 'curve-rot') {",
        "var rotBlend = (selfRot / 100) * (parentRot / 100);",
        "if (rotBlend !== 0) {",
        "var rotSample = MODE === 'points-rot' ? sampleVertex(BASE + slide, selfAccuracy, true) : sampleCurve(BASE + slide, true);",
        "var compTan = pathLayer.toCompVec(rotSample.tangent);",
        "var tangentAngle = radiansToDegrees(Math.atan2(compTan[1], compTan[0]));",
        "result = mix(value, value + tangentAngle + spin, rotBlend);",
        "}",
        "} else {",
        "var posBlend = (selfPos / 100) * (parentPos / 100);",
        "if (posBlend !== 0) {",
        "var wantTan = (derail !== 0) || (lift !== 0);",
        "var posSample = MODE === 'points' ? sampleVertex(BASE + slide, selfAccuracy, wantTan) : sampleCurve(BASE + slide, wantTan);",
        "var local = posSample.point;",
        "if (lift !== 0) local = [local[0] + posSample.normal[0] * lift, local[1] + posSample.normal[1] * lift];",
        "if (derail !== 0) local = [local[0] + posSample.tangent[0] * derail, local[1] + posSample.tangent[1] * derail];",
        "var wet = addOffset(toParentSpace(local), offset);",
        "if (AXIS < 0) {",
        "if (value.length > 2) result = mix(value, [wet[0], wet[1], wet.length > 2 ? wet[2] : 0], posBlend);",
        "else result = mix(value, [wet[0], wet[1]], posBlend);",
        "} else {",
        "result = mix(value, wet[AXIS], posBlend);",
        "}",
        "}",
        "}",
        "result;"
    ].join("\n");
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.railPing = railPing;
    $.global.railSelection = railSelection;
    $.global.railAttach = railAttach;
    $.global.railCreatePath = railCreatePath;
    $.global.railDetach = railDetach;
}

