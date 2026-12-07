'use strict';

const $ = id => document.getElementById(id);
const paths = {
  search: 'm20 20-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  folder: 'M3 6h7l2 2h9v11H3z',
  folderPlus: 'M3 6h7l2 2h9v12H3z M12 11v6m-3-3h6',
  new: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 14h8m-4-4v8',
  save: 'M3 3h15l3 3v15H3z M7 3v6h9V3 M7 21v-8h10v8',
  export: 'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
  files: 'M8 3h8l4 4v13H8z M4 7v15h12',
  history: 'M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v6l4 2',
  chart: 'M3 20h18 M6 16v-5m6 5V5m6 11V9',
  monitor: 'M2 4h20v13H2z M12 17v3m-5 0h10',
  live: 'M3 5h18v14H3z M10 9l5 3-5 3z M7 2v3m10-3v3',
  terminal: 'M2 4h20v16H2z M5 8l4 4-4 4m7 0h6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v6m0-10v1',
  settings: 'M3 6h6m4 0h8 M3 12h12m4 0h2 M3 18h3m4 0h11 M9 3v6m6 0v6m-9 0v6',
  down: 'm6 9 6 6 6-6',
  right: 'm9 5 7 7-7 7',
  box: 'm3 7 9-4 9 4-9 5z M3 7v10l9 4 9-4V7m-9 5v9',
  archive: 'M3 4h18v5H3z M5 9v11h14V9m-10 4h6',
  more: 'M4 12h1m6 0h1m6 0h1',
  layout: 'M3 4h18v16H3z M14 4v16',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  phone: 'M7 2h10v20H7z M11 18h2',
  tablet: 'M4 2h16v20H4z M11 18h2',
  rotate: 'M3 12a9 9 0 1 0 9-9 M6 2 2 6l5 2',
  back: 'm14 5-7 7 7 7',
  inspect: 'M3 9V3h6m6 0h6v6 M3 15v6h6 M10 10l4 11 2-5 5-2z',
  refresh: 'M20 10a8 8 0 1 0-1 8 M20 3v7h-7',
  copy: 'M8 8h12v13H8z M4 16V3h12',
  trash: 'M3 6h18 M8 6V3h8v3 M6 6l1 15h10l1-15 M10 9v8m4-8v8',
  keyboard: 'M2 6h20v13H2z M5 10h2m2 0h2m2 0h2m2 0h2 M7 15h10'
};
function icon(name) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>';
}
for (const e of document.querySelectorAll('[data-i]')) e.innerHTML = icon(e.dataset.i);
function el(tag, txt, cls) {
  const n = document.createElement(tag);
  if (txt != null) n.textContent = txt;
  if (cls) n.className = cls;
  return n;
}
function btn(label, fn) {
  const b = el('button', label);
  b.type = 'button';
  b.onclick = () => guard(fn);
  return b;
}
function errText(e) {
  return e?.message || String(e);
}
async function guard(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e?.name !== 'AbortError') {
      toast(errText(e));
      if (typeof output === 'function') output(errText(e), 'error');
    }
  }
}
let toastTimer;
function toast(s) {
  $('toast').textContent = s;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').textContent = '', 4100);
}
const modal = $('modal'),
  body = $('dialogBody');
function closeModal() {
  modal.close();
}
function dialog(title) {
  if (modal.open) modal.close();
  body.replaceChildren();
  modal.querySelector('h2').textContent = title;
  modal.showModal();
  return body;
}
$('dismiss').onclick = closeModal;
modal.onclick = e => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal();
  }
};
function ask(title, value, apply) {
  dialog(title);
  const form = el('form'),
    field = el('input'),
    ok = el('button', 'Conferma', 'primary');
  field.value = value;
  field.required = true;
  field.setAttribute('aria-label', title);
  form.append(field, ok);
  body.append(form);
  form.onsubmit = e => {
    e.preventDefault();
    guard(async () => {
      await apply(field.value);
      if (modal.open && form.isConnected) closeModal();
    });
  };
  field.focus();
  field.select();
}
function choose(title, items, search = false) {
  dialog(title);
  const input = el('input'),
    list = el('div', null, 'list');
  function paint() {
    list.replaceChildren();
    for (const item of items.filter(i => i[0].toLocaleLowerCase().includes(input.value.toLocaleLowerCase()))) {
      const b = btn(item[0], () => {
        closeModal();
        return item[1]();
      });
      if (item[2]) b.append(el('kbd', item[2]));
      list.append(b);
    }
    if (!list.children.length) list.append(el('p', 'Nessun risultato.'));
  }
  if (search) {
    input.placeholder = 'Filtra…';
    input.setAttribute('aria-label', 'Filtra elenco');
    body.append(input);
    input.oninput = paint;
    input.onkeydown = e => {
      if (e.key === 'Enter') list.querySelector('button')?.click();
      if (e.key === 'ArrowDown') list.querySelector('button')?.focus();
    };
  }
  body.append(list);
  paint();
  if (search) input.focus();
}
const base = p => p.split('/').pop(),
  parent = p => p.split('/').slice(0, -1).join('/'),
  ext = p => (base(p).split('.').length > 1 ? base(p).split('.').pop() : '').toLowerCase();
function mark(p) {
  const x = ext(p),
    m = el('span', {
      html: '<>',
      htm: '<>',
      css: '#',
      js: 'JS',
      json: '{}',
      md: 'M↓',
      svg: '◇',
      ts: 'TS'
    }[x] || '·', 'filemark');
  if (/^[a-z]+$/.test(x)) m.classList.add(x);
  return m;
}
