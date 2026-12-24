/*
 * Grid geometry shared by the panel preview and the After Effects host.
 * Whole pixels. Cells are row-major in `cells` (left to right, top to bottom).
 * `gridOrder` returns the fill order: across, or down each column.
 */

function gridSizes(total, count) {
    var sizes = [];
    var cursor = 0;
    var i;
    var edge;
    total = Math.round(total);
    for (i = 0; i < count; i++) {
        edge = Math.round((i + 1) * total / count);
        sizes.push(edge - cursor);
        cursor = edge;
    }
    return sizes;
}

function gridLayout(spec) {
    var cols = Math.round(spec.cols);
    var rows = Math.round(spec.rows);
    var margin = Math.round(spec.margin);
    var band = Math.round(spec.band);
    var compW = Math.round(spec.compW);
    var compH = Math.round(spec.compH);
    var separate = !!spec.separate;
    var draw = !!spec.stripes && band > 0;

    if (!(cols >= 1) || !(rows >= 1)) throw new Error("Columns and rows start at 1");
    if (!(compW >= 16) || !(compH >= 16)) throw new Error("Comp is too small");
    if (margin < 0) margin = 0;
    if (band < 0) band = 0;

    var innerW = compW - margin * 2;
    var innerH = compH - margin * 2;
    if (innerW < cols || innerH < rows) throw new Error("Margin leaves no room");

    var gap = 0;
    if (separate) {
        gap = Math.round(spec.gap == null ? band : spec.gap);
        if (gap < 0) gap = 0;
    }
    var gapsW = gap * (cols - 1);
    var gapsH = gap * (rows - 1);
    if (innerW - gapsW < cols || innerH - gapsH < rows) throw new Error("Gap leaves no room for the cells");

    var colW = gridSizes(innerW - gapsW, cols);
    var rowH = gridSizes(innerH - gapsH, rows);
    var cells = [];
    var stripes = [];
    var y = margin;
    var r;
    var c;
    var x;
    var sx;
    var sy;
    var seam;

    for (r = 0; r < rows; r++) {
        x = margin;
        for (c = 0; c < cols; c++) {
            cells.push({
                col: c,
                row: r,
                x: x,
                y: y,
                w: colW[c],
                h: rowH[r],
                cx: x + colW[c] / 2,
                cy: y + rowH[r] / 2
            });
            x += colW[c];
            if (c < cols - 1) x += gap;
        }
        y += rowH[r];
        if (r < rows - 1) y += gap;
    }

    if (draw) {
        sx = margin;
        for (c = 0; c < cols - 1; c++) {
            sx += colW[c];
            seam = separate ? sx + gap / 2 : sx;
            stripes.push({
                x: seam - band / 2,
                y: margin,
                w: band,
                h: innerH,
                axis: "v"
            });
            if (separate) sx += gap;
        }
        sy = margin;
        for (r = 0; r < rows - 1; r++) {
            sy += rowH[r];
            seam = separate ? sy + gap / 2 : sy;
            stripes.push({
                x: margin,
                y: seam - band / 2,
                w: innerW,
                h: band,
                axis: "h"
            });
            if (separate) sy += gap;
        }
    }

    return {
        cols: cols,
        rows: rows,
        margin: margin,
        band: band,
        compW: compW,
        compH: compH,
        cells: cells,
        stripes: stripes
    };
}

/* Fill order. `down` fills a column before the next column. */
function gridOrder(cells, cols, rows, down) {
    if (!down) return cells;
    var ordered = [];
    var c;
    var r;
    for (c = 0; c < cols; c++) {
        for (r = 0; r < rows; r++) ordered.push(cells[r * cols + c]);
    }
    return ordered;
}

/*
 * Which corner of the cell faces the middle of the grid.
 * hx/hy: -1 = left/top edge, 0 = center, 1 = right/bottom edge.
 * A 2×2 puts every anchor on the single center joint.
 */
function gridCorner(col, row, cols, rows) {
    var midC = (cols - 1) / 2;
    var midR = (rows - 1) / 2;
    return {
        hx: col < midC ? 1 : (col > midC ? -1 : 0),
        hy: row < midR ? 1 : (row > midR ? -1 : 0)
    };
}

function _edge(origin, size, center, side) {
    if (side < 0) return origin;
    if (side > 0) return origin + size;
    return center;
}

/*
 * Cover: anchor on the inner corner of the centered crop, position on that
 * same corner in the comp. The picture fills the cell and the anchor sits
 * on the joint, which is where the null controller goes.
 * Fit: anchor and position on the cell center, whole picture inside the tile.
 */
function gridPlacement(srcW, srcH, cell, fit, corner) {
    var cover = fit !== "fit";
    var ratio;
    var viewW;
    var viewH;
    var left;
    var top;
    var hx = corner ? corner.hx : 1;
    var hy = corner ? corner.hy : 1;
    if (!(srcW > 0) || !(srcH > 0)) throw new Error("Footage has no dimensions");
    ratio = cover
        ? Math.max(cell.w / srcW, cell.h / srcH)
        : Math.min(cell.w / srcW, cell.h / srcH);
    if (!cover) {
        return {
            scale: ratio * 100,
            anchor: [srcW / 2, srcH / 2],
            position: [cell.cx, cell.cy]
        };
    }
    viewW = cell.w / ratio;
    viewH = cell.h / ratio;
    left = (srcW - viewW) / 2;
    top = (srcH - viewH) / 2;
    return {
        /* Same number on both axes, 2% past the cell, so the comp edge has no gap. */
        scale: ratio * 100 * 1.02,
        anchor: [
            _edge(left, viewW, left + viewW / 2, hx),
            _edge(top, viewH, top + viewH / 2, hy)
        ],
        position: [
            _edge(cell.x, cell.w, cell.cx, hx),
            _edge(cell.y, cell.h, cell.cy, hy)
        ]
    };
}

/*
 * Two windows from the reference frames. Left is smaller, right is larger.
 * 9:16 and 1:1 keep their own fractions. 4:5 uses the 9:16 windows.
 * The After label sits above them, so the group is shifted down until the
 * label and the windows share the frame center. 16:9 uses the 1:1 windows, centered.
 */
var PAIR_FRAMES = {
    "9x16": [
        { col: 0, row: 0, x: 0.051, y: 0.362, w: 0.297, h: 0.280 },
        { col: 1, row: 0, x: 0.381, y: 0.241, w: 0.559, h: 0.521 }
    ],
    "1x1": [
        { col: 0, row: 0, x: 0.056, y: 0.257, w: 0.339, h: 0.565 },
        { col: 1, row: 0, x: 0.446, y: 0.144, w: 0.483, h: 0.797 }
    ]
};

var PAIR_EMBED = {
    "16x9": { from: "1x1", w: 1080, h: 1080, frameW: 1920, frameH: 1080 },
    "4x5": { from: "9x16", w: 1080, h: 1920, frameW: 1080, frameH: 1350, drop: 52 }
};

function pairKind(compW, compH) {
    var aspect = compW / compH;
    if (!(aspect > 0)) return "";
    if (aspect < 0.7) return "9x16";
    if (aspect < 0.92) return "4x5";
    if (aspect < 1.4) return "1x1";
    return "16x9";
}

function pairCells(kind, compW, compH) {
    var spec = PAIR_FRAMES[kind];
    var cells = [];
    var i;
    var src;
    var x;
    var y;
    var w;
    var h;
    for (i = 0; i < spec.length; i++) {
        src = spec[i];
        x = Math.round(src.x * compW);
        y = Math.round(src.y * compH);
        w = Math.round(src.w * compW);
        h = Math.round(src.h * compH);
        cells.push({
            col: src.col,
            row: src.row,
            x: x,
            y: y,
            w: w,
            h: h,
            cx: x + w / 2,
            cy: y + h / 2
        });
    }
    return cells;
}

function pairBounds(cells) {
    var x0 = cells[0].x;
    var y0 = cells[0].y;
    var x1 = x0 + cells[0].w;
    var y1 = y0 + cells[0].h;
    var i;
    var cell;
    for (i = 1; i < cells.length; i++) {
        cell = cells[i];
        if (cell.x < x0) x0 = cell.x;
        if (cell.y < y0) y0 = cell.y;
        if (cell.x + cell.w > x1) x1 = cell.x + cell.w;
        if (cell.y + cell.h > y1) y1 = cell.y + cell.h;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function pairShift(cells, dx, dy) {
    var i;
    var cell;
    for (i = 0; i < cells.length; i++) {
        cell = cells[i];
        cell.x += dx;
        cell.y += dy;
        cell.cx = cell.x + cell.w / 2;
        cell.cy = cell.y + cell.h / 2;
    }
    return cells;
}

function pairScale(cells, sx, sy) {
    var i;
    var cell;
    for (i = 0; i < cells.length; i++) {
        cell = cells[i];
        cell.x = Math.round(cell.x * sx);
        cell.y = Math.round(cell.y * sy);
        cell.w = Math.round(cell.w * sx);
        cell.h = Math.round(cell.h * sy);
        cell.cx = cell.x + cell.w / 2;
        cell.cy = cell.y + cell.h / 2;
    }
    return cells;
}

function pairEmbed(kind, compW, compH) {
    var spec = PAIR_EMBED[kind];
    var cells = pairCells(spec.from, spec.w, spec.h);
    var box;
    var dx;
    var dy;
    if (spec.w <= spec.frameW && spec.h <= spec.frameH) {
        dx = Math.round((spec.frameW - spec.w) / 2);
        dy = Math.round((spec.frameH - spec.h) / 2);
    } else {
        box = pairBounds(cells);
        dx = Math.round((spec.frameW - box.w) / 2 - box.x);
        dy = Math.round((spec.frameH - box.h) / 2 - box.y);
    }
    pairShift(cells, dx, dy + (spec.drop || 0));
    if (compW !== spec.frameW || compH !== spec.frameH) {
        pairScale(cells, compW / spec.frameW, compH / spec.frameH);
    }
    return cells;
}

/*
 * Three equal cards measured from the collage reference.
 * Coordinates are relative to the cards' own bounding box (439×372).
 * The middle card sits lower and is drawn in front.
 */
var STACK_CARDS = [
    { col: 0, row: 0, x: 0, y: 0, w: 167, h: 291, front: false },
    { col: 1, row: 0, x: 133, y: 85, w: 162, h: 287, front: true },
    { col: 2, row: 0, x: 272, y: 0, w: 167, h: 291, front: false }
];
var STACK_BOX = { w: 439, h: 372 };

function gridStack(compW, compH) {
    var pad;
    var availW;
    var availH;
    var scale;
    var ox;
    var oy;
    var cells = [];
    var i;
    var src;
    var x;
    var y;
    var w;
    var h;
    compW = Math.round(compW);
    compH = Math.round(compH);
    if (!(compW >= 16) || !(compH >= 16)) return null;
    pad = Math.round(Math.min(compW, compH) * 0.04);
    availW = compW - pad * 2;
    availH = compH - pad * 2;
    if (!(availW > 0) || !(availH > 0)) return null;
    scale = Math.min(availW / STACK_BOX.w, availH / STACK_BOX.h);
    ox = (compW - STACK_BOX.w * scale) / 2;
    oy = (compH - STACK_BOX.h * scale) / 2;
    for (i = 0; i < STACK_CARDS.length; i++) {
        src = STACK_CARDS[i];
        x = Math.round(ox + src.x * scale);
        y = Math.round(oy + src.y * scale);
        w = Math.round(src.w * scale);
        h = Math.round(src.h * scale);
        cells.push({
            col: src.col,
            row: src.row,
            x: x,
            y: y,
            w: w,
            h: h,
            cx: x + w / 2,
            cy: y + h / 2,
            front: src.front
        });
    }
    return {
        cols: 3,
        rows: 1,
        margin: 0,
        band: 0,
        compW: compW,
        compH: compH,
        cells: cells,
        stripes: [],
        stack: true,
        kind: "stack"
    };
}

function gridPair(compW, compH) {
    var kind = pairKind(compW, compH);
    var cells;
    if (!kind) return null;
    compW = Math.round(compW);
    compH = Math.round(compH);
    cells = PAIR_EMBED[kind] ? pairEmbed(kind, compW, compH) : pairCells(kind, compW, compH);
    return {
        cols: 2,
        rows: 1,
        margin: 0,
        band: 0,
        compW: compW,
        compH: compH,
        cells: cells,
        stripes: [],
        pair: true,
        kind: kind
    };
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        gridSizes: gridSizes,
        gridLayout: gridLayout,
        gridOrder: gridOrder,
        gridCorner: gridCorner,
        gridPlacement: gridPlacement,
        pairKind: pairKind,
        gridPair: gridPair,
        gridStack: gridStack
    };
}

/* $.evalFile from a function keeps these local. Publish them for the host. */
if (typeof $ !== "undefined" && $.global) {
    $.global.gridSizes = gridSizes;
    $.global.gridLayout = gridLayout;
    $.global.gridOrder = gridOrder;
    $.global.gridCorner = gridCorner;
    $.global.gridPlacement = gridPlacement;
    $.global.pairKind = pairKind;
    $.global.gridPair = gridPair;
    $.global.gridStack = gridStack;
}
