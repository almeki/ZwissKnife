/* Classic 3D volume: edge pieces follow the picture contour and keep its rim color. */
(function (root) {
    "use strict";

    var STRIP = 64;
    var TURN = 12;

    function loadImage(path) {
        return new Promise(function (resolve, reject) {
            var img = new Image();
            img.onload = function () { resolve(img); };
            img.onerror = function () { reject(new Error("Could not read the picture")); };
            img.src = "file://" + encodeURI(String(path || "").replace(/\\/g, "/"));
        });
    }

    function pixelsOf(img) {
        var c = document.createElement("canvas");
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        c.getContext("2d").drawImage(img, 0, 0);
        return c.getContext("2d").getImageData(0, 0, c.width, c.height);
    }

    function hasAlpha(data) {
        var a = data.data;
        var i;
        for (i = 3; i < a.length; i += 4) if (a[i] < 250) return true;
        return false;
    }

    function alphaAt(data, x, y) {
        if (x < 0 || y < 0 || x >= data.width || y >= data.height) return 0;
        return data.data[(y * data.width + x) * 4 + 3];
    }

    function buildMask(data) {
        var w = data.width;
        var h = data.height;
        var alpha = hasAlpha(data);
        var mask = new Uint8Array(w * h);
        var x, y;
        for (y = 0; y < h; y++) {
            for (x = 0; x < w; x++) {
                mask[y * w + x] = (!alpha || alphaAt(data, x, y) >= 250) ? 1 : 0;
            }
        }
        return mask;
    }

    function traceContour(mask, w, h, startX, startY) {
        var nbrs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
        var contour = [[startX, startY]];
        var prevX = startX - 1;
        var prevY = startY;
        var curX = startX;
        var curY = startY;
        var guard = 0;
        var limit = w * h * 4;
        while (guard < limit) {
            guard++;
            var dx = prevX - curX;
            var dy = prevY - curY;
            var idx = 0;
            var n;
            for (n = 0; n < 8; n++) {
                if (nbrs[n][0] === dx && nbrs[n][1] === dy) { idx = n; break; }
            }
            var found = null;
            var k, ni, nx, ny, pi;
            for (k = 1; k <= 8; k++) {
                ni = (idx + k) % 8;
                nx = curX + nbrs[ni][0];
                ny = curY + nbrs[ni][1];
                if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx]) {
                    found = [nx, ny];
                    pi = (ni + 7) % 8;
                    prevX = curX + nbrs[pi][0];
                    prevY = curY + nbrs[pi][1];
                    break;
                }
            }
            if (!found) break;
            if (found[0] === startX && found[1] === startY && contour.length > 2) break;
            contour.push(found);
            curX = found[0];
            curY = found[1];
        }
        return contour;
    }

    function flood(mask, w, h, sx, sy, seen, want) {
        var stack = [[sx, sy]];
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        seen[sy * w + sx] = 1;
        var count = 0;
        var start = [sx, sy];
        while (stack.length) {
            var cur = stack.pop();
            count++;
            var i, nx, ny, id;
            for (i = 0; i < 4; i++) {
                nx = cur[0] + dirs[i][0];
                ny = cur[1] + dirs[i][1];
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                id = ny * w + nx;
                if (seen[id] || mask[id] !== want) continue;
                seen[id] = 1;
                if (nx < start[0] || (nx === start[0] && ny < start[1])) start = [nx, ny];
                stack.push([nx, ny]);
            }
        }
        return { start: start, count: count };
    }

    function contoursOf(mask, w, h) {
        var seen = new Uint8Array(w * h);
        var out = [];
        var x, y, i, blob;
        for (y = 0; y < h; y++) {
            for (x = 0; x < w; x++) {
                i = y * w + x;
                if (!mask[i] || seen[i]) continue;
                blob = flood(mask, w, h, x, y, seen, 1);
                if (blob.count < 8) continue;
                out.push(traceContour(mask, w, h, blob.start[0], blob.start[1]));
            }
        }
        var exterior = new Uint8Array(w * h);
        var stack = [];
        for (x = 0; x < w; x++) {
            if (!mask[x]) stack.push([x, 0]);
            if (!mask[(h - 1) * w + x]) stack.push([x, h - 1]);
        }
        for (y = 0; y < h; y++) {
            if (!mask[y * w]) stack.push([0, y]);
            if (!mask[y * w + w - 1]) stack.push([w - 1, y]);
        }
        while (stack.length) {
            var cur = stack.pop();
            var id = cur[1] * w + cur[0];
            if (exterior[id] || mask[id]) continue;
            exterior[id] = 1;
            if (cur[0] > 0) stack.push([cur[0] - 1, cur[1]]);
            if (cur[0] < w - 1) stack.push([cur[0] + 1, cur[1]]);
            if (cur[1] > 0) stack.push([cur[0], cur[1] - 1]);
            if (cur[1] < h - 1) stack.push([cur[0], cur[1] + 1]);
        }
        var holeSeen = new Uint8Array(w * h);
        for (y = 1; y < h - 1; y++) {
            for (x = 1; x < w - 1; x++) {
                i = y * w + x;
                if (mask[i] || exterior[i] || holeSeen[i]) continue;
                blob = flood(mask, w, h, x, y, holeSeen, 0);
                if (blob.count < 8) continue;
                var hole = new Uint8Array(w * h);
                var hx, hy;
                for (hy = 0; hy < h; hy++) {
                    for (hx = 0; hx < w; hx++) {
                        if (!mask[hy * w + hx] && !exterior[hy * w + hx] && holeSeen[hy * w + hx]) hole[hy * w + hx] = 1;
                    }
                }
                out.push(traceContour(hole, w, h, blob.start[0], blob.start[1]));
            }
        }
        return out;
    }

    function rdp(points, eps) {
        if (points.length < 3) return points;
        function dist(p, a, b) {
            var abx = b[0] - a[0];
            var aby = b[1] - a[1];
            var lab = Math.sqrt(abx * abx + aby * aby) || 1;
            var t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / (lab * lab);
            if (t < 0) t = 0;
            if (t > 1) t = 1;
            var dx = p[0] - (a[0] + t * abx);
            var dy = p[1] - (a[1] + t * aby);
            return Math.sqrt(dx * dx + dy * dy);
        }
        function rec(i0, i1, keep) {
            if (i1 <= i0 + 1) return;
            var maxD = -1;
            var mid = -1;
            var i, d;
            for (i = i0 + 1; i < i1; i++) {
                d = dist(points[i], points[i0], points[i1]);
                if (d > maxD) { maxD = d; mid = i; }
            }
            if (maxD > eps) {
                keep[mid] = 1;
                rec(i0, mid, keep);
                rec(mid, i1, keep);
            }
        }
        var keep = {};
        keep[0] = 1;
        keep[points.length - 1] = 1;
        rec(0, points.length - 1, keep);
        var out = [];
        var k;
        for (k = 0; k < points.length; k++) if (keep[k]) out.push(points[k]);
        return out;
    }

    function ang(a, b) {
        return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    }

    function angDiff(a, b) {
        var d = (a - b + 180) % 360 - 180;
        return Math.abs(d);
    }

    function segmentsOf(points) {
        var pts = points.slice();
        if (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
        var n = pts.length;
        var out = [];
        if (n < 2) return out;
        var i = 0;
        var guard = 0;
        while (i < n && guard < n * 2) {
            guard++;
            var j = i;
            var base = ang(pts[i], pts[(i + 1) % n]);
            while (true) {
                var nxt = (j + 1) % n;
                if (nxt === i) break;
                var nextAng = ang(pts[j], pts[nxt]);
                if (angDiff(nextAng, base) > TURN) break;
                j = nxt;
                if (j === i) break;
            }
            var end = j === i ? (i + 1) % n : j;
            var a = pts[i];
            var b = pts[end];
            var len = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
            if (len >= 1.5) out.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] });
            if (j === i) i++;
            else i = j;
            if (i === 0) break;
        }
        return out;
    }

    function maskAt(mask, w, h, x, y) {
        if (x < 0 || y < 0 || x >= w || y >= h) return 0;
        return mask[y * w + x];
    }

    function pixelColor(data, x, y) {
        var p = (y * data.width + x) * 4;
        return [data.data[p], data.data[p + 1], data.data[p + 2], 255];
    }

    function colorDist(a, b) {
        var dr = a[0] - b[0];
        var dg = a[1] - b[1];
        var db = a[2] - b[2];
        return Math.sqrt(dr * dr + dg * dg + db * db);
    }

    function chromaOf(col) {
        return Math.max(col[0], col[1], col[2]) - Math.min(col[0], col[1], col[2]);
    }

    function rimColor(data, mask, x, y) {
        var w = data.width;
        var h = data.height;
        var ox = Math.max(0, Math.min(w - 1, Math.round(x)));
        var oy = Math.max(0, Math.min(h - 1, Math.round(y)));
        var gx = maskAt(mask, w, h, ox + 1, oy) - maskAt(mask, w, h, ox - 1, oy);
        var gy = maskAt(mask, w, h, ox, oy + 1) - maskAt(mask, w, h, ox, oy - 1);
        var len = Math.sqrt(gx * gx + gy * gy);
        var solid = [];
        var step, sx, sy, p, a, col;
        if (len > 0) {
            gx /= len;
            gy /= len;
            for (step = 0; step <= 6 && solid.length < 4; step++) {
                sx = Math.round(ox + gx * step);
                sy = Math.round(oy + gy * step);
                if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
                p = (sy * w + sx) * 4;
                a = data.data[p + 3];
                if (a < 250) continue;
                solid.push(pixelColor(data, sx, sy));
            }
        }
        if (!solid.length) {
            var dx, dy, d, bestD = 1e9, best = null;
            for (dy = -4; dy <= 4; dy++) {
                for (dx = -4; dx <= 4; dx++) {
                    sx = ox + dx;
                    sy = oy + dy;
                    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
                    p = (sy * w + sx) * 4;
                    if (data.data[p + 3] < 250) continue;
                    d = dx * dx + dy * dy;
                    if (d < bestD) {
                        bestD = d;
                        best = pixelColor(data, sx, sy);
                    }
                }
            }
            return best || [255, 255, 255, 255];
        }
        var first = solid[0];
        var pick = first;
        var i;
        if (chromaOf(first) < 18) {
            for (i = 1; i < solid.length; i++) {
                col = solid[i];
                if (chromaOf(col) >= 18) break;
                if (colorDist(col, first) > 36) break;
                if (col[0] + col[1] + col[2] > pick[0] + pick[1] + pick[2]) pick = col;
            }
        } else {
            for (i = 1; i < solid.length; i++) {
                col = solid[i];
                if (colorDist(col, first) > 36) break;
                if (chromaOf(col) > chromaOf(pick)) pick = col;
            }
        }
        return pick;
    }

    function writeStrip(path, width, height, paint) {
        var c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        var ctx = c.getContext("2d");
        var img = ctx.createImageData(width, height);
        var x, y, col, o;
        for (y = 0; y < height; y++) {
            for (x = 0; x < width; x++) {
                col = paint(x, y);
                o = (y * width + x) * 4;
                img.data[o] = col[0];
                img.data[o + 1] = col[1];
                img.data[o + 2] = col[2];
                img.data[o + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        var url = c.toDataURL("image/png");
        var b64 = url.split(",")[1];
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        var i;
        for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        var fs = require("fs");
        var dir = String(path).replace(/\\/g, "/").replace(/\/[^\/]+$/, "");
        try { fs.mkdirSync(dir, { recursive: true }); } catch (eMk) {}
        fs.writeFileSync(path, Buffer.from(bytes));
    }

    function figureCenter(mask, w, h) {
        var minX = w;
        var minY = h;
        var maxX = -1;
        var maxY = -1;
        var x, y;
        for (y = 0; y < h; y++) {
            for (x = 0; x < w; x++) {
                if (!mask[y * w + x]) continue;
                if (x < minX) minX = x;
                if (y < minY) minY = y;
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
            }
        }
        if (maxX < minX) return { x: w / 2, y: h / 2 };
        return { x: (minX + maxX + 1) / 2, y: (minY + maxY + 1) / 2 };
    }

    function writeEdges(frontPath, outDir, stem) {
        return loadImage(frontPath).then(function (img) {
            var data = pixelsOf(img);
            var mask = buildMask(data);
            var center = figureCenter(mask, data.width, data.height);
            var contours = contoursOf(mask, data.width, data.height);
            var dir = String(outDir || "").replace(/\/+$/, "");
            var edges = [];
            var c, s, segs, seg, len, width, path, col;
            for (c = 0; c < contours.length; c++) {
                if (contours[c].length < 3) continue;
                segs = segmentsOf(rdp(contours[c], 1.4));
                for (s = 0; s < segs.length; s++) {
                    seg = segs[s];
                    len = Math.sqrt((seg.x1 - seg.x0) * (seg.x1 - seg.x0) + (seg.y1 - seg.y0) * (seg.y1 - seg.y0));
                    var ext = 1.25;
                    var ux = (seg.x1 - seg.x0) / len;
                    var uy = (seg.y1 - seg.y0) / len;
                    var x0 = seg.x0 - ux * ext;
                    var y0 = seg.y0 - uy * ext;
                    var x1 = seg.x1 + ux * ext;
                    var y1 = seg.y1 + uy * ext;
                    len += ext * 2;
                    width = Math.max(STRIP, Math.round(len));
                    path = dir + "/" + stem + " e" + edges.length + ".png";
                    writeStrip(path, width, STRIP, function (x) {
                        var t = width <= 1 ? 0 : x / (width - 1);
                        var px = x0 + (x1 - x0) * t;
                        var py = y0 + (y1 - y0) * t;
                        return rimColor(data, mask, px, py);
                    });
                    edges.push({
                        path: path,
                        x0: x0,
                        y0: y0,
                        x1: x1,
                        y1: y1,
                        width: width,
                        height: STRIP
                    });
                }
            }
            if (!edges.length) throw new Error("Could not read the picture edge");
            return { edges: edges, strip: STRIP, centerX: center.x, centerY: center.y };
        });
    }

    function waitFile(path, tries) {
        tries = tries || 80;
        return new Promise(function (resolve, reject) {
            var fs = require("fs");
            var n = 0;
            function tick() {
                try {
                    if (fs.existsSync(path) && fs.statSync(path).size > 0) {
                        resolve(path);
                        return;
                    }
                } catch (e) {}
                n++;
                if (n >= tries) {
                    reject(new Error("Could not render the picture"));
                    return;
                }
                setTimeout(tick, 100);
            }
            tick();
        });
    }

    function apply(evalAE, loadCard, spec) {
        var prep;
        return evalAE(loadCard() + "swissCardPrepare(" + JSON.stringify(JSON.stringify(spec || {})) + ")").then(function (res) {
            prep = res;
            if (!prep || !prep.ok) throw new Error((prep && prep.error) || "Failed");
            var frontWait = prep.frontReady ? Promise.resolve(prep.frontPath) : waitFile(prep.frontPath);
            var backWait = prep.backReady ? Promise.resolve(prep.backPath) : waitFile(prep.backPath);
            return Promise.all([frontWait, backWait]);
        }).then(function () {
            return writeEdges(prep.frontPath, prep.outDir, prep.stem);
        }).then(function (builtEdges) {
            var build = {
                thickness: spec && spec.thickness,
                backId: spec && spec.backId,
                layerIndex: prep.layerIndex,
                compId: prep.compId,
                edges: builtEdges.edges,
                strip: builtEdges.strip,
                centerX: builtEdges.centerX,
                centerY: builtEdges.centerY,
                backFlip: !(spec && (spec.backFlip === false || spec.backFlip === 0)),
                flipVertical: !!(spec && (spec.flipVertical === true || spec.flipVertical === 1))
            };
            return evalAE(loadCard() + "swissCardBuild(" + JSON.stringify(JSON.stringify(build)) + ")");
        });
    }

    root.ZKVolume = { writeEdges: writeEdges, apply: apply, waitFile: waitFile };
})(window);
