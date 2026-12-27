/*
 * Loads one original panel into this frame.
 * The frame stays on the ZwissKnife origin, so it can see the CEP bridge,
 * while the panel's own files, storage and host script stay separate.
 */
(function () {
    function fileUrl(abs) {
        var parts = String(abs || "").replace(/\\/g, "/").split("/");
        var out = "file://";
        var i;
        for (i = 0; i < parts.length; i++) {
            if (!parts[i]) continue;
            out += "/" + encodeURIComponent(parts[i]);
        }
        return out;
    }

    function rebase(html, base) {
        return html.replace(/\s(href|src)\s*=\s*("([^"]*)"|'([^']*)')/gi, function (all, attr, quoted, dbl, sgl) {
            var url = dbl !== undefined ? dbl : sgl;
            var q = quoted.charAt(0);
            if (!url || /^(?:[a-z]+:|\/\/|#|data:)/i.test(url)) return all;
            if (url.charAt(0) === "/") return all;
            return " " + attr + "=" + q + base + url.replace(/^\.\//, "") + q;
        });
    }

    function prelude(spec, base) {
        return "<script>(function(){"
            + "var parent=window.parent,cep=parent&&parent.__adobe_cep__;"
            + "if(!cep)return;"
            + "var rootUrl=" + JSON.stringify(fileUrl(spec.root)) + ";"
            + "var extId=" + JSON.stringify(spec.extId) + ";"
            + "var guestId=" + JSON.stringify(spec.id) + ";"
            + "var prefix=" + JSON.stringify("zwissknife.guest." + spec.id + ".") + ";"
            + "var userDataUrl=" + JSON.stringify(spec.userData ? fileUrl(spec.userData) : "") + ";"
            + "function take(name){return typeof cep[name]==='function'?cep[name].bind(cep):null;}"
            + "var bridge={};"
            + "['evalScript','getHostEnvironment','getHostCapabilities','addEventListener','removeEventListener','dispatchEvent','requestOpenExtension','closeExtension','invokeSync','getNetworkPreferences','resizeContent','registerKeyEventsInterest','setWindowTitle','getExtensions','getCurrentApiVersion'].forEach(function(name){var fn=take(name);if(fn)bridge[name]=fn;});"
            + "bridge.getSystemPath=function(type){var t=String(type||'extension');if(t==='extension')return rootUrl;if(t==='userData'&&userDataUrl)return userDataUrl;return cep.getSystemPath(type);};"
            + "bridge.getExtensionId=function(){return extId;};"
            + "bridge.evalScript=function(script,cb){var next=script;try{if(parent.zkSandboxScript)next=parent.zkSandboxScript(script,guestId);}catch(e){}return cep.evalScript(next,cb||function(){});};"
            + "window.__adobe_cep__=bridge;"
            + "if(parent.cep_node)window.cep_node=parent.cep_node;"
            + "if(parent.cep)window.cep=parent.cep;"
            + "var store=window.localStorage;"
            + "var box={getItem:function(k){try{return store.getItem(prefix+k);}catch(e){return null;}},setItem:function(k,v){try{store.setItem(prefix+k,String(v));}catch(e){}},removeItem:function(k){try{store.removeItem(prefix+k);}catch(e){}},clear:function(){},key:function(){return null;},get length(){return 0;}};"
            + "try{Object.defineProperty(window,'localStorage',{configurable:true,get:function(){return box;}});}catch(eLs){}"
            + "document.addEventListener('click',function(ev){var el=ev.target,btn=null;while(el&&el!==document){if(el.tagName==='BUTTON'&&(el.id==='panelReload'||el.id==='btnReload'||el.id==='reload'))btn=el;el=el.parentNode;}if(!btn||!parent||parent===window)return;ev.preventDefault();ev.stopPropagation();try{parent.location.reload();}catch(eR){}},true);"
            + "})();<\/script><base href=\"" + base + "\">";
    }

    window.startGuest = function (spec) {
        var req, fs, html, base, head;
        req = window.cep_node && window.cep_node.require;
        if (!req || !spec || !spec.client) return;
        fs = req("fs");
        html = fs.readFileSync(spec.client + "/index.html", "utf8");
        if (html.charCodeAt(0) === 0xFEFF) html = html.slice(1);
        base = fileUrl(spec.client) + "/";
        html = rebase(html, base);
        head = prelude(spec, base);
        if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, function (tag) { return tag + head; });
        else html = head + html;
        document.open();
        document.write(html);
        document.close();
        injectTip(spec);
    };

    function panelRoot(spec) {
        return String(spec && spec.root || "").replace(/\\/g, "/").replace(/\/guests\/[^\/]+\/?$/, "");
    }

    function injectTip(spec) {
        var root = panelRoot(spec);
        var mark, qr, css, btn, pop, img, foot, reload, dot, script;
        if (!root || document.getElementById("tipOpen")) return;
        mark = fileUrl(root + "/client/img/zcash-mark.png") + "?v=3";
        qr = fileUrl(root + "/client/img/zcash-qr.png") + "?v=2";
        css = document.createElement("style");
        css.textContent = ""
            + ".tip-open{flex:none;width:14px;height:14px;padding:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:transparent;cursor:pointer;opacity:.72}"
            + ".tip-open img{display:block;width:12px;height:12px;filter:grayscale(1) brightness(1.08)}"
            + ".tip-open:hover,.tip-open[aria-expanded=true]{opacity:1}"
            + ".tip-open:hover img{filter:none}"
            + ".tip-open.tip-float{position:fixed;right:8px;bottom:8px;z-index:40}"
            + ".tip-pop{position:fixed;z-index:80;width:196px;padding:10px 10px 9px;border:1px solid #343434;border-radius:10px;background:#1c1c1c;box-shadow:0 8px 22px rgba(0,0,0,.42);text-align:center}"
            + ".tip-pop[hidden]{display:none}"
            + ".tip-qr{display:block;width:148px;height:148px;margin:0 auto 8px;border-radius:6px;background:#fff}"
            + ".tip-wish{margin:0 0 6px;color:#bdbdbd;font-size:11px;line-height:1.35}"
            + ".tip-kind{margin:0 0 4px;color:#6a6a6a;font-size:10px;letter-spacing:.04em}"
            + ".tip-addr{display:block;width:100%;margin:0;padding:0;border:0;background:transparent;color:#8a8a8a;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:9px;line-height:1.35;word-break:break-all;cursor:pointer}"
            + ".tip-addr:hover{color:#c8c8c8}"
            + ".tip-copied{margin:5px 0 0;color:#8ec0ff;font-size:10px}"
            + ".tip-copied[hidden]{display:none}";
        (document.head || document.documentElement).appendChild(css);

        btn = document.createElement("button");
        btn.id = "tipOpen";
        btn.className = "tip-open";
        btn.type = "button";
        btn.setAttribute("data-tip", "Luck, and a quiet thank-you");
        btn.setAttribute("aria-label", "Luck and a quiet thank-you");
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-controls", "tipPop");
        img = document.createElement("img");
        img.src = mark;
        img.width = 12;
        img.height = 12;
        img.alt = "";
        btn.appendChild(img);

        foot = document.querySelector(".foot");
        reload = foot && foot.querySelector("#panelReload, #btnReload, #reload, .reload, .reload-btn");
        dot = foot && foot.querySelector(".dot");
        if (foot && reload) foot.insertBefore(btn, reload.nextSibling);
        else if (foot && dot) foot.insertBefore(btn, dot);
        else if (foot) foot.appendChild(btn);
        else {
            btn.className += " tip-float";
            document.body.appendChild(btn);
        }

        pop = document.createElement("div");
        pop.id = "tipPop";
        pop.className = "tip-pop";
        pop.hidden = true;
        pop.innerHTML = "<img class=\"tip-qr\" src=\"" + qr + "\" width=\"148\" height=\"148\" alt=\"Zcash QR\" />"
            + "<p class=\"tip-wish\">If a click got saved — luck, and creative wins.</p>"
            + "<p class=\"tip-kind\">Zcash</p>"
            + "<button id=\"tipAddr\" class=\"tip-addr\" type=\"button\">u1857lm8xl6llf6l46n4l7gevrc9yavsqzeauexjaekqfehdvuvtltcwpxrf6eqrjgas572xs4gkalg84xn6r5crc6gmr8tvel4vlncvhw</button>"
            + "<p id=\"tipCopied\" class=\"tip-copied\" hidden>Copied</p>";
        document.body.appendChild(pop);

        script = document.createElement("script");
        script.src = fileUrl(root + "/client/js/tip.js") + "?v=3";
        script.async = false;
        document.body.appendChild(script);
    }
})();
