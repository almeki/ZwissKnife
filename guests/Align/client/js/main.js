/* Align — panel */
(function () {
    "use strict";

    var TARGET_KEY = "align.target";
    var SPACING_KEY = "align.spacing";
    var KEY_ON = "align.keyOn";
    var GAP_ON = "align.gapOn";

    var cs = new CSInterface();
    var busy = false;
    var target = "comp";
    var keyActive = false;
    var gapActive = false;

    var appEl = document.getElementById("app");
    var keyToggle = document.getElementById("keyToggle");
    var gapToggle = document.getElementById("gapToggle");
    var keyField = document.getElementById("keyField");
    var keyInput = document.getElementById("keySpacing");
    var statusEl = document.getElementById("status");
    var reloadBtn = document.getElementById("panelReload");

    keyToggle.innerHTML = AE_ICONS.key;
    gapToggle.innerHTML = AE_ICONS.pack;

    var alignBtns = [
        { op: "align", dir: "left", tip: "Align left edges", icon: AE_ICONS.alignLeft },
        { op: "align", dir: "hCenter", tip: "Align horizontal centers", icon: AE_ICONS.alignCenter },
        { op: "align", dir: "right", tip: "Align right edges", icon: AE_ICONS.alignRight },
        { op: "align", dir: "top", tip: "Align top edges", icon: AE_ICONS.alignTop },
        { op: "align", dir: "vCenter", tip: "Align vertical centers", icon: AE_ICONS.alignMiddle },
        { op: "align", dir: "bottom", tip: "Align bottom edges", icon: AE_ICONS.alignBottom }
    ];

    var distBtns = [
        { op: "dist", dir: "top", tip: "Distribute top edges", icon: AE_ICONS.distTop },
        { op: "dist", dir: "vCenter", tip: "Distribute vertical centers", icon: AE_ICONS.distVCenter },
        { op: "dist", dir: "bottom", tip: "Distribute bottom edges", icon: AE_ICONS.distBottom },
        { op: "dist", dir: "left", tip: "Distribute left edges", icon: AE_ICONS.distLeft },
        { op: "dist", dir: "hCenter", tip: "Distribute horizontal centers", icon: AE_ICONS.distHCenter },
        { op: "dist", dir: "right", tip: "Distribute right edges", icon: AE_ICONS.distRight }
    ];

    var mixBtns = [
        { op: "gap", dir: "v", tip: "Equal vertical gaps", icon: AE_ICONS.gapV },
        { op: "gap", dir: "h", tip: "Equal horizontal gaps", icon: AE_ICONS.gapH },
        { target: "comp", tip: "Align to the composition", icon: AE_ICONS.comp },
        { target: "selection", tip: "Align to the selection bounds", icon: AE_ICONS.selection },
        { target: "title", tip: "Title Safe. Hold Alt for Action Safe", icon: AE_ICONS.title },
        { op: "center", dir: "both", tip: "Center each layer's anchor point and move it to the middle of the comp", icon: AE_ICONS.center }
    ];

    function addButtons(parent, items) {
        var i, spec, btn;
        for (i = 0; i < items.length; i++) {
            spec = items[i];
            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn" + (spec.target ? " mode" : "");
            btn.setAttribute("data-tip", spec.tip);
            if (spec.label) {
                btn.className += " word";
                btn.textContent = spec.label;
            } else {
                btn.innerHTML = spec.icon;
            }
            if (spec.target) {
                btn.setAttribute("data-target", spec.target);
                if (spec.target === target) btn.className += " is-sel";
            } else {
                btn.setAttribute("data-op", spec.op);
                btn.setAttribute("data-dir", spec.dir);
            }
            parent.appendChild(btn);
        }
    }

    function spacingValue() {
        var raw = String(keyInput.value || "").replace(/px/ig, "").replace(/^\s+|\s+$/g, "");
        if (!raw) return null;
        var n = parseFloat(raw);
        if (!isFinite(n)) return null;
        return n;
    }

    function keyOn() {
        return keyActive;
    }

    function usedSpacing() {
        var n = spacingValue();
        return n === null ? 0 : n;
    }

    function targetLabel() {
        if (target === "selection") return "selection";
        if (target === "title") return "title safe";
        return "comp";
    }

    function fitFoot() {
        if (!statusEl) return;
        appEl.classList.remove("foot-tight");
        if (statusEl.scrollWidth > statusEl.clientWidth + 1) appEl.classList.add("foot-tight");
    }

    function setStatus(text, kind) {
        statusEl.textContent = text || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
        fitFoot();
    }

    function syncKey() {
        appEl.classList.toggle("key-on", keyActive);
        appEl.classList.toggle("gap-on", gapActive);
        keyToggle.classList.toggle("is-sel", keyActive);
        gapToggle.classList.toggle("is-sel", gapActive);
        var fieldTip = gapActive
            ? "Gap between layers, in pixels"
            : "Distance from the key layer, in pixels";
        keyField.setAttribute("data-tip", fieldTip);
        keyInput.setAttribute("aria-label", gapActive ? "Gap between layers" : "Distance from the key layer");
        keyInput.placeholder = "";
        try {
            localStorage.setItem(SPACING_KEY, keyInput.value);
            localStorage.setItem(KEY_ON, keyActive ? "1" : "0");
            localStorage.setItem(GAP_ON, gapActive ? "1" : "0");
        } catch (e) {}
        if (!busy) {
            var n = usedSpacing();
            if (keyActive) setStatus("Key layer · " + n + " px");
            else if (gapActive) setStatus("Gap · " + n + " px");
            else setStatus("Align to " + targetLabel());
        }
    }

    function setTarget(next) {
        target = next;
        var nodes = document.querySelectorAll(".btn.mode");
        var i;
        for (i = 0; i < nodes.length; i++) {
            if (nodes[i].getAttribute("data-target") === next) nodes[i].classList.add("is-sel");
            else nodes[i].classList.remove("is-sel");
        }
        try { localStorage.setItem(TARGET_KEY, target); } catch (e) {}
        syncKey();
    }

    function esString(s) {
        return '"' + String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    }

    function setConnected(on) {
        var dot = document.getElementById("statusDot");
        if (!dot) return;
        dot.className = "dot" + (on ? " ok" : "");
        dot.title = on ? "Connected to After Effects" : "Not connected";
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                var out;
                var linked = true;
                try { out = JSON.parse(res); }
                catch (e) {
                    linked = false;
                    out = { ok: false, error: String(res || "Bad response from AE") };
                }
                setConnected(linked && !!out);
                resolve(out);
            });
        });
    }

    function swissHostPath() {
        var ext = "";
        try {
            if (window.parent && window.parent !== window && window.parent.__adobe_cep__) {
                ext = decodeURI(window.parent.__adobe_cep__.getSystemPath("extension"));
            }
        } catch (ePath) { ext = ""; }
        ext = String(ext || "").replace(/^file:\/\//, "").replace(/\\/g, "/");
        return ext ? ext + "/host/index.jsx" : "";
    }

    function ensureGuides(done) {
        cs.evalScript("typeof $.global.swissKitGuides", function (kind) {
            var jsx;
            if (kind === "function") return done(true);
            jsx = swissHostPath();
            if (!jsx) return done(false);
            cs.evalScript('$.evalFile("' + String(jsx).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '")', function () {
                cs.evalScript("typeof $.global.swissKitGuides", function (again) {
                    done(again === "function");
                });
            });
        });
    }

    function runGuides(mode) {
        if (busy) return;
        busy = true;
        setStatus("Working…");
        ensureGuides(function (ready) {
            if (!ready) {
                busy = false;
                setStatus("Guides are not ready", "err");
                return;
            }
            evalAE("swissKitGuides(" + esString(mode) + ")").then(function (res) {
                busy = false;
                if (!res || res.ok === false) {
                    setStatus((res && res.error) || "Could not add guides", "err");
                    return;
                }
                setStatus(res.message || "Done", "ok");
            });
        });
    }

    function run(op, dir, alt) {
        if (busy) return;
        var on = keyOn();
        var useGap = gapActive && (op === "gap" || op === "dist");
        var payload = {
            op: op,
            dir: dir,
            target: (on && op !== "center") ? "key" : (useGap ? "space" : target),
            spacing: (on || useGap) ? usedSpacing() : 0,
            alt: !!alt
        };
        busy = true;
        setStatus("Working…");
        evalAE("zkAlign(" + esString(JSON.stringify(payload)) + ")").then(function (res) {
            busy = false;
            if (!res || res.ok === false) {
                setStatus((res && res.error) || "Could not align", "err");
                return;
            }
            setStatus(res.message || "Done", "ok");
        });
    }

    function step(sign, ev) {
        var amount = 1;
        if (ev.shiftKey && !ev.altKey) amount = 10;
        else if (ev.altKey && !ev.shiftKey) amount = 0.1;
        var cur = usedSpacing();
        var next = Math.round((cur + sign * amount) * 1000) / 1000;
        keyInput.value = String(next);
        syncKey();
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
            try { window.location.reload(); }
            catch (eReload) {
                reloadPanel.busy = false;
                reloadBtn.disabled = false;
                setStatus("Could not reload panel", "err");
            }
        }
        if (jsx) cs.evalScript('$.evalFile("' + String(jsx).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '")', finish);
        else finish();
        setTimeout(finish, 1200);
    }

    try {
        var savedTarget = localStorage.getItem(TARGET_KEY);
        if (savedTarget === "comp" || savedTarget === "selection" || savedTarget === "title") target = savedTarget;
        var savedSpacing = localStorage.getItem(SPACING_KEY);
        if (savedSpacing !== null && savedSpacing !== "off") keyInput.value = savedSpacing;
        keyActive = localStorage.getItem(KEY_ON) === "1";
        gapActive = localStorage.getItem(GAP_ON) === "1";
        if (keyActive) gapActive = false;
    } catch (eStore) {}

    addButtons(document.getElementById("rowAlign"), alignBtns);
    addButtons(document.getElementById("rowDist"), distBtns);
    addButtons(document.getElementById("rowMix"), mixBtns);
    syncKey();

    var tip = document.createElement("div");
    tip.className = "tip";
    document.body.appendChild(tip);
    var tipTimer = null;

    function placeTip(el) {
        var r = el.getBoundingClientRect();
        tip.style.left = "0px";
        tip.style.top = "0px";
        var w = tip.offsetWidth;
        var h = tip.offsetHeight;
        var x = r.left + (r.width - w) / 2;
        var y = r.top - h - 6;
        if (y < 4) y = r.bottom + 6;
        if (y + h > window.innerHeight - 2 || y < 2) {
            y = Math.round((window.innerHeight - h) / 2);
            x = r.right + 6;
            if (x + w > window.innerWidth - 4) x = r.left - w - 6;
        }
        if (x < 4) x = 4;
        if (x + w > window.innerWidth - 4) x = window.innerWidth - 4 - w;
        if (y < 2) y = 2;
        if (y + h > window.innerHeight - 2) y = Math.max(2, window.innerHeight - 2 - h);
        tip.style.left = Math.round(x) + "px";
        tip.style.top = Math.round(y) + "px";
    }

    function showTip(el) {
        var text = el.getAttribute("data-tip");
        if (!text) return;
        clearTimeout(tipTimer);
        tipTimer = setTimeout(function () {
            tip.textContent = text;
            tip.classList.add("on");
            placeTip(el);
        }, 700);
    }

    function hideTip() {
        clearTimeout(tipTimer);
        tip.classList.remove("on");
    }

    appEl.addEventListener("mouseover", function (ev) {
        var el = ev.target.closest ? ev.target.closest("[data-tip]") : null;
        if (!el || !appEl.contains(el)) return;
        showTip(el);
    });
    appEl.addEventListener("mouseout", function (ev) {
        var el = ev.target.closest ? ev.target.closest("[data-tip]") : null;
        if (!el) return;
        if (ev.relatedTarget && el.contains(ev.relatedTarget)) return;
        hideTip();
    });

    appEl.addEventListener("click", function (ev) {
        var btn = ev.target.closest ? ev.target.closest("button") : null;
        if (!btn || !appEl.contains(btn)) return;
        if (btn.id === "keyToggle") {
            keyActive = !keyActive;
            if (keyActive) gapActive = false;
            syncKey();
            return;
        }
        if (btn.id === "gapToggle") {
            gapActive = !gapActive;
            if (gapActive) keyActive = false;
            syncKey();
            return;
        }
        if (btn.id === "keyMinus") { step(-1, ev); return; }
        if (btn.id === "keyPlus") { step(1, ev); return; }
        if (btn.id === "panelReload") { reloadPanel(); return; }
        var guide = btn.getAttribute("data-guide");
        if (guide) { runGuides(guide); return; }
        var mode = btn.getAttribute("data-target");
        if (mode) { setTarget(mode); return; }
        var op = btn.getAttribute("data-op");
        if (!op) return;
        run(op, btn.getAttribute("data-dir"), ev.altKey);
    });

    keyInput.addEventListener("input", syncKey);
    keyInput.addEventListener("change", function () {
        var n = spacingValue();
        if (n === null) keyInput.value = "";
        else keyInput.value = String(n);
        syncKey();
    });

    function setFit(cell, gap, group) {
        appEl.style.setProperty("--gap", gap + "px");
        appEl.style.setProperty("--group", group + "px");
        appEl.style.setProperty("--cell", cell + "px");
    }

    function blockFits(block) {
        var box = block.getBoundingClientRect();
        var kids = block.children;
        var i, kid, rect;
        if (block.scrollWidth > block.clientWidth + 1) return false;
        for (i = 0; i < kids.length; i++) {
            kid = kids[i];
            if (kid.offsetWidth < 1 && kid.offsetHeight < 1) continue;
            rect = kid.getBoundingClientRect();
            if (rect.left < box.left - 1 || rect.right > box.right + 1) return false;
            if (rect.top < box.top - 1 || rect.bottom > box.bottom + 1) return false;
        }
        return true;
    }

    function fitTall(block) {
        var cell, gap, group;
        appEl.classList.add("is-wrap");
        gap = 4;
        group = 10;
        for (cell = 48; cell >= 22; cell--) {
            setFit(cell, gap, group);
            if (blockFits(block)) {
                fitFoot();
                return;
            }
        }
        gap = 3;
        group = 8;
        for (cell = 21; cell >= 14; cell--) {
            setFit(cell, gap, group);
            if (blockFits(block)) break;
        }
        fitFoot();
    }

    function fitBlock() {
        var block = document.querySelector(".block");
        var w, h, cell, gap, group, guard;
        if (!block) return;
        w = appEl.clientWidth;
        h = appEl.clientHeight;
        if (w < 8 || h < 8) {
            if (!fitBlock.wait) {
                fitBlock.wait = setTimeout(function () {
                    fitBlock.wait = 0;
                    fitBlock();
                }, 120);
            }
            return;
        }
        if (fitBlock.wait) {
            clearTimeout(fitBlock.wait);
            fitBlock.wait = 0;
        }
        if (h >= 100) {
            fitTall(block);
            return;
        }
        appEl.classList.remove("is-wrap");
        gap = 3;
        group = 8;
        cell = Math.floor(h - 8);
        if (cell > 36) cell = 36;
        if (cell < 14) cell = 14;
        setFit(cell, gap, group);
        guard = 0;
        while (block.scrollWidth > block.clientWidth + 1 && cell > 14 && guard < 28) {
            cell -= 1;
            setFit(cell, gap, group);
            guard += 1;
        }
        if (block.scrollWidth + 28 < block.clientWidth && gap < 5) {
            gap = 4;
            group = 10;
            setFit(cell, gap, group);
            if (block.scrollWidth > block.clientWidth + 1) {
                gap = 3;
                group = 8;
                setFit(cell, gap, group);
            }
        }
        fitFoot();
    }

    function fitSoon() {
        var delays = [60, 220, 500, 1000];
        var i;
        fitBlock();
        if (fitSoon.raf) cancelAnimationFrame(fitSoon.raf);
        if (fitSoon.timers) {
            for (i = 0; i < fitSoon.timers.length; i++) clearTimeout(fitSoon.timers[i]);
        }
        fitSoon.timers = [];
        fitSoon.raf = requestAnimationFrame(function () {
            fitBlock();
            for (i = 0; i < delays.length; i++) {
                fitSoon.timers.push(setTimeout(fitBlock, delays[i]));
            }
        });
    }

    window.addEventListener("resize", fitSoon);
    window.addEventListener("pageshow", fitSoon);
    window.addEventListener("focus", fitSoon);
    window.addEventListener("message", function (ev) {
        if (ev.data && ev.data.op === "align-fit") fitSoon();
    });
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) fitSoon();
    });
    if (window.ResizeObserver) {
        var fitWatch = new ResizeObserver(fitSoon);
        fitWatch.observe(document.documentElement);
        fitWatch.observe(appEl);
        if (document.querySelector(".stack")) fitWatch.observe(document.querySelector(".stack"));
    }
    fitSoon();

    evalAE("zkAlignPing()").then(function (res) {
        if (!res || res.ok === false) setConnected(false);
    });
})();
