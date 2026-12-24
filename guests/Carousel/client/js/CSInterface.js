/*
 * Minimal CSInterface shim.
 * Exposes evalScript and getSystemPath via the native CEP bridge.
 */
function CSInterface() {}

CSInterface.prototype.evalScript = function (script, callback) {
    if (typeof window.__adobe_cep__ !== "undefined" && window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(script, callback || function () {});
    } else {
        if (callback) callback("EvalScript error: not running inside a CEP host.");
    }
};

CSInterface.prototype.getSystemPath = function (pathType) {
    if (typeof window.__adobe_cep__ === "undefined" || !window.__adobe_cep__) return "";
    var path = decodeURI(window.__adobe_cep__.getSystemPath(pathType));
    var win = false;
    try { win = navigator.platform.toUpperCase().indexOf("WIN") >= 0; } catch (e) {}
    if (win) path = path.replace("file:///", "");
    else path = path.replace("file://", "");
    return path;
};
