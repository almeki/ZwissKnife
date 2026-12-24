(function () {
    var STORE = "zwissknife.rail.v1";
    var cs = new CSInterface();
    var pane = document.getElementById("tabRail");

    var rootName = document.getElementById("rootName");
    var rootSub = document.getElementById("rootSub");
    var countAuto = document.getElementById("countAuto");
    var countInput = document.getElementById("countInput");
    var countMinus = document.getElementById("countMinus");
    var countPlus = document.getElementById("countPlus");
    var pathBtn = document.getElementById("pathBtn");
    var attachBtn = document.getElementById("attachBtn");
    var detachBtn = document.getElementById("detachBtn");
    var statusEl = document.getElementById("sizeStatus");
    var reloadBtn = { disabled: false };
    var statusDot = { className: "", title: "" };

    var state = { source: "curve" };
    var busy = false;
    var count = 0;
    var autoCount = 0;
    var seen = { points: 0, riders: 0 };
    var MAX_COUNT = 500;

    var sourceBtns = pane.querySelectorAll("#sourceRow button");

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function setConnected(on) {
        statusDot.className = "dot" + (on ? " ok" : "");
        statusDot.title = on ? "Connected" : "Not connected";
    }

    function markActive(btns, attr, value) {
        for (var i = 0; i < btns.length; i++) {
            btns[i].classList.toggle("active", btns[i].getAttribute(attr) === value);
        }
    }

    function sync() {
        markActive(sourceBtns, "data-source", state.source);
        syncCount();
    }

    function syncCount() {
        autoCount = seen.riders;
        countAuto.classList.toggle("active", count === 0);
        if (document.activeElement === countInput) return;
        if (count === 0) {
            countInput.value = autoCount > 0 ? autoCount : "";
            countInput.placeholder = "auto";
            countInput.classList.add("auto");
        } else {
            countInput.value = count;
            countInput.classList.remove("auto");
        }
    }

    function setCount(n) {
        n = parseInt(n, 10);
        if (isNaN(n) || n < 1) n = 0;
        if (n > MAX_COUNT) n = MAX_COUNT;
        count = n;
        syncCount();
    }

    function stepCount(delta) {
        var from = count > 0 ? count : (autoCount > 0 ? autoCount : 1);
        setCount(Math.max(1, from + delta));
    }

    function save() {
        try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
    }

    function load() {
        try {
            var raw = localStorage.getItem(STORE);
            if (!raw) return;
            var saved = JSON.parse(raw);
            if (saved.source === "points" || saved.source === "curve") state.source = saved.source;
        } catch (e) {}
    }

    function bindRow(btns, attr, apply) {
        for (var i = 0; i < btns.length; i++) {
            btns[i].addEventListener("click", function () {
                apply(this.getAttribute(attr));
                sync();
                save();
            });
        }
    }

    function esString(s) {
        return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    }

    function hostCall(script, done) {
        cs.evalScript(script, function (res) {
            if (res && String(res).indexOf("EvalScript error") === 0) {
                var ext = "";
                try { ext = cs.getSystemPath("extension"); } catch (ePath) { ext = ""; }
                ext = String(ext || "").replace(/\\/g, "/");
                if (!ext) {
                    done(res);
                    return;
                }
                cs.evalScript('$.evalFile("' + esString(ext + "/host/index.jsx") + '")', function () {
                    cs.evalScript(script, done);
                });
                return;
            }
            done(res);
        });
    }

    function showResult(res) {
        res = String(res || "");
        var answered = /^(ok|err|ask)\|/.test(res);
        setConnected(answered);
        if (res.indexOf("ok|") === 0) setStatus(res.slice(3), "ok");
        else if (res.indexOf("err|") === 0 || res.indexOf("ask|") === 0) setStatus(res.slice(4), "err");
        else if (res.indexOf("EvalScript error") === 0) setStatus("After Effects did not answer. Reload the panel.", "err");
        else setStatus(res || "No response from After Effects.", "err");
        return res;
    }

    function setBusy(on) {
        busy = on;
        pathBtn.disabled = on;
        attachBtn.disabled = on;
        detachBtn.disabled = on;
    }

    function attach(force) {
        if (busy) return;
        setBusy(true);
        setStatus("Attaching…");
        var script = "railAttach(" +
            '"layers",' +
            '"' + state.source + '",' +
            count + "," +
            "12," +
            (force ? "true" : "false") + ")";
        hostCall(script, function (res) {
            setBusy(false);
            res = showResult(res);
            if (res.indexOf("ask|") === 0 && window.confirm(res.slice(4))) attach(true);
            poll();
        });
    }

    function createPath() {
        if (busy) return;
        setBusy(true);
        setStatus("Creating path…");
        hostCall("railCreatePath()", function (res) {
            setBusy(false);
            showResult(res);
            poll();
        });
    }

    function detach() {
        if (busy) return;
        setBusy(true);
        setStatus("Detaching…");
        hostCall("railDetach()", function (res) {
            setBusy(false);
            showResult(res);
            poll();
        });
    }

    function showSelection(res) {
        var parts = String(res || "").split("|");
        seen.points = 0;
        seen.riders = 0;
        if (parts[0] !== "ok") {
            syncCount();
            rootName.textContent = "No path yet";
            rootName.className = "root-name";
            rootSub.textContent = parts[0] === "err" ? (parts[1] || "Press Path") : "Press Path";
            return;
        }
        var pathName = parts[1] || "";
        var points = parseInt(parts[2], 10) || 0;
        var riders = parseInt(parts[3], 10) || 0;
        seen.points = points;
        seen.riders = riders;
        syncCount();
        if (!pathName) {
            if (parts[4] === "many") {
                rootName.textContent = "Several paths";
                rootName.className = "root-name";
                rootSub.textContent = "Click the path to use";
            } else {
                rootName.textContent = "No path yet";
                rootName.className = "root-name";
                rootSub.textContent = "Press Path";
            }
            return;
        }
        rootName.textContent = pathName;
        rootName.className = "root-name on";
        var sub = points + (points === 1 ? " point" : " points");
        sub += " · " + riders + (riders === 1 ? " layer" : " layers");
        rootSub.textContent = sub;
    }

    function poll() {
        if (busy || poll.waiting) return;
        poll.waiting = true;
        hostCall("railSelection()", function (res) {
            poll.waiting = false;
            setConnected(/^(ok|err)\|/.test(String(res || "")));
            showSelection(res);
        });
    }

    function reloadPanel() {
        if (reloadPanel.busy) return;
        reloadPanel.busy = true;
        reloadBtn.disabled = true;
        setStatus("Reloading…");
        var ext = "";
        try { ext = cs.getSystemPath("extension"); } catch (ePath) { ext = ""; }
        ext = String(ext || "").replace(/\\/g, "/");
        var jsx = ext ? (ext + "/host/index.jsx") : "";
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            try { window.location.reload(); } catch (eReload) {
                reloadPanel.busy = false;
                reloadBtn.disabled = false;
                setStatus("Could not reload the panel.", "err");
            }
        }
        if (jsx) cs.evalScript('$.evalFile("' + esString(jsx) + '")', finish);
        else finish();
        setTimeout(finish, 1200);
    }

    bindRow(sourceBtns, "data-source", function (v) { state.source = v; });
    countAuto.addEventListener("click", function () { setCount(0); });
    countMinus.addEventListener("click", function () { stepCount(-1); });
    countPlus.addEventListener("click", function () { stepCount(1); });
    countInput.addEventListener("change", function () { setCount(countInput.value); });
    countInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") countInput.blur();
    });
    countInput.addEventListener("blur", syncCount);
    pathBtn.addEventListener("click", createPath);
    attachBtn.addEventListener("click", function () { attach(false); });
    detachBtn.addEventListener("click", detach);

    load();
    sync();
    var railTimer = null;
    window.railOnShow = function () {
        poll();
        if (railTimer) clearInterval(railTimer);
        railTimer = setInterval(poll, 1000);
    };
    window.railOnHide = function () {
        if (railTimer) clearInterval(railTimer);
        railTimer = null;
    };
})();
