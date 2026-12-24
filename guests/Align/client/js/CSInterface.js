/*
 * Minimal CSInterface shim.
 * Exposes evalScript via the native window.__adobe_cep__ bridge.
 */
function CSInterface() {}

CSInterface.prototype.getSystemPath = function (pathType) {
    var path = "";
    try {
        if (typeof window.__adobe_cep__ !== "undefined" && window.__adobe_cep__) {
            path = decodeURI(window.__adobe_cep__.getSystemPath(pathType || "extension"));
        }
    } catch (e) {
        return "";
    }
    path = String(path || "");
    if (/Win/i.test(navigator.platform || "")) {
        path = path.replace(/^file:\/\/\//, "");
    } else {
        path = path.replace(/^file:\/\//, "");
    }
    return path;
};

CSInterface.prototype.evalScript = function (script, callback) {
    if (typeof window.__adobe_cep__ !== "undefined" && window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(script, callback || function () {});
    } else {
        if (callback) callback("EvalScript error: not running inside a CEP host.");
    }
};
