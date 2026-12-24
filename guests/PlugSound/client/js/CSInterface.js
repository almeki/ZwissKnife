/*
 * Minimal CSInterface shim for PlugSound.
 * Exposes evalScript + getSystemPath via the native window.__adobe_cep__ bridge.
 */
var SystemPath = {
    USER_DATA: "userData",
    COMMON_FILES: "commonFiles",
    MY_DOCUMENTS: "myDocuments",
    APPLICATION: "application",
    EXTENSION: "extension",
    HOST_APPLICATION: "hostApplication"
};

function CSInterface() {}

CSInterface.prototype.evalScript = function (script, callback) {
    if (typeof window.__adobe_cep__ !== "undefined" && window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(script, callback || function () {});
    } else {
        if (callback) callback("EvalScript error: not running inside a CEP host.");
    }
};

CSInterface.prototype.getSystemPath = function (pathType) {
    if (typeof window.__adobe_cep__ !== "undefined" && window.__adobe_cep__) {
        var path = decodeURIComponent(window.__adobe_cep__.getSystemPath(pathType));
        var isWin = (navigator.platform || "").indexOf("Win") === 0;
        if (isWin) path = path.replace("file:///", "");
        else path = path.replace("file://", "");
        return path;
    }
    return "";
};

CSInterface.prototype.getHostEnvironment = function () {
    if (typeof window.__adobe_cep__ !== "undefined" && window.__adobe_cep__) {
        try { return JSON.parse(window.__adobe_cep__.getHostEnvironment()); } catch (e) { return null; }
    }
    return null;
};
