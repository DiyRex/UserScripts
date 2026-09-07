// ==UserScript==
// @name         Jira Story Points Badge
// @namespace    dynamic-labs
// @version      4.0
// @description  Floating circle with story point totals per assignee
// @match        https://*.atlassian.net/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const SP_SEL = '[aria-label^="Story point estimate"]';
  const AS_SEL = '[aria-label^="Assignee"]';
  const BOX_ID = 'sp-badge-v4';

  let expanded = false, numEl, listEl;
  const style = (el, o) => Object.assign(el.style, o);

  function nameFrom(el) {
    const raw = (el.getAttribute('aria-label') || '').replace(/^Assignee:\s*/i, '').trim();
    if (!raw || /^assignee$/i.test(raw) || /unassigned/i.test(raw)) return 'Unassigned';
    return raw;
  }

  // Walk up from the points button until we hit a container that has an
  // assignee control. Stop if the container starts covering other issues.
  function assigneeFor(spEl) {
    let node = spEl;
    for (let i = 0; i < 12 && node.parentElement; i++) {
      node = node.parentElement;
      if (node.querySelectorAll(SP_SEL).length > 1) break;
      const a = node.querySelector(AS_SEL);
      if (a) return nameFrom(a);
    }
    return 'Unassigned';
  }

  function calc() {
    const totals = {};
    let grand = 0, count = 0;
    document.querySelectorAll(SP_SEL).forEach((el) => {
      const pts = parseFloat((el.getAttribute('aria-label') || '').replace(/[^\d.]/g, ''));
      if (!pts) return;
      const who = assigneeFor(el);
      totals[who] = (totals[who] || 0) + pts;
      grand += pts;
      count++;
    });
    return { totals, grand, count };
  }

  function build() {
    document.getElementById(BOX_ID)?.remove();

    const box = document.createElement('div');
    box.id = BOX_ID;
    style(box, {
      position: 'fixed', bottom: '24px', right: '24px', zIndex: '2147483647',
      font: '600 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      display: 'flex', flexDirection: 'column', alignItems: 'flex-end',
    });

    listEl = document.createElement('div');
    style(listEl, {
      background: '#fff', color: '#172B4D', borderRadius: '10px', padding: '12px 14px',
      boxShadow: '0 8px 24px rgba(0,0,0,.22)', marginBottom: '10px',
      minWidth: '240px', maxHeight: '55vh', overflowY: 'auto', display: 'none',
    });

    const circle = document.createElement('div');
    style(circle, {
      width: '60px', height: '60px', borderRadius: '50%', background: '#0052CC',
      color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', cursor: 'pointer',
      boxShadow: '0 4px 14px rgba(0,0,0,.3)', userSelect: 'none',
    });

    numEl = document.createElement('span');
    style(numEl, { fontSize: '20px', fontWeight: '700', lineHeight: '1' });
    numEl.textContent = '0';

    const cap = document.createElement('span');
    style(cap, { fontSize: '9px', opacity: '.85', letterSpacing: '.5px', marginTop: '2px' });
    cap.textContent = 'POINTS';

    circle.append(numEl, cap);
    circle.onclick = () => {
      expanded = !expanded;
      listEl.style.display = expanded ? 'block' : 'none';
      paint();
    };

    box.append(listEl, circle);
    document.body.appendChild(box);
    console.log('[SP Badge v4] mounted');
    return box;
  }

  const esc = (s) => s.replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const row = (label, val) =>
    `<div style="display:flex;justify-content:space-between;gap:14px;padding:3px 0">
       <span style="font-weight:500">${esc(String(label))}</span>
       <span style="font-weight:700">${val}</span>
     </div>`;

  function paint() {
    if (!document.getElementById(BOX_ID)) build();
    const { totals, grand, count } = calc();
    numEl.textContent = grand % 1 ? grand.toFixed(1) : grand;
    if (!expanded) return;

    const rows = Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([n, p]) => row(n, p % 1 ? p.toFixed(1) : p))
      .join('');

    listEl.innerHTML =
      `<div style="font-weight:700;font-size:11px;letter-spacing:.6px;color:#5E6C84;
                   text-transform:uppercase;margin-bottom:6px">By assignee</div>
       ${rows || row('No points found', '—')}
       <div style="border-top:1px solid #DFE1E6;margin-top:8px;padding-top:6px">
         ${row('Total', grand)}
       </div>
       <div style="color:#6B778C;font-size:11px;margin-top:4px;font-weight:500">
         ${count} work item(s) counted
       </div>`;
  }

  let t;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(paint, 400); })
    .observe(document.body, { childList: true, subtree: true });

  setTimeout(paint, 1500);
})();
