/* Quiet Zcash tip: footer mark opens the QR. */
(function () {
    "use strict";

    var ADDR = "u1857lm8xl6llf6l46n4l7gevrc9yavsqzeauexjaekqfehdvuvtltcwpxrf6eqrjgas572xs4gkalg84xn6r5crc6gmr8tvel4vlncvhw";
    var copiedTimer = null;

    function $(id) {
        return document.getElementById(id);
    }

    function copyText(text) {
        var ta = document.createElement("textarea");
        var ok = false;
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        try { ok = document.execCommand("copy"); } catch (eCopy) { ok = false; }
        document.body.removeChild(ta);
        return ok;
    }

    function place(pop, btn) {
        var box = btn.getBoundingClientRect();
        var width = pop.offsetWidth;
        var height = pop.offsetHeight;
        var x = box.right - width;
        var y = box.top - height - 8;
        if (x < 6) x = 6;
        if (x + width > window.innerWidth - 6) x = window.innerWidth - 6 - width;
        if (y < 6) y = box.bottom + 8;
        pop.style.left = Math.round(x) + "px";
        pop.style.top = Math.round(y) + "px";
    }

    function closeTip() {
        var pop = $("tipPop");
        var btn = $("tipOpen");
        var copied = $("tipCopied");
        if (pop) pop.hidden = true;
        if (btn) btn.setAttribute("aria-expanded", "false");
        if (copied) copied.hidden = true;
        if (copiedTimer) {
            clearTimeout(copiedTimer);
            copiedTimer = null;
        }
    }

    function openTip() {
        var pop = $("tipPop");
        var btn = $("tipOpen");
        if (!pop || !btn) return;
        pop.hidden = false;
        btn.setAttribute("aria-expanded", "true");
        place(pop, btn);
    }

    function bind() {
        var btn = $("tipOpen");
        var pop = $("tipPop");
        var addr = $("tipAddr");
        var copied = $("tipCopied");
        if (!btn || !pop) return;

        try { window.localStorage.removeItem("zwissKnife.tipHidden"); } catch (eClear) {}
        btn.hidden = false;

        btn.addEventListener("click", function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (pop.hidden) openTip();
            else closeTip();
        });

        if (addr) {
            addr.addEventListener("click", function (e) {
                e.preventDefault();
                e.stopPropagation();
                if (!copyText(ADDR)) return;
                if (copied) copied.hidden = false;
                if (copiedTimer) clearTimeout(copiedTimer);
                copiedTimer = setTimeout(function () {
                    if (copied) copied.hidden = true;
                    copiedTimer = null;
                }, 1200);
            });
        }

        document.addEventListener("mousedown", function (e) {
            if (pop.hidden) return;
            if (pop.contains(e.target) || btn.contains(e.target)) return;
            closeTip();
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" || e.keyCode === 27) closeTip();
        });
        window.addEventListener("resize", function () {
            if (!pop.hidden) place(pop, btn);
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
    else bind();
})();
