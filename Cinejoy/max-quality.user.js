// ==UserScript==
// @name         Cinejoy - max quality
// @namespace    local.cinejoy
// @version      1.0.0
// @description  Locks playback to the best stream this browser can decode. Q = Max/1080p/Auto, E = sharpen.
// @match        https://cinejoy.pk/*
// @match        https://cinejoy.to/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==
(() => {
  'use strict';

  const MODES = ['max', '1080', 'auto'];
  const LABEL = { max: 'Max quality', 1080: '1080p', auto: 'Auto (site default)' };
  let mode = localStorage.getItem('cjq.mode');
  if (!MODES.includes(mode)) mode = 'max';
  let sharpen = localStorage.getItem('cjq.sharpen') !== '0'; // on by default, only acts on upscaled video

  // ---------- keep only the best variant in HLS master playlists ----------
  const canPlay = (codecs) => {
    const MS = window.ManagedMediaSource || window.MediaSource;
    return !codecs || !MS || MS.isTypeSupported(`video/mp4; codecs="${codecs}"`);
  };

  function filterMaster(text) {
    if (mode === 'auto' || typeof text !== 'string' || !text.includes('#EXT-X-STREAM-INF')) return text;
    const lines = text.split(/\r?\n/), variants = [];
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;
      let j = i + 1;
      while (j < lines.length && (!lines[j].trim() || lines[j].startsWith('#'))) j++;
      variants.push({
        i, j,
        width: +(/RESOLUTION=(\d+)x\d+/.exec(lines[i])?.[1] || 0),
        bw: +(/[:,]BANDWIDTH=(\d+)/.exec(lines[i])?.[1] || 0),
        codecs: /CODECS="([^"]+)"/.exec(lines[i])?.[1],
      });
    }
    let pool = variants.filter((v) => canPlay(v.codecs));
    if (mode === '1080') { const c = pool.filter((v) => v.width <= 1920); if (c.length) pool = c; }
    if (!pool.length) return text;
    const best = pool.reduce((a, b) => (b.width - a.width || b.bw - a.bw) > 0 ? b : a);
    const drop = new Set(variants.filter((v) => v !== best).flatMap((v) => [v.i, v.j]));
    return lines.filter((_, i) => !drop.has(i)).join('\n');
  }

  for (const prop of ['response', 'responseText']) {
    const d = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, prop);
    Object.defineProperty(XMLHttpRequest.prototype, prop, {
      ...d,
      get() { const r = d.get.call(this); return this.readyState === 4 ? filterMaster(r) : r; },
    });
  }
  const realFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await realFetch.apply(this, args);
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !(/mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(res.url))) return res;
    const text = await res.clone().text(), out = filterMaster(text);
    if (out === text) return res;
    const headers = new Headers(res.headers);
    headers.delete('content-length'); headers.delete('content-encoding');
    const patched = new Response(out, { status: res.status, statusText: res.statusText, headers });
    Object.defineProperty(patched, 'url', { value: res.url });
    return patched;
  };

  // ---------- UI ----------
  const getVideo = () => document.querySelector('.player-root > video');
  let toastTimer;
  function toast(msg, ms = 3000) {
    const root = document.querySelector('.player-root');
    if (!root) return;
    let t = root.querySelector('.cjq-toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'cjq-toast';
      t.style.cssText = 'position:absolute;right:2rem;top:6rem;z-index:70;background:rgba(0,0,0,.75);color:#fff;padding:.6rem 1rem;border-radius:4px;font:500 14px Helvetica,Arial,sans-serif;pointer-events:none;transition:opacity .3s';
      root.append(t);
    }
    t.textContent = msg; t.style.opacity = 1;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.style.opacity = 0; }, ms);
  }
  const status = (v) => `${v.videoWidth}×${v.videoHeight} · ${LABEL[mode]}`;

  // ---------- sharpening: only when a sub-4K video is being upscaled ----------
  function ensureFilter() {
    if (document.getElementById('cjq-svg')) return;
    const box = document.createElement('div');
    box.id = 'cjq-svg';
    box.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    box.innerHTML = `<svg width="0" height="0"><filter id="cjq-sharp" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">
      <feConvolveMatrix order="3" preserveAlpha="true" edgeMode="duplicate" kernelMatrix="0 -0.25 0 -0.25 2 -0.25 0 -0.25 0"/></filter></svg>
      <style>.cjq-on > video { filter: url(#cjq-sharp) !important; }</style>`;
    document.body.append(box);
  }
  function applySharpen() {
    const v = getVideo();
    if (!v || !v.videoWidth) return false;
    ensureFilter();
    const shown = v.getBoundingClientRect().width * devicePixelRatio;
    const on = sharpen && v.videoWidth < 2560 && shown > v.videoWidth * 1.1;
    if (v.parentElement.classList.contains('cjq-on') !== on) v.parentElement.classList.toggle('cjq-on', on);
    return on;
  }

  // ---------- change mode: reload and return to the same moment ----------
  function cycleMode() {
    const v = getVideo();
    mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    localStorage.setItem('cjq.mode', mode);
    sessionStorage.setItem('cjq.resume', JSON.stringify({ path: location.pathname + location.search, t: v?.currentTime || 0 }));
    toast(`${LABEL[mode]} - reloading…`);
    setTimeout(() => location.reload(), 500);
  }
  function resume(v) {
    const raw = sessionStorage.getItem('cjq.resume');
    if (!raw) return;
    sessionStorage.removeItem('cjq.resume');
    const { path, t } = JSON.parse(raw);
    if (path === location.pathname + location.search && t > 5 && Math.abs(v.currentTime - t) > 5) v.currentTime = t;
  }

  // ---------- wiring ----------
  let bound = null, waits = [];
  setInterval(() => {
    const v = getVideo();
    if (v && v !== bound) {
      bound = v; waits = [];
      const ready = () => { resume(v); applySharpen(); toast(status(v)); };
      v.addEventListener('loadedmetadata', ready);
      v.addEventListener('resize', () => { applySharpen(); toast(status(v)); });
      v.addEventListener('waiting', () => {
        if (v.seeking || mode === 'auto') return;
        const now = Date.now();
        waits = waits.filter((x) => now - x < 60000).concat(now);
        if (waits.length >= 3) { waits = []; toast('Connection is struggling at this quality - press Q for a lower one', 6000); }
      });
      if (v.readyState >= 1) ready();
    }
    if (v) applySharpen();
  }, 1000);

  addEventListener('keydown', (e) => {
    const v = getVideo();
    if (!v || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest?.('input:not([type=range]), textarea, [contenteditable]')) return;
    if (e.code !== 'KeyQ' && e.code !== 'KeyE') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'KeyQ') return cycleMode();
    sharpen = !sharpen;
    localStorage.setItem('cjq.sharpen', sharpen ? '1' : '0');
    const active = applySharpen();
    toast(!sharpen ? 'Sharpen off' : active ? 'Sharpen on' : 'Sharpen on (not needed at this resolution)');
  }, true);
})();
