'use strict';

const MiB = 1048576,
  limits = {
    files: 5000,
    bytes: 100 * MiB,
    single: 20 * MiB
  };
function cleanPath(p) {
  if (typeof p !== 'string' || !p || p.length > 1024 || p.split('/').some(s => !s.trim() || s === '.' || s === '..' || s.length > 255 || /[\\\x00-\x1f]/.test(s))) throw Error('Percorso non valido: ' + p);
  return p;
}
const tick = () => new Promise(r => setTimeout(r, 0));
function addEntry(map, path, entry) {
  cleanPath(path);
  if (map.has(path)) throw Error('Nome già presente: ' + path);
  let dir = '';
  for (const part of path.split('/').slice(0, -1)) {
    dir = dir ? dir + '/' + part : part;
    if (map.has(dir) && map.get(dir).kind !== 'dir') throw Error('Il percorso attraversa un file: ' + dir);
    if (!map.has(dir)) map.set(dir, {
      kind: 'dir'
    });
  }
  map.set(path, entry);
}
const textEntry = text => ({
  kind: 'text',
  text,
  versions: [],
  dirty: false
});
function newProject(name, empty = false) {
  const entries = new Map();
  if (!empty) for (const [p, s] of Object.entries({
    'index.html': '<!doctype html>\n<html lang="it">\n<head>\n  <meta charset="UTF-8">\n  <title>Progetto</title>\n</head>\n<body>\n  <main></main>\n</body>\n</html>\n'
  })) addEntry(entries, p, textEntry(s));
  return {
    id: crypto.randomUUID?.() || Date.now() + '-' + Math.random(),
    name,
    entries,
    tabs: empty ? [] : ['index.html'],
    active: empty ? '' : 'index.html',
    entry: empty ? '' : 'index.html',
    expanded: [],
    recent: [],
    changed: Date.now()
  };
}
let db;
function database() {
  return new Promise((ok, no) => {
    const req = indexedDB.open('forge-ai-workspace', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', {
        keyPath: 'id'
      });
      req.result.createObjectStore('recent', {
        keyPath: 'id'
      });
    };
    req.onsuccess = () => {
      db = req.result;
      ok();
    };
    req.onerror = () => no(req.error);
  });
}
function txDone(tx) {
  return new Promise((yes, no) => {
    tx.oncomplete = yes;
    tx.onabort = tx.onerror = () => no(tx.error || Error('Scrittura interrotta'));
  });
}
function readDB(store, key) {
  return new Promise((yes, no) => {
    const s = db.transaction(store).objectStore(store),
      r = key === undefined ? s.getAll() : s.get(key);
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
}
async function persist(p) {
  if (!db) throw Error('Archivio browser indisponibile. Esporta lo ZIP.');
  const tx = db.transaction(['projects', 'recent'], 'readwrite');
  p.changed = Date.now();
  tx.objectStore('projects').put(p);
  tx.objectStore('recent').put({
    id: p.id,
    name: p.name,
    changed: p.changed
  });
  await txDone(tx);
}
async function removeProject(id) {
  const tx = db.transaction(['projects', 'recent'], 'readwrite');
  for (const n of ['projects', 'recent']) tx.objectStore(n).delete(id);
  await txDone(tx);
}
function bytesOf(e) {
  if (e.kind === 'dir') return 0;
  return e.kind === 'binary' ? e.blob.size : new Blob([e.text]).size;
}
function asBlob(e) {
  return e.kind === 'binary' ? e.blob : new Blob([e.text], {
    type: 'text/plain;charset=utf-8'
  });
}
async function decodeBlob(blob) {
  if (blob.size > limits.single) throw Error('File oltre il limite di 20 MiB');
  const data = new Uint8Array(await blob.arrayBuffer());
  try {
    if (data.subarray(0, 8192).includes(0)) throw Error();
    let s = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true
    }).decode(data);
    return textEntry(s);
  } catch {
    return {
      kind: 'binary',
      blob
    };
  }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = el('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function validateSize(entries) {
  let bytes = 0;
  if (entries.size > limits.files) throw Error('Limite di 5000 voci');
  for (const e of entries.values()) {
    const n = bytesOf(e);
    if (n > limits.single) throw Error('File oltre 20 MiB');
    bytes += n;
  }
  if (bytes > limits.bytes) throw Error('Progetto oltre 100 MiB');
}
async function readFiles(files, folder = false) {
  const result = new Map();
  let n = 0;
  for (const f of files) {
    n += f.size;
    if (n > limits.bytes || result.size >= limits.files) throw Error('Importazione oltre i limiti');
    const p = folder ? f.webkitRelativePath.split('/').slice(1).join('/') : f.name;
    addEntry(result, p, await decodeBlob(f));
  }
  return result;
}
async function readDirectory(handle) {
  const entries = new Map(),
    handles = new Map();
  let total = 0;
  async function walk(dir, prefix) {
    for await (const [name, h] of dir.entries()) {
      const p = prefix + name;
      if (entries.size >= limits.files) throw Error('Troppe voci');
      if (h.kind === 'directory') {
        addEntry(entries, p, {
          kind: 'dir'
        });
        await walk(h, p + '/');
      } else {
        const f = await h.getFile();
        total += f.size;
        if (total > limits.bytes) throw Error('Progetto oltre 100 MiB');
        addEntry(entries, p, await decodeBlob(f));
        handles.set(p, h);
      }
    }
  }
  await walk(handle, '');
  return {
    entries,
    handles
  };
}
async function zipProject(p) {
  validateSize(p.entries);
  const z = new JSZip();
  for (const [path, e] of p.entries) {
    if (e.kind === 'dir') z.folder(path);else z.file(path, e.kind === 'text' ? e.text : await e.blob.arrayBuffer());
  }
  return z.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: {
      level: 3
    }
  });
}
const crcTable = Uint32Array.from({
  length: 256
}, (_, i) => {
  let n = i;
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1;
  return n >>> 0;
});
async function unzip(file) {
  if (file.size > limits.bytes) throw Error('ZIP oltre 100 MiB');
  const z = await JSZip.loadAsync(await file.arrayBuffer()),
    result = new Map();
  let total = 0;
  const items = Object.values(z.files);
  if (items.length > limits.files) throw Error('ZIP con troppe voci');
  for (const item of items) {
    const name = cleanPath(item.name.replace(/\/$/, ''));
    if (item.unsafeOriginalName && item.unsafeOriginalName !== item.name) throw Error('Percorso ZIP ambiguo');
    if (item.dir) {
      if (!result.has(name)) addEntry(result, name, {
        kind: 'dir'
      });else if (result.get(name).kind !== 'dir') throw Error('Conflitto file/cartella');
      continue;
    }
    const expected = item._data?.uncompressedSize || 0;
    if (expected > limits.single || total + expected > limits.bytes) throw Error('ZIP decompresso oltre i limiti');
    const chunks = [];
    let size = 0,
      crc = 0xffffffff;
    await new Promise((yes, no) => {
      const stream = item.internalStream('uint8array');
      stream.on('data', chunk => {
        size += chunk.length;
        if (size > limits.single || size + total > limits.bytes) {
          stream.pause();
          no(Error('ZIP decompresso oltre i limiti'));
          return;
        }
        for (const byte of chunk) crc = crcTable[(crc ^ byte) & 255] ^ crc >>> 8;
        chunks.push(chunk);
      }).on('error', no).on('end', yes).resume();
    });
    if (item._data && (crc ^ 0xffffffff) >>> 0 !== item._data.crc32 >>> 0) throw Error("Controllo CRC fallito: " + name);
    total += size;
    addEntry(result, name, await decodeBlob(new Blob(chunks)));
    await tick();
  }
  return result;
}
