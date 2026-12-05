/* =========================================================
   Icon set (no emoji): soft line icons + cute role avatars.
   - Icons.svg(name, cls)      → line/filled UI icon (24×24)
   - Icons.avatar(role)        → round illustrated avatar (48×48)
   - Any element with data-icon="name" gets its icon filled in.
   ========================================================= */
(function () {
  "use strict";

  const LINE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

  const P = {
    camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
    cameraOff: '<path d="M3 3l18 18"/><path d="M9.4 4h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v7.8M17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8A2.5 2.5 0 0 1 6 6"/><path d="M10 10.2a3.5 3.5 0 0 0 4.8 4.8"/>',
    heart: '<path d="M12 20s-7-4.4-8.9-8.6C1.7 8.2 3.6 5 6.8 5c2 0 3.6 1.1 5.2 3 1.6-1.9 3.2-3 5.2-3 3.2 0 5.1 3.2 3.7 6.4C19 15.6 12 20 12 20z"/>',
    sparkle: '<path d="M11 4c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7z"/><path d="M19 3v3.5M17.25 4.75h3.5"/>',
    cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-4.5-4.5-8.5 8"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M15.6 14.2c2.6-.3 4.5 1.3 4.9 4.3"/>',
    wifiOff: '<path d="M3 3l18 18"/><path d="M8.6 16.4a5 5 0 0 1 6.8 0"/><path d="M5 12.6a10 10 0 0 1 4.3-2.4M19 12.6a10 10 0 0 0-3-2.1"/><path d="M2 9.1a14.5 14.5 0 0 1 4.6-2.8M22 9.1A14.5 14.5 0 0 0 11 5.1"/><path d="M12 19.6h.01"/>',
    upload: '<path d="M12 15V5M8 9l4-4 4 4"/><path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    checkCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.3l2.6 2.6 5-5.2"/>',
    printer: '<path d="M7 9V4h10v5"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    retake: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4h4"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
    pencil: '<path d="M14.5 5.5l4 4"/><path d="M4 20l1-4.5L15.8 4.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z"/>',
    alert: '<path d="M12 4.5 2.8 19.5h18.4z"/><path d="M12 10v4M12 17h.01"/>',
    wave: '<path d="M7 11.5V6.8a1.5 1.5 0 0 1 3 0V11M10 10V5.3a1.5 1.5 0 0 1 3 0V10M13 10V6.3a1.5 1.5 0 0 1 3 0v6.2"/><path d="M16 9.5a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-.6a6 6 0 0 1-4.6-2.2L4.3 15.3a1.5 1.5 0 0 1 2.2-2L7 13.8"/>'
  };
  // filled icons
  const F = {
    heartFill: '<path fill="currentColor" d="M12 20.5s-7.5-4.6-9.6-9.3C.9 7.7 3.1 4 6.7 4c2.1 0 3.9 1.2 5.3 3 1.4-1.8 3.2-3 5.3-3 3.6 0 5.8 3.7 4.3 7.2C19.5 15.9 12 20.5 12 20.5z"/>',
    starFill: '<path fill="currentColor" d="M12 2.5l2.6 6.1 6.6.5-5 4.3 1.6 6.4L12 16.4l-5.8 3.4 1.6-6.4-5-4.3 6.6-.5z"/>',
    sparkleFill: '<path fill="currentColor" d="M11 3c.7 4.9 2.6 7.3 7.5 8-4.9.7-6.8 3.1-7.5 8-.7-4.9-2.6-7.3-7.5-8 4.9-.7 6.8-3.1 7.5-8z"/><path fill="currentColor" d="M19 2.5c.3 1.9 1 2.6 2.8 2.9-1.9.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1 2.8-2.9z"/>'
  };

  function svg(name, cls) {
    const extra = cls ? " " + cls : "";
    if (F[name]) return `<svg class="ic${extra}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${F[name]}</svg>`;
    return `<svg class="ic${extra}" viewBox="0 0 24 24" ${LINE} aria-hidden="true" focusable="false">${P[name] || ""}</svg>`;
  }

  /* ---------------- role avatars ---------------- */
  const SKIN = "#ffe1cf", INK = "#3a4a5c", BLUSH = "#f7b3c0";
  const HAIR = { brown: "#7a5440", dark: "#4a3b35", auburn: "#8d5a3b", gray: "#cfd5de" };

  const face = (opts) => {
    const o = opts || {};
    let s = `<circle cx="24" cy="26" r="13" fill="${SKIN}"/>`;
    s += `<ellipse cx="16.8" cy="30.6" rx="2.3" ry="1.4" fill="${BLUSH}"/><ellipse cx="31.2" cy="30.6" rx="2.3" ry="1.4" fill="${BLUSH}"/>`;
    s += `<circle cx="19.5" cy="26.5" r="${o.glasses ? 1.4 : 1.7}" fill="${INK}"/><circle cx="28.5" cy="26.5" r="${o.glasses ? 1.4 : 1.7}" fill="${INK}"/>`;
    if (!o.noSmile) s += `<path d="M20.5 31.2q3.5 3 7 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    return s;
  };
  const shortHair = (c) => `<path d="M11 25.5c-.5-9 5.5-14.5 13-14.5s13.5 5.5 13 14.5c-2.5-3.6-5.3-5.6-8.5-6.2-1.2 1.6-3.2 2.4-5.5 2.4-2.6 0-4.8-.9-6-2.5-2.8.8-4.6 2.6-6 6.3z" fill="${c}"/>`;
  const longBack = (c) => `<path d="M10 27c0-10 6-17 14-17s14 7 14 17v11.5c0 1.4-1.1 2.5-2.5 2.5h-23c-1.4 0-2.5-1.1-2.5-2.5z" fill="${c}"/>`;
  const fringe = (c) => `<path d="M11 25c.5-8 6-13 13-13s12.5 5 13 13c-3.5-2.6-7-4.6-11-5-1.8 1.8-4.5 3-8 3.3-2.6.3-5 .9-7 1.7z" fill="${c}"/>`;
  const glasses = `<g fill="none" stroke="${INK}" stroke-width="1.4"><circle cx="19.5" cy="26.5" r="3.6"/><circle cx="28.5" cy="26.5" r="3.6"/><path d="M23.1 26.3h1.8"/></g>`;
  const mustache = (c) => `<path d="M19.5 31c1.8-1.4 3.4-1.2 4.5-.2 1.1-1 2.7-1.2 4.5.2-1.3 1.6-3 1.8-4.5 1-1.5.8-3.2.6-4.5-1z" fill="${c}"/><path d="M21.8 34.2q2.2 1.5 4.4 0" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;

  const AV = {
    Uncle: () => face({ noSmile: true }) + shortHair(HAIR.dark) + mustache(HAIR.dark),
    Auntie: () => longBack(HAIR.auburn) + face() + fringe(HAIR.auburn) +
      `<circle cx="11.2" cy="31.5" r="1.5" fill="#e2c27e"/><circle cx="36.8" cy="31.5" r="1.5" fill="#e2c27e"/>`,
    Godfather: () => face() + shortHair(HAIR.dark) +
      `<path d="M17.5 40.5l5.3-2.8v5.6zM30.5 40.5l-5.3-2.8v5.6z" fill="#6b9fcd"/><circle cx="24" cy="40.5" r="1.8" fill="#3e6c98"/>`,
    Godmother: () => longBack(HAIR.brown) + face() + fringe(HAIR.brown) +
      `<g fill="${BLUSH}"><circle cx="34.5" cy="11.9" r="2.2"/><circle cx="37" cy="13.7" r="2.2"/><circle cx="36.1" cy="16.6" r="2.2"/><circle cx="32.9" cy="16.6" r="2.2"/><circle cx="32" cy="13.7" r="2.2"/></g><circle cx="34.5" cy="14.5" r="1.5" fill="#e2c27e"/>`,
    Grandpa: () => face({ noSmile: true, glasses: true }) +
      `<path d="M11.2 27.5c-.8-3.5.3-6.5 2.6-8 .2 2.8 1 5 2.2 6.5zM36.8 27.5c.8-3.5-.3-6.5-2.6-8-.2 2.8-1 5-2.2 6.5z" fill="${HAIR.gray}"/>` +
      `<path d="M18 16.5q3-2.4 6-2.6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".9"/>` +
      glasses + mustache(HAIR.gray),
    Grandma: () => `<circle cx="24" cy="11" r="5.2" fill="${HAIR.gray}"/>` + face({ glasses: true }) +
      `<path d="M11 25.5c0-8 6-13.5 13-13.5s13 5.5 13 13.5c-2-3-6-5.2-13-5.2s-11 2.2-13 5.2z" fill="${HAIR.gray}"/>` + glasses,
    Mommy: () => longBack(HAIR.brown) + face() + fringe(HAIR.brown) +
      `<path transform="translate(32.5 32.5) scale(.46)" d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3.1 4.5 6.7 4.5c2.1 0 3.9 1.2 5.3 3 1.4-1.8 3.2-3 5.3-3 3.6 0 5.8 3.7 4.3 7.2C19.5 16.4 12 21 12 21z" fill="#f08fa8"/>`,
    Daddy: () => face() + shortHair(HAIR.dark) +
      `<path d="M11.3 27.5c.6 7.2 5.8 12 12.7 12s12.1-4.8 12.7-12c-1.6 1.9-3.4 3.1-5.4 3.5-1.6 2.4-4.2 3.6-7.3 3.6s-5.7-1.2-7.3-3.6c-2-.4-3.8-1.6-5.4-3.5z" fill="${HAIR.dark}"/>`,
    Brother: () => face() +
      `<path d="M11.5 23.5c0 2 .3 3.6 1 4.9l1.6-4.9z" fill="${HAIR.brown}"/>` +
      `<path d="M11.2 23.5c0-7.6 5.7-12.5 12.8-12.5s12.8 4.9 12.8 12.5z" fill="#86b4dc"/>` +
      `<path d="M24 23.5h15.5c0 1.8-1.4 3-3.2 3H24z" fill="#5288bb"/><circle cx="24" cy="11.6" r="1.4" fill="#5288bb"/>`,
    Sister: () => `<circle cx="9.6" cy="25" r="4.6" fill="${HAIR.brown}"/><circle cx="38.4" cy="25" r="4.6" fill="${HAIR.brown}"/>` +
      face() +
      `<path d="M11.2 24c.8-7.5 6.3-12 12.8-12s12 4.5 12.8 12c-3.6-2.8-8-4-12.8-4s-9.2 1.2-12.8 4z" fill="${HAIR.brown}"/>` +
      `<path d="M9.5 18.6l3 2-3 2zM15.5 18.6l-3 2 3 2zM32.5 18.6l3 2-3 2zM38.5 18.6l-3 2 3 2z" fill="#f08fa8"/>`,
    Friend: () =>
      `<circle cx="16.5" cy="26" r="9.5" fill="${SKIN}"/>` +
      `<path d="M7.2 25c0-6.6 4.2-10.5 9.3-10.5s9.3 3.9 9.3 10.5c-2-2.6-5-4-9.3-4s-7.3 1.4-9.3 4z" fill="${HAIR.brown}"/>` +
      `<circle cx="13.6" cy="26.8" r="1.3" fill="${INK}"/><circle cx="19.4" cy="26.8" r="1.3" fill="${INK}"/>` +
      `<path d="M14.2 30.2q2.3 2 4.6 0" stroke="${INK}" stroke-width="1.5" fill="none" stroke-linecap="round"/>` +
      `<path d="M22 28.5c0-7.5 4.2-12.5 9.5-12.5S41 21 41 28.5V37c0 1-.8 1.8-1.8 1.8H23.8c-1 0-1.8-.8-1.8-1.8z" fill="${HAIR.dark}"/>` +
      `<circle cx="31.5" cy="27.5" r="9.5" fill="${SKIN}" stroke="#fff" stroke-width="1.5"/>` +
      `<path d="M22.3 26.5c.5-5.8 4.3-9.5 9.2-9.5s8.7 3.7 9.2 9.5c-2.6-2-5.6-3.3-9.2-3.3s-6.6 1.3-9.2 3.3z" fill="${HAIR.dark}"/>` +
      `<circle cx="28.6" cy="28.3" r="1.3" fill="${INK}"/><circle cx="34.4" cy="28.3" r="1.3" fill="${INK}"/>` +
      `<path d="M29.2 31.7q2.3 2 4.6 0" stroke="${INK}" stroke-width="1.5" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="12" cy="29.8" rx="1.7" ry="1" fill="${BLUSH}"/><ellipse cx="36" cy="31" rx="1.7" ry="1" fill="${BLUSH}"/>`,
    Other: () =>
      `<path transform="translate(1 2) scale(1.9)" d="M12 2.5l2.6 6.1 6.6.5-5 4.3 1.6 6.4L12 16.4l-5.8 3.4 1.6-6.4-5-4.3 6.6-.5z" fill="#f3d48c" stroke="#e2b85e" stroke-width=".9" stroke-linejoin="round"/>` +
      `<circle cx="20.6" cy="25" r="1.6" fill="${INK}"/><circle cx="27.4" cy="25" r="1.6" fill="${INK}"/>` +
      `<path d="M21.6 28.8q2.4 2.2 4.8 0" stroke="${INK}" stroke-width="1.7" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="17.8" cy="28.4" rx="1.9" ry="1.1" fill="${BLUSH}"/><ellipse cx="30.2" cy="28.4" rx="1.9" ry="1.1" fill="${BLUSH}"/>`
  };

  function avatar(role, cls) {
    const fn = AV[role] || AV.Other;
    return `<svg class="ava${cls ? " " + cls : ""}" viewBox="5 5 38 38" aria-hidden="true" focusable="false">${fn()}</svg>`;
  }

  function hydrate(root) {
    (root || document).querySelectorAll("[data-icon]").forEach((el) => {
      if (!el.firstElementChild) el.innerHTML = svg(el.dataset.icon);
    });
  }

  window.Icons = { svg, avatar, hydrate, has: (n) => !!(P[n] || F[n]) };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => hydrate());
  else hydrate();
})();
