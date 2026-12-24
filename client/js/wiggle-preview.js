/*
 * Live wiggle preview.
 * One octave of smooth value noise, sampled the same way the expression is:
 * continuous time, or a crossfade of t and t - loopDur when Loop is on,
 * held between steps when Steps is on.
 */
var WigglePreview = (function () {
    function hash(i) {
        var x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
    }

    function noise1(x) {
        var i = Math.floor(x);
        var f = x - i;
        var u = f * f * (3 - 2 * f);
        return hash(i) * (1 - u) + hash(i + 1) * u;
    }

    function Preview(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.freq = 2;
        this.amp = 10;
        this.loopDur = 10;
        this.looping = false;
        this.xOn = false;
        this.yOn = false;
        this.zOn = false;
        this.channels = { pos: true };
        this.trail = [];
        this.start = 0;
        this.raf = 0;
        this.running = false;
    }

    Preview.prototype.setChannels = function (channels) {
        this.channels = channels || { pos: true };
    };

    Preview.prototype.set = function (state) {
        var prevLoop = this.looping;
        var prevDur = this.loopDur;
        this.freq = state.freq;
        this.amp = state.amp;
        this.loopDur = state.loopDur;
        this.looping = state.looping;
        this.stepping = state.stepping;
        this.stepFps = state.stepFps;
        this.xOn = state.xOn;
        this.yOn = state.yOn;
        this.zOn = state.zOn;
        if (prevLoop !== this.looping || prevDur !== this.loopDur) this.trail = [];
    };

    Preview.prototype.sample = function (offset, timeSec) {
        if (this.freq <= 0) return 0.5;
        if (this.stepping && this.stepFps > 0) timeSec = Math.floor(timeSec * this.stepFps) / this.stepFps;
        if (!this.looping) return noise1(timeSec * this.freq + offset);
        var dur = this.loopDur > 0.01 ? this.loopDur : 0.01;
        var t = timeSec % dur;
        var a = noise1(t * this.freq + offset) - 0.5;
        var b = noise1((t - dur) * this.freq + offset) - 0.5;
        var u = t / dur;
        return 0.5 + (a * (1 - u) + b * u) / Math.sqrt((1 - u) * (1 - u) + u * u);
    };

    Preview.prototype.signed = function (offset, timeSec) {
        return (this.sample(offset, timeSec) - 0.5) * 2;
    };

    Preview.prototype.axes = function () {
        var any = this.xOn || this.yOn || this.zOn;
        return {
            x: !any || this.xOn,
            y: !any || this.yOn,
            z: any && this.zOn
        };
    };

    Preview.prototype.resize = function () {
        var canvas = this.canvas;
        var rect = canvas.getBoundingClientRect();
        var dpr = window.devicePixelRatio || 1;
        var w = Math.max(1, Math.round(rect.width * dpr));
        var h = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        return { w: w, h: h, dpr: dpr };
    };

    Preview.prototype.frame = function (now) {
        if (!this.running) return;
        if (!this.start) this.start = now;
        var timeSec = (now - this.start) / 1000;
        var size = this.resize();
        var ctx = this.ctx;
        var w = size.w;
        var h = size.h;
        var axes = this.axes();
        var ch = this.channels;
        var moves = !!(ch.pos || ch.anchor);
        var share = Math.min(this.amp, 100) / 100;
        var travel = Math.min(w, h) * 0.42 * share;
        var cx = w * 0.5;
        var cy = h * 0.5;
        var px = cx;
        var py = cy;
        var z = 0;
        if (moves) {
            var dir = ch.pos ? 1 : -1;
            px += axes.x ? this.signed(0.0, timeSec) * travel * dir : 0;
            py += axes.y ? this.signed(100.5, timeSec) * travel * dir : 0;
            z = axes.z ? this.signed(240.25, timeSec) : 0;
        }

        var look = {
            sx: 1,
            sy: 1,
            rot: 0,
            alpha: 1,
            big: !moves
        };
        if (ch.scale) {
            look.sx = axes.x ? 1 + this.signed(300.75, timeSec) * share : 1;
            look.sy = axes.y ? 1 + this.signed(400.125, timeSec) * share : 1;
            look.sx = Math.max(0.05, look.sx);
            look.sy = Math.max(0.05, look.sy);
        }
        if (ch.rot) look.rot = this.signed(500.5, timeSec) * Math.min(this.amp, 360) * Math.PI / 180;
        if (ch.opac) look.alpha = Math.max(0.08, 1 - Math.abs(this.signed(600.25, timeSec)) * share);

        var keep = this.looping ? this.loopDur : 1.35;
        if (moves) {
            this.trail.push({ t: timeSec, x: px, y: py });
            var cutoff = timeSec - keep;
            while (this.trail.length && this.trail[0].t < cutoff) this.trail.shift();
        } else {
            this.trail = [];
        }

        ctx.clearRect(0, 0, w, h);
        this.drawPad(ctx, w, h, cx, cy);
        this.drawTrail(ctx, timeSec, keep);
        this.drawMark(ctx, px, py, z, Math.min(w, h), look);
        if (this.looping) this.drawLoop(ctx, w, h, timeSec);

        var self = this;
        this.raf = window.requestAnimationFrame(function (t) { self.frame(t); });
    };

    Preview.prototype.drawPad = function (ctx, w, h, cx, cy) {
        ctx.fillStyle = "#121212";
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, 18);
        ctx.lineTo(cx, h - 18);
        ctx.moveTo(18, cy);
        ctx.lineTo(w - 18, cy);
        ctx.stroke();

        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.beginPath();
        ctx.arc(cx, cy, 1.6, 0, Math.PI * 2);
        ctx.fill();
    };

    Preview.prototype.drawTrail = function (ctx, timeSec, keep) {
        var trail = this.trail;
        if (trail.length < 2) return;
        ctx.lineWidth = 1.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        var i;
        for (i = 1; i < trail.length; i++) {
            var a = trail[i - 1];
            var b = trail[i];
            var age = (timeSec - b.t) / keep;
            var alpha = Math.max(0, 1 - age) * 0.85;
            ctx.strokeStyle = "rgba(61,158,255," + alpha + ")";
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }
    };

    Preview.prototype.drawMark = function (ctx, x, y, z, minSide, look) {
        var base = look.big ? minSide * 0.18 : minSide * 0.07;
        var radius = Math.max(10, base) * (1 + z * 0.42);

        ctx.save();
        ctx.globalAlpha = look.alpha;
        ctx.translate(x, y);
        ctx.rotate(look.rot);
        ctx.scale(look.sx, look.sy);

        var glow = radius * (look.big ? 1.4 : 1.9);
        ctx.fillStyle = "rgba(61,158,255,0.18)";
        roundRect(ctx, -glow, -glow, glow * 2, glow * 2, glow * 0.28);
        ctx.fill();

        ctx.fillStyle = "#e8e8e8";
        roundRect(ctx, -radius, -radius, radius * 2, radius * 2, radius * 0.22);
        ctx.fill();

        var dot = Math.max(1.5, radius * (look.big ? 0.12 : 0.24));
        ctx.fillStyle = "#121212";
        ctx.beginPath();
        ctx.arc(0, 0, dot, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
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

    Preview.prototype.drawLoop = function (ctx, w, h, timeSec) {
        var dur = this.loopDur > 0.01 ? this.loopDur : 0.01;
        var u = (timeSec % dur) / dur;
        var r = Math.max(10, Math.min(w, h) * 0.045);
        var cx = r + 14;
        var cy = r + 14;
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#3d9eff";
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2);
        ctx.stroke();
    };

    Preview.prototype.startLoop = function () {
        if (this.running) return;
        this.running = true;
        this.start = 0;
        this.trail = [];
        var self = this;
        this.raf = window.requestAnimationFrame(function (t) { self.frame(t); });
    };

    Preview.prototype.stop = function () {
        this.running = false;
        if (this.raf) window.cancelAnimationFrame(this.raf);
    };

    return Preview;
})();
