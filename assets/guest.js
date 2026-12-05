/* =========================================================
   Guest page logic
   - Name + relationship (Uncle/Auntie/...) → camera → 10 shots → Drive
   - Shot count is stored in localStorage + a cookie + the server,
     so refreshing the page never resets it.
   - Every photo is queued in IndexedDB before uploading, so it
     isn't lost on refresh or when the signal drops.
   ========================================================= */
(function () {
  "use strict";

  const C = window.APP_CONFIG;
  const API = window.API;
  const $ = (id) => document.getElementById(id);

  let MAX = Math.max(1, Number(C.MAX_SHOTS) || 10);
  const MAX_EDGE = 2048;      // largest photo side (px)
  const JPEG_Q = 0.86;
  const THUMB_EDGE = 220;
  const BABY_FIRST = String(C.BABY_NAME || "Baby").split(" ")[0];

  const I = window.Icons;
  const ROLES = [
    { k: "Uncle" }, { k: "Auntie" }, { k: "Godfather" }, { k: "Godmother" },
    { k: "Grandpa" }, { k: "Grandma" }, { k: "Mommy" }, { k: "Daddy" },
    { k: "Brother" }, { k: "Sister" }, { k: "Friend" }, { k: "Other", other: true }
  ];

  /* ---------------- storage helpers ---------------- */
  const K = {
    device: "zc_device", profile: "zc_profile", used: "zc_used",
    shots: "zc_shots", redirected: "zc_redirected"
  };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const validId = (s) => typeof s === "string" && /^[\w-]{6,64}$/.test(s);

  function rid(prefix) {
    const a = new Uint8Array(12);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    return prefix + Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function ensureDevice() {
    let id = LS.get(K.device, null);
    if (!validId(id)) {
      const m = document.cookie.match(/(?:^|;\s*)zc_device=([\w-]+)/);
      id = m && validId(m[1]) ? m[1] : rid("d_");
    }
    LS.set(K.device, id);
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `zc_device=${id}; max-age=${60 * 60 * 24 * 400}; path=/; SameSite=Lax${secure}`;
    return id;
  }

  /* ---------------- upload queue (IndexedDB, falls back to memory) ---------------- */
  const Q = (() => {
    const mem = new Map();
    let dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise((resolve) => {
        let done = false;
        const finish = (v) => { if (!done) { done = true; resolve(v); } };
        setTimeout(() => finish(null), 4000); // some browsers hang here
        if (!window.indexedDB) return finish(null);
        let req;
        try { req = indexedDB.open("zc_christening", 1); } catch (e) { return finish(null); }
        req.onupgradeneeded = () => { try { req.result.createObjectStore("queue", { keyPath: "id" }); } catch (e) { /* ignore */ } };
        req.onsuccess = () => finish(req.result);
        req.onerror = () => finish(null);
        req.onblocked = () => finish(null);
      });
      return dbp;
    }
    function run(db, mode, op) {
      return new Promise((resolve, reject) => {
        let t;
        try { t = db.transaction("queue", mode); } catch (e) { return reject(e); }
        const r = op(t.objectStore("queue"));
        let val;
        r.onsuccess = () => { val = r.result; };
        t.oncomplete = () => resolve(val);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error("abort"));
      });
    }
    return {
      persistent: false,
      async init() { this.persistent = !!(await open()); },
      async put(item) {
        const db = await open();
        if (db) { try { await run(db, "readwrite", (s) => s.put(item)); return; } catch (e) { /* fall through */ } }
        mem.set(item.id, item);
      },
      async all() {
        const db = await open();
        let arr = Array.from(mem.values());
        if (db) { try { arr = arr.concat((await run(db, "readonly", (s) => s.getAll())) || []); } catch (e) { /* ignore */ } }
        return arr;
      },
      async del(id) {
        mem.delete(id);
        const db = await open();
        if (db) { try { await run(db, "readwrite", (s) => s.delete(id)); } catch (e) { /* ignore */ } }
      },
      async clear() {
        mem.clear();
        const db = await open();
        if (db) { try { await run(db, "readwrite", (s) => s.clear()); } catch (e) { /* ignore */ } }
      }
    };
  })();

  /* ---------------- state ---------------- */
  const S = {
    device: null,
    profile: null,            // { role, name, avatar }
    shots: [],                // [{ id, n, thumb, st: pending|done|failed }]
    serverUsed: 0,
    screen: null,
    facing: "environment",
    stream: null,
    camToken: 0,
    camMode: "live",          // live | fallback
    torchOn: false,
    review: null,             // { dataUrl, kept }
    keeping: false,
    uploading: false,
    retryTimer: null,
    backoff: 0,
    lastError: null,
    countdownTimer: null,
    selectedRole: null
  };

  function used() {
    return Math.min(MAX, Math.max(Number(LS.get(K.used, 0)) || 0, S.shots.length, S.serverUsed || 0));
  }
  const remaining = () => Math.max(0, MAX - used());
  function setUsed(n) { LS.set(K.used, Math.max(Number(LS.get(K.used, 0)) || 0, n)); }
  function saveShots() {
    if (LS.set(K.shots, S.shots)) return;
    // storage full → drop old thumbnails but keep the count
    for (const s of S.shots) { if (s.thumb) { s.thumb = ""; if (LS.set(K.shots, S.shots)) return; } }
  }
  function loadShots() {
    const arr = LS.get(K.shots, []);
    S.shots = Array.isArray(arr) ? arr.filter((s) => s && validId(s.id)) : [];
  }
  const displayName = (p) => (p ? API.formatWho(p.role, p.name) : "");
  // for greetings: "Auntie Maria" but just "Ana" for a friend
  const greetName = (p) => (p ? (p.role === "Friend" ? p.name : displayName(p)) : "");
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  /* ---------------- small UI helpers ---------------- */
  let toastTimer = null;
  function toast(msg, icon, ms = 2600, top = false) {
    const t = $("toast");
    t.innerHTML = icon ? I.svg(icon) : "";
    t.append(document.createTextNode(msg));
    t.classList.toggle("top", top);
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const bigIcon = (name) => { const d = el("div", "big-icon"); d.innerHTML = I.svg(name); return d; };
  function setIconText(node, icon, text) {
    node.innerHTML = icon && text ? I.svg(icon) : "";
    node.append(document.createTextNode(text || ""));
  }
  const avatarKey = (p) => (p && p.avatar) || (p && ROLES.some((x) => x.k === p.role && !x.other) ? p.role : "Other");
  const vibrate = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* ignore */ } };

  /* ---------------- screens ---------------- */
  function show(name) {
    if (S.screen === name) { renderAll(); return; }
    S.screen = name;
    for (const s of ["welcome", "camera", "done"]) $("screen-" + s).hidden = s !== name;
    if (name !== "done") clearCountdown();
    if (name === "camera") { requestAnimationFrame(fitViewfinder); startCamera(); }
    else stopCamera();
    if (name !== "camera") { closeReview(); $("mine").hidden = true; }
    window.scrollTo(0, 0);
    renderAll();
  }

  function renderAll() {
    renderCounter();
    renderGalleryBtn();
    renderUploadStatus();
    if (!$("mine").hidden) renderMine();
    if (S.screen === "done") renderDone();
  }

  /* ================= WELCOME ================= */
  function cleanText(s, max) {
    return String(s || "")
      .replace(/[\u0000-\u001F\u007F<>{}[\]"`\\|]/g, "")
      .replace(/^[=+\-@\s]+/, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max)
      .replace(/(^|\s)(\p{L})/gu, (m, sp, ch) => sp + ch.toUpperCase());
  }

  function buildRoles() {
    const wrap = $("roles");
    wrap.textContent = "";
    ROLES.forEach((r) => {
      const b = el("button", "role");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", "false");
      b.dataset.role = r.k;
      const ava = el("span", "ava-wrap");
      ava.innerHTML = I.avatar(r.k);
      b.append(ava, el("span", "", r.k));
      b.addEventListener("click", () => selectRole(r.k));
      wrap.append(b);
    });
  }
  function selectRole(k) {
    S.selectedRole = k;
    const r = ROLES.find((x) => x.k === k);
    document.querySelectorAll(".role").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.role === k)));
    $("customRole").hidden = !(r && r.other);
    if (r && r.other) setTimeout(() => $("customRole").focus(), 50);
    $("formError").textContent = "";
    updatePreview();
  }
  function currentRole() {
    const r = ROLES.find((x) => x.k === S.selectedRole);
    if (!r) return null;
    if (r.other) {
      const c = cleanText($("customRole").value, 15);
      return c ? { role: c, avatar: "Other" } : null;
    }
    return { role: r.k, avatar: r.k };
  }
  function updatePreview() {
    const r = currentRole();
    const n = cleanText($("firstName").value, 20);
    const pv = $("namePreview");
    pv.textContent = r && n ? API.formatWho(r.role, n) : n;
    if (r && n) pv.insertAdjacentHTML("beforeend", I.svg("heartFill", "pv-heart"));
  }
  function openWelcome(editing) {
    const p = S.profile;
    if (p) {
      const preset = ROLES.find((x) => x.k === p.role && !x.other);
      if (preset) selectRole(preset.k);
      else { selectRole("Other"); $("customRole").value = p.role; }
      $("firstName").value = p.name;
    }
    $("backWrap").hidden = !(editing && p);
    $("startBtn").innerHTML = editing && p ? I.svg("check") + "<span>Save</span>" : I.svg("camera") + "<span>Start taking photos</span>";
    updatePreview();
    show("welcome");
  }
  function onSubmitName(e) {
    e.preventDefault();
    const r = currentRole();
    const name = cleanText($("firstName").value, 20);
    if (!S.selectedRole) { $("formError").textContent = `Please pick who you are to Baby ${BABY_FIRST}`; return; }
    if (!r) { $("formError").textContent = "Please type what we should call you."; $("customRole").focus(); return; }
    if (!name) { $("formError").textContent = "Please enter your first name."; $("firstName").focus(); return; }
    S.profile = { role: r.role, name, avatar: r.avatar };
    LS.set(K.profile, S.profile);
    $("firstName").blur();
    if (remaining() <= 0) show("done");
    else { show("camera"); toast(`Hi ${greetName(S.profile)}! You have ${plural(remaining(), "shot")}`, "wave", 2800, true); }
  }

  /* ================= CAMERA ================= */
  const video = $("video");

  function fitViewfinder() {
    const wrap = $("vfWrap"), vf = $("viewfinder");
    const W = wrap.clientWidth - 48, H = wrap.clientHeight - 36;
    if (W <= 0 || H <= 0) return;
    const ar = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 3 / 4;
    let w = W, h = W / ar;
    if (h > H) { h = H; w = H * ar; }
    vf.style.width = Math.floor(w) + "px";
    vf.style.height = Math.floor(h) + "px";
  }

  function setCamMsg(kind) {
    const box = $("camMsg");
    box.textContent = "";
    if (!kind) { box.hidden = true; return; }
    box.hidden = false;
    const add = (n) => { box.append(n); return n; };
    const btn = (label, cls, fn) => { const b = el("button", "btn " + cls, label); b.type = "button"; b.addEventListener("click", fn); return add(b); };
    if (kind === "loading") {
      add(el("div", "spinner"));
      add(el("p", "", "Opening the camera…"));
      return;
    }
    if (kind === "denied") {
      add(bigIcon("camera"));
      add(el("h3", "", "We need camera permission"));
      const ol = add(el("ol"));
      ol.append(
        el("li", "", "iPhone: Settings → Safari → Camera → Allow, then refresh this page."),
        el("li", "", "Android/Chrome: tap the lock icon in the address bar → Permissions → Camera → Allow."));
      btn("Try again", "btn-primary", () => { stopCamera(); startCamera(); });
      btn("Use my phone's camera app", "btn-ghost", useFallback);
      return;
    }
    add(bigIcon("cameraOff"));
    add(el("h3", "", "The camera can't open here"));
    add(el("p", "", kind === "unsupported"
      ? "This browser doesn't support the live camera. Use your phone's camera app instead, it works just as well!"
      : "Another app might be using the camera. Close other camera apps, or use your phone's camera app instead."));
    btn("Use my phone's camera app", "btn-primary", useFallback);
    btn("Try again", "btn-ghost", () => { stopCamera(); startCamera(); });
  }

  function useFallback() {
    S.camMode = "fallback";
    stopCamera();
    const box = $("camMsg");
    box.textContent = "";
    box.hidden = false;
    box.append(bigIcon("camera"), el("h3", "", "Tap the star button to take a photo"),
      el("p", "", "It opens your phone's camera. After you snap a photo, you'll come right back here."));
    const b = el("button", "btn btn-ghost", "Try the live camera again");
    b.type = "button";
    b.addEventListener("click", () => { S.camMode = "live"; startCamera(); });
    box.append(b);
  }

  async function startCamera() {
    if (S.screen !== "camera" || S.review || document.hidden || S.stream || S.camMode !== "live") return;
    const token = ++S.camToken;
    setCamMsg("loading");
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamMsg("unsupported");
      return;
    }
    const attempts = [
      { audio: false, video: { facingMode: { ideal: S.facing }, width: { ideal: 2048 }, height: { ideal: 1536 } } },
      { audio: false, video: { facingMode: S.facing } },
      { audio: false, video: true }
    ];
    let stream = null, err = null;
    for (const c of attempts) {
      try { stream = await navigator.mediaDevices.getUserMedia(c); break; }
      catch (e) { err = e; if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) break; }
      if (token !== S.camToken) break;
    }
    if (token !== S.camToken) { if (stream) stream.getTracks().forEach((t) => t.stop()); return; }
    if (!stream) {
      setCamMsg(err && (err.name === "NotAllowedError" || err.name === "SecurityError") ? "denied" : "error");
      return;
    }
    S.stream = stream;
    const track = stream.getVideoTracks()[0];
    const settings = track && track.getSettings ? track.getSettings() : {};
    const facing = settings.facingMode || S.facing;
    video.classList.toggle("mirror", facing === "user");
    video.srcObject = stream;
    try { await video.play(); } catch (e) { /* muted autoplay should be fine */ }
    fitViewfinder();
    setCamMsg(null);
    if (track) {
      track.addEventListener("ended", () => {
        if (S.stream !== stream) return;
        S.stream = null;
        setTimeout(startCamera, 800);
      });
    }
    setupTorch(track);
    checkCameraCount();
  }

  function stopCamera() {
    S.camToken++;
    if (S.stream) { S.stream.getTracks().forEach((t) => t.stop()); S.stream = null; }
    video.srcObject = null;
    S.torchOn = false;
    $("torchBtn").hidden = true;
    $("torchBtn").classList.remove("on");
  }

  function setupTorch(track) {
    let caps = {};
    try { caps = track && track.getCapabilities ? track.getCapabilities() : {}; } catch (e) { /* ignore */ }
    $("torchBtn").hidden = !caps.torch;
  }
  async function toggleTorch() {
    const track = S.stream && S.stream.getVideoTracks()[0];
    if (!track) return;
    S.torchOn = !S.torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: S.torchOn }] });
      $("torchBtn").classList.toggle("on", S.torchOn);
    } catch (e) { $("torchBtn").hidden = true; S.torchOn = false; }
  }

  async function checkCameraCount() {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      const cams = devs.filter((d) => d.kind === "videoinput").length;
      $("flipBtn").hidden = cams === 1; // 0 = unknown, keep it visible
    } catch (e) { /* ignore */ }
  }

  function flipCamera() {
    if (S.camMode !== "live") return;
    S.facing = S.facing === "environment" ? "user" : "environment";
    stopCamera(); // must release the current camera first (Android)
    startCamera();
  }

  function drawScaled(src, sw, sh, maxEdge) {
    const s = Math.min(1, maxEdge / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(sw * s));
    c.height = Math.max(1, Math.round(sh * s));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  function flash() {
    const f = $("flash");
    f.classList.remove("go");
    void f.offsetWidth;
    f.classList.add("go");
  }

  function onShutter() {
    if (S.review || S.keeping || remaining() <= 0) { if (remaining() <= 0) show("done"); return; }
    if (S.camMode === "fallback" || !S.stream) {
      if (S.camMode === "fallback") $("fileInput").click();
      return;
    }
    if (!video.videoWidth || !video.videoHeight) { toast("Just a sec, the camera is getting ready…", "clock"); return; }
    flash();
    vibrate(25);
    // The saved photo is not mirrored, so any text in it reads correctly.
    const canvas = drawScaled(video, video.videoWidth, video.videoHeight, MAX_EDGE);
    openReview(canvas.toDataURL("image/jpeg", JPEG_Q));
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("img"));
      img.src = src;
    });
  }

  async function onFilePicked() {
    const input = $("fileInput");
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const c = drawScaled(img, img.naturalWidth, img.naturalHeight, MAX_EDGE);
      openReview(c.toDataURL("image/jpeg", JPEG_Q));
    } catch (e) {
      toast("Couldn't read that photo. Please try again.", "alert");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------------- review ---------------- */
  function openReview(dataUrl) {
    S.review = { dataUrl, kept: false };
    $("reviewImg").src = dataUrl;
    $("reviewCaption").textContent = `${displayName(S.profile)} · ${used() + 1}/${MAX}`;
    $("polaroid").classList.remove("keep");
    $("review").hidden = false;
    $("keepBtn").disabled = false;
    $("keepBtn").focus({ preventScroll: true });
  }
  function closeReview() {
    S.review = null;
    $("review").hidden = true;
    $("reviewImg").removeAttribute("src");
  }
  function retake() {
    closeReview();
    if (S.camMode === "fallback") $("fileInput").click();
    else if (!S.stream) startCamera();
  }

  async function makeThumb(dataUrl) {
    try {
      const img = await loadImage(dataUrl);
      return drawScaled(img, img.naturalWidth, img.naturalHeight, THUMB_EDGE).toDataURL("image/jpeg", 0.7);
    } catch (e) { return ""; }
  }

  async function keepPhoto() {
    if (!S.review || S.review.kept || S.keeping) return;
    S.keeping = true;
    $("keepBtn").disabled = true;
    try {
      if (remaining() <= 0) { closeReview(); show("done"); return; }
      const shotNo = used() + 1;
      const dataUrl = S.review.dataUrl;
      const item = {
        id: rid("p_"),
        deviceId: S.device,
        role: S.profile.role,
        name: S.profile.name,
        shotNo,
        takenAt: Date.now(),
        image: dataUrl.slice(dataUrl.indexOf(",") + 1)
      };
      // 1) queue it first (so it survives a refresh)
      await Q.put(item);
      // 2) then count the shot
      const thumb = await makeThumb(dataUrl);
      S.shots.push({ id: item.id, n: shotNo, thumb, st: "pending" });
      S.review.kept = true;
      saveShots();
      setUsed(shotNo);
      vibrate([15, 40, 15]);

      $("polaroid").classList.add("keep");
      setTimeout(() => {
        closeReview();
        const g = $("galleryBtn");
        g.classList.remove("bump"); void g.offsetWidth; g.classList.add("bump");
        renderAll();
        const dots = $("shotDots").children;
        const idx = remaining();
        if (dots[idx]) dots[idx].classList.add("pop");
        const left = remaining();
        if (left <= 0) {
          setTimeout(() => { show("done"); if (window.Decor) window.Decor.confetti(60); }, 500);
        } else if (left === 1) toast("Last shot! Make it a special one", "sparkleFill");
        else if (left <= 3) toast(`Only ${left} shots left`, "sparkleFill");
        else toast("Saved!", "heartFill", 1400);
        if (!S.stream && S.camMode === "live") startCamera();
      }, 420);
      pump();
    } catch (e) {
      console.error(e);
      $("keepBtn").disabled = false;
      toast("Something went wrong while saving. Please try again.", "alert");
    } finally {
      S.keeping = false;
    }
  }

  /* ================= UPLOADS ================= */
  function markShot(id, st) {
    const s = S.shots.find((x) => x.id === id);
    if (s) { s.st = st; saveShots(); }
  }

  function pump() {
    if (navigator.locks && navigator.locks.request) {
      // only one tab uploads, even if the page is open twice
      return navigator.locks.request("zc-upload", { ifAvailable: true }, async (lock) => { if (lock) await pumpInner(); })
        .catch(() => pumpInner());
    }
    return pumpInner();
  }

  async function pumpInner() {
    if (S.uploading) return;
    S.uploading = true;
    clearTimeout(S.retryTimer);
    try {
      for (;;) {
        const items = (await Q.all()).sort((a, b) => a.takenAt - b.takenAt);
        renderAll();
        if (!items.length) { S.lastError = null; break; }
        const it = items[0];
        let res;
        try {
          res = await API.upload({
            id: it.id, deviceId: it.deviceId, role: it.role, name: it.name,
            shotNo: it.shotNo, takenAt: it.takenAt, image: it.image
          });
        } catch (e) {
          scheduleRetry(e);
          return;
        }
        if (res && typeof res.max === "number" && res.max > 0) MAX = res.max;
        if (res && typeof res.used === "number") S.serverUsed = Math.max(S.serverUsed, res.used);
        if (res && res.ok) {
          markShot(it.id, "done");      // mark first, then remove from the queue
          await Q.del(it.id);
          S.backoff = 0;
          S.lastError = null;
        } else if (res && (res.error === "limit" || res.error === "bad_request")) {
          markShot(it.id, "failed");
          await Q.del(it.id);
        } else {
          scheduleRetry(new Error((res && res.error) || "unknown"));
          return;
        }
      }
    } finally {
      S.uploading = false;
      renderAll();
    }
  }

  function scheduleRetry(err) {
    S.lastError = err;
    S.backoff = Math.min(S.backoff + 1, 6);
    const delay = Math.min(30000, 1500 * Math.pow(2, S.backoff - 1)) + Math.random() * 1000;
    clearTimeout(S.retryTimer);
    S.retryTimer = setTimeout(pump, delay);
    if (err && err.code === "bad_deploy") console.error("[Christening] " + err.message);
    renderAll();
  }

  /* ================= RENDER ================= */
  function renderCounter() {
    const dots = $("shotDots");
    const rem = remaining();
    if (dots.children.length !== MAX) {
      dots.textContent = "";
      for (let i = 0; i < MAX; i++) {
        const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
        u.setAttribute("href", "#i-star");
        s.append(u);
        dots.append(s);
      }
    }
    Array.from(dots.children).forEach((d, i) => d.setAttribute("class", i < rem ? "full" : "empty"));
    const left = $("shotsLeft");
    left.textContent = rem === 1 ? "1 shot left!" : `${rem} shots left`;
    left.classList.toggle("low", rem <= 3);
    $("shutter").disabled = rem <= 0;
    if (S.profile) {
      $("whoName").textContent = displayName(S.profile);
      const key = avatarKey(S.profile);
      const av = $("whoAvatar");
      if (av.dataset.key !== key) { av.innerHTML = I.avatar(key); av.dataset.key = key; }
      const tag = $("vfTag");
      if (!tag.firstChild) { tag.textContent = `for Baby ${BABY_FIRST} `; tag.insertAdjacentHTML("beforeend", I.svg("heartFill")); }
    }
  }

  function renderGalleryBtn() {
    const last = S.shots[S.shots.length - 1];
    const img = $("lastThumb");
    if (last && last.thumb) { img.src = last.thumb; img.hidden = false; $("galleryPh").hidden = true; }
    else { img.hidden = true; $("galleryPh").hidden = false; }
    const badge = $("pendingBadge");
    const pending = S.shots.filter((s) => s.st === "pending").length;
    if (S.shots.length === 0) { badge.hidden = true; return; }
    badge.hidden = false;
    badge.classList.toggle("ok", pending === 0);
    if (pending === 0) badge.innerHTML = I.svg("check");
    else badge.textContent = String(pending);
  }

  function uploadStatusText() {
    const pending = S.shots.filter((s) => s.st === "pending").length;
    if (!S.shots.length) return { t: "", c: "" };
    if (pending === 0) return { t: "All your photos are saved to the album", c: "good", i: "checkCircle" };
    if (!navigator.onLine) return { t: `No internet. ${plural(pending, "photo")} will upload once you're back online`, c: "warn", i: "wifiOff" };
    if (S.lastError) return { t: `Weak signal, retrying… (${pending} left)`, c: "warn", i: "upload" };
    return { t: `Uploading… (${pending} left)`, c: "", i: "upload" };
  }
  function renderUploadStatus() {
    const u = uploadStatusText();
    const box = $("uploadStatus");
    setIconText(box, u.i, u.t);
    box.className = "upload-status " + u.c;
  }

  function thumbNode(s) {
    const t = el("div", "thumb");
    if (s.thumb) { const i = el("img"); i.src = s.thumb; i.alt = `Shot ${s.n}`; t.append(i); }
    else { const ph = el("div", "ph"); ph.innerHTML = I.svg("camera"); t.append(ph); }
    t.append(el("span", "n", "#" + s.n));
    const st = el("span", "st " + s.st, s.st === "failed" ? "!" : "");
    if (s.st === "done") st.innerHTML = I.svg("check");
    st.title = s.st === "done" ? "Saved" : s.st === "failed" ? "Not saved" : "Uploading";
    t.append(st);
    return t;
  }

  function renderMine() {
    const g = $("mineGrid");
    g.textContent = "";
    if (!S.shots.length) { g.append(el("p", "empty-note", "No photos yet. Let's take one!")); return; }
    S.shots.slice().reverse().forEach((s) => g.append(thumbNode(s)));
  }

  function clearCountdown() { clearInterval(S.countdownTimer); S.countdownTimer = null; $("countdown").textContent = ""; }

  function renderDone() {
    const p = S.profile;
    $("doneTitle").textContent = p ? `Thank you, ${greetName(p)}!` : "Thank you!";
    const total = S.shots.length;
    const pending = S.shots.filter((s) => s.st === "pending").length;
    const done = S.shots.filter((s) => s.st === "done").length;
    $("medal").innerHTML = I.svg("starFill");
    $("medal").append(document.createTextNode(`${MAX}/${MAX} shots taken!`));
    const grid = $("doneGrid");
    grid.textContent = "";
    S.shots.forEach((s) => grid.append(thumbNode(s)));
    grid.hidden = !total;
    $("doneBar").style.width = total ? Math.round((done / total) * 100) + "%" : "100%";
    $("doneBar").parentElement.hidden = !total;

    const status = $("doneStatus");
    const hasDrive = /^https?:\/\//.test(C.DRIVE_FOLDER_URL || "");
    const drive = $("driveBtn");
    drive.href = hasDrive ? C.DRIVE_FOLDER_URL : "#";

    if (pending > 0) {
      status.className = "done-status warn";
      if (!navigator.onLine) setIconText(status, "wifiOff", `No internet. ${plural(pending, "photo")} still waiting to upload, please keep this page open.`);
      else setIconText(status, "upload", `Uploading ${plural(pending, "photo")}… please keep this page open.`);
      drive.hidden = true;
      $("retryBtn").hidden = !S.lastError;
      clearCountdown();
      return;
    }

    status.className = "done-status";
    setIconText(status, "checkCircle", total ? "All your photos are saved to the album!" : "");
    $("retryBtn").hidden = true;
    drive.hidden = !hasDrive;
    if (!hasDrive) return;

    // auto-redirect only ONCE, so guests don't get trapped when pressing Back from Drive
    if (!LS.get(K.redirected, false) && !S.countdownTimer) {
      let n = Math.max(1, Number(C.REDIRECT_SECONDS) || 6);
      const cd = $("countdown");
      cd.textContent = `Taking you to the photo album in ${n}…`;
      S.countdownTimer = setInterval(() => {
        n -= 1;
        if (n <= 0) {
          clearCountdown();
          LS.set(K.redirected, true);
          location.href = C.DRIVE_FOLDER_URL;
          return;
        }
        cd.textContent = `Taking you to the photo album in ${n}…`;
      }, 1000);
    }
  }

  /* ================= SYNC ================= */
  async function reconcileQueue() {
    const items = await Q.all();
    const inQueue = new Set(items.map((i) => i.id));
    let changed = false;
    // in the queue but missing from the list (e.g. refreshed mid-save)
    for (const it of items) {
      if (!S.shots.find((s) => s.id === it.id)) {
        S.shots.push({ id: it.id, n: it.shotNo, thumb: "", st: "pending" });
        changed = true;
      }
    }
    // marked "pending" but the photo is gone (memory queue was lost) → give the shot back
    if (!S.uploading) {
      const lost = S.shots.filter((s) => s.st === "pending" && !inQueue.has(s.id));
      if (lost.length) {
        S.shots = S.shots.filter((s) => !lost.includes(s));
        LS.set(K.used, S.shots.length);
        changed = true;
        toast(`${plural(lost.length, "photo")} didn't save before the page refreshed, so we gave you the shot back`, "heartFill", 4000);
      }
    }
    S.shots.sort((a, b) => a.n - b.n);
    if (changed) saveShots();
  }

  async function syncServer() {
    try {
      const r = await API.status(S.device);
      if (r && r.ok) {
        if (typeof r.max === "number" && r.max > 0) MAX = r.max;
        S.serverUsed = Number(r.used) || 0;
        setUsed(Math.min(MAX, S.serverUsed));
        renderAll();
        if (remaining() <= 0 && S.screen === "camera" && !S.review) show("done");
      }
    } catch (e) { /* offline is fine, the local count is used */ }
  }

  function onStorage(e) {
    if (!e.key || !e.key.startsWith("zc_")) return;
    loadShots();
    const p = LS.get(K.profile, null);
    if (p) S.profile = p;
    renderAll();
    if (remaining() <= 0 && S.screen === "camera" && !S.review) show("done");
  }

  /* ================= INIT ================= */
  function applyEventInfo() {
    $("babyName").textContent = C.BABY_NAME || "Baby";
    $("eventTitle").textContent = C.EVENT_TITLE || "Holy Baptism";
    const meta = [C.EVENT_DATE, C.EVENT_PLACE].filter(Boolean).join(" · ");
    $("eventMeta").textContent = meta;
    $("eventMeta").hidden = !meta;
    const lead = $("leadText");
    lead.textContent = `Help us capture Baby ${BABY_FIRST}'s special day! You get `;
    lead.append(el("b", "", `${MAX} shots`), document.createTextNode(", so make each one count "));
    lead.insertAdjacentHTML("beforeend", I.svg("heartFill", "lead-heart"));
    $("roleLegend").textContent = `Who are you to Baby ${BABY_FIRST}?`;
    $("doneMsg").textContent = `Thank you for being part of Baby ${BABY_FIRST}'s christening! `;
    $("doneMsg").insertAdjacentHTML("beforeend", I.svg("heartFill", "lead-heart"));
    document.querySelectorAll("[data-bunting]").forEach((b) => {
      b.dataset.bunting = BABY_FIRST;
      if (window.Decor) window.Decor.rebuildBunting(b);
    });
    $("demoRibbon").hidden = !API.DEMO;

    const ua = navigator.userAgent || "";
    if (/FBAN|FBAV|FB_IAB|FBIOS|Instagram|Line\/|Messenger|MicroMessenger|TikTok|Snapchat|musical_ly/i.test(ua)) {
      $("inAppTip").hidden = false;
    }
  }

  function bind() {
    $("nameForm").addEventListener("submit", onSubmitName);
    $("firstName").addEventListener("input", updatePreview);
    $("customRole").addEventListener("input", updatePreview);
    $("backToCam").addEventListener("click", () => show(remaining() > 0 ? "camera" : "done"));
    $("whoChip").addEventListener("click", () => openWelcome(true));
    $("shutter").addEventListener("click", onShutter);
    $("flipBtn").addEventListener("click", flipCamera);
    $("torchBtn").addEventListener("click", toggleTorch);
    $("fileInput").addEventListener("change", onFilePicked);
    $("retakeBtn").addEventListener("click", retake);
    $("keepBtn").addEventListener("click", keepPhoto);
    $("galleryBtn").addEventListener("click", () => { renderMine(); $("mine").hidden = false; });
    $("mineClose").addEventListener("click", () => { $("mine").hidden = true; });
    $("mine").addEventListener("click", (e) => { if (e.target === $("mine")) $("mine").hidden = true; });
    $("retryBtn").addEventListener("click", () => { S.backoff = 0; pump(); });
    $("copyLinkBtn").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(location.href); toast("Copied! Paste it into Safari or Chrome", "check"); }
      catch (e) { prompt("Copy this link:", location.href); }
    });

    video.addEventListener("loadedmetadata", fitViewfinder);
    video.addEventListener("resize", fitViewfinder);
    window.addEventListener("resize", fitViewfinder);
    window.addEventListener("orientationchange", () => setTimeout(fitViewfinder, 300));

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { stopCamera(); return; }
      if (S.screen === "camera" && !S.review) startCamera();
      pump();
      syncServer();
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted && S.screen === "camera" && !S.review) { stopCamera(); startCamera(); }
    });
    window.addEventListener("online", () => { S.backoff = 0; pump(); renderAll(); });
    window.addEventListener("offline", renderAll);
    window.addEventListener("storage", onStorage);
    window.addEventListener("beforeunload", (e) => {
      if (S.shots.some((s) => s.st === "pending")) { e.preventDefault(); e.returnValue = ""; }
    });
    // safety net: retry now and then (e.g. if another tab that was uploading got closed)
    setInterval(() => { if (!S.uploading && S.shots.some((s) => s.st === "pending")) pump(); }, 15000);
  }

  /* ---------------- ?reset=ADMIN_KEY : fresh shots for this phone (testing) ---------------- */
  async function handleReset() {
    let key = null;
    try { key = new URLSearchParams(location.search).get("reset"); } catch (e) { /* ignore */ }
    if (key == null) return false;
    // remove the key from the address bar right away
    try {
      const u = new URL(location.href);
      u.searchParams.delete("reset");
      history.replaceState(null, "", u.pathname + u.search + u.hash);
    } catch (e) { /* ignore */ }

    let ok = false;
    try { const r = await API.list(key, 1e12); ok = !!(r && r.ok); } catch (e) { ok = false; }
    if (!ok) {
      toast("Reset link is not valid (wrong key or no connection)", "alert", 4000, true);
      return false;
    }
    try { Object.values(K).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
    document.cookie = "zc_device=; max-age=0; path=/";
    try { await Q.clear(); } catch (e) { /* ignore */ }
    return true;
  }

  async function init() {
    applyEventInfo();
    buildRoles();
    bind();
    const wasReset = await handleReset();

    S.device = ensureDevice();
    S.profile = LS.get(K.profile, null);
    if (S.profile && (!S.profile.role || !S.profile.name)) S.profile = null;
    loadShots();
    await Q.init();
    await reconcileQueue();

    if (remaining() <= 0) show("done");
    else if (S.profile) {
      show("camera");
      if (used() > 0) toast(`Welcome back, ${greetName(S.profile)}! You have ${plural(remaining(), "shot")} left`, "wave", 3000, true);
    } else openWelcome(false);
    if (wasReset) toast(`This phone was reset: ${plural(remaining(), "shot")} ready`, "checkCircle", 3500, true);

    pump();
    syncServer();
  }

  init();
})();
