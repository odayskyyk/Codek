'use strict';

function parseProjectStructure(source) {
  if (typeof source !== 'string') throw Error('Incolla una struttura di cartelle e file.');
  if (source.length > 1048576) throw Error('La struttura supera il limite di 1 MiB.');
  const lines = source.split(/\r?\n/).map(x => x.trimEnd()).filter(x => x.trim() && !/^\s*```/.test(x));
  if (!lines.length) throw Error('Incolla una struttura di cartelle e file.');
  const treeLine = /^((?:(?:│|\|)   |    )*)(?:├──|└──|\|--|`--)\s*(.*?)\s*$/;
  const isTree = lines.some(line => treeLine.test(line));
  const records = [];
  if (isTree) {
    const stack = [];
    let rootSeen = false;
    for (const line of lines) {
      const match = line.match(treeLine);
      if (!match) {
        if (!rootSeen) { rootSeen = true; continue; }
        if (/^[│| ]*$/.test(line)) continue;
        throw Error('Riga non riconosciuta nella struttura: ' + line.trim());
      }
      rootSeen = true;
      const depth = match[1].length / 4;
      if (depth > stack.length) throw Error('La struttura contiene un livello di rientro mancante.');
      stack.length = depth;
      let name = match[2].trim();
      const isDirectory = name.endsWith('/');
      if (isDirectory) name = name.slice(0, -1);
      if (!name) throw Error('È presente una voce senza nome.');
      const path = [...stack, name].join('/');
      records.push([path, isDirectory ? 'dir' : 'text']);
      stack[depth] = name;
    }
  } else {
    for (const line of lines) {
      let path = line.trim().replace(/^(?:[-*•]\s+)/, '').replace(/^\.\//, '');
      const isDirectory = path.endsWith('/');
      if (isDirectory) path = path.slice(0, -1);
      if (!path) continue;
      records.push([path, isDirectory ? 'dir' : 'text']);
    }
  }
  if (!records.length) throw Error('Non ho trovato file o cartelle nella struttura.');
  if (records.length > 5000) throw Error('La struttura supera il limite di 5000 voci.');

  const entries = new Map();
  for (const [rawPath, kind] of records) {
    if (rawPath.length > 1024 || rawPath.startsWith('/') || rawPath.includes('\\') || /[\x00-\x1f]/.test(rawPath)) throw Error('Percorso non valido: ' + rawPath);
    const parts = rawPath.split('/');
    if (parts.some(part => !part.trim() || part === '.' || part === '..' || part.length > 255)) throw Error('Percorso non valido: ' + rawPath);
    let dir = '';
    for (const part of parts.slice(0, -1)) {
      dir = dir ? dir + '/' + part : part;
      if (entries.has(dir) && entries.get(dir) !== 'dir') throw Error('Un file è usato anche come cartella: ' + dir);
      if (!entries.has(dir)) entries.set(dir, 'dir');
    }
    const previous = entries.get(rawPath);
    if (previous && previous !== kind) throw Error('Il percorso compare sia come file sia come cartella: ' + rawPath);
    if (!previous) entries.set(rawPath, kind);
    if (entries.size > 5000) throw Error('La struttura supera il limite di 5000 voci.');
  }
  return entries;
}

function mergeProjectStructure(existing, listed) {
  let entries = new Map(existing);
  let duplicates = 0, conflicts = 0;
  for (const [path, kind] of listed) {
    const present = entries.get(path);
    if (present) {
      if (kind === 'dir' && present.kind === 'dir') continue;
      if (kind === 'text' && present.kind === 'text') duplicates++;
      else conflicts++;
      continue;
    }
    const next = new Map(entries);
    let dir = '';
    let conflict = false;
    for (const part of path.split('/').slice(0, -1)) {
      dir = dir ? dir + '/' + part : part;
      if (next.has(dir) && next.get(dir).kind !== 'dir') { conflict = true; break; }
      if (!next.has(dir)) next.set(dir, {kind:'dir'});
    }
    if (conflict) { conflicts++; continue; }
    next.set(path, kind === 'dir' ? {kind:'dir'} : {kind:'text', text:'', versions:[], dirty:false});
    if (next.size > 5000) throw Error('Il progetto supererebbe il limite di 5000 voci.');
    entries = next;
  }
  return {entries, added:[...entries.keys()].filter(path => !existing.has(path)), duplicates, conflicts};
}

if (typeof module !== 'undefined' && module.exports) module.exports = {parseProjectStructure, mergeProjectStructure};
