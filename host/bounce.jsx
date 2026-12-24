/* Bounce: retimes position keys as gravity hops. */

function _bnGravity(slider) {
    var n = parseFloat(slider);
    if (isNaN(n)) n = 50;
    if (n < 0) n = 0;
    if (n > 100) n = 100;
    return Math.max(1, n) * 100;
}

function _bnSnap(t, fps, subframe) {
    if (subframe || !(fps > 0)) return t;
    return Math.round(t * fps) / fps;
}

function _bnRole(points, i) {
    var n = points.length;
    var y = points[i].y;
    var x = points[i].x;
    var yPrev = i > 0 ? points[i - 1].y : y;
    var yNext = i < n - 1 ? points[i + 1].y : y;
    var xPrev = i > 0 ? points[i - 1].x : x;
    var xNext = i < n - 1 ? points[i + 1].x : x;
    var maxY = (i === 0 ? y >= yNext : i === n - 1 ? y >= yPrev : y >= yPrev && y >= yNext);
    var minY = (i === 0 ? y <= yNext : i === n - 1 ? y <= yPrev : y <= yPrev && y <= yNext);
    var maxX = (i === 0 ? x >= xNext : i === n - 1 ? x >= xPrev : x >= xPrev && x >= xNext);
    var minX = (i === 0 ? x <= xNext : i === n - 1 ? x <= xPrev : x <= xPrev && x <= xNext);
    if (maxY && !minY) return "bounce";
    if (minY && !maxY) return "apex";
    if ((maxX || minX) && !maxY && !minY) return "wall";
    if (maxY) return "bounce";
    return "apex";
}

function _bnHop(a, b) {
    var dy = Math.abs(b.y - a.y);
    var dx = Math.abs(b.x - a.x);
    if (a.role === "wall" || b.role === "wall") return Math.max(dx, 1);
    return Math.max(dy, 1);
}

function _bnPlan(points, gravity, fps, subframe, preserveApexX) {
    var g = _bnGravity(gravity);
    var out = [];
    var i, n, t, dt, h, p, q, before, after, x;
    n = points.length;
    if (n < 2) return [];
    t = points[0].t;
    for (i = 0; i < n; i++) {
        p = points[i];
        q = {
            t: _bnSnap(t, fps, subframe),
            x: p.x,
            y: p.y,
            z: p.z,
            role: p.role || _bnRole(points, i),
            hIn: 0,
            hOut: 0
        };
        out.push(q);
        if (i < n - 1) {
            h = _bnHop({ x: p.x, y: p.y, role: q.role }, { x: points[i + 1].x, y: points[i + 1].y, role: points[i + 1].role || _bnRole(points, i + 1) });
            dt = Math.sqrt(2 * h / g);
            t += dt;
        }
    }
    for (i = 0; i < n; i++) {
        if (i > 0) {
            out[i].hIn = Math.abs(out[i].y - out[i - 1].y);
            out[i].dxIn = Math.abs(out[i].x - out[i - 1].x);
        }
        if (i < n - 1) {
            out[i].hOut = Math.abs(out[i].y - out[i + 1].y);
            out[i].dxOut = Math.abs(out[i].x - out[i + 1].x);
        }
    }
    if (!preserveApexX) {
        for (i = 1; i < n - 1; i++) {
            if (out[i].role !== "apex") continue;
            before = after = null;
            for (q = i - 1; q >= 0; q--) {
                if (out[q].role === "bounce") { before = out[q]; break; }
            }
            for (q = i + 1; q < n; q++) {
                if (out[q].role === "bounce") { after = out[q]; break; }
            }
            if (before && after) {
                x = (before.x + after.x) / 2;
                out[i].x = x;
            }
        }
    }
    return out;
}

function _bnMapTime(t, oldTs, newTs) {
    var n, i, u, span;
    n = oldTs.length;
    if (!n) return t;
    if (t <= oldTs[0]) return newTs[0] + (t - oldTs[0]);
    if (t >= oldTs[n - 1]) return newTs[n - 1] + (t - oldTs[n - 1]);
    for (i = 0; i < n - 1; i++) {
        if (t <= oldTs[i + 1] || i === n - 2) {
            span = oldTs[i + 1] - oldTs[i];
            u = span ? (t - oldTs[i]) / span : 0;
            return newTs[i] + u * (newTs[i + 1] - newTs[i]);
        }
    }
    return t;
}

function _bnRand(seed) {
    var x = (Math.sin(seed * 12.9898) * 43758.5453);
    return x - Math.floor(x);
}

function _bnVel(g, h) {
    if (!(g > 0) || !(h > 0)) return 0;
    return Math.sqrt(2 * g * h);
}

function _bnSign(n) {
    if (n > 0) return 1;
    if (n < 0) return -1;
    return 0;
}

if (typeof $ !== "undefined" && $.global) {
    $.global._bnGravity = _bnGravity;
    $.global._bnSnap = _bnSnap;
    $.global._bnRole = _bnRole;
    $.global._bnPlan = _bnPlan;
    $.global._bnMapTime = _bnMapTime;
    $.global._bnVel = _bnVel;
}

function _bnPosProp(layer) {
    return layer.property("ADBE Transform Group").property("ADBE Position");
}

function _bnAddTimes(prop, times, seen) {
    var i, t;
    if (!prop) return;
    try {
        for (i = 1; i <= prop.numKeys; i++) {
            t = prop.keyTime(i);
            if (seen[String(t)]) continue;
            seen[String(t)] = 1;
            times.push(t);
        }
    } catch (e) {}
}

function _bnReadPoints(layer, t0, t1, workAreaOnly) {
    var xf = layer.property("ADBE Transform Group");
    var pos = xf.property("ADBE Position");
    var out = [];
    var k, t, v, sep, px, py, pz, times, seen;
    try { sep = !!pos.dimensionsSeparated; } catch (eSep) { sep = false; }
    if (sep) {
        px = xf.property("ADBE Position_0");
        py = xf.property("ADBE Position_1");
        pz = xf.property("ADBE Position_2");
        times = [];
        seen = {};
        _bnAddTimes(px, times, seen);
        _bnAddTimes(py, times, seen);
        times.sort(function (a, b) { return a - b; });
        for (k = 0; k < times.length; k++) {
            t = times[k];
            if (workAreaOnly && (t < t0 - 1e-6 || t > t1 + 1e-6)) continue;
            out.push({
                t: t,
                x: px ? px.valueAtTime(t, true) : 0,
                y: py ? py.valueAtTime(t, true) : 0,
                z: pz ? pz.valueAtTime(t, true) : 0,
                index: k + 1
            });
        }
        return out;
    }
    for (k = 1; k <= pos.numKeys; k++) {
        t = pos.keyTime(k);
        if (workAreaOnly && (t < t0 - 1e-6 || t > t1 + 1e-6)) continue;
        v = pos.keyValue(k);
        out.push({
            t: t,
            x: v[0],
            y: v[1],
            z: v.length > 2 ? v[2] : 0,
            index: k
        });
    }
    return out;
}

function _bnTagRoles(points) {
    var i;
    for (i = 0; i < points.length; i++) points[i].role = _bnRole(points, i);
    return points;
}

function _bnClearKeys(prop) {
    if (!prop) return;
    try { while (prop.numKeys) prop.removeKey(prop.numKeys); } catch (e) {}
}

function _bnEase1(speed, influence) {
    return [new KeyframeEase(speed, influence)];
}

function _bnSetLinear(prop, k) {
    var lin = KeyframeInterpolationType.LINEAR;
    try { prop.setInterpolationTypeAtKey(k, lin, lin); } catch (e) {}
}

function _bnSetBezSpeed(prop, k, inSpeed, outSpeed) {
    var bez = KeyframeInterpolationType.BEZIER;
    try { prop.setInterpolationTypeAtKey(k, bez, bez); } catch (e1) {}
    try { prop.setTemporalAutoBezierAtKey(k, false); } catch (e2) {}
    try { prop.setTemporalContinuousAtKey(k, false); } catch (e3) {}
    try { prop.setTemporalEaseAtKey(k, _bnEase1(inSpeed, 33), _bnEase1(outSpeed, 33)); } catch (e4) {}
}

function _bnWritePos(layer, planned, g) {
    var xf = layer.property("ADBE Transform Group");
    var pos = xf.property("ADBE Position");
    var px, py, pz, i, k, p, n, inS, outS, three;
    try { pos.dimensionsSeparated = true; } catch (eSep) {}
    px = xf.property("ADBE Position_0");
    py = xf.property("ADBE Position_1");
    pz = xf.property("ADBE Position_2");
    if (!px || !py) return;
    _bnClearKeys(px);
    _bnClearKeys(py);
    three = false;
    try { three = !!layer.threeDLayer; } catch (e3) {}
    if (three && pz) _bnClearKeys(pz);
    n = planned.length;
    for (i = 0; i < n; i++) {
        p = planned[i];
        k = px.addKey(p.t);
        px.setValueAtKey(k, p.x);
        k = py.addKey(p.t);
        py.setValueAtKey(k, p.y);
        if (three && pz) {
            k = pz.addKey(p.t);
            pz.setValueAtKey(k, p.z);
        }
    }
    for (i = 1; i <= n; i++) {
        p = planned[i - 1];
        if (p.role === "wall") {
            inS = (i > 1) ? _bnSign(p.x - planned[i - 2].x) * _bnVel(g, p.dxIn) : 0;
            outS = (i < n) ? _bnSign(planned[i].x - p.x) * _bnVel(g, p.dxOut) : 0;
            _bnSetBezSpeed(px, i, inS, outS);
            _bnSetLinear(py, i);
        } else if (p.role === "bounce") {
            inS = (i > 1) ? _bnSign(p.y - planned[i - 2].y) * _bnVel(g, p.hIn) : 0;
            outS = (i < n) ? _bnSign(planned[i].y - p.y) * _bnVel(g, p.hOut) : 0;
            _bnSetLinear(px, i);
            _bnSetBezSpeed(py, i, inS, outS);
        } else {
            _bnSetLinear(px, i);
            _bnSetBezSpeed(py, i, 0, 0);
        }
        if (three && pz) _bnSetLinear(pz, i);
    }
}

function _bnWalkProps(group, path, acc) {
    var n, i, p, next;
    try { n = group.numProperties; } catch (e) { return; }
    for (i = 1; i <= n; i++) {
        p = group.property(i);
        next = path + "/" + p.name;
        try {
            if (p.propertyValueType !== PropertyValueType.NO_VALUE && p.numKeys > 0) acc.push(p);
        } catch (eK) {}
        try { if (p.numProperties) _bnWalkProps(p, next, acc); } catch (eW) {}
    }
}

function _bnRetimeOthers(layer, oldTs, newTs, skipMatch) {
    var acc = [];
    var i, prop, k, times, values, t;
    _bnWalkProps(layer, "", acc);
    for (i = 0; i < acc.length; i++) {
        prop = acc[i];
        try {
            if (prop.matchName === skipMatch) continue;
            if (prop.matchName === "ADBE Position") continue;
            if (prop.matchName === "ADBE Position_0") continue;
            if (prop.matchName === "ADBE Position_1") continue;
            if (prop.matchName === "ADBE Position_2") continue;
            if (prop.numKeys < 1) continue;
        } catch (eSkip) { continue; }
        times = [];
        values = [];
        for (k = 1; k <= prop.numKeys; k++) {
            times.push(prop.keyTime(k));
            values.push(prop.keyValue(k));
        }
        while (prop.numKeys) prop.removeKey(prop.numKeys);
        for (k = 0; k < times.length; k++) {
            t = _bnMapTime(times[k], oldTs, newTs);
            try { prop.setValueAtTime(t, values[k]); } catch (eSet) {}
        }
    }
}

function _bnFindWarp(layer) {
    var parade, i, fx;
    try { parade = layer.property("ADBE Effect Parade"); } catch (e) { return null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        fx = parade.property(i);
        if (fx && fx.matchName === "ADBE BEZMESH" && fx.name === "Bezier Warp Bounce") return fx;
    }
    return null;
}

function _bnClearWarp(layer) {
    var fx = _bnFindWarp(layer);
    if (fx) {
        try { fx.remove(); } catch (eR) {}
    }
}

function _bnMeshRest(w, h) {
    return {
        v: [
            [0, 0], [w / 3, 0], [2 * w / 3, 0], [w, 0],
            [w, h / 3], [w, 2 * h / 3], [w, h],
            [2 * w / 3, h], [w / 3, h], [0, h],
            [0, 2 * h / 3], [0, h / 3]
        ]
    };
}

function _bnMeshSquash(w, h, depth, bulge, chaos, seed) {
    var jitter = (chaos / 100) * bulge;
    var left = bulge + (jitter ? (_bnRand(seed) * 2 - 1) * jitter : 0);
    var right = bulge + (jitter ? (_bnRand(seed + 1) * 2 - 1) * jitter : 0);
    var top = depth;
    var x0, x1, span, y0, ys, y13, y23;
    if (top > h * 0.85) top = h * 0.85;
    x0 = -left;
    x1 = w + right;
    span = x1 - x0;
    y0 = top;
    ys = h - y0;
    y13 = y0 + ys / 3;
    y23 = y0 + ys * 2 / 3;
    return {
        v: [
            [x0, y0],
            [x0 + span / 3, y0],
            [x0 + span * 2 / 3, y0],
            [x1, y0],
            [x1, y13],
            [x1, y23],
            [x1, h],
            [x0 + span * 2 / 3, h],
            [x0 + span / 3, h],
            [x0, h],
            [x0, y23],
            [x0, y13]
        ]
    };
}

function _bnSetMesh(fx, mesh) {
    var i, prop;
    for (i = 0; i < 12; i++) {
        prop = fx.property(i + 1);
        if (prop) prop.setValue(mesh.v[i]);
    }
}

function _bnKeyMesh(fx, t, mesh) {
    var i, prop;
    for (i = 0; i < 12; i++) {
        prop = fx.property(i + 1);
        if (prop) prop.setValueAtTime(t, mesh.v[i]);
    }
}

function _bnFinishWarp(fx, bounceTs) {
    var lin = KeyframeInterpolationType.LINEAR;
    var hold = KeyframeInterpolationType.HOLD;
    var i, p, k, t, b, isBounce;
    for (i = 0; i < 12; i++) {
        p = fx.property(i + 1);
        if (!p) continue;
        for (k = 1; k <= p.numKeys; k++) {
            t = p.keyTime(k);
            isBounce = false;
            for (b = 0; b < bounceTs.length; b++) {
                if (Math.abs(t - bounceTs[b]) < 1e-5) { isBounce = true; break; }
            }
            try {
                if (isBounce) p.setInterpolationTypeAtKey(k, lin, lin);
                else p.setInterpolationTypeAtKey(k, lin, hold);
            } catch (eT) {}
        }
    }
}

function _bnAddSquash(layer, planned, spec, fps) {
    var w, h, g, amount, duration, chaos, recover, i, p, vy, depth, bulge, fx, rest, parade, tRest, bounceTs;
    var seed = layer.index * 17 + 3;
    try { w = layer.width; h = layer.height; } catch (eSz) { w = 0; h = 0; }
    if (!(w > 0 && h > 0)) return;
    amount = parseFloat(spec.squashAmount);
    if (isNaN(amount)) amount = 50;
    duration = parseFloat(spec.squashDuration);
    if (isNaN(duration)) duration = 50;
    chaos = parseFloat(spec.squashChaos);
    if (isNaN(chaos)) chaos = 0;
    g = _bnGravity(spec.gravity);
    recover = Math.max(1 / Math.max(fps, 1), (Math.max(0, duration) / 50) * (5 / Math.max(fps, 1)));
    _bnClearWarp(layer);
    parade = layer.property("ADBE Effect Parade");
    if (!parade) return;
    try { fx = parade.addProperty("ADBE BEZMESH"); } catch (eAdd) { fx = null; }
    if (!fx) return;
    try { fx.name = "Bezier Warp Bounce"; } catch (eN) {}
    rest = _bnMeshRest(w, h);
    _bnSetMesh(fx, rest);
    _bnKeyMesh(fx, planned[0].t, rest);
    bounceTs = [];
    for (i = 0; i < planned.length; i++) {
        p = planned[i];
        if (p.role !== "bounce") continue;
        vy = _bnVel(g, Math.max(p.hIn, p.hOut));
        depth = (amount / 100) * vy * h / 3803 - amount;
        if (depth < 0) depth = 0;
        bulge = depth * 0.1125;
        _bnKeyMesh(fx, p.t, _bnMeshSquash(w, h, depth, bulge, chaos, seed + i));
        bounceTs.push(p.t);
        tRest = p.t + recover;
        if (i + 1 < planned.length && tRest > planned[i + 1].t - 1e-6) tRest = planned[i + 1].t;
        if (tRest > p.t + 1e-6) _bnKeyMesh(fx, tRest, rest);
    }
    _bnFinishWarp(fx, bounceTs);
}

function swissAnimBounce(raw) {
    return _anRun("Bounce", function () {
        var spec = _anParse(raw);
        var comp = _anComp();
        var layers = _anSelected(comp);
        var fps = comp.frameRate;
        var t0 = comp.workAreaStart;
        var t1 = t0 + comp.workAreaDuration;
        var workAreaOnly = !!spec.workAreaOnly;
        var subframe = !!spec.subframeAccuracy;
        var preserve = !!spec.preserveApexX;
        var addSquash = !!spec.addSquash;
        var i, layer, pos, points, planned, oldTs, newTs, n, done = 0, g;
        if (!layers.length) throw new Error("Select layers with position keys");
        g = _bnGravity(spec.gravity);
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            pos = _bnPosProp(layer);
            if (!pos) continue;
            points = _bnReadPoints(layer, t0, t1, workAreaOnly);
            if (points.length < 2) continue;
            _bnTagRoles(points);
            planned = _bnPlan(points, spec.gravity, fps, subframe, preserve);
            if (planned.length < 2) continue;
            oldTs = [];
            newTs = [];
            for (n = 0; n < points.length; n++) {
                oldTs.push(points[n].t);
                newTs.push(planned[n].t);
            }
            _bnWritePos(layer, planned, g);
            _bnRetimeOthers(layer, oldTs, newTs, "ADBE BEZMESH");
            if (addSquash) _bnAddSquash(layer, planned, spec, fps);
            else _bnClearWarp(layer);
            done++;
        }
        if (!done) throw new Error("Need at least two position keys (bounce and apex)");
        return _anOk("Bounce · " + done + (done === 1 ? " layer" : " layers"));
    });
}

if (typeof $ !== "undefined" && $.global) {
    $.global.swissAnimBounce = swissAnimBounce;
}
