/*
 * Preview of the real flight: every copy keeps its own arc between the
 * same start and end, staggered the way the marker splits them.
 * Dot size stays fixed and does not follow the layer Size slider.
 */
function FlyPreview(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.state = {
        count: 8,
        flight: 30,
        delay: 2,
        curve: 200,
        vary: 150,
        scaleIn: 5,
        scaleOut: 5,
        seed: 1,
        shift: 50,
        shiftVar: 25,
        spreadX: 150,
        spreadY: 150,
        bin: []
    };
    this.raf = 0;
}

FlyPreview.prototype.set = function (state) {
    this.state = state;
};

FlyPreview.prototype.resize = function () {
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

function flyRand(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function flyArc(s, orderId) {
    var rng = flyRand(((s.seed || 1) * 997 + orderId * 131) >>> 0);
    function span(a, b) { return a + rng() * (b - a); }
    var amount = s.curve || 0;
    var vary = Math.max(0, s.vary || 0);
    var curve = amount + span(-vary, vary);
    if (rng() < 0.5) curve = -curve;
    var shift = (s.shift != null ? s.shift : 50) / 100;
    var shiftVar = Math.max(0, s.shiftVar || 0) / 100;
    var sh = shift + span(-shiftVar, shiftVar);
    if (sh < 0) sh = 0;
    if (sh > 1) sh = 1;
    var spreadX = Math.abs(s.spreadX != null ? s.spreadX : 150);
    var spreadY = Math.abs(s.spreadY != null ? s.spreadY : 150);
    return {
        curve: curve,
        sh: sh,
        sprX: span(-spreadX, spreadX),
        sprY: span(-spreadY, spreadY)
    };
}

FlyPreview.prototype.frame = function (now) {
    var size = this.resize();
    var ctx = this.ctx;
    var w = size.w;
    var h = size.h;
    var s = this.state;
    ctx.clearRect(0, 0, w, h);

    var flight = Math.max(1, s.flight || 30);
    var gap = Math.max(0, s.delay || 0);
    var inFr = Math.max(0, s.scaleIn || 0);
    var outFr = Math.max(0, s.scaleOut || 0);
    var inShare = Math.min(1, inFr / flight);
    var outShare = Math.min(1 - inShare, outFr / flight);
    var items = (s.bin && s.bin.length) ? s.bin : [{ count: s.count || 8 }];
    var padX = w * 0.16;
    var midY = h * 0.56;
    var p0 = { x: padX, y: midY };
    var p2 = { x: w - padX, y: midY };
    var vx = p2.x - p0.x;
    var vy = p2.y - p0.y;
    var len = Math.sqrt(vx * vx + vy * vy) || 1;
    var px = -vy / len;
    var py = vx / len;
    var unit = h * 0.42 / 400;
    var cycle = 2600;
    var uSpan = ((now || 0) % cycle) / cycle;

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = "#243246";
    ctx.lineWidth = Math.max(1, size.dpr);
    ctx.stroke();

    for (var lane = 0; lane < items.length; lane++) {
        var copies = Math.round(items[lane].count || 0);
        if (!(copies > 0)) copies = Math.round(s.count || 1);
        if (!(copies > 0)) copies = 1;
        if (copies > 500) copies = 500;
        var slots = flight + gap * Math.max(0, copies - 1);
        var flightShare = flight / slots;
        var gapShare = copies > 1 ? (1 - flightShare) / (copies - 1) : 0;
        var drawn = Math.min(copies, 28);

        for (var d = 0; d < drawn; d++) {
            var k = drawn === copies ? d : Math.round(d * (copies - 1) / Math.max(1, drawn - 1));
            var arc = flyArc(s, (lane + 1) * 100 + (k + 1));
            var bend = arc.curve * unit;
            var c1 = {
                x: p0.x + vx * arc.sh + px * bend + arc.sprX * unit,
                y: p0.y + vy * arc.sh + py * bend + arc.sprY * unit
            };

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.quadraticCurveTo(c1.x, c1.y, p2.x, p2.y);
            ctx.strokeStyle = "rgba(61,158,255,0.16)";
            ctx.lineWidth = Math.max(1, size.dpr);
            ctx.stroke();

            var start = k * gapShare;
            var local = uSpan - start;
            if (local < 0 || local > flightShare) continue;
            var u = local / flightShare;
            u = u * u * (3 - 2 * u);
            var mt = 1 - u;
            var x = mt * mt * p0.x + 2 * mt * u * c1.x + u * u * p2.x;
            var yy = mt * mt * p0.y + 2 * mt * u * c1.y + u * u * p2.y;
            var f = 1;
            if (inShare > 0 && u < inShare) f = u / inShare;
            else if (outShare > 0 && u > 1 - outShare) f = (1 - u) / outShare;
            f = Math.max(0, Math.min(1, f));

            var r = (2.2 + f * 2.2) * size.dpr;
            ctx.beginPath();
            ctx.arc(x, yy, r, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(210,210,210," + (0.28 + f * 0.72) + ")";
            ctx.fill();
        }
    }
};

FlyPreview.prototype.start = function () {
    if (this.raf) return;
    var self = this;
    function tick(now) {
        self.frame(now || 0);
        self.raf = window.requestAnimationFrame(tick);
    }
    this.raf = window.requestAnimationFrame(tick);
};

FlyPreview.prototype.stop = function () {
    if (!this.raf) return;
    window.cancelAnimationFrame(this.raf);
    this.raf = 0;
};
