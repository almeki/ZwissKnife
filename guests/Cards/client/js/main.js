/* Cards — panel logic */
(function () {
    "use strict";

    var STORE = "zwissknife.cards.v1";
    var MAX_FRAMES = 240;
    var POLL_MS = 900;
    var SUIT_ORDER = ["all", "spades", "hearts", "diamonds", "clubs"];
    var SUIT_ICON = { all: "All", spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
    var SUIT_LETTER = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
    var cs = new CSInterface();
    var busy = false;
    var peekData = null;
    var state = loadState();

    var els = {
        rootName: document.getElementById("rootName"),
        rootSub: document.getElementById("rootSub"),
        statusDot: document.getElementById("statusDot"),
        frames: document.getElementById("frames"),
        btnMinus: document.getElementById("btnMinus"),
        btnPlus: document.getElementById("btnPlus"),
        modeRow: document.getElementById("modeRow"),
        copiesField: document.getElementById("copiesField"),
        deckInfo: document.getElementById("deckInfo"),
        btnDeckLoad: document.getElementById("btnDeckLoad"),
        btnDeckReverse: document.getElementById("btnDeckReverse"),
        btnDeckClear: document.getElementById("btnDeckClear"),
        suitField: document.getElementById("suitField"),
        suitRow: document.getElementById("suitRow"),
        firstField: document.getElementById("firstField"),
        deckPicker: document.getElementById("deckPicker"),
        deckFirstBtn: document.getElementById("deckFirstBtn"),
        deckList: document.getElementById("deckList"),
        fxField: document.getElementById("fxField"),
        fxRow: document.getElementById("fxRow"),
        btnReload: document.getElementById("btnReload"),
        btnRun: document.getElementById("btnRun"),
        btnRunLabel: document.getElementById("btnRunLabel"),
        status: document.getElementById("status")
    };

    function loadState() {
        var out = { frames: 3, mode: "duplicate", effects: false, deck: [], reversed: false, firstId: 0, suit: "all" };
        try {
            var raw = window.localStorage.getItem(STORE);
            if (!raw) return out;
            var data = JSON.parse(raw);
            var n = parseInt(data.frames, 10);
            if (!isNaN(n) && n >= 1) out.frames = n > MAX_FRAMES ? MAX_FRAMES : n;
            if (data.mode === "unique") out.mode = "unique";
            if (data.effects === true) out.effects = true;
            if (data.deck && data.deck.length) out.deck = data.deck;
            if (data.reversed === true) out.reversed = true;
            if (data.firstId) out.firstId = Number(data.firstId);
            if (SUIT_ORDER.indexOf(data.suit) >= 0) out.suit = data.suit;
        } catch (e) {}
        return out;
    }

    function saveState() {
        try {
            window.localStorage.setItem(STORE, JSON.stringify({
                frames: frameValue(),
                mode: state.mode,
                effects: state.effects,
                deck: state.deck,
                reversed: state.reversed,
                firstId: state.firstId,
                suit: state.suit
            }));
        } catch (e) {}
    }

    var RANK_WORDS = {
        ace: 14, king: 13, queen: 12, jack: 11,
        two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10
    };
    var RANK_LETTERS = { a: 14, k: 13, q: 12, j: 11 };
    var SUIT = "(c|d|h|s|clubs?|diamonds?|hearts?|spades?)";

    function rankFrom(token) {
        if (RANK_LETTERS[token]) return RANK_LETTERS[token];
        var n = parseInt(token, 10);
        return (n >= 2 && n <= 10) ? n : 0;
    }

    function cardRank(name) {
        var s = String(name).toLowerCase().replace(/\.[a-z0-9]{2,4}$/, "");
        if (s.indexOf("joker") >= 0) return 15;
        var tokens = s.split(/[^a-z0-9]+/);
        var i, t, m;
        for (i = 0; i < tokens.length; i++) {
            if (RANK_WORDS[tokens[i]]) return RANK_WORDS[tokens[i]];
        }
        var lead = new RegExp("^(10|[2-9]|[ajqk])" + SUIT + "?$");
        var tail = new RegExp("^" + SUIT + "(10|[2-9]|[ajqk])$");
        for (i = 0; i < tokens.length; i++) {
            t = tokens[i];
            m = t.match(lead);
            if (m) return rankFrom(m[1]);
            m = t.match(tail);
            if (m) return rankFrom(m[2]);
        }
        return 0;
    }

    function cardSuit(name) {
        var s = String(name).toLowerCase().replace(/\.[a-z0-9]{2,4}$/, "");
        if (s.indexOf("joker") >= 0) return "";
        if (s.indexOf("spade") >= 0) return "spades";
        if (s.indexOf("heart") >= 0) return "hearts";
        if (s.indexOf("diamond") >= 0) return "diamonds";
        if (s.indexOf("club") >= 0) return "clubs";
        var tokens = s.split(/[^a-z0-9]+/);
        var i, m;
        for (i = 0; i < tokens.length; i++) {
            m = tokens[i].match(/^(?:10|[2-9]|[ajqk])([cdhs])$/);
            if (m) return SUIT_LETTER[m[1]];
            m = tokens[i].match(/^([cdhs])(?:10|[2-9]|[ajqk])$/);
            if (m) return SUIT_LETTER[m[1]];
        }
        return "";
    }

    function deckSuits() {
        var found = {};
        for (var i = 0; i < state.deck.length; i++) {
            var suit = cardSuit(state.deck[i].name);
            if (suit) found[suit] = true;
        }
        var out = [];
        for (var k = 1; k < SUIT_ORDER.length; k++) {
            if (found[SUIT_ORDER[k]]) out.push(SUIT_ORDER[k]);
        }
        return out;
    }

    function activeSuit() {
        if (state.suit === "all") return "all";
        return deckSuits().indexOf(state.suit) >= 0 ? state.suit : "all";
    }

    function naturalCompare(a, b) {
        var ax = String(a).toLowerCase().match(/(\d+|\D+)/g) || [];
        var bx = String(b).toLowerCase().match(/(\d+|\D+)/g) || [];
        var i, x, y, nx, ny;
        for (i = 0; i < Math.min(ax.length, bx.length); i++) {
            x = ax[i];
            y = bx[i];
            if (x === y) continue;
            nx = parseInt(x, 10);
            ny = parseInt(y, 10);
            if (!isNaN(nx) && !isNaN(ny)) return nx - ny;
            return x < y ? -1 : 1;
        }
        return ax.length - bx.length;
    }

    function orderedDeck() {
        var suit = activeSuit();
        var cards = [];
        for (var c = 0; c < state.deck.length; c++) {
            if (suit === "all") {
                cards.push(state.deck[c]);
            } else {
                var own = cardSuit(state.deck[c].name);
                if (!own || own === suit) cards.push(state.deck[c]);
            }
        }
        var ranked = cards.length > 0;
        var i;
        for (i = 0; i < cards.length; i++) {
            if (!cardRank(cards[i].name)) {
                ranked = false;
                break;
            }
        }
        cards.sort(function (a, b) {
            if (ranked) {
                var d = cardRank(b.name) - cardRank(a.name);
                if (d) return d;
            }
            return naturalCompare(a.name, b.name);
        });
        if (state.reversed) cards.reverse();
        return cards;
    }

    function deckStartIndex(cards) {
        for (var i = 0; i < cards.length; i++) {
            if (cards[i].id === state.firstId) return i;
        }
        return 0;
    }

    function renderDeck() {
        var cards = orderedDeck();
        var on = state.deck.length > 0;
        var total = state.deck.length;
        var info = "Off";
        if (on) {
            info = cards.length === total
                ? (total + (total === 1 ? " card" : " cards"))
                : (cards.length + " of " + total + " cards");
        }
        els.deckInfo.textContent = info;
        renderSuits(on);
        els.deckInfo.classList.toggle("on", on);
        els.btnDeckLoad.textContent = on ? "Reload" : "Load";
        els.btnDeckReverse.classList.toggle("hidden", !on);
        els.btnDeckClear.classList.toggle("hidden", !on);
        els.firstField.classList.toggle("hidden", !on);
        els.copiesField.classList.toggle("hidden", on);
        els.btnDeckLoad.disabled = busy;
        els.btnDeckReverse.disabled = busy;
        els.btnDeckClear.disabled = busy;
        els.deckFirstBtn.disabled = busy;
        if (!on || !cards.length) {
            closePicker();
            return;
        }
        var start = deckStartIndex(cards);
        els.deckFirstBtn.textContent = cards[start].name;
        var html = "";
        for (var i = 0; i < cards.length; i++) {
            html += "<div class=\"picker-item" + (i === start ? " active" : "") + "\" data-id=\"" +
                cards[i].id + "\">" + escapeHtml(cards[i].name) + "</div>";
        }
        if (els.deckList.getAttribute("data-sig") !== html) {
            els.deckList.innerHTML = html;
            els.deckList.setAttribute("data-sig", html);
        }
    }

    function renderSuits(on) {
        var suits = on ? deckSuits() : [];
        els.suitField.classList.toggle("hidden", suits.length < 1);
        if (suits.length < 1) return;
        var list = ["all"].concat(suits);
        var current = activeSuit();
        var sig = list.join(",") + "|" + current + "|" + (busy ? 1 : 0);
        if (els.suitRow.getAttribute("data-sig") === sig) return;
        els.suitRow.setAttribute("data-sig", sig);
        var html = "";
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            var cls = "mode" + (s === current ? " active" : "") +
                ((s === "hearts" || s === "diamonds") ? " red" : "");
            html += "<button type=\"button\" class=\"" + cls + "\" data-suit=\"" + s + "\"" +
                (busy ? " disabled" : "") + " title=\"" +
                (s === "all" ? "Every selected card" : ("Only " + s + ", jokers stay in")) + "\">" +
                SUIT_ICON[s] + "</button>";
        }
        els.suitRow.innerHTML = html;
    }

    function pickerOpen() {
        return !els.deckList.classList.contains("hidden");
    }

    function closePicker() {
        els.deckList.classList.add("hidden");
    }

    function placePicker() {
        var margin = 6;
        var rect = els.deckFirstBtn.getBoundingClientRect();
        var winW = window.innerWidth;
        var winH = window.innerHeight;
        var list = els.deckList;
        var width = Math.max(rect.width, 150);
        if (width > winW - margin * 2) width = winW - margin * 2;
        var left = rect.right - width;
        if (left < margin) left = margin;
        list.style.width = width + "px";
        list.style.left = left + "px";

        list.style.maxHeight = "none";
        var natural = list.scrollHeight + 2;
        var below = winH - rect.bottom - margin * 2;
        var above = rect.top - margin * 2;
        var down = below >= Math.min(natural, 120) || below >= above;
        var room = down ? below : above;
        var height = Math.min(natural, room, 240);
        list.style.maxHeight = height + "px";
        list.style.top = (down ? rect.bottom + margin : rect.top - margin - height) + "px";
    }

    function openPicker() {
        els.deckList.classList.remove("hidden");
        placePicker();
        var active = els.deckList.querySelector(".picker-item.active");
        if (active) {
            els.deckList.scrollTop = active.offsetTop - (els.deckList.clientHeight - active.offsetHeight) / 2;
        }
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
        });
    }

    function loadDeck() {
        if (busy) return;
        evalAE("cardsDeck()").then(function (res) {
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Could not read the Project selection.", "err");
                return;
            }
            state.deck = res.cards || [];
            state.reversed = false;
            state.suit = "all";
            var cards = orderedDeck();
            state.firstId = cards.length ? cards[0].id : 0;
            saveState();
            setStatus("Deck: " + cards.length + (cards.length === 1 ? " card" : " cards") + ".", "ok");
            render();
        });
    }

    function frameValue() {
        var n = parseInt(els.frames.value, 10);
        if (isNaN(n) || n < 1) return 1;
        return n > MAX_FRAMES ? MAX_FRAMES : n;
    }

    function evalAE(script) {
        return new Promise(function (resolve) {
            cs.evalScript(script, function (res) {
                var out;
                try { out = JSON.parse(res); }
                catch (e) {
                    out = { ok: false, error: String(res || "No response from After Effects") };
                }
                resolve(out);
            });
        });
    }

    function callAE(fn, payload) {
        return evalAE(fn + "(" + JSON.stringify(JSON.stringify(payload)) + ")");
    }

    function hostJsxPath() {
        var root = "";
        try { root = cs.getSystemPath("extension") || ""; } catch (e) {}
        if (!root) return "";
        return String(root).replace(/\\/g, "/") + "/host/index.jsx";
    }

    function setStatus(text, kind) {
        els.status.textContent = text || "";
        els.status.className = "status" + (kind ? " " + kind : "");
    }

    function setConnected(on) {
        els.statusDot.className = "dot" + (on ? " ok" : "");
        els.statusDot.title = on ? "Connected to After Effects" : "Not connected";
    }

    function keepEffects(layer) {
        return state.effects && layer.effects > 0;
    }

    function sampleCount(layer, frames, frameDuration) {
        if (!layer || layer.locked) return 0;
        var interval = frames * frameDuration;
        if (!(interval > 0)) return 0;
        if (keepEffects(layer)) {
            if (!layer.animated) return 0;
            return Math.floor((layer.end - layer.start) / interval + 1e-4) + 1;
        }
        if (!layer.animatedBare) return 0;
        return Math.floor((layer.endBare - layer.startBare) / interval + 1e-4) + 1;
    }

    function hasEffects() {
        var layers = selectedLayers();
        for (var i = 0; i < layers.length; i++) {
            if (layers[i].effects > 0) return true;
        }
        return false;
    }

    function selectedLayers() {
        return (peekData && !peekData.empty && peekData.layers) ? peekData.layers : [];
    }

    function totalCount() {
        var layers = selectedLayers();
        var fd = (peekData && peekData.frameDuration) || (1 / 30);
        var frames = frameValue();
        var n = 0;
        for (var i = 0; i < layers.length; i++) n += sampleCount(layers[i], frames, fd);
        return n;
    }

    function uniqueAllowed() {
        var layers = selectedLayers();
        if (!layers.length) return true;
        for (var i = 0; i < layers.length; i++) {
            if (!layers[i].precomp) return false;
        }
        return true;
    }

    function render() {
        var frames = frameValue();
        renderDeck();
        els.btnMinus.disabled = busy || frames <= 1;
        els.btnPlus.disabled = busy || frames >= MAX_FRAMES;

        var canUnique = uniqueAllowed();
        var modes = els.modeRow.querySelectorAll(".mode");
        for (var m = 0; m < modes.length; m++) {
            var mode = modes[m].getAttribute("data-mode");
            modes[m].classList.toggle("active", mode === state.mode);
            if (mode === "unique") {
                modes[m].disabled = busy || !canUnique;
                modes[m].title = canUnique
                    ? "Every card gets its own precomp copy, so each one can be changed"
                    : "Unique works with precomp layers only";
            } else {
                modes[m].disabled = busy;
            }
        }

        var withFx = hasEffects();
        els.fxField.classList.toggle("hidden", !withFx);
        var fxButtons = els.fxRow.querySelectorAll(".mode");
        for (var f = 0; f < fxButtons.length; f++) {
            var on = fxButtons[f].getAttribute("data-fx") === "on";
            fxButtons[f].classList.toggle("active", on === state.effects);
            fxButtons[f].disabled = busy;
        }

        var layers = selectedLayers();
        if (!layers.length) {
            els.rootName.textContent = "Select a layer";
            els.rootSub.textContent = (peekData && peekData.reason === "comp")
                ? "Open a composition"
                : "Animated layer, like the first card";
            els.btnRun.disabled = true;
            els.btnRunLabel.textContent = "Cascade";
            return;
        }

        els.rootName.textContent = layers.length === 1 ? layers[0].name : (layers.length + " layers");
        var count = totalCount();
        if (!count) {
            if (layers[0].locked) els.rootSub.textContent = "Layer is locked";
            else if (layers[0].animated && !keepEffects(layers[0])) els.rootSub.textContent = "Animated only by effects. Turn effects on";
            else els.rootSub.textContent = "No keyframes on this layer";
        } else if (!state.deck.length && state.mode === "unique" && !canUnique) {
            els.rootSub.textContent = "Unique works with precomp layers only";
        } else {
            els.rootSub.textContent = "";
        }

        var runnable = count > 0 && (state.deck.length > 0 || state.mode !== "unique" || canUnique);
        els.btnRun.disabled = busy || !runnable;
        els.btnRunLabel.textContent = count > 0
            ? ("Cascade · " + count + (count === 1 ? " layer" : " layers"))
            : "Cascade";
    }

    function applyPeek(res) {
        if (!res || !res.ok) {
            setConnected(false);
            return;
        }
        setConnected(true);
        peekData = res;
        render();
    }

    function poll() {
        if (busy) {
            setTimeout(poll, POLL_MS);
            return;
        }
        evalAE("cardsPeek()").then(function (res) {
            applyPeek(res);
            setTimeout(poll, POLL_MS);
        });
    }

    function reloadPanel() {
        if (busy) return;
        busy = true;
        els.btnReload.disabled = true;
        setStatus("Reloading…");
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            var base = String(window.location.href).split("?")[0];
            window.location.replace(base + "?v=" + Date.now());
        }
        var jsx = hostJsxPath();
        if (jsx) {
            var cmd = "try { $.evalFile(" + JSON.stringify(jsx) + "); \"ok\"; } catch (e) { String(e); }";
            cs.evalScript(cmd, finish);
        } else {
            finish();
        }
        setTimeout(finish, 1200);
    }

    function run() {
        if (busy || !totalCount()) return;
        busy = true;
        render();
        setStatus("Building cascade…");
        saveState();
        var cards = orderedDeck();
        var deckIds = [];
        for (var i = 0; i < cards.length; i++) deckIds.push(cards[i].id);
        callAE("cardsRun", {
            frames: frameValue(),
            mode: state.mode,
            effects: state.effects && hasEffects(),
            deck: deckIds,
            deckStart: deckStartIndex(cards)
        }).then(function (res) {
            busy = false;
            if (!res || !res.ok) {
                setStatus((res && res.error) || "Something went wrong.", "err");
                render();
                return;
            }
            var n = res.created || 0;
            var text = "Added " + n + (n === 1 ? " layer" : " layers");
            if (res.comps) text += " and " + res.comps + (res.comps === 1 ? " comp" : " comps");
            if (res.seconds != null) text += " in " + res.seconds + " s";
            setStatus(text + ".", "ok");
            evalAE("cardsPeek(true)").then(applyPeek);
        });
    }

    function step(delta) {
        var n = frameValue() + delta;
        if (n < 1) n = 1;
        if (n > MAX_FRAMES) n = MAX_FRAMES;
        els.frames.value = String(n);
        saveState();
        render();
    }

    els.frames.value = String(state.frames);
    els.btnMinus.addEventListener("click", function () { step(-1); });
    els.btnPlus.addEventListener("click", function () { step(1); });
    els.frames.addEventListener("input", function () {
        saveState();
        render();
    });
    els.frames.addEventListener("blur", function () {
        els.frames.value = String(frameValue());
        saveState();
        render();
    });
    els.frames.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") els.frames.blur();
    });
    els.modeRow.addEventListener("click", function (ev) {
        var btn = ev.target;
        if (!btn || !btn.getAttribute || btn.disabled) return;
        var mode = btn.getAttribute("data-mode");
        if (!mode) return;
        state.mode = mode;
        saveState();
        render();
    });
    els.fxRow.addEventListener("click", function (ev) {
        var btn = ev.target;
        if (!btn || !btn.getAttribute || btn.disabled) return;
        var fx = btn.getAttribute("data-fx");
        if (!fx) return;
        state.effects = fx === "on";
        saveState();
        render();
    });
    els.btnDeckLoad.addEventListener("click", loadDeck);
    els.btnDeckReverse.addEventListener("click", function () {
        state.reversed = !state.reversed;
        saveState();
        render();
    });
    els.btnDeckClear.addEventListener("click", function () {
        state.deck = [];
        state.reversed = false;
        state.firstId = 0;
        saveState();
        setStatus("");
        render();
    });
    els.suitRow.addEventListener("click", function (ev) {
        var btn = ev.target;
        if (!btn || !btn.getAttribute || btn.disabled) return;
        var suit = btn.getAttribute("data-suit");
        if (!suit) return;
        var prevRank = 0;
        for (var i = 0; i < state.deck.length; i++) {
            if (state.deck[i].id === state.firstId) prevRank = cardRank(state.deck[i].name);
        }
        state.suit = suit;
        var cards = orderedDeck();
        var keep = false;
        for (var k = 0; k < cards.length; k++) {
            if (cards[k].id === state.firstId) keep = true;
        }
        if (!keep && cards.length) {
            state.firstId = cards[0].id;
            for (k = 0; k < cards.length; k++) {
                if (prevRank && cardRank(cards[k].name) === prevRank) {
                    state.firstId = cards[k].id;
                    break;
                }
            }
        }
        saveState();
        render();
    });
    els.deckFirstBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (pickerOpen()) closePicker();
        else openPicker();
    });
    els.deckList.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var item = ev.target;
        while (item && item !== els.deckList && !item.getAttribute("data-id")) item = item.parentNode;
        if (!item || item === els.deckList) return;
        state.firstId = Number(item.getAttribute("data-id")) || 0;
        saveState();
        closePicker();
        render();
    });
    document.addEventListener("click", function (ev) {
        if (pickerOpen() && !els.deckPicker.contains(ev.target)) closePicker();
    });
    document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") closePicker();
    });
    window.addEventListener("resize", closePicker);
    window.addEventListener("scroll", function (ev) {
        if (ev.target !== els.deckList) closePicker();
    }, true);
    els.btnReload.addEventListener("click", reloadPanel);
    els.btnRun.addEventListener("click", run);

    render();
    evalAE("cardsPing()").then(function (res) {
        setConnected(!!(res && res.ok));
        poll();
    });
})();
