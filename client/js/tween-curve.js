/*
 * Tiny cubic-bezier editor for in-between spacing.
 * Value: [x0,y0, x1,y1, x2,y2, x3,y3] in 0..1, y up.
 */
(function () {
    "use strict";

    var NS = "http://www.w3.org/2000/svg";
    var LINEAR = [0, 0, 1 / 3, 1 / 3, 2 / 3, 2 / 3, 1, 1];

    function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
    function r3(v) { return Math.round(v * 1000) / 1000; }

    function pathD(c) {
        function px(i) { return (c[i] * 100) + " " + (100 - c[i + 1] * 100); }
        return "M " + px(0) + " C " + px(2) + ", " + px(4) + ", " + px(6);
    }

    function make(tag, attrs, parent) {
        var el = document.createElementNS(NS, tag);
        for (var k in attrs) if (attrs.hasOwnProperty(k)) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    }

    function KaCurve(host, opts) {
        var self = this;
        opts = opts || {};
        this.value = (opts.value && opts.value.length === 8 ? opts.value : LINEAR).slice();
        this.onChange = opts.onChange || function () {};
        this.onMenu = opts.onMenu || function () {};

        var svg = make("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none" }, host);
        make("line", { x1: 0, y1: 100, x2: 100, y2: 0, "class": "diag" }, svg);
        this.stickA = make("line", { "class": "stick" }, svg);
        this.stickB = make("line", { "class": "stick" }, svg);
        this.path = make("path", { "class": "path" }, svg);
        this.hA = make("circle", { r: 9, "class": "handle", "data-i": 2 }, svg);
        this.hB = make("circle", { r: 9, "class": "handle", "data-i": 4 }, svg);
        this.host = host;
        this.svg = svg;

        var drag = null;
        var wheelTimer = null;

        function move(e) {
            if (!drag) return;
            var r = svg.getBoundingClientRect();
            self.value[drag.i] = r3(clamp01((e.clientX - r.left) / r.width));
            self.value[drag.i + 1] = r3(clamp01(1 - (e.clientY - r.top) / r.height));
            self.render();
        }

        function end() {
            if (!drag) return;
            drag = null;
            window.removeEventListener("mousemove", move, true);
            window.removeEventListener("mouseup", end, true);
            host.classList.remove("dragging");
            self.onChange(self.get());
        }

        /* AE's CEP host delivers mouse events only, no pointer events. */
        svg.addEventListener("mousedown", function (e) {
            if (e.button !== 0) return;
            var i = parseInt(e.target.getAttribute && e.target.getAttribute("data-i"), 10);
            if (isNaN(i)) return;
            drag = { i: i };
            host.classList.add("dragging");
            e.preventDefault();
            window.addEventListener("mousemove", move, true);
            window.addEventListener("mouseup", end, true);
        });

        host.addEventListener("wheel", function (e) {
            e.preventDefault();
            var v = self.value;
            var d = (e.shiftKey ? (e.deltaX || e.deltaY) : e.deltaY) / 400;
            if (e.shiftKey) {
                v[0] = clamp01(v[0] + d); v[1] = clamp01(v[1] + d);
                v[6] = clamp01(v[6] - d); v[7] = clamp01(v[7] - d);
            } else {
                v[2] = clamp01(v[2] - d); v[3] = clamp01(v[3] + d);
                v[4] = clamp01(v[4] - d); v[5] = clamp01(v[5] + d);
            }
            for (var i = 0; i < 8; i++) v[i] = r3(v[i]);
            self.render();
            clearTimeout(wheelTimer);
            wheelTimer = setTimeout(function () { self.onChange(self.get()); }, 140);
        }, { passive: false });

        host.addEventListener("dblclick", function () {
            self.set(LINEAR);
            self.onChange(self.get());
        });

        host.addEventListener("contextmenu", function (e) {
            e.preventDefault();
            self.onMenu(e);
        });

        this.render();
    }

    KaCurve.prototype.render = function () {
        var c = this.value;
        function X(i) { return c[i] * 100; }
        function Y(i) { return 100 - c[i] * 100; }
        this.path.setAttribute("d", pathD(c));
        this.stickA.setAttribute("x1", X(0)); this.stickA.setAttribute("y1", Y(1));
        this.stickA.setAttribute("x2", X(2)); this.stickA.setAttribute("y2", Y(3));
        this.stickB.setAttribute("x1", X(6)); this.stickB.setAttribute("y1", Y(7));
        this.stickB.setAttribute("x2", X(4)); this.stickB.setAttribute("y2", Y(5));
        this.hA.setAttribute("cx", X(2)); this.hA.setAttribute("cy", Y(3));
        this.hB.setAttribute("cx", X(4)); this.hB.setAttribute("cy", Y(5));
    };

    KaCurve.prototype.get = function () { return this.value.slice(); };

    KaCurve.prototype.set = function (v) {
        if (!v || v.length !== 8) return;
        this.value = v.slice();
        this.render();
    };

    KaCurve.LINEAR = LINEAR;
    KaCurve.pathD = pathD;
    window.KaCurve = KaCurve;
})();
