/*
 * Tabs that show a panel shipped inside this extension (guests/<folder>).
 * Each panel keeps its own files. Its host script is wrapped so private helpers
 * stay inside that panel and cannot replace ZwissKnife's or another panel's.
 */
(function () {
    var GUESTS = {
        align: { id: "align", bundle: "com.zwissknife.align", extId: "com.zwissknife.align.panel", folder: "Align" },
        slider: { id: "slider", bundle: "com.zwissknife.slider", extId: "com.zwissknife.slider.panel", folder: "Slider" },
        carousel: { id: "carousel", bundle: "com.zwissknife.carousel", extId: "com.zwissknife.carousel.panel", folder: "Carousel" },
        hevc: { id: "hevc", bundle: "com.zwissknife.hevc", extId: "com.zwissknife.hevc.panel", folder: "Alpha HEVC" },
        cards: { id: "cards", bundle: "com.zwissknife.cards", extId: "com.zwissknife.cards.panel", folder: "Cards" },
        filter: { id: "filter", bundle: "com.zwissknife.filter", extId: "com.zwissknife.filter.panel", folder: "Filter" },
        emoji: { id: "emoji", bundle: "com.zwissknife.emoji", extId: "com.zwissknife.emoji.panel", folder: "Emoji" },
        captions: { id: "captions", bundle: "com.zwissknife.captions", extId: "com.zwissknife.captions.panel", folder: "Captions" },
        dup: { id: "dup", bundle: "com.zwissknife.duplicator", extId: "com.zwissknife.duplicator.panel", folder: "Duplicator" },
        sound: { id: "sound", bundle: "com.zwissknife.plugsound", extId: "com.zwissknife.plugsound.panel", folder: "PlugSound" }
    };
    var roots = {};

    function nodeReq() {
        if (window.cep_node && window.cep_node.require) return window.cep_node.require;
        return null;
    }

    function extensionPath() {
        var ext = "";
        try { ext = String(new CSInterface().getSystemPath("extension") || ""); } catch (e) { ext = ""; }
        return ext.replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function guestRoot(spec) {
        var req, path, fs, ext, inside, client;
        if (roots[spec.id]) return roots[spec.id];
        req = nodeReq();
        ext = extensionPath();
        if (!req || !ext) return "";
        path = req("path");
        fs = req("fs");
        inside = path.join(ext, "guests", spec.folder);
        client = path.join(inside, "client", "index.html");
        if (fs.existsSync(client)) {
            roots[spec.id] = inside;
            return inside;
        }
        return "";
    }

    function jsxString(value) {
        return JSON.stringify(String(value || ""));
    }

    function writeBoxedHost(spec, sourcePath) {
        var req = nodeReq();
        var fs, os, path, text, names, re, found, exports, rootSet, body, dir, out;
        if (!req) return "";
        fs = req("fs");
        os = req("os");
        path = req("path");
        text = fs.readFileSync(sourcePath, "utf8");
        if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
        names = [];
        re = /^function\s+([A-Za-z][A-Za-z0-9_]*)\s*\(/gm;
        while ((found = re.exec(text))) {
            if (found[1].charAt(0) !== "_") names.push(found[1]);
        }
        exports = "";
        for (found = 0; found < names.length; found++) {
            exports += "try{if(typeof " + names[found] + "==='function') $.global." + names[found] + "=" + names[found] + ";}catch(eEx){}\n";
        }
        rootSet = "";
        if (/var\s+SLIDER_ROOT\b/.test(text)) rootSet += "try{if(!SLIDER_ROOT) SLIDER_ROOT=" + jsxString(spec.root) + ";}catch(eRoot){}\n";
        if (/var\s+CAROUSEL_ROOT\b/.test(text)) rootSet += "try{if(!CAROUSEL_ROOT) CAROUSEL_ROOT=" + jsxString(spec.root) + ";}catch(eRoot){}\n";
        if (/var\s+EA_ROOT\b/.test(text)) rootSet += "try{if(!EA_ROOT) EA_ROOT=" + jsxString(spec.root) + ";}catch(eRoot){}\n";
        body = "(function(){\n" + text + "\n" + rootSet + exports + "})();\n";
        dir = os.platform() === "win32"
            ? path.join((typeof process !== "undefined" && process.env && process.env.APPDATA) || os.homedir(), "ZwissKnife", "hosts")
            : path.join(os.homedir(), "Library", "Application Support", "ZwissKnife", "hosts");
        if (!fs.existsSync(path.dirname(dir))) fs.mkdirSync(path.dirname(dir));
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
        out = path.join(dir, spec.id + ".jsx");
        fs.writeFileSync(out, body);
        return out.replace(/\\/g, "/");
    }

    function readEvalPath(literal) {
        var text = String(literal || "");
        if (text.charAt(0) === "'" && text.charAt(text.length - 1) === "'") {
            text = '"' + text.slice(1, -1).replace(/"/g, '\\"') + '"';
        }
        try { return JSON.parse(text); } catch (e) { return ""; }
    }

    window.zkSandboxScript = function (script, guestId) {
        var spec = GUESTS[guestId];
        var match, source, root, boxed, call;
        if (!spec) return script;
        match = /\$\.evalFile\s*\(\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\s*\)/.exec(String(script || ""));
        if (!match) return script;
        source = String(readEvalPath(match[1]) || "").replace(/\\/g, "/");
        root = String(spec.root || guestRoot(spec) || "").replace(/\\/g, "/");
        if (!source || !root || (source !== root && source.indexOf(root + "/") !== 0) || !/\.jsx$/i.test(source)) return script;
        spec.root = root;
        try { boxed = writeBoxedHost(spec, source); } catch (eBox) { boxed = ""; }
        if (!boxed) {
            return script.slice(0, match.index) + "(function(){ throw new Error('Could not open this panel separately'); })()" + script.slice(match.index + match[0].length);
        }
        call = "$.evalFile(" + JSON.stringify(boxed) + ")";
        return script.slice(0, match.index) + call + script.slice(match.index + match[0].length);
    };

    function guestStoreDir(id) {
        var req = nodeReq();
        var fs, os, path, base, guests, dir;
        if (!req) return "";
        fs = req("fs");
        os = req("os");
        path = req("path");
        base = os.platform() === "win32"
            ? path.join((typeof process !== "undefined" && process.env && process.env.APPDATA) || os.homedir(), "ZwissKnife")
            : path.join(os.homedir(), "Library", "Application Support", "ZwissKnife");
        guests = path.join(base, "guests");
        dir = path.join(guests, id);
        if (!fs.existsSync(base)) fs.mkdirSync(base);
        if (!fs.existsSync(guests)) fs.mkdirSync(guests);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
        return dir;
    }

    function note(pane, text) {
        var p = document.createElement("p");
        p.className = "guest-note";
        p.textContent = text;
        pane.appendChild(p);
    }

    window.mountGuestPane = function (id) {
        var spec, pane, root, frame;
        spec = GUESTS[id];
        if (!spec) return;
        pane = document.querySelector('.guest-pane[data-tab="' + id + '"]');
        if (!pane || pane.getAttribute("data-ready")) return;
        pane.setAttribute("data-ready", "1");
        if (!window.__adobe_cep__ || !nodeReq()) {
            note(pane, "Open this tab in After Effects.");
            return;
        }
        root = guestRoot(spec);
        if (!root) {
            note(pane, spec.folder + " is missing from this panel.");
            return;
        }
        spec.root = root;
        spec.client = root.replace(/\\/g, "/") + "/client";
        if (spec.ownStore) spec.userData = guestStoreDir(spec.id);
        frame = document.createElement("iframe");
        frame.setAttribute("title", spec.folder);
        frame.src = "guest.html?v=5";
        frame.addEventListener("load", function () {
            var child = frame.contentWindow;
            if (!child || !child.startGuest || child.__guestLive) return;
            child.__guestLive = 1;
            child.cep_node = window.cep_node;
            child.__adobe_cep__ = window.__adobe_cep__;
            child.startGuest({
                id: spec.id,
                extId: spec.extId,
                root: spec.root,
                client: spec.client,
                userData: spec.userData || ""
            });
            pingGuestFrame(frame);
        });
        pane.appendChild(frame);
    };

    function pingGuestFrame(frame) {
        var child;
        if (!frame) return;
        try {
            child = frame.contentWindow;
            if (child) child.postMessage({ op: "align-fit" }, "*");
        } catch (ePing) {}
    }

    window.pingGuestPane = function (id) {
        var pane = document.querySelector('.guest-pane[data-tab="' + id + '"]');
        var n = 0;
        function ping() {
            var frame = pane ? pane.querySelector("iframe") : null;
            pingGuestFrame(frame);
            n += 1;
            if (n < 8) setTimeout(ping, n < 4 ? 80 : 180);
        }
        if (!pane) return;
        ping();
        watchGuestPane(pane);
    };

    function pingVisibleGuests() {
        var panes = document.querySelectorAll(".guest-pane.is-on");
        var i, id;
        for (i = 0; i < panes.length; i++) {
            id = panes[i].getAttribute("data-tab");
            if (id) window.pingGuestPane(id);
        }
    }

    function watchGuestPane(pane) {
        if (!pane || pane.getAttribute("data-fit-watch") || !window.ResizeObserver) return;
        pane.setAttribute("data-fit-watch", "1");
        new ResizeObserver(function () {
            var id = pane.getAttribute("data-tab");
            if (id && pane.classList.contains("is-on")) window.pingGuestPane(id);
        }).observe(pane);
    }

    window.addEventListener("resize", pingVisibleGuests);
    window.addEventListener("pageshow", pingVisibleGuests);
    window.addEventListener("focus", pingVisibleGuests);
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) pingVisibleGuests();
    });
})();
