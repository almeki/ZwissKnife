/* CamRig: recreate the camera rig layers one to one. */

function _crHostDir() {
    try {
        if (typeof $ !== "undefined" && $.fileName) return new File($.fileName).parent.fsName;
    } catch (eDir) {}
    return "";
}

function _crReadData() {
    var file = new File(_crHostDir() + "/camrig-data.json");
    var raw = "";
    if (!file.exists) throw new Error("CamRig data missing");
    file.encoding = "UTF-8";
    if (!file.open("r")) throw new Error("CamRig data missing");
    raw = file.read();
    file.close();
    try { return JSON.parse(raw); } catch (eParse) { throw new Error("CamRig data broken"); }
}

function _crFind(comp, name) {
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        try { if (comp.layer(i).name === name) return comp.layer(i); } catch (eL) {}
    }
    return null;
}

function _crSuffix(comp) {
    var n = 2;
    if (!_crFind(comp, "Camera - Settings")) return "";
    while (_crFind(comp, "Camera - Settings " + n)) n++;
    return " " + n;
}

function _crRewrite(expr, suffix) {
    if (!suffix) return String(expr || "");
    return String(expr || "").split('Camera - Settings').join("Camera - Settings" + suffix);
}

function _crSetExpr(prop, expr) {
    if (!prop || !expr) return;
    try { prop.expression = expr; } catch (eSet) { throw new Error("Could not set expression on " + prop.name); }
    try { prop.expressionEnabled = true; } catch (eOn) {}
}

function _crApplyExprs(layer, bag, suffix) {
    var match, prop, group;
    if (!bag) return;
    for (match in bag) {
        if (!bag.hasOwnProperty(match)) continue;
        prop = null;
        try { prop = layer.property(match); } catch (eP) { prop = null; }
        if (!prop) {
            try { group = layer.property("ADBE Transform Group"); } catch (eG) { group = null; }
            if (group) {
                try { prop = group.property(match); } catch (eT) { prop = null; }
            }
        }
        if (!prop) {
            try { group = layer.property("ADBE Camera Options Group"); } catch (eC) { group = null; }
            if (group) {
                try { prop = group.property(match); } catch (eO) { prop = null; }
            }
        }
        if (!prop) throw new Error("Missing " + match + " on " + layer.name);
        _crSetExpr(prop, _crRewrite(bag[match], suffix));
    }
}

function _crShape(comp, name) {
    var layer = comp.layers.addShape();
    layer.name = name;
    layer.threeDLayer = true;
    try { layer.guideLayer = true; } catch (eG) {}
    try { layer.label = 1; } catch (eL) {}
    return layer;
}

function _crFit(layer, comp) {
    try { layer.startTime = 0; } catch (eS) {}
    try { layer.inPoint = 0; } catch (eI) {}
    try { layer.outPoint = comp.duration; } catch (eO) {}
}

function _crFindFx(layer) {
    var parade = null;
    var i, fx;
    try { parade = layer.property("ADBE Effect Parade"); } catch (eP) { return null; }
    if (!parade) return null;
    for (i = 1; i <= parade.numProperties; i++) {
        fx = null;
        try { fx = parade.property(i); } catch (eF) { fx = null; }
        if (fx && String(fx.matchName || "") === "Pseudo/ZKCamRig") return fx;
    }
    return null;
}

function _crSelectOnly(layer) {
    var comp = null;
    var i;
    try { comp = layer.containingComp; } catch (eC) { comp = null; }
    if (!comp) return;
    for (i = 1; i <= comp.numLayers; i++) {
        try { comp.layer(i).selected = false; } catch (eOff) {}
    }
    try { layer.selected = true; } catch (eOn) {}
}

function _crAddEffect(layer) {
    var fx = _crFindFx(layer);
    var file;
    if (fx) return fx;
    try { fx = layer.property("ADBE Effect Parade").addProperty("Pseudo/ZKCamRig"); } catch (eAdd) { fx = null; }
    if (fx) return fx;
    file = new File(_crHostDir() + "/camrig.ffx");
    if (!file.exists) throw new Error("Camera rig effect is missing");
    _crSelectOnly(layer);
    layer.applyPreset(file);
    fx = _crFindFx(layer);
    if (!fx) throw new Error("Camera rig effect is missing");
    return fx;
}

function _crDrop(layers) {
    var i;
    for (i = layers.length - 1; i >= 0; i--) {
        try { if (layers[i]) layers[i].remove(); } catch (eRm) {}
    }
}

function _crBuild() {
    var comp = _mtComp();
    var data = _crReadData();
    var suffix = _crSuffix(comp);
    var settings, axisX, axisY, axisZ, cam, fx, match, xf;
    var cx = comp.width / 2;
    var cy = comp.height / 2;

    var made = [];
    var zoom = 1500;
    try {
    cam = comp.layers.addCamera("Camera- Rigged Camera" + suffix, [cx, cy]);
    made.push(cam);
    try { zoom = cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").value; } catch (eZ) {}
    try { cam.property("ADBE Transform Group").property("ADBE Position").setValue([cx, cy, -zoom]); } catch (eCamPos) {}
    try { cam.label = 1; } catch (eLab) {}
    try { cam.shy = true; } catch (eShy) {}

    axisZ = _crShape(comp, "Camera - Z" + suffix);
    made.push(axisZ);
    axisY = _crShape(comp, "Camera - Y" + suffix);
    made.push(axisY);
    axisX = _crShape(comp, "Camera - X" + suffix);
    made.push(axisX);
    settings = _crShape(comp, "Camera - Settings" + suffix);
    made.push(settings);

    fx = _crAddEffect(settings);
    try { fx.name = "Camera | Settings"; } catch (eName) {}
    for (match in data.effect) {
        if (!data.effect.hasOwnProperty(match)) continue;
        try { fx.property(match).setValue(data.effect[match]); } catch (eVal) {}
    }

    xf = settings.property("ADBE Transform Group");
    try { xf.property("ADBE Anchor Point").setValue([0, 0, 1]); } catch (eA) {}
    try { xf.property("ADBE Position").setValue([cx, cy, 0]); } catch (eP) {}
    try { xf.property("ADBE Scale").setValue([100, 100, 100]); } catch (eS) {}
    try { xf.property("ADBE Orientation").setValue([0, 0, 0]); } catch (eO) {}

    try { axisX.enabled = false; axisX.shy = true; } catch (eX) {}
    try { axisY.enabled = false; axisY.shy = true; } catch (eY) {}
    try { axisZ.enabled = false; axisZ.shy = true; } catch (eZ) {}

    try { cam.parent = axisZ; } catch (ePC) {}
    try { axisZ.parent = axisY; } catch (ePZ) {}
    try { axisY.parent = axisX; } catch (ePY) {}
    try { axisX.parent = settings; } catch (ePX) {}
    if (!cam.parent || cam.parent.index !== axisZ.index || !axisZ.parent || axisZ.parent.index !== axisY.index || !axisY.parent || axisY.parent.index !== axisX.index || !axisX.parent || axisX.parent.index !== settings.index) {
        throw new Error("Camera rig parenting failed");
    }
    try { cam.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([0, 0, 0]); } catch (ePoi) {}
    try { cam.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0, -zoom]); } catch (eLoc) {}
    try { cam.autoOrient = AutoOrientType.NO_AUTO_ORIENT; } catch (eAO) {
        try { cam.autoOrient = 4212; } catch (eAO2) {}
    }

    function zeroXf(layer) {
        var g = layer.property("ADBE Transform Group");
        try { g.property("ADBE Anchor Point").setValue([0, 0, 0]); } catch (e1) {}
        try { g.property("ADBE Position").setValue([0, 0, 0]); } catch (e2) {}
        try { g.property("ADBE Scale").setValue([100, 100, 100]); } catch (e3) {}
        try { g.property("ADBE Orientation").setValue([0, 0, 0]); } catch (e4) {}
        try { g.property("ADBE Rotate X").setValue(0); } catch (e5) {}
        try { g.property("ADBE Rotate Y").setValue(0); } catch (e6) {}
        try { g.property("ADBE Rotate Z").setValue(0); } catch (e7) {}
    }
    zeroXf(axisX);
    zeroXf(axisY);
    zeroXf(axisZ);

    _crFit(settings, comp);
    _crFit(axisX, comp);
    _crFit(axisY, comp);
    _crFit(axisZ, comp);
    _crFit(cam, comp);

    _crApplyExprs(settings, data.expressions["Camera - Settings"], suffix);
    _crApplyExprs(axisX, data.expressions["Camera - X"], suffix);
    _crApplyExprs(axisY, data.expressions["Camera - Y"], suffix);
    _crApplyExprs(axisZ, data.expressions["Camera - Z"], suffix);
    _crApplyExprs(cam, data.expressions["Camera- Rigged Camera"], suffix);

    try { settings.moveToBeginning(); } catch (eM1) {}
    try { axisX.moveAfter(settings); } catch (eM2) {}
    try { axisY.moveAfter(axisX); } catch (eM3) {}
    try { axisZ.moveAfter(axisY); } catch (eM4) {}
    try { cam.moveAfter(axisZ); } catch (eM5) {}

    try {
        settings.selected = true;
        axisX.selected = false;
        axisY.selected = false;
        axisZ.selected = false;
        cam.selected = false;
    } catch (eSel) {}

    return "CamRig";
    } catch (eBuild) {
        _crDrop(made);
        throw eBuild;
    }
}

if (typeof $ !== "undefined" && $.global) {
    $.global._crBuild = _crBuild;
}
