/*
 * Zone margins as fractions of the comp (numerator / denominator).
 * Ads is the shared 1080×1920 safe area: x 120–888, y 288–1248,
 * and from y 840 the right edge moves in to x 780.
 * The other presets are starting margins. The fields in the panel replace them.
 */
var ZONES = (function () {
    function edge(n, d) {
        n = Math.round(Number(n));
        d = Math.round(Number(d));
        if (!isFinite(n)) n = 0;
        if (!isFinite(d) || !d) d = 1;
        if (d < 0) { n = -n; d = -d; }
        return { n: n, d: d };
    }

    function asEdge(v, fallbackN, fallbackD) {
        if (v && typeof v === "object" && isFinite(Number(v.n)) && isFinite(Number(v.d)) && Number(v.d) !== 0) {
            return edge(v.n, v.d);
        }
        var num = Number(v);
        if (!isFinite(num)) return edge(fallbackN, fallbackD);
        if (num > 1) num = num / 100;
        if (num < 0) num = 0;
        return edge(Math.round(num * 10000), 10000);
    }

    function clampEdge(e, maxF) {
        var f = e.n / e.d;
        if (f < 0) return edge(0, 1);
        if (f > maxF) return edge(Math.round(maxF * 10000), 10000);
        return e;
    }

    function fitPair(a, b, maxSum) {
        var fa = a.n / a.d;
        var fb = b.n / b.d;
        var s;
        if (fa + fb <= maxSum) return [a, b];
        s = maxSum / (fa + fb);
        return [edge(Math.round(fa * s * 10000), 10000), edge(Math.round(fb * s * 10000), 10000)];
    }

    var PRESETS = [
        {
            id: "ads",
            name: "Ads",
            labelIndex: 1,
            label: "Ads",
            ratioW: 9,
            ratioH: 16,
            column: true,
            top: edge(288, 1920),
            bottom: edge(672, 1920),
            left: edge(120, 1080),
            right: edge(192, 1080),
            step: edge(840, 1920),
            rightBelow: edge(300, 1080),
            tip: "15% top, 35% bottom. Red."
        },
        {
            id: "disclaimer",
            name: "Disclaimer",
            labelIndex: 11,
            label: "Disclaimer",
            ratioW: 9,
            ratioH: 16,
            column: true,
            top: edge(288, 1920),
            bottom: edge(768, 1920),
            left: edge(120, 1080),
            right: edge(192, 1080),
            step: edge(840, 1920),
            rightBelow: edge(300, 1080),
            tip: "Bottom 40%. Orange."
        },
        {
            id: "tiktok",
            name: "TikTok",
            labelIndex: 14,
            label: "TikTok",
            ratioW: 9,
            ratioH: 16,
            column: false,
            top: edge(10, 100),
            bottom: edge(22, 100),
            left: edge(5, 100),
            right: edge(13, 100),
            tip: "TikTok margins. Cyan."
        },
        {
            id: "reels",
            name: "Reels",
            labelIndex: 4,
            label: "Reels",
            ratioW: 9,
            ratioH: 16,
            column: false,
            top: edge(14, 100),
            bottom: edge(28, 100),
            left: edge(6, 100),
            right: edge(15, 100),
            tip: "Reels margins. Pink."
        },
        {
            id: "shorts",
            name: "Shorts",
            labelIndex: 2,
            label: "Shorts",
            ratioW: 9,
            ratioH: 16,
            column: false,
            top: edge(12, 100),
            bottom: edge(30, 100),
            left: edge(5, 100),
            right: edge(12, 100),
            tip: "Shorts margins. Yellow."
        },
        {
            id: "stories",
            name: "Stories",
            labelIndex: 10,
            label: "Stories",
            ratioW: 9,
            ratioH: 16,
            column: false,
            top: edge(14, 100),
            bottom: edge(20, 100),
            left: edge(6, 100),
            right: edge(6, 100),
            tip: "Stories margins. Purple."
        }
    ];

    function preset(id) {
        var i;
        for (i = 0; i < PRESETS.length; i++) {
            if (PRESETS[i].id === id) return PRESETS[i];
        }
        return null;
    }

    function normalize(raw) {
        var top, bottom, left, right, rightBelow, step, pair, column;
        var stepF, topF, botF;
        var opacity, color, ratioW, ratioH, name;
        raw = raw || {};
        top = clampEdge(asEdge(raw.top, 288, 1920), 0.8);
        bottom = clampEdge(asEdge(raw.bottom, 672, 1920), 0.8);
        left = clampEdge(asEdge(raw.left, 120, 1080), 0.8);
        right = clampEdge(asEdge(raw.right, 192, 1080), 0.8);
        rightBelow = clampEdge(asEdge(raw.rightBelow, right.n, right.d), 0.8);
        step = clampEdge(asEdge(raw.step, 0, 1), 1);
        pair = fitPair(top, bottom, 0.9);
        top = pair[0];
        bottom = pair[1];
        pair = fitPair(left, right, 0.9);
        left = pair[0];
        right = pair[1];
        pair = fitPair(left, rightBelow, 0.9);
        rightBelow = pair[1];
        column = !!raw.column;
        stepF = step.n / step.d;
        topF = top.n / top.d;
        botF = bottom.n / bottom.d;
        if (!column || stepF <= topF + 0.02 || stepF >= 1 - botF - 0.02) column = false;
        opacity = Math.round(Number(raw.opacity));
        if (!isFinite(opacity)) opacity = 35;
        if (opacity < 0) opacity = 0;
        if (opacity > 100) opacity = 100;
        color = String(raw.color || "#ff3b4e");
        if (!/^#[0-9A-Fa-f]{6}$/.test(color)) color = "#ff3b4e";
        ratioW = Math.round(Number(raw.ratioW));
        ratioH = Math.round(Number(raw.ratioH));
        if (!ratioW || ratioW < 1) ratioW = 9;
        if (!ratioH || ratioH < 1) ratioH = 16;
        name = String(raw.name || "Zone").replace(/^\s+|\s+$/g, "");
        if (!name) name = "Zone";
        if (name.length > 40) name = name.substring(0, 40);
        var swatch = Math.round(Number(raw.swatch != null ? raw.swatch : raw.labelIndex));
        if (!swatch || swatch < 1 || swatch > 16) swatch = 1;
        return {
            id: String(raw.id || ""),
            name: name,
            swatch: swatch,
            ratioW: ratioW,
            ratioH: ratioH,
            column: column,
            top: top,
            bottom: bottom,
            left: left,
            right: right,
            step: step,
            rightBelow: rightBelow,
            color: color,
            opacity: opacity,
            guide: raw.guide !== false && raw.guide !== "false",
            lock: raw.lock === true || raw.lock === "true"
        };
    }

    function pieces(raw) {
        var s = normalize(raw);
        if (!s.column) {
            return [{ top: s.top, bottom: s.bottom, left: s.left, right: s.right }];
        }
        return [
            { top: s.top, bottom: edge(s.step.d - s.step.n, s.step.d), left: s.left, right: s.right },
            { top: s.step, bottom: s.bottom, left: s.left, right: s.rightBelow }
        ];
    }

    function safeBoxes(w, h, raw) {
        var list = pieces(raw);
        var out = [];
        var i, p, x, y, rw, bh;
        for (i = 0; i < list.length; i++) {
            p = list[i];
            x = w * p.left.n / p.left.d;
            y = h * p.top.n / p.top.d;
            rw = w * p.right.n / p.right.d;
            bh = h * p.bottom.n / p.bottom.d;
            out.push({ x: x, y: y, w: w - x - rw, h: h - y - bh });
        }
        return out;
    }

    function bars(raw) {
        var s = normalize(raw);
        function pc(e) { return e.n / e.d * 100; }
        return {
            top: pc(s.top),
            bottom: pc(s.bottom),
            left: pc(s.left),
            right: pc(s.right),
            rightBelow: pc(s.column ? s.rightBelow : s.right),
            step: pc(s.column ? s.step : s.top),
            column: s.column
        };
    }

    function exprSize(p) {
        var w = "thisComp.width-(thisComp.width*" + p.left.n + "/" + p.left.d + ")-(thisComp.width*" + p.right.n + "/" + p.right.d + ")";
        var h = "thisComp.height-(thisComp.height*" + p.top.n + "/" + p.top.d + ")-(thisComp.height*" + p.bottom.n + "/" + p.bottom.d + ")";
        return "[" + w + "," + h + "]";
    }

    function exprPos(p) {
        var x = "((thisComp.width*" + p.left.n + "/" + p.left.d + ")-(thisComp.width*" + p.right.n + "/" + p.right.d + "))/2";
        var y = "((thisComp.height*" + p.top.n + "/" + p.top.d + ")-(thisComp.height*" + p.bottom.n + "/" + p.bottom.d + "))/2";
        return "[" + x + "," + y + "]";
    }

    function one(e) {
        var n = Math.round(e.n / e.d * 1000) / 10;
        if (n === Math.round(n)) return String(Math.round(n));
        return String(n);
    }

    function formatPercent(e) {
        if (!e || !e.d) return "0";
        return one(e);
    }

    function edgeFromPercent(text, max) {
        var v = parseFloat(String(text == null ? "" : text).replace(",", "."));
        if (max == null) max = 80;
        if (!isFinite(v)) v = 0;
        if (v < 0) v = 0;
        if (v > max) v = max;
        return edge(Math.round(v * 10), 1000);
    }

    function comment(raw) {
        var s = normalize(raw);
        var t = "top " + one(s.top) + "%  bottom " + one(s.bottom) + "%  left " + one(s.left) + "%  right " + one(s.right) + "%";
        if (s.column) t += "  right " + one(s.rightBelow) + "% below " + one(s.step) + "%";
        return t;
    }

    function layerName(raw) {
        return "Zone / " + normalize(raw).name;
    }

    return {
        presets: PRESETS,
        preset: preset,
        normalize: normalize,
        pieces: pieces,
        safeBoxes: safeBoxes,
        bars: bars,
        exprSize: exprSize,
        exprPos: exprPos,
        formatPercent: formatPercent,
        edgeFromPercent: edgeFromPercent,
        comment: comment,
        layerName: layerName
    };
})();

if (typeof module !== "undefined" && module.exports) module.exports = ZONES;
if (typeof $ !== "undefined" && $.global) $.global.ZONES = ZONES;
