/* =========================================================
   Mommy dashboard: new photos show up in real time
   ========================================================= */
(function () {
  "use strict";

  const C = window.APP_CONFIG;
  const API = window.API;
  const $ = (id) => document.getElementById(id);
  const POLL = Math.max(2000, Number(C.POLL_MS) || 4000);
  const KEY_LS = "zc_admin_key";

  const S = {
    key: null,
    items: [],          // oldest → newest
    ids: new Set(),
    cursor: 0,
    filter: null,       // "Auntie Maria" or null
    timer: null,
    fails: 0,
    loadedOnce: false,
    lb: -1,
    ss: { on: false, timer: null, idx: -1, priority: [], front: "A", wake: null },
    newIds: new Set()
  };

  /* ---------------- helpers ---------------- */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;   // textContent only: names can never inject HTML
    return e;
  }
  const who = (it) => API.formatWho(it.role, it.name);
  const fmtTime = (ts) => {
    if (!ts) return "";
    try { return new Date(ts).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }); }
    catch (e) { return ""; }
  };
  function ago(ts) {
    if (!ts) return "–";
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) return "just now";
    const m = Math.round(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return `${h} hr ago`;
  }
  let toastTimer;
  function toast(msg, icon, ms = 3200) {
    const t = $("toast");
    t.innerHTML = icon ? window.Icons.svg(icon) : "";
    t.append(document.createTextNode(msg));
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }

  /* ---------------- image loading with retry ----------------
     A fresh Drive upload can take a few seconds before its thumbnail exists. */
  function loadImg(img, item, size, onDone) {
    const box = img.parentElement;
    let attempt = 0;
    const tok = {};
    img._zcTok = tok; // so a stale retry can't overwrite a newer image
    const tryLoad = () => {
      if (img._zcTok !== tok) return;
      if (!img.isConnected && attempt > 0) return;
      const url = attempt < 4 ? API.thumbUrl(item, size) : API.fallbackUrl(item, size);
      if (!url) { fail(); return; }
      img.src = attempt > 0 && attempt < 4 && !API.DEMO ? url + "&t=" + attempt : url;
    };
    const fail = () => {
      if (box) { box.classList.remove("loading"); box.classList.add("broken"); }
      if (onDone) onDone(false);
    };
    img.onload = () => {
      img.classList.add("loaded");
      if (box) box.classList.remove("loading", "broken");
      if (onDone) onDone(true);
    };
    img.onerror = () => {
      attempt++;
      if (attempt <= 6) setTimeout(tryLoad, 2500 * attempt);
      else fail();
    };
    if (box) box.classList.add("loading");
    tryLoad();
  }

  /* ---------------- key gate ---------------- */
  function readKey() {
    const u = new URL(location.href);
    const k = u.searchParams.get("key");
    if (k) {
      try { localStorage.setItem(KEY_LS, k); } catch (e) { /* ignore */ }
      u.searchParams.delete("key");
      // remove the key from the address bar (so it isn't visible when screen sharing)
      history.replaceState(null, "", u.pathname + u.search + u.hash);
      return k;
    }
    try { return localStorage.getItem(KEY_LS); } catch (e) { return null; }
  }
  function showGate(msg) {
    clearTimeout(S.timer);
    $("dash").hidden = true;
    $("gate").hidden = false;
    $("gateError").textContent = msg || "";
    setTimeout(() => $("gateKey").focus(), 50);
  }
  function onGateSubmit(e) {
    e.preventDefault();
    const k = $("gateKey").value.trim();
    if (!k) return;
    S.key = k;
    try { localStorage.setItem(KEY_LS, k); } catch (err) { /* ignore */ }
    $("gateError").textContent = "";
    start();
  }

  /* ---------------- polling ---------------- */
  function setLive(state, text) {
    const l = $("live");
    l.className = "live " + state;
    $("liveText").textContent = text;
  }
  function banner(msg) {
    $("banner").textContent = msg || "";
    $("banner").hidden = !msg;
  }

  function resetData() {
    S.items = []; S.ids.clear(); S.cursor = 0; S.filter = null;
    $("grid").textContent = "";
  }

  async function poll() {
    clearTimeout(S.timer);
    const added = [];
    try {
      let more = true, guard = 0;
      while (more && guard++ < 50) {
        const r = await API.list(S.key, S.cursor);
        if (!r || !r.ok) {
          if (r && r.error === "unauthorized") {
            try { localStorage.removeItem(KEY_LS); } catch (e) { /* ignore */ }
            showGate("That admin key didn't work. Please try again.");
            return;
          }
          throw new API.ApiError((r && r.error) || "unknown");
        }
        if (typeof r.total === "number" && r.total < S.cursor) {
          // rows were deleted from the Google Sheet → reload everything
          resetData();
          continue;
        }
        for (const it of r.items || []) {
          if (!it || !it.id || S.ids.has(it.id)) continue;
          S.ids.add(it.id);
          S.items.push(it);
          added.push(it);
        }
        S.cursor = typeof r.cursor === "number" ? r.cursor : S.cursor + (r.items || []).length;
        more = !!r.hasMore;
      }
      S.fails = 0;
      setLive("on", "Live");
      banner("");
      const first = !S.loadedOnce;
      S.loadedOnce = true;
      if (added.length || first) render(added, first);
    } catch (e) {
      S.fails++;
      setLive("off", "Reconnecting…");
      if (e && e.code === "bad_deploy") {
        banner("The Apps Script deployment is misconfigured: it must be “Execute as: Me” and “Who has access: Anyone”. See SETUP.md.");
      } else if (S.fails >= 3) {
        banner("Can't reach the server. Please check the internet connection. Retrying automatically…");
      }
      console.warn("[Live album] poll failed:", e);
    }
    const base = document.hidden && !S.ss.on ? Math.max(POLL, 15000) : POLL;
    const delay = S.fails ? Math.min(30000, base * Math.pow(2, Math.min(S.fails, 3))) : base;
    S.timer = setTimeout(poll, delay);
  }

  /* ---------------- rendering ---------------- */
  function filtered() {
    return S.filter ? S.items.filter((it) => who(it) === S.filter) : S.items;
  }

  function cardFor(it, isNew) {
    const fig = el("figure", "pcard" + (isNew ? " enter" : ""));
    fig.tabIndex = 0;
    fig.dataset.id = it.id;
    // slight polaroid tilt (stable per photo)
    let h = 0;
    for (const ch of String(it.id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    fig.style.setProperty("--r", ((Math.abs(h) % 50) / 10 - 2.5).toFixed(1) + "deg");

    const box = el("div", "pimg");
    const img = el("img");
    img.alt = `Photo by ${who(it)}`;
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    box.append(img);
    const cap = el("figcaption");
    cap.append(el("span", "who", who(it)), el("time", "", fmtTime(it.ts)));
    fig.append(box, cap);
    if (isNew) {
      const b = el("span", "new", "NEW");
      fig.append(b);
      setTimeout(() => b.remove(), 15000);
    }
    loadImg(img, it, 600);
    fig.addEventListener("click", () => openLightbox(it.id));
    fig.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(it.id); } });
    return fig;
  }

  function renderGrid() {
    const grid = $("grid");
    grid.textContent = "";
    const frag = document.createDocumentFragment();
    filtered().slice().reverse().forEach((it) => frag.append(cardFor(it, false)));
    grid.append(frag);
  }

  function render(added, first) {
    if (first) renderGrid();
    else {
      const grid = $("grid");
      for (const it of added) {
        if (S.filter && who(it) !== S.filter) continue;
        grid.prepend(cardFor(it, true));
      }
      const last = added[added.length - 1];
      toast(added.length === 1 ? `New photo from ${who(last)}!` : `${added.length} new photos! (latest from ${who(last)})`, "camera");
      if (S.ss.on) {
        S.ss.priority.push(...added.map((x) => x.id));
        if (!S.ss.timer || $("ssEmpty").hidden === false) nextSlide();
      }
    }
    renderChips();
    renderStats();
    $("empty").hidden = S.items.length > 0;
  }

  function renderChips() {
    const counts = new Map();
    for (const it of S.items) counts.set(who(it), (counts.get(who(it)) || 0) + 1);
    const nav = $("chips");
    nav.textContent = "";
    if (!S.items.length) return;
    const mk = (label, value, count) => {
      const b = el("button", "chip", label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(S.filter === value));
      b.append(el("span", "count", String(count)));
      b.addEventListener("click", () => {
        S.filter = S.filter === value ? null : value;
        renderChips();
        renderGrid();
      });
      nav.append(b);
    };
    mk("All", null, S.items.length);
    Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .forEach(([name, n]) => mk(name, name, n));
  }

  function renderStats() {
    $("statPhotos").textContent = S.items.length;
    const nGuests = new Set(S.items.map(who)).size;
    $("statGuests").textContent = nGuests;
    $("statGuests").nextElementSibling.textContent = nGuests === 1 ? "guest snapping" : "guests snapping";
    $("statPhotos").nextElementSibling.textContent = S.items.length === 1 ? "photo" : "photos";
    const last = S.items[S.items.length - 1];
    $("statLast").textContent = last ? ago(last.ts) : "–";
  }

  /* ---------------- lightbox ---------------- */
  function openLightbox(id) {
    const list = filtered();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    S.lb = i;
    $("lightbox").hidden = false;
    showLb();
  }
  function showLb() {
    const list = filtered();
    if (!list.length) { closeLightbox(); return; }
    S.lb = (S.lb + list.length) % list.length;
    const it = list[S.lb];
    const img = $("lbImg");
    img.classList.remove("loaded");
    img.alt = `Photo by ${who(it)}`;
    loadImg(img, it, 1600);
    $("lbWho").textContent = who(it);
    $("lbMeta").textContent = `${fmtTime(it.ts)} · ${list.length - S.lb} of ${list.length}`;
    const open = $("lbOpen");
    open.href = API.fileUrl(it);
    open.hidden = API.DEMO;
  }
  function closeLightbox() { $("lightbox").hidden = true; S.lb = -1; $("lbImg").removeAttribute("src"); }
  // grid is newest-first → "next" = older
  const lbNext = () => { S.lb -= 1; showLb(); };
  const lbPrev = () => { S.lb += 1; showLb(); };

  /* ---------------- slideshow (for a TV/projector) ---------------- */
  async function startSlideshow() {
    S.ss.on = true;
    S.ss.idx = S.items.length; // start from the newest
    $("slideshow").hidden = false;
    $("ssBaby").textContent = `Baby ${String(C.BABY_NAME || "").split(" ")[0]}`;
    try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch (e) { /* ignore */ }
    try { if (navigator.wakeLock) S.ss.wake = await navigator.wakeLock.request("screen"); } catch (e) { /* ignore */ }
    nextSlide();
  }
  function stopSlideshow() {
    S.ss.on = false;
    clearTimeout(S.ss.timer);
    S.ss.timer = null;
    $("slideshow").hidden = true;
    ["ssA", "ssB"].forEach((id) => { $(id).classList.remove("show"); $(id).removeAttribute("src"); });
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ignore */ }
    try { if (S.ss.wake) S.ss.wake.release(); } catch (e) { /* ignore */ }
    S.ss.wake = null;
  }
  function nextSlide() {
    if (!S.ss.on) return;
    clearTimeout(S.ss.timer);
    if (!S.items.length) {
      $("ssEmpty").hidden = false;
      $("ssWho").textContent = "";
      S.ss.timer = null;
      return;
    }
    $("ssEmpty").hidden = true;
    let it, isNew = false;
    while (S.ss.priority.length && !it) {
      const id = S.ss.priority.shift();
      it = S.items.find((x) => x.id === id);
      isNew = !!it;
    }
    if (!it) {
      S.ss.idx = (S.ss.idx - 1 + S.items.length) % S.items.length; // newest → oldest, looping
      it = S.items[S.ss.idx];
    }
    const back = S.ss.front === "A" ? $("ssB") : $("ssA");
    const front = S.ss.front === "A" ? $("ssA") : $("ssB");
    let settled = false;
    loadImg(back, it, 1920, (ok) => {
      if (settled || !S.ss.on) return;
      settled = true;
      if (ok) {
        back.classList.remove("show"); void back.offsetWidth; back.classList.add("show");
        front.classList.remove("show");
        S.ss.front = S.ss.front === "A" ? "B" : "A";
        $("ssWho").innerHTML = window.Icons.svg("camera");
        $("ssWho").append(document.createTextNode(who(it)));
        $("ssNew").hidden = !isNew;
      }
      S.ss.timer = setTimeout(nextSlide, ok ? (isNew ? 9000 : 6500) : 300);
    });
    // safety: move on if it still hasn't loaded
    setTimeout(() => {
      if (!settled && S.ss.on) { settled = true; S.ss.timer = setTimeout(nextSlide, 200); }
    }, 25000);
  }

  /* ---------------- init ---------------- */
  function applyConfig() {
    $("babyName").textContent = C.BABY_NAME || "Baby";
    $("eventTitle").textContent = C.EVENT_TITLE || "Holy Baptism";
    document.title = `Live Album · ${C.BABY_NAME || "Baby"}'s Christening`;
    const hasDrive = /^https?:\/\//.test(C.DRIVE_FOLDER_URL || "");
    $("driveBtn").hidden = !hasDrive;
    if (hasDrive) $("driveBtn").href = C.DRIVE_FOLDER_URL;
    $("demoRibbon").hidden = !API.DEMO;
  }

  function bind() {
    $("gateForm").addEventListener("submit", onGateSubmit);
    $("slideBtn").addEventListener("click", startSlideshow);
    $("ssClose").addEventListener("click", stopSlideshow);
    $("slideshow").addEventListener("dblclick", stopSlideshow);
    document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && S.ss.on) stopSlideshow(); });
    $("lbClose").addEventListener("click", closeLightbox);
    $("lbNext").addEventListener("click", lbNext);
    $("lbPrev").addEventListener("click", lbPrev);
    $("lightbox").addEventListener("click", (e) => { if (e.target === $("lightbox")) closeLightbox(); });
    let tx = null;
    $("lightbox").addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
    $("lightbox").addEventListener("touchend", (e) => {
      if (tx == null) return;
      const dx = e.changedTouches[0].clientX - tx;
      tx = null;
      if (Math.abs(dx) > 50) (dx < 0 ? lbNext : lbPrev)();
    });
    document.addEventListener("keydown", (e) => {
      if (S.ss.on && e.key === "Escape") { stopSlideshow(); return; }
      if ($("lightbox").hidden) return;
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowRight") lbNext();
      else if (e.key === "ArrowLeft") lbPrev();
    });
    document.addEventListener("visibilitychange", async () => {
      if (!document.hidden) {
        poll();
        if (S.ss.on && navigator.wakeLock) { try { S.ss.wake = await navigator.wakeLock.request("screen"); } catch (e) { /* ignore */ } }
      }
    });
    window.addEventListener("online", poll);
    if (API.DEMO) window.addEventListener("storage", (e) => { if (e.key === "zc_demo_photos") poll(); });
    setInterval(renderStats, 30000);
  }

  function start() {
    $("resetPhoneLink").href = "./?reset=" + encodeURIComponent(S.key);
    $("gate").hidden = true;
    $("dash").hidden = false;
    resetData();
    S.loadedOnce = false;
    setLive("", "Connecting…");
    poll();
  }

  applyConfig();
  bind();
  S.key = API.DEMO ? "demo" : readKey();
  if (!S.key) showGate();
  else start();
})();
