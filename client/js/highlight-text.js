(function () {
    "use strict";

    var W = window.KitWin;
    var busy = false;
    var style = "scribble";
    var pickerSize = null;
    var pickerTimer = null;

    function cepResize(w, h) {
        try {
            if (window.__adobe_cep__ && window.__adobe_cep__.resizeContent) {
                window.__adobe_cep__.resizeContent(w, h);
            }
        } catch (eResize) {}
    }

    function growForPicker() {
        if (pickerTimer) {
            clearTimeout(pickerTimer);
            pickerTimer = null;
        }
        if (!pickerSize) pickerSize = { w: window.innerWidth, h: window.innerHeight };
        cepResize(Math.max(pickerSize.w, 620), Math.max(pickerSize.h, 460));
    }

    function shrinkAfterPicker() {
        if (pickerTimer) clearTimeout(pickerTimer);
        pickerTimer = setTimeout(function () {
            var active = document.activeElement;
            pickerTimer = null;
            if (active && active.type === "color") return;
            if (!pickerSize) return;
            cepResize(pickerSize.w, pickerSize.h);
            pickerSize = null;
        }, 140);
    }

    function bindPickerRoom(id) {
        var swatch = W.$(id);
        if (!swatch) return;
        swatch.addEventListener("pointerdown", growForPicker);
        swatch.addEventListener("focus", growForPicker);
        swatch.addEventListener("blur", shrinkAfterPicker);
    }

    function hex(id, fallback) {
        var raw = String(W.val(id) || "").replace(/[^0-9a-fA-F]/g, "");
        var n;
        if (raw.length === 3) raw = raw.charAt(0) + raw.charAt(0) + raw.charAt(1) + raw.charAt(1) + raw.charAt(2) + raw.charAt(2);
        if (raw.length !== 6) return fallback;
        n = parseInt(raw, 16);
        return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
    }

    function cleanHex(value) {
        return String(value || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6).toUpperCase();
    }

    function bindColor(hexId, swatchId) {
        var hexEl = W.$(hexId);
        var swatch = W.$(swatchId);
        function fromHex() {
            var raw = cleanHex(hexEl.value);
            hexEl.value = raw;
            if (raw.length === 6) swatch.value = "#" + raw;
        }
        function fromSwatch() {
            hexEl.value = cleanHex(swatch.value);
        }
        hexEl.addEventListener("input", function () {
            fromHex();
            paintPreview();
        });
        swatch.addEventListener("input", function () {
            fromSwatch();
            paintPreview();
        });
    }

    function lineStyle() {
        return style === "underline" || style === "scribble";
    }

    function paintPreview() {
        var mark = cleanHex(W.val("hiColor"));
        var ink = cleanHex(W.val("hiTextColor"));
        if (mark.length === 6) document.body.style.setProperty("--hi-mark", "#" + mark);
        if (ink.length === 6) document.body.style.setProperty("--hi-ink", "#" + ink);
    }

    function syncStyle() {
        var shapeOn = W.checked("hiShape");
        var buttons = document.querySelectorAll(".highlight-style-btn");
        var i;
        var on;
        paintPreview();
        for (i = 0; i < buttons.length; i++) {
            on = buttons[i].getAttribute("data-style") === style;
            buttons[i].disabled = !shapeOn;
            buttons[i].classList.toggle("is-on", on);
            buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
        }
        W.$("hiStrokeRow").hidden = !lineStyle();
        W.$("hiMarginRow").hidden = lineStyle();
        W.$("hiSwatch").disabled = !shapeOn;
        W.$("hiColor").disabled = !shapeOn;
        W.$("hiStroke").disabled = !shapeOn;
        W.$("hiOffset").disabled = !shapeOn;
        W.$("hiMarginW").disabled = !shapeOn;
        W.$("hiMarginH").disabled = !shapeOn;
        W.$("hiTextSwatch").disabled = !W.checked("hiRecolor");
        W.$("hiTextColor").disabled = !W.checked("hiRecolor");
    }

    function evalHost(payload) {
        var cs = window.CSInterface ? new CSInterface() : null;
        var root = "";
        var load = "";
        try { root = cs && cs.getSystemPath ? String(cs.getSystemPath("extension") || "") : ""; } catch (e) { root = ""; }
        if (root) load = '$.evalFile("' + root.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '/host/text.jsx");';
        return W.evalAE(load + "swissTextHighlight(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    document.querySelector(".highlight-style").addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-style]") : null;
        if (!btn || btn.disabled) return;
        style = btn.getAttribute("data-style") || "scribble";
        syncStyle();
    });
    W.$("hiShape").addEventListener("change", syncStyle);
    W.$("hiRecolor").addEventListener("change", syncStyle);
    bindColor("hiColor", "hiSwatch");
    bindColor("hiTextColor", "hiTextSwatch");
    bindPickerRoom("hiSwatch");
    bindPickerRoom("hiTextSwatch");
    syncStyle();

    W.$("hiApply").addEventListener("click", function () {
        if (busy) return;
        busy = true;
        W.status("hiStatus", "Generating…");
        evalHost({
            shape: W.checked("hiShape"),
            recolor: W.checked("hiRecolor"),
            style: style,
            color: hex("hiColor", [1, 0.682, 0, 1]),
            textColor: hex("hiTextColor", [0, 0, 0, 1]),
            stroke: W.num("hiStroke", 5),
            offset: W.num("hiOffset", 0),
            marginW: W.num("hiMarginW", 10),
            marginH: W.num("hiMarginH", 10)
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                W.status("hiStatus", (res && res.error) || "Highlight failed", "err");
                return;
            }
            W.status("hiStatus", res.message || "Done", "ok");
        });
    });
    W.loadHost();
})();
