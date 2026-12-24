/* Align — ExtendScript host (After Effects) */

function zkAlignPing() {
    return '{"ok":true}';
}

function zkAlign(spec) {
    try {
        return _alignRun(spec);
    } catch (e) {
        var line = "";
        try { line = e.line ? " (line " + e.line + ")" : ""; } catch (e2) {}
        return _json({ ok: false, error: String(e) + line });
    }
}

function _json(obj) {
    var msg = "";
    if (obj.message) msg = String(obj.message).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    var err = "";
    if (obj.error) err = String(obj.error).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return '{"ok":' + (obj.ok ? "true" : "false") + ',"message":"' + msg + '","error":"' + err + '"}';
}

function _alignRun(spec) {
    var req = _parseReq(spec);
    if (!req) return _json({ ok: false, error: "Bad request" });

    var comp = null;
    try {
        if (app.project && app.project.activeItem instanceof CompItem) comp = app.project.activeItem;
    } catch (eComp) {}
    if (!comp) return _json({ ok: false, error: "Open a composition" });

    var layers = [];
    try { layers = comp.selectedLayers; } catch (eSel) { layers = []; }
    if (!layers || !layers.length) return _json({ ok: false, error: "Select layers" });
    if (req.op === "center") return _centerSelected(comp, layers);

    var need = (req.op === "align") ? 1 : 2;
    if (layers.length < need) return _json({ ok: false, error: "Select at least 2 layers" });

    var time = comp.time;
    var measured = [];
    var skipped = { locked: 0, bounds: 0, position: 0, expression: 0 };
    var i, layer, bounds, posInfo;

    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        posInfo = _posInfo(layer);
        if (!posInfo) {
            skipped.position++;
            continue;
        }
        bounds = _measure(layer, time);
        if (!bounds) {
            skipped.bounds++;
            continue;
        }
        measured.push({
            layer: layer,
            b: bounds,
            pos: posInfo,
            locked: !!layer.locked,
            order: i
        });
    }

    if (!measured.length) return _json({ ok: false, error: "Nothing here can be aligned" });

    var keyItem = null;
    if (req.target === "key") {
        keyItem = measured[0];
        if (measured[0].order !== 0) {
            return _json({ ok: false, error: "The top selected layer has no bounds" });
        }
        if (req.op !== "align" && measured.length < 2) {
            return _json({ ok: false, error: "Select the key layer and at least one more" });
        }
    }

    var rect = _targetRect(comp, req, measured, keyItem);
    var deltas = _deltas(req, measured, rect, keyItem);

    app.beginUndoGroup(_undoName(req));
    var moved = 0;
    try {
        for (i = 0; i < measured.length; i++) {
            var item = measured[i];
            var d = deltas[i];
            item.delta = d || [0, 0];
            item.didUnparent = false;
            if (Math.abs(item.delta[0]) < 0.05 && Math.abs(item.delta[1]) < 0.05) {
                item.delta = null;
                continue;
            }
            if (item.locked) {
                skipped.locked++;
                item.delta = null;
                continue;
            }
            if (_blockedExpr(item)) {
                skipped.expression++;
                item.delta = null;
                continue;
            }
            if (item.layer.parent) {
                try {
                    item.savedParent = item.layer.parent;
                    item.layer.parent = null;
                    item.pos = _posInfo(item.layer);
                    item.didUnparent = true;
                } catch (eUn) {
                    item.delta = null;
                    skipped.position++;
                }
            }
        }
        for (i = 0; i < measured.length; i++) {
            if (!measured[i].delta || !measured[i].pos) continue;
            _shift(measured[i], measured[i].delta[0], measured[i].delta[1], time);
            moved++;
        }
        for (i = 0; i < measured.length; i++) {
            if (!measured[i].didUnparent) continue;
            try { measured[i].layer.parent = measured[i].savedParent; } catch (eRe) {}
        }
    } catch (eMove) {
        app.endUndoGroup();
        throw eMove;
    }
    app.endUndoGroup();

    return _json({ ok: true, message: _doneMessage(moved, skipped, req) });
}

function _parseReq(spec) {
    var o;
    try { o = eval("(" + spec + ")"); } catch (e) { return null; }
    if (!o || !o.op) return null;
    var op = String(o.op);
    if (op === "center") {
        return { op: "center", dir: "both", target: "comp", spacing: 0, alt: false };
    }
    if (!o.dir) return null;
    var dir = String(o.dir);
    var target = String(o.target || "comp");
    if (op !== "align" && op !== "dist" && op !== "gap") return null;
    if (target !== "comp" && target !== "selection" && target !== "title" && target !== "key" && target !== "space") return null;
    var spacing = parseFloat(o.spacing);
    if (!isFinite(spacing)) spacing = 0;
    return {
        op: op,
        dir: dir,
        target: target,
        spacing: spacing,
        alt: !!o.alt
    };
}

function _undoName(req) {
    if (req.op === "gap") return "Distribute Spacing";
    if (req.op === "dist") return "Distribute Layers";
    return "Align Layers";
}

function _doneMessage(moved, skipped, req) {
    var where = "comp";
    if (req.target === "selection") where = "selection";
    else if (req.target === "title") where = req.alt ? "action safe" : "title safe";
    else if (req.target === "key") where = "key " + _num(req.spacing) + " px";
    else if (req.target === "space") where = _num(req.spacing) + " px";

    if (!moved) {
        var why = [];
        if (skipped.locked) why.push(skipped.locked + " locked");
        if (skipped.expression) why.push(skipped.expression + " with an expression");
        if (skipped.bounds) why.push(skipped.bounds + " without bounds");
        if (skipped.position) why.push(skipped.position + " without position");
        if (why.length) return "Nothing moved (" + why.join(", ") + ")";
        if (req.op !== "align" && req.target === "selection") return "Outer layers stay put";
        return "Already in place";
    }

    var msg = moved + (moved === 1 ? " layer" : " layers");
    if (req.op === "align") msg = "Aligned " + msg;
    else msg = "Distributed " + msg;
    msg += " · " + where;
    if (skipped.expression) msg += " · skipped " + skipped.expression + " expression";
    else if (skipped.locked) msg += " · skipped " + skipped.locked + " locked";
    return msg;
}

function _num(n) {
    var r = Math.round(n * 1000) / 1000;
    return String(r);
}

function _targetRect(comp, req, items, keyItem) {
    if (req.target === "key" && keyItem) {
        return {
            left: keyItem.b.left,
            right: keyItem.b.right,
            top: keyItem.b.top,
            bottom: keyItem.b.bottom
        };
    }
    if (req.target === "selection" || req.target === "space") return _union(items);
    if (req.target === "title") {
        var pct = _safePercent(req.alt ? "Action Safe Margin % (0-100)" : "Title Safe Margin % (0-100)");
        if (!(pct >= 0)) pct = req.alt ? 5 : 10;
        var mx = comp.width * pct / 100 / 2;
        var my = comp.height * pct / 100 / 2;
        return { left: mx, right: comp.width - mx, top: my, bottom: comp.height - my };
    }
    return { left: 0, right: comp.width, top: 0, bottom: comp.height };
}

function _safePercent(name) {
    try {
        var s = app.preferences.getPrefAsString(
            "Grids And Guides v2",
            name,
            PREFType.PREF_Type_MACHINE_INDEPENDENT
        );
        var n = parseFloat(s);
        if (isFinite(n)) return n;
    } catch (e) {}
    return -1;
}

function _union(items) {
    var left = 1e12, right = -1e12, top = 1e12, bottom = -1e12;
    var i;
    for (i = 0; i < items.length; i++) {
        var b = items[i].b;
        if (b.left < left) left = b.left;
        if (b.right > right) right = b.right;
        if (b.top < top) top = b.top;
        if (b.bottom > bottom) bottom = b.bottom;
    }
    return { left: left, right: right, top: top, bottom: bottom };
}

function _deltas(req, items, rect, keyItem) {
    var out = [];
    var i;
    for (i = 0; i < items.length; i++) out.push([0, 0]);

    if (req.op === "align") {
        for (i = 0; i < items.length; i++) {
            if (keyItem && items[i].layer.index === keyItem.layer.index) continue;
            out[i] = _alignDelta(items[i].b, rect, req.dir);
        }
        return out;
    }

    if (req.target === "key") {
        if (req.op === "gap") return _keyGap(items, keyItem, req.dir, req.spacing);
        return _keyEdges(items, keyItem, req.dir, req.spacing);
    }

    if (req.target === "space" && (req.op === "gap" || req.op === "dist")) {
        return _packCentered(items, _vertical(req.dir) ? "v" : "h", req.spacing);
    }
    if (req.op === "gap") return _equalGap(items, rect, req.dir, req.target !== "selection");
    return _edgeSpread(items, rect, req.dir, req.target !== "selection");
}

function _alignDelta(b, rect, dir) {
    if (dir === "left") return [rect.left - b.left, 0];
    if (dir === "right") return [rect.right - b.right, 0];
    if (dir === "hCenter") return [(rect.left + rect.right) / 2 - b.cx, 0];
    if (dir === "top") return [0, rect.top - b.top];
    if (dir === "bottom") return [0, rect.bottom - b.bottom];
    if (dir === "vCenter") return [0, (rect.top + rect.bottom) / 2 - b.cy];
    return [0, 0];
}

function _edgeValue(b, dir) {
    if (dir === "left") return b.left;
    if (dir === "right") return b.right;
    if (dir === "hCenter") return b.cx;
    if (dir === "top") return b.top;
    if (dir === "bottom") return b.bottom;
    if (dir === "vCenter") return b.cy;
    return 0;
}

function _vertical(dir) {
    return dir === "top" || dir === "bottom" || dir === "vCenter" || dir === "v";
}

function _sorted(items, dir) {
    var arr = [];
    var i;
    for (i = 0; i < items.length; i++) arr.push(items[i]);
    arr.sort(function (a, b) {
        var d = _edgeValue(a.b, dir) - _edgeValue(b.b, dir);
        if (d > 0.001) return 1;
        if (d < -0.001) return -1;
        return a.order - b.order;
    });
    return arr;
}

function _indexOfItem(items, item) {
    var i;
    for (i = 0; i < items.length; i++) {
        if (items[i].layer.index === item.layer.index) return i;
    }
    return -1;
}

function _edgeSpread(items, rect, dir, pinEnds) {
    var vertical = _vertical(dir);
    var sorted = _sorted(items, dir);
    var n = sorted.length;
    var out = [];
    var i;
    for (i = 0; i < items.length; i++) out.push([0, 0]);
    if (n < 2) return out;

    var first = sorted[0];
    var last = sorted[n - 1];
    var start, end, seg, target, idx, edge;

    if (pinEnds) {
        if (dir === "left" || dir === "hCenter") {
            _put(out, items, first, [rect.left - first.b.left, 0]);
            _put(out, items, last, [rect.right - last.b.right, 0]);
        } else if (dir === "right") {
            _put(out, items, first, [rect.left - first.b.left, 0]);
            _put(out, items, last, [rect.right - last.b.right, 0]);
        } else if (dir === "top" || dir === "vCenter") {
            _put(out, items, first, [0, rect.top - first.b.top]);
            _put(out, items, last, [0, rect.bottom - last.b.bottom]);
        } else if (dir === "bottom") {
            _put(out, items, first, [0, rect.top - first.b.top]);
            _put(out, items, last, [0, rect.bottom - last.b.bottom]);
        }

        if (dir === "left") {
            start = rect.left;
            end = rect.right - last.b.w;
        } else if (dir === "right") {
            start = rect.left + first.b.w;
            end = rect.right;
        } else if (dir === "hCenter") {
            start = rect.left + first.b.w / 2;
            end = rect.right - last.b.w / 2;
        } else if (dir === "top") {
            start = rect.top;
            end = rect.bottom - last.b.h;
        } else if (dir === "bottom") {
            start = rect.top + first.b.h;
            end = rect.bottom;
        } else {
            start = rect.top + first.b.h / 2;
            end = rect.bottom - last.b.h / 2;
        }
    } else {
        start = _edgeValue(first.b, dir);
        end = _edgeValue(last.b, dir);
    }

    seg = (end - start) / (n - 1);
    for (i = 1; i < n - 1; i++) {
        target = start + seg * i;
        edge = _edgeValue(sorted[i].b, dir);
        if (vertical) _put(out, items, sorted[i], [0, target - edge]);
        else _put(out, items, sorted[i], [target - edge, 0]);
    }
    return out;
}

function _put(out, items, item, delta) {
    var idx = _indexOfItem(items, item);
    if (idx >= 0) out[idx] = delta;
}

function _tie(a, b, itemA, itemB) {
    var d = a - b;
    if (d > 0.001) return 1;
    if (d < -0.001) return -1;
    return itemA.layer.index - itemB.layer.index;
}

function _packSorted(items, vertical) {
    var arr = [];
    var i;
    for (i = 0; i < items.length; i++) arr.push(items[i]);
    arr.sort(function (a, b) {
        var d = vertical ? (a.b.top - b.b.top) : (a.b.left - b.b.left);
        if (d > 0.001) return 1;
        if (d < -0.001) return -1;
        return a.layer.index - b.layer.index;
    });
    return arr;
}

function _packCentered(items, dir, spacing) {
    var vertical = dir === "v";
    var sorted = _packSorted(items, vertical);
    var n = sorted.length;
    var out = [];
    var i;
    for (i = 0; i < items.length; i++) out.push([0, 0]);
    if (n < 2) return out;

    var union = _union(sorted);
    var sum = 0;
    for (i = 0; i < n; i++) sum += vertical ? sorted[i].b.h : sorted[i].b.w;
    var total = sum + spacing * (n - 1);
    var center = vertical ? (union.top + union.bottom) / 2 : (union.left + union.right) / 2;
    var cursor = center - total / 2;
    var size, start;
    for (i = 0; i < n; i++) {
        size = vertical ? sorted[i].b.h : sorted[i].b.w;
        start = vertical ? sorted[i].b.top : sorted[i].b.left;
        if (vertical) _put(out, items, sorted[i], [0, cursor - start]);
        else _put(out, items, sorted[i], [cursor - start, 0]);
        cursor += size + spacing;
    }
    return out;
}

function _equalGap(items, rect, dir, pinEnds) {
    var vertical = dir === "v";
    var sortDir = vertical ? "top" : "left";
    var sorted = _sorted(items, sortDir);
    var n = sorted.length;
    var out = [];
    var i;
    for (i = 0; i < items.length; i++) out.push([0, 0]);
    if (n < 2) return out;

    var gap, cursor, size, start, dx, dy;

    if (pinEnds) {
        var span = vertical ? (rect.bottom - rect.top) : (rect.right - rect.left);
        var sum = 0;
        for (i = 0; i < n; i++) sum += vertical ? sorted[i].b.h : sorted[i].b.w;
        gap = (span - sum) / (n - 1);
        cursor = vertical ? rect.top : rect.left;
        for (i = 0; i < n; i++) {
            size = vertical ? sorted[i].b.h : sorted[i].b.w;
            start = vertical ? sorted[i].b.top : sorted[i].b.left;
            if (vertical) _put(out, items, sorted[i], [0, cursor - start]);
            else _put(out, items, sorted[i], [cursor - start, 0]);
            cursor += size + gap;
        }
        return out;
    }

    if (n < 3) return out;
    var inner = 0;
    for (i = 1; i < n - 1; i++) inner += vertical ? sorted[i].b.h : sorted[i].b.w;
    var lead = vertical ? sorted[0].b.bottom : sorted[0].b.right;
    var trail = vertical ? sorted[n - 1].b.top : sorted[n - 1].b.left;
    gap = (trail - lead - inner) / (n - 1);
    cursor = lead + gap;
    for (i = 1; i < n - 1; i++) {
        size = vertical ? sorted[i].b.h : sorted[i].b.w;
        start = vertical ? sorted[i].b.top : sorted[i].b.left;
        if (vertical) _put(out, items, sorted[i], [0, cursor - start]);
        else _put(out, items, sorted[i], [cursor - start, 0]);
        cursor += size + gap;
    }
    return out;
}

function _keyEdges(items, keyItem, dir, spacing) {
    var vertical = _vertical(dir);
    var keyEdge = _edgeValue(keyItem.b, dir);
    var less = [];
    var more = [];
    var out = [];
    var i, edge;
    for (i = 0; i < items.length; i++) out.push([0, 0]);
    for (i = 0; i < items.length; i++) {
        if (items[i].layer.index === keyItem.layer.index) continue;
        edge = _edgeValue(items[i].b, dir);
        if (edge < keyEdge - 0.001) less.push(items[i]);
        else more.push(items[i]);
    }
    less.sort(function (a, b) { return _tie(_edgeValue(b.b, dir), _edgeValue(a.b, dir), a, b); });
    more.sort(function (a, b) { return _tie(_edgeValue(a.b, dir), _edgeValue(b.b, dir), a, b); });
    _placeKeySteps(out, items, less, keyEdge, -spacing, dir, vertical);
    _placeKeySteps(out, items, more, keyEdge, spacing, dir, vertical);
    return out;
}

function _placeKeySteps(out, items, list, keyEdge, step, dir, vertical) {
    var i, target, edge;
    for (i = 0; i < list.length; i++) {
        target = keyEdge + step * (i + 1);
        edge = _edgeValue(list[i].b, dir);
        if (vertical) _put(out, items, list[i], [0, target - edge]);
        else _put(out, items, list[i], [target - edge, 0]);
    }
}

function _keyGap(items, keyItem, dir, spacing) {
    var vertical = dir === "v";
    var out = [];
    var before = [];
    var after = [];
    var i, start, keyStart;
    for (i = 0; i < items.length; i++) out.push([0, 0]);
    keyStart = vertical ? keyItem.b.top : keyItem.b.left;
    for (i = 0; i < items.length; i++) {
        if (items[i].layer.index === keyItem.layer.index) continue;
        start = vertical ? items[i].b.top : items[i].b.left;
        if (start < keyStart - 0.001) before.push(items[i]);
        else after.push(items[i]);
    }
    before.sort(function (a, b) {
        var as = vertical ? a.b.top : a.b.left;
        var bs = vertical ? b.b.top : b.b.left;
        return _tie(bs, as, a, b);
    });
    after.sort(function (a, b) {
        var as = vertical ? a.b.top : a.b.left;
        var bs = vertical ? b.b.top : b.b.left;
        return _tie(as, bs, a, b);
    });

    var cursor = keyStart;
    var size, newStart;
    for (i = 0; i < before.length; i++) {
        size = vertical ? before[i].b.h : before[i].b.w;
        start = vertical ? before[i].b.top : before[i].b.left;
        newStart = cursor - spacing - size;
        if (vertical) _put(out, items, before[i], [0, newStart - start]);
        else _put(out, items, before[i], [newStart - start, 0]);
        cursor = newStart;
    }
    cursor = vertical ? keyItem.b.bottom : keyItem.b.right;
    for (i = 0; i < after.length; i++) {
        start = vertical ? after[i].b.top : after[i].b.left;
        newStart = cursor + spacing;
        if (vertical) _put(out, items, after[i], [0, newStart - start]);
        else _put(out, items, after[i], [newStart - start, 0]);
        size = vertical ? after[i].b.h : after[i].b.w;
        cursor = newStart + size;
    }
    return out;
}

function _measure(layer, time) {
    var pts = null;
    if (layer.matchName !== "ADBE Vector Layer") {
        try { pts = _maskCorners(layer); } catch (eMask) { pts = null; }
    }
    if (!pts) {
        var box = _box(layer, time);
        if (!box) return null;
        try {
            pts = [
                layer.sourcePointToComp([box.l, box.t]),
                layer.sourcePointToComp([box.r, box.t]),
                layer.sourcePointToComp([box.l, box.b]),
                layer.sourcePointToComp([box.r, box.b])
            ];
        } catch (ePts) {
            return null;
        }
    }
    var left = 1e12, right = -1e12, top = 1e12, bottom = -1e12;
    var i, x, y;
    for (i = 0; i < pts.length; i++) {
        x = pts[i][0];
        y = pts[i][1];
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
    }
    if (!(isFinite(left) && isFinite(right) && isFinite(top) && isFinite(bottom))) return null;
    return {
        left: left,
        right: right,
        top: top,
        bottom: bottom,
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
        w: right - left,
        h: bottom - top
    };
}

function _box(layer, time) {
    var tight = null;
    try {
        var a = layer.sourceRectAtTime(time, false);
        if (a && (Math.abs(a.width) > 0.5 || Math.abs(a.height) > 0.5)) tight = a;
    } catch (eTight) {}
    if (tight) {
        var pad = _strokePad(layer);
        return {
            l: tight.left - pad,
            t: tight.top - pad,
            r: tight.left + tight.width + pad,
            b: tight.top + tight.height + pad
        };
    }
    try {
        var r = layer.sourceRectAtTime(time, true);
        if (r && (Math.abs(r.width) > 0.5 || Math.abs(r.height) > 0.5)) {
            return { l: r.left, t: r.top, r: r.left + r.width, b: r.top + r.height };
        }
    } catch (eRect) {}
    var w = 0, h = 0;
    try { w = layer.width; h = layer.height; } catch (eSize) {}
    if (w || h) return { l: 0, t: 0, r: w || 0, b: h || 0 };
    return null;
}

function _strokePad(layer) {
    var pad = 0;
    try {
        var root = layer.property("ADBE Root Vectors Group");
        if (root) pad = _maxStroke(root, 1);
    } catch (eVec) {}
    if (!(pad > 0)) {
        try {
            var doc = layer.property("ADBE Text Properties").property("ADBE Text Document").value;
            if (doc && doc.applyStroke && doc.strokeWidth > 0) pad = doc.strokeWidth / 2;
        } catch (eText) {}
    }
    return pad > 0 ? pad : 0;
}

function _maxStroke(group, scale) {
    var maxPad = 0;
    var here = scale;
    var i, p, sub, sc, w, use, op;
    try {
        if (group.matchName === "ADBE Vector Group") {
            sc = group.property("ADBE Vector Transform Group").property("ADBE Vector Scale").value;
            here = scale * ((Math.abs(sc[0]) + Math.abs(sc[1])) / 2) / 100;
        }
    } catch (eSc) {}
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        try {
            if (p.matchName === "ADBE Vector Graphic - Stroke" && p.enabled !== false) {
                use = true;
                try {
                    op = p.property("ADBE Vector Stroke Opacity").value;
                    if (op <= 0) use = false;
                } catch (eOp) {}
                if (use) {
                    w = p.property("ADBE Vector Stroke Width").value * here / 2;
                    if (w > maxPad) maxPad = w;
                }
            }
        } catch (eS) {}
        try {
            if (p.matchName !== "ADBE Vector Graphic - Stroke" && p.matchName !== "ADBE Vector Graphic - Fill" && p.numProperties > 0) {
                sub = _maxStroke(p, here);
                if (sub > maxPad) maxPad = sub;
            }
        } catch (eG) {}
    }
    return maxPad;
}

function _maskCorners(layer) {
    var parade = layer.property("ADBE Mask Parade");
    if (!parade || parade.numProperties < 1) return null;
    var minX = 1e12, maxX = -1e12, minY = 1e12, maxY = -1e12;
    var used = 0;
    var i, j, mask, mode, shape, v, inn, outT;
    for (i = 1; i <= parade.numProperties; i++) {
        mask = parade.property(i);
        mode = mask.maskMode;
        if (mode === MaskMode.NONE || mode === MaskMode.SUBTRACT) continue;
        if (mask.inverted) return null;
        shape = mask.property("ADBE Mask Shape").value;
        if (!shape || !shape.vertices || !shape.closed) continue;
        for (j = 0; j < shape.vertices.length; j++) {
            v = shape.vertices[j];
            inn = shape.inTangents[j];
            outT = shape.outTangents[j];
            used++;
            if (v[0] < minX) minX = v[0];
            if (v[0] > maxX) maxX = v[0];
            if (v[1] < minY) minY = v[1];
            if (v[1] > maxY) maxY = v[1];
            if (v[0] + inn[0] < minX) minX = v[0] + inn[0];
            if (v[0] + inn[0] > maxX) maxX = v[0] + inn[0];
            if (v[1] + inn[1] < minY) minY = v[1] + inn[1];
            if (v[1] + inn[1] > maxY) maxY = v[1] + inn[1];
            if (v[0] + outT[0] < minX) minX = v[0] + outT[0];
            if (v[0] + outT[0] > maxX) maxX = v[0] + outT[0];
            if (v[1] + outT[1] < minY) minY = v[1] + outT[1];
            if (v[1] + outT[1] > maxY) maxY = v[1] + outT[1];
        }
    }
    if (!used) return null;
    return [
        layer.sourcePointToComp([minX, minY]),
        layer.sourcePointToComp([maxX, minY]),
        layer.sourcePointToComp([minX, maxY]),
        layer.sourcePointToComp([maxX, maxY])
    ];
}

function _posInfo(layer) {
    var group, pos;
    try {
        group = layer.property("ADBE Transform Group");
        pos = group.property("ADBE Position");
    } catch (e) {
        return null;
    }
    if (!pos) return null;
    var sep = false;
    try { sep = !!pos.dimensionsSeparated; } catch (eSep) { sep = false; }
    var xProp = null, yProp = null, z = 0, hasZ = false;
    if (sep) {
        try { xProp = group.property("ADBE Position_0"); } catch (eX) {}
        try { yProp = group.property("ADBE Position_1"); } catch (eY) {}
        if (!xProp || !yProp) return null;
        try {
            var zProp = group.property("ADBE Position_2");
            if (zProp && layer.threeDLayer) {
                z = zProp.value;
                hasZ = true;
            }
        } catch (eZ) {}
        return {
            sep: true,
            x: xProp.value,
            y: yProp.value,
            z: z,
            hasZ: hasZ,
            xProp: xProp,
            yProp: yProp,
            pos: pos
        };
    }
    var v = pos.value;
    if (!v || v.length < 2) return null;
    return {
        sep: false,
        x: v[0],
        y: v[1],
        z: v.length > 2 ? v[2] : 0,
        hasZ: v.length > 2,
        xProp: null,
        yProp: null,
        pos: pos
    };
}

function _hasExpr(prop) {
    try {
        return !!(prop && prop.expression && prop.expressionEnabled);
    } catch (e) {
        return false;
    }
}

function _blockedExpr(item) {
    var info = item.pos;
    if (!info) return true;
    if (info.sep) return _hasExpr(info.xProp) || _hasExpr(info.yProp);
    return _hasExpr(info.pos);
}

function _shift(item, dx, dy, time) {
    var info = item.pos;
    if (!info) return;
    if (info.sep) {
        _writeProp(info.xProp, info.x + dx, time);
        _writeProp(info.yProp, info.y + dy, time);
        return;
    }
    var cur = info.pos.value;
    var next = [info.x + dx, info.y + dy];
    if (cur.length > 2) next.push(cur[2]);
    _writeProp(info.pos, next, time);
}

function _writeProp(prop, value, time) {
    if (prop.numKeys > 0) prop.setValueAtTime(time, value);
    else prop.setValue(value);
}

function _centerSelected(comp, layers) {
    var time = comp.time;
    var skipped = { locked: 0, bounds: 0, position: 0, expression: 0 };
    var ready = [];
    var i, layer, why;

    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        why = _centerCheck(layer, time);
        if (why) {
            skipped[why]++;
            continue;
        }
        ready.push(layer);
    }
    if (!ready.length) return _json({ ok: false, error: "Nothing here can be centered" });

    app.beginUndoGroup("Center Layers");
    var moved = 0;
    try {
        for (i = 0; i < ready.length; i++) {
            _centerLayer(ready[i], comp, time);
            moved++;
        }
    } catch (eCenter) {
        app.endUndoGroup();
        throw eCenter;
    }
    app.endUndoGroup();

    var msg = "Centered " + moved + (moved === 1 ? " layer" : " layers");
    if (skipped.expression) msg += " · skipped " + skipped.expression + " expression";
    else if (skipped.locked) msg += " · skipped " + skipped.locked + " locked";
    return _json({ ok: true, message: msg });
}

function _centerCheck(layer, time) {
    if (layer.locked) return "locked";
    var anchor = _anchorProp(layer);
    var pos = _posInfo(layer);
    if (!anchor || !pos) return "position";
    if (_hasExpr(anchor)) return "expression";
    if (pos.sep) {
        if (_hasExpr(pos.xProp) || _hasExpr(pos.yProp)) return "expression";
    } else if (_hasExpr(pos.pos)) return "expression";
    if (!_contentCenter(layer, time)) return "bounds";
    return "";
}

function _centerLayer(layer, comp, time) {
    var anchor = _anchorProp(layer);
    var center = _contentCenter(layer, time);
    var curA = anchor.value;
    var nextA = [center[0], center[1]];
    if (curA && curA.length > 2) nextA.push(curA[2]);
    _writeProp(anchor, nextA, time);

    var parent = null;
    try { parent = layer.parent; } catch (ePar) { parent = null; }
    if (parent) {
        try { layer.parent = null; } catch (eOff) { parent = null; }
    }

    var pos = _posInfo(layer);
    var dest = [comp.width / 2, comp.height / 2];
    if (pos.sep) {
        _writeProp(pos.xProp, dest[0], time);
        _writeProp(pos.yProp, dest[1], time);
    } else {
        var cur = pos.pos.value;
        var next = [dest[0], dest[1]];
        if (cur && cur.length > 2) next.push(cur[2]);
        _writeProp(pos.pos, next, time);
    }

    if (parent) {
        try { layer.parent = parent; } catch (eOn) {}
    }
}

function _anchorProp(layer) {
    try {
        return layer.property("ADBE Transform Group").property("ADBE Anchor Point");
    } catch (e) {
        return null;
    }
}

function _contentCenter(layer, time) {
    if (layer.matchName !== "ADBE Vector Layer") {
        var mask = _maskBox(layer);
        if (mask) return [(mask.l + mask.r) / 2, (mask.t + mask.b) / 2];
    }
    var box = _box(layer, time);
    if (!box) return null;
    return [(box.l + box.r) / 2, (box.t + box.b) / 2];
}

function _maskBox(layer) {
    var parade;
    try { parade = layer.property("ADBE Mask Parade"); } catch (e) { parade = null; }
    if (!parade || parade.numProperties < 1) return null;
    var minX = 1e12, maxX = -1e12, minY = 1e12, maxY = -1e12;
    var used = 0;
    var i, j, mask, mode, shape, v, inn, outT;
    for (i = 1; i <= parade.numProperties; i++) {
        mask = parade.property(i);
        mode = mask.maskMode;
        if (mode === MaskMode.NONE || mode === MaskMode.SUBTRACT) continue;
        if (mask.inverted) return null;
        shape = mask.property("ADBE Mask Shape").value;
        if (!shape || !shape.vertices || !shape.closed) continue;
        for (j = 0; j < shape.vertices.length; j++) {
            v = shape.vertices[j];
            inn = shape.inTangents[j];
            outT = shape.outTangents[j];
            used++;
            if (v[0] < minX) minX = v[0];
            if (v[0] > maxX) maxX = v[0];
            if (v[1] < minY) minY = v[1];
            if (v[1] > maxY) maxY = v[1];
            if (v[0] + inn[0] < minX) minX = v[0] + inn[0];
            if (v[0] + inn[0] > maxX) maxX = v[0] + inn[0];
            if (v[1] + inn[1] < minY) minY = v[1] + inn[1];
            if (v[1] + inn[1] > maxY) maxY = v[1] + inn[1];
            if (v[0] + outT[0] < minX) minX = v[0] + outT[0];
            if (v[0] + outT[0] > maxX) maxX = v[0] + outT[0];
            if (v[1] + outT[1] < minY) minY = v[1] + outT[1];
            if (v[1] + outT[1] > maxY) maxY = v[1] + outT[1];
        }
    }
    if (!used) return null;
    return { l: minX, r: maxX, t: minY, b: maxY };
}

