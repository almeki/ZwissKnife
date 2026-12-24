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
    };
})();
