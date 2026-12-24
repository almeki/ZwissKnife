/* Cards — ExtendScript host (After Effects)
 *
 * Select a layer with keyframe animation. The panel copies it across
 * that animation at a fixed frame interval. Each copy is baked to the
 * pose at its sample time and starts there (its own frame 0 lands on
 * that moment, so a precomp plays from the beginning), then holds until
 * the source layer ends. The source layer keeps flying.
 *
 * Effects are stripped from the copies unless the panel asks to keep them.
 *
 * Deck: project items the panel passes in order. Copies take them one by
 * one from deckStart and wrap around. A footage layer gets the card as its
 * source; a precomp layer gets its own comp copy with the card swapped
 * into the topmost image layer inside it.
 *
 * Mode "duplicate": copies share the source.
 * Mode "unique": every copy of a precomp layer gets its own duplicated
 * composition (pic_1 → pic_2, pic_3 …) so each card can be changed.
 */

var CARDS_MAX = 300;

function _acEnc(s) {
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

function _acToJson(v) {
    if (v === null || typeof v === "undefined") return "null";
    var t = typeof v;
    var i, k, parts;
    if (t === "string") return _acEnc(v);
    if (t === "number") return isFinite(v) ? String(v) : "null";
    if (t === "boolean") return v ? "true" : "false";
    if (v instanceof Array) {
        parts = [];
        for (i = 0; i < v.length; i++) parts.push(_acToJson(v[i]));
        return "[" + parts.join(",") + "]";
    }
    parts = [];
    for (k in v) {
        if (v.hasOwnProperty(k) && typeof v[k] !== "function") {
            parts.push(_acEnc(k) + ":" + _acToJson(v[k]));
        }
    }
    return "{" + parts.join(",") + "}";
}

function _acOk(obj) {
    if (!obj) obj = {};
    obj.ok = true;
    return _acToJson(obj);
}

function _acErr(msg) {
    return _acToJson({ ok: false, error: String(msg || "Unknown error") });
}

function _acParse(jsonStr) {
    return eval("(" + jsonStr + ")");
}

function _acActiveComp() {
    try {
        var item = app.project.activeItem;
        if (item && item instanceof CompItem) return item;
    } catch (e) {}
    return null;
}

function _selectedSources(comp) {
    var out = [];
    var i, layers;
    try {
        layers = comp.selectedLayers;
        if (layers && layers.length) {
            for (i = 0; i < layers.length; i++) out.push(layers[i]);
        }
    } catch (e) {}
    return out;
}

function _acIsPrecomp(layer) {
    try { return !!(layer.source && layer.source instanceof CompItem); } catch (e) {}
    return false;
}

function _skipProp(prop) {
    var name = "";
    try { name = prop.matchName; } catch (e) {}
    return name === "ADBE Marker" || name === "ADBE MTrackers";
}

function _isTimeRemap(prop) {
    try { return prop.matchName === "ADBE Time Remapping"; } catch (e) {}
    return false;
}

function _inactiveDimension(p) {
    try {
        if (p.isSeparationLeader && p.dimensionsSeparated) return true;
    } catch (e0) {}
    try {
        if (p.isSeparationFollower && !p.getSeparationLeader().dimensionsSeparated) return true;
    } catch (e1) {}
    return false;
}

function _keyedProps(layer) {
    var out = [];
    function walk(group, path, fx) {
        var i, p, n, isFx;
        for (i = 1; i <= group.numProperties; i++) {
            try { p = group.property(i); } catch (e0) { continue; }
            if (!p || _skipProp(p)) continue;
            if (p.propertyType === PropertyType.PROPERTY) {
                n = 0;
                try { n = p.numKeys; } catch (e1) {}
                if (n < 1 || _isTimeRemap(p) || _inactiveDimension(p)) continue;
                out.push({ prop: p, path: path.concat([i]), keys: n, fx: fx });
            } else {
                isFx = fx;
                if (!path.length) {
                    try { isFx = p.matchName === "ADBE Effect Parade"; } catch (e2) {}
                }
                try { walk(p, path.concat([i]), isFx); } catch (e3) {}
            }
        }
    }
    walk(layer, [], false);
    return out;
}

function _withoutFx(keyed) {
    var out = [];
    for (var i = 0; i < keyed.length; i++) {
        if (!keyed[i].fx) out.push(keyed[i]);
    }
    return out;
}

function _effectCount(layer) {
    try { return layer.property("ADBE Effect Parade").numProperties; } catch (e) {}
    return 0;
}

function _stripEffects(layer) {
    var fx, i;
    try { fx = layer.property("ADBE Effect Parade"); } catch (e) { return; }
    if (!fx) return;
    for (i = fx.numProperties; i >= 1; i--) {
        try { fx.property(i).remove(); } catch (e2) {}
    }
}

function _propAt(layer, path) {
    var p = layer;
    var k;
    try {
        for (k = 0; k < path.length; k++) p = p.property(path[k]);
    } catch (e) {
        return null;
    }
    return p;
}

function _spanOf(layer, keyed) {
    var start = null;
    var end = null;
    var i, p, n, a, b;
    if (!keyed) keyed = _keyedProps(layer);
    for (i = 0; i < keyed.length; i++) {
        p = keyed[i].prop;
        n = keyed[i].keys;
        if (n < 2) continue;
        try {
            a = p.keyTime(1);
            b = p.keyTime(n);
            if (start === null || a < start) start = a;
            if (end === null || b > end) end = b;
        } catch (e) {}
    }
    if (start === null) return null;
    if (start < layer.inPoint) start = layer.inPoint;
    if (end > layer.outPoint) end = layer.outPoint;
    if (end < start) return null;
    return { start: start, end: end };
}

function _intervalFrames(payload) {
    var frames = 3;
    if (payload && payload.frames != null) frames = parseInt(payload.frames, 10);
    if (isNaN(frames) || frames < 1) frames = 1;
    if (frames > 240) frames = 240;
    return frames;
}

function _sampleCount(start, end, interval) {
    if (!(interval > 0) || !(end >= start)) return 0;
    return Math.floor((end - start) / interval + 1e-4) + 1;
}

function _cloneVal(val) {
    var a, i;
    if (val instanceof Array) {
        a = [];
        for (i = 0; i < val.length; i++) a.push(val[i]);
        return a;
    }
    return val;
}

function _setConstant(p, val) {
    var n = 0;
    var m, k;
    try { n = p.numKeys; } catch (e0) { return; }
    while (n > 0) {
        try { p.removeKey(n); } catch (e1) { break; }
        try { m = p.numKeys; } catch (e2) { break; }
        if (m >= n) break;
        n = m;
    }
    if (n > 0) {
        for (k = 1; k <= n; k++) {
            try { p.setValueAtKey(k, val); } catch (e3) {}
        }
        return;
    }
    try { p.setValue(val); } catch (e4) {}
}

function _poseAt(keyed, time) {
    var vals = [];
    var i;
    for (i = 0; i < keyed.length; i++) {
        try {
            vals.push(_cloneVal(keyed[i].prop.valueAtTime(time, true)));
        } catch (e) {
            vals.push(null);
        }
    }
    return vals;
}

function _applyPose(dup, keyed, vals) {
    var i, p;
    for (i = 0; i < keyed.length; i++) {
        if (vals[i] === null) continue;
        p = _propAt(dup, keyed[i].path);
        if (p) _setConstant(p, vals[i]);
    }
}

function _startCopyAt(dup, time, holdEnd, frameDur) {
    var end = holdEnd;
    if (end < time + frameDur) end = time + frameDur;
    try { dup.startTime = time; } catch (e0) {}
    try { if (dup.inPoint > time) dup.inPoint = time; } catch (e1) {}
    try { dup.outPoint = end; } catch (e2) {}
    if (dup.outPoint < end - frameDur * 0.5) {
        try {
            if (dup.canSetTimeRemapEnabled && !dup.timeRemapEnabled) dup.timeRemapEnabled = true;
            dup.outPoint = end;
        } catch (e3) {}
    }
    try {
        if (dup.outPoint <= dup.inPoint) dup.outPoint = dup.inPoint + frameDur;
    } catch (e4) {}
}

function _isDeckItem(item) {
    if (item instanceof CompItem) return true;
    if (!(item instanceof FootageItem)) return false;
    try { if (item.mainSource instanceof SolidSource) return false; } catch (e) {}
    return true;
}

function _collectDeck(item, out, seen) {
    var i;
    if (!item || seen[item.id]) return;
    seen[item.id] = true;
    if (item instanceof FolderItem) {
        for (i = 1; i <= item.numItems; i++) _collectDeck(item.item(i), out, seen);
        return;
    }
    if (_isDeckItem(item)) out.push({ id: item.id, name: item.name });
}

function _itemsById(ids) {
    var want = {};
    var found = {};
    var i, it;
    for (i = 0; i < ids.length; i++) want[Number(ids[i])] = true;
    for (i = 1; i <= app.project.numItems; i++) {
        it = app.project.item(i);
        try { if (want[it.id]) found[it.id] = it; } catch (e) {}
    }
    return found;
}

function _cardSlot(comp) {
    var i, layer, src;
    for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        try { src = layer.source; } catch (e) { src = null; }
        if (!src || !(src instanceof FootageItem)) continue;
        try { if (src.mainSource instanceof SolidSource) continue; } catch (e2) {}
        return i;
    }
    return 0;
}

function _acProjectNames() {
    var out = {};
    var i;
    for (i = 1; i <= app.project.numItems; i++) {
        try { out[app.project.item(i).name] = true; } catch (e) {}
    }
    return out;
}

function _nextName(name, taken) {
    var i = name.length;
    var code, base, num, pad, n, numStr, candidate;
    while (i > 0) {
        code = name.charCodeAt(i - 1);
        if (code < 48 || code > 57) break;
        i--;
    }
    if (i === name.length) {
        base = name + "_";
        num = 1;
        pad = 0;
    } else {
        base = name.substring(0, i);
        pad = name.length - i;
        num = parseInt(name.substring(i), 10) || 0;
    }
    n = num;
    while (n < num + 100000) {
        n++;
        numStr = String(n);
        while (numStr.length < pad) numStr = "0" + numStr;
        candidate = base + numStr;
        if (!taken[candidate]) {
            taken[candidate] = true;
            return candidate;
        }
    }
    return name + "_" + String(new Date().getTime());
}

function _layerInfo(layer) {
    var keyed = _keyedProps(layer);
    var span = _spanOf(layer, keyed);
    var bare = _spanOf(layer, _withoutFx(keyed));
    var info = {
        name: layer.name,
        index: layer.index,
        locked: !!layer.locked,
        precomp: _acIsPrecomp(layer),
        effects: _effectCount(layer),
        animated: !!span,
        animatedBare: !!bare
    };
    if (span) {
        info.start = span.start;
        info.end = span.end;
    }
    if (bare) {
        info.startBare = bare.start;
        info.endBare = bare.end;
    }
    return info;
}

var _peekSig = "";
var _peekJson = "";

function _peekSignature(comp, sources) {
    var bits = [comp.id, comp.numLayers, comp.frameRate, sources.length];
    var i, layer;
    for (i = 0; i < sources.length; i++) {
        layer = sources[i];
        bits.push(layer.index, layer.name, layer.inPoint, layer.outPoint, layer.locked ? 1 : 0, _effectCount(layer));
    }
    return bits.join("|");
}

function cardsPing() {
    try {
        if (!app.project) return _acErr("No project");
        return _acOk({ host: "AEFT" });
    } catch (e) {
        return _acErr(String(e));
    }
}

function cardsPeek(force) {
    try {
        if (!app.project) return _acErr("Open a project.");
        var comp = _acActiveComp();
        if (!comp) {
            _peekSig = "";
            return _acOk({ empty: true, reason: "comp" });
        }
        var sources = _selectedSources(comp);
        if (!sources.length) {
            _peekSig = "";
            return _acOk({ empty: true, reason: "layer" });
        }
        var sig = _peekSignature(comp, sources);
        if (!force && sig === _peekSig && _peekJson) return _peekJson;
        var layers = [];
        var i;
        for (i = 0; i < sources.length; i++) layers.push(_layerInfo(sources[i]));
        _peekSig = sig;
        _peekJson = _acOk({
            empty: false,
            comp: comp.name,
            fps: comp.frameRate,
            frameDuration: comp.frameDuration,
            layers: layers
        });
        return _peekJson;
    } catch (e) {
        return _acErr(String(e));
    }
}

function cardsDeck() {
    try {
        if (!app.project) return _acErr("Open a project.");
        var sel = app.project.selection;
        var out = [];
        var seen = {};
        var i;
        if (sel && sel.length) {
            for (i = 0; i < sel.length; i++) _collectDeck(sel[i], out, seen);
        }
        if (!out.length) return _acErr("Select card files or a folder in the Project panel.");
        return _acOk({ cards: out, project: app.project.file ? app.project.file.fsName : "" });
    } catch (e) {
        return _acErr(String(e));
    }
}

function cardsRun(jsonStr) {
    try {
        if (!app.project) return _acErr("Open a project.");
        var comp = _acActiveComp();
        if (!comp) return _acErr("Open a composition.");
        var sources = _selectedSources(comp);
        if (!sources.length) return _acErr("Select an animated layer.");

        var payload = {};
        try { payload = _acParse(jsonStr); } catch (eP) { payload = {}; }
        var frameDur = comp.frameDuration;
        var interval = _intervalFrames(payload) * frameDur;
        var unique = payload && payload.mode === "unique";
        var keepFx = !!(payload && payload.effects);

        var jobs = [];
        var total = 0;
        var i, src, span, count, keyed;
        for (i = 0; i < sources.length; i++) {
            src = sources[i];
            if (src.locked) return _acErr("Layer \"" + src.name + "\" is locked.");
            keyed = _keyedProps(src);
            if (!keepFx) keyed = _withoutFx(keyed);
            span = _spanOf(src, keyed);
            if (!span) {
                return _acErr(keepFx
                    ? "\"" + src.name + "\" has no keyframes."
                    : "\"" + src.name + "\" is animated only by effects. Turn effects on.");
            }
            count = _sampleCount(span.start, span.end, interval);
            if (count < 1) return _acErr("Interval is longer than the animation.");
            total += count;
            jobs.push({ src: src, keyed: keyed, start: span.start, count: count, holdEnd: src.outPoint });
        }
        if (total > CARDS_MAX) {
            return _acErr(total + " layers is too many. Raise the interval (max " + CARDS_MAX + ").");
        }
        var deck = [];
        var deckIds = (payload && payload.deck) || [];
        if (deckIds.length) {
            var byId = _itemsById(deckIds);
            for (i = 0; i < deckIds.length; i++) {
                if (byId[Number(deckIds[i])]) deck.push(byId[Number(deckIds[i])]);
            }
            if (!deck.length) return _acErr("Deck files are not in this project. Load the deck again.");
            for (i = 0; i < jobs.length; i++) {
                if (_acIsPrecomp(jobs[i].src)) {
                    jobs[i].slot = _cardSlot(jobs[i].src.source);
                    if (!jobs[i].slot) {
                        return _acErr("No image layer inside \"" + jobs[i].src.source.name + "\" to swap cards into.");
                    }
                }
            }
            unique = false;
        }
        var deckStart = parseInt(payload && payload.deckStart, 10);
        if (isNaN(deckStart) || deckStart < 0 || deckStart >= deck.length) deckStart = 0;

        if (unique) {
            for (i = 0; i < jobs.length; i++) {
                if (!_acIsPrecomp(jobs[i].src)) {
                    return _acErr("Unique needs a precomp layer. \"" + jobs[i].src.name + "\" is not one.");
                }
            }
        }

        var created = 0;
        var comps = 0;
        var ownComps = unique || deck.length > 0;
        var taken = ownComps ? _acProjectNames() : null;
        var started = new Date().getTime();
        var j, n, t, dup, top, job, poses, names, card, copyComp, cardIndex;
        cardIndex = 0;

        app.beginUndoGroup("Cards Cascade");
        app.beginSuppressDialogs();
        try {
            for (j = 0; j < jobs.length; j++) {
                job = jobs[j];
                src = job.src;
                poses = [];
                names = [];
                var precomp = _acIsPrecomp(src);
                var cards = [];
                for (n = 0; n < job.count; n++) {
                    poses.push(_poseAt(job.keyed, job.start + n * interval));
                    if (ownComps && precomp) names.push(_nextName(src.source.name, taken));
                    if (deck.length) {
                        cards.push(deck[(deckStart + cardIndex) % deck.length]);
                        cardIndex++;
                    }
                }
                top = null;
                for (n = job.count - 1; n >= 0; n--) {
                    t = job.start + n * interval;
                    dup = src.duplicate();
                    if (!keepFx) _stripEffects(dup);
                    _applyPose(dup, job.keyed, poses[n]);
                    _startCopyAt(dup, t, job.holdEnd, frameDur);
                    card = deck.length ? cards[n] : null;
                    if (ownComps && precomp) {
                        copyComp = src.source.duplicate();
                        copyComp.name = names[n];
                        if (card) copyComp.layer(job.slot).replaceSource(card, false);
                        dup.replaceSource(copyComp, false);
                        comps++;
                    } else if (card) {
                        dup.replaceSource(card, false);
                    }
                    if (!top) top = dup;
                    created++;
                }
                if (top) {
                    try { src.moveBefore(top); } catch (eM) {}
                }
            }
            for (i = 1; i <= comp.numLayers; i++) {
                try { comp.layer(i).selected = false; } catch (eSel) {}
            }
            for (j = 0; j < jobs.length; j++) {
                try { jobs[j].src.selected = true; } catch (eSel2) {}
            }
        } finally {
            try { app.endSuppressDialogs(false); } catch (eS) {}
            app.endUndoGroup();
        }

        _peekSig = "";
        return _acOk({
            created: created,
            comps: comps,
            seconds: Math.round((new Date().getTime() - started) / 100) / 10
        });
    } catch (e) {
        return _acErr(String(e));
    }
}
