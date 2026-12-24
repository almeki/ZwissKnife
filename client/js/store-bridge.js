/*
 * Docked tabs are separate CEP panels, and each panel has its own localStorage.
 * This mirrors every key into one file so a torn-off tab keeps the same settings.
 * The main panel publishes the file. A torn-off panel only reads it after that.
 * Each save takes a lock and re-reads the file, so panels saving at the same
 * moment cannot drop each other's keys.
 */
(function () {
    var READY = "zwissKnife.storeReady";
    var req = window.cep_node && window.cep_node.require;
    var fs, path, os, proc, dir, file, lockDir;
    var nativeGet, nativeSet, nativeRemove;
    var cache = null;
    var cacheMtime = -1;

    if (!req) return;
    try {
        fs = req("fs");
        path = req("path");
        os = req("os");
        proc = typeof process !== "undefined" ? process : req("process");
    } catch (eReq) {
        return;
    }

    function panelId() {
        try { return String(window.__adobe_cep__.getExtensionId() || ""); } catch (e) { return ""; }
    }

    function isMain() {
        var id = panelId();
        return !id || id === "com.zwissknife.panel";
    }

    dir = os.platform() === "win32"
        ? path.join((proc.env && proc.env.APPDATA) || os.homedir(), "ZwissKnife")
        : path.join(os.homedir(), "Library", "Application Support", "ZwissKnife");
    file = path.join(dir, "store.json");
    lockDir = file + ".lock";

    function read() {
        var st, text, data, mtime;
        try { st = fs.statSync(file); } catch (eSt) { st = null; }
        mtime = st ? st.mtime.getTime() : 0;
        if (cache && mtime === cacheMtime) return cache;
        if (!st) {
            cache = {};
            cacheMtime = 0;
            return cache;
        }
        try {
            text = fs.readFileSync(file, "utf8");
            data = JSON.parse(text);
        } catch (eParse) {
            try { fs.renameSync(file, file + ".bak"); } catch (eRn) {}
            cache = {};
            cacheMtime = 0;
            return cache;
        }
        if (!data || typeof data !== "object" || typeof data.length === "number") data = {};
        if (migrateKeys(data)) {
            try { write(data); } catch (eMig) {}
        }
        cache = data;
        try { cacheMtime = fs.statSync(file).mtime.getTime(); } catch (eMt) { cacheMtime = mtime; }
        return cache;
    }

    function nextStoreKey(key) {
        var exact = {
            "noodle.v1": "spring.v1",
            "kangaroo.v1": "tween.v1"
        };
        var rest;
        if (exact[key]) return exact[key];
        if (key.indexOf("zwissknife.guest.taxon.") === 0) return "zwissknife.guest.filter." + key.substring(23);
        return key;
    }

    function migrateKeys(data) {
        var keys = Object.keys(data);
        var i, key, next, changed = false;
        for (i = 0; i < keys.length; i++) {
            key = keys[i];
            next = nextStoreKey(key);
            if (next === key) continue;
            if (!Object.prototype.hasOwnProperty.call(data, next)) data[next] = data[key];
            delete data[key];
            changed = true;
        }
        return changed;
    }

    function readFresh() {
        cache = null;
        cacheMtime = -1;
        return read();
    }

    function write(data) {
        var tmp = file + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(data));
        fs.renameSync(tmp, file);
        cache = data;
        try { cacheMtime = fs.statSync(file).mtime.getTime(); } catch (eSt) { cacheMtime = -1; }
    }

    function ready(data) {
        return data[READY] === "1";
    }

    function sleepSync(ms) {
        var end = Date.now() + ms;
        while (Date.now() < end) {}
    }

    function withLock(fn) {
        var locked = false;
        var attempt, st;
        for (attempt = 0; attempt < 40 && !locked; attempt++) {
            try {
                fs.mkdirSync(lockDir);
                locked = true;
            } catch (eLock) {
                try {
                    st = fs.statSync(lockDir);
                    if (Date.now() - st.mtime.getTime() > 3000) fs.rmdirSync(lockDir);
                } catch (eStale) {}
                sleepSync(25);
            }
        }
        try {
            fn();
        } finally {
            if (locked) {
                try { fs.rmdirSync(lockDir); } catch (eUnlock) {}
            }
        }
    }

    try {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
    } catch (eDir) {
        return;
    }

    nativeGet = localStorage.getItem.bind(localStorage);
    nativeSet = localStorage.setItem.bind(localStorage);
    nativeRemove = localStorage.removeItem.bind(localStorage);

    // mutator(currentString|null) returns the next string, null to delete,
    // or undefined to leave the key untouched.
    window.zkStoreUpdate = function (key, mutator) {
        var next;
        var skipped = true;
        try {
            withLock(function () {
                var data, cur;
                data = readFresh();
                if (!ready(data) && !isMain()) return;
                cur = Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
                next = mutator(cur);
                if (typeof next === "undefined") return;
                skipped = false;
                if (next == null) delete data[key];
                else data[String(key)] = String(next);
                if (isMain()) data[READY] = "1";
                write(data);
            });
        } catch (eUp) {
            return;
        }
        if (skipped) return;
        try {
            if (next == null) nativeRemove(key);
            else nativeSet(key, String(next));
        } catch (eNative) {}
    };

    function hook(name, fn) {
        try {
            localStorage[name] = fn;
            return localStorage[name] === fn;
        } catch (eSet) {}
        try {
            Object.defineProperty(localStorage, name, { configurable: true, value: fn });
            return localStorage[name] === fn;
        } catch (eDef) {}
        return false;
    }

    var hooked = hook("getItem", function (key) {
        try {
            var data = read();
            if (ready(data) && Object.prototype.hasOwnProperty.call(data, key)) return data[key];
        } catch (eRead) {}
        return nativeGet(key);
    }) && hook("setItem", function (key, value) {
        value = String(value);
        try { nativeSet(key, value); } catch (eNative) {}
        try {
            withLock(function () {
                var data = readFresh();
                if (!ready(data) && !isMain()) return;
                data[String(key)] = value;
                if (isMain()) data[READY] = "1";
                write(data);
            });
        } catch (eWrite) {}
    }) && hook("removeItem", function (key) {
        try { nativeRemove(key); } catch (eNative) {}
        try {
            withLock(function () {
                var data = readFresh();
                if (!ready(data) && !isMain()) return;
                delete data[key];
                write(data);
            });
        } catch (eWrite) {}
    });

    if (!hooked) {
        try { localStorage.getItem = nativeGet; } catch (eBack) {}
        try { localStorage.setItem = nativeSet; } catch (eBack2) {}
        try { localStorage.removeItem = nativeRemove; } catch (eBack3) {}
    }

    try {
        if (isMain()) {
            withLock(function () {
                var data = readFresh();
                var i, key, changed = false;
                for (i = 0; i < localStorage.length; i++) {
                    key = localStorage.key(i);
                    if (!key || key === READY) continue;
                    if (!Object.prototype.hasOwnProperty.call(data, key)) {
                        data[key] = nativeGet(key);
                        changed = true;
                    }
                }
                if (data[READY] !== "1") {
                    data[READY] = "1";
                    changed = true;
                }
                if (changed) write(data);
            });
        }
    } catch (eMove) {}

})();
