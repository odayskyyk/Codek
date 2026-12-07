'use strict';

let panel = 'console',
  diagnostics = [],
  logs = [],
  events = [],
  issues = [],
  matches = [],
  searchJob = 0;
function record(list, type, message, loc) {
  list.push({
    type,
    message: String(message).slice(0, 32000),
    time: new Date().toLocaleTimeString('it-IT'),
    loc
  });
  if (list.length > 600) list.shift();
}
function output(message, type = 'info') {
  record(events, type, message);
  if (panel === 'output') renderPanel();
}
function log(type, message, loc, rows) {
  record(logs, type, message, loc);
  if (Array.isArray(rows)) logs.at(-1).rows = rows;
  if (type === 'error' || type === 'warn') record(issues, type, message, loc);
  queuePanel();
}
function showPanel(name) {
  panel = name;
  prefs.panel = name;
  prefs.bottom = true;
  applyLayout();
  renderPanel();
  if (name === 'search') $('globalQuery').focus();
}
function renderPanel() {
  for (const b of document.querySelectorAll('[data-panel]')) b.classList.toggle('on', b.dataset.panel === panel);
  $('problemCount').textContent = issues.length + diagnostics.length;
  $('filter').hidden = panel !== 'console';
  $('repl').hidden = panel !== 'console';
  $('searchbar').hidden = panel !== 'search';
  const messages = $('messages'),
    frag = document.createDocumentFragment();
  const list = panel === 'search' ? matches : panel === 'problems' ? [...diagnostics, ...issues] : panel === 'output' ? events : logs.filter(x => !$('filter').value || x.type === $('filter').value);
  for (const x of list) {
    const row = el('div', null, 'msg');
    if (x.time) row.append(el('time', x.time));
    row.append(el('b', x.type.toUpperCase()), el('span', x.message));
    if (x.rows) row.append(consoleTable(x.rows));
    if (x.loc && project.entries.get(x.loc.path)?.kind === 'text') {
      row.dataset.loc = '1';
      row.tabIndex = 0;
      row.onclick = () => {
        openFile(x.loc.path);
        gotoLine(x.loc.line, x.loc.ch || 0);
      };
      row.onkeydown = e => {
        if (e.key === 'Enter') row.click();
      };
    }
    frag.append(row);
  }
  if (!list.length) frag.append(el('div', {
    problems: 'Nessun problema rilevato.',
    search: 'Nessun risultato.',
    console: 'Nessun messaggio.',
    output: 'Nessuna operazione registrata.'
  }[panel], 'empty'));
  messages.replaceChildren(frag);
  if (panel === 'console' || panel === 'output') messages.scrollTop = messages.scrollHeight;
}
async function searchProject() {
  const job = ++searchJob,
    query = $('globalQuery').value.toLocaleLowerCase(),
    results = [];
  if (query) {
    const rows = await analyzeInBackground({
      kind: 'search',
      query,
      files: [...project.entries].filter(([, e]) => e.kind === 'text').map(([p, e]) => [p, e.text])
    });
    if (rows === null) return;
    results.push(...rows);
  }
  if (job === searchJob) {
    matches = results;
    if (results.length === 500) matches.push({
      type: 'Limite',
      message: 'Sono visualizzate le prime 500 righe.'
    });
    renderPanel();
  }
}
$('globalQuery').oninput = () => guard(searchProject);
$('filter').onchange = renderPanel;
$('repl').onsubmit = e => {
  e.preventDefault();
  const input = e.target.querySelector('input');
  if (!input.value.trim()) return;
  record(logs, 'log', '❯ ' + input.value);
  frameCommand('eval', input.value);
  input.value = '';
  renderPanel();
};
let lintTimer,
  lintRevision = 0;
function scheduleLint() {
  const revision = ++lintRevision,
    p = project;
  clearTimeout(lintTimer);
  lintTimer = setTimeout(() => guard(async () => {
    const files = [...p.entries].filter(([path, e]) => e.kind === 'text' && /\.(?:json|js)$/i.test(path)).map(([path, e]) => [path, e.text]);
    const rows = await analyzeInBackground({
      kind: 'lint',
      files
    });
    if (rows && revision === lintRevision && p === project) {
      diagnostics = rows;
      renderPanel();
    }
  }), 350);
}
let nextPanelFrame = 0;
function queuePanel() {
  if (!nextPanelFrame) nextPanelFrame = requestAnimationFrame(() => {
    nextPanelFrame = 0;
    renderPanel();
  });
}
function consoleTable(rows) {
  const table = el('table'),
    head = el('tr'),
    keys = [...new Set(rows.flatMap(row => Object.keys(row)))].slice(0, 17);
  for (const k of keys) head.append(el('th', k));
  table.append(head);
  for (const row of rows) {
    const tr = el('tr');
    for (const k of keys) tr.append(el('td', row[k] ?? ''));
    table.append(tr);
  }
  return table;
}
