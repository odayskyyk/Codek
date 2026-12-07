'use strict';

const modes = {
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  scss: 'text/x-scss',
  js: 'text/javascript',
  mjs: 'text/javascript',
  ts: 'application/typescript',
  json: 'application/json',
  xml: 'application/xml',
  svg: 'application/xml',
  md: 'text/x-markdown',
  py: 'text/x-python',
  java: 'text/x-java',
  c: 'text/x-csrc',
  h: 'text/x-csrc',
  cpp: 'text/x-c++src',
  cs: 'text/x-csharp'
};
CodeMirror.defineMode('forge-tokens', () => ({
  token(s) {
    if (s.eatSpace()) return null;
    if (s.match(/^(\/\/|#|--).*/)) return 'comment';
    if (s.match(/^(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)) return 'string';
    if (s.match(/^\b(?:let|var|const|fn|func|return|if|else|for|while|class|function|package|import|use|pub|struct|impl|trait|select|from|where|join|insert|into|create|table|true|false|null|echo|public|private)\b/i)) return 'keyword';
    if (s.match(/^\d+(\.\d+)?/)) return 'number';
    s.next();
    return null;
  }
}));
const mode = p => modes[ext(p)] || (['go', 'rs', 'php', 'sql', 'yml', 'yaml', 'sh'].includes(ext(p)) ? 'forge-tokens' : 'text/plain');
let cm,
  currentLine,
  docs = new Map(),
  swapping = false,
  mapTimer,
  suggestion;
const wordsets = {
  html: 'article aside body button class div footer form head header html href img input label lang link main meta nav section span src style title viewport',
  css: 'align-items background border border-radius color display flex font-family font-size gap grid height justify-content margin padding position transform transition width',
  js: 'addEventListener async await console const document export fetch forEach function getElementById import let map querySelector return setTimeout window'
};
function complete() {
  suggestion?.remove();
  const set = wordsets[ext(project.active)];
  if (!set) return;
  const pos = cm.getCursor(),
    prefix = cm.getLine(pos.line).slice(0, pos.ch).match(/[\w-]*$/)[0];
  const words = set.split(' ').filter(w => w.startsWith(prefix) && w !== prefix).slice(0, 10);
  if (!words.length) return;
  const div = el('div', null, 'suggest'),
    rect = cm.cursorCoords(pos, 'window');
  suggestion = div;
  div.style.left = Math.min(rect.left, innerWidth - 160) + 'px';
  div.style.top = Math.min(rect.bottom, innerHeight - 185) + 'px';
  for (const word of words) {
    div.append(btn(word, () => {
      cm.replaceRange(word, {
        line: pos.line,
        ch: pos.ch - prefix.length
      }, pos);
      div.remove();
      cm.focus();
    }));
  }
  document.body.append(div);
  div.firstChild.focus();
  div.onkeydown = e => {
    if (e.key === 'Escape') {
      div.remove();
      cm.focus();
    } else if (e.key === 'ArrowDown') document.activeElement.nextElementSibling?.focus();else if (e.key === 'ArrowUp') document.activeElement.previousElementSibling?.focus();
  };
  div.onfocusout = e => {
    if (!div.contains(e.relatedTarget)) div.remove();
  };
}
function formatFile() {
  if (cm.getOption('readOnly')) return;
  guard(() => {
    if (ext(project.active) === 'json') {
      const formatted = JSON.stringify(JSON.parse(cm.getValue()), null, 2);
      cm.replaceRange(formatted, {
        line: 0,
        ch: 0
      }, {
        line: cm.lastLine(),
        ch: Infinity
      });
      return;
    }
    if (cm.lineCount() > 12000) throw Error('Formattazione limitata a 12.000 righe');
    cm.operation(() => {
      for (let i = 0; i < cm.lineCount(); i++) cm.indentLine(i, 'smart');
    });
  });
}
function commentLines() {
  if (cm.getOption('readOnly')) return;
  const x = ext(project.active),
    [a, b] = ['html', 'xml', 'svg', 'htm', 'md'].includes(x) ? ['<!--', '-->'] : x === 'css' ? ['/*', '*/'] : ['py', 'yml', 'yaml', 'sh'].includes(x) ? ['#', ''] : x === 'sql' ? ['--', ''] : ['//', ''];
  const start = cm.getCursor('from').line,
    end = cm.getCursor('to').line;
  cm.operation(() => {
    for (let i = start; i <= end; i++) {
      const s = cm.getLine(i),
        v = s.trim(),
        indent = s.match(/^\s*/)[0],
        line = v.startsWith(a) && (!b || v.endsWith(b)) ? v.slice(a.length, b ? -b.length : undefined).trim() : a + ' ' + v + (b ? ' ' + b : '');
      cm.replaceRange(indent + line, {
        line: i,
        ch: 0
      }, {
        line: i,
        ch: Infinity
      });
    }
  });
}
function lineAction(direction) {
  if (cm.getOption('readOnly')) return;
  const {
      line,
      ch
    } = cm.getCursor(),
    s = cm.getLine(line);
  if (!direction) {
    cm.replaceRange('\n' + s, {
      line,
      ch: Infinity
    });
    cm.setCursor(line + 1, ch);
    return;
  }
  const other = line + direction;
  if (other < 0 || other >= cm.lineCount()) return;
  const lo = Math.min(line, other),
    hi = Math.max(line, other);
  cm.replaceRange(cm.getLine(hi) + '\n' + cm.getLine(lo), {
    line: lo,
    ch: 0
  }, {
    line: hi,
    ch: Infinity
  });
  cm.setCursor(other, ch);
}
function initEditor() {
  cm = CodeMirror($('editor'), {
    value: '',
    lineNumbers: true,
    indentUnit: 2,
    tabSize: 2,
    matchBrackets: true,
    autoCloseBrackets: true,
    viewportMargin: 8,
    extraKeys: {
      'Ctrl-Space': complete,
      'Ctrl-/': commentLines,
      'Cmd-/': commentLines,
      'Shift-Alt-F': formatFile,
      'Alt-Up': () => lineAction(-1),
      'Alt-Down': () => lineAction(1),
      'Shift-Alt-Down': () => lineAction(0),
      'Shift-Alt-Up': () => lineAction(0),
      Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelections(c.listSelections().map(() => '  '))
    }
  });
  cm.on('cursorActivity', () => {
    if (currentLine) cm.removeLineClass(currentLine, 'background', 'cm-active');
    currentLine = cm.addLineClass(cm.getCursor().line, 'background', 'cm-active');
    const p = cm.getCursor();
    $('position').textContent = 'Ln ' + (p.line + 1) + ' · Col ' + (p.ch + 1);
    if (!swapping && project?.active) {
      project.cursors ??= {};
      project.cursors[project.active] = p;
      scheduleSave();
    }
  });
  cm.getScrollerElement().addEventListener('scroll', () => {
    if (swapping || !project?.active) return;
    project.views ??= {};
    project.views[project.active] = {
      top: cm.getScrollerElement().scrollTop,
      left: cm.getScrollerElement().scrollLeft
    };
    scheduleSave();
  }, { passive: true });
  cm.on('changes', () => {
    if (swapping) return;
    const e = project?.entries.get(project.active);
    if (e?.kind !== 'text' || docs.get(project.active) !== cm.getDoc()) return;
    e.text = cm.getValue(e.eol || '\n');
    e.dirty = true;
    tabs();
    scheduleSave();
    schedulePreview();
    drawMapSoon();
  });
  cm.on('inputRead', (c, change) => {
    if (change.text.join('') !== '>' || !['html', 'htm', 'xml', 'svg'].includes(ext(project.active))) return;
    const pos = c.getCursor(),
      line = c.getLine(pos.line),
      m = line.slice(0, pos.ch).match(/<([\w:-]+)(?:\s[^<>]*)?>$/);
    if (m && !/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(m[1]) && !line.slice(pos.ch).startsWith('</' + m[1] + '>') && !line.slice(0, pos.ch).endsWith('/>')) {
      c.replaceRange('</' + m[1] + '>', pos);
      c.setCursor(pos);
    }
  });
  new ResizeObserver(() => {
    cm.refresh();
    drawMapSoon();
  }).observe($('editorHost'));
  $('minimap').onclick = e => {
    const r = e.target.getBoundingClientRect();
    cm.setCursor(Math.floor((e.clientY - r.top) / r.height * cm.lineCount()), 0);
    cm.focus();
  };
}
function drawMapSoon() {
  clearTimeout(mapTimer);
  mapTimer = setTimeout(() => {
    const c = $('minimap');
    c.hidden = !prefs.map;
    if (c.hidden) return;
    const h = c.clientHeight,
      w = c.clientWidth;
    if (!w || !h) return;
    c.height = h;
    c.width = w;
    const ctx = c.getContext('2d'),
      n = cm.lineCount();
    for (let y = 0; y < h; y += 3) {
      const str = cm.getLine(Math.floor(y / h * n)) || '';
      ctx.fillStyle = str.trim().startsWith('<') ? '#766282' : '#55505d';
      ctx.fillRect(3 + Math.min(12, str.search(/\S/)), y, Math.min(w - 6, str.trim().length * .55), 1);
    }
  }, 100);
}
function showDoc(path) {
  swapping = true;
  const e = project.entries.get(path),
    editable = e?.kind === 'text';
  let doc = docs.get(path);
  if (!doc) {
    if (editable && e.text.includes('\r\n')) e.eol = '\r\n';
    doc = new CodeMirror.Doc(editable ? e.text : e ? 'File binario · ' + bytesOf(e).toLocaleString('it-IT') + ' byte' : 'Apri un file dall’esploratore.', editable ? mode(path) : 'text/plain');
    if (e) docs.set(path, doc);
  }
  currentLine = null;
  cm.swapDoc(doc);
  const savedCursor = project.cursors?.[path];
  if (savedCursor) cm.setCursor(savedCursor);
  const savedView = project.views?.[path];
  if (savedView) requestAnimationFrame(() => cm.getScrollerElement().scrollTo(savedView.left || 0, savedView.top || 0));
  cm.setOption('readOnly', !editable);
  cm.setOption('lineWrapping', !!prefs.wrap);
  $('editor').style.fontSize = prefs.font + 'px';
  cm.getWrapperElement().style.fontSize = prefs.font + 'px';
  $('language').textContent = editable ? ext(path).toUpperCase() || 'Testo' : e ? 'Binario' : '—';
  swapping = false;
  const pos = cm.getCursor();
  $('position').textContent = 'Ln ' + (pos.line + 1) + ' · Col ' + (pos.ch + 1);
  drawMapSoon();
}
function gotoLine(line, ch = 0) {
  cm.setCursor({
    line: Math.max(0, line - 1),
    ch
  });
  cm.scrollIntoView(cm.getCursor(), 80);
  cm.focus();
}
