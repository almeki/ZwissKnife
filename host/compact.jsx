function _skHostDir() {
    try {
        if (typeof $ !== "undefined" && $.fileName) return new File($.fileName).parent.fsName;
    } catch (eDir) {}
    return "";
}

function _skCompactFile(name) {
    var dir = _skHostDir();
    var file = null;
    if (dir) file = new File(dir + "/" + name);
    if ((!file || !file.exists) && typeof $ !== "undefined" && $.fileName) {
        try { file = new File(new File($.fileName).parent.fsName + "/" + name); } catch (eFile) { file = null; }
    }
    if (!file || !file.exists) throw new Error(name + " missing");
    return file;
}

function _skFindMatch(layer, match) {
    var parade = null;
    var i, fx;
    try { parade = layer.property("ADBE Effect Parade"); } catch (e) { return null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        try { fx = parade.property(i); } catch (eFx) { fx = null; }
        if (fx && String(fx.matchName || "") === match) return fx;
    }
    return null;
}

function _skSelectOnlyLayer(layer) {
    var comp = null;
    var i;
    try { comp = layer.containingComp; } catch (e) { comp = null; }
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _skApplyCompact(layer, fileName, matchName, displayName) {
    var fx = _skFindMatch(layer, matchName);
    if (fx) {
        try { if (displayName) fx.name = displayName; } catch (eN) {}
        return fx;
    }
    _skSelectOnlyLayer(layer);
    layer.applyPreset(_skCompactFile(fileName));
    fx = _skFindMatch(layer, matchName);
    if (!fx) throw new Error("Could not add " + (displayName || fileName));
    try { if (displayName) fx.name = displayName; } catch (eName) {}
    return fx;
}

function _skCompactSlot(fx, match, index) {
    var p = null;
    if (!fx) return null;
    try { p = fx.property(match + "-" + index); } catch (e) { p = null; }
    return p;
}

function _skSetCompact(fx, match, index, value) {
    var p = _skCompactSlot(fx, match, index);
    if (!p) return false;
    try { p.setValue(value); return true; } catch (eSet) { return false; }
}

function _skFxOrExpr(owner, compact, field, oldName, oldProp) {
    oldName = oldName || field;
    oldProp = oldProp || "Slider";
    owner = owner ? String(owner) + "." : "";
    return "(function(){try{return " + owner + "effect(\"" + compact + "\")(\"" + field + "\")}catch(e){return " + owner + "effect(\"" + oldName + "\")(\"" + oldProp + "\")}})()";
}
