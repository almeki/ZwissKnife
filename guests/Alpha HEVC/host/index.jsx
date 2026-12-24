/* Alpha HEVC — ExtendScript host (After Effects)
 *
 * Reads the active composition and renders a temporary movie with alpha.
 * The panel's ffmpeg encode stays in the client; this file only talks to AE.
 */

function _ahEnc(s) {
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

function _ahToJson(v) {
    if (v === null || typeof v === "undefined") return "null";
    var t = typeof v;
    var i, k, parts;
    if (t === "string") return _ahEnc(v);
    if (t === "number") return isFinite(v) ? String(v) : "null";
    if (t === "boolean") return v ? "true" : "false";
    if (v instanceof Array) {
        parts = [];
        for (i = 0; i < v.length; i++) parts.push(_ahToJson(v[i]));
        return "[" + parts.join(",") + "]";
    }
    parts = [];
    for (k in v) {
        if (v.hasOwnProperty(k) && typeof v[k] !== "function") {
            parts.push(_ahEnc(k) + ":" + _ahToJson(v[k]));
        }
    }
    return "{" + parts.join(",") + "}";
}

function _ahOk(obj) {
    if (!obj) obj = {};
    obj.ok = true;
    return _ahToJson(obj);
}

function _ahErr(msg) {
    return _ahToJson({ ok: false, error: String(msg || "Unknown error") });
}

function _ahParse(jsonStr) {
    return eval("(" + jsonStr + ")");
}

function ahvPing() {
    return _ahOk({ version: app.version });
}

function ahvPickFile() {
    var f = File.openDialog("Movie with alpha", function (file) {
        return /\.(mov|mp4|m4v)$/i.test(String(file.name || ""));
    });
    if (!f) return _ahOk({ canceled: true });
    return _ahOk({ path: f.fsName });
}

function _ahFrontComp() {
    var item, i, sel;
    try {
        item = app.project.activeItem;
        if (item instanceof CompItem) return item;
    } catch (e0) {}
    try {
        sel = app.project.selection;
        if (sel) {
            for (i = 0; i < sel.length; i++) {
                if (sel[i] instanceof CompItem) return sel[i];
            }
        }
    } catch (e1) {}
    return null;
}

function _ahCompById(id) {
    var i, it;
    id = Number(id);
    for (i = 1; i <= app.project.numItems; i++) {
        it = app.project.item(i);
        if (it instanceof CompItem && it.id === id) return it;
    }
    return null;
}

function ahvComp() {
    var comp, pf, span, full, work;
    try {
        comp = _ahFrontComp();
        if (!comp) return _ahErr("Open a composition, or select one in the Project panel.");
        span = comp.workAreaDuration;
        if (!(span > 0)) span = comp.duration;
        full = comp.duration;
        work = Math.abs(span - full) > 0.01;
        pf = null;
        try { pf = app.project.file; } catch (e0) { pf = null; }
        return _ahOk({
            compId: comp.id,
            name: comp.name,
            width: comp.width,
            height: comp.height,
            fps: comp.frameRate,
            duration: span,
            fullDuration: full,
            workArea: work,
            projectPath: pf ? pf.fsName : ""
        });
    } catch (e) {
        return _ahErr(e.toString());
    }
}

function _ahTemplateNames(om) {
    var raw, out, i, name;
    out = [];
    try { raw = om.templates; } catch (e) { return out; }
    if (!raw || !raw.length) return out;
    for (i = 0; i < raw.length; i++) {
        name = String(raw[i]);
        if (!name || name === "Custom" || name.charAt(0) === "_") continue;
        out.push(name);
    }
    return out;
}

function _ahIsSequence(name) {
    return /sequence|последовательн/i.test(name);
}

function _ahPickTemplate(names) {
    var i, name, fallback;
    fallback = "";
    for (i = 0; i < names.length; i++) {
        if (names[i] === "BannerAlpha") return names[i];
    }
    for (i = 0; i < names.length; i++) {
        if (names[i] === "Lossless with Alpha") return names[i];
    }
    for (i = 0; i < names.length; i++) {
        name = names[i];
        if (_ahIsSequence(name)) continue;
        if (/lossless|без потерь/i.test(name) && /alpha|альф/i.test(name)) return name;
    }
    for (i = 0; i < names.length; i++) {
        name = names[i];
        if (_ahIsSequence(name)) continue;
        if (/alpha|альф/i.test(name) && !/audio|звук/i.test(name)) return name;
    }
    for (i = 0; i < names.length; i++) {
        name = names[i];
        if (/alpha|альф/i.test(name) && !/audio|звук/i.test(name) && !fallback) fallback = name;
    }
    return fallback;
}

function _ahSettingsText(om) {
    var s, k, parts;
    parts = [];
    try { s = om.getSettings(GetSettingsFormat.STRING); } catch (e) { return ""; }
    if (!s) return "";
    for (k in s) {
        if (s.hasOwnProperty(k)) parts.push(String(k) + "=" + String(s[k]));
    }
    return parts.join("\n");
}

function _ahApplyBest(item) {
    var names, i, name;
    try { names = item.templates; } catch (e0) { return; }
    if (!names) return;
    for (i = 0; i < names.length; i++) {
        name = String(names[i]);
        if (name === "Best Settings" || name === "Наилучшие параметры") {
            try { item.applyTemplate(name); } catch (e1) {}
            return;
        }
    }
}

function _ahApplyAlpha(om, outFile) {
    var names = _ahTemplateNames(om);
    var name = _ahPickTemplate(names);
    var text;
    if (!name) return { name: "", names: names, sequence: false };
    try { om.applyTemplate(name); } catch (e) {
        return { name: "", names: names, sequence: false, error: e.toString() };
    }
    try { om.file = outFile; } catch (e2) {
        return { name: "", names: names, sequence: false, error: e2.toString() };
    }
    text = _ahSettingsText(om);
    if (text && !/alpha|альф|colors\+/i.test(text) && !/alpha|альф/i.test(name)) {
        return { name: "", names: names, sequence: _ahIsSequence(name) };
    }
    return { name: name, names: names, sequence: _ahIsSequence(name) };
}

function _ahStatus(item) {
    var st = item.status;
    if (st === RQItemStatus.DONE) return "done";
    if (st === RQItemStatus.ERR_STOPPED) return "error";
    if (st === RQItemStatus.USER_STOPPED) return "stopped";
    if (st === RQItemStatus.RENDERING) return "rendering";
    if (st === RQItemStatus.QUEUED) return "queued";
    if (st === RQItemStatus.UNQUEUED) return "unqueued";
    if (st === RQItemStatus.NEEDS_OUTPUT) return "needs_output";
    return "unknown";
}

function _ahRenderToggleable(item) {
    var st;
    try { st = item.status; } catch (e) { return false; }
    return st === RQItemStatus.QUEUED || st === RQItemStatus.UNQUEUED;
}

function _ahRestoreQueue(saved, item) {
    var i;
    try { if (item) item.remove(); } catch (e0) {}
    for (i = 0; i < saved.length; i++) {
        try {
            if (_ahRenderToggleable(saved[i].item)) saved[i].item.render = saved[i].render;
        } catch (e1) {}
    }
}

function _ahNameList(names) {
    var i, shown, extra;
    shown = [];
    for (i = 0; i < names.length && shown.length < 8; i++) shown.push(names[i]);
    extra = names.length - shown.length;
    if (!shown.length) return "No output templates.";
    return shown.join(", ") + (extra > 0 ? " …" : "");
}

function ahvRender(jsonStr) {
    var result, saved, item, p, comp, folder, outFile, applied, span, start, rq, i, it, begun;
    result = "";
    saved = [];
    item = null;
    begun = false;
    try {
        p = _ahParse(jsonStr);
        comp = _ahCompById(p.compId);
        if (!comp) {
            result = _ahErr("The composition is no longer in the project.");
        } else {
            folder = new Folder(p.dir);
            if (!folder.exists && !folder.create()) {
                result = _ahErr("Could not create the temporary folder.");
            } else {
                outFile = new File(p.file);
                rq = app.project.renderQueue;
                try {
                    if (rq.rendering) {
                        result = _ahErr("After Effects is already rendering.");
                        rq = null;
                    }
                } catch (eRend) {}
                if (rq) {
                for (i = 1; i <= rq.numItems; i++) {
                    it = rq.item(i);
                    try {
                        if (it.render && _ahRenderToggleable(it)) {
                            it.render = false;
                            saved.push({ item: it, render: true });
                        }
                    } catch (eSkip) {}
                }
                item = rq.items.add(comp);
                item.render = true;
                span = comp.workAreaDuration;
                start = 0;
                if (!(span > 0)) span = comp.duration;
                else start = comp.workAreaStart;
                item.timeSpanStart = start;
                item.timeSpanDuration = span;
                _ahApplyBest(item);
                applied = _ahApplyAlpha(item.outputModule(1), outFile);
                if (!applied.name) {
                    result = _ahErr("No output template with alpha. " + _ahNameList(applied.names || []));
                } else if (applied.sequence) {
                    result = _ahErr("The alpha template is an image sequence, not a movie. " + applied.name);
                } else {
                    app.beginSuppressDialogs();
                    begun = true;
                    app.project.renderQueue.render();
                    app.endSuppressDialogs(false);
                    begun = false;
                    if (_ahStatus(item) !== "done") {
                        result = _ahErr("Render stopped (" + _ahStatus(item) + ").");
                    } else if (!outFile.exists) {
                        result = _ahErr("Render finished, but the temporary movie is missing.");
                    } else {
                        result = _ahOk({ path: outFile.fsName, template: applied.name });
                    }
                }
                }
            }
        }
    } catch (e) {
        if (begun) {
            try { app.endSuppressDialogs(false); } catch (e2) {}
        }
        result = _ahErr(e.toString());
    }
    _ahRestoreQueue(saved, item);
    return result || _ahErr("Render did not start.");
}
