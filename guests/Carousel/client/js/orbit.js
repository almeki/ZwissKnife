/*
 * Orbit math for the Carousel panel and the After Effects host.
 * Radius is the 3D orbit around a center. Visible cards sit evenly on
 * that circle (360° / Visible), one in front. Extra cards wait at the
 * far back and swap in after a full turn. Scroll wraps.
 */

function carouselQuote(name) {
    return String(name || "Carousel").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function carouselVisibleOf(visible, count) {
    var n = count < 1 ? 1 : count;
    var vis = Math.round(Number(visible));
    if (!(vis >= 1)) vis = 3;
    if (vis > n) vis = n;
    return vis;
}

function carouselSlot(index, count, scroll) {
    var n = count < 1 ? 1 : count;
    var d = index - ((scroll == null ? 1 : scroll) - 1);
    if (!(n > 1)) return d;
    return d - n * Math.round(d / n);
}

function carouselMaxSlot(visible, count) {
    return (carouselVisibleOf(visible, count) - 1) / 2;
}

function carouselOffset(visible, count) {
    return 0;
}

function carouselLeftMax(visible, count) {
    var vis = carouselVisibleOf(visible, count);
    return vis % 2 === 0 ? vis / 2 - 1 : (vis - 1) / 2;
}

function carouselRightMax(visible, count) {
    var vis = carouselVisibleOf(visible, count);
    return vis % 2 === 0 ? vis / 2 : (vis - 1) / 2;
}

function carouselHideAfter(visible, count) {
    return carouselMaxSlot(visible, count) + 1;
}

function carouselShow(slot, visible, count) {
    var vis = carouselVisibleOf(visible, count);
    var place = Number(slot);
    var leftMax = carouselLeftMax(vis, count);
    var rightMax = carouselRightMax(vis, count);
    var hideLeft = leftMax + 1;
    var hideRight = rightMax + 1;
    if (place >= -leftMax && place <= rightMax) return 1;
    if (place > rightMax && place < hideRight) {
        return 1 - (place - rightMax) / Math.max(hideRight - rightMax, 0.001);
    }
    if (place < -leftMax && place > -hideLeft) {
        return 1 - (-leftMax - place) / Math.max(hideLeft - leftMax, 0.001);
    }
    return 0;
}

function carouselHeroFromSlot(slot) {
    var a = Math.abs(Number(slot));
    if (!(a < 1)) return 0;
    return 1 - a;
}

function carouselStep(visible, count) {
    return 360 / Math.max(carouselVisibleOf(visible, count), 1);
}

function carouselPlaceFromSlot(slot, visible, count) {
    return Number(slot);
}

function carouselAngleFromSlot(slot, visible, count) {
    var a = Number(slot) * carouselStep(visible, count);
    if (a > 180) a = 180;
    if (a < -180) a = -180;
    return a;
}

function carouselPointFromSlot(slot, radius, depth, pull, visible, count) {
    var vis = carouselVisibleOf(visible, count);
    var place = Number(slot);
    var a = carouselAngleFromSlot(place, vis, count);
    var t = a * Math.PI / 180;
    var sn = Math.sin(t);
    var cs = Math.cos(t);
    var hero = carouselHeroFromSlot(place);
    var side = place < -0.0001 ? -1 : (place > 0.0001 ? 1 : 0);
    var R = Number(radius);
    var D = Number(depth);
    if (!isFinite(R) || R < 0) R = 0;
    if (!isFinite(D) || D < 0) D = 0;
    return {
        x: sn * R,
        y: 0,
        z: (1 - cs) * (R + D) - pull * hero,
        sn: sn,
        cs: cs,
        hero: hero,
        side: side,
        show: carouselShow(slot, vis, count)
    };
}

function carouselPoint(index, count, scroll, radius, depth, pull, visible) {
    return carouselPointFromSlot(carouselSlot(index, count, scroll), radius, depth, pull, visible, count);
}

function carouselScale(grow, hero) {
    var extra = Number(grow);
    var k;
    if (!isFinite(extra)) extra = 0;
    k = 1 + (extra / 100) * hero;
    if (k < 0.02) k = 0.02;
    return k;
}

function carouselBackOpacity(opacity, hero) {
    var amount = Number(opacity);
    var h = Number(hero);
    if (!isFinite(amount)) amount = 100;
    if (amount < 0) amount = 0;
    if (amount > 100) amount = 100;
    if (!isFinite(h)) h = 0;
    if (h < 0) h = 0;
    if (h > 1) h = 1;
    return h + (1 - h) * (amount / 100);
}

function carouselAngleLines(name, count, fromParent) {
    var layer = carouselQuote(name);
    var n = Math.round(Number(count));
    var indexOf = fromParent ? "thisLayer.parent.effect(\"Carousel Index\")(1)" : "effect(\"Carousel Index\")(1)";
    if (!(n >= 1)) n = 1;
    return [
        "var s = thisComp.layer(\"" + layer + "\");",
        "var n = " + n + ";",
        "var i = " + indexOf + ";",
        "var lag = s.effect(\"Lag\")(1);",
        "var vis = Math.min(n, Math.max(1, Math.round(s.effect(\"Visible\")(1))));",
        "var leftMax = vis % 2 == 0 ? vis / 2 - 1 : (vis - 1) / 2;",
        "var rightMax = vis % 2 == 0 ? vis / 2 : (vis - 1) / 2;",
        "var step = 360 / Math.max(vis, 1);",
        "var hideLeft = leftMax + 1;",
        "var hideRight = rightMax + 1;",
        "var frame = thisComp.frameDuration;",
        "var now = s.effect(\"Scroll\")(1);",
        "var look = Math.max(n, 1) * Math.max(lag, 0) * frame;",
        "var ago = look > 0 ? s.effect(\"Scroll\")(1).valueAtTime(time - look) : now;",
        "var vel = now - ago;",
        "var shown = now - 1;",
        "var behind = 0;",
        "var dlt = 0;",
        "if (vel > 0.0001) {",
        "dlt = shown - i;",
        "behind = ((dlt % n) + n) % n;",
        "} else if (vel < -0.0001) {",
        "dlt = i - shown;",
        "behind = ((dlt % n) + n) % n;",
        "}",
        "var delay = behind * lag * frame;",
        "var scroll = s.effect(\"Scroll\")(1).valueAtTime(time - delay);",
        "var slot = i - (scroll - 1);",
        "slot = slot - n * Math.round(slot / Math.max(n, 1));",
        "var place = slot;",
        "var side = place < -0.0001 ? -1 : (place > 0.0001 ? 1 : 0);",
        "var a = place * step;",
        "if (a > 180) a = 180;",
        "if (a < -180) a = -180;",
        "var t = a * Math.PI / 180;",
        "var sn = Math.sin(t);",
        "var cs = Math.cos(t);",
        "var hero = Math.max(0, 1 - Math.abs(place));",
        "var show = 0;",
        "if (place >= -leftMax && place <= rightMax) show = 1;",
        "else if (place > rightMax && place < hideRight) show = 1 - (place - rightMax) / Math.max(hideRight - rightMax, 0.001);",
        "else if (place < -leftMax && place > -hideLeft) show = 1 - (-leftMax - place) / Math.max(hideLeft - leftMax, 0.001);"
    ];
}

function carouselPositionExpr(name, count) {
    var lines = ["// carousel-orbit"].concat(carouselAngleLines(name, count));
    lines.push("var R = Math.max(0, s.effect(\"Radius\")(1));");
    lines.push("var D = Math.max(0, s.effect(\"Depth\")(1));");
    lines.push("var pull = s.effect(\"Pull\")(1);");
    lines.push("var p = [sn * R, 0, (1 - cs) * (R + D) - pull * hero];");
    lines.push("value.length > 2 ? p : [p[0], p[1]];");
    return lines.join("\n");
}

function carouselTurnExpr(name, count) {
    var lines = ["// carousel-orbit"].concat(carouselAngleLines(name, count));
    lines.push("side * (1 - hero) * s.effect(\"Turn\")(1);");
    return lines.join("\n");
}

function carouselScaleExpr(name, count) {
    var lines = ["// carousel-orbit"].concat(carouselAngleLines(name, count));
    lines.push("var grow = s.effect(\"Grow\")(1) / 100;");
    lines.push("var k = Math.max(0.02, 1 + grow * hero);");
    lines.push("var v = value;");
    lines.push("v.length > 2 ? [v[0] * k, v[1] * k, v[2]] : [v[0] * k, v[1] * k];");
    return lines.join("\n");
}

function carouselOpacityExpr(name, count) {
    var lines = ["// carousel-orbit"].concat(carouselAngleLines(name, count));
    lines.push("var op = s.effect(\"Opacity\")(1) / 100;");
    lines.push("value * show * (hero + (1 - hero) * op);");
    return lines.join("\n");
}

function carouselPlayClockLines() {
    return [
        "var clock = time - delay;",
        "var fade = Math.max(0, s.effect(\"Fade\")(1)) * frame;",
        "var reset = 1;",
        "try { reset = s.effect(\"Reset\")(1); } catch (errReset) { reset = 1; }",
        "function slotAt(t) {",
        "var sc = now.valueAtTime(t);",
        "var d = i - (sc - 1);",
        "return d - n * Math.round(d / Math.max(n, 1));",
        "}",
        "function nearAt(t) { return Math.abs(slotAt(t)) < 0.5; }",
        "function parked(v) {",
        "var d = i - (v - 1);",
        "d = d - n * Math.round(d / Math.max(n, 1));",
        "return Math.abs(d) < 0.02;",
        "}",
        "function arrivalAt(t) {",
        "var ki = now.numKeys > 0 ? now.nearestKey(t).index : 0;",
        "var firstPark = -1;",
        "if (ki > 0 && now.key(ki).time > t) ki--;",
        "while (ki >= 1 && parked(now.key(ki).value)) {",
        "firstPark = now.key(ki).time;",
        "ki--;",
        "}",
        "if (firstPark >= 0) return firstPark;",
        "if (now.numKeys > 0) return -1;",
        "if (parked(now.valueAtTime(t))) return 0;",
        "return -1;",
        "}",
        "function lastStay(t) {",
        "var ki = now.numKeys > 0 ? now.nearestKey(t).index : 0;",
        "var firstPark = -1;",
        "var hit = arrivalAt(t);",
        "if (hit >= 0) return hit;",
        "if (ki > 0 && now.key(ki).time > t) ki--;",
        "while (ki >= 1) {",
        "if (parked(now.key(ki).value)) {",
        "firstPark = now.key(ki).time;",
        "ki--;",
        "while (ki >= 1 && parked(now.key(ki).value)) {",
        "firstPark = now.key(ki).time;",
        "ki--;",
        "}",
        "return firstPark;",
        "}",
        "ki--;",
        "}",
        "if (now.numKeys > 0) return -1;",
        "if (parked(now.valueAtTime(t))) return 0;",
        "return -1;",
        "}",
        "function leaveAt(t) {",
        "var arrivedL = lastStay(t);",
        "var loL = 0;",
        "var hiL = t;",
        "var midL = 0;",
        "var guardL = 0;",
        "if (arrivedL < 0) return -1;",
        "if (nearAt(t)) return t;",
        "loL = arrivedL;",
        "while (hiL - loL > frame && guardL < 24) {",
        "midL = (loL + hiL) / 2;",
        "if (nearAt(midL)) loL = midL;",
        "else hiL = midL;",
        "guardL++;",
        "}",
        "return loL;",
        "}",
        "function heldPlay(t) {",
        "var arrivedH = lastStay(t);",
        "var leftH = leaveAt(t);",
        "if (arrivedH < 0 || leftH < 0) return 0;",
        "return Math.max(0, leftH - arrivedH);",
        "}"
    ];
}

function carouselPlayExpr(name, count) {
    var lines = ["// carousel-orbit-play"].concat(carouselAngleLines(name, count), carouselPlayClockLines());
    lines.push("var play = 0;");
    lines.push("var arrived = -1;");
    lines.push("if (nearAt(clock)) {");
    lines.push("arrived = arrivalAt(clock);");
    lines.push("if (arrived >= 0) play = Math.max(0, clock - arrived);");
    lines.push("} else if (nearAt(clock - fade)) {");
    lines.push("var lo2 = clock - fade;");
    lines.push("var hi2 = clock;");
    lines.push("var guard2 = 0;");
    lines.push("var mid2 = 0;");
    lines.push("while (hi2 - lo2 > frame && guard2 < 24) {");
    lines.push("mid2 = (lo2 + hi2) / 2;");
    lines.push("if (nearAt(mid2)) lo2 = mid2;");
    lines.push("else hi2 = mid2;");
    lines.push("guard2++;");
    lines.push("}");
    lines.push("arrived = arrivalAt(lo2);");
    lines.push("if (arrived >= 0) play = Math.max(0, lo2 - arrived);");
    lines.push("} else if (reset < 0.5) {");
    lines.push("play = heldPlay(clock);");
    lines.push("}");
    lines.push("var dur = 0;");
    lines.push("try { dur = thisLayer.source.duration; } catch (err) { dur = 0; }");
    lines.push("if (dur > frame) play = play % dur;");
    lines.push("play;");
    return lines.join("\n");
}

function carouselPosterMapExpr(name, count) {
    var lines = ["// carousel-orbit-poster-map"].concat(carouselAngleLines(name, count, true), carouselPlayClockLines());
    lines.push("var play = 0;");
    lines.push("var arrived = -1;");
    lines.push("if (reset < 0.5) {");
    lines.push("if (nearAt(clock)) {");
    lines.push("arrived = arrivalAt(clock);");
    lines.push("if (arrived >= 0) play = Math.max(0, clock - arrived);");
    lines.push("} else play = heldPlay(clock);");
    lines.push("}");
    lines.push("var dur = 0;");
    lines.push("try { dur = thisLayer.source.duration; } catch (err) { dur = 0; }");
    lines.push("if (dur > frame) play = play % dur;");
    lines.push("play;");
    return lines.join("\n");
}

function carouselSatExpr(name, count, fromParent) {
    var lines = ["// carousel-orbit-sat"].concat(carouselAngleLines(name, count, fromParent));
    lines.push("s.effect(\"Saturation\")(1) * (1 - hero);");
    return lines.join("\n");
}

function carouselBlurExpr(name, count, fromParent) {
    var lines = ["// carousel-orbit-blur"].concat(carouselAngleLines(name, count, fromParent));
    lines.push("s.effect(\"Blur\")(1) * (1 - hero);");
    return lines.join("\n");
}

function carouselPosterExpr(name, count) {
    var lines = ["// carousel-orbit-poster"].concat(carouselAngleLines(name, count, true));
    lines.push("var clock = time - delay;");
    lines.push("var fade = Math.max(0, s.effect(\"Fade\")(1)) * frame;");
    lines.push("function slotAt(t) {");
    lines.push("var sc = now.valueAtTime(t);");
    lines.push("var d = i - (sc - 1);");
    lines.push("return d - n * Math.round(d / Math.max(n, 1));");
    lines.push("}");
    lines.push("function insideAt(t) { return Math.abs(slotAt(t)) < 0.5; }");
    lines.push("var cover = 0;");
    lines.push("if (!insideAt(clock) && insideAt(clock - fade)) {");
    lines.push("var lo2 = clock - fade;");
    lines.push("var hi2 = clock;");
    lines.push("var guard2 = 0;");
    lines.push("var mid2 = 0;");
    lines.push("while (hi2 - lo2 > frame && guard2 < 24) {");
    lines.push("mid2 = (lo2 + hi2) / 2;");
    lines.push("if (insideAt(mid2)) lo2 = mid2;");
    lines.push("else hi2 = mid2;");
    lines.push("guard2++;");
    lines.push("}");
    lines.push("if (fade > 0) cover = Math.max(0, Math.min(100, (clock - lo2) / fade * 100));");
    lines.push("}");
    lines.push("cover;");
    return lines.join("\n");
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        carouselQuote: carouselQuote,
        carouselVisibleOf: carouselVisibleOf,
        carouselSlot: carouselSlot,
        carouselMaxSlot: carouselMaxSlot,
        carouselOffset: carouselOffset,
        carouselLeftMax: carouselLeftMax,
        carouselRightMax: carouselRightMax,
        carouselHideAfter: carouselHideAfter,
        carouselStep: carouselStep,
        carouselPlaceFromSlot: carouselPlaceFromSlot,
        carouselAngleFromSlot: carouselAngleFromSlot,
        carouselShow: carouselShow,
        carouselHeroFromSlot: carouselHeroFromSlot,
        carouselPointFromSlot: carouselPointFromSlot,
        carouselPoint: carouselPoint,
        carouselScale: carouselScale,
        carouselBackOpacity: carouselBackOpacity,
        carouselPositionExpr: carouselPositionExpr,
        carouselTurnExpr: carouselTurnExpr,
        carouselScaleExpr: carouselScaleExpr,
        carouselOpacityExpr: carouselOpacityExpr,
        carouselPlayExpr: carouselPlayExpr,
        carouselPosterMapExpr: carouselPosterMapExpr,
        carouselPosterExpr: carouselPosterExpr,
        carouselSatExpr: carouselSatExpr,
        carouselBlurExpr: carouselBlurExpr
    };
}

if (typeof $ !== "undefined" && $.global) {
    $.global.carouselQuote = carouselQuote;
    $.global.carouselVisibleOf = carouselVisibleOf;
    $.global.carouselSlot = carouselSlot;
    $.global.carouselMaxSlot = carouselMaxSlot;
    $.global.carouselOffset = carouselOffset;
    $.global.carouselLeftMax = carouselLeftMax;
    $.global.carouselRightMax = carouselRightMax;
    $.global.carouselHideAfter = carouselHideAfter;
    $.global.carouselStep = carouselStep;
    $.global.carouselPlaceFromSlot = carouselPlaceFromSlot;
    $.global.carouselAngleFromSlot = carouselAngleFromSlot;
    $.global.carouselShow = carouselShow;
    $.global.carouselHeroFromSlot = carouselHeroFromSlot;
    $.global.carouselPointFromSlot = carouselPointFromSlot;
    $.global.carouselPoint = carouselPoint;
    $.global.carouselScale = carouselScale;
    $.global.carouselBackOpacity = carouselBackOpacity;
    $.global.carouselPositionExpr = carouselPositionExpr;
    $.global.carouselTurnExpr = carouselTurnExpr;
    $.global.carouselScaleExpr = carouselScaleExpr;
    $.global.carouselOpacityExpr = carouselOpacityExpr;
    $.global.carouselPlayExpr = carouselPlayExpr;
    $.global.carouselPosterMapExpr = carouselPosterMapExpr;
    $.global.carouselPosterExpr = carouselPosterExpr;
    $.global.carouselSatExpr = carouselSatExpr;
    $.global.carouselBlurExpr = carouselBlurExpr;
}
