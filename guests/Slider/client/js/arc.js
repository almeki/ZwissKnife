/*
 * Arc math for the Slider panel and the After Effects host.
 * Angles are degrees. Y grows downward, same as a composition.
 * bend: "hill" | "valley" | "right" | "left" or 0..3.
 * Scroll is the slide at the crown, counting from 1. 1 is the first slide.
 * The anchor sits on the circumference. Rotation is the path tangent,
 * the same angle After Effects uses for auto-orient along a path.
 */

function sliderBendId(bend) {
    if (bend === "valley") return 1;
    if (bend === "right") return 2;
    if (bend === "left") return 3;
    if (bend === "hill") return 0;
    var n = Math.round(Number(bend));
    if (n === 1) return 1;
    if (n === 2) return 2;
    if (n === 3) return 3;
    return 0;
}

function sliderBendName(bend) {
    var id = sliderBendId(bend);
    if (id === 1) return "valley";
    if (id === 2) return "right";
    if (id === 3) return "left";
    return "hill";
}

function sliderTangent(bend, angleDeg) {
    var id = sliderBendId(bend);
    if (id === 1) return -angleDeg;
    if (id === 2) return 90 + angleDeg;
    if (id === 3) return 90 - angleDeg;
    return angleDeg;
}

function sliderStep(span, count) {
    var n = count < 1 ? 1 : count;
    var use = n <= 1 ? 1 : (n - 1);
    return span / use;
}

function sliderAngle(index, count, span, scroll, nudge) {
    var step = sliderStep(span, count);
    var shown = (scroll == null ? 1 : scroll) - 1;
    return (index - shown + (nudge || 0)) * step;
}

function sliderPoint(bend, radius, angleDeg) {
    var id = sliderBendId(bend);
    var t = angleDeg * Math.PI / 180;
    var sn = Math.sin(t);
    var cs = Math.cos(t);
    var bow = radius * (1 - cs);
    var x;
    var y;
    /* Crown stays at the origin, so a bigger radius spreads the slides
       out from the middle instead of carrying the whole row up or down. */
    if (id === 1) {
        x = sn * radius;
        y = -bow;
    } else if (id === 2) {
        x = -bow;
        y = sn * radius;
    } else if (id === 3) {
        x = bow;
        y = sn * radius;
    } else {
        x = sn * radius;
        y = bow;
    }
    return {
        x: x,
        y: y,
        rot: sliderTangent(id, angleDeg)
    };
}

function sliderNear(angleDeg, spanDeg) {
    var spread = Math.abs(spanDeg);
    var away;
    if (!(spread > 0.001)) return Math.abs(angleDeg) < 0.001 ? 1 : 0;
    away = Math.abs(angleDeg) / spread;
    if (away > 1) away = 1;
    return 1 - away;
}

function sliderHero(angleDeg, spanDeg, count) {
    var step = Math.abs(sliderStep(spanDeg, count));
    var along;
    if (!(step > 0.0001)) return Math.abs(angleDeg) < 0.0001 ? 1 : 0;
    along = Math.abs(angleDeg) / step;
    if (along >= 1) return 0;
    return 1 - along;
}

function sliderSpreadAngle(angleDeg, spanDeg, count, spread) {
    var amount = Number(spread);
    var step;
    var side;
    if (!isFinite(amount) || amount === 0) return angleDeg;
    step = sliderStep(spanDeg, count);
    side = angleDeg < -0.0001 ? -1 : (angleDeg > 0.0001 ? 1 : 0);
    return angleDeg + side * (amount / 100) * step * (1 - sliderHero(angleDeg, spanDeg, count));
}

function sliderLift(bend, radius, placedDeg, slotDeg, spanDeg, lift, count) {
    var amount = Number(lift);
    var dist;
    var id;
    var t;
    var sn;
    var cs;
    if (!isFinite(amount) || amount === 0) return { x: 0, y: 0 };
    dist = (amount / 100) * radius * 0.1 * sliderHero(slotDeg, spanDeg, count);
    id = sliderBendId(bend);
    t = placedDeg * Math.PI / 180;
    sn = Math.sin(t);
    cs = Math.cos(t);
    if (id === 1) return { x: sn * dist, y: cs * dist };
    if (id === 2) return { x: cs * dist, y: sn * dist };
    if (id === 3) return { x: -cs * dist, y: sn * dist };
    return { x: sn * dist, y: -cs * dist };
}

function sliderScale(depth, angleDeg, spanDeg, grow, count) {
    var spread = Math.abs(spanDeg);
    var away;
    var extra = Number(grow);
    var k;
    if (!isFinite(extra)) extra = 0;
    if (!(spread > 0.001)) return Math.max(0.02, 1 + (extra / 100) * sliderHero(angleDeg, spanDeg, count));
    away = Math.abs(angleDeg) / spread;
    if (away > 1) away = 1;
    k = (1 - (depth / 100) * away) * (1 + (extra / 100) * sliderHero(angleDeg, spanDeg, count));
    if (k < 0.02) k = 0.02;
    return k;
}

function sliderHeroLines() {
    return [
        "var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));",
        "var side = a < -0.0001 ? -1 : (a > 0.0001 ? 1 : 0);",
        "var u = a + side * (s.effect(\"Spread\")(1) / 100) * step * (1 - hero);"
    ];
}

function sliderAppendSpan(oldSpan, oldN, newN) {
    var gap;
    if (!(newN > oldN) || !(oldN >= 1)) return oldSpan;
    gap = oldN <= 1 ? oldSpan : oldSpan / (oldN - 1);
    return gap * (newN - 1);
}

function sliderQuote(name) {
    return String(name || "Slider").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function sliderAngleLines(name, count, fromParent) {
    var layer = sliderQuote(name);
    var n = Math.round(Number(count));
    var indexOf = fromParent ? "thisLayer.parent.effect(\"Arc Index\")(1)" : "effect(\"Arc Index\")(1)";
    var nudgeOf = fromParent ? "thisLayer.parent.effect(\"Arc Nudge\")(1)" : "effect(\"Arc Nudge\")(1)";
    if (!(n >= 1)) n = 1;
    return [
        "var s = thisComp.layer(\"" + layer + "\");",
        "var span = s.effect(\"Span\")(1);",
        "var n = " + n + ";",
        "var i = " + indexOf + ";",
        "var nudge = " + nudgeOf + ";",
        "var lag = s.effect(\"Lag\")(1);",
        "var step = span / Math.max(n - 1, 1);",
        "var frame = thisComp.frameDuration;",
        "var now = s.effect(\"Scroll\")(1);",
        "var look = Math.max(n - 1, 1) * Math.max(lag, 0) * frame;",
        "var ago = look > 0 ? s.effect(\"Scroll\")(1).valueAtTime(time - look) : now;",
        "var vel = now - ago;",
        "var shown = now - 1;",
        "var behind = 0;",
        "if (vel > 0.0001) behind = Math.max(0, shown - i);",
        "else if (vel < -0.0001) behind = Math.max(0, i - shown);",
        "var delay = behind * lag * frame;",
        "var scroll = s.effect(\"Scroll\")(1).valueAtTime(time - delay);",
        "var a = (i - (scroll - 1) + nudge) * step;"
    ];
}

function sliderPlayExpr(name, count) {
    var lines = ["// slider-arc-play"].concat(sliderAngleLines(name, count));
    lines.push("var center = i + 1 + nudge;");
    lines.push("var clock = time - delay;");
    lines.push("var fade = Math.max(0, s.effect(\"Fade\")(1)) * frame;");
    lines.push("function nearAt(t) { return Math.abs(now.valueAtTime(t) - center) < 0.5; }");
    lines.push("function parked(v) { return Math.abs(v - center) < 0.02; }");
    lines.push("function arrivalAt(t) {");
    lines.push("var ki = now.numKeys > 0 ? now.nearestKey(t).index : 0;");
    lines.push("var firstPark = -1;");
    lines.push("if (ki > 0 && now.key(ki).time > t) ki--;");
    lines.push("while (ki >= 1 && parked(now.key(ki).value)) {");
    lines.push("firstPark = now.key(ki).time;");
    lines.push("ki--;");
    lines.push("}");
    lines.push("if (firstPark >= 0) return firstPark;");
    lines.push("if (now.numKeys > 0) return -1;");
    lines.push("if (parked(now.valueAtTime(t))) return 0;");
    lines.push("return -1;");
    lines.push("}");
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
    lines.push("}");
    lines.push("var dur = 0;");
    lines.push("try { dur = thisLayer.source.duration; } catch (err) { dur = 0; }");
    lines.push("if (dur > frame) play = play % dur;");
    lines.push("play;");
    return lines.join("\n");
}

function sliderPosterExpr(name, count) {
    var lines = ["// slider-arc-poster"].concat(sliderAngleLines(name, count, true));
    lines.push("var center = i + 1 + nudge;");
    lines.push("var clock = time - delay;");
    lines.push("var fade = Math.max(0, s.effect(\"Fade\")(1)) * frame;");
    lines.push("function insideAt(t) { return Math.abs(now.valueAtTime(t) - center) < 0.5; }");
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

function sliderPositionExpr(name, part, bend, count) {
    var lines = ["// slider-arc"].concat(sliderAngleLines(name, count));
    lines.push.apply(lines, sliderHeroLines());
    lines.push("var R = Math.max(1, s.effect(\"Radius\")(1));");
    lines.push("var bend = s.effect(\"Bend\")(1);");
    lines.push("var t = u * Math.PI / 180;");
    lines.push("var sn = Math.sin(t);");
    lines.push("var cs = Math.cos(t);");
    lines.push("var bow = R * (1 - cs);");
    lines.push("var bx = sn * R;");
    lines.push("var by = bow;");
    lines.push("if (bend >= 0.5) by = -bow;");
    lines.push("if (bend >= 1.5) { bx = -bow; by = sn * R; }");
    lines.push("if (bend >= 2.5) { bx = bow; by = sn * R; }");
    lines.push("var p = [bx, by];");
    lines.push("var rise = s.effect(\"Lift\")(1) / 100 * R * 0.1 * hero;");
    lines.push("var nx = sn;");
    lines.push("var ny = -cs;");
    lines.push("if (bend >= 0.5) ny = cs;");
    lines.push("if (bend >= 1.5) { nx = cs; ny = sn; }");
    lines.push("if (bend >= 2.5) nx = -cs;");
    lines.push("p = [p[0] + nx * rise, p[1] + ny * rise];");
    lines.push("var z = hero * s.effect(\"Z\")(1) + (1 - hero) * s.effect(\"Back\")(1);");
    if (part === "x") lines.push("p[0];");
    else if (part === "y") lines.push("p[1];");
    else if (part === "z") lines.push("z;");
    else lines.push("value.length > 2 ? [p[0], p[1], z] : p;");
    return lines.join("\n");
}

function sliderTurnExpr(name, count, axis) {
    var lines = ["// slider-arc-turn"].concat(sliderAngleLines(name, count));
    var knob = axis === "y" ? "Turn Y" : "Turn X";
    lines.push("var dist = Math.abs(a) / Math.max(Math.abs(step), 0.001);");
    lines.push("var fly = dist > 0 && dist < 1 ? Math.sin(dist * Math.PI) : 0;");
    lines.push("var side = a < -0.0001 ? -1 : (a > 0.0001 ? 1 : 0);");
    lines.push("value + side * fly * s.effect(\"" + knob + "\")(1);");
    return lines.join("\n");
}

function sliderRotationExpr(name, bend, count) {
    var lines = ["// slider-arc"].concat(sliderAngleLines(name, count));
    lines.push.apply(lines, sliderHeroLines());
    lines.push("var tilt = s.effect(\"Tilt\")(1) / 100;");
    lines.push("var bend = s.effect(\"Bend\")(1);");
    lines.push("var tang = u;");
    lines.push("if (bend >= 0.5) tang = -u;");
    lines.push("if (bend >= 1.5) tang = 90 + u;");
    lines.push("if (bend >= 2.5) tang = 90 - u;");
    lines.push("value + tang * tilt;");
    return lines.join("\n");
}

function sliderScaleExpr(name, count) {
    var lines = ["// slider-arc"].concat(sliderAngleLines(name, count));
    lines.push("var depth = s.effect(\"Depth\")(1) / 100;");
    lines.push("var grow = s.effect(\"Grow\")(1) / 100;");
    lines.push("var reach = Math.max(Math.abs(span), 0.001);");
    lines.push("var away = Math.min(Math.abs(a) / reach, 1);");
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push("var k = Math.max(0.02, (1 - depth * away) * (1 + grow * hero));");
    lines.push("var v = value;");
    lines.push("v.length > 2 ? [v[0] * k, v[1] * k, v[2]] : [v[0] * k, v[1] * k];");
    return lines.join("\n");
}

function sliderCenterExpr(name, count, mode) {
    var lines = ["// slider-arc-fx"].concat(sliderAngleLines(name, count));
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push(mode === "sides" ? "value * (1 - hero);" : "value * hero;");
    return lines.join("\n");
}

function sliderSatExpr(name, count, fromParent) {
    var lines = ["// slider-arc-sat"].concat(sliderAngleLines(name, count, fromParent));
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push("s.effect(\"Saturation\")(1) * (1 - hero);");
    return lines.join("\n");
}

function sliderBlurExpr(name, count, fromParent) {
    var lines = ["// slider-arc-blur"].concat(sliderAngleLines(name, count, fromParent));
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push("s.effect(\"Blur\")(1) * (1 - hero);");
    return lines.join("\n");
}

function sliderStrokeOpacityExpr(name, count) {
    var lines = ["// slider-arc-stroke"].concat(sliderAngleLines(name, count));
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push("(s.effect(\"Outline\")(1) > 0.05 ? hero : 0) * 100;");
    return lines.join("\n");
}

function sliderStrokePathExpr(name) {
    var layer = sliderQuote(name);
    return "// slider-arc-stroke\nvar w = thisComp.layer(\"" + layer + "\").effect(\"Outline\")(1);\nvar r = sourceRectAtTime(time, false);\nvar d = Math.max(0, w) / 2;\nd = Math.min(d, Math.max(0, Math.min(r.width, r.height) / 2 - 0.5));\nvar L = r.left + d;\nvar T = r.top + d;\nvar R = r.left + r.width - d;\nvar B = r.top + r.height - d;\ncreatePath([[L, T], [R, T], [R, B], [L, B]], [], [], true);";
}

function sliderStrokeSizeExpr(name) {
    var layer = sliderQuote(name);
    return "// slider-arc-stroke-pad\nvar w = thisComp.layer(\"" + layer + "\").effect(\"Outline\")(1);\nvar g = thisComp.layer(\"" + layer + "\").effect(\"Glow Radius\")(1);\nMath.max(w * 3, g);";
}

function sliderStrokeSpreadExpr(name) {
    var layer = sliderQuote(name);
    return "// slider-arc-stroke\n-(thisComp.layer(\"" + layer + "\").effect(\"Outline\")(1));";
}

function sliderStrokeColorExpr(name) {
    var layer = sliderQuote(name);
    return "// slider-arc-stroke\nvar c = thisComp.layer(\"" + layer + "\").effect(\"Outline Color\")(1);\n[c[0], c[1], c[2], c.length > 3 ? c[3] : 1];";
}

function sliderStrokeGlowExpr(name, count) {
    var lines = ["// slider-arc-stroke"].concat(sliderAngleLines(name, count));
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push("(s.effect(\"Outline\")(1) > 0.05 ? hero : 0) * s.effect(\"Glow Radius\")(1);");
    return lines.join("\n");
}

function sliderStrokeGlowAmountExpr(name, count) {
    var lines = ["// slider-arc-stroke"].concat(sliderAngleLines(name, count));
    lines.push("var hero = Math.max(0, 1 - Math.abs(a) / Math.max(Math.abs(step), 0.001));");
    lines.push("(s.effect(\"Outline\")(1) > 0.05 ? hero : 0) * s.effect(\"Glow Exposure\")(1);");
    return lines.join("\n");
}

function sliderGuideExpr(name) {
    var layer = sliderQuote(name);
    return "// slider-arc\nvar r = Math.max(1, thisComp.layer(\"" + layer + "\").effect(\"Radius\")(1));\n[r * 2, r * 2];";
}

function sliderGuidePosExpr(name, part, bend) {
    var layer = sliderQuote(name);
    var lines = [
        "// slider-arc",
        "var r = Math.max(1, thisComp.layer(\"" + layer + "\").effect(\"Radius\")(1));",
        "var bend = thisComp.layer(\"" + layer + "\").effect(\"Bend\")(1);",
        "var px = 0;",
        "var py = r;",
        "if (bend >= 0.5) py = -r;",
        "if (bend >= 1.5) { px = -r; py = 0; }",
        "if (bend >= 2.5) px = r;",
        "var p = [px, py];"
    ];
    if (part === "x") lines.push("p[0];");
    else if (part === "y") lines.push("p[1];");
    else lines.push("p;");
    return lines.join("\n");
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        sliderBendId: sliderBendId,
        sliderBendName: sliderBendName,
        sliderTangent: sliderTangent,
        sliderStep: sliderStep,
        sliderAngle: sliderAngle,
        sliderPoint: sliderPoint,
        sliderNear: sliderNear,
        sliderSpreadAngle: sliderSpreadAngle,
        sliderLift: sliderLift,
        sliderScale: sliderScale,
        sliderAppendSpan: sliderAppendSpan,
        sliderPositionExpr: sliderPositionExpr,
        sliderTurnExpr: sliderTurnExpr,
        sliderPlayExpr: sliderPlayExpr,
        sliderPosterExpr: sliderPosterExpr,
        sliderRotationExpr: sliderRotationExpr,
        sliderScaleExpr: sliderScaleExpr,
        sliderCenterExpr: sliderCenterExpr,
        sliderSatExpr: sliderSatExpr,
        sliderBlurExpr: sliderBlurExpr,
        sliderStrokeOpacityExpr: sliderStrokeOpacityExpr,
        sliderStrokePathExpr: sliderStrokePathExpr,
        sliderStrokeSizeExpr: sliderStrokeSizeExpr,
        sliderStrokeSpreadExpr: sliderStrokeSpreadExpr,
        sliderStrokeColorExpr: sliderStrokeColorExpr,
        sliderStrokeGlowExpr: sliderStrokeGlowExpr,
        sliderStrokeGlowAmountExpr: sliderStrokeGlowAmountExpr,
        sliderGuideExpr: sliderGuideExpr,
        sliderGuidePosExpr: sliderGuidePosExpr
    };
}

if (typeof $ !== "undefined" && $.global) {
    $.global.SLIDER_ARC_VERSION = 3;
    $.global.sliderBendId = sliderBendId;
    $.global.sliderBendName = sliderBendName;
    $.global.sliderTangent = sliderTangent;
    $.global.sliderStep = sliderStep;
    $.global.sliderAngle = sliderAngle;
    $.global.sliderPoint = sliderPoint;
    $.global.sliderNear = sliderNear;
    $.global.sliderSpreadAngle = sliderSpreadAngle;
    $.global.sliderLift = sliderLift;
    $.global.sliderScale = sliderScale;
    $.global.sliderAppendSpan = sliderAppendSpan;
    $.global.sliderPositionExpr = sliderPositionExpr;
    $.global.sliderTurnExpr = sliderTurnExpr;
    $.global.sliderPlayExpr = sliderPlayExpr;
    $.global.sliderPosterExpr = sliderPosterExpr;
    $.global.sliderRotationExpr = sliderRotationExpr;
    $.global.sliderScaleExpr = sliderScaleExpr;
    $.global.sliderCenterExpr = sliderCenterExpr;
    $.global.sliderSatExpr = sliderSatExpr;
    $.global.sliderBlurExpr = sliderBlurExpr;
    $.global.sliderStrokeOpacityExpr = sliderStrokeOpacityExpr;
    $.global.sliderStrokePathExpr = sliderStrokePathExpr;
    $.global.sliderStrokeSizeExpr = sliderStrokeSizeExpr;
    $.global.sliderStrokeSpreadExpr = sliderStrokeSpreadExpr;
    $.global.sliderStrokeColorExpr = sliderStrokeColorExpr;
    $.global.sliderStrokeGlowExpr = sliderStrokeGlowExpr;
    $.global.sliderStrokeGlowAmountExpr = sliderStrokeGlowAmountExpr;
    $.global.sliderGuideExpr = sliderGuideExpr;
    $.global.sliderGuidePosExpr = sliderGuidePosExpr;
}
