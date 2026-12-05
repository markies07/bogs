/* =========================================================
   Cute decorations shared by every page:
   kawaii clouds, balloons, bubbles, stars, bunting, stickers.
   Fills any `.sky`, `[data-bunting]` and `[data-sticker]` element.
   ========================================================= */
(function () {
  "use strict";

  const INK = "#3a4a5c";
  const BLUSH = "#f8bfcb";

  const FACES = {
    happy:
      `<circle cx="86" cy="74" r="4.6" fill="${INK}"/><circle cx="114" cy="74" r="4.6" fill="${INK}"/>` +
      `<circle cx="87.6" cy="72.4" r="1.4" fill="#fff"/><circle cx="115.6" cy="72.4" r="1.4" fill="#fff"/>` +
      `<path d="M93 84q7 6 14 0" stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
    sleepy:
      `<path d="M79 74q6 5 12 0M109 74q6 5 12 0" stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="100" cy="86" rx="3.2" ry="2.6" fill="${INK}"/>` +
      `<text x="146" y="44" font-family="Fredoka, sans-serif" font-weight="700" font-size="17" fill="#9cc3e4">z</text>` +
      `<text x="158" y="30" font-family="Fredoka, sans-serif" font-weight="700" font-size="12" fill="#9cc3e4">z</text>`,
    wink:
      `<circle cx="86" cy="74" r="4.6" fill="${INK}"/><circle cx="87.6" cy="72.4" r="1.4" fill="#fff"/>` +
      `<path d="M108 75q6-5 12 0" stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
      `<path d="M91 83q9 9 18 0" stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`
  };

  function cloudSvg(face) {
    return (
      `<svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">` +
      `<g fill="#fff"><circle cx="58" cy="76" r="32"/><circle cx="100" cy="56" r="42"/><circle cx="146" cy="74" r="32"/>` +
      `<rect x="38" y="72" width="128" height="36" rx="18"/></g>` +
      `<ellipse cx="73" cy="88" rx="8.5" ry="4.8" fill="${BLUSH}" opacity=".85"/>` +
      `<ellipse cx="127" cy="88" rx="8.5" ry="4.8" fill="${BLUSH}" opacity=".85"/>` +
      (FACES[face] || FACES.happy) +
      `</svg>`
    );
  }

  function balloonSvg(c) {
    return (
      `<svg viewBox="0 0 44 112" aria-hidden="true" focusable="false">` +
      `<path d="M22 54c-5 12 5 20 0 32s5 16 0 26" stroke="#aebfd1" stroke-width="1.4" fill="none"/>` +
      `<path d="M22 2c11 0 20 9 20 22 0 15-11 28-20 28S2 39 2 24C2 11 11 2 22 2z" fill="${c}"/>` +
      `<path d="M18.5 51l3.5 5 3.5-5z" fill="${c}"/>` +
      `<ellipse cx="13.5" cy="15" rx="3.8" ry="8" fill="#fff" opacity=".6" transform="rotate(25 13.5 15)"/>` +
      `</svg>`
    );
  }

  const STAR_PATH = "M12 2.5l2.6 6.1 6.6.5-5 4.3 1.6 6.4L12 16.4l-5.8 3.4 1.6-6.4-5-4.3 6.6-.5z";
  const starSvg = (c) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="${c}" d="${STAR_PATH}"/></svg>`;
  const heartSvg = (c) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="${c}" d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3.1 4.5 6.7 4.5c2.1 0 3.9 1.2 5.3 3 1.4-1.8 3.2-3 5.3-3 3.6 0 5.8 3.7 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>`;

  const R = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function buildSky(sky) {
    const small = window.innerWidth < 640;
    const calm = sky.hasAttribute("data-calm"); // fewer moving things (camera screen)
    const parts = [];

    parts.push('<div class="sky-dots"></div>');

    // twinkling stars
    const nStars = small ? 12 : 20;
    for (let i = 0; i < nStars; i++) {
      const s = R(8, 17).toFixed(0);
      parts.push(
        `<span class="twinkle" style="left:${R(1, 97).toFixed(1)}%;top:${R(2, 70).toFixed(1)}%;width:${s}px;height:${s}px;` +
          `animation-delay:-${R(0, 5).toFixed(1)}s;animation-duration:${R(2.8, 5.5).toFixed(1)}s">` +
          starSvg(Math.random() < 0.6 ? "#e7c77f" : "#ffffff") + `</span>`
      );
    }

    // kawaii clouds drifting across
    const faces = ["happy", "sleepy", "wink"];
    const nClouds = small ? 4 : 6;
    for (let i = 0; i < nClouds; i++) {
      const w = R(small ? 95 : 120, small ? 150 : 210).toFixed(0);
      const dur = R(60, 110);
      parts.push(
        `<div class="kcloud" style="top:${(3 + i * (62 / nClouds) + R(0, 6)).toFixed(1)}%;width:${w}px;` +
          `--x:${R(0, 85).toFixed(0)}vw;animation-duration:${dur.toFixed(0)}s;animation-delay:-${R(0, dur).toFixed(0)}s">` +
          `<div class="bob" style="animation-delay:-${R(0, 4).toFixed(1)}s">${cloudSvg(faces[i % faces.length])}</div></div>`
      );
    }

    if (!calm) {
      // balloons floating up
      const colors = ["#a6c9e6", "#f3dfae", "#bfe5d3", "#d9d0f3", "#9fc0e3", "#f6e6bf"];
      const nBalloons = small ? 4 : 8;
      for (let i = 0; i < nBalloons; i++) {
        const dur = R(26, 44);
        parts.push(
          `<div class="balloon" style="left:${R(2, 94).toFixed(1)}%;width:${R(30, 50).toFixed(0)}px;` +
            `animation-duration:${dur.toFixed(0)}s;animation-delay:-${R(0, dur).toFixed(0)}s">` +
            `<div class="sway" style="animation-delay:-${R(0, 3).toFixed(1)}s">${balloonSvg(colors[i % colors.length])}</div></div>`
        );
      }
    }

    // bubbles (baptism water)
    const nBubbles = calm ? (small ? 5 : 8) : small ? 9 : 16;
    for (let i = 0; i < nBubbles; i++) {
      const s = R(8, 28).toFixed(0);
      const dur = R(12, 24);
      parts.push(
        `<span class="bubble" style="left:${R(1, 98).toFixed(1)}%;width:${s}px;height:${s}px;` +
          `animation-duration:${dur.toFixed(1)}s;animation-delay:-${R(0, dur).toFixed(1)}s"></span>`
      );
    }

    // fluffy cloud bank at the bottom
    parts.push('<div class="bank bank-back"></div><div class="bank bank-front"></div>');

    sky.innerHTML = parts.join("");
  }

  function buildBunting(el) {
    const word = String(el.dataset.bunting || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
    const N = Math.max(9, word.length + 4);
    const W = 360, P0 = [0, 6], P1 = [W / 2, 46], P2 = [W, 6];
    const colors = ["#9fc4e6", "#f3dfae", "#bfe5d3", "#d9d0f3"];
    const start = Math.floor((N - word.length) / 2);
    let flags = "";
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const x = (1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0];
      const y = (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1];
      const dx = 2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]);
      const dy = 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      const letter = i >= start && i < start + word.length ? word[i - start] : "";
      const fill = letter ? "#7fb0dc" : colors[i % colors.length];
      flags +=
        `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})">` +
        `<g class="flag" style="animation-delay:-${(i * 0.35).toFixed(2)}s">` +
        `<path d="M-15 0H15L0 34Z" fill="${fill}"/>` +
        (letter
          ? `<text x="0" y="17" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="15" fill="#fff">${letter}</text>`
          : `<circle cx="-5" cy="8" r="2" fill="#fff" opacity=".8"/><circle cx="5" cy="8" r="2" fill="#fff" opacity=".8"/><circle cx="0" cy="16" r="2" fill="#fff" opacity=".8"/>`) +
        `</g></g>`;
    }
    el.innerHTML =
      `<svg viewBox="-4 0 368 86" aria-hidden="true" focusable="false">` +
      `<path d="M${P0} Q${P1} ${P2}" stroke="#c9a96e" stroke-width="2" fill="none" stroke-linecap="round"/>` +
      flags + `</svg>`;
  }

  function buildSticker(el) {
    const kind = el.dataset.sticker;
    if (kind === "cloud") el.innerHTML = cloudSvg(el.dataset.face || "happy");
    else if (kind === "star") el.innerHTML = starSvg(el.dataset.color || "#e7c77f");
    else if (kind === "heart") el.innerHTML = heartSvg(el.dataset.color || "#f4a9b8");
    else if (kind === "balloon") el.innerHTML = balloonSvg(el.dataset.color || "#a6c9e6");
  }

  /* little celebration burst */
  function confetti(count) {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = document.createElement("div");
    layer.className = "confetti";
    layer.setAttribute("aria-hidden", "true");
    const colors = ["#9fc4e6", "#e7c77f", "#bfe5d3", "#d9d0f3", "#f8bfcb", "#ffffff"];
    let html = "";
    for (let i = 0; i < (count || 46); i++) {
      const c = pick(colors);
      const shape = Math.random();
      const inner = shape < 0.35 ? starSvg(c) : shape < 0.55 ? heartSvg(c) : "";
      html +=
        `<span class="${inner ? "cf-svg" : "cf-dot"}" style="left:${R(0, 100).toFixed(1)}%;` +
        `${inner ? "" : `background:${c};`}width:${R(8, 16).toFixed(0)}px;height:${R(8, 16).toFixed(0)}px;` +
        `animation-duration:${R(2.4, 4.2).toFixed(2)}s;animation-delay:${R(0, 0.8).toFixed(2)}s;` +
        `--dx:${R(-60, 60).toFixed(0)}px;--rot:${R(-540, 540).toFixed(0)}deg">${inner}</span>`;
    }
    layer.innerHTML = html;
    document.body.append(layer);
    setTimeout(() => layer.remove(), 5600);
  }

  function init() {
    document.querySelectorAll(".sky").forEach(buildSky);
    document.querySelectorAll("[data-bunting]").forEach(buildBunting);
    document.querySelectorAll("[data-sticker]").forEach(buildSticker);
  }

  window.Decor = { confetti, cloudSvg, starSvg, heartSvg, rebuildBunting: buildBunting };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
