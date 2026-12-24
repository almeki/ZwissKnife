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

CSInterface.prototype.getExtensionID = function () {
    try { return String(window.__adobe_cep__.getExtensionId() || ""); } catch (e) { return ""; }
};

CSInterface.prototype.requestOpenExtension = function (extensionId, params) {
    window.__adobe_cep__.requestOpenExtension(extensionId, params || "");
};

CSInterface.prototype.closeExtension = function () {
    window.__adobe_cep__.closeExtension();
};

CSInterface.prototype.dispatchEvent = function (event) {
    if (event && typeof event.data === "object") event.data = JSON.stringify(event.data);
    window.__adobe_cep__.dispatchEvent(event);
};

CSInterface.prototype.addEventListener = function (type, listener) {
    window.__adobe_cep__.addEventListener(type, listener);
};

CSInterface.prototype.removeEventListener = function (type, listener) {
    window.__adobe_cep__.removeEventListener(type, listener);
};

function CSEvent(type, scope) {
    this.type = type;
    this.scope = scope || "APPLICATION";
    this.appId = "";
    this.extensionId = "";
    this.data = "";
}
