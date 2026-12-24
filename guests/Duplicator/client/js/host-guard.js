/*
 * Every panel shares one ExtendScript engine in After Effects, so another script can drop or
 * replace this panel's host functions. When a call fails and the panel's probe function is gone,
 * reload the host script and run the call once more. A failure while the probe is still there is
 * a real error inside the call and is passed through untouched, so nothing runs twice.
 *
 * <script src="./js/host-guard.js" data-probe="cardsPing" data-host="host/index.jsx"></script>
 */
(function () {
    if (typeof CSInterface === "undefined" || CSInterface.prototype.__hostGuard) return;

    var tag = document.currentScript;
    var probe = (tag && tag.getAttribute("data-probe")) || "";
    var hostRel = (tag && tag.getAttribute("data-host")) || "host/index.jsx";
    if (!/^[A-Za-z_$][\w$]*$/.test(probe)) return;

    var proto = CSInterface.prototype;
    var raw = proto.evalScript;
    proto.__hostGuard = true;

    function hostPath(cs) {
        var ext = "";
        try { ext = String(cs.getSystemPath("extension") || ""); } catch (e) { ext = ""; }
        ext = ext.replace(/\\/g, "/").replace(/\/+$/, "");
        return ext ? ext + "/" + hostRel : "";
    }

    /* AE 2026 answers a script error with an empty string; older hosts said "EvalScript error". */
    function failed(res) {
        var s = String(res == null ? "" : res);
        return s === "" || /^EvalScript error/i.test(s);
    }

    proto.evalScript = function (script, callback) {
        var self = this;
        var done = typeof callback === "function" ? callback : function () {};
        if (/\$\.evalFile\s*\(/.test(String(script))) return raw.call(self, script, callback);
        raw.call(self, script, function (res) {
            if (!failed(res)) return done(res);
            raw.call(self, "typeof " + probe, function (kind) {
                var path = hostPath(self);
                if (kind === "function" || !path) return done(res);
                raw.call(self, "try { $.evalFile(" + JSON.stringify(path) + "); 'ok' } catch (e) { 'err' }", function () {
                    raw.call(self, script, done);
                });
            });
        });
    };
})();
