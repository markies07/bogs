/* =========================================================
   API layer: talks to the Google Apps Script backend.
   If APPS_SCRIPT_URL is blank, a DEMO backend (localStorage)
   is used so the whole flow can be previewed.
   ========================================================= */
(function () {
  const C = window.APP_CONFIG;
  const URL_OK = /^https:\/\/script\.google(usercontent)?\.com\//.test(C.APPS_SCRIPT_URL || "");
  const DEMO = !URL_OK;

  class ApiError extends Error {
    constructor(code, message) { super(message || code); this.code = code; }
  }

  /* "Auntie Maria", "Grandpa Pedro", "Ana (Friend)" */
  const SUFFIX_ROLES = ["Friend"];
  function formatWho(role, name) {
    role = String(role || "").trim();
    name = String(name || "").trim();
    if (!name) return role || "Guest";
    if (!role) return name;
    if (SUFFIX_ROLES.indexOf(role) >= 0) return `${name} (${role})`;
    return `${role} ${name}`;
  }

  async function request(method, params, body, timeoutMs) {
    const qs = new URLSearchParams(Object.assign({}, params, { _: Date.now() }));
    const url = C.APPS_SCRIPT_URL + (method === "GET" ? "?" + qs : "");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(url, {
        method,
        cache: "no-store",
        redirect: "follow",
        signal: ctrl.signal,
        // text/plain avoids a CORS preflight (Apps Script can't answer one)
        headers: method === "POST" ? { "Content-Type": "text/plain;charset=utf-8" } : undefined,
        body: method === "POST" ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new ApiError(e.name === "AbortError" ? "timeout" : "network", e.message);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new ApiError("http_" + res.status);
    const text = await res.text();
    if (text.trim().startsWith("<")) {
      // Got HTML instead of JSON = the deployment is misconfigured (e.g. access isn't "Anyone")
      throw new ApiError("bad_deploy", "Apps Script returned HTML instead of JSON. Check that deployment access = Anyone.");
    }
    try { return JSON.parse(text); } catch (e) { throw new ApiError("bad_json", text.slice(0, 200)); }
  }

  /* ---------------- REAL backend ---------------- */
  const real = {
    status: (deviceId) => request("GET", { action: "status", deviceId }, null, 15000),
    upload: (payload) => request("POST", null, Object.assign({ action: "upload" }, payload), 90000),
    list: (key, after) => request("GET", { action: "list", key, after }, null, 20000),
    thumbUrl: (item, size) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(item.fileId)}&sz=w${size}`,
    fallbackUrl: (item, size) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(item.fileId)}=w${size}`,
    fileUrl: (item) => `https://drive.google.com/file/d/${encodeURIComponent(item.fileId)}/view`
  };

  /* ---------------- DEMO backend ---------------- */
  const DEMO_KEY = "zc_demo_photos";
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const demoLoad = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY) || "[]"); } catch (e) { return []; } };
  function demoSave(arr) {
    // localStorage is small (~5MB), so drop the oldest images when it's full.
    for (let i = 0; i < 40; i++) {
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(arr)); return; }
      catch (e) { const old = arr.find((x) => x.thumb); if (!old) return; old.thumb = ""; }
    }
  }
  function shrink(base64, maxEdge) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = () => resolve("");
      img.src = "data:image/jpeg;base64," + base64;
    });
  }
  const demo = {
    async status(deviceId) {
      await wait(200);
      const used = demoLoad().filter((p) => p.deviceId === deviceId).length;
      return { ok: true, used, max: C.MAX_SHOTS };
    },
    async upload(p) {
      await wait(700 + Math.random() * 800);
      const arr = demoLoad();
      const dup = arr.find((x) => x.id === p.id);
      const used = arr.filter((x) => x.deviceId === p.deviceId).length;
      if (dup) return { ok: true, duplicate: true, used, max: C.MAX_SHOTS };
      if (used >= C.MAX_SHOTS) return { ok: false, error: "limit", used, max: C.MAX_SHOTS };
      const thumb = await shrink(p.image, 640);
      arr.push({ row: arr.length + 1, id: p.id, deviceId: p.deviceId, role: p.role, name: p.name,
                 ts: Date.now(), shotNo: p.shotNo, fileId: "demo_" + p.id, thumb });
      demoSave(arr);
      return { ok: true, fileId: "demo_" + p.id, used: used + 1, max: C.MAX_SHOTS };
    },
    async list(key, after) {
      await wait(150);
      const arr = demoLoad();
      const items = arr.filter((x) => x.row > after);
      return { ok: true, items, cursor: arr.length, total: arr.length, hasMore: false, max: C.MAX_SHOTS };
    },
    thumbUrl: (item) => item.thumb || "",
    fallbackUrl: (item) => item.thumb || "",
    fileUrl: () => C.DRIVE_FOLDER_URL || "#"
  };

  window.API = Object.assign({ DEMO, ApiError, formatWho }, DEMO ? demo : real);
})();
