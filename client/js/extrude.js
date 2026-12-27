/* Extrude button: apply the ZK Extrude effect to the selected layer. */
(function () {
    "use strict";

    var cs = window.CSInterface ? new CSInterface() : null;
    var busy = false;

    /* macOS auto-install of the native ZK Extrude plug-in.
       A .zxp install only unpacks the CEP panel, so the bundled
       native/ZKExtrude.plugin is copied into MediaCore here. */
    var zkJustInstalled = false;
    var ZK_RESTART_MSG = "ZK Extrude installed. Restart After Effects once to activate it.";

    function $(id) { return document.getElementById(id); }

    function status(text, kind) {
        var foot = $("sizeStatus");
        if (!foot) return;
        foot.textContent = text || "";
        foot.className = "status" + (kind ? " " + kind : "");
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            if (!cs || !cs.evalScript) {
                resolve({ ok: false, error: "Not connected" });
                return;
            }
            cs.evalScript(script, function (res) {
                var out;
                try { out = JSON.parse(res); }
                catch (e) { out = { ok: false, error: String(res || "Bad response from AE") }; }
                resolve(out);
            });
        });
    }

    function extensionPath() {
        var ext = "";
        try { ext = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { ext = ""; }
        return String(ext || "").replace(/\\/g, "/").replace(/\/+$/, "");
    }

    function loadExtrude() {
        var ext = extensionPath();
        return ext ? ('$.evalFile("' + ext.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/extrude.jsx");') : "";
    }

    function nodeRequire(name) {
        try {
            if (typeof require === "function") return require(name);
        } catch (e) {}
        try {
            if (window.cep_node && typeof window.cep_node.require === "function") return window.cep_node.require(name);
        } catch (e2) {}
        return null;
    }

    function isMacNode() {
        try {
            var proc = null;
            try { if (typeof process !== "undefined") proc = process; } catch (e) {}
            if (!proc) proc = nodeRequire("process");
            return !!(proc && proc.platform === "darwin");
        } catch (e2) {
            return false;
        }
    }

    function zkRemoveTree(fs, p) {
        var st;
        try { st = fs.lstatSync(p); } catch (e) { return; }
        if (st.isDirectory() && !st.isSymbolicLink()) {
            var names = fs.readdirSync(p);
            for (var i = 0; i < names.length; i++) zkRemoveTree(fs, p + "/" + names[i]);
            fs.rmdirSync(p);
        } else {
            fs.unlinkSync(p);
        }
    }

    function zkCopyTree(fs, src, dst) {
        var st = fs.lstatSync(src);
        if (st.isSymbolicLink()) {
            try { fs.unlinkSync(dst); } catch (eUn) {}
            fs.symlinkSync(fs.readlinkSync(src), dst);
            return;
        }
        if (st.isDirectory()) {
            try { fs.mkdirSync(dst); } catch (eMk) {
                if (!fs.statSync(dst).isDirectory()) throw eMk;
            }
            var names = fs.readdirSync(src);
            for (var i = 0; i < names.length; i++) zkCopyTree(fs, src + "/" + names[i], dst + "/" + names[i]);
        } else {
            fs.writeFileSync(dst, fs.readFileSync(src));
        }
        try { fs.chmodSync(dst, st.mode & 511); } catch (eCh) {}
        try { fs.utimesSync(dst, st.atime, st.mtime); } catch (eUt) {}
    }

    function zkBinaryInfo(fs, pluginDir) {
        try {
            var st = fs.statSync(pluginDir + "/Contents/MacOS/ZKExtrude");
            if (!st.isFile()) return null;
            return { size: st.size, mtime: Math.round(st.mtime.getTime() / 1000) };
        } catch (e) {
            return null;
        }
    }

    function zkPluginDir() {
        var fs = nodeRequire("fs");
        var proc = null;
        try { if (typeof process !== "undefined") proc = process; } catch (e) {}
        if (!proc) proc = nodeRequire("process");
        var home = proc && proc.env ? String(proc.env.HOME || "") : "";
        if (!fs || !home) return "";
        return home.replace(/\/+$/, "") + "/Library/Application Support/Adobe/Common/Plug-ins/7.0/MediaCore";
    }

    function zkPluginOnDisk() {
        try {
            if (!isMacNode()) return false;
            var fs = nodeRequire("fs");
            var dir = zkPluginDir();
            return !!(fs && dir && zkBinaryInfo(fs, dir + "/ZKExtrude.plugin"));
        } catch (e) {
            return false;
        }
    }

    /* Returns true when the bundled plug-in is present in MediaCore afterwards. */
    function ensureZkExtrudeInstalled() {
        try {
            if (!isMacNode()) return false;
            var fs = nodeRequire("fs");
            var cp = nodeRequire("child_process");
            var ext = extensionPath();
            var dir = zkPluginDir();
            if (!fs || !ext || !dir) return false;

            var src = ext + "/native/ZKExtrude.plugin";
            var dst = dir + "/ZKExtrude.plugin";
            var srcInfo = zkBinaryInfo(fs, src);
            if (!srcInfo) return !!zkBinaryInfo(fs, dst);

            var dstInfo = zkBinaryInfo(fs, dst);
            var stale = ["ZwissKnifeExtrude.plugin", "ExtrudeMatch.plugin"];
            var i;
            if (dstInfo && dstInfo.size === srcInfo.size && dstInfo.mtime === srcInfo.mtime) {
                for (i = 0; i < stale.length; i++) {
                    try { zkRemoveTree(fs, dir + "/" + stale[i]); } catch (eStale) {}
                }
                return true;
            }

            try { fs.mkdirSync(dir, { recursive: true }); } catch (eMk) {}
            for (i = 0; i < stale.length; i++) {
                try { zkRemoveTree(fs, dir + "/" + stale[i]); } catch (eOld) {}
            }
            var tmp = dir + "/.ZKExtrude.plugin.installing";
            zkRemoveTree(fs, tmp);
            zkCopyTree(fs, src, tmp);
            zkRemoveTree(fs, dst);
            fs.renameSync(tmp, dst);
            if (cp && cp.execFileSync) {
                try { cp.execFileSync("/usr/bin/xattr", ["-dr", "com.apple.quarantine", dst], { stdio: "ignore" }); } catch (eXa) {}
            }
            if (zkBinaryInfo(fs, dst)) {
                zkJustInstalled = true;
                return true;
            }
            return false;
        } catch (e) {
            return false;
        }
    }

    function zkMissingEffect(res) {
        var err = String((res && res.error) || "");
        return /not installed|not found|could not be found|is missing/i.test(err);
    }

    function run() {
        if (busy) return;
        busy = true;
        status("Working\u2026");
        var onDisk = false;
        try {
            ensureZkExtrudeInstalled();
            onDisk = zkPluginOnDisk();
        } catch (eInst) {}
        evalAE(loadExtrude() + "swissExtrude()").then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                if (zkMissingEffect(res) && (zkJustInstalled || onDisk)) {
                    status(ZK_RESTART_MSG, "err");
                    return;
                }
                status((res && res.error) || "Failed", "err");
                return;
            }
            status(res.message || "Done", "ok");
        });
    }

    function bind() {
        var btn = $("extrudeApply");
        if (!btn) return;
        btn.addEventListener("click", run);
    }

    try { ensureZkExtrudeInstalled(); } catch (eLoad) {}
    bind();
})();
