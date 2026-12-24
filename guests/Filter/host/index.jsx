/* Filter — ExtendScript host (After Effects) */

var TA_CP1252 = {
    "\u20AC": 128, "\u201A": 130, "\u0192": 131, "\u201E": 132, "\u2026": 133, "\u2020": 134, "\u2021": 135,
    "\u02C6": 136, "\u2030": 137, "\u0160": 138, "\u2039": 139, "\u0152": 140, "\u017D": 142, "\u2018": 145,
    "\u2019": 146, "\u201C": 147, "\u201D": 148, "\u2022": 149, "\u2013": 150, "\u2014": 151, "\u02DC": 152,
    "\u2122": 153, "\u0161": 154, "\u203A": 155, "\u0153": 156, "\u017E": 158, "\u0178": 159
};

var TA_NO_UNDO = { select: true, deselect: true };
var TA_ALLOW_EMPTY = { select: true };

function filterPing() {
    return '{"ok":true}';
}

function filterFind(spec) {
    return _taSafe(function () {
        var s = _taParse(spec);
        var comp = _taComp();
        if (!comp) return { ok: true, comp: false, count: 0, total: 0 };
        var layers = _taMatch(comp, s);
        return { ok: true, comp: true, count: layers.length, total: comp.numLayers };
    });
}

function filterRun(spec) {
    return _taSafe(function () {
        var s = _taParse(spec);
        var comp = _taComp();
        if (!comp) return { ok: false, error: "No active composition" };
        var fn = TA_ACTIONS[s.action];
        if (!fn) return { ok: false, error: "Unknown action: " + s.action };
        var layers = _taMatch(comp, s);
        if (!layers.length && !TA_ALLOW_EMPTY[s.action]) return { ok: false, error: "No matching layers" };

        var color = null;
        if (s.action === "fill" || s.action === "stroke") {
            color = _taPickColor();
            if (!color) return { ok: true, comp: true, count: layers.length, total: comp.numLayers, message: "Cancelled" };
        }

        var undo = !TA_NO_UNDO[s.action];
        if (undo) app.beginUndoGroup("Filter - " + s.action);
        try {
            fn(comp, layers, s.arg, color);
        } finally {
            if (undo) app.endUndoGroup();
        }
        return { ok: true, comp: true, count: layers.length, total: comp.numLayers };
    });
}

function filterLabels() {
    return _taSafe(function () {
        var colors = [];
        var names = [];
        var oldEnc = $.appEncoding;
        var i, j, raw, hex, c;
        $.appEncoding = "CP1252";
        try {
            for (i = 1; i <= 16; i++) {
                hex = "";
                try {
                    raw = app.preferences.getPrefAsString("Label Preference Color Section 5", "Label Color ID 2 # " + i, PREFType.PREF_Type_MACHINE_INDEPENDENT);
                    for (j = 1; j < raw.length; j++) {
                        c = raw.charCodeAt(j);
                        if (c > 255) c = TA_CP1252[raw.charAt(j)] || 0;
                        hex += (c < 16 ? "0" : "") + c.toString(16);
                    }
                } catch (e) {}
                colors.push(hex.length === 6 ? "#" + hex.toUpperCase() : "");
            }
        } finally {
            $.appEncoding = oldEnc;
        }
        for (i = 1; i <= 16; i++) {
            try {
                names.push(app.preferences.getPrefAsString("Label Preference Text Section 7", "Label Text ID 2 # " + i, PREFType.PREF_Type_MACHINE_INDEPENDENT));
            } catch (e2) {
                names.push("");
            }
        }
        return { ok: true, colors: colors, names: names };
    });
}

/* ---------- matching ---------- */

function _taMatch(comp, s) {
    var ctx = _taContext(comp);
    var inc = [];
    var exc = [];
    var out = [];
    var filters = s.filters || [];
    var i, f, test, layer;

    for (i = 0; i < filters.length; i++) {
        f = filters[i];
        test = TA_FILTERS[f.cb];
        if (!test) continue;
        (f.not ? exc : inc).push({ test: test, arg: f.arg });
    }
    if (!inc.length && !exc.length) return out;

    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (_taPass(layer, inc, exc, s.mode === "all", ctx)) out.push(layer);
    }
    return out;
}

function _taPass(layer, inc, exc, all, ctx) {
    var i, hit;
    for (i = 0; i < exc.length; i++) {
        if (_taTest(exc[i], layer, ctx)) return false;
    }
    if (!inc.length) return true;
    for (i = 0; i < inc.length; i++) {
        hit = _taTest(inc[i], layer, ctx);
        if (all && !hit) return false;
        if (!all && hit) return true;
    }
    return all;
}

function _taTest(f, layer, ctx) {
    try {
        return !!f.test(layer, f.arg, ctx);
    } catch (e) {
        return false;
    }
}

function _taContext(comp) {
    var parents = {};
    var i, p;
    for (i = 1; i <= comp.numLayers; i++) {
        p = comp.layer(i).parent;
        if (p) parents[p.index] = true;
    }
    return {
        parents: parents,
        time: comp.time,
        duration: comp.duration,
        waStart: comp.workAreaStart,
        waEnd: comp.workAreaStart + comp.workAreaDuration,
        regex: {}
    };
}

var TA_FILTERS = {
    shape: function (l) { return l instanceof ShapeLayer; },
    solid: function (l) { return _taMain(l) instanceof SolidSource && !l.nullLayer && !l.adjustmentLayer; },
    text: function (l) { return l instanceof TextLayer; },
    image: function (l) {
        var m = _taMain(l);
        return m instanceof FileSource && m.isStill && !_taExtIn(m, ["ai", "eps", "pdf", "psd", "psb"]);
    },
    video: function (l) {
        var m = _taMain(l);
        return m instanceof FileSource && !m.isStill && l.source.hasVideo;
    },
    audio: function (l) { return l.hasAudio && l.audioEnabled; },
    illustrator: function (l) { return _taExtIn(_taMain(l), ["ai", "eps", "pdf"]); },
    photoshop: function (l) { return _taExtIn(_taMain(l), ["psd", "psb"]); },
    nullLayer: function (l) { return l.nullLayer; },
    adjustment: function (l) { return l.adjustmentLayer; },
    light: function (l) { return l instanceof LightLayer; },
    camera: function (l) { return l instanceof CameraLayer; },
    comp: function (l) { return l.source instanceof CompItem; },
    rect: function (l) { return _taVector(l, "ADBE Vector Shape - Rect"); },
    ellipse: function (l) { return _taVector(l, "ADBE Vector Shape - Ellipse"); },
    triangle: function (l) {
        return _taVector(l, "ADBE Vector Shape - Star", function (p) {
            return p.property("ADBE Vector Star Type").value === 2 && p.property("ADBE Vector Star Points").value === 3;
        });
    },
    polygon: function (l) {
        return _taVector(l, "ADBE Vector Shape - Star", function (p) {
            return p.property("ADBE Vector Star Type").value === 2 && p.property("ADBE Vector Star Points").value !== 3;
        });
    },
    star: function (l) {
        return _taVector(l, "ADBE Vector Shape - Star", function (p) {
            return p.property("ADBE Vector Star Type").value === 1;
        });
    },
    path: function (l) { return _taVector(l, "ADBE Vector Shape - Group"); },
    matteParent: function (l) { return l.isTrackMatte; },
    matteChild: function (l) {
        if (typeof l.hasTrackMatte === "boolean") return l.hasTrackMatte;
        return l.trackMatteType !== TrackMatteType.NO_TRACK_MATTE;
    },
    matteInverted: function (l) {
        var t = l.trackMatteType;
        return t === TrackMatteType.ALPHA_INVERTED || t === TrackMatteType.LUMA_INVERTED;
    },
    guide: function (l) { return l.guideLayer; },

    keyframes: function (l) { return _taWalk(l, function (p) { return p.numKeys > 0; }); },
    expression: function (l) {
        return _taWalk(l, function (p) { return p.canSetExpression && p.expressionEnabled && p.expression !== ""; });
    },
    selected: function (l) { return l.selected; },
    visible: function (l) { return l.enabled; },
    solo: function (l) { return l.solo; },
    locked: function (l) { return l.locked; },
    shy: function (l) { return l.shy; },
    notShy: function (l) { return !l.shy; },
    isParent: function (l, arg, ctx) { return !!ctx.parents[l.index]; },
    parented: function (l) { return l.parent !== null; },
    orphan: function (l) { return l.parent === null; },
    masks: function (l) { return l.property("ADBE Mask Parade").numProperties > 0; },
    effects: function (l) { return l.property("ADBE Effect Parade").numProperties > 0; },
    threeD: function (l) { return l.threeDLayer; },
    motionBlur: function (l) { return l.motionBlur; },
    collapse: function (l) { return l.collapseTransformation; },
    fill: function (l) {
        if (l instanceof TextLayer) return _taTextDoc(l).value.applyFill;
        if (l instanceof ShapeLayer) return _taVector(l, "ADBE Vector Graphic - Fill", _taEnabled);
        return TA_FILTERS.solid(l);
    },
    stroke: function (l) {
        if (l instanceof TextLayer) return _taTextDoc(l).value.applyStroke;
        if (l instanceof ShapeLayer) return _taVector(l, "ADBE Vector Graphic - Stroke", _taEnabled);
        return false;
    },
    comment: function (l) { return l.comment !== ""; },
    atStart: function (l) { return l.inPoint <= 0 && l.outPoint > 0; },
    atEnd: function (l, arg, ctx) { return l.inPoint < ctx.duration && l.outPoint >= ctx.duration; },
    atTime: function (l, arg, ctx) { return l.inPoint <= ctx.time && l.outPoint > ctx.time; },
    inWorkArea: function (l, arg, ctx) { return l.inPoint < ctx.waEnd && l.outPoint > ctx.waStart; },

    label: function (l, arg) { return l.label === Number(arg); },
    blend: function (l, arg) {
        var mode = _taBlendMode(arg);
        return mode !== undefined && l.blendingMode === mode;
    },
    name: function (l, arg, ctx) {
        var key = String(arg);
        var re = ctx.regex[key];
        if (re === undefined) {
            try { re = new RegExp(key, "i"); } catch (e) { re = null; }
            ctx.regex[key] = re;
        }
        if (re) return re.test(l.name);
        return l.name.toLowerCase().indexOf(key.toLowerCase()) !== -1;
    }
};

/* ---------- actions ---------- */

var TA_ACTIONS = {
    select: function (comp, layers) {
        var i;
        for (i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
        _taEach(layers, function (l) { if (!l.locked) l.selected = true; });
    },
    deselect: function (comp, layers) { _taEach(layers, function (l) { l.selected = false; }); },
    lock: function (comp, layers) { _taEach(layers, function (l) { l.selected = false; l.locked = true; }); },
    unlock: function (comp, layers) { _taEach(layers, function (l) { l.locked = false; }); },
    show: function (comp, layers) { _taEach(layers, function (l) { l.enabled = true; }); },
    hide: function (comp, layers) { _taEach(layers, function (l) { l.enabled = false; }); },
    solo: function (comp, layers) { _taEach(layers, function (l) { l.solo = true; }); },
    unsolo: function (comp, layers) { _taEach(layers, function (l) { l.solo = false; }); },
    shy: function (comp, layers) { _taEach(layers, function (l) { l.shy = true; }); },
    unshy: function (comp, layers) { _taEach(layers, function (l) { l.shy = false; }); },
    fxOn: function (comp, layers) { _taEach(layers, function (l) { l.effectsActive = true; }); },
    fxOff: function (comp, layers) { _taEach(layers, function (l) { l.effectsActive = false; }); },
    exprOn: function (comp, layers) { _taEach(layers, function (l) { _taSetExpressions(l, true); }); },
    exprOff: function (comp, layers) { _taEach(layers, function (l) { _taSetExpressions(l, false); }); },
    duplicate: function (comp, layers) { _taEachReverse(layers, function (l) { l.duplicate(); }); },
    remove: function (comp, layers) { _taEachReverse(layers, function (l) { l.remove(); }); },
    top: function (comp, layers) { _taEachReverse(layers, function (l) { l.moveToBeginning(); }); },
    bottom: function (comp, layers) { _taEach(layers, function (l) { l.moveToEnd(); }); },
    precomp: function (comp, layers) {
        _taSelectOnly(comp, layers);
        app.executeCommand(_taCommand("Pre-compose...", 2071));
    },
    split: function (comp, layers) {
        _taSelectOnly(comp, layers);
        app.executeCommand(_taCommand("Split Layer", 2158));
    },
    rename: function (comp, layers) {
        var counters = {};
        _taEach(layers, function (l) {
            var type = _taTypeName(l);
            counters[type] = (counters[type] || 0) + 1;
            l.name = type + " " + (counters[type] < 10 ? "0" : "") + counters[type];
        });
    },
    label: function (comp, layers, arg) { _taEach(layers, function (l) { l.label = Number(arg); }); },
    fill: function (comp, layers, arg, color) {
        _taEach(layers, function (l) {
            if (l instanceof ShapeLayer) {
                _taWalk(l.property("ADBE Root Vectors Group"), function (p) {
                    if (p.matchName === "ADBE Vector Fill Color") p.setValue(color);
                    return false;
                });
            } else if (l instanceof TextLayer) {
                var prop = _taTextDoc(l);
                var doc = prop.value;
                doc.applyFill = true;
                doc.fillColor = color;
                prop.setValue(doc);
            } else if (TA_FILTERS.solid(l)) {
                l.source.mainSource.color = color;
            }
        });
    },
    stroke: function (comp, layers, arg, color) {
        _taEach(layers, function (l) {
            if (l instanceof ShapeLayer) {
                _taWalk(l.property("ADBE Root Vectors Group"), function (p) {
                    if (p.matchName === "ADBE Vector Stroke Color") p.setValue(color);
                    return false;
                });
            } else if (l instanceof TextLayer) {
                var prop = _taTextDoc(l);
                var doc = prop.value;
                doc.applyStroke = true;
                doc.strokeColor = color;
                prop.setValue(doc);
            }
        });
    }
};

/* ---------- helpers ---------- */

function _taComp() {
    var item = app.project.activeItem;
    return item && item instanceof CompItem ? item : null;
}

function _taMain(l) {
    return l.source ? l.source.mainSource : null;
}

function _taExtIn(mainSource, exts) {
    if (!(mainSource instanceof FileSource) || !mainSource.file) return false;
    var name = String(mainSource.file.name);
    var ext = name.substring(name.lastIndexOf(".") + 1).toLowerCase();
    for (var i = 0; i < exts.length; i++) {
        if (exts[i] === ext) return true;
    }
    return false;
}

function _taTextDoc(l) {
    return l.property("ADBE Text Properties").property("ADBE Text Document");
}

function _taEnabled(p) {
    return p.enabled;
}

function _taBlendMode(key) {
    key = String(key);
    if (BlendingMode[key] !== undefined) return BlendingMode[key];
    if (key.indexOf("SILHOUETTE") === 0) return BlendingMode[key.replace("SILHOUETTE", "SILHOUETE")];
    if (key.indexOf("SILHOUETE") === 0) return BlendingMode[key.replace("SILHOUETE", "SILHOUETTE")];
    return undefined;
}

// Visits every leaf property except markers; stops early when fn returns true.
function _taWalk(group, fn) {
    var n = group.numProperties;
    var i, p;
    for (i = 1; i <= n; i++) {
        try { p = group.property(i); } catch (e) { continue; }
        if (!p || p.matchName === "ADBE Marker") continue;
        if (p.propertyType === PropertyType.PROPERTY) {
            try { if (fn(p)) return true; } catch (e2) {}
        } else if (_taWalk(p, fn)) {
            return true;
        }
    }
    return false;
}

// Searches all nested shape groups, not only the first one.
function _taVector(l, matchName, test) {
    var root = l.property("ADBE Root Vectors Group");
    return root ? _taFindVector(root, matchName, test) : false;
}

function _taFindVector(group, matchName, test) {
    var i, p;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        if (p.propertyType === PropertyType.PROPERTY) continue;
        if (p.matchName === matchName && (!test || test(p))) return true;
        if (_taFindVector(p, matchName, test)) return true;
    }
    return false;
}

function _taSetExpressions(l, on) {
    _taWalk(l, function (p) {
        if (p.canSetExpression && p.expression !== "") p.expressionEnabled = on;
        return false;
    });
}

function _taEach(layers, fn) {
    for (var i = 0; i < layers.length; i++) {
        try { fn(layers[i]); } catch (e) {}
    }
}

function _taEachReverse(layers, fn) {
    for (var i = layers.length - 1; i >= 0; i--) {
        try { fn(layers[i]); } catch (e) {}
    }
}

function _taSelectOnly(comp, layers) {
    TA_ACTIONS.select(comp, layers);
}

function _taCommand(name, fallbackId) {
    var id = 0;
    try { id = app.findMenuCommandId(name); } catch (e) {}
    return id || fallbackId;
}

function _taTypeName(l) {
    var m;
    if (l instanceof TextLayer) return "Text";
    if (l instanceof ShapeLayer) return "Shape";
    if (l instanceof CameraLayer) return "Camera";
    if (l instanceof LightLayer) return "Light";
    if (l.nullLayer) return "Null";
    if (l.adjustmentLayer) return "Adjustment";
    if (l.source instanceof CompItem) return "Comp";
    m = _taMain(l);
    if (m instanceof SolidSource) return "Solid";
    if (m instanceof FileSource) {
        if (m.isStill) return "Image";
        return l.source.hasVideo ? "Video" : "Audio";
    }
    return "Layer";
}

function _taPickColor() {
    var picked = $.colorPicker(-1);
    if (picked < 0) return null;
    return [((picked >> 16) & 255) / 255, ((picked >> 8) & 255) / 255, (picked & 255) / 255];
}

function _taParse(spec) {
    return eval("(" + spec + ")");
}

function _taSafe(fn) {
    try {
        return _taJson(fn());
    } catch (e) {
        var line = "";
        try { line = e.line ? " (line " + e.line + ")" : ""; } catch (e2) {}
        return _taJson({ ok: false, error: String(e) + line });
    }
}

function _taJson(v) {
    var out, i, k;
    if (v === null || v === undefined) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "string") {
        return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\u0000-\u001f]/g, " ") + '"';
    }
    out = [];
    if (v instanceof Array) {
        for (i = 0; i < v.length; i++) out.push(_taJson(v[i]));
        return "[" + out.join(",") + "]";
    }
    for (k in v) {
        if (v.hasOwnProperty(k)) out.push(_taJson(k) + ":" + _taJson(v[k]));
    }
    return "{" + out.join(",") + "}";
}
