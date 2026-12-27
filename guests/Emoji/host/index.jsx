/*
 * Emoji — ExtendScript host.
 * Imports a local PNG and drops it in the active comp.
 * Every entry point returns a string and never opens a dialog.
 */

var EA_ROOT = "";

function eaPing() {
    return "7";
}

function eaClean(p) {
    p = String(p || "");
    if (p.indexOf("file://") === 0) p = p.substring(7);
    if (p.indexOf("%") !== -1) {
        var hex = "0123456789abcdef";
        var out = "";
        var i = 0;
        var h, hi, lo;
        while (i < p.length) {
            if (p.charAt(i) === "%" && i + 2 < p.length) {
                h = p.substring(i + 1, i + 3).toLowerCase();
                hi = hex.indexOf(h.charAt(0));
                lo = hex.indexOf(h.charAt(1));
                if (hi >= 0 && lo >= 0) {
                    out += String.fromCharCode(hi * 16 + lo);
                    i += 3;
                    continue;
                }
            }
            out += p.charAt(i);
            i++;
        }
        p = out;
    }
    p = p.replace(/\\/g, "/");
    while (p.length > 1 && p.charAt(p.length - 1) === "/") p = p.substring(0, p.length - 1);
    return p;
}

function eaDirname(p) {
    var i = String(p || "").lastIndexOf("/");
    if (i <= 0) return "";
    return p.substring(0, i);
}

function eaRealPath(p) {
    var out = "";
    if (!p || !/^[\/A-Za-z0-9 ._-]+$/.test(p)) return "";
    try { out = system.callSystem("/usr/bin/readlink \"" + p + "\""); } catch (e) { return ""; }
    out = String(out || "").replace(/[\r\n]/g, "");
    if (out.indexOf("/") !== 0) return "";
    if (out.indexOf("..") !== -1) return "";
    return out;
}

function eaProbe(dir) {
    var file;
    dir = eaClean(dir);
    if (!dir) return "";
    file = new File(dir + "/assets/ae/1f600.png");
    if (file.exists) return dir;
    return "";
}

function eaRoot(hint) {
    var list = [];
    var i, found, real, raw;
    if (EA_ROOT) list.push(EA_ROOT);
    if (hint) list.push(eaClean(hint));
    try { raw = String($.fileName || ""); } catch (eName) { raw = ""; }
    raw = eaDirname(eaDirname(eaClean(raw)));
    if (raw) list.push(raw);

    for (i = 0; i < list.length; i++) {
        found = eaProbe(list[i]);
        if (found) {
            EA_ROOT = found;
            return found;
        }
        real = eaRealPath(list[i]);
        found = eaProbe(real);
        if (found) {
            EA_ROOT = found;
            return found;
        }
    }
    return "";
}

function eaStatus() {
    try {
        var comp = app.project ? app.project.activeItem : null;
        if (!(comp instanceof CompItem)) return "err|nocomp";
        var name = String(comp.name).replace(/[\r\n\|]/g, " ");
        return "ok|" + name;
    } catch (e) {
        return "err|nocomp";
    }
}

function eaSafeId(id) {
    id = String(id || "").toLowerCase();
    if (!/^[0-9a-f]+(-[0-9a-f]+)*$/.test(id)) return "";
    return id;
}

function eaPx(v) {
    var n = parseFloat(v);
    if (isNaN(n)) n = 64;
    if (n < 8) n = 8;
    if (n > 1024) n = 1024;
    return n;
}

function eaB64(s) {
    var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    var out = "";
    var i, n, a, b, c, d;
    s = String(s || "").replace(/[^A-Za-z0-9\+\/=]/g, "");
    for (i = 0; i + 1 < s.length; i += 4) {
        a = chars.indexOf(s.charAt(i));
        b = chars.indexOf(s.charAt(i + 1));
        c = (i + 2 >= s.length || s.charAt(i + 2) === "=") ? -1 : chars.indexOf(s.charAt(i + 2));
        d = (i + 3 >= s.length || s.charAt(i + 3) === "=") ? -1 : chars.indexOf(s.charAt(i + 3));
        if (a < 0 || b < 0) break;
        n = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
        out += String.fromCharCode((n >> 16) & 255);
        if (c >= 0) out += String.fromCharCode((n >> 8) & 255);
        if (d >= 0) out += String.fromCharCode(n & 255);
    }
    return out;
}

function eaPackPath(p) {
    var dec;
    p = String(p || "");
    if (!p) return "";
    if (p.indexOf("/") !== 0 && p.indexOf("\\") !== 0 && p.indexOf("file:") !== 0 && p.indexOf(":") !== 1) {
        dec = eaB64(p);
        if (dec && (dec.indexOf("/") >= 0 || dec.indexOf("\\") >= 0)) p = dec;
    }
    return eaClean(p);
}

function eaCustomFile(p) {
    var file, uri;
    p = eaPackPath(p);
    if (!p || p.length < 5) return null;
    if (p.substring(p.length - 4).toLowerCase() !== ".png") return null;
    file = new File(p);
    if (file.exists) return file;
    uri = encodeURI(p);
    if (uri.indexOf("file:") !== 0) uri = (uri.charAt(0) === "/") ? ("file://" + uri) : ("file:///" + uri);
    file = new File(uri);
    if (file.exists) return file;
    return null;
}

function eaHash(s) {
    var h = 0;
    var i;
    s = String(s || "");
    for (i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
    return ("00000000" + h.toString(16)).slice(-8);
}

function eaPackCopy(file) {
    var root, folder, dest, token, i, c, ch, s;
    root = new Folder(Folder.userData.fsName + "/ZwissKnife/data/emoji");
    if (!root.exists) root.create();
    folder = new Folder(root.fsName + "/pack");
    if (!folder.exists) folder.create();
    token = "";
    s = String(file.fsName || file.name || "");
    for (i = 0; i < s.length; i++) {
        c = s.charCodeAt(i);
        ch = s.charAt(i).toLowerCase();
        if ((ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")) token += ch;
        else token += "a" + c.toString(16);
    }
    if (token.length > 80) token = token.substring(token.length - 80);
    dest = new File(folder.fsName + "/still_" + eaHash(file.fsName) + "_" + token + "x.png");
    if (!dest.exists) {
        if (!file.copy(dest)) return file;
    }
    return dest.exists ? dest : file;
}

function eaImportStill(file) {
    var io, item, still, copy;
    io = new ImportOptions(file);
    if (!io.canImportAs(ImportAsType.FOOTAGE)) return null;
    io.importAs = ImportAsType.FOOTAGE;
    io.sequence = false;
    try { io.forceAlphabetical = false; } catch (eOrd) {}
    item = app.project.importFile(io);
    try { still = item && item.mainSource && item.mainSource.isStill; } catch (eStill) { still = true; }
    if (still === false) {
        try { item.remove(); } catch (eRm) {}
        copy = eaPackCopy(file);
        io = new ImportOptions(copy);
        if (!io.canImportAs(ImportAsType.FOOTAGE)) return null;
        io.importAs = ImportAsType.FOOTAGE;
        io.sequence = false;
        try { io.forceAlphabetical = false; } catch (eOrd2) {}
        item = app.project.importFile(io);
    }
    return item;
}

function eaDur(v) {
    var n = parseFloat(v);
    if (isNaN(n) || n < 0) n = 0;
    if (n > 3600) n = 3600;
    return n;
}

function eaName(name) {
    name = String(name || "emoji").replace(/[\r\n\t]/g, " ");
    if (!name) name = "emoji";
    if (name.length > 80) name = name.substring(0, 80);
    return name;
}

function eaErrText(e) {
    var s = "";
    try { s = String(e && e.message ? e.message : e); } catch (e2) { s = "error"; }
    s = s.replace(/[^\x20-\x7E]/g, " ");
    if (s.length > 160) s = s.substring(0, 160);
    return s;
}

function eaBin() {
    var i, it;
    for (i = 1; i <= app.project.numItems; i++) {
        it = app.project.item(i);
        if (it instanceof FolderItem && (it.name === "Emoji" || it.name === "EmojiAlm")) return it;
    }
    return app.project.items.addFolder("Emoji");
}

function eaFindFootage(file) {
    var want = file.fsName;
    var i, it;
    for (i = 1; i <= app.project.numItems; i++) {
        it = app.project.item(i);
        if (!(it instanceof FootageItem)) continue;
        if (!it.file) continue;
        if (it.file.fsName === want) return it;
    }
    return null;
}

function eaArtFile(root, id, setName) {
    var file = new File(root + "/assets/ae/" + id + ".png");
    if (String(setName || "") === "noto") {
        file = new File(root + "/assets/noto/ae/" + id + ".png");
        if (!file.exists) file = new File(root + "/assets/ae/" + id + ".png");
    }
    return file;
}

function eaReadText(p) {
    var f, s;
    f = new File(eaClean(p));
    if (!f.exists) return "";
    f.encoding = "UTF-8";
    if (!f.open("r")) return "";
    s = f.read();
    f.close();
    return String(s || "");
}

function eaDrop(file, name, px, dur) {
    var footage, comp, layer, xf, t, endT, frame, i, fresh, srcPx, pct;
    if (!file || !file.exists) return "err|nofile";
    if (!app.project) return "err|noproject";
    comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) return "err|nocomp";
    name = eaName(name || file.displayName || file.name);
    px = eaPx(px);
    dur = eaDur(dur);

    app.beginUndoGroup("Emoji");
    try {
        footage = eaFindFootage(file);
        if (footage) {
            try {
                if (footage.mainSource && footage.mainSource.isStill === false) footage = null;
            } catch (eOld) {}
        }
        fresh = !footage;
        if (!footage) {
            footage = eaImportStill(file);
            if (!footage) {
                app.endUndoGroup();
                return "err|import";
            }
            footage.parentFolder = eaBin();
            footage.name = name;
            try {
                if (footage.mainSource) footage.mainSource.alphaMode = AlphaMode.STRAIGHT;
            } catch (eA) {}
        }

        layer = comp.layers.add(footage);
        layer.name = name;
        try { layer.quality = LayerQuality.BEST; } catch (eQ) {}
        try { layer.label = 2; } catch (eL) {}

        frame = comp.frameDuration;
        if (!frame || frame <= 0) frame = 1 / 25;
        t = comp.time;
        if (t > comp.duration - frame) t = Math.max(0, comp.duration - frame);
        layer.startTime = t;

        endT = comp.duration;
        if (dur > 0) endT = t + dur;
        if (endT > comp.duration) endT = comp.duration;
        if (endT <= t) endT = Math.min(comp.duration, t + frame);
        try { layer.outPoint = endT; } catch (eOut) {}

        srcPx = 256;
        try { if (footage.width && footage.width > 0) srcPx = footage.width; } catch (eW) {}
        pct = Math.round(px / srcPx * 1000) / 10;
        if (pct < 1) pct = 1;
        if (pct > 2000) pct = 2000;
        xf = layer.property("ADBE Transform Group");
        xf.property("ADBE Scale").setValue([pct, pct]);
        xf.property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);

        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).selected) comp.layer(i).selected = false;
        }
        layer.selected = true;

        app.endUndoGroup();
        return "ok|" + name;
    } catch (e) {
        try { if (layer) layer.remove(); } catch (e1) {}
        try { if (fresh && footage) footage.remove(); } catch (e2) {}
        try { app.endUndoGroup(); } catch (e3) {}
        return "err|fail|" + eaErrText(e);
    }
}

function eaInsert(id, name, px, dur, rootHint, setName, customPath) {
    var file, root, fromPack, isolated;
    fromPack = String(customPath || "");
    if (fromPack) {
        file = eaCustomFile(fromPack);
        if (!file) return "err|nofile";
        isolated = eaPackCopy(file);
        if (isolated && isolated.exists) file = isolated;
        if (!name) name = file.displayName || file.name;
    } else {
        id = eaSafeId(id);
        if (!id) return "err|badid";
        root = eaRoot(rootHint);
        if (!root) return "err|root";
        file = eaArtFile(root, id, setName);
        if (!file.exists) return "err|nofile";
    }
    return eaDrop(file, name, px, dur);
}

function eaInsertPack(notePath, px, dur) {
    var text, nl, path, name, file, isolated;
    text = eaReadText(notePath);
    if (!text) return "err|nofile";
    text = text.replace(/\r/g, "");
    nl = text.indexOf("\n");
    path = nl >= 0 ? text.substring(0, nl) : text;
    name = nl >= 0 ? text.substring(nl + 1) : "";
    path = eaClean(path);
    file = new File(path);
    if (!file.exists) {
        var uri = encodeURI(path);
        if (uri.indexOf("file:") !== 0) uri = (uri.charAt(0) === "/") ? ("file://" + uri) : ("file:///" + uri);
        file = new File(uri);
    }
    if (!file.exists) return "err|nofile";
    if (!name) name = file.displayName || file.name;
    isolated = eaPackCopy(file);
    if (!isolated || !isolated.exists) return "err|nofile";
    return eaDrop(isolated, name, px, dur);
}
