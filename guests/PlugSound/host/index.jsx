/* PlugSound — ExtendScript host (After Effects)
 *
 * Imports an audio file into the project (reuses existing footage),
 * wraps it in a precomp of the same name, and nests that on the
 * active composition at the current time.
 */

var plugSoundHostVersion = 49;
var _dipLabelWatch = {};
var _lastCompId = 0;

function _psEnc(s) {
    s = String(s);
    var out = '"';
    for (var i = 0; i < s.length; i++) {
        var c = s.charAt(i);
        var code = s.charCodeAt(i);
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

function _normPath(p) {
    p = String(p || "").replace(/\\/g, "/");
    return p;
}

function _fileFromPath(filePath) {
    var file = new File(_normPath(filePath));
    if (file.exists) return file;
    try {
        file = new File(decodeURI(_normPath(filePath)));
        if (file.exists) return file;
    } catch (e) {}
    return file;
}

function _samePath(a, b) {
    if (!a || !b) return false;
    var left = String(a).replace(/\\/g, "/").toLowerCase();
    var right = String(b).replace(/\\/g, "/").toLowerCase();
    return left === right;
}

function _findFootage(file) {
    var target = "";
    try { target = file.fsName; } catch (e0) { return null; }
    for (var i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (!(it instanceof FootageItem)) continue;
        try {
            if (it.file && _samePath(it.file.fsName, target)) return it;
        } catch (e1) {}
    }
    return null;
}

function _ensureBin(name) {
    for (var i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (!(it instanceof FolderItem)) continue;
        if (it.name !== name) continue;
        try {
            if (it.parentFolder === app.project.rootFolder) return it;
        } catch (e) {
            return it;
        }
    }
    return app.project.items.addFolder(name);
}

function _safeCompName(s) {
    s = String(s || "").replace(/[:\/\\*?<>|"]/g, " ");
    s = s.replace(/\s+/g, " ");
    while (s.length && (s.charAt(0) === " " || s.charAt(0) === ".")) s = s.substring(1);
    while (s.length && s.charAt(s.length - 1) === " ") s = s.substring(0, s.length - 1);
    if (!s) s = "Sound";
    if (s.length > 63) s = s.substring(0, 63);
    return s;
}

function _findPrecomp(item, name) {
    var i, it, src;
    for (i = 1; i <= app.project.numItems; i++) {
        it = app.project.item(i);
        if (!(it instanceof CompItem)) continue;
        if (it.name !== name) continue;
        try {
            if (it.numLayers < 1) continue;
            src = it.layer(1).source;
            if (src === item) return it;
        } catch (e) {}
    }
    return null;
}

function _setCompMarker(comp, t, text) {
    try {
        var mp = comp.markerProperty;
        if (!mp) return;
        var i, c;
        for (i = mp.numKeys; i >= 1; i--) {
            if (Math.abs(mp.keyTime(i) - t) > 0.03) continue;
            c = "";
            try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
            if (c === text) return;
        }
        mp.setValueAtTime(t, new MarkerValue(String(text || "")));
    } catch (e) {}
}

function _ensurePrecomp(item, name, parentComp) {
    var existing = _findPrecomp(item, name);
    if (existing) return existing;
    var dur = 0;
    try { dur = item.duration; } catch (e0) {}
    if (!dur || dur < 0.04) dur = 1;
    var pre = app.project.items.addComp(
        name,
        parentComp.width,
        parentComp.height,
        parentComp.pixelAspect,
        dur,
        parentComp.frameRate
    );
    try { pre.parentFolder = _ensureBin("PlugSound"); } catch (e1) {}
    var audioLayer = pre.layers.add(item);
    audioLayer.startTime = 0;
    try { audioLayer.name = name; } catch (e2) {}
    return pre;
}

function _setLevelsDb(layer, db) {
    db = Number(db);
    if (!isFinite(db)) db = 0;
    if (db < -48) db = -48;
    if (db > 12) db = 12;
    db = Math.round(db * 10) / 10;
    if (db === 0) return 0;
    try { layer.audioEnabled = true; } catch (eA) {}
    var lv = _levels(layer);
    if (!lv) return 0;
    try {
        lv.setValue([db, db]);
        return db;
    } catch (e) {
        return 0;
    }
}

function _addAudioAt(comp, filePath, displayName, startTime, gainDb, layerName, above, selectIt) {
    var file = _fileFromPath(filePath);
    if (!file || !file.exists) return null;

    var item = _findFootage(file);
    if (!item) {
        var io = new ImportOptions(file);
        io.importAs = ImportAsType.FOOTAGE;
        item = app.project.importFile(io);
        try { item.parentFolder = _ensureBin("PlugSound"); } catch (eFolder) {}
    }
    if (!item) return null;

    var preName = _safeCompName(displayName || item.name);
    var pre = _ensurePrecomp(item, preName, comp);
    var layer = comp.layers.add(pre);
    if (above && above !== layer) {
        try { layer.moveBefore(above); } catch (eMove) {}
    }
    layer.startTime = startTime;
    try { layer.name = layerName || preName; } catch (eName) {}
    try { layer.selected = !!selectIt; } catch (eSel) {}
    _setLevelsDb(layer, gainDb);
    return layer;
}

function plugSoundImport(filePath, displayName, hitTime, gainDb) {
    var startedUndo = false;
    var suppressed = false;
    try {
        var comp = _activeComp(true);
        if (!comp) return '{"error":"No active composition"}';

        var file = _fileFromPath(filePath);
        if (!file || !file.exists) return '{"error":"File not found"}';

        app.beginUndoGroup("PlugSound");
        startedUndo = true;
        app.beginSuppressDialogs();
        suppressed = true;

        var above = null;
        try {
            var sel = comp.selectedLayers;
            var si;
            for (si = 0; si < sel.length; si++) {
                if (!above || sel[si].index < above.index) above = sel[si];
            }
        } catch (eSel0) {}
        var layer = _addAudioAt(comp, filePath, displayName, comp.time, gainDb, "", above, true);
        if (!layer) return '{"error":"Import failed"}';
        var appliedDb = 0;
        try {
            var lv = _levels(layer);
            if (lv) appliedDb = (lv.value[0] + lv.value[1]) / 2;
        } catch (eDb) { appliedDb = 0; }
        if (!isFinite(appliedDb)) appliedDb = 0;

        var hit = Number(hitTime);
        if (isFinite(hit) && hit >= 0) {
            var dur = 0;
            try { dur = layer.source.duration; } catch (eDur) {}
            if (dur > 0.02 && hit > dur - 0.01) hit = Math.max(0, dur - 0.01);
            try { _setCompMarker(layer.source, hit, ""); } catch (eMk) {}
            _addMarker(layer, layer.startTime + hit, "");
        }

        app.endSuppressDialogs(false);
        suppressed = false;
        app.endUndoGroup();
        startedUndo = false;

        return '{"ok":true,"name":' + _psEnc(layer.name) + ',"time":' + comp.time + ',"db":' + appliedDb + '}';
    } catch (e) {
        if (suppressed) {
            try { app.endSuppressDialogs(false); } catch (e2) {}
        }
        if (startedUndo) {
            try { app.endUndoGroup(); } catch (e3) {}
        }
        return '{"error":' + _psEnc(e.toString()) + '}';
    }
}

function _psOk(msg, n) {
    return '{"ok":true,"msg":' + _psEnc(msg) + ',"n":' + (n || 0) + '}';
}

function _psErr(msg) {
    return '{"error":' + _psEnc(msg) + '}';
}

function _rememberComp(comp) {
    try { _lastCompId = comp.id; } catch (e) {}
    return comp;
}

function _compById(id) {
    if (!id) return null;
    try {
        var item = app.project.itemByID(id);
        if (item && (item instanceof CompItem)) return item;
    } catch (e) {}
    return null;
}

function _isCompItem(item) {
    if (!item) return false;
    try {
        if (item instanceof CompItem) return true;
    } catch (e0) {}
    try {
        return item.numLayers !== undefined && item.frameDuration !== undefined && item.layers && !(item instanceof FolderItem);
    } catch (e1) {}
    return false;
}

function _compFromProjectSelection() {
    var sel = null;
    var i;
    try { sel = app.project.selection; } catch (e0) { sel = null; }
    if (!sel) return null;
    for (i = 0; i < sel.length; i++) {
        if (_isCompItem(sel[i])) return sel[i];
    }
    return null;
}

/* Clicking the panel clears activeItem. The composition stays
   selected in the Project panel and open in the timeline. */
function _activeComp(recover) {
    var comp = null;
    try { comp = app.project.activeItem; } catch (e0) { comp = null; }
    if (_isCompItem(comp)) return _rememberComp(comp);

    comp = _compFromProjectSelection();
    if (comp) return _rememberComp(comp);

    if (recover) {
        try {
            var viewer = app.activeViewer;
            if (viewer) {
                try { viewer.setActive(); } catch (eSet) {}
                comp = app.project.activeItem;
                if (_isCompItem(comp)) return _rememberComp(comp);
            }
        } catch (e1) {}
        comp = _compFromProjectSelection();
        if (comp) return _rememberComp(comp);
    }

    comp = _compById(_lastCompId);
    if (comp) return comp;
    return null;
}

function _comp() {
    return _activeComp(false);
}

function _audioLayers(comp) {
    var sel = comp.selectedLayers;
    var out = [];
    for (var i = 0; i < sel.length; i++) {
        try {
            if (sel[i].hasAudio) out.push(sel[i]);
        } catch (e) {}
    }
    return out;
}

function _levels(layer) {
    try {
        return layer.property("ADBE Audio Group").property("ADBE Audio Levels");
    } catch (e0) {}
    try { return layer.audio.audioLevels; } catch (e1) {}
    return null;
}

function _muteDb() {
    return -48;
}

function _addMarker(layer, t, text) {
    try {
        var m = new MarkerValue(String(text || ""));
        layer.property("ADBE Marker").setValueAtTime(t, m);
    } catch (e) {}
}

function _markerProp(layer) {
    try { return layer.property("ADBE Marker"); } catch (e) { return null; }
}

function _removeMarkersNamed(layer, names) {
    var mp = _markerProp(layer);
    if (!mp) return;
    var i, j, c, hit;
    for (i = mp.numKeys; i >= 1; i--) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        hit = false;
        for (j = 0; j < names.length; j++) {
            if (c === names[j]) { hit = true; break; }
        }
        if (hit) {
            try { mp.removeKey(i); } catch (e1) {}
        }
    }
}

function _setNamedMarker(layer, name, t) {
    _removeMarkersNamed(layer, [name]);
    _addMarker(layer, t, name);
}

function _hasNamedMarkers(layer, names) {
    var mp = _markerProp(layer);
    if (!mp) return false;
    var i, j, c;
    for (i = 1; i <= mp.numKeys; i++) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        for (j = 0; j < names.length; j++) {
            if (c === names[j]) return true;
        }
    }
    return false;
}

function _levelsExpr() {
    return [
        "// PlugSound abs level",
        "var quiet = " + _muteDb() + ";",
        "var b0 = value[0];",
        "var b1 = value[1];",
        "var mk = thisLayer.marker;",
        "var t0 = inPoint;",
        "var t1 = outPoint;",
        "try { t0 = mk.key('Z0').time; } catch (eZ0) {}",
        "try { t1 = mk.key('Z1').time; } catch (eZ1) {}",
        "var inT = t0, outT = t1, hasIn = 0, hasOut = 0;",
        "var lT = t0, rT = t1, hasL = 0, hasR = 0;",
        "try { inT = mk.key('IN').time; hasIn = 1; } catch (eIn) {}",
        "try { outT = mk.key('OUT').time; hasOut = 1; } catch (eOut) {}",
        "try { lT = mk.key('L').time; hasL = 1; } catch (eL) {}",
        "try { rT = mk.key('R').time; hasR = 1; } catch (eR) {}",
        "var l = b0;",
        "var r = b1;",
        "if (hasL && hasR && rT != lT) {",
        "  l = linear(time, lT, rT, b0, quiet);",
        "  r = linear(time, lT, rT, quiet, b1);",
        "} else if (hasL && !hasR) {",
        "  r = quiet;",
        "} else if (hasR && !hasL) {",
        "  l = quiet;",
        "}",
        "var goal = 0;",
        "var dipOn = 0;",
        "var mid = (l + r) / 2;",
        "var aimed = 0;",
        "var shift = 0;",
        "var nK = 0;",
        "try { nK = mk.numKeys; } catch (eNk) { nK = 0; }",
        "var hasA = []; var hasB = []; var hasC = []; var hasE = [];",
        "var tA = []; var tB = []; var tC = []; var tE = []; var dDb = [];",
        "var ki, cm, rest, idn, dbv, head, dEnv, ch;",
        "for (idn = 1; idn <= 24; idn++) { hasA[idn] = 0; hasB[idn] = 0; hasC[idn] = 0; hasE[idn] = 0; }",
        "for (ki = 1; ki <= nK; ki++) {",
        "  cm = '';",
        "  try { cm = '' + mk.key(ki).comment; } catch (eCm) { cm = ''; }",
        "  head = '';",
        "  if (cm.length > 5 && cm.substring(0, 5) == 'Down ') { head = 'A'; rest = cm.substring(5); }",
        "  else if (cm.length > 4 && cm.substring(0, 4) == 'Low ') { head = 'B'; rest = cm.substring(4); }",
        "  else if (cm.length > 3 && cm.substring(0, 3) == 'Up ') { head = 'C'; rest = cm.substring(3); }",
        "  else if (cm.length > 5 && cm.substring(0, 5) == 'Back ') { head = 'E'; rest = cm.substring(5); }",
        "  if (head != '') {",
        "    idn = parseInt(rest, 10);",
        "    if (idn >= 1 && idn <= 24) {",
        "      if (head == 'A') { hasA[idn] = 1; tA[idn] = mk.key(ki).time; }",
        "      else if (head == 'B') {",
        "        hasB[idn] = 1; tB[idn] = mk.key(ki).time;",
        "        dbv = -20;",
        "        try { dbv = thisLayer.effect('Dip ' + idn)(1); } catch (eFx) {",
        "          ch = '';",
        "          try { ch = mk.key(ki).chapter + ''; } catch (eCh) { ch = ''; }",
        "          if (ch == 'undefined') ch = '';",
        "          dbv = parseFloat(ch);",
        "          if (dbv != dbv) dbv = parseFloat(rest.substring((idn >= 10) ? 2 : 1));",
        "        }",
        "        if (dbv != dbv) dbv = -20;",
        "        if (dbv < quiet) dbv = quiet;",
        "        if (dbv > 12) dbv = 12;",
        "        dDb[idn] = dbv;",
        "      } else if (head == 'C') { hasC[idn] = 1; tC[idn] = mk.key(ki).time; }",
        "      else { hasE[idn] = 1; tE[idn] = mk.key(ki).time; }",
        "    }",
        "  }",
        "}",
        "for (idn = 1; idn <= 24; idn++) {",
        "  if (hasA[idn] == 1 && hasB[idn] == 1 && hasC[idn] == 1 && hasE[idn] == 1) {",
        "    if (tB[idn] < tA[idn]) tB[idn] = tA[idn];",
        "    if (tC[idn] < tB[idn]) tC[idn] = tB[idn];",
        "    if (tE[idn] < tC[idn]) tE[idn] = tC[idn];",
        "    dEnv = 0;",
        "    if (time >= tA[idn] && time <= tE[idn]) {",
        "      if (time < tB[idn]) dEnv = (tB[idn] > tA[idn] + 0.0005) ? ease(time, tA[idn], tB[idn], 0, 1) : 1;",
        "      else if (time < tC[idn]) dEnv = 1;",
        "      else dEnv = (tE[idn] > tC[idn] + 0.0005) ? ease(time, tC[idn], tE[idn], 1, 0) : 0;",
        "    }",
        "    dbv = dDb[idn];",
        "    if (dbv != dbv) dbv = -20;",
        "    if (dEnv > 0) {",
        "      aimed = mid + (dbv - mid) * dEnv;",
        "      if (dipOn == 0 || aimed < goal) goal = aimed;",
        "      dipOn = 1;",
        "    }",
        "  }",
        "}",
        "if (dipOn == 1) {",
        "  shift = goal - mid;",
        "  l = l + shift; if (l < quiet) l = quiet;",
        "  r = r + shift; if (r < quiet) r = quiet;",
        "}",
        "var floor = -25;",
        "try { floor = thisLayer.effect('Fade')(1); } catch (eFade) {}",
        "if (floor != floor) floor = -25;",
        "if (floor < quiet) floor = quiet;",
        "if (floor > 12) floor = 12;",
        "var env = 1;",
        "if (hasIn && inT > t0 + 0.0005) env = ease(time, t0, inT, 0, 1);",
        "if (hasOut && outT < t1 - 0.0005) env = env * ease(time, outT, t1, 1, 0);",
        "[linear(env, 0, 1, floor, l), linear(env, 0, 1, floor, r)];"
    ].join("\n");
}

function _layerLevel(layer, t) {
    var lv = _levels(layer);
    var b0 = 0;
    var b1 = 0;
    if (lv) {
        try {
            var base = lv.valueAtTime(t, true);
            b0 = Number(base[0]);
            b1 = Number(base[1]);
        } catch (e0) {}
    }
    if (isNaN(b0)) b0 = 0;
    if (isNaN(b1)) b1 = 0;
    return (b0 + b1) / 2;
}

function _dipTarget(layer, t, offset) {
    return _dipDb(_layerLevel(layer, t) + _dipDb(offset));
}

function _migrateOffsetSliders(layer) {
    var lv = _levels(layer);
    if (!lv) return;
    var ex = "";
    try { ex = String(lv.expression || ""); } catch (e0) { return; }
    if (ex.indexOf("abs level") !== -1) return;
    if (ex.indexOf("effect('Dip '") === -1) return;
    var id, low, slider, v, target;
    for (id = 1; id <= 24; id++) {
        low = _findDipMarker(layer, "Low", id);
        if (!low) continue;
        slider = _sliderProp(_findDipControl(layer, id));
        if (!slider) continue;
        v = NaN;
        try { v = slider.value; } catch (e1) { v = NaN; }
        if (isNaN(v)) continue;
        target = _dipDb(_layerLevel(layer, low.time) + v);
        try { slider.setValue(target); } catch (e2) {}
    }
    try { lv.expression = ex + "\n// abs level"; } catch (e3) {}
}

function _syncLevelsExpr(layer) {
    var lv = _levels(layer);
    if (!lv) return false;
    try { _upgradeDipMarkers(layer); } catch (eUp) {}
    try { _migrateOffsetSliders(layer); } catch (eMig) {}
    try { _ensureDipControls(layer); } catch (eCtl) {}
    var live = _hasNamedMarkers(layer, ["IN", "OUT", "L", "R"]) || _hasDip(layer);
    try {
        if (live) {
            lv.expression = _levelsExpr();
            lv.expressionEnabled = true;
            try { _refreshDipLabels(layer); } catch (eLab) {}
        } else {
            lv.expressionEnabled = false;
            try { lv.expression = ""; } catch (e0) {}
        }
        return true;
    } catch (e) {
        return false;
    }
}

function _clearKeysBetween(prop, t0, t1) {
    try {
        for (var i = prop.numKeys; i >= 1; i--) {
            var kt = prop.keyTime(i);
            if (kt >= t0 - 0.0005 && kt <= t1 + 0.0005) prop.removeKey(i);
        }
    } catch (e) {}
}

function _effects(layer) {
    try { return layer.property("ADBE Effect Parade"); } catch (e) { return null; }
}

function _findEffect(layer, names) {
    var parade = _effects(layer);
    if (!parade) return null;
    for (var i = 1; i <= parade.numProperties; i++) {
        var fx = parade.property(i);
        var mn = "";
        var nm = "";
        try { mn = fx.matchName; } catch (e0) {}
        try { nm = fx.name; } catch (e1) {}
        for (var j = 0; j < names.length; j++) {
            if (mn === names[j] || nm === names[j]) return fx;
        }
    }
    return null;
}

function _addEffect(layer, names) {
    var existing = _findEffect(layer, names);
    if (existing) return existing;
    var parade = _effects(layer);
    if (!parade) return null;
    for (var i = 0; i < names.length; i++) {
        try { return parade.addProperty(names[i]); } catch (e) {}
    }
    return null;
}

function _removeEffect(layer, names) {
    var fx = _findEffect(layer, names);
    if (!fx) return false;
    try { fx.remove(); return true; } catch (e) { return false; }
}

function _setFxProp(fx, names, value) {
    if (!fx) return false;
    return _tryFxValues(fx, names, [value]);
}

function _tryFxValues(fx, names, values) {
    if (!fx) return false;
    var i, j, p;
    for (i = 0; i < names.length; i++) {
        p = null;
        try { p = fx.property(names[i]); } catch (e0) { p = null; }
        if (!p) continue;
        for (j = 0; j < values.length; j++) {
            try { p.setValue(values[j]); return true; } catch (e1) {}
        }
    }
    return false;
}

function _doPan(layer, leftToRight, lock) {
    var lv = _levels(layer);
    if (!lv) return false;
    var t0 = layer.inPoint;
    var t1 = layer.outPoint;
    if (t1 <= t0) return false;
    _clearKeysBetween(lv, t0, t1);
    _removeMarkersNamed(layer, ["L", "R"]);
    if (lock) {
        _setNamedMarker(layer, leftToRight ? "L" : "R", t0);
    } else if (leftToRight) {
        _setNamedMarker(layer, "L", t0);
        _setNamedMarker(layer, "R", t1);
    } else {
        _setNamedMarker(layer, "R", t0);
        _setNamedMarker(layer, "L", t1);
    }
    return _syncLevelsExpr(layer);
}

function _doVol(layer, db) {
    var lv = _levels(layer);
    if (!lv) return false;
    var exprOn = false;
    try { exprOn = !!lv.expressionEnabled; } catch (e0) {}
    if (exprOn) {
        try { lv.expressionEnabled = false; } catch (e1) {}
    }
    var cur;
    try { cur = lv.value; } catch (e2) {
        if (exprOn) {
            try { lv.expressionEnabled = true; } catch (e3) {}
        }
        return false;
    }
    var next = [cur[0] + db, cur[1] + db];
    var t = 0;
    try { t = layer.containingComp.time; } catch (e4) {
        var c = _comp();
        t = c ? c.time : 0;
    }
    try {
        if (lv.numKeys > 0) lv.setValueAtTime(t, next);
        else lv.setValue(next);
    } catch (e5) {
        lv.setValue(next);
    }
    if (exprOn) {
        try { lv.expressionEnabled = true; } catch (e6) {}
    }
    try {
        if (_hasDip(layer)) {
            if (_dipExprReady(layer)) _refreshDipLabels(layer);
            else _syncLevelsExpr(layer);
        }
    } catch (eLab) {}
    return true;
}

function _fadeDur(t0, t1) {
    var span = t1 - t0;
    if (span <= 0.05) return span * 0.4;
    return Math.min(0.8, Math.max(0.18, span * 0.2));
}

function _fadeSpan(layer) {
    var t0 = layer.inPoint;
    var t1 = layer.outPoint;
    var comp = null;
    try { comp = layer.containingComp; } catch (e0) {}
    if (!comp) return { t0: t0, t1: t1 };
    var ws = t0;
    var we = t1;
    try {
        ws = comp.workAreaStart;
        we = ws + comp.workAreaDuration;
    } catch (e1) {
        return { t0: t0, t1: t1 };
    }
    if (!(we > ws + 0.02)) return { t0: t0, t1: t1 };
    var a = t0 > ws ? t0 : ws;
    var b = t1 < we ? t1 : we;
    if (!(b > a + 0.02)) return { t0: t0, t1: t1 };
    return { t0: a, t1: b };
}

function _fadeDb(v) {
    var n = parseFloat(v);
    if (isNaN(n)) n = -25;
    if (n < -48) n = -48;
    if (n > 12) n = 12;
    return Math.round(n * 10) / 10;
}

function _ensureFadeControl(layer, db, force) {
    var fx = _findEffect(layer, ["Fade"]);
    if (!fx) {
        var parade = _effects(layer);
        if (!parade) return null;
        try { fx = parade.addProperty("ADBE Slider Control"); } catch (e0) { fx = null; }
        if (!fx) return null;
        try { fx.name = "Fade"; } catch (e1) {}
        force = true;
    }
    if (force) {
        var slider = _sliderProp(fx);
        if (slider) {
            try { slider.setValue(_fadeDb(db)); } catch (e2) {}
        }
    }
    return fx;
}

function _removeFadeControl(layer) {
    return _removeEffect(layer, ["Fade"]);
}

function _doFade(layer, mode, remove) {
    var span = _fadeSpan(layer);
    var t0 = span.t0;
    var t1 = span.t1;
    if (t1 <= t0) return false;

    if (remove) {
        if (mode === "in" || mode === "io") _removeMarkersNamed(layer, ["IN"]);
        if (mode === "out" || mode === "io") _removeMarkersNamed(layer, ["OUT"]);
        if (!_hasNamedMarkers(layer, ["IN", "OUT"])) {
            _removeMarkersNamed(layer, ["Z0", "Z1"]);
            _removeFadeControl(layer);
        }
        return _syncLevelsExpr(layer);
    }

    var lv = _levels(layer);
    if (!lv) return false;
    _clearKeysBetween(lv, layer.inPoint, layer.outPoint);
    _setNamedMarker(layer, "Z0", t0);
    _setNamedMarker(layer, "Z1", t1);

    var dur = _fadeDur(t0, t1);
    var midIn = Math.min(t0 + dur, t0 + (t1 - t0) * 0.45);
    var midOut = Math.max(t1 - dur, t0 + (t1 - t0) * 0.55);
    if (midIn > midOut) {
        var mid = t0 + (t1 - t0) * 0.5;
        midIn = mid;
        midOut = mid;
    }
    if (mode === "in" || mode === "io") _setNamedMarker(layer, "IN", midIn);
    if (mode === "out" || mode === "io") _setNamedMarker(layer, "OUT", midOut);
    _ensureFadeControl(layer, -25, false);
    return _syncLevelsExpr(layer);
}

function _doReverse(layer) {
    var ip = layer.inPoint;
    var op = layer.outPoint;
    layer.stretch = -layer.stretch;
    layer.startTime += ip - layer.inPoint;
    layer.inPoint = ip;
    layer.outPoint = op;
    _addMarker(layer, ip + (op - ip) * 0.45, "REV");
    return true;
}

function _doDelay(layer, remove) {
    var names = ["ADBE Delay", "Delay"];
    if (remove) return _removeEffect(layer, names);
    var fx = _addEffect(layer, names);
    if (!fx) return false;
    try { fx.property(1).setValue(0.12); } catch (e0) {}
    try { layer.outPoint = layer.outPoint + 0.55; } catch (e1) {}
    _addMarker(layer, layer.outPoint, "DLY");
    return true;
}

function _doMod(layer, remove) {
    var names = ["ADBE Modulator", "Modulator"];
    if (remove) return _removeEffect(layer, names);
    var fx = _addEffect(layer, names);
    return !!fx;
}

function _psParse(raw) {
    if (raw == null) return null;
    if (typeof raw === "object") return raw;
    var s = String(raw);
    if (!s.length || s.charAt(0) !== "{") return null;
    try { return eval("(" + s + ")"); } catch (e) { return null; }
}

function _isOutroLayer(layer) {
    var nm = "";
    try { nm = String(layer.name || ""); } catch (e) { return false; }
    return nm.indexOf("Outro · ") === 0;
}

function _outroTailName(layer) {
    return _safeCompName("Outro · " + String(layer.name || "Reverb"));
}

function _layerDuration(layer) {
    var d = 0;
    try { d = layer.source.duration; } catch (e0) { d = 0; }
    if (!(d > 0.04)) {
        try { d = layer.outPoint - layer.startTime; } catch (e1) { d = 0; }
    }
    return d;
}

function _ensureCompEnd(comp, t) {
    if (!comp || !(t > 0)) return;
    try {
        if (comp.duration < t) comp.duration = t;
    } catch (e) {}
}

function _findLayerBySource(comp, item) {
    if (!comp || !item) return null;
    var i, ly;
    for (i = 1; i <= comp.numLayers; i++) {
        ly = comp.layer(i);
        try {
            if (ly.source === item) return ly;
        } catch (e) {}
    }
    return null;
}

function _deleteLayer(layer) {
    if (!layer) return false;
    try { layer.remove(); return true; } catch (e) { return false; }
}

function _findLayerByName(comp, name) {
    if (!comp || !name) return null;
    var i, ly, nm;
    for (i = 1; i <= comp.numLayers; i++) {
        ly = comp.layer(i);
        nm = "";
        try { nm = String(ly.name || ""); } catch (e0) { continue; }
        if (nm === name) return ly;
    }
    return null;
}

function _compHasOutro(comp, except) {
    var i, ly;
    if (!comp) return false;
    for (i = 1; i <= comp.numLayers; i++) {
        ly = comp.layer(i);
        if (except && ly === except) continue;
        if (_hasNamedMarkers(ly, ["OUTRO"])) return true;
    }
    return false;
}

function _removeSharedOutroSfx(comp) {
    var names = ["Outro · Riser", "Outro · Whoosh", "Outro · Reverb", "Outro · Tail"];
    var n = 0;
    var i;
    for (i = 0; i < names.length; i++) {
        if (_deleteLayer(_findLayerByName(comp, names[i]))) n++;
    }
    _purgeUnusedComp("Outro · Reverb");
    return n;
}

function _purgeUnusedComp(name) {
    var i, item;
    if (!name) return;
    for (i = app.project.numItems; i >= 1; i--) {
        try {
            item = app.project.item(i);
            if (!item || item.name !== name) continue;
            if (!(item instanceof CompItem)) continue;
            if (item.usedIn && item.usedIn.length) continue;
            item.remove();
        } catch (e) {}
    }
}

function _freeCompName(base) {
    var n, name, taken, i, item;
    _purgeUnusedComp(base);
    name = base;
    n = 1;
    while (n < 40) {
        taken = false;
        for (i = 1; i <= app.project.numItems; i++) {
            try {
                item = app.project.item(i);
                if (item && item.name === name) {
                    taken = true;
                    break;
                }
            } catch (e) {}
        }
        if (!taken) return name;
        n++;
        name = base + " " + n;
        _purgeUnusedComp(name);
    }
    return base + " " + Math.floor(Math.random() * 9000 + 1000);
}

function _setOutroMarker(layer, t, origOut) {
    _removeMarkersNamed(layer, ["OUTRO"]);
    try {
        var m = new MarkerValue("OUTRO");
        try { m.chapter = String(origOut); } catch (eCh) {}
        layer.property("ADBE Marker").setValueAtTime(t, m);
    } catch (e) {}
}

function _outroOrigOut(layer) {
    var mp = _markerProp(layer);
    if (!mp) return null;
    var i, c, mv, ch, n;
    for (i = 1; i <= mp.numKeys; i++) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        if (c !== "OUTRO") continue;
        ch = "";
        try {
            mv = mp.keyValue(i);
            ch = String(mv.chapter || "");
        } catch (e1) { ch = ""; }
        n = parseFloat(ch);
        if (isFinite(n)) return n;
        try { return layer.outPoint; } catch (e2) { return null; }
    }
    return null;
}

function _srcTimeAt(layer, compT) {
    var st = 0;
    var stretch = 100;
    try { st = layer.startTime; } catch (e0) {}
    try { stretch = layer.stretch; } catch (e1) {}
    if (!stretch) stretch = 100;
    return (compT - st) * (100 / stretch);
}

function _fxProp(fx, names) {
    var i, p;
    if (!fx || !names) return null;
    for (i = 0; i < names.length; i++) {
        p = null;
        try { p = fx.property(names[i]); } catch (e0) { p = null; }
        if (p) return p;
    }
    return null;
}

function _setFxRanged(fx, names, dbVal, pctVal) {
    var p = _fxProp(fx, names);
    var minV, maxV;
    if (!p) return _tryFxValues(fx, names, [pctVal, dbVal]);
    minV = NaN;
    maxV = NaN;
    try { minV = p.minValue; } catch (e0) {}
    try { maxV = p.maxValue; } catch (e1) {}
    if (isFinite(minV) && isFinite(maxV) && minV >= 0 && maxV <= 100) {
        try { p.setValue(pctVal); return true; } catch (e2) {}
    }
    try { p.setValue(dbVal); return true; } catch (e3) {}
    try { p.setValue(pctVal); return true; } catch (e4) {}
    return _tryFxValues(fx, names, [pctVal, dbVal, 80, -2]);
}

function _setFxCapped(fx, names, desired) {
    var p = _fxProp(fx, names);
    var maxV, v;
    if (!p) return _tryFxValues(fx, names, [desired, 3, 2.5, 2]);
    v = desired;
    try {
        maxV = p.maxValue;
        if (isFinite(maxV) && v > maxV) v = maxV;
    } catch (e0) {}
    try { p.setValue(v); return true; } catch (e1) {}
    return _tryFxValues(fx, names, [v, 3, 2.5, 2, 1.5]);
}

function _setupReverbTail(fx) {
    if (!fx) return false;
    _setFxCapped(fx, ["Reverb Time", "ADBE Reverb-0001", 1], 3);
    _setFxRanged(fx, ["Diffusion", "ADBE Reverb-0002", 2], 0.9, 90);
    _setFxRanged(fx, ["Decay", "ADBE Reverb-0003", 3], 0.9, 90);
    _setFxRanged(fx, ["Brightness", "ADBE Reverb-0004", 4], 0.5, 55);
    _setFxRanged(fx, ["Dry Out", "ADBE Reverb-0005", 5], -18, 20);
    _setFxRanged(fx, ["Wet Out", "ADBE Reverb-0006", 6], 0, 100);
    return true;
}

function _fullLevel(layer) {
    var lv;
    if (!layer) return;
    try { layer.audioEnabled = true; } catch (eA) {}
    lv = _levels(layer);
    if (!lv) return;
    try {
        lv.expressionEnabled = false;
        lv.expression = "";
    } catch (eX) {}
    try {
        while (lv.numKeys > 0) lv.removeKey(1);
    } catch (eK) {}
    try { lv.setValue([0, 0]); } catch (eV) {}
}

function _silenceLayer(layer) {
    var lv;
    var vals;
    var i;
    if (!layer) return false;
    try { layer.audioEnabled = true; } catch (eA) {}
    lv = _levels(layer);
    if (!lv) return false;
    try {
        lv.expressionEnabled = false;
        lv.expression = "";
    } catch (eX) {}
    try {
        while (lv.numKeys > 0) lv.removeKey(1);
    } catch (eK) {}
    vals = [[-96, -96], [-48, -48]];
    for (i = 0; i < vals.length; i++) {
        try { lv.setValue(vals[i]); return true; } catch (eV) {}
    }
    return false;
}

function _fadeLayerDb(layer, t0, t1, db0, db1) {
    var lv;
    if (!layer || !(t1 > t0)) return false;
    lv = _levels(layer);
    if (!lv) return false;
    try {
        lv.expressionEnabled = false;
        lv.expression = "";
    } catch (eX) {}
    try {
        while (lv.numKeys > 0) lv.removeKey(1);
    } catch (eK) {}
    try {
        lv.setValueAtTime(t0, [db0, db0]);
        lv.setValueAtTime(t1, [db1, db1]);
        return true;
    } catch (eV) {}
    return false;
}

function _cleanDupAudio(layer) {
    _removeMarkersNamed(layer, ["IN", "OUT", "Z0", "Z1", "OUTRO", "L", "R", "REV", "DLY"]);
    _removeDipMarkers(layer);
    _removeFadeControl(layer);
    _removeEffect(layer, ["ADBE Delay", "Delay"]);
    _removeEffect(layer, ["ADBE Modulator", "Modulator"]);
    _removeEffect(layer, ["ADBE Reverb", "Reverb"]);
    var lv = _levels(layer);
    if (lv) {
        try {
            lv.expressionEnabled = false;
            lv.expression = "";
        } catch (e0) {}
    }
}

function _addThrowEchoes(inner, tail) {
    var k, echo, step, db;
    if (!inner) return;
    step = 0.22;
    for (k = 1; k <= 7; k++) {
        if (k * step + 0.1 >= tail) break;
        try {
            echo = inner.duplicate();
            _cleanDupAudio(echo);
            echo.name = "Outro · Throw " + k;
            echo.enabled = false;
            echo.audioEnabled = true;
            echo.startTime = inner.startTime + k * step;
            db = -7 * k;
            if (db < -48) db = -48;
            _setLevelsDb(echo, db);
        } catch (eEcho) {}
    }
}

function _makeEndingReverb(comp, music, t) {
    var span = 0.45;
    var tail = 3;
    var dup;
    var actualSpan;
    var srcOffset;
    var preItem;
    var inner;
    var pad;
    var tailLayer;
    var rev;
    var dly;
    var preName;

    dup = music.duplicate();
    try { dup.name = "Outro · Reverb"; } catch (eN) {}
    _cleanDupAudio(dup);
    _fullLevel(dup);
    try { dup.inPoint = Math.max(dup.inPoint, t - span); } catch (eIn) {}
    try { dup.outPoint = Math.min(t, dup.outPoint); } catch (eOut) {}
    actualSpan = dup.outPoint - dup.inPoint;
    if (!(actualSpan > 0.08)) {
        _deleteLayer(dup);
        return false;
    }
    srcOffset = _srcTimeAt(dup, dup.inPoint);

    preName = _freeCompName("Outro · Reverb");
    try { preItem = comp.layers.precompose([dup.index], preName, true); } catch (ePre) { preItem = null; }
    if (!preItem) {
        _deleteLayer(dup);
        return false;
    }
    try { preItem.name = "Outro · Reverb"; } catch (eRn) {}
    try { preItem.parentFolder = _ensureBin("PlugSound"); } catch (eFold) {}
    try { preItem.duration = tail; } catch (eDur) {}
    try {
        inner = preItem.layer(1);
        inner.startTime = -srcOffset;
        inner.inPoint = 0;
        inner.outPoint = actualSpan;
        inner.audioEnabled = true;
        inner.enabled = true;
        _fullLevel(inner);
    } catch (eInner) {}

    _addThrowEchoes(inner, tail);

    try {
        pad = inner.duplicate();
        _cleanDupAudio(pad);
        pad.name = "Outro · Pad";
        pad.enabled = false;
        pad.audioEnabled = true;
        pad.startTime = inner.startTime;
        pad.inPoint = 0;
        pad.outPoint = tail;
        _silenceLayer(pad);
        pad.moveToEnd();
    } catch (ePad) {}

    tailLayer = _findLayerBySource(comp, preItem);
    if (!tailLayer) return false;
    try { tailLayer.name = "Outro · Reverb"; } catch (eNm) {}
    try { tailLayer.audioEnabled = true; } catch (eAud) {}
    try { tailLayer.enabled = false; } catch (eVid) {}

    try { tailLayer.startTime = t; } catch (eSt) {}
    try { tailLayer.inPoint = t; } catch (eI2) {}
    try {
        if (preItem.duration < tail) preItem.duration = tail;
    } catch (eDur2) {}
    try { tailLayer.outPoint = t + tail; } catch (eO2) {}

    dly = _addEffect(tailLayer, ["ADBE Delay", "Delay"]);
    if (dly) {
        _tryFxValues(dly, ["Delay Time", "ADBE Delay-0001", 1], [0.18, 0.16, 0.22]);
        _tryFxValues(dly, ["Feedback", "ADBE Delay-0003", 3], [55, 50, 40]);
    }
    rev = _addEffect(tailLayer, ["ADBE Reverb", "Reverb"]);
    _setupReverbTail(rev);
    _fadeLayerDb(tailLayer, t, t + tail, 0, -10);

    _ensureCompEnd(comp, t + tail + 0.08);
    try { tailLayer.selected = false; } catch (eSel) {}
    return true;
}

function _forceRiser(layer, t, hold) {
    var dur = _layerDuration(layer);
    if (!(hold > 0.2)) hold = 2.2;
    if (!(dur > 0.04)) dur = hold;
    if (dur < hold) hold = dur;
    try { layer.startTime = t - dur; } catch (e0) {}
    try { layer.inPoint = t - hold; } catch (e1) {}
    try { layer.outPoint = t; } catch (e2) {}
}

function _forceWhoosh(layer, t, hold) {
    var dur = _layerDuration(layer);
    var keep;
    var before;
    if (!(hold > 0.2)) hold = 2.4;
    if (!(dur > 0.04)) dur = hold;
    keep = dur < hold ? dur : hold;
    before = keep * 0.38;
    try { layer.startTime = t - before - (dur - keep); } catch (e0) {}
    try { layer.inPoint = t - before; } catch (e1) {}
    try { layer.outPoint = t + (keep - before); } catch (e2) {}
}

function _stackOutro(comp, music) {
    if (!comp || !music) return;
    function bring(name) {
        var ly = _findLayerByName(comp, name);
        if (!ly) return;
        try { ly.moveBefore(music); } catch (e) {}
    }
    bring("Outro · Reverb");
    bring("Outro · Whoosh");
    bring("Outro · Riser");
}

function _placeOutroSfx(comp, pack, t, above) {
    if (!pack) return 0;
    var n = 0;
    var db = Number(pack.sfxDb);
    if (!isFinite(db)) db = 0;
    var suppressed = false;
    try {
        app.beginSuppressDialogs();
        suppressed = true;
    } catch (eSup) {}

    function add(info, name, kind) {
        var ly, hold, endAt;
        if (!info || !info.path) return;
        ly = _addAudioAt(comp, info.path, info.name || name, t, db, name, above, false);
        if (!ly) return;
        hold = Number(info.hold);
        if (kind === "riser") _forceRiser(ly, t, hold || 2.2);
        else _forceWhoosh(ly, t, hold || 2.4);
        try { endAt = ly.outPoint; } catch (eEnd) { endAt = t; }
        _ensureCompEnd(comp, endAt + 0.05);
        try { ly.selected = false; } catch (eSel) {}
        n++;
    }

    add(pack.riser, "Outro · Riser", "riser");
    add(pack.whoosh, "Outro · Whoosh", "whoosh");

    if (suppressed) {
        try { app.endSuppressDialogs(false); } catch (eEnd) {}
    }
    return n;
}

function _stripOutro(layer, keepSfx) {
    var comp = null;
    var did = false;
    var origOut, tail;
    try { comp = layer.containingComp; } catch (eC) { comp = null; }

    if (_isOutroLayer(layer)) return _deleteLayer(layer);

    origOut = _outroOrigOut(layer);
    if (origOut != null) {
        try {
            if (origOut > layer.inPoint + 0.04) layer.outPoint = origOut;
            did = true;
        } catch (eOut) {}
    }
    if (_hasNamedMarkers(layer, ["OUTRO"])) {
        _removeMarkersNamed(layer, ["OUTRO"]);
        did = true;
    }
    if (did) {
        if (_hasNamedMarkers(layer, ["IN"])) {
            _removeMarkersNamed(layer, ["OUT"]);
        } else {
            _removeMarkersNamed(layer, ["OUT", "Z0", "Z1"]);
            _removeFadeControl(layer);
        }
        _syncLevelsExpr(layer);
    }
    if (comp) {
        tail = _findLayerByName(comp, _outroTailName(layer));
        if (_deleteLayer(tail)) did = true;
        if (!keepSfx && !_compHasOutro(comp, layer)) {
            if (_removeSharedOutroSfx(comp)) did = true;
        }
    }
    return did;
}

function _doOutroCut(layer, t) {
    var origIn;
    var origOut;
    var fadeDur;
    var outStart;
    var comp = null;

    _stripOutro(layer, true);

    origIn = layer.inPoint;
    origOut = layer.outPoint;
    if (!(t > origIn + 0.08) || t > origOut + 0.04) return false;

    try { comp = layer.containingComp; } catch (eC) { comp = null; }
    if (comp) {
        try { _makeEndingReverb(comp, layer, t); } catch (eRev) {}
    }

    fadeDur = 0.28;
    if (t - origIn < 0.5) fadeDur = Math.max(0.12, (t - origIn) * 0.4);
    outStart = Math.max(origIn + 0.04, t - fadeDur);
    try { layer.outPoint = t; } catch (eTrim) {}
    _setOutroMarker(layer, t, origOut);
    _setNamedMarker(layer, "Z0", origIn);
    _setNamedMarker(layer, "Z1", t);
    _setNamedMarker(layer, "OUT", outStart);
    _ensureFadeControl(layer, -48, true);
    _syncLevelsExpr(layer);
    try { layer.outPoint = t; } catch (eTrim2) {}
    try { layer.selected = true; } catch (eSel) {}
    return true;
}

function _undoReverse(layer) {
    if (layer.stretch >= 0) return false;
    var ip = layer.inPoint;
    var op = layer.outPoint;
    layer.stretch = -layer.stretch;
    layer.startTime += ip - layer.inPoint;
    layer.inPoint = ip;
    layer.outPoint = op;
    return true;
}

function _trimDelayTail(layer) {
    var mp = _markerProp(layer);
    if (!mp) return false;
    var i, c, t;
    for (i = 1; i <= mp.numKeys; i++) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        if (c !== "DLY") continue;
        try {
            t = mp.keyTime(i);
            if (layer.outPoint > t - 0.02) {
                layer.outPoint = Math.max(layer.inPoint + 0.02, t - 0.55);
            }
            return true;
        } catch (e1) {}
    }
    return false;
}

function _clearLevelsUtil(layer) {
    var lv = _levels(layer);
    if (!lv) return false;
    var did = false;
    var expr = "";
    try { expr = String(lv.expression || ""); } catch (e0) {}
    var ours = expr.indexOf("PlugSound") >= 0;
    if (ours) {
        try {
            lv.expressionEnabled = false;
            lv.expression = "";
            did = true;
        } catch (e1) {}
    } else {
        var exprOn = false;
        try { exprOn = !!lv.expressionEnabled; } catch (e2) {}
        if (exprOn) return did;
    }
    try {
        if (lv.numKeys > 0) {
            _clearKeysBetween(lv, layer.inPoint, layer.outPoint);
            did = true;
        }
        lv.setValue([0, 0]);
        did = true;
    } catch (e3) {}
    return did;
}

function _removeA2KNulls(comp) {
    var n = 0;
    var i, ly, nm;
    for (i = comp.numLayers; i >= 1; i--) {
        ly = comp.layer(i);
        nm = "";
        try { nm = String(ly.name || ""); } catch (e0) { continue; }
        if (nm.indexOf("Audio Amplitude") !== 0) continue;
        try { ly.remove(); n++; } catch (e1) {}
    }
    return n;
}

function _doRemoveAll(layer) {
    var did = false;
    if (_isOutroLayer(layer)) return _deleteLayer(layer);
    if (_hasNamedMarkers(layer, ["REV"])) {
        if (_undoReverse(layer)) did = true;
    }
    if (_trimDelayTail(layer)) did = true;
    if (_removeEffect(layer, ["ADBE Delay", "Delay"])) did = true;
    if (_removeEffect(layer, ["ADBE Modulator", "Modulator"])) did = true;
    if (_stripOutro(layer, false)) did = true;
    if (_hasNamedMarkers(layer, ["IN", "OUT", "L", "R", "REV", "DLY", "Z0", "Z1"])) {
        _removeMarkersNamed(layer, ["IN", "OUT", "L", "R", "REV", "DLY", "Z0", "Z1"]);
        did = true;
    }
    if (_removeDipMarkers(layer)) did = true;
    if (_removeFadeControl(layer)) did = true;
    if (_clearLevelsUtil(layer)) did = true;
    return did;
}

function _doA2K(comp, layers) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (e0) {}
    }
    for (i = 0; i < layers.length; i++) {
        try { layers[i].selected = true; } catch (e1) {}
    }
    var id = 0;
    try { id = app.findMenuCommandId("Convert Audio to Keyframes"); } catch (e2) { id = 0; }
    if (!id) {
        try { id = app.findMenuCommandId("Convert Audio to Keyframes..."); } catch (e3) { id = 0; }
    }
    if (!id) return false;
    app.executeCommand(id);
    return true;
}

function _markerTime(layer, name) {
    var mp = _markerProp(layer);
    if (!mp) return null;
    var i, c;
    for (i = 1; i <= mp.numKeys; i++) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        if (c !== name) continue;
        try { return mp.keyTime(i); } catch (e1) { return null; }
    }
    return null;
}

function _layerUtilFlags(layer) {
    var lT = _markerTime(layer, "L");
    var rT = _markerTime(layer, "R");
    var hasL = lT !== null;
    var hasR = rT !== null;
    var panLR = false;
    var panRL = false;
    if (hasL && hasR) {
        if (lT <= rT) panLR = true;
        else panRL = true;
    } else if (hasL) {
        panLR = true;
    } else if (hasR) {
        panRL = true;
    }
    var hasIn = _hasNamedMarkers(layer, ["IN"]);
    var hasOut = _hasNamedMarkers(layer, ["OUT"]);
    var reversed = false;
    try { reversed = layer.stretch < 0; } catch (eRev) {}
    return {
        panLR: panLR,
        panRL: panRL,
        delay: !!_findEffect(layer, ["ADBE Delay", "Delay"]),
        mod: !!_findEffect(layer, ["ADBE Modulator", "Modulator"]),
        reverse: reversed,
        fadeIn: hasIn && !hasOut,
        fadeOut: hasOut && !hasIn,
        fadeIO: hasIn && hasOut,
        dip: _hasDip(layer),
        outro: _hasNamedMarkers(layer, ["OUTRO"]) || _isOutroLayer(layer)
    };
}

function _dipDb(v) {
    var n = parseFloat(String(v).replace(",", "."));
    if (isNaN(n)) n = -20;
    if (n < -48) n = -48;
    if (n > 12) n = 12;
    return Math.round(n * 10) / 10;
}

function _parseDipComment(c) {
    c = String(c || "").replace(/^\s+|\s+$/g, "");
    var kind = "";
    var rest = "";
    if (c.indexOf("Down ") === 0) { kind = "Down"; rest = c.substring(5); }
    else if (c.indexOf("Low ") === 0) { kind = "Low"; rest = c.substring(4); }
    else if (c.indexOf("Up ") === 0) { kind = "Up"; rest = c.substring(3); }
    else if (c.indexOf("Back ") === 0) { kind = "Back"; rest = c.substring(5); }
    else if (c.indexOf("Dip ") === 0) { kind = "Dip"; rest = c.substring(4); }
    else {
        var leg = c.match(/^([DSUN])([1-9][0-9]*)$/);
        if (!leg) return null;
        var lid = parseInt(leg[2], 10);
        if (!(lid >= 1) || lid > 24) return null;
        return { kind: leg[1], id: lid, db: -48, legacy: true };
    }
    var id = parseInt(rest, 10);
    if (!(id >= 1) || id > 24) return null;
    var digits = String(id);
    if (rest.substring(0, digits.length) !== digits) return null;
    var after = rest.substring(digits.length);
    if (after.length && after.charAt(0) !== " ") return null;
    var db = -20;
    if (kind === "Low" || kind === "Dip") db = _dipDb(after.length ? after : -20);
    return { kind: kind, id: id, db: db, legacy: false };
}

function _isDipComment(c) {
    return !!_parseDipComment(c);
}

function _eachMarker(layer, fn) {
    var mp = _markerProp(layer);
    if (!mp) return;
    var i, c;
    for (i = 1; i <= mp.numKeys; i++) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        fn(c, i, mp);
    }
}

function _hasDip(layer) {
    return _dipCount(layer) > 0;
}

function _dipCount(layer) {
    var seen = {};
    var n = 0;
    _eachMarker(layer, function (c) {
        var info = _parseDipComment(c);
        if (!info || seen[info.id]) return;
        seen[info.id] = 1;
        n++;
    });
    return n;
}

function _removeDipMarkers(layer) {
    var mp = _markerProp(layer);
    if (!mp) return false;
    var removed = false;
    var i, c;
    for (i = mp.numKeys; i >= 1; i--) {
        c = "";
        try { c = String(mp.keyValue(i).comment || ""); } catch (e0) {}
        if (!_isDipComment(c)) continue;
        try { mp.removeKey(i); removed = true; } catch (e1) {}
    }
    if (_removeDipControls(layer)) removed = true;
    return removed;
}

function _nextDipId(layer) {
    var used = {};
    _eachMarker(layer, function (c) {
        var info = _parseDipComment(c);
        if (info) used[info.id] = 1;
    });
    var n;
    for (n = 1; n <= 24; n++) {
        if (!used[n]) return n;
    }
    return 0;
}

function _markerCommentAt(mp, i) {
    try { return String(mp.keyValue(i).comment || ""); } catch (e) { return ""; }
}

function _findDipMarker(layer, kind, id) {
    var mp = _markerProp(layer);
    if (!mp) return null;
    var i, info, mv, dur, kt;
    for (i = 1; i <= mp.numKeys; i++) {
        info = _parseDipComment(_markerCommentAt(mp, i));
        if (!info || info.legacy || info.kind !== kind || info.id !== id) continue;
        dur = 0;
        mv = null;
        try { mv = mp.keyValue(i); } catch (e0) { mv = null; }
        if (mv) {
            try { dur = mv.duration; } catch (e1) { dur = 0; }
        }
        if (!(dur > 0)) dur = 0;
        try { kt = mp.keyTime(i); } catch (e3) { continue; }
        var ch = "";
        var comment = "";
        if (mv) {
            try { ch = String(mv.chapter || ""); } catch (e4) { ch = ""; }
            try { comment = String(mv.comment || ""); } catch (e5) { comment = ""; }
        }
        return { index: i, time: kt, duration: dur, db: info.db, id: id, chapter: ch, comment: comment };
    }
    return null;
}

function _removeDipKind(layer, kind, id) {
    var mp = _markerProp(layer);
    if (!mp) return;
    var i, info;
    for (i = mp.numKeys; i >= 1; i--) {
        info = _parseDipComment(_markerCommentAt(mp, i));
        if (!info || info.legacy || info.kind !== kind || info.id !== id) continue;
        try { mp.removeKey(i); } catch (e1) {}
    }
}

function _fmtDb(n) {
    if (isNaN(n)) n = 0;
    n = Math.round(Number(n) * 10) / 10;
    if (n > 0) return "+" + n;
    return String(n);
}

function _dipExprReady(layer) {
    var lv = _levels(layer);
    if (!lv) return false;
    var ex = "";
    try { ex = String(lv.expression || ""); } catch (e) { return false; }
    if (ex.indexOf("effect('Dip '") === -1) return false;
    return ex.indexOf("abs level") !== -1;
}

function _dipControlName(id) {
    return "Dip " + id;
}

function _sliderProp(fx) {
    if (!fx) return null;
    var p = null;
    try { p = fx.property("ADBE Slider Control-0001"); } catch (e0) {}
    if (!p) { try { p = fx.property("Slider"); } catch (e1) {} }
    if (!p) { try { p = fx.property(1); } catch (e2) {} }
    return p;
}

function _findDipControl(layer, id) {
    return _findEffect(layer, [_dipControlName(id)]);
}

function _ensureDipControl(layer, id, db, force) {
    var fx = _findDipControl(layer, id);
    if (!fx) {
        var parade = _effects(layer);
        if (!parade) return null;
        try { fx = parade.addProperty("ADBE Slider Control"); } catch (e0) { fx = null; }
        if (!fx) return null;
        try { fx.name = _dipControlName(id); } catch (e1) {}
        force = true;
    }
    if (force) {
        var slider = _sliderProp(fx);
        if (slider) {
            try { slider.setValue(_dipDb(db)); } catch (e2) {}
        }
    }
    return fx;
}

function _ensureDipControls(layer) {
    var id, low;
    for (id = 1; id <= 24; id++) {
        low = _findDipMarker(layer, "Low", id);
        if (!low || _findDipControl(layer, id)) continue;
        _ensureDipControl(layer, id, _storedDrop(low), true);
    }
}

function _removeDipControls(layer) {
    var parade = _effects(layer);
    if (!parade) return false;
    var removed = false;
    var i, fx, nm, id;
    for (i = parade.numProperties; i >= 1; i--) {
        fx = parade.property(i);
        nm = "";
        try { nm = String(fx.name || ""); } catch (e0) { continue; }
        if (nm.indexOf("Dip ") !== 0) continue;
        id = parseInt(nm.substring(4), 10);
        if (!(id >= 1) || id > 24 || String(id) !== nm.substring(4)) continue;
        try { fx.remove(); removed = true; } catch (e1) {}
    }
    return removed;
}

function _controlDrop(layer, id, t) {
    var slider = _sliderProp(_findDipControl(layer, id));
    if (!slider) return null;
    var v = NaN;
    try {
        if (t === undefined || t === null) v = slider.value;
        else v = slider.valueAtTime(t, false);
    } catch (e0) {}
    if (isNaN(v)) return null;
    return _dipDb(v);
}

function _storedDrop(low) {
    var n = parseFloat(low && low.chapter);
    if (!isNaN(n)) return _dipDb(n);
    return _dipDb(low ? low.db : -20);
}

function _dropOf(layer, low) {
    var live = _controlDrop(layer, low.id, low.time);
    if (live !== null) return live;
    return _storedDrop(low);
}

function _writeLowMarker(layer, low, drop) {
    if (!low) return false;
    drop = _dipDb(drop);
    var label = "Low " + low.id + " " + _fmtDb(drop) + "dB";
    var ch = String(drop);
    if (low.comment === label && String(low.chapter || "") === ch) return false;
    var mp = _markerProp(layer);
    if (!mp) return false;
    var mv = new MarkerValue(label);
    mv.chapter = ch;
    try {
        mp.setValueAtKey(low.index, mv);
        return true;
    } catch (e0) {
        try { mp.removeKey(low.index); } catch (e1) {}
        try { mp.setValueAtTime(low.time, mv); return true; } catch (e2) {}
    }
    return false;
}

function _refreshDipLabels(layer) {
    if (!_dipExprReady(layer)) return false;
    var changed = false;
    var id, low;
    for (id = 1; id <= 24; id++) {
        low = _findDipMarker(layer, "Low", id);
        if (!low) continue;
        if (_writeLowMarker(layer, low, _dropOf(layer, low))) changed = true;
    }
    return changed;
}

function _setDipPoint(layer, kind, id, t, db) {
    _removeDipKind(layer, kind, id);
    if (kind !== "Low") {
        _addMarker(layer, t, kind + " " + id);
        return;
    }
    var drop = _dipDb(db);
    var mv = new MarkerValue("Low " + id + " " + _fmtDb(drop) + "dB");
    mv.chapter = String(drop);
    try { _markerProp(layer).setValueAtTime(t, mv); } catch (e) {}
}

function plugSoundDipLabels() {
    try {
        var comp = _comp();
        if (!comp) return;
        var pending = [];
        var migrate = [];
        var i, ly, id, low, drop, text, key;
        for (i = 1; i <= comp.numLayers; i++) {
            ly = comp.layer(i);
            try { if (!ly.hasAudio) continue; } catch (e0) { continue; }
            try { if (ly.locked) continue; } catch (e1) {}
            if (_hasDip(ly) && !_dipExprReady(ly)) {
                migrate.push(ly);
                continue;
            }
            if (!_dipExprReady(ly)) continue;
            for (id = 1; id <= 24; id++) {
                low = _findDipMarker(ly, "Low", id);
                if (!low) continue;
                drop = _dropOf(ly, low);
                text = "Low " + id + " " + _fmtDb(drop) + "dB";
                key = ly.id + ":" + id;
                if (low.comment === text) {
                    _dipLabelWatch[key] = "";
                    continue;
                }
                if (_dipLabelWatch[key] !== text) {
                    _dipLabelWatch[key] = text;
                    continue;
                }
                pending.push({ layer: ly, id: id });
                _dipLabelWatch[key] = "";
            }
        }
        if (!pending.length && !migrate.length) return;
        app.beginUndoGroup("PlugSound · dip level");
        for (i = 0; i < migrate.length; i++) {
            try { _syncLevelsExpr(migrate[i]); } catch (eM) {}
        }
        for (i = 0; i < pending.length; i++) {
            try {
                low = _findDipMarker(pending[i].layer, "Low", pending[i].id);
                if (low) _writeLowMarker(pending[i].layer, low, _dropOf(pending[i].layer, low));
            } catch (e2) {}
        }
        app.endUndoGroup();
    } catch (e) {}
}

function _upgradeDipMarkers(layer) {
    var changed = false;
    var id, dT, sT, uT, nT, zone, down, up, t0, t1, t2, t3, db;
    for (id = 1; id <= 24; id++) {
        dT = _markerTime(layer, "D" + id);
        sT = _markerTime(layer, "S" + id);
        uT = _markerTime(layer, "U" + id);
        nT = _markerTime(layer, "N" + id);
        if (dT !== null && sT !== null && uT !== null && nT !== null) {
            if (sT < dT) sT = dT;
            if (uT < sT) uT = sT;
            if (nT < uT) nT = uT;
            if (!(sT > dT)) sT = dT + 0.01;
            if (!(uT > sT)) uT = sT + 0.01;
            if (!(nT > uT)) nT = uT + 0.01;
            _removeMarkersNamed(layer, ["D" + id, "S" + id, "U" + id, "N" + id]);
            _setDipPoint(layer, "Down", id, dT, 0);
            _setDipPoint(layer, "Low", id, sT, -48);
            _setDipPoint(layer, "Up", id, uT, 0);
            _setDipPoint(layer, "Back", id, nT, 0);
            changed = true;
            continue;
        }
        if (_findDipMarker(layer, "Low", id)) {
            if (_findDipMarker(layer, "Dip", id)) {
                _removeDipKind(layer, "Dip", id);
                changed = true;
            }
            continue;
        }
        zone = _findDipMarker(layer, "Dip", id);
        if (!zone) continue;
        down = _findDipMarker(layer, "Down", id);
        up = _findDipMarker(layer, "Up", id);
        t0 = zone.time;
        t3 = zone.time + (zone.duration > 0 ? zone.duration : 0.5);
        if (!(t3 > t0 + 0.04)) t3 = t0 + 0.5;
        t1 = down ? down.time : t0 + (t3 - t0) * 0.32;
        t2 = up ? up.time : t0 + (t3 - t0) * 0.68;
        if (t1 < t0) t1 = t0;
        if (t1 > t3) t1 = t3;
        if (t2 < t1) t2 = t1;
        if (t2 > t3) t2 = t3;
        if (!(t1 > t0)) t1 = t0 + 0.01;
        if (!(t2 > t1)) t2 = t1 + 0.01;
        if (!(t3 > t2)) t3 = t2 + 0.01;
        db = zone.db;
        _removeDipKind(layer, "Dip", id);
        _removeDipKind(layer, "Down", id);
        _removeDipKind(layer, "Up", id);
        _setDipPoint(layer, "Down", id, t0, 0);
        _setDipPoint(layer, "Low", id, t1, db);
        _setDipPoint(layer, "Up", id, t2, 0);
        _setDipPoint(layer, "Back", id, t3, 0);
        changed = true;
    }
    return changed;
}

function _dipIdAtTime(layer, t) {
    var found = 0;
    var id, a, b, down, back, zone;
    for (id = 1; id <= 24; id++) {
        down = _findDipMarker(layer, "Down", id);
        back = _findDipMarker(layer, "Back", id);
        if (down && back) {
            a = down.time;
            b = back.time;
            if (b < a) { var swap = a; a = b; b = swap; }
            if (t >= a - 0.0005 && t <= b + 0.0005) found = id;
            continue;
        }
        a = _markerTime(layer, "D" + id);
        b = _markerTime(layer, "N" + id);
        if (a !== null && b !== null && t >= a - 0.0005 && t <= b + 0.0005) found = id;
        zone = _findDipMarker(layer, "Dip", id);
        if (zone && zone.duration > 0) {
            a = zone.time;
            b = zone.time + zone.duration;
            if (t >= a - 0.0005 && t <= b + 0.0005) found = id;
        }
    }
    return found;
}

function _setDipLevel(layer, db) {
    if (!_levels(layer)) return false;
    db = _dipDb(db);
    var t = 0;
    try { t = layer.containingComp.time; } catch (e0) {}
    if (!_dipIdAtTime(layer, t)) return false;
    _upgradeDipMarkers(layer);
    var id = _dipIdAtTime(layer, t);
    if (!id) return false;
    var low = _findDipMarker(layer, "Low", id);
    if (!low) return false;
    _ensureDipControl(layer, id, db, true);
    _setDipPoint(layer, "Low", id, low.time, db);
    return _syncLevelsExpr(layer);
}

function _dipPlacement(layer) {
    var comp = null;
    try { comp = layer.containingComp; } catch (e0) {}
    var ip = layer.inPoint;
    var op = layer.outPoint;
    if (!(op > ip + 0.08)) return null;
    var t = ip + (op - ip) * 0.5;
    if (comp) {
        try { t = comp.time; } catch (e1) {}
    }
    if (t < ip || t > op) t = ip + (op - ip) * 0.5;
    var fade = 0.28;
    var hold = 0.5;
    var budget = (op - ip) * 0.92;
    if (fade * 2 + hold > budget) {
        hold = budget * 0.4;
        fade = (budget - hold) / 2;
    }
    var tA = t - hold / 2 - fade;
    var tB = t - hold / 2;
    var tC = t + hold / 2;
    var tD = t + hold / 2 + fade;
    if (tA < ip) {
        var shiftIn = ip - tA;
        tA += shiftIn;
        tB += shiftIn;
        tC += shiftIn;
        tD += shiftIn;
    }
    if (tD > op) {
        var shiftOut = tD - op;
        tA -= shiftOut;
        tB -= shiftOut;
        tC -= shiftOut;
        tD -= shiftOut;
    }
    if (tA < ip) tA = ip;
    if (tD > op) tD = op;
    if (!(tD > tA + 0.04)) return null;
    if (tB < tA) tB = tA;
    if (tB > tD) tB = tD;
    if (tC < tB) tC = tB;
    if (tC > tD) tC = tD;
    if (!(tB > tA)) tB = tA + 0.01;
    if (!(tC > tB)) tC = tB + 0.01;
    if (!(tD > tC)) tD = tC + 0.01;
    return { a: tA, b: tB, c: tC, d: tD };
}

function _doDip(layer, remove, db) {
    if (remove) {
        var removed = _removeDipMarkers(layer);
        if (_levels(layer)) _syncLevelsExpr(layer);
        return removed;
    }
    if (!_levels(layer)) return false;
    _upgradeDipMarkers(layer);
    _migrateOffsetSliders(layer);
    var place = _dipPlacement(layer);
    if (!place) return false;
    var id = _nextDipId(layer);
    if (!id) return false;
    var target = _dipTarget(layer, place.b, db);
    _setDipPoint(layer, "Down", id, place.a, 0);
    _setDipPoint(layer, "Low", id, place.b, target);
    _setDipPoint(layer, "Up", id, place.c, 0);
    _setDipPoint(layer, "Back", id, place.d, 0);
    _ensureDipControl(layer, id, target, true);
    return _syncLevelsExpr(layer);
}

function _hasA2K(comp) {
    var i, nm;
    for (i = 1; i <= comp.numLayers; i++) {
        nm = "";
        try { nm = String(comp.layer(i).name || ""); } catch (e0) { continue; }
        if (nm.indexOf("Audio Amplitude") === 0) return true;
    }
    return false;
}

function plugSoundUtilState() {
    try {
        var comp = _comp();
        if (!comp) return '{"on":false}';
        var layers = _audioLayers(comp);
        if (!layers.length) return '{"on":false}';
        var keys = ["panLR", "panRL", "delay", "mod", "reverse", "fadeIn", "fadeOut", "fadeIO", "dip", "outro"];
        var flags = _layerUtilFlags(layers[0]);
        var dips = _dipCount(layers[0]);
        var i, k, next, dc;
        for (i = 1; i < layers.length; i++) {
            next = _layerUtilFlags(layers[i]);
            dc = _dipCount(layers[i]);
            if (dc < dips) dips = dc;
            for (k = 0; k < keys.length; k++) {
                if (!next[keys[k]]) flags[keys[k]] = false;
            }
        }
        flags.dip = dips > 0;
        var parts = ['"on":true', '"a2k":' + (_hasA2K(comp) ? "true" : "false"), '"dips":' + dips];
        for (k = 0; k < keys.length; k++) {
            parts.push('"' + keys[k] + '":' + (flags[keys[k]] ? "true" : "false"));
        }
        return "{" + parts.join(",") + "}";
    } catch (e) {
        return '{"on":false}';
    }
}

function plugSoundUtil(op, arg) {
    var started = false;
    try {
        var comp = _activeComp(true);
        if (!comp) return _psErr("No active composition");
        var layers = _audioLayers(comp);
        if (!layers.length) return _psErr("Select an audio layer");

        op = String(op || "");
        var argRaw = arg;
        var argNum = Number(arg);
        arg = argNum;
        var extraMsg = "";

        app.beginUndoGroup("PlugSound · " + op);
        started = true;

        var n = 0;
        var i;
        if (op === "a2k") {
            n = _doA2K(comp, layers) ? layers.length : 0;
        } else if (op === "removeAll") {
            for (i = 0; i < layers.length; i++) {
                if (_doRemoveAll(layers[i])) n++;
            }
            if (_removeA2KNulls(comp)) n++;
        } else if (op === "outro" || op === "outroOff") {
            var pack = op === "outro" ? (_psParse(argRaw) || {}) : {};
            var t = comp.time;
            var music = [];
            var ly;
            var bits;
            for (i = 0; i < layers.length; i++) {
                ly = layers[i];
                if (op === "outro" && _isOutroLayer(ly)) continue;
                music.push(ly);
            }
            if (op === "outro") {
                if (!music.length) {
                    app.endUndoGroup();
                    started = false;
                    return _psErr("Select the music layer");
                }
                _removeSharedOutroSfx(comp);
                for (i = 0; i < music.length; i++) {
                    if (_doOutroCut(music[i], t)) n++;
                }
                if (n) {
                    n += _placeOutroSfx(comp, pack, t, music[0]);
                    try { music[0].outPoint = t; } catch (eLock) {}
                    _stackOutro(comp, music[0]);
                    bits = ["cut"];
                    if (_findLayerByName(comp, "Outro · Reverb")) bits.push("reverb from ending");
                    if (pack.riser && pack.riser.path) bits.push("riser");
                    if (pack.whoosh && pack.whoosh.path) bits.push("whoosh");
                    extraMsg = "Outro — " + bits.join(" · ");
                }
            } else {
                for (i = 0; i < layers.length; i++) {
                    if (_stripOutro(layers[i], false)) n++;
                }
            }
        } else {
            for (i = 0; i < layers.length; i++) {
                var layer = layers[i];
                var ok = false;
                if (op === "panLR") ok = _doPan(layer, true, arg === 1);
                else if (op === "panRL") ok = _doPan(layer, false, arg === 1);
                else if (op === "vol") ok = _doVol(layer, arg);
                else if (op === "fadeIn") ok = _doFade(layer, "in", false);
                else if (op === "fadeOut") ok = _doFade(layer, "out", false);
                else if (op === "fadeIO") ok = _doFade(layer, "io", false);
                else if (op === "fadeInOff") ok = _doFade(layer, "in", true);
                else if (op === "fadeOutOff") ok = _doFade(layer, "out", true);
                else if (op === "fadeIOOff") ok = _doFade(layer, "io", true);
                else if (op === "reverse") ok = _doReverse(layer);
                else if (op === "delay") ok = _doDelay(layer, false);
                else if (op === "delayOff") ok = _doDelay(layer, true);
                else if (op === "mod") ok = _doMod(layer, false);
                else if (op === "modOff") ok = _doMod(layer, true);
                else if (op === "dip") ok = _doDip(layer, false, arg);
                else if (op === "dipOff") ok = _doDip(layer, true, 0);
                else if (op === "dipLevel") ok = _setDipLevel(layer, arg);
                if (ok) n++;
            }
        }

        app.endUndoGroup();
        started = false;
        if (!n) {
            if (op === "dipLevel") return '{"ok":true,"silent":true}';
            return _psErr("Nothing applied");
        }
        var labels = {
            panLR: "Pan L → R",
            panRL: "Pan R → L",
            vol: (arg >= 0 ? "Volume +" : "Volume ") + arg + " dB",
            fadeIn: "Fade in — slider Fade on the layer",
            fadeOut: "Fade out — slider Fade on the layer",
            fadeIO: "Fade in/out — slider Fade on the layer",
            fadeInOff: "Fade in off",
            fadeOutOff: "Fade out off",
            fadeIOOff: "Fades off",
            reverse: "Reversed",
            delay: "Delay",
            delayOff: "Delay off",
            mod: "Modulator",
            modOff: "Modulator off",
            dip: "Dip " + _fmtDb(_dipDb(arg)) + " dB — slider on the layer",
            dipLevel: "Dip " + _fmtDb(_dipDb(arg)) + " dB",
            dipOff: "Dips removed",
            a2k: "Audio Keys",
            removeAll: "Utilities removed",
            outro: "Outro",
            outroOff: "Outro off"
        };
        return _psOk(extraMsg || labels[op] || op, n);
    } catch (e) {
        if (started) {
            try { app.endUndoGroup(); } catch (e2) {}
        }
        return _psErr(e.toString());
    }
}
