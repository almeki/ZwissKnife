/*
 * Turn word timings into caption cues and an SRT string.
 * No host APIs — safe to unit-test in Node.
 */
var CaptionsCues = (function () {
    function displayToken(token, keepPunct) {
        var s = String(token || "").replace(/^\s+|\s+$/g, "");
        if (!s) return "";
        if (keepPunct) return s;
        s = s.replace(/^[\s.,!?;:"“”'’()\[\]{}¿¡…·\-–—]+|[\s.,!?;:"“”'’()\[\]{}¿¡…·\-–—]+$/g, "");
        return s;
    }

    function spellingMap(text) {
        var map = {};
        var lines = String(text || "").split(/\n/);
        var i;
        for (i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+|\s+$/g, "");
            if (!line || line.charAt(0) === "#") continue;
            var eq = line.indexOf("=");
            var canonical = line;
            var heard = "";
            if (eq >= 0) {
                canonical = line.substring(0, eq).replace(/^\s+|\s+$/g, "");
                heard = line.substring(eq + 1);
            }
            if (!canonical) continue;
            map[canonical.toLowerCase()] = canonical;
            var bits = heard.split(",");
            var b;
            for (b = 0; b < bits.length; b++) {
                var key = bits[b].replace(/^\s+|\s+$/g, "").toLowerCase();
                if (key) map[key] = canonical;
            }
        }
        return map;
    }

    function applySpelling(token, map) {
        var s = String(token || "");
        if (!s) return s;
        var matched = s.match(/^([^0-9A-Za-z\u0400-\u04FF]*)([0-9A-Za-z\u0400-\u04FF]+)([^0-9A-Za-z\u0400-\u04FF]*)$/);
        if (!matched) return s;
        var canon = map[matched[2].toLowerCase()];
        if (!canon) return s;
        return matched[1] + canon + matched[3];
    }

    function build(words, opts) {
        opts = opts || {};
        var limit = parseInt(opts.wordLimit, 10);
        if (!(limit > 0)) limit = 4;
        if (limit > 20) limit = 20;
        var maxLines = parseInt(opts.maxLines, 10);
        if (!(maxLines > 0)) maxLines = 1;
        if (maxLines > 8) maxLines = 8;
        var keepPunct = !!opts.punctuation;
        var spells = spellingMap(opts.spellings);
        var clean = [];
        var i;
        for (i = 0; i < (words ? words.length : 0); i++) {
            var w = words[i] || {};
            var text = applySpelling(w.text, spells);
            text = displayToken(text, keepPunct);
            if (!text) continue;
            var start = Number(w.start) || 0;
            var end = Number(w.end);
            if (!(end > start)) end = start + 0.05;
            clean.push({ text: text, start: start, end: end });
        }
        clean.sort(function (a, b) { return a.start - b.start; });

        var pause = 0.5;
        var capacity = limit * maxLines;
        var cues = [];

        function pushCue(slice) {
            var rows = [];
            var index = 0;
            while (index < slice.length) {
                rows.push(slice.slice(index, index + limit));
                index += limit;
            }
            var lineTexts = [];
            var outRows = [];
            var r;
            for (r = 0; r < rows.length; r++) {
                var parts = [];
                var wordsOut = [];
                var k;
                for (k = 0; k < rows[r].length; k++) {
                    parts.push(rows[r][k].text);
                    wordsOut.push({
                        text: rows[r][k].text,
                        start: rows[r][k].start,
                        end: rows[r][k].end
                    });
                }
                lineTexts.push(parts.join(" "));
                outRows.push({ words: wordsOut });
            }
            var newest = slice[slice.length - 1];
            cues.push({
                start: slice[0].start,
                end: newest.end,
                text: lineTexts.join("\n"),
                rows: outRows
            });
        }

        var bucket = [];
        function sameBeat(prev, word) {
            return word.start - prev.end <= 0.12;
        }
        for (i = 0; i < clean.length; i++) {
            var word = clean[i];
            if (bucket.length) {
                var prevWord = bucket[bucket.length - 1];
                if (!sameBeat(prevWord, word) || bucket.length >= capacity) {
                    pushCue(bucket);
                    bucket = [];
                }
            }
            bucket.push(word);
        }
        if (bucket.length) pushCue(bucket);

        var j;
        for (j = 0; j < cues.length; j++) cues[j].spokenEnd = cues[j].end;
        for (j = 1; j < cues.length; j++) {
            if (cues[j].start < cues[j - 1].start + 0.04) cues[j].start = cues[j - 1].start + 0.04;
        }
        for (j = 0; j < cues.length; j++) {
            var spoken = cues[j].spokenEnd;
            if (spoken < cues[j].start + 0.04) spoken = cues[j].start + 0.04;
            cues[j].spokenEnd = spoken;
            var hold = spoken;
            if (j < cues.length - 1) {
                var gap = cues[j + 1].start - spoken;
                if (gap <= pause) hold = cues[j + 1].start;
            }
            if (hold < cues[j].start + 0.04) hold = cues[j].start + 0.04;
            cues[j].end = hold;
        }
        return cues;
    }

    function pad(n, w) {
        var s = String(n);
        while (s.length < w) s = "0" + s;
        return s;
    }

    function parts(t) {
        if (!(t > 0)) t = 0;
        var ms = Math.round(t * 1000);
        var h = Math.floor(ms / 3600000);
        ms -= h * 3600000;
        var m = Math.floor(ms / 60000);
        ms -= m * 60000;
        var s = Math.floor(ms / 1000);
        ms -= s * 1000;
        return [h, m, s, ms];
    }

    function fmtClock(t) {
        var p = parts(t);
        return pad(p[0], 2) + ":" + pad(p[1], 2) + ":" + pad(p[2], 2) + "." + pad(p[3], 3);
    }

    function fmt(t) {
        var p = parts(t);
        return pad(p[0], 2) + ":" + pad(p[1], 2) + ":" + pad(p[2], 2) + "," + pad(p[3], 3);
    }

    function parseClock(text) {
        var m = String(text || "").match(/^(\d+):(\d{2}):(\d{2})[.,](\d{1,3})$/);
        if (!m) return NaN;
        var frac = m[4];
        while (frac.length < 3) frac += "0";
        return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(frac) / 1000;
    }

    function toSrt(cues) {
        var blocks = [];
        var i;
        for (i = 0; i < (cues ? cues.length : 0); i++) {
            blocks.push(String(i + 1));
            blocks.push(fmt(cues[i].start) + " --> " + fmt(cues[i].end));
            blocks.push(String(cues[i].text || "").replace(/\n/g, "\r\n"));
            blocks.push("");
        }
        return blocks.join("\r\n");
    }

    return {
        displayToken: displayToken,
        build: build,
        fmtClock: fmtClock,
        parseClock: parseClock,
        toSrt: toSrt
    };
})();

if (typeof module !== "undefined" && module.exports) module.exports = CaptionsCues;
