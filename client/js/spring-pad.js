/*
 * SpringPad — XY pad: X is Bounce, Y is Freedom.
 * Draws how a spring answers a sudden move (step response of the same spring
 * the expression runs), with a dot travelling along it.
 */
(function () {
    var RANGES = {
        bounce: [0.1, 0.95],
        freedom: [0, 0.75]
    };

    function clamp(v, lo, hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    function response(bounce, freedom, steps, stepAt) {
        var f = Math.min(0.985, Math.max(0, (freedom + 1) * 0.5));
        var b = Math.min(1.5, Math.max(0.001, bounce * 0.5));
        var x = 0, v = 0, out = [];
        for (var i = 0; i < steps; i++) {
            var target = i >= stepAt ? 1 : 0;
            v = v * f + (target - x) * b;
            x += v;
            out.push(x);
        }
        return out;
    }

    function SpringPad(canvas, opts) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.opts = opts || {};
        this.bounce = 0.31;
        this.freedom = 0.56;
        this.dragging = false;
        this.phase = 0;
        this.curve = null;
        this.lastFrame = 0;
        this._bind();
        this.resize();
        this._loop();
    }

    SpringPad.prototype.setValue = function (bounce, freedom) {
        bounce = isNaN(bounce) ? this.bounce : bounce;
        freedom = isNaN(freedom) ? this.freedom : freedom;
        if (bounce === this.bounce && freedom === this.freedom && this.curve) return;
        this.bounce = bounce;
        this.freedom = freedom;
        this.curve = null;
        this.draw();
    };

    SpringPad.prototype.resize = function () {
        var dpr = window.devicePixelRatio || 1;
        var r = this.canvas.getBoundingClientRect();
        this.w = Math.max(10, r.width);
        this.h = Math.max(10, r.height);
        this.canvas.width = Math.round(this.w * dpr);
        this.canvas.height = Math.round(this.h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.draw();
    };

    SpringPad.prototype._fromEvent = function (e) {
        var r = this.canvas.getBoundingClientRect();
        var nx = clamp((e.clientX - r.left) / r.width, 0, 1);
        var ny = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
        return {
            bounce: RANGES.bounce[0] + nx * (RANGES.bounce[1] - RANGES.bounce[0]),
            freedom: RANGES.freedom[0] + ny * (RANGES.freedom[1] - RANGES.freedom[0])
        };
    };

    SpringPad.prototype._bind = function () {
        var self = this;
        var start = null;
        var origin = null;

        /* AE's CEP host delivers mouse events only, no pointer events. */
        this.canvas.addEventListener("mousedown", function (e) {
            if (e.button !== 0) return;
            e.preventDefault();
            self.dragging = true;
            start = { x: e.clientX, y: e.clientY };
            origin = { bounce: self.bounce, freedom: self.freedom };
            window.addEventListener("mousemove", move, true);
            window.addEventListener("mouseup", end, true);
            if (self.opts.onStart) self.opts.onStart();
            if (!e.shiftKey) {
                var v = self._fromEvent(e);
                self._set(v.bounce, v.freedom);
            }
        });

        function move(e) {
            if (!self.dragging) return;
            var v;
            if (e.shiftKey) {
                var r = self.canvas.getBoundingClientRect();
                var dx = (e.clientX - start.x) / r.width * 0.25;
                var dy = -(e.clientY - start.y) / r.height * 0.25;
                v = {
                    bounce: clamp(origin.bounce + dx * (RANGES.bounce[1] - RANGES.bounce[0]), RANGES.bounce[0], RANGES.bounce[1]),
                    freedom: clamp(origin.freedom + dy * (RANGES.freedom[1] - RANGES.freedom[0]), RANGES.freedom[0], RANGES.freedom[1])
                };
            } else {
                v = self._fromEvent(e);
                start = { x: e.clientX, y: e.clientY };
                origin = v;
            }
            self._set(v.bounce, v.freedom);
        }

        function end() {
            if (!self.dragging) return;
            self.dragging = false;
            window.removeEventListener("mousemove", move, true);
            window.removeEventListener("mouseup", end, true);
            if (self.opts.onCommit) self.opts.onCommit(self.bounce, self.freedom);
        }

        window.addEventListener("resize", function () { self.resize(); });
    };

    SpringPad.prototype._set = function (bounce, freedom) {
        bounce = Math.round(bounce * 100) / 100;
        freedom = Math.round(freedom * 100) / 100;
        this.setValue(bounce, freedom);
        if (this.opts.onInput) this.opts.onInput(bounce, freedom);
    };

    SpringPad.prototype._loop = function () {
        var self = this;
        function tick(ts) {
            var box = self.canvas.getBoundingClientRect();
            if (!document.hidden && box.width > 2 && box.height > 2 && ts - self.lastFrame > 33) {
                self.lastFrame = ts;
                self.phase = (self.phase + 0.012) % 1;
                self.draw();
            }
            window.requestAnimationFrame(tick);
        }
        window.requestAnimationFrame(tick);
    };

    SpringPad.prototype.draw = function () {
        var ctx = this.ctx, w = this.w, h = this.h;
        if (!ctx || !w) return;
        ctx.fillStyle = "#121212";
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.lineWidth = 1;
        var m = Math.max(6, Math.min(18, w * 0.07));
        ctx.beginPath();
        ctx.moveTo(Math.round(w / 2) + 0.5, m);
        ctx.lineTo(Math.round(w / 2) + 0.5, h - m);
        ctx.moveTo(m, Math.round(h / 2) + 0.5);
        ctx.lineTo(w - m, Math.round(h / 2) + 0.5);
        ctx.stroke();

        var steps = 72, stepAt = 10;
        if (!this.curve) this.curve = response(this.bounce, this.freedom, steps, stepAt);
        var c = this.curve;
        var y0 = h * 0.8, y1 = h * 0.42;
        function py(v) { return clamp(y0 + (y1 - y0) * v, 6, h - 6); }
        function px(i) { return m + (w - 2 * m) * i / (steps - 1); }

        ctx.setLineDash([2, 4]);
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        ctx.beginPath();
        ctx.moveTo(px(0), py(0));
        ctx.lineTo(px(stepAt), py(0));
        ctx.lineTo(px(stepAt), py(1));
        ctx.lineTo(px(steps - 1), py(1));
        ctx.stroke();
        ctx.setLineDash([]);

        var fi = this.phase * (steps - 1);
        ctx.lineWidth = 1.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (var i = 1; i < steps; i++) {
            var age = (fi - i) / (steps * 0.6);
            var alpha = i <= fi ? Math.max(0.25, 1 - age) * 0.9 : 0.25;
            ctx.strokeStyle = "rgba(61,158,255," + alpha + ")";
            ctx.beginPath();
            ctx.moveTo(px(i - 1), py(c[i - 1]));
            ctx.lineTo(px(i), py(c[i]));
            ctx.stroke();
        }

        var i0 = Math.floor(fi), t = fi - i0;
        var i1 = Math.min(steps - 1, i0 + 1);
        var mx = px(fi), my = py(c[i0] + (c[i1] - c[i0]) * t);
        var r = w < 160 ? 4 : 5;
        ctx.fillStyle = "rgba(61,158,255,0.18)";
        roundRect(ctx, mx - r * 1.9, my - r * 1.9, r * 3.8, r * 3.8, r * 0.55);
        ctx.fill();
        ctx.fillStyle = "#e8e8e8";
        roundRect(ctx, mx - r, my - r, r * 2, r * 2, r * 0.22);
        ctx.fill();
        ctx.fillStyle = "#121212";
        ctx.beginPath();
        ctx.arc(mx, my, 1.4, 0, Math.PI * 2);
        ctx.fill();

        var nx = (this.bounce - RANGES.bounce[0]) / (RANGES.bounce[1] - RANGES.bounce[0]);
        var ny = (this.freedom - RANGES.freedom[0]) / (RANGES.freedom[1] - RANGES.freedom[0]);
        var cx = clamp(nx, 0, 1) * w, cy = (1 - clamp(ny, 0, 1)) * h;
        if (this.dragging) {
            ctx.strokeStyle = "rgba(61,158,255,0.35)";
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(cx + 0.5, 0); ctx.lineTo(cx + 0.5, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, cy + 0.5); ctx.lineTo(w, cy + 0.5); ctx.stroke();
        }
    };

    function roundRect(ctx, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
    }

    window.SpringPad = SpringPad;
    window.SPRING_RANGES = RANGES;
})();
