// ==UserScript==
// @name         Cinejoy - Netflix-style player + fill screen
// @namespace    local.cinejoy
// @version      1.0.0
// @description  Netflix-look control bar and a Fill mode that zooms past black bars baked into the video. Z = Fit/Fill.
// @match        https://cinejoy.pk/*
// @match        https://cinejoy.to/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==
(() => {
  'use strict';

  const RED = '#e50914';
  const FILL_KEY = 'nfx.fill';
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

  // ---------- icons (24x24) ----------
  const stroke = (d, extra = '') => `<g fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</g>${extra}`;
  const ten = '<text x="12" y="16.2" font-family="Arial,Helvetica,sans-serif" font-size="8.5" font-weight="700" text-anchor="middle">10</text>';
  const speaker = '<path d="M11 4.2v15.6c0 .8-.9 1.3-1.5.8L5 17H2a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h3l4.500-3.600c.6-.5 1.500 0 1.500.8z"/>';
  const ICONS = {
    play: '<path d="M5 2.700v18.600c0 .8.9 1.300 1.500.9l15-9.300c.7-.4.7-1.400 0-1.800l-15-9.300C5.900 1.400 5 1.900 5 2.700z"/>',
    pause: '<rect x="4" y="2" width="5.500" height="20" rx="1"/><rect x="14.500" y="2" width="5.500" height="20" rx="1"/>',
    back: stroke('<path d="M6.200 4.800A9.500 9.500 0 1 0 12 2.900"/><path d="M6.500 1v4.200h4.200"/>', ten),
    fwd: stroke('<path d="M17.800 4.800A9.500 9.500 0 1 1 12 2.900"/><path d="M17.500 1v4.200h-4.200"/>', ten),
    vol: speaker + stroke('<path d="M14.500 8.800a4.500 4.500 0 0 1 0 6.400"/><path d="M17.500 5.800a8.800 8.800 0 0 1 0 12.400"/><path d="M20.300 3a12.700 12.700 0 0 1 0 18"/>'),
    mute: speaker + stroke('<path d="M15 9l6 6M21 9l-6 6"/>'),
    subs: stroke('<path d="M2 4h20v13h-5v4l-5-4H2z"/><path d="M5.500 9.500h7M15.500 9.500h3M5.500 13h3M11.500 13h7"/>'),
    next: '<path d="M3 2.900v18.200c0 .8.9 1.300 1.500.9L18 12.900c.7-.4.7-1.400 0-1.800L4.500 2C3.900 1.600 3 2.100 3 2.900z"/><rect x="19" y="2" width="2.500" height="20" rx=".5"/>',
    episodes: stroke('<path d="M2 10h15v11H2zM5 6h15v11M8 2h14v11"/>'),
    speed: stroke('<path d="M4.500 19a10 10 0 1 1 15 0"/><path d="M12 13l4.500-4.500"/>', '<circle cx="12" cy="13" r="2"/>'),
    full: stroke('<path d="M2 8V3h6M16 3h6v5M22 16v5h-6M8 21H2v-5"/>'),
    unfull: stroke('<path d="M8 3v5H2M22 8h-6V3M16 21v-5h6M2 16h6v5"/>'),
    fill: stroke('<rect x="2" y="4" width="20" height="16" rx="1"/><path d="M12 7v10M9.500 9.300 12 6.800l2.500 2.500M9.500 14.700l2.500 2.500 2.500-2.500"/>'),
    fit: stroke('<rect x="2" y="4" width="20" height="16" rx="1"/><path d="M2 8.500h20M2 15.500h20"/>'),
  };
  const url = (k) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${ICONS[k]}</svg>`)}")`;

  // site aria-label selector -> icon
  const SKIN = [
    ['[aria-label="Play"]', 'play'], ['[aria-label="Pause"]', 'pause'],
    ['[aria-label^="Rewind"]', 'back'], ['[aria-label^="Forward"]', 'fwd'],
    ['[aria-label="Mute"]', 'vol'], ['[aria-label="Unmute"]', 'mute'],
    ['[aria-label="Subtitles"]', 'subs'],
    ['[aria-label^="Next" i]', 'next'], ['[aria-label^="Episodes" i]', 'episodes'],
    ['[aria-label="Fullscreen"]', 'full'], ['[aria-label^="Exit Full" i]', 'unfull'],
  ];

  const B = '.nfx-bar';
  const css = `
    .player-root { --theme-brand-accent: ${RED} !important; font-family: "Netflix Sans","Helvetica Neue",Helvetica,Arial,sans-serif !important; }
    .player-root > video { transform: var(--nfx-transform, none) !important; transition: transform .25s ease; }
    .player-root button[aria-label^="View details"] { visibility: hidden; }

    ${B} { padding-bottom: 1.25rem !important; }
    ${B} .theme-progress-bar { background: ${RED} !important; }
    ${B} .nfx-row > div { gap: clamp(.25rem, 1vw, 1.1rem) !important; }
    ${B} .nfx-row button { background: none !important; padding: .5rem !important; transition: transform .15s cubic-bezier(.5,0,.1,1) !important; }
    ${B} .nfx-row button:hover { transform: scale(1.3); }
    ${B} .nfx-row button > div:first-child { width: clamp(1.75rem, 2.5vw, 2.75rem) !important; height: clamp(1.75rem, 2.5vw, 2.75rem) !important; }
    ${B} .nfx-time-hidden { display: none !important; }
    ${SKIN.map(([s, k]) => `
      ${B} .nfx-row button${s} > div:first-child { background: #fff; -webkit-mask: ${url(k)} center/contain no-repeat; mask: ${url(k)} center/contain no-repeat; }
      ${B} .nfx-row button${s} > div:first-child > svg { display: none; }`).join('')}
    /* the site keeps the label "Fullscreen" while in fullscreen */
    :fullscreen ${B} .nfx-row button[aria-label="Fullscreen"] > div:first-child { -webkit-mask-image: ${url('unfull')}; mask-image: ${url('unfull')}; }
    ${['speed', 'fill', 'fit'].map((k) => `
      ${B} .nfx-i-${k} { background: #fff; -webkit-mask: ${url(k)} center/contain no-repeat; mask: ${url(k)} center/contain no-repeat; }`).join('')}

    ${B} .nfx-left { color: #fff; font-size: clamp(.85rem, 1.1vw, 1.1rem); min-width: 4.2em; text-align: right; font-variant-numeric: tabular-nums; }
    ${B} .nfx-title { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); max-width: 30%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #fff; font-size: clamp(.9rem, 1.25vw, 1.35rem); cursor: pointer; }
    @media (max-width: 900px) { ${B} .nfx-title { display: none; } }

    .nfx-speed { position: absolute; right: 2rem; bottom: 7.5rem; z-index: 60; background: #262626; color: #fff; padding: 1.25rem 2rem 1.5rem; border-radius: 4px; }
    .nfx-speed h4 { margin: 0 0 1.25rem; font-size: 1.25rem; font-weight: 500; }
    .nfx-speed div { display: flex; align-items: flex-start; position: relative; }
    .nfx-speed div::before { content: ""; position: absolute; left: 2.25rem; right: 2.25rem; top: .55rem; height: 2px; background: #808080; }
    .nfx-speed button { position: relative; width: 4.5rem; color: #b3b3b3; font-size: .95rem; background: none; border: 0; cursor: pointer; }
    .nfx-speed button::before { content: ""; display: block; width: .7rem; height: .7rem; margin: .2rem auto .9rem; border-radius: 50%; background: #808080; }
    .nfx-speed button.on { color: #fff; font-weight: 700; }
    .nfx-speed button.on::before { background: #fff; box-shadow: 0 0 0 4px #262626, 0 0 0 6px #fff; }

    .nfx-toast { position: absolute; left: 50%; top: 12%; transform: translateX(-50%); z-index: 70; background: rgba(0,0,0,.75); color: #fff; padding: .6rem 1.1rem; border-radius: 4px; font-size: 1rem; pointer-events: none; transition: opacity .3s; }
  `;

  // ---------- helpers ----------
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const setText = (n, t) => { if (n && n.textContent !== t) n.textContent = t; };
  const fmt = (s) => {
    if (!isFinite(s)) return '';
    s = Math.max(0, Math.floor(s));
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (x) => String(x).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
  };
  const player = () => document.querySelector('.player-root');
  const getVideo = () => document.querySelector('.player-root > video');

  let toastTimer;
  function toast(msg) {
    const root = player();
    if (!root) return;
    let t = root.querySelector('.nfx-toast');
    if (!t) { t = el('div', 'nfx-toast'); root.append(t); }
    t.textContent = msg; t.style.opacity = 1;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.style.opacity = 0; }, 1800);
  }

  // ---------- fill mode ----------
  let fill = localStorage.getItem(FILL_KEY) !== '0'; // on by default
  let bars = null;    // smallest baked-in bars seen so far, as fractions {x, y}
  let samples = 0;
  const CW = 192, CH = 108, MAX_BAR = 0.2;
  const canvas = document.createElement('canvas');
  canvas.width = CW; canvas.height = CH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  function resetBars() { bars = null; samples = 0; layout(); }

  // Dark scenes make bars look too big, never too small, so keep the minimum.
  function measureBars(v) {
    if (v.readyState < 2 || v.paused || v.seeking || !v.videoWidth) return;
    let d;
    try { ctx.drawImage(v, 0, 0, CW, CH); d = ctx.getImageData(0, 0, CW, CH).data; } catch { return; }
    const lit = (x, y) => { const i = (y * CW + x) * 4; return Math.max(d[i], d[i + 1], d[i + 2]) > 22; };
    const rowLit = (y) => { let n = 0; for (let x = 0; x < CW; x += 2) if (lit(x, y) && ++n > 4) return true; return false; };
    const colLit = (x) => { let n = 0; for (let y = 0; y < CH; y += 2) if (lit(x, y) && ++n > 3) return true; return false; };
    let t = 0, b = 0, l = 0, r = 0;
    while (t < CH / 2 && !rowLit(t)) t++;
    if (t >= CH / 2) return; // black frame
    while (b < CH / 2 && !rowLit(CH - 1 - b)) b++;
    while (l < CW / 2 && !colLit(l)) l++;
    while (r < CW / 2 && !colLit(CW - 1 - r)) r++;
    const y = Math.min(t, b) / CH, x = Math.min(l, r) / CW;
    if (y > MAX_BAR || x > MAX_BAR) return; // too dark to trust
    bars = bars ? { x: Math.min(bars.x, x), y: Math.min(bars.y, y) } : { x, y };
    samples++;
  }

  function layout() {
    const v = getVideo(), root = player();
    if (!v || !root) return;
    let value = 'none';
    const W = root.clientWidth, H = root.clientHeight;
    if (fill && v.videoWidth && W && H) {
      const k = Math.min(W / v.videoWidth, H / v.videoHeight);
      const b = samples >= 3 ? bars : { x: 0, y: 0 };
      const w = v.videoWidth * k * (1 - 2 * b.x), h = v.videoHeight * k * (1 - 2 * b.y);
      const scale = Math.max(W / w, H / h);
      if (scale > 1.005) value = `scale(${scale.toFixed(3)})`;
    }
    if (root.style.getPropertyValue('--nfx-transform') !== value) root.style.setProperty('--nfx-transform', value);
  }

  function toggleFill() {
    fill = !fill;
    localStorage.setItem(FILL_KEY, fill ? '1' : '0');
    layout(); decorate();
    toast(fill ? 'Fill screen' : 'Fit (original frame)');
  }

  // ---------- speed panel ----------
  function closeSpeed() { document.querySelector('.nfx-speed')?.remove(); }
  function toggleSpeed() {
    if (document.querySelector('.nfx-speed')) return closeSpeed();
    const v = getVideo(), box = el('div', 'nfx-speed'), row = el('div');
    if (!v) return;
    box.append(el('h4', '', 'Playback Speed'), row);
    for (const s of SPEEDS) {
      const b = el('button', v.playbackRate === s ? 'on' : '', s === 1 ? '1x (Normal)' : `${s}x`);
      b.type = 'button';
      b.onclick = () => { v.playbackRate = s; closeSpeed(); };
      row.append(b);
    }
    for (const type of ['click', 'dblclick', 'pointerdown', 'pointerup']) box.addEventListener(type, (e) => e.stopPropagation());
    player().append(box);
  }

  function ownButton(cls, label, onClick) {
    const b = el('button', `nfx-btn ${cls}`);
    b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
    b.append(el('div'));
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); b.blur(); });
    return b;
  }

  // ---------- decorate the site's bar (safe to run repeatedly) ----------
  function decorate() {
    const root = player();
    const seek = root?.querySelector('input[aria-label="Seek Video"]');
    const toggle = root?.querySelector('button[aria-label="Play"], button[aria-label="Pause"]');
    const fs = root?.querySelector('button[aria-label*="Fullscreen" i]');
    const bar = seek?.closest('.absolute.bottom-0');
    if (!bar || !bar.contains(toggle) || !bar.contains(fs)) return;

    const left = toggle.parentElement, right = fs.parentElement, row = left.parentElement;
    bar.classList.add('nfx-bar');
    row.classList.add('nfx-row');

    // Netflix shows only the time left, at the end of the seek bar
    for (const b of left.children) {
      if (b.tagName === 'BUTTON' && !b.ariaLabel && /\d:\d\d/.test(b.textContent)) b.classList.add('nfx-time-hidden');
    }
    const seekRow = seek.parentElement.parentElement;
    if (!seekRow.querySelector('.nfx-left')) seekRow.append(el('span', 'nfx-left'));

    const siteTitle = root.querySelector('button[aria-label^="View details"]');
    if (siteTitle) {
      let t = row.querySelector('.nfx-title');
      if (!t) {
        t = el('div', 'nfx-title');
        t.addEventListener('click', (e) => { e.stopPropagation(); root.querySelector('button[aria-label^="View details"]')?.click(); });
        row.append(t);
      }
      // the site title is hidden, so innerText would be empty
      setText(t, [...siteTitle.children].map((c) => c.textContent.trim()).filter(Boolean).join('  ') || siteTitle.textContent.trim());
    }

    if (!right.querySelector('.nfx-b-speed')) fs.before(ownButton('nfx-b-speed', 'Playback speed', toggleSpeed));
    if (!right.querySelector('.nfx-b-fill')) fs.before(ownButton('nfx-b-fill', 'Fit / Fill screen (Z)', toggleFill));
    const cls = (n, c) => { if (n.className !== c) n.className = c; };
    cls(right.querySelector('.nfx-b-speed > div'), 'nfx-i-speed');
    cls(right.querySelector('.nfx-b-fill > div'), fill ? 'nfx-i-fit' : 'nfx-i-fill');
    updateTime();
  }

  function updateTime() {
    const v = getVideo();
    if (v) setText(document.querySelector('.nfx-left'), fmt(v.duration - v.currentTime));
  }

  // ---------- wiring ----------
  const style = el('style', '', css);
  let bound = null, queued = false;

  function tick() {
    queued = false;
    if (!style.isConnected) document.head.append(style);
    const v = getVideo();
    if (v && v !== bound) {
      bound = v;
      v.addEventListener('loadstart', resetBars);
      v.addEventListener('resize', layout);
      v.addEventListener('timeupdate', updateTime);
      resetBars();
    }
    if (!v) { bound = null; return; }
    decorate();
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };

  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
  addEventListener('resize', layout);
  document.addEventListener('fullscreenchange', () => setTimeout(layout, 100));
  setInterval(() => { const v = getVideo(); if (v && fill && !document.hidden) { measureBars(v); layout(); } }, 1000);

  document.addEventListener('click', (e) => { if (!e.target.closest?.('.nfx-speed, .nfx-b-speed')) closeSpeed(); }, true);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !getVideo()) return;
    if (e.target.closest?.('input:not([type=range]), textarea, [contenteditable]')) return;
    if (e.code === 'KeyZ') { e.preventDefault(); e.stopImmediatePropagation(); toggleFill(); }
  }, true);
  schedule();
})();
