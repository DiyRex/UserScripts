// ==UserScript==
// @name         Netflix-style subtitles for CineJoy
// @namespace    netflix-style-subtitles
// @version      1.0
// @description  Removes the black subtitle box and uses bold white text with a soft shadow
// @match        *://*/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

// It matches every site because the video player may be an embedded frame from
// another domain. The check below stops it everywhere except CineJoy.
(function () {
  'use strict';

  /* ---------- Change these to taste ---------- */
  const SITE = 'cinejoy.pk';
  const FONT_SIZE = 'clamp(20px, 2.6vw, 60px)'; // bigger: 3vw, smaller: 2.2vw
  const FONT_WEIGHT = '700';
  const COLOR = '#ffffff';
  const FONT = '"Netflix Sans", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const SHADOW = '0 0 4px rgba(0,0,0,.85), 0 2px 6px rgba(0,0,0,.75)';
  /* ------------------------------------------- */

  const isSite = (url) => {
    try {
      const h = new URL(url).hostname;
      return h === SITE || h.endsWith('.' + SITE);
    } catch (e) { return false; }
  };
  const parents = Array.from(location.ancestorOrigins || []);
  if (![location.href, document.referrer, ...parents].some(isSite)) return;

  const MARK = 'data-nf-sub';

  const text = `
    color: ${COLOR} !important;
    font-family: ${FONT} !important;
    font-weight: ${FONT_WEIGHT} !important;
    text-shadow: ${SHADOW} !important;
    background: transparent !important;`;
  const box = `
    box-shadow: none !important;
    border-color: transparent !important;
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;`;

  // Subtitle elements used by common players
  const known = [
    '.vjs-text-track-cue > div', '.jw-text-track-cue', '.plyr__caption',
    '.art-subtitle', '.art-subtitle-line', '.shaka-text-container span',
    '[data-part="cue"]', `[${MARK}]`,
  ].join(', ');

  const css = `
    ::cue { ${text} font-size: ${FONT_SIZE} !important; }
    :is(${known}) { ${text} ${box} font-size: ${FONT_SIZE} !important; line-height: 1.3 !important; }
    [${MARK}] * { ${text} ${box} font-size: inherit !important; }
    .vjs-text-track-cue, .jw-text-track-window, .jw-text-track-display,
    [data-part="cue-display"] { background: transparent !important; }
    video::-webkit-media-text-track-display-backdrop { background: transparent !important; }
  `;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);

  const roots = new Set();
  const applyStyle = (root) => {
    if (!root.adoptedStyleSheets.includes(sheet)) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    }
  };

  // Fallback for custom players: find dark text boxes low and centred on the video
  const CONTROLS = 'button, a, input, select, textarea, [role="button"], [role="slider"], [role="menu"], [role="dialog"], [role="tooltip"]';
  const isDark = (color) => {
    const n = (color.match(/[\d.]+/g) || []).map(Number);
    if (!color.startsWith('rgb') || n.length < 3) return false;
    const alpha = n.length > 3 ? n[3] : 1;
    return alpha > 0.05 && Math.max(n[0], n[1], n[2]) < 60;
  };
  const findVideo = () => {
    for (const root of roots) {
      const v = root.querySelector('video');
      if (v && v.getBoundingClientRect().width > 200) return v;
    }
    return null;
  };

  function check(el, v) {
    if (!(el instanceof HTMLElement) || el.hasAttribute(MARK)) return;
    const t = (el.textContent || '').trim();
    if (!t || t.length > 300 || /^[\d:\s/.\-]+$/.test(t)) return; // skip time labels
    if (el.closest(CONTROLS) || el.querySelector(CONTROLS + ', video, img, svg, iframe')) return;
    if (!isDark(getComputedStyle(el).backgroundColor)) return;
    const r = el.getBoundingClientRect();
    if (!r.width || r.height > v.height * 0.35) return;
    const centred = Math.abs((r.left + r.right) / 2 - (v.left + v.right) / 2) < v.width * 0.1;
    const y = (r.top + r.bottom) / 2;
    if (centred && y > v.top + v.height * 0.5 && y <= v.bottom + 5) el.setAttribute(MARK, '');
  }

  const observer = new MutationObserver((changes) => {
    const video = findVideo();
    if (!video) return;
    const found = new Set();
    for (const c of changes) {
      let el = c.target.nodeType === 1 ? c.target : c.target.parentElement;
      for (let i = 0; el && i < 4; i++, el = el.parentElement) found.add(el);
      for (const n of c.addedNodes) {
        if (n.nodeType !== 1) continue;
        found.add(n);
        const inner = n.querySelectorAll('*');
        if (inner.length < 60) inner.forEach((x) => found.add(x));
      }
    }
    const rect = video.getBoundingClientRect();
    found.forEach((el) => check(el, rect));
  });

  const watch = (root) => {
    if (roots.has(root)) return;
    roots.add(root);
    applyStyle(root);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
  };

  // Some players hide their interface inside shadow DOM
  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attachShadow.call(this, init);
    try { watch(root); } catch (e) { /* never break the page */ }
    return root;
  };

  watch(document);
  setInterval(() => roots.forEach(applyStyle), 2000);
})();
