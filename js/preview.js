'use strict';

let renderSerial = 0,
  previewTimer,
  session = '',
  navStack = [],
  assetCache = new WeakMap();
const webExt = ['html', 'htm', 'css', 'js', 'mjs', 'svg'],
  frame = $('frame');
const mime = {
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  ico: 'image/x-icon',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  avif: 'image/avif'
};
function resolveRef(from, ref) {
  if (!ref || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(ref)) return null;
  let path;
  try {
    path = decodeURIComponent(ref.split(/[?#]/)[0]);
  } catch {
    return null;
  }
  if (!path) return from;
  const parts = path.startsWith('/') ? [] : parent(from).split('/').filter(Boolean);
  for (const s of path.split('/')) {
    if (s === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else if (s && s !== '.') parts.push(s);
  }
  return parts.join('/');
}
function dataURL(blob) {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
}
async function asset(path) {
  const e = project.entries.get(path);
  if (!e || e.kind === 'dir') return null;
  const content = e.kind === 'binary' ? e.blob : e.text,
    old = assetCache.get(e);
  if (old?.content === content) return old.url;
  const url = await dataURL(new Blob([content], {
    type: mime[ext(path)] || 'application/octet-stream'
  }));
  assetCache.set(e, {
    content,
    url
  });
  return url;
}
async function cssURLs(css, path, seen = new Set()) {
  if (seen.has(path)) return '';
  seen = new Set([...seen, path]);
  async function sub(source, pattern, fn) {
    const parts = [];
    let start = 0;
    for (const m of source.matchAll(pattern)) {
      parts.push(source.slice(start, m.index), await fn(m));
      start = m.index + m[0].length;
    }
    return parts.join('') + source.slice(start);
  }
  css = await sub(css, /@import\s+(?:url\(\s*)?["']([^"']+)["']\s*\)?\s*;/gi, async m => {
    const p = resolveRef(path, m[1]),
      e = project.entries.get(p);
    return e?.kind === 'text' ? cssURLs(e.text, p, seen) : '';
  });
  return sub(css, /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, async m => {
    const url = await asset(resolveRef(path, m[2].trim()));
    return url ? 'url("' + url + '")' : m[0];
  });
}
// Runs only inside the opaque sandbox. Messages carry the current render token.
function frameBridge(token) {
  const send = (type, data) => parent.postMessage({
    forge: token,
    type,
    data
  }, '*');
  function display(x) {
    if (typeof x === 'string') return x;
    if (x instanceof Error) return x.stack || x.message;
    try {
      return JSON.stringify(x, (_, v) => typeof v === 'bigint' ? v + 'n' : v, null, 2)?.slice(0, 16000) ?? String(x);
    } catch {
      return String(x);
    }
  }
  for (const level of ['log', 'warn', 'error', 'info', 'table']) {
    console[level] = (...args) => {
      let rows = null;
      if (level === 'table' && args[0] && typeof args[0] === 'object') {
        rows = Object.entries(args[0]).slice(0, 100).map(([index, value]) => {
          const items = value && typeof value === 'object' ? Object.entries(value).slice(0, 16) : [['Valore', value]];
          return Object.fromEntries([['Indice', index], ...items.map(([k, v]) => [k, display(v)])]);
        });
      }
      send('log', {
        level,
        text: rows ? 'Tabella · ' + rows.length + ' righe' : args.map(display).join(' '),
        rows
      });
    };
  }
  window.addEventListener('error', e => send('log', {
    level: 'error',
    text: e.message || 'Risorsa non caricata',
    file: (e.filename || '').slice(0, 400),
    line: e.lineno,
    col: e.colno
  }));
  window.addEventListener('unhandledrejection', e => send('log', {
    level: 'error',
    text: display(e.reason)
  }));
  let inspect = false;
  document.addEventListener('click', e => {
    if (inspect) {
      e.preventDefault();
      e.stopImmediatePropagation();
      inspect = false;
      const n = e.target,
        r = n.getBoundingClientRect();
      send('inspect', n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + ' · ' + Math.round(r.width) + ' × ' + Math.round(r.height) + ' px');
      return;
    }
    const a = e.target.closest?.('a[href]');
    if (a) {
      const href = a.getAttribute('href');
      if (!href.startsWith('#')) {
        e.preventDefault();
        send('navigate', href);
      }
    }
  }, true);
  window.addEventListener('message', async e => {
    if (e.source !== parent || e.data?.forge !== token) return;
    if (e.data.type === 'inspect') {
      inspect = true;
      return;
    }
    if (e.data.type === 'eval') {
      try {
        const val = await (0, eval)(e.data.value);
        send('log', {
          level: 'log',
          text: display(val)
        });
      } catch (err) {
        send('log', {
          level: 'error',
          text: display(err)
        });
      }
    }
  });
}
function frameCommand(type, value) {
  if (!session) {
    toast('Apri un documento HTML per usare la console.');
    return;
  }
  frame.contentWindow.postMessage({
    forge: session,
    type,
    value
  }, '*');
}
window.addEventListener('message', e => {
  if (!session || e.source !== frame.contentWindow || e.data?.forge !== session) return;
  const {
    type,
    data
  } = e.data;
  if (type === 'log' && data && ['log', 'warn', 'error', 'info', 'table'].includes(data.level)) {
    const path = typeof data.file === 'string' && data.file.startsWith('forge/') ? data.file.slice(6) : null,
      loc = path ? {
        path,
        line: data.line || 1,
        ch: Math.max(0, (data.col || 1) - 1)
      } : null;
    log(data.level, (loc ? path + ':' + loc.line + ':' + (data.col || 1) + ' · ' : '') + String(data.text), loc, data.rows);
  } else if (type === 'inspect') {
    log('info', String(data));
    showPanel('console');
  } else if (type === 'navigate' && typeof data === 'string') {
    const p = resolveRef(project.entry, data);
    if (project.entries.has(p) && /\.html?$/i.test(p)) {
      navStack.push(project.entry);
      project.entry = p;
      renderEntries();
      refreshPreview();
      scheduleSave();
    } else toast('Destinazione assente dal progetto.');
  }
});
function renderEntries() {
  const select = $('entry');
  select.replaceChildren();
  for (const [p, e] of project.entries) {
    if (e.kind === 'text' && /\.html?$/i.test(p)) select.add(new Option(p, p));
  }
  if (!Array.from(select.options).some(o => o.value === project.entry)) project.entry = select.options[0]?.value || '';
  select.value = project.entry;
}
function schedulePreview() {
  clearTimeout(previewTimer);
  if (prefs.live) previewTimer = setTimeout(() => guard(refreshPreview), 500);
}
const previewPolicy = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data:; style-src 'unsafe-inline' data:; img-src data:; media-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
async function refreshPreview(forceEntry = false) {
  clearTimeout(previewTimer);
  const serial = ++renderSerial;
  session = '';
  if (!prefs.preview) return;
  renderEntries();
  const selected = project.entries.get(project.active),
    entry = project.entry,
    source = project.entries.get(entry);
  const doc = document.implementation.createHTMLDocument('Anteprima');
  if (!forceEntry && selected && (!webExt.includes(ext(project.active)) || selected.kind === 'binary') || !source) {
    doc.body.style.cssText = 'margin:0;padding:18px;background:#1c1b23;color:#ded9e7;font:13px/1.6 monospace';
    doc.body.append(el('strong', !source ? 'Nessun ingresso HTML' : project.active), el('p', 'Esecuzione non disponibile nel browser offline.'));
    if (selected?.kind === 'text') {
      const pre = el('pre');
      pre.style.whiteSpace = 'pre-wrap';
      const lexer = CodeMirror.getMode({
          indentUnit: 2
        }, mode(project.active)),
        state = CodeMirror.startState(lexer);
      for (const line of selected.text.slice(0, 20000).split('\n')) {
        const stream = new CodeMirror.StringStream(line);
        while (!stream.eol()) {
          stream.start = stream.pos;
          const t = lexer.token(stream, state);
          if (stream.pos <= stream.start) stream.next();
          const span = el('span', stream.current());
          span.style.color = {
            keyword: '#c8a5ec',
            string: '#a6c6a5',
            comment: '#94909e',
            number: '#d9aa89'
          }[t] || '';
          pre.append(span);
        }
        pre.append('\n');
      }
      doc.body.append(pre);
    }
    frame.srcdoc = doc.documentElement.outerHTML;
    return;
  }
  const parsed = new DOMParser().parseFromString(source.text, 'text/html');
  parsed.querySelectorAll('base,meta[http-equiv],iframe,object,embed').forEach(n => n.remove());
  for (const n of parsed.querySelectorAll('link[rel~="stylesheet"][href]')) {
    const p = resolveRef(entry, n.getAttribute('href')),
      e = project.entries.get(p);
    if (e?.kind === 'text') {
      const style = parsed.createElement('style');
      style.media = n.media;
      style.textContent = (await cssURLs(e.text, p)).replace(/<\/style/gi, '<\\/style');
      n.replaceWith(style);
    } else n.remove();
  }
  await prepareModules(parsed, entry, project.entries);
  for (const n of parsed.querySelectorAll('script[src]')) {
    const p = resolveRef(entry, n.getAttribute('src')),
      e = project.entries.get(p);
    if (e?.kind === 'text') {
      n.src = await dataURL(new Blob([e.text + '\n//# sourceURL=forge/' + p.replace(/[\r\n]/g, '')], {
        type: 'text/javascript'
      }));
    } else n.remove();
  }
  for (const n of parsed.querySelectorAll('img[src],source[src],audio[src],video[src],link[rel~="icon"]')) {
    const key = n.tagName === 'LINK' ? 'href' : 'src',
      p = resolveRef(entry, n.getAttribute(key)),
      url = await asset(p);
    if (url) n.setAttribute(key, url);
  }
  for (const n of parsed.querySelectorAll('style')) n.textContent = (await cssURLs(n.textContent, entry)).replace(/<\/style/gi, '<\\/style');
  const meta = parsed.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = previewPolicy;
  const bridge = parsed.createElement('script'),
    token = crypto.randomUUID?.() || serial + '-' + Math.random();
  bridge.textContent = '(' + frameBridge.toString() + ')(' + JSON.stringify(token) + ');';
  parsed.head.prepend(meta, bridge);
  if (serial !== renderSerial) return;
  session = token;
  frame.srcdoc = '<!doctype html>' + parsed.documentElement.outerHTML;
  output('Anteprima aggiornata · ' + entry);
}
function sizeDevice() {
  const stage = $('stage'),
    box = $('device'),
    kind = prefs.device;
  let w = stage.clientWidth,
    h = stage.clientHeight;
  if (!w || !h) return;
  let W = w,
    H = h;
  if (kind !== 'desktop') {
    [W, H] = kind === 'mobile' ? [402, 874] : [820, 1180];
    if (prefs.rotate) [W, H] = [H, W];
  }
  box.className = kind;
  box.style.width = W + 'px';
  box.style.height = H + 'px';
  box.style.transform = 'translate(-50%, -50%) scale(' + Math.min(1, w / W, h / H) + ')';
  $('viewport').textContent = frame.clientWidth + ' × ' + frame.clientHeight;
  for (const b of document.querySelectorAll('[data-device]')) b.classList.toggle('on', b.dataset.device === kind);
}
$('entry').onchange = () => {
  project.entry = $('entry').value;
  navStack = [];
  guard(() => refreshPreview(true));
  scheduleSave();
};
new ResizeObserver(sizeDevice).observe($('stage'));
