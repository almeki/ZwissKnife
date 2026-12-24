(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var tab = "fav";
    var pathArmed = false;
    var pathHead = 8;
    var favs = [];
    var favDirty = false;
    var STORE = "sk-create-object";
    var FAVS = "sk-create-object-favs";
    var MINE_KEY = "zwissKnife.myShapes";
    var PREFS = 2;

    var ITEMS = {
        rect: ["Square", "Square Rounded", "Squircle", "Circle", "Rectangle", "Rectangle Rounded", "Capsule", "Semi Circle"],
        poly: ["Triangle", "Right Triangle", "Diamond", "Trapezoid", "Pentagon", "Hexagon", "Heptagon", "Octagon"],
        star: ["Tri-Star", "Cross Star", "Sparkle", "Compass", "Rounded Star", "Classic Star", "Eight-Point Star", "Sunburst"],
        line: ["Horizontal Line", "Vertical Line", "Diagonal Line", "Arc", "Plus", "Cross", "Perpendicular", "Elbow"],
        arrow: ["Arrow 1", "Arrow 2", "Arrow 3", "Arrow 4", "Arrow 5", "Arrow 6", "Arrow 7", "Arrow 8", "Arrow 9", "Arrow 10", "Arrow 11", "Arrow 12"]
    };

    var FLIP = { "Diagonal Line": 1, Arc: 1, Perpendicular: 1, Elbow: 1 };

    function closeWindow() {
        var cs = window.CSInterface ? new CSInterface() : null;
        try { if (cs && cs.closeExtension) cs.closeExtension(); } catch (eClose) {}
        try { window.close(); } catch (eWin) {}
    }

    function hexRgb(hex) {
        var h = String(hex || "").replace("#", "");
        if (h.length !== 6) return [0.9, 0.2, 0.2];
        return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
    }

    function evalHost(fn, payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/objects.jsx");';
        if (payload) return W.evalAE(load + fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")");
        return W.evalAE(load + fn + "()");
    }

    function extraLibrary() {
        var cs = window.CSInterface ? new CSInterface() : null;
        try { return String(cs.getSystemPath("extension") || "") + "/library"; } catch (eLib) { return ""; }
    }

    function hasFiles(e) {
        var types = e.dataTransfer && e.dataTransfer.types;
        var i;
        if (!types) return false;
        for (i = 0; i < types.length; i++) if (types[i] === "Files") return true;
        return false;
    }

    function setDrop(on) {
        document.body.classList.toggle("is-drop", !!on);
    }

    function importDropped(files) {
        var paths = [];
        var texts = [];
        var pending = 0;
        var i, file;

        function finish() {
            if (pending) return;
            if (!paths.length && !texts.length) {
                W.status("objStatus", "Drop ZwissKnife shape JSON files", "err");
                return;
            }
            if (busy) return;
            busy = true;
            setTab("mine");
            W.status("objStatus", "Adding…");
            evalHost("swissObjectImportShapes", { paths: paths, texts: texts }).then(function (res) {
                busy = false;
                if (!res || !res.ok) {
                    W.status("objStatus", (res && res.error) || "Could not add", "err");
                    return;
                }
                W.status("objStatus", res.message || "Added", "ok");
                renderGrid();
            });
        }

        for (i = 0; i < files.length; i++) {
            file = files[i];
            if (file.path) {
                paths.push(file.path);
                continue;
            }
            pending++;
            (function (dropped) {
                var reader = new FileReader();
                reader.onload = function () {
                    texts.push({ name: dropped.name, text: String(reader.result || "") });
                    pending--;
                    finish();
                };
                reader.onerror = function () {
                    pending--;
                    finish();
                };
                reader.readAsText(dropped);
            })(file);
        }
        finish();
    }

    var ICONS = {
        rect: "shape",
        poly: "poly",
        star: "star",
        line: "line",
        arrow: "arrow"
    };

    function iconSrc(kind, index) {
        var n = index + 1;
        return "./img/objects/sk-" + ICONS[kind] + "-" + (n < 10 ? "0" : "") + n + ".png";
    }

    function favEntry(item) {
        var parts;
        if (!item) return null;
        if (typeof item === "string") {
            parts = item.split(":");
            return { kind: parts[0], index: parseInt(parts[1], 10) || 0, settings: null };
        }
        if (!item.kind) return null;
        return { kind: item.kind, index: parseInt(item.index, 10) || 0, settings: item.settings || null };
    }

    function favIndex(kind, index) {
        var i, entry;
        for (i = 0; i < favs.length; i++) {
            entry = favEntry(favs[i]);
            if (entry && entry.kind === kind && entry.index === index) return i;
        }
        return -1;
    }

    function isFav(kind, index) {
        return favIndex(kind, index) >= 0;
    }

    function currentSettings() {
        return {
            size: W.val("objSize"),
            fit: W.checked("objFit"),
            fill: W.checked("objFill"),
            stroke: W.checked("objStroke"),
            fillColor: W.val("objFillColor"),
            strokeColor: W.val("objStrokeColor"),
            strokeWidth: W.val("objStrokeWidth"),
            lineColor: W.val("objLineColor"),
            lineWidth: W.val("objLineWidth"),
            round: W.checked("objRound"),
            arrowColor: W.val("objArrowColor")
        };
    }

    function colorText(value) {
        return String(value || "").toUpperCase();
    }

    function settingsTitle(kind, name, settings) {
        var bits = [name];
        if (!settings) return name;
        bits.push(settings.size || "300");
        if (kind === "rect" || kind === "poly" || kind === "star") {
            if (settings.fit) bits.push("Fit");
            bits.push(settings.fill ? colorText(settings.fillColor) : "No fill");
            if (settings.stroke) bits.push(settings.strokeWidth);
        } else if (kind === "line") {
            if (settings.fit) bits.push("Fit");
            bits.push(colorText(settings.lineColor) + " " + settings.lineWidth);
            if (settings.round) bits.push("Round");
        } else if (kind === "arrow") {
            bits.push(colorText(settings.arrowColor));
        }
        return bits.join(" · ");
    }

    function tipText(kind, name, settings) {
        var text = settings ? settingsTitle(kind, name, settings) : name;
        if (FLIP[name]) text += " · flip";
        return text;
    }

    var tipWait = null;

    function hideTip() {
        var tip = W.$("objTip");
        if (tipWait) clearTimeout(tipWait);
        tipWait = null;
        if (tip) tip.hidden = true;
    }

    function placeTip(btn) {
        var tip = W.$("objTip");
        var text = btn && btn.getAttribute("data-tip");
        var rect, x, y;
        if (!tip || !text || !document.body.contains(btn)) return;
        tip.textContent = text;
        tip.hidden = false;
        rect = btn.getBoundingClientRect();
        x = rect.left + (rect.width - tip.offsetWidth) / 2;
        y = rect.top - tip.offsetHeight - 6;
        if (y < 6) y = rect.bottom + 6;
        if (x < 6) x = 6;
        if (x + tip.offsetWidth > window.innerWidth - 6) x = window.innerWidth - 6 - tip.offsetWidth;
        tip.style.left = Math.round(x) + "px";
        tip.style.top = Math.round(y) + "px";
    }

    function queueTip(btn) {
        hideTip();
        if (!btn || !btn.getAttribute("data-tip")) return;
        tipWait = setTimeout(function () { placeTip(btn); }, 700);
    }

    function normalizeFavs(raw) {
        var next = [];
        var i, entry;
        if (!raw || typeof raw.length !== "number") raw = [];
        for (i = 0; i < raw.length; i++) {
            entry = favEntry(raw[i]);
            if (entry && ITEMS[entry.kind]) next.push(entry);
        }
        return next;
    }

    function saveFavs() {
        favDirty = true;
        try { localStorage.setItem(FAVS, JSON.stringify(favs)); } catch (eSave) {}
        evalHost("swissObjectSaveFavorites", { favorites: favs }).then(function (res) {
            if (!res || !res.ok) W.status("objStatus", (res && res.error) || "Could not save favorites", "err");
        });
    }

    function loadFavs() {
        var raw = [];
        try { raw = JSON.parse(localStorage.getItem(FAVS) || "[]") || []; } catch (eLoad) { raw = []; }
        favs = normalizeFavs(raw);
        evalHost("swissObjectFavorites").then(function (res) {
            if (favDirty) return;
            if (!res || !res.ok) return;
            if (res.missing) {
                if (favs.length) saveFavs();
                return;
            }
            favs = normalizeFavs(res.favorites);
            try { localStorage.setItem(FAVS, JSON.stringify(favs)); } catch (eMem) {}
            renderGrid();
        });
    }

    function toggleFav(kind, index) {
        var at = favIndex(kind, index);
        if (at >= 0) favs.splice(at, 1);
        else favs.push({ kind: kind, index: index, settings: currentSettings() });
        saveFavs();
        renderGrid();
    }

    function optionKind() {
        if (tab === "fav" || tab === "mine") return "";
        return tab;
    }

    function syncOptions() {
        var kind = optionKind();
        var shape = kind === "rect" || kind === "poly" || kind === "star";
        W.$("objFillRow").hidden = !shape;
        W.$("objStrokeRow").hidden = !shape;
        W.$("objFitWrap").hidden = kind === "arrow" || kind === "";
        W.$("objLineRow").hidden = kind !== "line";
        W.$("objRoundWrap").hidden = kind !== "line";
        W.$("objArrowRow").hidden = kind !== "arrow";
        W.$("objSizeRow").hidden = kind === "";
        W.$("objMine").hidden = tab !== "mine";
        W.$("objPathBox").hidden = tab !== "path";
        W.$("objOptions").hidden = tab === "fav" || tab === "mine" || tab === "path";
        if (tab !== "mine") W.$("objPick").hidden = true;
    }

    function cellHtml(kind, index, name, settings) {
        var on = isFav(kind, index);
        var saved = settings;
        var at;
        if (!saved && on) {
            at = favIndex(kind, index);
            saved = at >= 0 ? favEntry(favs[at]).settings : null;
        }
        return '<span class="object-cell">' +
            '<button type="button" class="object-icon" data-kind="' + kind + '" data-name="' + name + '" data-index="' + index + '" data-tip="' + tipText(kind, name, saved).replace(/"/g, "&quot;") + '">' +
            '<img src="' + iconSrc(kind, index) + '" alt="" /></button>' +
            '<button type="button" class="object-star' + (on ? " is-on" : "") + '" data-fav-kind="' + kind + '" data-fav-index="' + index + '" data-tip="' + (on ? "Remove" : "Add") + '">' + (on ? "★" : "☆") + "</button>" +
            "</span>";
    }

    function escapeTip(text) {
        return String(text || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    }

    function cacheMine(shapes) {
        try { localStorage.setItem(MINE_KEY, JSON.stringify(shapes || [])); } catch (eCache) {}
    }

    function loadMineCache() {
        try { return JSON.parse(localStorage.getItem(MINE_KEY) || "[]") || []; } catch (eLoad) { return []; }
    }

    function renderSaved(shapes) {
        var grid = W.$("objGrid");
        var html = "";
        var i, shape, preview;
        grid.className = "object-grid";
        if (!shapes || !shapes.length) {
            grid.innerHTML = '<div class="object-empty">No saved shapes yet<span class="object-empty-hint">Drop JSON here, or copy files into the library folder</span></div>';
            return;
        }
        for (i = 0; i < shapes.length; i++) {
            shape = shapes[i];
            preview = shape.preview && String(shape.preview).indexOf("<svg") === 0 ? shape.preview : "";
            html += '<span class="object-cell">' +
                '<button type="button" class="object-icon" data-saved="' + shape.id + '" data-tip="' + escapeTip(shape.name || "Shape") + '">' +
                (preview || '<span class="object-saved-name">' + escapeTip((shape.name || "?").charAt(0)) + "</span>") +
                "</button>" +
                '<button type="button" class="object-star object-drop" data-drop="' + shape.id + '" data-tip="Remove">×</button>' +
                "</span>";
        }
        grid.innerHTML = html;
    }

    function renderGrid() {
        var grid = W.$("objGrid");
        var html = "";
        var i, parts, kind, index, name;
        grid.hidden = false;
        if (tab === "mine") {
            grid.className = "object-grid";
            renderSaved(loadMineCache());
            evalHost("swissObjectSavedShapes", { extra: extraLibrary() }).then(function (res) {
                var shapes;
                if (tab !== "mine") return;
                shapes = (res && res.ok && res.shapes) ? res.shapes : loadMineCache();
                cacheMine(shapes);
                renderSaved(shapes);
            });
            return;
        }
        grid.className = "object-grid";
        if (tab === "fav") {
            if (!favs.length) {
                grid.innerHTML = '<div class="object-empty">Star a shape to keep it here</div>';
                return;
            }
            for (i = 0; i < favs.length; i++) {
                parts = favEntry(favs[i]);
                if (!parts) continue;
                kind = parts.kind;
                index = parts.index;
                if (!ITEMS[kind] || !ITEMS[kind][index]) continue;
                html += cellHtml(kind, index, ITEMS[kind][index], parts.settings);
            }
            grid.innerHTML = html || '<div class="object-empty">Star a shape to keep it here</div>';
            return;
        }
        if (tab === "path") {
            grid.className = "object-grid";
            for (i = 0; i < ITEMS.arrow.length; i++) {
                html += '<span class="object-cell">' +
                    '<button type="button" class="object-icon' + (i === pathHead ? " is-pick" : "") + '" data-kind="arrow" data-name="' + ITEMS.arrow[i] + '" data-index="' + i + '" data-tip="' + ITEMS.arrow[i] + '">' +
                    '<img src="' + iconSrc("arrow", i) + '" alt="" /></button></span>';
            }
            grid.innerHTML = html;
            return;
        }
        grid.hidden = false;
        for (i = 0; i < ITEMS[tab].length; i++) html += cellHtml(tab, i, ITEMS[tab][i]);
        grid.innerHTML = html;
    }

    function setTab(next) {
        var buttons, i;
        if (next !== "fav" && next !== "mine" && next !== "path" && !ITEMS[next]) next = "rect";
        tab = next;
        buttons = W.$("objTabs").querySelectorAll("[data-tab]");
        for (i = 0; i < buttons.length; i++) buttons[i].className = "object-tab" + (buttons[i].getAttribute("data-tab") === tab ? " is-on" : "");
        syncOptions();
        renderGrid();
    }

    function savePrefs() {
        var data = {
            prefs: PREFS,
            tab: tab,
            size: W.val("objSize"),
            fit: W.checked("objFit"),
            fill: W.checked("objFill"),
            stroke: W.checked("objStroke"),
            fillColor: W.val("objFillColor"),
            strokeColor: W.val("objStrokeColor"),
            strokeWidth: W.val("objStrokeWidth"),
            lineColor: W.val("objLineColor"),
            lineWidth: W.val("objLineWidth"),
            round: W.checked("objRound"),
            arrowColor: W.val("objArrowColor"),
            endArrow: W.checked("objEndArrow"),
            precomp: W.checked("objPrecomp"),
            pathHead: pathHead,
            close: W.checked("objClose")
        };
        try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (eSave) {}
        evalHost("swissObjectSavePrefs", { prefs: data });
    }

    function applyPrefs(data) {
        if (!data) return;
        if (data.size) W.$("objSize").value = data.size;
        W.$("objFit").checked = !!data.fit;
        if (typeof data.fill === "boolean") W.$("objFill").checked = data.fill;
        if (typeof data.stroke === "boolean") W.$("objStroke").checked = data.stroke;
        if (data.fillColor) W.$("objFillColor").value = data.fillColor;
        if (data.strokeColor) W.$("objStrokeColor").value = data.strokeColor;
        if (data.strokeWidth) W.$("objStrokeWidth").value = data.strokeWidth;
        if (data.lineColor) W.$("objLineColor").value = data.lineColor;
        if (data.lineWidth) W.$("objLineWidth").value = data.lineWidth;
        if (typeof data.round === "boolean") W.$("objRound").checked = data.round;
        if (data.arrowColor) W.$("objArrowColor").value = data.arrowColor;
        W.$("objEndArrow").checked = !!data.endArrow;
        W.$("objPrecomp").checked = !!data.precomp;
        if (typeof data.pathHead === "number") pathHead = Math.max(0, Math.min(11, data.pathHead));
        if (data.prefs === PREFS && typeof data.close === "boolean") W.$("objClose").checked = data.close;
        else if (data.prefs !== PREFS) W.$("objClose").checked = false;
        if (data.tab) tab = data.tab;
    }

    function loadPrefs() {
        var data = null;
        try { data = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (eLoad) { data = null; }
        applyPrefs(data);
        evalHost("swissObjectLoadPrefs").then(function (res) {
            if (!res || !res.ok || res.missing || !res.prefs) return;
            applyPrefs(res.prefs);
            try { localStorage.setItem(STORE, JSON.stringify(res.prefs)); } catch (eMem) {}
            if (res.prefs.tab) setTab(res.prefs.tab);
        });
    }

    function numSetting(value, fallback) {
        var n = parseFloat(value);
        return isNaN(n) ? fallback : n;
    }

    function payload(kind, name, index, flip, settings) {
        var src = settings || currentSettings();
        var spec = {
            kind: kind,
            name: name,
            index: index,
            size: numSetting(src.size, 300),
            fit: !!src.fit,
            fill: !!src.fill,
            stroke: !!src.stroke,
            fillColor: hexRgb(kind === "arrow" ? src.arrowColor : src.fillColor),
            strokeColor: hexRgb(kind === "line" ? src.lineColor : src.strokeColor),
            strokeWidth: numSetting(kind === "line" ? src.lineWidth : src.strokeWidth, 10),
            round: !!src.round,
            flip: !!flip,
            usePath: kind === "arrow" && pathArmed
        };
        if (kind === "line") {
            spec.stroke = true;
            spec.fill = false;
        }
        return spec;
    }

    function create(kind, name, index, flip, settings) {
        if (busy) return;
        busy = true;
        savePrefs();
        W.status("objStatus", "Creating…");
        evalHost("swissCreateObject", payload(kind, name, index, flip, settings)).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Create failed", "err");
                return;
            }
            pathArmed = false;
            W.$("objPath").textContent = "Apply Path";
            W.status("objStatus", res.message || "Done", "ok");
            if (W.checked("objClose")) closeWindow();
        });
    }

    function insertSaved(id) {
        if (busy) return;
        busy = true;
        W.status("objStatus", "Creating…");
        evalHost("swissObjectInsertShape", { id: id }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Create failed", "err");
                return;
            }
            W.status("objStatus", res.message || "Done", "ok");
            if (W.checked("objClose")) closeWindow();
        });
    }

    function saveIndexes(indexes) {
        if (busy) return;
        busy = true;
        evalHost("swissObjectSaveShapes", { indexes: indexes || [] }).then(function (res) {
            busy = false;
            W.$("objPick").hidden = true;
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Could not add", "err");
                return;
            }
            W.status("objStatus", res.message || "Added", "ok");
            renderGrid();
        });
    }

    function nudge(id, dir, big) {
        var input = W.$(id);
        var value = parseFloat(input.value);
        var step = big ? 10 : 1;
        if (isNaN(value)) value = id === "objSize" ? 300 : 10;
        value = Math.max(1, Math.round(value + dir * step));
        input.value = String(value);
        savePrefs();
    }

    W.$("objTabs").addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-tab]") : null;
        if (!btn) return;
        setTab(btn.getAttribute("data-tab"));
        savePrefs();
    });

    W.$("objGrid").addEventListener("click", function (e) {
        var star = e.target && e.target.closest ? e.target.closest("[data-fav-kind]") : null;
        var saved = e.target && e.target.closest ? e.target.closest("[data-saved]") : null;
        var drop = e.target && e.target.closest ? e.target.closest("[data-drop]") : null;
        var btn = e.target && e.target.closest ? e.target.closest("[data-name]") : null;
        if (star) {
            toggleFav(star.getAttribute("data-fav-kind"), parseInt(star.getAttribute("data-fav-index"), 10) || 0);
            return;
        }
        if (drop) {
            evalHost("swissObjectDeleteShape", { id: drop.getAttribute("data-drop") }).then(function () {
                var id = drop.getAttribute("data-drop");
                var next = [];
                var cached = loadMineCache();
                var n;
                for (n = 0; n < cached.length; n++) if (cached[n].id !== id) next.push(cached[n]);
                cacheMine(next);
                renderGrid();
            });
            return;
        }
        if (saved) {
            insertSaved(saved.getAttribute("data-saved"));
            return;
        }
        if (!btn) return;
        if (tab === "path") {
            pathHead = parseInt(btn.getAttribute("data-index"), 10) || 0;
            savePrefs();
            renderGrid();
            evalHost("swissObjectSetPathArrowHead", { head: pathHead }).then(function (res) {
                if (res && res.ok) W.status("objStatus", res.message || "Arrow head updated", "ok");
            });
            return;
        }
        var favAt = tab === "fav" ? favIndex(btn.getAttribute("data-kind"), parseInt(btn.getAttribute("data-index"), 10) || 0) : -1;
        var favSettings = favAt >= 0 ? favEntry(favs[favAt]).settings : null;
        create(btn.getAttribute("data-kind") || tab, btn.getAttribute("data-name"), parseInt(btn.getAttribute("data-index"), 10) || 0, !!(e.metaKey || e.ctrlKey), favSettings);
    });

    document.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-step]") : null;
        if (!btn) return;
        nudge(btn.getAttribute("data-step"), parseInt(btn.getAttribute("data-dir"), 10) || 0, !!(e.shiftKey));
    });

    ["objSize", "objFit", "objFill", "objStroke", "objFillColor", "objStrokeColor", "objStrokeWidth", "objLineColor", "objLineWidth", "objRound", "objArrowColor", "objEndArrow", "objPrecomp", "objClose"].forEach(function (id) {
        var el = W.$(id);
        if (!el) return;
        el.addEventListener("change", savePrefs);
    });

    W.$("objPath").addEventListener("click", function () {
        if (busy) return;
        busy = true;
        evalHost("swissObjectCapturePath").then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                pathArmed = false;
                W.$("objPath").textContent = "Apply Path";
                W.status("objStatus", (res && res.error) || "Select a shape path", "err");
                return;
            }
            pathArmed = true;
            W.$("objPath").textContent = "Path ready";
            W.status("objStatus", "Click an arrow", "ok");
        });
    });

    W.$("objMakePath").addEventListener("click", function () {
        if (busy) return;
        busy = true;
        savePrefs();
        W.status("objStatus", "Creating…");
        evalHost("swissObjectCreatePathArrow", {
            endArrow: W.checked("objEndArrow"),
            precomp: W.checked("objPrecomp"),
            head: pathHead
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Select a drawn path", "err");
                return;
            }
            W.status("objStatus", res.message || "Done", "ok");
            if (W.checked("objClose")) closeWindow();
        });
    });

    W.$("objUpdatePath").addEventListener("click", function () {
        if (busy) return;
        busy = true;
        W.status("objStatus", "Updating…");
        evalHost("swissObjectUpdatePathArrow", { head: pathHead }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Select a path arrow", "err");
                return;
            }
            W.status("objStatus", res.message || "Done", "ok");
        });
    });

    W.$("objAddSelected").addEventListener("click", function () {
        saveIndexes([]);
    });

    W.$("objLibrary").addEventListener("click", function () {
        evalHost("swissObjectRevealLibrary").then(function (res) {
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Could not open library", "err");
                return;
            }
            W.status("objStatus", res.path || res.message || "Library folder", "ok");
        });
    });

    document.addEventListener("dragenter", function (e) {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDrop(true);
    });
    document.addEventListener("dragover", function (e) {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDrop(true);
    });
    document.addEventListener("dragleave", function (e) {
        if (e.relatedTarget && document.body.contains(e.relatedTarget)) return;
        setDrop(false);
    });
    document.addEventListener("drop", function (e) {
        var files;
        setDrop(false);
        if (!hasFiles(e)) return;
        e.preventDefault();
        files = e.dataTransfer && e.dataTransfer.files;
        if (!files || !files.length) return;
        importDropped(files);
    });

    W.$("objPickShape").addEventListener("click", function () {
        if (busy) return;
        busy = true;
        evalHost("swissObjectListShapes").then(function (res) {
            var box = W.$("objPick");
            var html = "";
            var i, layers;
            busy = false;
            if (!res || !res.ok) {
                W.status("objStatus", (res && res.error) || "Open a composition", "err");
                return;
            }
            layers = res.layers || [];
            if (!layers.length) {
                W.status("objStatus", "No shape layers in this comp", "err");
                return;
            }
            for (i = 0; i < layers.length; i++) {
                html += '<button type="button" data-pick="' + layers[i].index + '">' + layers[i].name + "</button>";
            }
            box.innerHTML = html;
            box.hidden = false;
        });
    });

    W.$("objPick").addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-pick]") : null;
        if (!btn) return;
        saveIndexes([parseInt(btn.getAttribute("data-pick"), 10)]);
    });

    function tipOwner(node) {
        if (!node || !node.closest) return null;
        return node.closest("[data-tip]");
    }

    document.body.addEventListener("mouseover", function (e) {
        var el = tipOwner(e.target);
        if (el && el === tipOwner(e.relatedTarget)) return;
        queueTip(el);
    });
    document.body.addEventListener("mouseout", function (e) {
        var el = tipOwner(e.target);
        if (!el || tipOwner(e.relatedTarget) === el) return;
        hideTip();
    });
    document.addEventListener("mousedown", hideTip);

    loadFavs();
    loadPrefs();
    setTab(tab);
    W.loadHost();
})();
