(function (root) {
  'use strict';

  let fieldSeq = 0;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (tag === 'input' || tag === 'textarea') el.setAttribute('autocomplete', 'off');
    if ((tag === 'input' || tag === 'textarea' || tag === 'select') && !(attrs && (attrs.id || attrs.name))) el.setAttribute('name', 'f' + (++fieldSeq));
    if (tag === 'input' && !(attrs && attrs.spellcheck)) el.setAttribute('spellcheck', 'false');
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly' || k === 'hidden') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, kids);
    return el;
  }

  function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k === null || k === undefined || k === false) continue;
      el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
  }

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  let toastTimer = null;
  function toast(message, kind) {
    const region = document.getElementById('toast');
    if (!region) return;
    region.textContent = message;
    region.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { region.className = 'toast'; }, 4000);
  }

  function copyText(text, fallbackEl) {
    const done = (ok) => toast(ok ? 'Copied to clipboard' : 'Clipboard blocked here. Text is selected: press Ctrl/Cmd+C.', ok ? 'ok' : 'warn');
    const fallback = () => {
      if (fallbackEl) { fallbackEl.focus(); fallbackEl.select(); }
      done(false);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  let modalStack = [];

  function openModal(opts) {
    const opener = document.activeElement;
    const titleId = 'modal-title-' + (modalStack.length + 1);
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close dialog', onclick: () => close() }, '×');
    const body = h('div', { class: 'modal-body' }, opts.body);
    const dialog = h('div', { class: 'modal ' + (opts.wide ? 'wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('div', { class: 'modal-head' }, h('h2', { id: titleId }, opts.title), closeBtn),
      body,
      opts.footer ? h('div', { class: 'modal-foot' }, opts.footer) : null);
    const backdrop = h('div', { class: 'backdrop', onmousedown: (e) => { if (e.target === backdrop) close(); } }, dialog);
    document.body.append(backdrop);
    document.body.classList.add('modal-open');
    const entry = { backdrop, close };
    modalStack.push(entry);

    function onKey(e) {
      if (modalStack[modalStack.length - 1] !== entry) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...dialog.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey);

    function close() {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      modalStack = modalStack.filter((m) => m !== entry);
      if (!modalStack.length) document.body.classList.remove('modal-open');
      if (opener && document.contains(opener)) opener.focus();
      if (opts.onClose) opts.onClose();
    }
    ((opts.focus && dialog.querySelector(opts.focus)) || closeBtn).focus();
    return { close, body, dialog };
  }

  function openPopover(opts) {
    const trigger = opts.trigger;
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close baseline popover', onclick: () => close() }, '×');
    const id = 'pop-' + Math.random().toString(36).slice(2, 7);
    const pop = h('div', { class: 'popover', id, role: 'dialog', 'aria-labelledby': id + '-t', tabindex: '-1' },
      h('div', { class: 'pop-head' }, h('h3', { id: id + '-t' }, opts.title), closeBtn), opts.body);
    document.body.append(pop);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', id);

    function place() {
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const r = trigger.getBoundingClientRect();
      const narrow = vw < 640;
      const width = Math.min(440, vw - 24);
      pop.style.width = width + 'px';
      const ph = pop.offsetHeight;
      let left, top;
      if (narrow) { left = 12; top = Math.min(r.bottom + 8, Math.max(12, vh - ph - 12)); }
      else if (r.left - width - 12 >= 12) { left = r.left - width - 12; top = Math.min(Math.max(12, r.top - 24), Math.max(12, vh - ph - 12)); }
      else if (r.right + width + 12 <= vw - 12) { left = r.right + 12; top = Math.min(Math.max(12, r.top - 24), Math.max(12, vh - ph - 12)); }
      else { left = Math.max(12, Math.min(vw - width - 12, r.left - width / 2)); top = Math.min(r.bottom + 8, Math.max(12, vh - ph - 12)); }
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    }
    place();

    function onDown(e) { if (!pop.contains(e.target) && !trigger.contains(e.target)) close(); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);

    function close(noFocus) {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      pop.remove();
      trigger.setAttribute('aria-expanded', 'false');
      if (noFocus !== true && trigger.isConnected) trigger.focus();
      if (opts.onClose) opts.onClose();
    }
    pop.focus();
    return { close, el: pop };
  }

  // coins, calculator, refresh: Lucide paths (https://lucide.dev), ISC License, (c) Lucide Contributors. See THIRD_PARTY_NOTICES.md.
  // panel, settings: the Assistant Family's own shapes, as in Code Review Assistant.
  const ICONS = {
    coins: [['circle', { cx: 8, cy: 8, r: 6 }], ['path', { d: 'M18.09 10.37A6 6 0 1 1 10.34 18' }], ['path', { d: 'M7 6h1v4' }], ['path', { d: 'm16.71 13.88.7.71-2.82 2.82' }]],
    calculator: [['rect', { x: 4, y: 2, width: 16, height: 20, rx: 2 }], ['path', { d: 'M8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01' }]],
    settings: [['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1' }]],
    panel: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['path', { d: 'M9 4v16' }]],
    refresh: [['path', { d: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5' }]],
  };

  function icon(name, cls) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', cls || 'ico');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (const [tag, attrs] of ICONS[name]) {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.append(el);
    }
    return svg;
  }

  function coin(large) { return icon('coins', 'coin' + (large ? ' coin-lg' : '')); }

  root.UI = { h, clear, toast, coin, icon, copyText, openModal, openPopover };
})(window);
