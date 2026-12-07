'use strict';

let project,
  selected = '',
  clip = null,
  saveTimer,
  revision = 0,
  diskHandles = new Map(),
  diskStamps = new Map(),
  diskRoot = null,
  saving = false,
  swapLock = false;
let prefs = {
  side: true,
  preview: true,
  bottom: true,
  sideW: 211,
  prevW: 36,
  bottomH: 178,
  mobileH: 45,
  device: 'desktop',
  rotate: false,
  live: true,
  wrap: false,
  map: false,
  font: 13,
  left: false,
  theme: 'dark',
  panel: 'console',
  fullPreview: false
};
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('forge.preferences') || '{}'));
  if (prefs.device === 'tablet') prefs.device = 'desktop';
  if (!['dark', 'light'].includes(prefs.theme)) prefs.theme = 'dark';
  if (innerWidth <= 740 && !localStorage.getItem('forge.preferences')) prefs.side = false;
} catch {}
function remember() {
  try {
    localStorage.setItem('forge.preferences', JSON.stringify(prefs));
    if (project) localStorage.setItem('forge.active', project.id);
  } catch {}
}
function applyLayout() {
  const b = document.body;
  b.classList.toggle('theme-light', prefs.theme === 'light');
  b.classList.toggle('no-side', !prefs.side);
  b.classList.toggle('no-preview', !prefs.preview);
  b.classList.toggle('no-bottom', !prefs.bottom);
  b.classList.toggle('left-preview', prefs.left);
  b.classList.toggle('full-preview', prefs.fullPreview);
  for (const [key, v] of Object.entries({
    sideW: prefs.sideW + 'px',
    prevW: prefs.prevW + '%',
    bottomH: prefs.bottomH + 'px',
    mobileH: (prefs.mobileH || 45) + '%'
  })) b.style.setProperty('--' + key, v);
  document.querySelector('[data-act="explorer"]').classList.toggle('rail-on', prefs.side);
  document.querySelector('.live').hidden = !prefs.live;
  remember();
  requestAnimationFrame(sizeDevice);
}
function savedState() {
  const dirty = [...project.entries.values()].some(e => e.dirty);
  $('saved').textContent = dirty ? 'Bozza locale · da salvare' : 'Salvato in locale';
}
function scheduleSave() {
  scheduleLint();
  revision++;
  const rev = revision,
    p = project;
  clearTimeout(saveTimer);
  $('saved').textContent = 'Salvataggio bozza…';
  saveTimer = setTimeout(async () => {
    try {
      await persist(p);
      if (rev === revision && p === project) savedState();
    } catch (e) {
      $('saved').textContent = 'Bozza in memoria · esporta ZIP';
      toast(errText(e));
    }
  }, 450);
}
function snapshot(e, text) {
  if (e.kind !== 'text' || e.text.length > 2 * MiB) return;
  e.versions ??= [];
  if (e.versions.at(-1)?.text !== text) e.versions.push({
    at: Date.now(),
    text
  });
  while (e.versions.length > 12 || e.versions.length > 1 && e.versions.reduce((n, v) => n + v.text.length, 0) > 3 * MiB) e.versions.shift();
}
async function writeDisk(handle, blob) {
  const w = await handle.createWritable();
  try {
    await w.write(blob);
    await w.close();
  } catch (e) {
    try {
      await w.abort();
    } catch {}
    throw e;
  }
}
async function targetHandle(root, path) {
  let dir = root;
  for (const part of path.split('/').slice(0, -1)) dir = await dir.getDirectoryHandle(part, {
    create: true
  });
  return dir.getFileHandle(base(path), {
    create: true
  });
}
async function createDirs(root, path) {
  let d = root;
  for (const s of path.split('/')) d = await d.getDirectoryHandle(s, {
    create: true
  });
  return d;
}
async function saveAll() {
  if (saving) return;
  const p = project;
  saving = true;
  try {
    clearTimeout(saveTimer);
    await persist(p);
    let count = 0;
    for (const [path, e] of p.entries) {
      if (!e.dirty || e.kind === 'dir') continue;
      const text = e.text;
      let h = diskHandles.get(path);
      if (h) {
        const current = await h.getFile();
        if (diskStamps.has(path) && current.lastModified !== diskStamps.get(path) && !confirm(path + ' è cambiato sul disco. Sovrascrivere?')) continue;
        await writeDisk(h, asBlob(e));
        diskStamps.set(path, (await h.getFile()).lastModified);
      } else if (diskRoot) {
        let dir = diskRoot;
        for (const s of path.split('/').slice(0, -1)) dir = await dir.getDirectoryHandle(s, {
          create: true
        });
        try {
          await dir.getFileHandle(base(path));
          if (!confirm('Sovrascrivere ' + path + ' nella cartella collegata?')) continue;
        } catch (err) {
          if (err.name !== 'NotFoundError') throw err;
        }
        h = await targetHandle(diskRoot, path);
        await writeDisk(h, asBlob(e));
        diskHandles.set(path, h);
        diskStamps.set(path, (await h.getFile()).lastModified);
      }
      if (e.text === text) {
        if (e.kind === 'text') snapshot(e, text);
        e.dirty = false;
      }
      count++;
    }
    if (diskRoot) for (const [path, e] of p.entries) if (e.kind === 'dir') await createDirs(diskRoot, path);
    await persist(p);
    savedState();
    tabs();
    output('Salvataggio completato · ' + count + ' file modificati');
    if (prefs.live) await refreshPreview();
  } catch (e) {
    $('saved').textContent = 'Salvataggio incompleto · verifica Output';
    throw e;
  } finally {
    saving = false;
  }
}
async function activate(p, handles = new Map(), root = null) {
  if (saving || swapLock) throw Error('Operazione già in corso');
  swapLock = true;
  try {
    clearTimeout(saveTimer);
    if (project && db) await persist(project);
    if (db) await persist(p);
    project = p;
    revision++;
    diskHandles = handles;
    diskStamps = new Map();
    diskRoot = root;
    for (const [name, h] of handles) diskStamps.set(name, (await h.getFile()).lastModified);
    docs.clear();
    assetCache = new WeakMap();
    logs = [];
    issues = [];
    diagnostics = [];
    scheduleLint();
    events = [];
    matches = [];
    searchJob++;
    $('globalQuery').value = '';
    navStack = [];
    clip = null;
    selected = p.active || '';
    renderAll();
    remember();
    savedState();
    if (!db) $('saved').textContent = 'Solo memoria · esporta ZIP';
    output('Progetto aperto · ' + p.name);
    await refreshPreview();
  } finally {
    swapLock = false;
  }
}
function tree() {
  const host = $('tree'),
    map = new Map();
  for (const [path, e] of project.entries) {
    const d = parent(path);
    if (!map.has(d)) map.set(d, []);
    map.get(d).push([path, e]);
  }
  const frag = document.createDocumentFragment();
  function walk(dir, level) {
    const nodes = map.get(dir) || [];
    nodes.sort(([a, x], [b, y]) => Number(y.kind === 'dir') - Number(x.kind === 'dir') || a.localeCompare(b, 'it'));
    for (const [p, e] of nodes) {
      const folder = e.kind === 'dir',
        expanded = project.expanded.includes(p),
        b = btn('', () => {
          selected = p;
          if (folder) {
            project.expanded = expanded ? project.expanded.filter(x => x !== p) : [...project.expanded, p];
            tree();
            scheduleSave();
          } else openFile(p);
        });
      b.className = 'node' + (selected === p ? ' selected' : '');
      b.style.paddingLeft = 7 + level * 13 + 'px';
      b.title = p;
      if (folder) {
        const i = el('span', null, 'foldermark');
        i.innerHTML = icon(expanded ? 'down' : 'right') + icon('folder');
        b.append(i);
      } else b.append(mark(p));
      b.append(el('span', base(p), 'filename'));
      b.oncontextmenu = ev => {
        ev.preventDefault();
        selected = p;
        tree();
        fileMenu();
      };
      frag.append(b);
      if (folder && expanded) walk(p, level + 1);
    }
  }
  walk('', 0);
  host.replaceChildren(frag);
}
function tabs() {
  const bar = $('tabs');
  bar.replaceChildren();
  for (const p of project.tabs) {
    const e = project.entries.get(p);
    if (!e) continue;
    const tab = el('div', null, 'tab' + (project.active === p ? ' active' : ''));
    tab.tabIndex = 0;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(p === project.active));
    tab.title = p;
    tab.append(mark(p), el('span', base(p)));
    if (e.dirty) tab.append(el('span', '•', 'dot'));
    const closer = btn('×', () => closeTab(p));
    closer.title = 'Chiudi ' + base(p);
    closer.onclick = ev => {
      ev.stopPropagation();
      closeTab(p);
    };
    tab.append(closer);
    tab.onclick = () => openFile(p);
    tab.onkeydown = ev => {
      if (ev.target === tab && ev.key === 'Enter') openFile(p);
    };
    tab.oncontextmenu = ev => {
      ev.preventDefault();
      choose(base(p), [['Chiudi scheda', () => closeTab(p)], ['Chiudi le altre schede', () => {
        project.tabs = [p];
        openFile(p);
      }]]);
    };
    bar.append(tab);
  }
}
function closeTab(p) {
  project.tabs = project.tabs.filter(x => x !== p);
  if (project.active === p) project.active = project.tabs.at(-1) || '';
  docs.delete(p);
  selected = project.active;
  renderAll();
  scheduleSave();
  schedulePreview();
}
function openFile(path) {
  if (!project.entries.has(path) || project.entries.get(path).kind === 'dir') return;
  project.active = selected = path;
  if (!project.tabs.includes(path)) project.tabs.push(path);
  project.recent = [path, ...project.recent.filter(p => p !== path)].slice(0, 60);
  let d = parent(path);
  while (d) {
    if (!project.expanded.includes(d)) project.expanded.push(d);
    d = parent(d);
  }
  renderAll();
  scheduleSave();
  schedulePreview();
  requestAnimationFrame(() => document.querySelector('.tab.active')?.scrollIntoView({
    block: 'nearest',
    inline: 'nearest'
  }));
}
function renderAll() {
  $('projectName').textContent = $('rootName').textContent = project.name;
  document.title = (project.active ? base(project.active) + ' · ' : '') + 'Codek';
  tree();
  tabs();
  $('crumb').replaceChildren(el('span', project.name), el('span', '›'), mark(project.active || ''), el('span', project.active || 'Nessun file'));
  showDoc(project.active);
  renderEntries();
  renderPanel();
}
function ctxDir() {
  return project.entries.get(selected)?.kind === 'dir' ? selected : parent(selected);
}
function join(dir, name) {
  return dir ? dir + '/' + name : name;
}
function mutateDone() {
  renderAll();
  scheduleSave();
  schedulePreview();
}
function importStructure() {
  dialog('Nuova struttura');
  body.append(el('p', 'Incolla un albero di cartelle e file oppure un elenco di percorsi. I file già presenti saranno mantenuti; i nuovi file verranno creati vuoti.'));
  const field = el('textarea');
  field.setAttribute('aria-label', 'Struttura di cartelle e file');
  field.spellcheck = false;
  field.placeholder = `progetto/
├── index.html
├── assets/
│   └── logo.svg
└── js/
    └── app.js`;
  const apply = btn('Crea struttura', () => {
    const listed = parseProjectStructure(field.value);
    closeModal();
    return applyProjectStructure(listed);
  });
  apply.classList.add('primary');
  const row = el('div', null, 'row');
  row.append(apply);
  body.append(field, row);
  field.focus();
}
function applyProjectStructure(listed) {
  const merged = mergeProjectStructure(project.entries, listed);
  const staged = merged.entries, {duplicates, conflicts} = merged;
  validateSize(staged);
  const added = merged.added;
  if (!added.length) {
    const detail = duplicates || conflicts ? ` Nessun file esistente è stato modificato (${duplicates} duplicati saltati, ${conflicts} conflitti ignorati).` : ' Non ci sono nuove voci da aggiungere.';
    output('Struttura controllata · nessuna modifica applicata.');
    toast(detail.trim());
    return;
  }
  for (const path of added) {
    const entry = staged.get(path);
    entry.dirty = true;
    let dir = entry.kind === 'dir' ? path : parent(path);
    while (dir) {
      if (!project.expanded.includes(dir)) project.expanded.push(dir);
      dir = parent(dir);
    }
  }
  project.entries = staged;
  selected = added.find(path => staged.get(path).kind === 'text') || added[0];
  const files = added.filter(path => staged.get(path).kind !== 'dir').length;
  const dirs = added.length - files;
  mutateDone();
  const summary = `Struttura creata: ${files} file e ${dirs} cartelle` + (duplicates || conflicts ? ` · ${duplicates} duplicati saltati · ${conflicts} conflitti ignorati` : '');
  output(summary);
  toast(summary);
}
function createEntry(folder) {
  const dir = ctxDir();
  ask(folder ? 'Nuova cartella' : 'Nuovo file', join(dir, folder ? 'cartella' : 'file.txt'), p => {
    const e = folder ? {
      kind: 'dir'
    } : textEntry('');
    e.dirty = true;
    addEntry(project.entries, p, e);
    selected = p;
    if (folder) {
      let d = p;
      while (d) {
        if (!project.expanded.includes(d)) project.expanded.push(d);
        d = parent(d);
      }
      mutateDone();
    } else openFile(p);
  });
}
function mustSelect() {
  if (!project.entries.has(selected)) throw Error('Seleziona prima un file o una cartella.');
  return selected;
}
const under = (p, r) => p === r || p.startsWith(r + '/');
function relocate(src, dst, copy) {
  cleanPath(dst);
  if (src === dst || under(dst, src)) throw Error('Scegli una destinazione diversa e fuori dalla cartella di origine.');
  const map = new Map(project.entries),
    items = [...map].filter(([p]) => under(p, src));
  if (!items.length) throw Error('Origine non disponibile');
  for (const [old, e] of items) {
    const p = dst + old.slice(src.length);
    const next = copy ? structuredClone(e) : {
      ...e
    };
    next.dirty = true;
    addEntry(map, p, next);
  }
  if (!copy) for (const [p] of items) map.delete(p);
  validateSize(map);
  project.entries = map;
  const fix = p => p && under(p, src) ? dst + p.slice(src.length) : p;
  if (!copy) {
    for (const [p] of items) {
      diskHandles.delete(p);
      diskStamps.delete(p);
      if (docs.has(p)) {
        docs.delete(p);
      }
    }
    for (const k of ['tabs', 'recent', 'expanded']) project[k] = project[k].map(fix);
    project.active = fix(project.active);
    project.entry = fix(project.entry);
  }
  selected = dst;
  mutateDone();
}
function deleteSelected() {
  const src = mustSelect();
  if (!confirm('Eliminare «' + src + '» e il suo contenuto dal progetto locale?')) return;
  for (const [p] of project.entries) if (under(p, src)) {
    project.entries.delete(p);
    docs.delete(p);
    diskHandles.delete(p);
    diskStamps.delete(p);
  }
  for (const k of ['tabs', 'recent', 'expanded']) project[k] = project[k].filter(p => !under(p, src));
  if (under(project.active, src)) project.active = project.tabs.at(-1) || '';
  selected = project.active;
  mutateDone();
}
function fileMenu() {
  const src = selected,
    e = project.entries.get(src),
    items = [['Nuovo file', () => createEntry(false)], ['Nuova cartella', () => createEntry(true)]];
  if (e) {
    items.push(['Rinomina', () => ask('Rinomina', base(src), v => {
      if (v.includes('/')) throw Error('Il nome non può contenere /');
      relocate(src, join(parent(src), v), false);
    })], ['Sposta…', () => ask('Nuovo percorso', src, v => relocate(src, v, false))], ['Duplica…', () => ask('Percorso della copia', join(parent(src), 'copia-' + base(src)), v => relocate(src, v, true))], ['Copia', () => {
      clip = {
        src,
        copy: true
      };
    }], ['Taglia', () => {
      clip = {
        src,
        copy: false
      };
    }]);
    if (e.kind !== 'dir') items.push(['Scarica file', () => download(asBlob(e), base(src))]);
    items.push(['Elimina…', deleteSelected]);
  }
  if (clip) items.push(['Incolla…', () => ask('Incolla nel percorso', join(ctxDir(), base(clip.src)), p => {
    relocate(clip.src, p, clip.copy);
    if (!clip.copy) clip = null;
  })]);
  choose(src || 'Esploratore', items);
}
async function mergeFiles(entries, handles = new Map()) {
  const next = new Map(project.entries),
    dir = ctxDir();
  let first;
  for (const [name, e] of entries) {
    const path = join(dir, name);
    if (next.has(path) && e.kind === 'dir' && next.get(path).kind === 'dir') continue;
    if (diskRoot && !handles.has(name) && e.kind !== 'dir') e.dirty = true;
    addEntry(next, path, e);
    if (!first && e.kind !== 'dir') first = path;
  }
  validateSize(next);
  const stamps = new Map();
  for (const [name, h] of handles) stamps.set(name, (await h.getFile()).lastModified);
  project.entries = next;
  for (const [name, h] of handles) {
    diskHandles.set(join(dir, name), h);
    diskStamps.set(join(dir, name), stamps.get(name));
  }
  if (first) openFile(first);else mutateDone();
  output('Importate ' + entries.size + ' voci');
}
async function openLocal() {
  if (!window.showOpenFilePicker) {
    $('fileInput').click();
    return;
  }
  try {
    const hs = await showOpenFilePicker({
        multiple: true
      }),
      files = await Promise.all(hs.map(h => h.getFile()));
    await mergeFiles(await readFiles(files), new Map(hs.map(h => [h.name, h])));
  } catch (e) {
    if (e.name === 'SecurityError' || e.name === 'NotAllowedError') {
      toast('Accesso diretto indisponibile. Importa una copia.');
      $('fileInput').click();
    } else throw e;
  }
}
function fromEntries(name, entries) {
  validateSize(entries);
  const p = newProject(name);
  p.entries = entries;
  p.entry = [...entries.keys()].find(k => k === 'index.html') || [...entries.keys()].find(k => /\.html?$/i.test(k)) || '';
  p.active = p.entry || [...entries].find(([, e]) => e.kind !== 'dir')?.[0] || '';
  p.tabs = p.active ? [p.active] : [];
  return p;
}
async function openFolder() {
  if (!window.showDirectoryPicker) {
    $('dirInput').click();
    return;
  }
  try {
    const root = await showDirectoryPicker(),
      r = await readDirectory(root);
    await activate(fromEntries(root.name, r.entries), r.handles, root);
  } catch (e) {
    if (['SecurityError', 'NotAllowedError'].includes(e.name)) {
      toast('Puoi importare una copia della cartella.');
      $('dirInput').click();
    } else throw e;
  }
}
for (const [id, fn] of [['fileInput', async files => mergeFiles(await readFiles(files))], ['dirInput', async files => activate(fromEntries(files[0].webkitRelativePath.split('/')[0], await readFiles(files, true)))], ['zipInput', async files => activate(fromEntries(files[0].name.replace(/\.zip$/i, ''), await unzip(files[0])))]]) $(id).onchange = e => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length) guard(() => fn(files));
};
async function diskExport() {
  if (!window.showDirectoryPicker) {
    toast('Scrittura cartella indisponibile.');
    choose('Salvataggio locale', [['Esporta progetto ZIP', actions.export[1]]]);
    return;
  }
  const p = project,
    root = await showDirectoryPicker({
      mode: 'readwrite'
    });
  if (!confirm('Scrivere «' + p.name + '» dentro «' + root.name + '»? I file con lo stesso percorso saranno sovrascritti.')) return;
  let n = 0;
  try {
    const handles = new Map(),
      stamps = new Map();
    for (const [path, e] of p.entries) {
      if (e.kind === 'dir') {
        await createDirs(root, path);
        continue;
      }
      const h = await targetHandle(root, path);
      await writeDisk(h, asBlob(e));
      handles.set(path, h);
      stamps.set(path, (await h.getFile()).lastModified);
      n++;
    }
    if (project === p) {
      diskRoot = root;
      diskHandles = handles;
      diskStamps = stamps;
    }
    output('Scritti ' + n + ' file nella cartella ' + root.name);
    toast('Cartella salvata e collegata.');
  } catch (e) {
    throw Error('Scrittura interrotta dopo ' + n + ' file: ' + errText(e));
  }
}
async function projects() {
  const recent = db ? (await readDB('recent')).sort((a, b) => b.changed - a.changed) : [];
  dialog('Progetti locali');
  const choices = [
    ['Nuovo progetto…', () => ask('Nome del progetto', 'Progetto senza titolo', v => {
      if (!v.trim()) throw Error('Inserisci un nome');
      return activate(newProject(v.trim()));
    })],
    ['Apri cartella dal computer…', openFolder],
    ['Importa progetto ZIP…', () => $('zipInput').click()],
    ['Salva nella cartella…', diskExport]
  ];
  const list = el('div', null, 'list');
  for (const [label, fn] of choices) list.append(btn(label, () => { closeModal(); return fn(); }));
  body.append(list, el('hr', null, 'project-divider'));
  const saved = el('div', null, 'list project-list');
  for (const item of recent) {
    const row = btn((project.id === item.id ? '✓  ' : '') + item.name, async () => {
      closeModal();
      if (project.id !== item.id) await activate(await readDB('projects', item.id));
    });
    row.classList.add('project-item');
    const manage = () => projectQuickActions(item);
    let hold, held = false;
    row.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { held = false; hold = setTimeout(() => { held = true; manage(); }, 650); } });
    row.addEventListener('click', e => { if (held) { e.preventDefault(); e.stopImmediatePropagation(); held = false; } }, true);
    for (const event of ['pointerup', 'pointerleave', 'pointercancel']) row.addEventListener(event, () => clearTimeout(hold));
    row.addEventListener('contextmenu', e => { e.preventDefault(); manage(); });
    saved.append(row);
  }
  if (!recent.length) saved.append(el('p', db ? 'Non ci sono progetti salvati.' : 'Archivio locale non disponibile.'));
  body.append(saved);
  if (recent.length) body.append(el('p', 'Clic destro o pressione prolungata su un progetto per rinominarlo o eliminarlo.', 'project-hint'));
}
function projectQuickActions(item) {
  dialog(item.name);
  body.append(btn('Rinomina progetto', () => {
    closeModal();
    ask('Rinomina progetto', item.name, async value => {
      const name = value.trim();
      if (!name) throw Error('Inserisci un nome');
      const saved = await readDB('projects', item.id);
      if (!saved) throw Error('Il progetto non è più disponibile.');
      saved.name = name;
      await persist(saved);
      if (project.id === saved.id) {
        project.name = name;
        $('projectName').textContent = $('rootName').textContent = name;
      }
      return projects();
    });
  }));
  body.append(btn('Elimina progetto', async () => {
    if (!confirm('Eliminare il progetto locale «' + item.name + '»?')) return;
    if (item.id === project.id) {
      const others = db ? (await readDB('recent')).filter(p => p.id !== item.id).sort((a, b) => b.changed - a.changed) : [];
      await activate(others.length ? await readDB('projects', others[0].id) : newProject('Progetto senza titolo'));
    }
    await removeProject(item.id);
    return projects();
  }));
}
function versions() {
  const p = project.active,
    e = project.entries.get(p);
  if (e?.kind !== 'text') throw Error('Apri un file di testo');
  const items = (e.versions || []).map((v, i) => [new Date(v.at).toLocaleString('it-IT') + ' · ' + (i + 1) + ' · ' + v.text.length + ' caratteri', () => {
    if (confirm('Ripristinare questa versione di ' + p + '?')) {
      snapshot(e, e.text);
      cm.setValue(v.text);
      toast('Versione ripristinata nella bozza.');
    }
  }]).reverse();
  if (!items.length) {
    dialog('Cronologia versioni');
    body.append(el('p', 'Le versioni vengono conservate alla modifica iniziale e al salvataggio dei file fino a 2 MiB.'));
    return;
  }
  choose('Versioni · ' + base(p), items);
}
async function stats() {
  const p = project;
  let files = 0,
    dirs = 0,
    bytes = 0,
    lines = 0;
  const langs = new Map();
  for (const [path, e] of p.entries) {
    if (e.kind === 'dir') {
      dirs++;
      continue;
    }
    files++;
    bytes += bytesOf(e);
    if (e.kind === 'text') {
      lines += e.text ? e.text.split(/\r\n?|\n/).length : 0;
      const x = ext(path) || 'testo';
      langs.set(x, (langs.get(x) || 0) + 1);
    }
    if (files % 50 === 0) await tick();
  }
  dialog('Statistiche del progetto');
  for (const [a, b] of [['Progetto', p.name], ['File', files], ['Cartelle', dirs], ['Righe di testo', lines.toLocaleString('it-IT')], ['Dimensione', bytes.toLocaleString('it-IT') + ' byte'], ['Estensioni di testo', [...langs].map(([x, n]) => x + ' (' + n + ')').join(', ')]]) {
    const row = el('label', a);
    row.append(el('strong', String(b)));
    body.append(row);
  }
}
function settings() {
  dialog('Impostazioni');
  const themeRow = el('label', 'Tema');
  const theme = el('select');
  theme.add(new Option('Dark (Notte)', 'dark'));
  theme.add(new Option('Light (Giorno)', 'light'));
  theme.value = prefs.theme;
  theme.onchange = () => {
    prefs.theme = theme.value;
    applyLayout();
  };
  themeRow.append(theme);
  body.append(themeRow);
  for (const [key, label] of [['live', 'Aggiornamento live'], ['map', 'Minimappa'], ['wrap', 'A capo automatico'], ['left', 'Anteprima a sinistra']]) {
    const row = el('label', label),
      c = el('input');
    c.type = 'checkbox';
    c.checked = prefs[key];
    c.onchange = () => {
      prefs[key] = c.checked;
      applyLayout();
      showDoc(project.active);
      if (key === 'live') schedulePreview();
    };
    row.append(c);
    body.append(row);
  }
  const row = el('label', 'Dimensione codice'),
    s = el('select');
  for (const n of [11, 12, 13, 14, 15, 16, 18, 20]) s.add(new Option(n + ' px', n));
  s.value = prefs.font;
  s.style.width = '110px';
  s.onchange = () => {
    prefs.font = Number(s.value);
    showDoc(project.active);
    remember();
  };
  row.append(s);
  body.append(row, btn('Guida alle scorciatoie', help));
}
const shortcuts = [['Salva progetto', 'Ctrl S'], ['Apri file dal computer', 'Ctrl O'], ['Nuovo file', 'Ctrl Alt N'], ['Chiudi scheda', 'Ctrl Alt W'], ['Cerca file', 'Ctrl P'], ['Palette comandi', 'Ctrl Shift P'], ['Ricerca nel progetto', 'Ctrl Shift F'], ['Trova nel file', 'Ctrl F'], ['Sostituisci nel file', 'Ctrl H'], ['Vai alla riga', 'Ctrl G'], ['Commenta righe', 'Ctrl /'], ['Formatta / reindenta', 'Alt Shift F'], ['Sposta riga', 'Alt ↑ / ↓'], ['Duplica riga', 'Alt Shift ↓'], ['Completamento', 'Ctrl Spazio'], ['Cursori multipli', 'Ctrl/Cmd + clic'], ['Selezione rettangolare', 'Alt + trascina'], ['Annulla / ripeti', 'Ctrl Z / Ctrl Shift Z']];
function help() {
  dialog('Scorciatoie');
  for (const [a, b] of shortcuts) {
    const row = el('label', a);
    row.append(el('kbd', b));
    body.append(row);
  }
  body.append(el('p', 'Su macOS usa ⌘ per i comandi di progetto. Alcune combinazioni possono essere riservate dal sistema.'));
}
function about() {
  dialog('Informazioni su Codek');
  const product = el('section', null, 'about-card');
  product.append(el('h3', 'Informazioni / About'), el('p', 'Codek è un editor web locale. I progetti e le preferenze vengono salvati sul dispositivo.'));
  const author = el('section', null, 'about-card');
  author.append(el('h3', 'Autore'), el('p', 'Codek · di Kristian Odayskyy'));
  const github = el('a', 'GitHub · odayskyyk');
  github.href = 'https://github.com/odayskyyk';
  github.target = '_blank';
  github.rel = 'noopener noreferrer';
  author.append(github);
  const privacy = el('section', null, 'about-card');
  privacy.append(el('h3', 'Privacy'), el('p', 'I dati dei progetti restano nell’archivio locale del browser sul dispositivo.'));
  const cookies = el('section', null, 'about-card');
  cookies.append(el('h3', 'Cookie'), el('p', 'Codek non usa cookie. Usa l’archiviazione locale per salvare progetti e impostazioni.'));
  const venice = el('section', null, 'about-card');
  venice.append(el('h3', 'Venezia 2026'));
  body.append(product, author, privacy, cookies, venice);
}
function quickFile() {
  const paths = [...new Set([...project.recent, ...project.entries.keys()])].filter(p => project.entries.has(p) && project.entries.get(p).kind !== 'dir');
  choose('Apri un file del progetto', paths.map(p => [p, () => openFile(p)]), true);
}
const actions = {
  projects: ['Progetti locali', projects],
  newFile: ['Nuovo file', () => createEntry(false)],
  newDir: ['Nuova cartella', () => createEntry(true)],
  newStructure: ['Nuova struttura', importStructure],
  open: ['Apri file dal computer', openLocal],
  folder: ['Apri cartella', openFolder],
  zip: ['Importa ZIP', () => $('zipInput').click()],
  save: ['Salva progetto', saveAll],
  disk: ['Salva nella cartella', diskExport],
  export: ['Esporta ZIP', async () => {
    const p = project;
    download(await zipProject(p), (p.name.replace(/[\\/:*?"<>|]/g, '-') || 'forge') + '.zip');
    output('Esportato progetto ZIP · ' + p.name);
  }],
  global: ['Ricerca nel progetto', () => showPanel('search')],
  quick: ['Cerca file', quickFile],
  palette: ['Palette comandi', () => choose('Palette comandi', Object.entries(actions).filter(([k]) => k !== 'palette').map(([, v]) => v), true)],
  filemenu: ['Azioni file e cartelle', fileMenu],
  explorer: ['Mostra / nascondi esploratore', () => {
    prefs.side = !prefs.side;
    applyLayout();
  }],
  preview: ['Mostra / nascondi anteprima', () => {
    prefs.preview = !prefs.preview;
    applyLayout();
    if (prefs.preview) return refreshPreview();
  }],
  bottom: ['Mostra / nascondi pannello inferiore', () => {
    prefs.bottom = !prefs.bottom;
    applyLayout();
  }],
  refresh: ['Ricarica anteprima', () => refreshPreview(true)],
  rotate: ['Ruota dispositivo', () => {
    if (prefs.device === 'desktop') {
      toast('Ruota disponibile su iPhone 18 Pro.');
      return;
    }
    prefs.rotate = !prefs.rotate;
    sizeDevice();
    remember();
  }],
  previewLayout: ['Layout anteprima', () => choose('Layout anteprima', [['Laterale stretto', () => {
    prefs.prevW = 27;
    applyLayout();
  }], ['Metà schermo', () => {
    prefs.prevW = 50;
    applyLayout();
  }], ['Sposta a ' + (prefs.left ? 'destra' : 'sinistra'), () => {
    prefs.left = !prefs.left;
    applyLayout();
  }], ['Espandi / riduci', () => actions.full[1]()]])],
  full: ['Espandi / riduci anteprima', () => {
    prefs.preview = true;
    prefs.fullPreview = !prefs.fullPreview;
    applyLayout();
    sizeDevice();
  }],
  back: ['Pagina precedente', () => {
    if (!navStack.length) {
      toast('Nessuna pagina precedente.');
      return;
    }
    project.entry = navStack.pop();
    scheduleSave();
    return refreshPreview(true);
  }],
  inspect: ['Ispeziona elemento', () => {
    frameCommand('inspect');
    if (session) toast('Seleziona un elemento nell’anteprima.');
  }],
  clear: ['Svuota pannello corrente', () => {
    if (panel === 'console') logs = [];
    if (panel === 'problems') {
      issues = [];
      diagnostics = [];
    }
    if (panel === 'output') events = [];
    if (panel === 'search') {
      $('globalQuery').value = '';
      matches = [];
      searchJob++;
    }
    renderPanel();
  }],
  copyErrors: ['Copia problemi', async () => {
    const s = [...diagnostics, ...issues].map(i => i.type + ' ' + i.message).join('\n');
    if (!s) {
      toast('Nessun problema da copiare.');
      return;
    }
    try {
      await navigator.clipboard.writeText(s);
      toast('Problemi copiati.');
    } catch {
      dialog('Copia problemi');
      const t = el('textarea');
      t.value = s;
      body.append(t);
      t.select();
    }
  }],
  history: ['Cronologia versioni', versions],
  stats: ['Statistiche progetto', stats],
  help: ['Guida alle scorciatoie', help],
  settings: ['Impostazioni', settings],
  about: ['About', about],
  format: ['Formatta file', formatFile],
  find: ['Trova nel file', () => cm.execCommand('find')],
  replace: ['Sostituisci nel file', () => cm.execCommand('replace')],
  goto: ['Vai alla riga', () => ask('Vai alla riga', '1', v => {
    if (!/^\d+$/.test(v)) throw Error('Inserisci un numero');
    gotoLine(Number(v));
  })],
  close: ['Chiudi scheda', () => closeTab(project.active)],
  complete: ['Completamento codice', complete],
  comment: ['Commenta righe', commentLines]
};
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !project) return;
  if (b.dataset.act) guard(actions[b.dataset.act][1]);
  if (b.dataset.panel) showPanel(b.dataset.panel);
  if (b.dataset.device) {
    prefs.device = b.dataset.device;
    sizeDevice();
    remember();
  }
});
document.addEventListener('keydown', e => {
  if (!project || modal.open) return;
  if (e.key === 'Escape') {
    document.body.classList.remove('full-preview');
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = (e.altKey ? 'alt-' : '') + (e.shiftKey ? 'shift-' : '') + e.key.toLowerCase(),
    action = {
      s: 'save',
      o: 'open',
      'alt-n': 'newFile',
      'alt-w': 'close',
      p: 'quick',
      'shift-p': 'palette',
      'shift-f': 'global',
      f: 'find',
      h: 'replace',
      g: 'goto'
    }[key];
  if (action) {
    e.preventDefault();
    e.stopPropagation();
    guard(actions[action][1]);
  }
}, true);
for (const grip of document.querySelectorAll('[data-resize]')) grip.onpointerdown = e => {
  e.preventDefault();
  grip.setPointerCapture(e.pointerId);
  frame.style.pointerEvents = 'none';
  const main = document.querySelector('.upper').getBoundingClientRect(),
    rail = document.querySelector('.rail').offsetWidth;
  grip.onpointermove = ev => {
    if (grip.dataset.resize === 'side') prefs.sideW = Math.max(125, Math.min(innerWidth * .4, ev.clientX - rail));
    if (grip.dataset.resize === 'preview' && innerWidth <= 740) {
      const pixels = prefs.left ? ev.clientY - main.top : main.bottom - ev.clientY;
      prefs.mobileH = Math.max(18, Math.min(80, 100 * pixels / main.height));
    }
    if (grip.dataset.resize === 'preview' && innerWidth > 740) prefs.prevW = Math.max(18, Math.min(72, 100 * (prefs.left ? ev.clientX - main.left : main.right - ev.clientX) / main.width));
    if (grip.dataset.resize === 'bottom') prefs.bottomH = Math.max(90, Math.min(innerHeight * .55, innerHeight - 26 - ev.clientY));
    applyLayout();
  };
  grip.onlostpointercapture = () => {
    grip.onpointermove = null;
    frame.style.pointerEvents = '';
    remember();
  };
};
window.addEventListener('pagehide', () => {
  if (project && db) {
    clearTimeout(saveTimer);
    persist(project).catch(() => {});
  }
});
(async () => {
  initEditor();
  if (['console', 'problems', 'search', 'output'].includes(prefs.panel)) panel = prefs.panel;
  cm.on('beforeChange', () => {
    const e = project?.entries.get(project.active);
    if (!swapping && e?.kind === 'text' && !e.versions?.length && docs.get(project.active) === cm.getDoc()) snapshot(e, e.text);
  });
  applyLayout();
  let p;
  try {
    await database();
    const id = localStorage.getItem('forge.active');
    if (id) p = await readDB('projects', id);
    if (p?.name === 'Orbita Studio' && p.entries.get('index.html')?.text.includes('Orbita — Studio di forma')) {
      await removeProject(p.id);
      p = null;
    }
  } catch (e) {
    toast('Archivio locale indisponibile: ' + errText(e));
  }
  await activate(p || newProject('Progetto senza titolo', true));
})().catch(e => {
  $('saved').textContent = 'Avvio incompleto';
  toast(errText(e));
  console.error(e);
});
