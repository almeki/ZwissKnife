/* Wiggle tab. */
/*
 * Wiggle — ExtendScript host.
 * Writes a wiggle() expression onto selected properties and onto picked
 * transform properties of selected layers.
 * Looping uses the public crossfade of two wiggles so the cycle has no seam.
 */

function wigglePing() {
    return "ok";
}

var WIGGLE_SEP = "|~|";
var WIGGLE_KINDS = ["pos", "scale", "rot", "opac", "anchor"];

function _wigglePropPath(prop) {
    var parts = [];
    try {
        var depth = prop.propertyDepth;
        var p = prop;
        for (var d = depth; d > 0; d--) {
            parts.unshift(p.propertyIndex);
            p = p.parentProperty;
        }
        if (p && typeof p.index === "number") parts.unshift("L" + p.index);
    } catch (e) {
        parts.push("?");
    }
    return parts.join("/");
}

function _wiggleOwnerLayer(prop) {
    try {
        var p = prop;
        while (p.parentProperty) p = p.parentProperty;
        return p;
    } catch (e) {
        return null;
    }
}

function _wiggleKindOf(prop) {
    var mn = "";
    try {
        mn = prop.matchName;
        if (prop.parentProperty.matchName !== "ADBE Transform Group") return "";
    } catch (e) {
        return "";
    }
    if (mn === "ADBE Position" || mn === "ADBE Position_0" || mn === "ADBE Position_1" || mn === "ADBE Position_2") return "pos";
    if (mn === "ADBE Scale") return "scale";
    if (mn === "ADBE Rotate X" || mn === "ADBE Rotate Y" || mn === "ADBE Rotate Z" || mn === "ADBE Orientation") return "rot";
    if (mn === "ADBE Opacity") return "opac";
    if (mn === "ADBE Anchor Point") return "anchor";
    return "";
}

/* axes: null for every dimension, or [x, y, z] booleans for separated Position. */
function _wiggleKindProps(layer, kind, axes) {
    var out = [];
    var tg = null;
    try {
        tg = layer.property("ADBE Transform Group");
    } catch (e) {
        tg = null;
    }
    if (!tg) return out;

    function add(name) {
        try {
            var p = tg.property(name);
            if (p) out.push(p);
        } catch (e) {}
    }

    if (kind === "pos") {
        var pos = null;
        try { pos = tg.property("ADBE Position"); } catch (ePos) { pos = null; }
        var separated = false;
        try { separated = !!(pos && pos.dimensionsSeparated); } catch (eSep) { separated = false; }
        if (!separated) {
            if (pos) out.push(pos);
            return out;
        }
        var is3D = false;
        try { is3D = !!layer.threeDLayer; } catch (e3) { is3D = false; }
        var any = axes && (axes[0] || axes[1] || axes[2]);
        var count = is3D ? 3 : 2;
        for (var i = 0; i < count; i++) {
            if (!any || axes[i]) add("ADBE Position_" + i);
        }
    } else if (kind === "scale") {
        add("ADBE Scale");
    } else if (kind === "rot") {
        add("ADBE Rotate Z");
    } else if (kind === "opac") {
        add("ADBE Opacity");
    } else if (kind === "anchor") {
        add("ADBE Anchor Point");
    }
    return out;
}

function _wiggleIsWiggle(e) {
    return /wiggle\s*\(/.test(e) || (/\bfreq\s*=/.test(e) && /\bamp\s*=/.test(e));
}

function _wiggleExprOf(prop) {
    var e = "";
    try {
        e = prop.expressionEnabled ? String(prop.expression || "") : "";
    } catch (eExpr) {
        e = "";
    }
    return _wiggleIsWiggle(e) ? e : "";
}

function _wiggleClearProp(prop, seen, removed) {
    var key = _wigglePropPath(prop);
    if (seen[key]) return;
    seen[key] = true;
    var e = "";
    try {
        e = String(prop.expression || "");
    } catch (eExpr) {
        return;
    }
    if (!e || !_wiggleIsWiggle(e)) return;
    try {
        prop.expression = "";
        removed.push(prop.name);
    } catch (eSet) {}
}

function _wiggleClearGroup(group, seen, removed) {
    var n = 0;
    try {
        n = group.numProperties;
    } catch (eNum) {
        return;
    }
    for (var i = 1; i <= n; i++) {
        var p = null;
        try {
            p = group.property(i);
        } catch (eProp) {
            p = null;
        }
        if (!p) continue;
        var type;
        try {
            type = p.propertyType;
        } catch (eType) {
            continue;
        }
        if (type === PropertyType.PROPERTY) _wiggleClearProp(p, seen, removed);
        else _wiggleClearGroup(p, seen, removed);
    }
}

/* Removes wiggle expressions from selected properties and from every property of selected layers. */
function removeWiggle() {
    try {
        if (!app.project) return "err|No project open";
        var item = app.project.activeItem;
        if (!item || !(item instanceof CompItem)) return "err|Open a composition";

        var props = _wiggleSelectedProps(item);
        var layers = _wiggleSelectedLayers(item, props);
        if (!props.length && !layers.length) return "err|Select a layer or properties";

        var seen = {};
        var removed = [];
        var i;
        app.beginUndoGroup("Wiggle remove");
        try {
            for (i = 0; i < props.length; i++) _wiggleClearProp(props[i], seen, removed);
            for (i = 0; i < layers.length; i++) _wiggleClearGroup(layers[i], seen, removed);
        } finally {
            app.endUndoGroup();
        }

        if (!removed.length) return "ok|No wiggles to remove";
        return "ok|Removed " + removed.length + (removed.length === 1 ? " wiggle" : " wiggles");
    } catch (err) {
        try { app.endUndoGroup(); } catch (eEnd) {}
        return "err|" + String(err);
    }
}

function _wiggleSelectedProps(item) {
    var out = [];
    var props = [];
    try {
        props = item.selectedProperties || [];
    } catch (e) {
        props = [];
    }
    for (var i = 0; i < props.length; i++) {
        try {
            if (props[i].propertyType === PropertyType.PROPERTY) out.push(props[i]);
        } catch (eType) {}
    }
    return out;
}

function _wiggleSelectedLayers(item, props) {
    var out = [];
    var seen = {};
    var i;
    var layers = [];
    try {
        layers = item.selectedLayers || [];
    } catch (e) {
        layers = [];
    }
    for (i = 0; i < layers.length; i++) {
        if (!seen[layers[i].index]) {
            seen[layers[i].index] = true;
            out.push(layers[i]);
        }
    }
    for (i = 0; i < props.length; i++) {
        var layer = _wiggleOwnerLayer(props[i]);
        if (layer && typeof layer.index === "number" && !seen[layer.index]) {
            seen[layer.index] = true;
            out.push(layer);
        }
    }
    return out;
}

/*
 * Returns "none", or
 * "sel" SEP selectionKey SEP label SEP flags SEP expression
 * where flags is "pos=ws,scale=,..." (w: has a wiggle on a selected layer, s: selected in the timeline).
 */
function wiggleGetSelection() {
    try {
        if (!app.project) return "none";
        var item = app.project.activeItem;
        if (!item || !(item instanceof CompItem)) return "none";

        var props = _wiggleSelectedProps(item);
        var layers = _wiggleSelectedLayers(item, props);
        var keys = [];
        var expr = "";
        var label = "";
        var wiggled = {};
        var selected = {};
        var i;
        var k;

        for (i = 0; i < layers.length; i++) keys.push("L" + layers[i].index);

        for (i = 0; i < props.length; i++) {
            var prop = props[i];
            keys.push(_wigglePropPath(prop));
            var kind = _wiggleKindOf(prop);
            if (kind) selected[kind] = true;
            if (!expr) {
                var e = _wiggleExprOf(prop);
                if (e) {
                    expr = e;
                    var owner = _wiggleOwnerLayer(prop);
                    label = prop.name + (owner && owner.name ? " · " + owner.name : "");
                }
            }
        }

        for (k = 0; k < WIGGLE_KINDS.length; k++) {
            var kindName = WIGGLE_KINDS[k];
            for (i = 0; i < layers.length; i++) {
                var list = _wiggleKindProps(layers[i], kindName, null);
                for (var j = 0; j < list.length; j++) {
                    var found = _wiggleExprOf(list[j]);
                    if (!found) continue;
                    wiggled[kindName] = true;
                    if (!expr) {
                        expr = found;
                        label = list[j].name + (layers[i].name ? " · " + layers[i].name : "");
                    }
                }
            }
        }

        var flags = [];
        for (k = 0; k < WIGGLE_KINDS.length; k++) {
            var name = WIGGLE_KINDS[k];
            flags.push(name + "=" + (wiggled[name] ? "w" : "") + (selected[name] ? "s" : ""));
        }

        return "sel" + WIGGLE_SEP + item.id + ":" + keys.join(",") + WIGGLE_SEP + label + WIGGLE_SEP + flags.join(",") + WIGGLE_SEP + expr;
    } catch (err) {
        return "none";
    }
}

function _wiggleNum(n, fallback) {
    n = Number(n);
    if (isNaN(n) || !isFinite(n)) n = fallback;
    return Math.round(n * 1000) / 1000;
}

function _wiggleExpr(freq, amp, loopDur, looping, xOn, yOn, zOn, valueDims, stepFps) {
    var lines = [];
    lines.push("freq = " + freq + ";");
    lines.push("amp = " + amp + ";");

    if (freq === 0) {
        lines.push("value;");
        return lines.join("\n");
    }

    if (stepFps > 0) {
        lines.push("steps = " + stepFps + ";");
        lines.push("posterizeTime(steps);");
    }

    /* A plain linear blend of two independent wiggles shrinks to ~71% amplitude mid-loop;
       dividing by the blend's length keeps the amount steady and the seam exact. */
    if (looping) {
        lines.push("loopDur = " + loopDur + ";");
        lines.push("t = time % loopDur;");
        lines.push("wA = wiggle(freq, amp, 1, 0.5, t);");
        lines.push("wB = wiggle(freq, amp, 1, 0.5, t - loopDur);");
        lines.push("k = t / loopDur;");
        lines.push("mixed = add(mul(sub(wA, value), 1 - k), mul(sub(wB, value), k));");
        lines.push("w = add(value, div(mixed, Math.sqrt((1 - k) * (1 - k) + k * k)));");
    } else {
        lines.push("w = wiggle(freq, amp, 1, 0.5, time);");
    }

    var dims = [!!xOn, !!yOn, !!zOn];
    var anyDim = dims[0] || dims[1] || dims[2];
    var allDim = dims[0] && dims[1] && dims[2];
    var hits = false;
    var i;

    if (anyDim && !allDim && valueDims > 1) {
        for (i = 0; i < valueDims && i < 3; i++) {
            if (dims[i]) hits = true;
        }
    }

    if (hits) {
        var parts = [];
        for (i = 0; i < valueDims; i++) {
            if (i < 3 && dims[i]) parts.push("w[" + i + "]");
            else parts.push("value[" + i + "]");
        }
        lines.push("[" + parts.join(", ") + "];");
    } else {
        lines.push("w;");
    }

    return lines.join("\n");
}

function _wiggleValueDims(prop) {
    var v;
    try {
        v = prop.value;
    } catch (e) {
        return 1;
    }
    if (v === null || v === undefined) return 1;
    var n = 1;
    try {
        if (typeof v.length === "number" && v.length > 0) n = v.length;
    } catch (e2) {}
    /* Scripting reports Position, Anchor Point and Scale of a 2D layer with three values;
       the expression sees two, so value[2] there would break it. */
    if (n === 3) {
        var mn = "";
        try { mn = prop.matchName; } catch (e3) { mn = ""; }
        if (mn === "ADBE Position" || mn === "ADBE Anchor Point" || mn === "ADBE Scale") {
            var layer = _wiggleOwnerLayer(prop);
            var is3D = true;
            try { is3D = !!layer.threeDLayer; } catch (e4) { is3D = true; }
            if (!is3D) n = 2;
        }
    }
    return n;
}

function _wiggleSkipReason(prop) {
    var t;
    try {
        t = prop.propertyValueType;
    } catch (e) {
        return "cannot wiggle";
    }
    if (t === PropertyValueType.CUSTOM_VALUE || t === PropertyValueType.NO_VALUE) return "cannot wiggle";
    if (t === PropertyValueType.MASK_INDEX) return "is a mask";
    if (t === PropertyValueType.SHAPE) return "is a shape";
    if (t === PropertyValueType.TEXT_DOCUMENT) return "is text";
    if (t === PropertyValueType.MARKER) return "is a marker";
    var canSet = false;
    try {
        canSet = !!prop.canSetExpression;
    } catch (eCan) {
        canSet = false;
    }
    if (!canSet) return "cannot take an expression";
    return "";
}

function _wiggleJoinNames(names) {
    if (!names.length) return "";
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + " and " + names[1];
    return names.slice(0, names.length - 1).join(", ") + ", and " + names[names.length - 1];
}

/* targetsCsv: comma list of kinds from WIGGLE_KINDS to add on every selected layer. */
function applyWiggle(freq, amp, loopDur, looping, xOn, yOn, zOn, targetsCsv, stepping, stepFps) {
    try {
        if (!app.project) return "err|No project open";
        var item = app.project.activeItem;
        if (!item || !(item instanceof CompItem)) return "err|Open a composition";

        freq = _wiggleNum(freq, 2);
        amp = _wiggleNum(amp, 10);
        loopDur = _wiggleNum(loopDur, 10);
        if (loopDur < 0.01) loopDur = 0.01;
        looping = !!looping;
        stepFps = stepping ? _wiggleNum(stepFps, 12) : 0;
        if (stepFps < 0) stepFps = 0;

        var targets = [];
        var rawTargets = String(targetsCsv || "").split(",");
        var i;
        var k;
        for (i = 0; i < rawTargets.length; i++) {
            for (k = 0; k < WIGGLE_KINDS.length; k++) {
                if (rawTargets[i] === WIGGLE_KINDS[k]) targets.push(rawTargets[i]);
            }
        }

        var props = _wiggleSelectedProps(item);
        var layers = _wiggleSelectedLayers(item, props);
        if (!props.length && !layers.length) return "err|Select a layer or properties";
        if (!props.length && !targets.length) return "err|Pick Position, Scale, Rotation… or select properties";

        var pending = [];
        var seen = {};
        var skipped = [];
        var axes = [!!xOn, !!yOn, !!zOn];

        function queue(prop) {
            var key = _wigglePropPath(prop);
            if (seen[key]) return;
            seen[key] = true;
            var reason = _wiggleSkipReason(prop);
            if (reason) {
                skipped.push(prop.name + " " + reason);
                return;
            }
            pending.push(prop);
        }

        for (i = 0; i < props.length; i++) queue(props[i]);
        for (i = 0; i < layers.length; i++) {
            for (k = 0; k < targets.length; k++) {
                var list = _wiggleKindProps(layers[i], targets[k], axes);
                for (var j = 0; j < list.length; j++) queue(list[j]);
            }
        }

        if (!pending.length) return "err|" + (skipped.length ? skipped.join("; ") : "Nothing to wiggle");

        var applied = 0;
        app.beginUndoGroup("Wiggle");
        try {
            for (i = 0; i < pending.length; i++) {
                var target = pending[i];
                var expr = _wiggleExpr(freq, amp, loopDur, looping, xOn, yOn, zOn, _wiggleValueDims(target), stepFps);
                try {
                    target.expression = expr;
                    try { target.expressionEnabled = true; } catch (eEn) {}
                    applied++;
                } catch (eSet) {
                    skipped.push(target.name + " could not be written");
                }
            }
        } finally {
            app.endUndoGroup();
        }

        if (!applied) return "err|" + skipped.join("; ");

        var msg = "Applied to " + applied + (applied === 1 ? " property" : " properties");
        if (skipped.length) msg += ". Skipped " + _wiggleJoinNames(skipped);
        return "ok|" + msg;
    } catch (err) {
        try { app.endUndoGroup(); } catch (eEnd) {}
        return "err|" + String(err);
    }
}

// index.jsx loads this file from inside a function. Function declarations
// stay in that scope, so the panel's evalScript cannot see them and CEP
// returns an empty string ("Bad response from AE"). Publish the entry points.
if (typeof $ !== "undefined" && $.global) {
    $.global.wigglePing = wigglePing;
    $.global.removeWiggle = removeWiggle;
    $.global.wiggleGetSelection = wiggleGetSelection;
    $.global.applyWiggle = applyWiggle;
}

